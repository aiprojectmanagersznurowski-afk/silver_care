import {
  parseSpeechSegments,
  readPrivateSpeech,
  readRedactionConfiguration,
  readSpeechConfiguration,
  redactPrivately,
  type PrivateSpeechSegment,
  type SpeechConfiguration,
} from '@/lib/voice-private-speech'
import { getPlatformAiConfig, type PlatformAiConfigInput } from '@/lib/platform-ai-config'
import { aiEgressUrl, assertAiEgress, readVoiceDataMode } from '@/lib/ai-egress'

function extensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase()
  if (lower.includes('wav')) return 'wav'
  if (lower.includes('ogg')) return 'ogg'
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a'
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3'
  return 'webm'
}

function isTransientSttFailure(err: unknown): boolean {
  return typeof err === 'object'
    && err !== null
    && 'transient' in err
    && (err as { transient?: unknown }).transient === true
}

async function transcribeWithGroqSegments(audio: Blob, fetcher: typeof fetch = fetch): Promise<PrivateSpeechSegment[]> {
  // SEC-AI-LLM-EGRESS: tryb danych i adres z listy, zanim powstanie żądanie.
  const groqSttUrl = aiEgressUrl('GROQ_STT')
  assertAiEgress('TRANSCRIBE', groqSttUrl, readVoiceDataMode())
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) throw new Error('VOICE_STT_CONFIGURATION')
  if (!audio || audio.size === 0) throw new Error('VOICE_STT_RESPONSE_INVALID')

  const formData = new FormData()
  formData.append('file', audio, `recording.${extensionFromMime(audio.type || 'audio/webm')}`)
  formData.append('model', 'whisper-large-v3')
  formData.append('language', 'pl')
  formData.append('response_format', 'verbose_json')

  const response = await fetcher(groqSttUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
    redirect: 'error',
    signal: AbortSignal.timeout(90_000),
    cache: 'no-store',
  }).catch(() => {
    throw Object.assign(new Error('VOICE_STT_UNAVAILABLE'), { transient: true })
  })

  if (!response.ok) {
    const status = response.status === 401 ? 502 : response.status
    throw Object.assign(
      new Error(response.status >= 500 ? 'VOICE_STT_UNAVAILABLE' : 'VOICE_STT_CLIENT_ERROR'),
      { status, transient: response.status >= 500 },
    )
  }

  const payload = (await response.json().catch(() => {
    throw new Error('VOICE_STT_RESPONSE_INVALID')
  })) as { segments?: unknown } | null

  if (!Array.isArray(payload?.segments)) {
    throw new Error('VOICE_STT_RESPONSE_INVALID')
  }

  const converted = payload.segments.map((entry) => {
    const raw = (entry ?? {}) as { start?: unknown; end?: unknown; text?: unknown }
    if (
      typeof raw.start !== 'number'
      || !Number.isFinite(raw.start)
      || typeof raw.end !== 'number'
      || !Number.isFinite(raw.end)
      || typeof raw.text !== 'string'
    ) {
      throw new Error('VOICE_STT_RESPONSE_INVALID')
    }
    return {
      start_ms: Math.round(raw.start * 1000),
      end_ms: Math.round(raw.end * 1000),
      text: raw.text,
    }
  })

  return parseSpeechSegments({ segments: converted })
}

export async function transcribeSpeechWithRouting(
  audio: Blob,
  options?: {
    config?: PlatformAiConfigInput
    speechConfig?: SpeechConfiguration
    fetcher?: typeof fetch
  },
): Promise<PrivateSpeechSegment[]> {
  const active = options?.config ?? (await getPlatformAiConfig())
  const fetcher = options?.fetcher ?? fetch

  if (active.sttProvider === 'groq') {
    return transcribeWithGroqSegments(audio, fetcher)
  }

  // Konfiguracja UpCloud sprawdzana przed blokiem fallbacku: jej brak kończy próbę z 0 żądań do Groq
  const speechCfg = options?.speechConfig ?? readSpeechConfiguration()
  try {
    return await readPrivateSpeech(speechCfg, audio, fetcher)
  } catch (err: unknown) {
    if (active.autoFallbackEnabled && isTransientSttFailure(err)) {
      console.warn('[PLATFORM-AI-FALLBACK] stage=TRANSCRIBE from=private_vps to=groq reason=TRANSIENT_FAILURE')
      return transcribeWithGroqSegments(audio, fetcher)
    }
    throw err
  }
}

export async function redactTranscriptPrivately(
  rawInput: string,
  options?: {
    speechConfig?: SpeechConfiguration
    fetcher?: typeof fetch
  },
): Promise<string> {
  // Brak obejścia deterministycznego: nieudana redakcja zatrzymuje zadanie przed LLM (fail-closed)
  return redactPrivately(options?.speechConfig, rawInput, options?.fetcher ?? fetch)
}

export interface VoiceQueueReadiness {
  transcribe: boolean
  redact: boolean
}

function configured(read: () => unknown): boolean {
  try {
    read()
    return true
  } catch {
    return false
  }
}

/**
 * Gotowość etapów kolejki głosowej sprawdzana PRZED pobraniem zadania (#434). Bez tego brakująca
 * zmienna zużywa próbę w każdym przebiegu crona, a po pięciu próbach nagranie dostaje FAILED.
 * Błąd konfiguracji UpCloud nie uruchamia fallbacku do Groq (SUP-GLOBAL-AI-CONFIG), więc przy
 * dostawcy private_vps liczy się wyłącznie jego konfiguracja.
 */
export async function readVoiceQueueReadiness(): Promise<VoiceQueueReadiness> {
  const active = await getPlatformAiConfig()
  return {
    transcribe: active.sttProvider === 'groq'
      ? Boolean(process.env.GROQ_API_KEY?.trim())
      : configured(readSpeechConfiguration),
    redact: configured(() => readRedactionConfiguration()),
  }
}

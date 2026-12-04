import {
  readPrivateSpeech,
  readSpeechConfiguration,
  redactPrivately,
  type PrivateSpeechSegment,
} from '@/lib/voice-private-speech'
import { redactVoiceTranscript } from '@/lib/voice-redactor'
import { getPlatformAiConfig, type PlatformAiConfigInput } from '@/lib/platform-ai-config'

export interface DeterministicRedactionRegistry {
  residentNames?: readonly string[]
  rooms?: readonly string[]
  beds?: readonly string[]
}

type SpeechConfigLike = ReturnType<typeof readSpeechConfiguration>

const escapeRegex = (value: string) => value.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&')

function extensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase()
  if (lower.includes('wav')) return 'wav'
  if (lower.includes('ogg')) return 'ogg'
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a'
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3'
  return 'webm'
}

async function transcribeWithGroqSegments(audio: Blob, fetcher: typeof fetch = fetch): Promise<PrivateSpeechSegment[]> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) throw new Error('VOICE_STT_CONFIGURATION')
  if (!audio || audio.size === 0) throw new Error('VOICE_STT_RESPONSE_INVALID')

  const formData = new FormData()
  formData.append('file', audio, `recording.${extensionFromMime(audio.type || 'audio/webm')}`)
  formData.append('model', 'whisper-large-v3')
  formData.append('language', 'pl')

  const response = await fetcher('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
    redirect: 'error',
    signal: AbortSignal.timeout(90_000),
    cache: 'no-store',
  }).catch(() => {
    throw new Error('VOICE_STT_UNAVAILABLE')
  })

  if (!response.ok) {
    throw new Error('VOICE_STT_UNAVAILABLE')
  }

  const payload = (await response.json().catch(() => {
    throw new Error('VOICE_STT_RESPONSE_INVALID')
  })) as { text?: unknown; segments?: Array<{ start?: unknown; end?: unknown; text?: unknown }> } | null

  if (Array.isArray(payload?.segments) && payload.segments.length > 0) {
    let prevEnd = 0
    const mapped: PrivateSpeechSegment[] = []
    for (const seg of payload.segments) {
      const segText = typeof seg?.text === 'string' ? seg.text.trim() : ''
      if (!segText) continue
      const rawStart = typeof seg?.start === 'number' && Number.isFinite(seg.start) ? Math.round(seg.start * 1000) : prevEnd
      const startMs = Math.max(prevEnd, rawStart)
      const rawEnd = typeof seg?.end === 'number' && Number.isFinite(seg.end) ? Math.round(seg.end * 1000) : startMs + 1000
      const endMs = Math.max(startMs + 100, rawEnd)
      prevEnd = endMs
      mapped.push({ start_ms: startMs, end_ms: endMs, text: segText })
    }
    if (mapped.length > 0) return mapped
  }

  const singleText = typeof payload?.text === 'string' ? payload.text.trim() : ''
  if (!singleText) return []
  const estimatedMs = Math.max(1000, Math.min(600_000, singleText.length * 60))
  return [{ start_ms: 0, end_ms: estimatedMs, text: singleText }]
}

export async function transcribeSpeechWithRouting(
  audio: Blob,
  options?: {
    config?: PlatformAiConfigInput
    speechConfig?: SpeechConfigLike
    fetcher?: typeof fetch
  },
): Promise<PrivateSpeechSegment[]> {
  const active = options?.config ?? (await getPlatformAiConfig())
  const fetcher = options?.fetcher ?? fetch

  if (active.sttProvider === 'groq') {
    return transcribeWithGroqSegments(audio, fetcher)
  }

  const speechCfg = options?.speechConfig ?? readSpeechConfiguration()
  try {
    return await readPrivateSpeech(speechCfg, audio, fetcher)
  } catch (err: unknown) {
    const code = err instanceof Error ? err.message : ''
    if (
      code === 'VOICE_STT_UNAVAILABLE'
      && active.autoFallbackEnabled
      && active.sttFallbackProvider === 'groq'
    ) {
      console.warn('[PLATFORM-AI-FALLBACK] stage=TRANSCRIBE from=private_vps to=groq reason=VOICE_STT_UNAVAILABLE')
      return transcribeWithGroqSegments(audio, fetcher)
    }
    throw err
  }
}

export function redactDeterministically(rawText: string, registry?: DeterministicRedactionRegistry): string {
  const { cleanedTranscript } = redactVoiceTranscript(rawText)
  let masked = cleanedTranscript
    .replace(/(?<!\p{L})[Jj]estem\s+\p{Lu}[\p{L}'-]+\s+\p{Lu}[\p{L}'-]+/gu, '[autor]')
    .replace(/(?<!\p{L})(?:[Pp]an(?:i|a|u|em|ią)?)\s+\p{Lu}[\p{L}'-]+(?:\s+\p{Lu}[\p{L}'-]+)?/gu, '[osoba]')

  if (registry?.residentNames?.length) {
    const tokens = new Set(
      registry.residentNames.flatMap((entry) => entry.trim().split(/\s+/)).filter((part) => part.length >= 2),
    )
    for (const token of tokens) {
      masked = masked.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(token)}(?![\\p{L}\\p{N}])`, 'giu'), '[osoba]')
    }
  }
  if (registry?.rooms?.length) {
    for (const room of registry.rooms.filter(Boolean)) {
      masked = masked.replace(
        new RegExp(`(?<![\\p{L}\\p{N}])(?:pokój|pokoju|w)\\s+${escapeRegex(room)}(?![\\p{L}\\p{N}])`, 'giu'),
        '[pokój]',
      )
    }
  }
  if (registry?.beds?.length) {
    for (const bed of registry.beds.filter(Boolean)) {
      masked = masked.replace(
        new RegExp(`(?<![\\p{L}\\p{N}])(?:łóżko|łóżku|łóżka)\\s+${escapeRegex(bed)}(?![\\p{L}\\p{N}])`, 'giu'),
        '[łóżko]',
      )
    }
  }

  return masked.replace(/\s{2,}/g, ' ').trim()
}

export async function redactTranscriptWithRouting(
  rawInput: string,
  options?: {
    config?: PlatformAiConfigInput
    speechConfig?: SpeechConfigLike
    fetcher?: typeof fetch
    registry?: DeterministicRedactionRegistry
  },
): Promise<string> {
  const active = options?.config ?? (await getPlatformAiConfig())
  const fetcher = options?.fetcher ?? fetch

  if (active.redactionProvider === 'deterministic_only') {
    return redactDeterministically(rawInput, options?.registry)
  }

  try {
    const speechCfg = options?.speechConfig ?? readSpeechConfiguration()
    const remotelyRedacted = await redactPrivately(speechCfg, rawInput, fetcher)
    return redactDeterministically(remotelyRedacted, options?.registry)
  } catch (err: unknown) {
    const code = err instanceof Error ? err.message : ''
    if (
      (code === 'VOICE_REDACTION_UNAVAILABLE' || code === 'VOICE_REDACTION_CONFIGURATION')
      && active.autoFallbackEnabled
    ) {
      console.warn('[PLATFORM-AI-FALLBACK] stage=REDACT from=private_vps to=deterministic_only reason=UNAVAILABLE')
      return redactDeterministically(rawInput, options?.registry)
    }
    throw err
  }
}

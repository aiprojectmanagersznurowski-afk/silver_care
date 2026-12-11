import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AI_EGRESS, AI_ENV, PROVIDERS } from '@silvercare/contracts/src/generated/integration'
import { assertAiEgress, readVoiceDataMode } from '@/lib/ai-egress'
import { callLlmCompletion } from '@/lib/llm-client'
import { transcribeSpeechWithRouting } from '@/lib/platform-ai-runtime'
import * as fs from 'node:fs'

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, existsSync: vi.fn(actual.existsSync) }
})

/**
 * @REQ: SEC-AI-LLM-EGRESS
 * @REQ: INFRA-GROQ-TRANSCRIPTION
 *
 * Audyt SEC-AI-001 (#377) i ADR-024 (2026-12-07): Groq jest jedynym zewnętrznym dostawcą AI.
 * Żądanie wychodzi wyłącznie na dokładny adres z AI_EGRESS, dla etapu i jawnego trybu danych,
 * z modelem z PROVIDERS.GROQ.allowedModels i konfiguracją wyłącznie ze zmiennych AI_ENV.
 */

const mistral = 'https://api.mistral.ai/v1/chat/completions'
const groqChat = 'https://api.groq.com/openai/v1/chat/completions'
const groqStt = 'https://api.groq.com/openai/v1/audio/transcriptions'
const prompt = 'Syntetyczna notatka o spacerze.'
const messages = [{ role: 'user' as const, content: prompt }]

describe('Kontrakt: Groq jedynym dostawcą AI (@REQ: SEC-AI-LLM-EGRESS)', () => {
  it('@REQ: SEC-AI-LLM-EGRESS @REQ: INFRA-GROQ-TRANSCRIPTION - lista endpointów obejmuje wyłącznie Groq', () => {
    expect(AI_EGRESS.endpoints.map((entry) => entry.url)).toEqual([groqChat, groqStt])
    const groq = PROVIDERS.find((provider) => provider.id === 'GROQ')
    expect(groq?.stages).toEqual(['TRANSCRIBE', ...AI_EGRESS.llmStages])
    expect(PROVIDERS.some((provider) => provider.id === 'GROQ_DEMO_LLM')).toBe(false)
  })

  it('@REQ: SEC-AI-LLM-EGRESS - AI_ENV ma dokładnie sześć zmiennych i wycofuje konfigurację Mistrala i trybu demo', () => {
    expect(AI_ENV.vars.map((entry) => entry.name)).toEqual([
      'GROQ_API_KEY', 'GROQ_LLM_MODEL', 'VOICE_DATA_MODE',
      'VOICE_PRIVATE_STT_URL', 'VOICE_PRIVATE_REDACT_URL', 'VOICE_PRIVATE_TOKEN',
    ])
    expect(AI_ENV.retired).toEqual(expect.arrayContaining([
      'EU_LLM_API_KEY', 'MISTRAL_API_KEY', 'EU_LLM_ENDPOINT', 'EU_LLM_MODEL', 'REPORT_LLM_MODEL',
      'ALLOW_DEMO_GROQ_FALLBACK', 'VOICE_REAL_DATA_PILOT', 'VOICE_PRIVATE_STT_TOKEN', 'VOICE_PRIVATE_REDACT_TOKEN',
    ]))
  })
})

describe('Tryb danych VOICE_DATA_MODE (@REQ: SEC-AI-LLM-EGRESS)', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('@REQ: SEC-AI-LLM-EGRESS - brak trybu i wartości nieznane kończą się odmową', () => {
    for (const value of [undefined, '', 'true', 'REAL', 'prod', ' real']) {
      vi.stubEnv('VOICE_DATA_MODE', value)
      expect(() => readVoiceDataMode(), String(value)).toThrow('[AI-EGRESS-MODE]')
    }
  })

  it('@REQ: SEC-AI-LLM-EGRESS - przyjmuje wyłącznie tryby z kontraktu', () => {
    expect(AI_EGRESS.dataModes).toEqual(['real', 'synthetic'])
    for (const mode of AI_EGRESS.dataModes) {
      vi.stubEnv('VOICE_DATA_MODE', mode)
      expect(readVoiceDataMode()).toBe(mode)
    }
  })
})

describe('Dokładna lista endpointów per etap (@REQ: SEC-AI-LLM-EGRESS)', () => {
  it('@REQ: SEC-AI-LLM-EGRESS - odrzuca Mistrala i hosty „europejskie" z nazwy na każdym etapie', () => {
    for (const url of [
      mistral,
      'https://x.eu/v1/chat/completions',
      'https://eu-x.attacker.com/v1/chat/completions',
      'https://europe-west1.attacker.com/v1/chat/completions',
      'https://api.groq.com.attacker.com/openai/v1/chat/completions',
      'https://evil.groq.com/openai/v1/chat/completions',
    ]) {
      for (const stage of [...AI_EGRESS.llmStages, 'TRANSCRIBE'] as const) {
        expect(() => assertAiEgress(stage, url, 'real'), `${stage} ${url}`).toThrow('[AI-EGRESS-ENDPOINT]')
      }
    }
  })

  it('@REQ: SEC-AI-LLM-EGRESS - wymaga zgodności schematu, ścieżki i braku poświadczeń w adresie', () => {
    for (const url of [
      'http://api.groq.com/openai/v1/chat/completions',
      'https://api.groq.com/openai/v1/embeddings',
      'https://api.groq.com/openai/v1/chat/completions?x=1',
      'https://user:pass@api.groq.com/openai/v1/chat/completions',
      'nie-adres',
    ]) {
      expect(() => assertAiEgress('GENERATE', url, 'real'), url).toThrow('[AI-EGRESS-ENDPOINT]')
    }
  })

  it('@REQ: SEC-AI-LLM-EGRESS - odrzuca adres z listy na etapie, którego wpis nie obejmuje', () => {
    expect(() => assertAiEgress('CLASSIFY', groqStt, 'real')).toThrow('[AI-EGRESS-STAGE]')
    expect(() => assertAiEgress('TRANSCRIBE', groqChat, 'real')).toThrow('[AI-EGRESS-STAGE]')
    expect(() => assertAiEgress('REDACT', groqChat, 'real')).toThrow('[AI-EGRESS-STAGE]')
  })

  it('@REQ: SEC-AI-LLM-EGRESS - przepuszcza adresy Groq dla ich etapów w obu trybach', () => {
    for (const mode of AI_EGRESS.dataModes) {
      for (const stage of AI_EGRESS.llmStages) expect(() => assertAiEgress(stage, groqChat, mode)).not.toThrow()
      expect(() => assertAiEgress('TRANSCRIBE', groqStt, mode)).not.toThrow()
    }
  })

  it('@REQ: SEC-AI-LLM-EGRESS - lokalny mock tylko w trybie synthetic', () => {
    expect(() => assertAiEgress('CLASSIFY', 'http://localhost:4010/v1/chat/completions', 'synthetic')).not.toThrow()
    expect(() => assertAiEgress('CLASSIFY', 'http://127.0.0.1:4010/v1/chat/completions', 'real')).toThrow('[AI-EGRESS-ENDPOINT]')
  })
})

describe('Klient modelu językowego Groq (@REQ: SEC-AI-LLM-EGRESS @REQ: INFRA-GROQ-TRANSCRIPTION)', () => {
  const fetchSpy = vi.fn()
  const sentBody = () => JSON.parse(String((fetchSpy.mock.calls[0][1] as RequestInit).body))

  beforeEach(() => {
    fetchSpy.mockReset()
    fetchSpy.mockResolvedValue(Response.json({ choices: [{ message: { content: 'Odpowiedź' } }] }))
    vi.stubGlobal('fetch', fetchSpy)
    vi.stubEnv('VOICE_DATA_MODE', 'real')
    vi.stubEnv('GROQ_API_KEY', 'synthetic-groq-key')
    vi.stubEnv('GROQ_LLM_MODEL', undefined)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('@REQ: SEC-AI-LLM-EGRESS - bez VOICE_DATA_MODE odmawia bez żądania sieciowego', async () => {
    vi.stubEnv('VOICE_DATA_MODE', undefined)
    await expect(callLlmCompletion(messages)).rejects.toThrow('[AI-EGRESS-MODE]')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('@REQ: SEC-AI-LLM-EGRESS @REQ: INFRA-GROQ-TRANSCRIPTION - bez GROQ_API_KEY odmawia bez żądania', async () => {
    vi.stubEnv('GROQ_API_KEY', undefined)
    await expect(callLlmCompletion(messages)).rejects.toThrow('[LLM-CONFIG]')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it.each(['real', 'synthetic'])('@REQ: SEC-AI-LLM-EGRESS - tryb %s idzie tą samą ścieżką na adres Groq i zwraca użyty model', async (mode) => {
    vi.stubEnv('VOICE_DATA_MODE', mode)
    await expect(callLlmCompletion(messages, 0.1, 600)).resolves.toEqual({
      text: 'Odpowiedź', model: 'groq/llama-3.3-70b-versatile',
    })
    expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(groqChat, expect.objectContaining({ redirect: 'error' }))
    expect(sentBody()).toEqual({ model: 'llama-3.3-70b-versatile', messages, temperature: 0.1, max_tokens: 600 })
  })

  it('@REQ: SEC-AI-LLM-EGRESS - wycofane zmienne Mistrala i trybu demo nie zmieniają adresu ani klucza', async () => {
    vi.stubEnv('EU_LLM_ENDPOINT', mistral)
    vi.stubEnv('EU_LLM_API_KEY', 'synthetic-eu-key')
    vi.stubEnv('MISTRAL_API_KEY', 'synthetic-mistral-key')
    vi.stubEnv('EU_LLM_MODEL', 'mistral-small-latest')
    vi.stubEnv('ALLOW_DEMO_GROQ_FALLBACK', 'true')
    await expect(callLlmCompletion(messages)).resolves.toMatchObject({ model: 'groq/llama-3.3-70b-versatile' })
    expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(groqChat, expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer synthetic-groq-key' }),
    }))
  })

  it('@REQ: INFRA-GROQ-TRANSCRIPTION - GROQ_LLM_MODEL spoza allowedModels kończy się odmową bez żądania', async () => {
    for (const model of ['compound-beta', 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b']) {
      vi.stubEnv('GROQ_LLM_MODEL', model)
      await expect(callLlmCompletion(messages), model).rejects.toThrow('[LLM-MODEL]')
    }
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('@REQ: INFRA-GROQ-TRANSCRIPTION - model z allowedModels trafia do żądania i do wyniku', async () => {
    const groq = PROVIDERS.find((provider) => provider.id === 'GROQ') as { allowedModels: { LLM: string[] } }
    const [allowed] = groq.allowedModels.LLM
    vi.stubEnv('GROQ_LLM_MODEL', allowed)
    await expect(callLlmCompletion(messages)).resolves.toMatchObject({ model: `groq/${allowed}` })
    expect(sentBody().model).toBe(allowed)
  })

  it('@REQ: INFRA-GROQ-TRANSCRIPTION - 404 kończy się błędem bez próby modelu zastępczego', async () => {
    fetchSpy.mockResolvedValue(new Response('model not found', { status: 404 }))
    await expect(callLlmCompletion(messages)).rejects.toThrow('status: 404')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('@REQ: SEC-AI-LLM-EGRESS - błąd i log nie zawierają treści promptu ani odpowiedzi', async () => {
    const logs = ['log', 'info', 'warn', 'error', 'debug'].map((level) =>
      vi.spyOn(console, level as 'log').mockImplementation(() => {}))
    fetchSpy.mockResolvedValue(new Response(`echo: ${prompt}`, { status: 500 }))
    const error = await callLlmCompletion(messages).catch((caught: Error) => caught)
    expect(String((error as Error).message)).not.toContain(prompt)
    for (const spy of logs) expect(JSON.stringify(spy.mock.calls)).not.toContain(prompt)
  })

  it('@REQ: SEC-AI-LLM-EGRESS - transkrypcja Groq bez VOICE_DATA_MODE odmawia bez żądania', async () => {
    vi.stubEnv('VOICE_DATA_MODE', undefined)
    const audio = new Blob(['synthetic-audio'], { type: 'audio/webm' })
    await expect(transcribeSpeechWithRouting(audio, {
      config: { sttProvider: 'groq', autoFallbackEnabled: false },
      fetcher: fetchSpy as unknown as typeof fetch,
    })).rejects.toThrow('[AI-EGRESS-MODE]')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('@REQ: SEC-AI-LLM-EGRESS - klient nie wczytuje .env.local z dysku w czasie działania', async () => {
    vi.stubEnv('VITEST', undefined)
    vi.mocked(fs.existsSync).mockClear()
    await callLlmCompletion(messages)
    // Każde wczytanie pliku .env zaczyna się od sprawdzenia, czy plik istnieje.
    const touched = vi.mocked(fs.existsSync).mock.calls.map(([file]) => String(file))
    expect(touched.filter((file) => file.includes('.env'))).toEqual([])
  })
})

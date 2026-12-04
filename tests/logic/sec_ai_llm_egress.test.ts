import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AI_EGRESS } from '@silvercare/contracts/src/generated/integration'
import { assertAiEgress, readVoiceDataMode } from '@/lib/ai-egress'
import { callEuLlmCompletion } from '@/lib/eu-llm-client'
import { transcribeSpeechWithRouting } from '@/lib/platform-ai-runtime'
import * as fs from 'node:fs'

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, existsSync: vi.fn(actual.existsSync), readFileSync: vi.fn(actual.readFileSync) }
})

/**
 * @REQ: SEC-AI-LLM-EGRESS
 *
 * Audyt SEC-AI-001 (#377): „europejskość" endpointu oceniano po końcówce hosta, a blokady pilotażu
 * znikały przy braku zmiennej. Żądanie ma wychodzić wyłącznie na dokładny adres z AI_EGRESS,
 * dla etapu i jawnego trybu danych; brak trybu = odmowa bez ruchu sieciowego.
 */

const mistral = 'https://api.mistral.ai/v1/chat/completions'
const groqChat = 'https://api.groq.com/openai/v1/chat/completions'
const groqStt = 'https://api.groq.com/openai/v1/audio/transcriptions'
const messages = [{ role: 'user' as const, content: 'Syntetyczna notatka o spacerze.' }]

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
  it('@REQ: SEC-AI-LLM-EGRESS - odrzuca hosty „europejskie" z nazwy spoza listy', () => {
    for (const url of [
      'https://x.eu/v1/chat/completions',
      'https://eu-x.attacker.com/v1/chat/completions',
      'https://europe-west1.attacker.com/v1/chat/completions',
      'https://api.mistral.ai.attacker.com/v1/chat/completions',
      'https://evil.mistral.ai/v1/chat/completions',
    ]) {
      expect(() => assertAiEgress('CLASSIFY', url, 'real'), url).toThrow('[AI-EGRESS-ENDPOINT]')
    }
  })

  it('@REQ: SEC-AI-LLM-EGRESS - wymaga zgodności schematu, ścieżki i braku poświadczeń w adresie', () => {
    for (const url of [
      'http://api.mistral.ai/v1/chat/completions',
      'https://api.mistral.ai/v1/embeddings',
      'https://api.mistral.ai/v1/chat/completions?x=1',
      'https://user:pass@api.mistral.ai/v1/chat/completions',
      'nie-adres',
    ]) {
      expect(() => assertAiEgress('GENERATE', url, 'real'), url).toThrow('[AI-EGRESS-ENDPOINT]')
    }
  })

  it('@REQ: SEC-AI-LLM-EGRESS - odrzuca adres z listy na etapie, którego wpis nie obejmuje', () => {
    expect(() => assertAiEgress('CLASSIFY', groqStt, 'real')).toThrow('[AI-EGRESS-STAGE]')
    expect(() => assertAiEgress('TRANSCRIBE', groqChat, 'real')).toThrow('[AI-EGRESS-STAGE]')
    expect(() => assertAiEgress('REDACT', mistral, 'real')).toThrow('[AI-EGRESS-STAGE]')
  })

  it('@REQ: SEC-AI-LLM-EGRESS - przepuszcza adresy z kontraktu dla ich etapów', () => {
    for (const stage of AI_EGRESS.llmStages) {
      expect(() => assertAiEgress(stage, mistral, 'real')).not.toThrow()
      expect(() => assertAiEgress(stage, groqChat, 'real')).not.toThrow()
    }
    expect(() => assertAiEgress('TRANSCRIBE', groqStt, 'synthetic')).not.toThrow()
  })

  it('@REQ: SEC-AI-LLM-EGRESS - lokalny mock tylko w trybie synthetic', () => {
    expect(() => assertAiEgress('CLASSIFY', 'http://localhost:4010/v1/chat/completions', 'synthetic')).not.toThrow()
    expect(() => assertAiEgress('CLASSIFY', 'http://127.0.0.1:4010/v1/chat/completions', 'real')).toThrow('[AI-EGRESS-ENDPOINT]')
  })
})

describe('Klient modeli i transkrypcja respektują listę i tryb (@REQ: SEC-AI-LLM-EGRESS)', () => {
  const fetchSpy = vi.fn()

  beforeEach(() => {
    fetchSpy.mockReset()
    fetchSpy.mockResolvedValue(Response.json({ choices: [{ message: { content: 'Odpowiedź' } }] }))
    vi.stubGlobal('fetch', fetchSpy)
    vi.stubEnv('EU_LLM_API_KEY', 'synthetic-eu-key')
    vi.stubEnv('EU_LLM_ENDPOINT', mistral)
    vi.stubEnv('EU_LLM_MODEL', 'mistral-small-latest')
    vi.stubEnv('ALLOW_DEMO_GROQ_FALLBACK', undefined)
    vi.stubEnv('GROQ_API_KEY', 'synthetic-groq-key')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('@REQ: SEC-AI-LLM-EGRESS - bez VOICE_DATA_MODE klient LLM odmawia bez żądania sieciowego', async () => {
    vi.stubEnv('VOICE_DATA_MODE', undefined)
    await expect(callEuLlmCompletion(messages)).rejects.toThrow('[AI-EGRESS-MODE]')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('@REQ: SEC-AI-LLM-EGRESS - EU_LLM_ENDPOINT spoza listy (x.eu) kończy się odmową bez żądania', async () => {
    vi.stubEnv('VOICE_DATA_MODE', 'real')
    vi.stubEnv('EU_LLM_ENDPOINT', 'https://x.eu/v1/chat/completions')
    await expect(callEuLlmCompletion(messages)).rejects.toThrow('[AI-EGRESS-ENDPOINT]')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('@REQ: SEC-AI-LLM-EGRESS @REQ: INFRA-EU-REGION - adres Groq w EU_LLM_ENDPOINT jest odrzucany mimo obecności na liście', async () => {
    vi.stubEnv('VOICE_DATA_MODE', 'synthetic')
    vi.stubEnv('EU_LLM_ENDPOINT', groqChat)
    await expect(callEuLlmCompletion(messages)).rejects.toThrow('[EU-LLM-REGION]')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('@REQ: SEC-AI-LLM-EGRESS - w trybie real wysyła wyłącznie na adres z listy', async () => {
    vi.stubEnv('VOICE_DATA_MODE', 'real')
    await expect(callEuLlmCompletion(messages)).resolves.toBe('Odpowiedź')
    expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(mistral, expect.objectContaining({ redirect: 'error' }))
  })

  it('@REQ: SEC-AI-LLM-EGRESS @REQ: INFRA-GROQ-DEMO-INTERIM - w trybie real fallback demo na Groq jest wyłączony', async () => {
    vi.stubEnv('VOICE_DATA_MODE', 'real')
    vi.stubEnv('EU_LLM_API_KEY', undefined)
    vi.stubEnv('MISTRAL_API_KEY', undefined)
    vi.stubEnv('ALLOW_DEMO_GROQ_FALLBACK', 'true')
    await expect(callEuLlmCompletion(messages)).rejects.toThrow('[EU-LLM-CONFIG]')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('@REQ: SEC-AI-LLM-EGRESS @REQ: INFRA-GROQ-DEMO-INTERIM - w trybie synthetic fallback demo idzie na adres Groq z listy', async () => {
    vi.stubEnv('VOICE_DATA_MODE', 'synthetic')
    vi.stubEnv('EU_LLM_API_KEY', undefined)
    vi.stubEnv('MISTRAL_API_KEY', undefined)
    vi.stubEnv('ALLOW_DEMO_GROQ_FALLBACK', 'true')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(callEuLlmCompletion(messages)).resolves.toBe('Odpowiedź')
    expect(fetchSpy).toHaveBeenCalledWith(groqChat, expect.anything())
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
    vi.stubEnv('VOICE_DATA_MODE', 'real')
    vi.stubEnv('VITEST', undefined)
    vi.mocked(fs.existsSync).mockClear()
    vi.mocked(fs.readFileSync).mockClear()
    await callEuLlmCompletion(messages)
    const touched = [...vi.mocked(fs.existsSync).mock.calls, ...vi.mocked(fs.readFileSync).mock.calls]
      .map(([file]) => String(file))
    expect(touched.filter((file) => file.includes('.env'))).toEqual([])
  })
})

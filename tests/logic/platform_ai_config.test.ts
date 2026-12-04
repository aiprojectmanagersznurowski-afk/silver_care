import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PLATFORM_AI_CONFIG, PROVIDERS } from '../../contracts/integration.contract.mjs'
import { AUDIT_REQUIREMENTS, MATRIX, RESOURCES } from '../../contracts/roles.contract.mjs'
import {
  checkPrivateVpsHealth,
  getPlatformAiConfig,
  getPlatformAiDiagnostics,
  setPlatformAiConfigTestOverride,
  validatePlatformAiConfigInput,
} from '../../apps/web/src/lib/platform-ai-config'
import {
  redactTranscriptWithRouting,
  transcribeSpeechWithRouting,
} from '../../apps/web/src/lib/platform-ai-runtime'
import {
  callEuLlmCompletion,
  callEuLlmCompletionWithProvenance,
  isEuEndpoint,
  resolveCanonicalEuLlmModelId,
} from '../../apps/web/src/lib/eu-llm-client'

// @REQ: SUP-GLOBAL-AI-CONFIG
// @REQ: INFRA-EU-REGION
// @REQ: INFRA-GROQ-DEMO-INTERIM
// @REQ: VOICE-MEDICAL-STRIP
// @REQ: SEC-NO-PII-LOGS

const ENV_KEYS = [
  'VOICE_PRIVATE_STT_URL',
  'VOICE_PRIVATE_REDACT_URL',
  'VOICE_PRIVATE_LLM_URL',
  'VOICE_PRIVATE_STT_TOKEN',
  'EU_LLM_ENDPOINT',
  'EU_LLM_API_KEY',
  'EU_LLM_MODEL',
  'MISTRAL_API_KEY',
  'GROQ_API_KEY',
  'ALLOW_DEMO_GROQ_FALLBACK',
  'VOICE_REAL_DATA_PILOT',
] as const

describe('Globalna konfiguracja dostawców AI i auto-fallback (@REQ: SUP-GLOBAL-AI-CONFIG)', () => {
  const originalFetch = globalThis.fetch
  let savedEnv: Array<readonly [string, string | undefined]> = []

  beforeEach(() => {
    savedEnv = ENV_KEYS.map((key) => [key, process.env[key]] as const)
    for (const key of ENV_KEYS) delete process.env[key]
    setPlatformAiConfigTestOverride(null)
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    setPlatformAiConfigTestOverride(null)
    for (const [key, value] of savedEnv) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  it('definiuje PRIVATE_EOG_VPS, zasób platform_ai_config (RPC_ONLY) oraz PLATFORM_AI_CONFIG_UPDATED w kontrakcie @REQ: SUP-GLOBAL-AI-CONFIG', () => {
    const vps = PROVIDERS.find((p: { id: string }) => p.id === 'PRIVATE_EOG_VPS')
    expect(vps).toMatchObject({
      id: 'PRIVATE_EOG_VPS',
      status: 'ACTIVE',
      region: 'EU_POLAND',
      auth: 'BEARER_TOKEN',
      stages: ['TRANSCRIBE', 'REDACT', 'CLASSIFY', 'GENERATE'],
    })
    expect(RESOURCES).toContain('platform_ai_config')
    expect(MATRIX.find((m: { resource: string }) => m.resource === 'platform_ai_config')).toEqual({
      resource: 'platform_ai_config',
      read: ['super_admin'],
      create: [],
      update: [],
      delete: [],
    })
    expect(AUDIT_REQUIREMENTS.mustLog).toContain('PLATFORM_AI_CONFIG_UPDATED')
    expect(resolveCanonicalEuLlmModelId('qwen2.5:3b')).toBe('qwen2.5-3b-eu')
  })

  it('odczytuje wiersz z platform_ai_config i bezpiecznie wraca do wartości domyślnych przy braku rekordu @REQ: SUP-GLOBAL-AI-CONFIG', async () => {
    const fromRow = await getPlatformAiConfig({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                stt_provider: 'groq',
                redaction_provider: 'deterministic_only',
                llm_provider: 'private_vps',
                auto_fallback_enabled: true,
                stt_fallback_provider: null,
                llm_fallback_provider: 'mistral_eu',
                updated_by: 'admin-uuid',
                updated_at: '2026-12-04T00:00:00Z',
              },
              error: null,
            }),
          }),
        }),
      }),
    })
    expect(fromRow).toEqual({
      sttProvider: 'groq',
      redactionProvider: 'deterministic_only',
      llmProvider: 'private_vps',
      autoFallbackEnabled: true,
      sttFallbackProvider: null,
      llmFallbackProvider: 'mistral_eu',
      updatedBy: 'admin-uuid',
      updatedAt: '2026-12-04T00:00:00Z',
    })

    const fallback = await getPlatformAiConfig({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    })
    expect(fallback).toMatchObject(PLATFORM_AI_CONFIG.defaults)
  })

  it('uznaje HTTPS origin prywatnego VPS za endpoint EOG wyłącznie po jawnej konfiguracji w env @REQ: SUP-GLOBAL-AI-CONFIG @REQ: INFRA-EU-REGION', () => {
    expect(isEuEndpoint('https://185.70.199.41.sslip.io/v1/chat/completions')).toBe(false)

    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    expect(isEuEndpoint('https://185.70.199.41.sslip.io/v1/chat/completions')).toBe(true)
    expect(isEuEndpoint('http://185.70.199.41.sslip.io/v1/chat/completions')).toBe(false)
    expect(isEuEndpoint('https://user:secret@185.70.199.41.sslip.io/v1/chat/completions')).toBe(false)
    expect(isEuEndpoint('https://api.groq.com/openai/v1/chat/completions')).toBe(false)
  })

  it('przełącza STT na Groq przy błędzie dostępności VPS tylko gdy auto_fallback_enabled=true i nie loguje treści audio @REQ: SUP-GLOBAL-AI-CONFIG @REQ: SEC-NO-PII-LOGS', async () => {
    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'vps-secret-token'
    process.env.GROQ_API_KEY = 'groq-secret-token'

    const audio = new Blob(['syntetyczne-audio-jan-kowalski'], { type: 'audio/wav' })

    const failingVpsOnly = vi.fn(async () => new Response('Service Unavailable', { status: 503 }))
    await expect(
      transcribeSpeechWithRouting(audio, {
        config: {
          sttProvider: 'private_vps',
          redactionProvider: 'private_vps',
          llmProvider: 'mistral_eu',
          autoFallbackEnabled: false,
          sttFallbackProvider: 'groq',
          llmFallbackProvider: null,
        },
        fetcher: failingVpsOnly as unknown as typeof fetch,
      }),
    ).rejects.toThrow('VOICE_STT_UNAVAILABLE')
    expect(failingVpsOnly).toHaveBeenCalledTimes(1)

    const logs: string[] = []
    const originalWarn = console.warn
    console.warn = (...args: unknown[]) => {
      logs.push(args.map(String).join(' '))
    }

    const urls: string[] = []
    const fallbackFetcher = vi.fn(async (input: RequestInfo | URL) => {
      const target = String(input)
      urls.push(target)
      if (target.includes('185.70.199.41.sslip.io')) {
        return new Response('Bad Gateway', { status: 502 })
      }
      return Response.json({ text: 'Podopieczny zjadł śniadanie.' })
    })

    try {
      const segments = await transcribeSpeechWithRouting(audio, {
        config: {
          sttProvider: 'private_vps',
          redactionProvider: 'private_vps',
          llmProvider: 'mistral_eu',
          autoFallbackEnabled: true,
          sttFallbackProvider: 'groq',
          llmFallbackProvider: null,
        },
        fetcher: fallbackFetcher as unknown as typeof fetch,
      })

      expect(urls).toHaveLength(2)
      expect(urls[0]).toBe('https://185.70.199.41.sslip.io/v1/private/stt')
      expect(urls[1]).toContain('api.groq.com/openai/v1/audio/transcriptions')
      expect(segments).toEqual([
        expect.objectContaining({ start_ms: 0, text: 'Podopieczny zjadł śniadanie.' }),
      ])
      expect(segments[0].end_ms).toBeGreaterThan(0)
    } finally {
      console.warn = originalWarn
    }

    const joined = logs.join('\n')
    expect(joined).toContain('PLATFORM-AI-FALLBACK')
    expect(joined).not.toContain('jan-kowalski')
    expect(joined).not.toContain('Podopieczny zjadł śniadanie')
  })

  it('nigdy nie pomija etapu REDACT przy awarii prywatnego VPS — stosuje deterministyczną redakcję medyczną i PII @REQ: SUP-GLOBAL-AI-CONFIG @REQ: VOICE-MEDICAL-STRIP', async () => {
    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    process.env.VOICE_PRIVATE_REDACT_URL = 'https://185.70.199.41.sslip.io/v1/private/redact'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'vps-secret-token'

    const rawNote =
      'Pani Anna Testowa (PESEL 52010112345, tel. 600 700 800, anna@example.test) zjadła zupę w pokoju 12. Rano podano furosemid 40mg.'

    const downRedactor = vi.fn(async () => new Response('Unavailable', { status: 503 }))

    // Bez auto-fallbacku: fail-closed
    await expect(
      redactTranscriptWithRouting(rawNote, {
        config: {
          sttProvider: 'private_vps',
          redactionProvider: 'private_vps',
          llmProvider: 'mistral_eu',
          autoFallbackEnabled: false,
          sttFallbackProvider: null,
          llmFallbackProvider: null,
        },
        fetcher: downRedactor as unknown as typeof fetch,
        registry: { residentNames: ['Anna Testowa'], rooms: ['12'], beds: ['A'] },
      }),
    ).rejects.toThrow('VOICE_REDACTION_UNAVAILABLE')

    // Z auto-fallbackiem: bezpieczna deterministyczna redakcja (zero leków, zero PESEL/tel/email/nazwisk)
    const sanitized = await redactTranscriptWithRouting(rawNote, {
      config: {
        sttProvider: 'private_vps',
        redactionProvider: 'private_vps',
        llmProvider: 'mistral_eu',
        autoFallbackEnabled: true,
        sttFallbackProvider: null,
        llmFallbackProvider: 'mistral_eu',
      },
      fetcher: downRedactor as unknown as typeof fetch,
      registry: { residentNames: ['Anna Testowa'], rooms: ['12'], beds: ['A'] },
    })

    expect(sanitized.toLowerCase()).not.toContain('furosemid')
    expect(sanitized).not.toContain('52010112345')
    expect(sanitized).not.toContain('600 700 800')
    expect(sanitized).not.toContain('anna@example.test')
    expect(sanitized).not.toContain('Anna')
    expect(sanitized).not.toContain('Testowa')
    expect(sanitized).toContain('zjadła zupę')
  })

  it('kieruje LLM do private_vps (qwen2.5:3b) i przy błędzie 5xx przełącza na mistral_eu tylko gdy włączono auto-fallback @REQ: SUP-GLOBAL-AI-CONFIG', async () => {
    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'vps-secret-token'
    process.env.MISTRAL_API_KEY = 'mistral-secret-token'

    const calls: Array<{ url: string; model: string }> = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const parsed = JSON.parse(String(init?.body || '{}')) as { model: string }
      calls.push({ url, model: parsed.model })
      if (url.includes('185.70.199.41.sslip.io')) {
        return Response.json({ choices: [{ message: { content: '{"category_codes":[],"behavioral_facts":[],"operational_facts":[]}' } }] })
      }
      return Response.json({ choices: [{ message: { content: 'Odpowiedź z Mistral EU' } }] })
    }) as typeof fetch

    setPlatformAiConfigTestOverride({
      sttProvider: 'private_vps',
      redactionProvider: 'private_vps',
      llmProvider: 'private_vps',
      autoFallbackEnabled: false,
      sttFallbackProvider: null,
      llmFallbackProvider: null,
    })

    const provenance = await callEuLlmCompletionWithProvenance([{ role: 'user', content: 'Zanonimizowana notatka' }])
    expect(provenance.model).toBe('qwen2.5-3b-eu')
    expect(provenance.region).toBe('EU')
    expect(calls[0]).toEqual({
      url: 'https://185.70.199.41.sslip.io/v1/chat/completions',
      model: 'qwen2.5:3b',
    })

    // Teraz symulujemy awarię 503 na VPS przy włączonym auto-fallbacku na mistral_eu
    calls.length = 0
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const parsed = JSON.parse(String(init?.body || '{}')) as { model: string }
      calls.push({ url, model: parsed.model })
      if (url.includes('185.70.199.41.sslip.io')) {
        return new Response('Gateway Timeout', { status: 504 })
      }
      return Response.json({ choices: [{ message: { content: 'Szkic z zapasowego Mistral EU' } }] })
    }) as typeof fetch

    setPlatformAiConfigTestOverride({
      sttProvider: 'private_vps',
      redactionProvider: 'private_vps',
      llmProvider: 'private_vps',
      autoFallbackEnabled: true,
      sttFallbackProvider: null,
      llmFallbackProvider: 'mistral_eu',
    })

    const text = await callEuLlmCompletion([{ role: 'user', content: 'Zanonimizowana notatka' }])
    expect(text).toBe('Szkic z zapasowego Mistral EU')
    expect(calls.map((c) => c.url)).toEqual([
      'https://185.70.199.41.sslip.io/v1/chat/completions',
      'https://api.mistral.ai/v1/chat/completions',
    ])

    // Błąd walidacji payloadu (HTTP 400) NIE uruchamia fallbacku
    calls.length = 0
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const parsed = JSON.parse(String(init?.body || '{}')) as { model: string }
      calls.push({ url, model: parsed.model })
      return new Response('Bad Request', { status: 400 })
    }) as typeof fetch

    await expect(callEuLlmCompletion([{ role: 'user', content: 'Błędny format' }])).rejects.toThrow(/status: 400/)
    expect(calls).toHaveLength(1)
  })

  it('twardo blokuje groq_demo (główny i fallback) gdy VOICE_REAL_DATA_PILOT=true lub ALLOW_DEMO_GROQ_FALLBACK!=true @REQ: SUP-GLOBAL-AI-CONFIG @REQ: INFRA-GROQ-DEMO-INTERIM', async () => {
    process.env.GROQ_API_KEY = 'groq-key'
    process.env.ALLOW_DEMO_GROQ_FALLBACK = 'false'

    expect(
      validatePlatformAiConfigInput({
        sttProvider: 'private_vps',
        redactionProvider: 'private_vps',
        llmProvider: 'groq_demo',
        autoFallbackEnabled: false,
        sttFallbackProvider: null,
        llmFallbackProvider: null,
      }),
    ).toMatchObject({ valid: false, code: 'GROQ_DEMO_FORBIDDEN' })

    process.env.ALLOW_DEMO_GROQ_FALLBACK = 'true'
    process.env.VOICE_REAL_DATA_PILOT = 'true'

    expect(
      validatePlatformAiConfigInput({
        sttProvider: 'private_vps',
        redactionProvider: 'private_vps',
        llmProvider: 'private_vps',
        autoFallbackEnabled: true,
        sttFallbackProvider: null,
        llmFallbackProvider: 'groq_demo',
      }),
    ).toMatchObject({ valid: false, code: 'GROQ_DEMO_FORBIDDEN' })

    setPlatformAiConfigTestOverride({
      sttProvider: 'private_vps',
      redactionProvider: 'private_vps',
      llmProvider: 'groq_demo',
      autoFallbackEnabled: false,
      sttFallbackProvider: null,
      llmFallbackProvider: null,
    })

    await expect(callEuLlmCompletion([{ role: 'user', content: 'test' }])).rejects.toThrow(/GROQ_DEMO_FORBIDDEN|ADR-015/)
  })

  it('zwraca diagnostykę zmiennych env wyłącznie jako boolean i bada /health prywatnego VPS po stronie serwera @REQ: SUP-GLOBAL-AI-CONFIG', async () => {
    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'super-secret-bearer-123456'

    const diag = getPlatformAiDiagnostics()
    expect(diag.voicePrivateSttUrl).toBe(true)
    expect(diag.voicePrivateSttToken).toBe(true)
    expect(diag.mistralApiKey).toBe(false)
    expect(JSON.stringify(diag)).not.toContain('super-secret-bearer-123456')

    const requested: string[] = []
    const health = await checkPrivateVpsHealth((async (input: RequestInfo | URL) => {
      requested.push(String(input))
      return Response.json({ status: 'ok' }, { status: 200 })
    }) as typeof fetch)

    expect(requested).toEqual(['https://185.70.199.41.sslip.io/health'])
    expect(health.ok).toBe(true)
    expect(health.status).toBe(200)
    expect(health.latencyMs).toBeGreaterThanOrEqual(0)
  })
})

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PLATFORM_AI_CONFIG, PROVIDERS } from '../../contracts/integration.contract.mjs'
import { AUDIT_REQUIREMENTS, MATRIX, RESOURCES } from '../../contracts/roles.contract.mjs'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  storageFrom: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mocks.adminFrom,
    rpc: mocks.adminRpc,
    storage: { from: mocks.storageFrom },
  }),
}))
vi.mock('@/lib/feature-flags', () => ({
  assertOrgFeatureForApi: async () => null,
  isOrgFeatureEnabled: async () => true,
}))
vi.mock('@/lib/impersonation-guards', () => ({
  isImpersonationSessionActive: () => false,
  safeGetCookieStore: async () => ({}),
}))
vi.mock('next/headers', () => ({ cookies: async () => ({}) }))
vi.mock('next/headers.js', () => ({ cookies: async () => ({}) }))

import { GET as runVoiceCron } from '../../apps/web/src/app/api/cron/process-voice-captures/route'
import { POST as processVoiceDraft } from '../../apps/web/src/app/api/voice/process/route'
import { POST as transcribeVoiceRoute } from '../../apps/web/src/app/api/voice/transcribe/route'
import {
  checkPrivateVpsHealth,
  getPlatformAiConfig,
  getPlatformAiDiagnostics,
  setPlatformAiConfigTestOverride,
  validatePlatformAiConfigInput,
} from '../../apps/web/src/lib/platform-ai-config'
import {
  redactTranscriptPrivately,
  transcribeSpeechWithRouting,
} from '../../apps/web/src/lib/platform-ai-runtime'
import { processNextVoiceProjection } from '../../apps/web/src/lib/voice-projection-worker'

// @REQ: SUP-GLOBAL-AI-CONFIG
// @REQ: INFRA-EU-REGION
// @REQ: INFRA-GROQ-TRANSCRIPTION
// @REQ: VOICE-MEDICAL-STRIP
// @REQ: VOICE-RESIDENT-ASSIGN
// @REQ: SEC-NO-PII-LOGS

const ENV_KEYS = [
  'CRON_SECRET',
  'VOICE_PRIVATE_STT_URL',
  'VOICE_PRIVATE_REDACT_URL',
  'VOICE_PRIVATE_REDACT_TOKEN',
  'VOICE_PRIVATE_STT_TOKEN',
  'MISTRAL_API_KEY',
  'EU_LLM_API_KEY',
  'EU_LLM_ENDPOINT',
  'GROQ_API_KEY',
  'ALLOW_DEMO_GROQ_FALLBACK',
  'VOICE_REAL_DATA_PILOT',
] as const

function mockAuthenticatedNurse() {
  const user = { id: 'nurse-1', app_metadata: { role: 'nurse', organization_id: 'org-1' } }
  mocks.createClient.mockResolvedValue({
    auth: {
      getUser: async () => ({ data: { user } }),
      getClaims: async () => ({ data: { claims: { sub: user.id, aal: 'aal2' } } }),
    },
    rpc: async () => ({ data: true, error: null }),
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              id: 'draft-1',
              resident_id: 'c17c419d-f28a-42b9-bd4d-bda951177633',
              transcript: 'Katarzyna Wiśniewska mieszka przy ul. Słonecznej 18/4 w Warszawie i zjadła obiad.',
              status: 'DRAFT',
            },
            error: null,
          }),
        }),
      }),
    }),
  })
}

describe('Przełącznik transkrypcji STT (UpCloud / Groq), czasy segmentów i bezpieczna redakcja (@REQ: SUP-GLOBAL-AI-CONFIG)', () => {
  const originalFetch = globalThis.fetch
  let savedEnv: Array<readonly [string, string | undefined]> = []

  beforeEach(() => {
    vi.clearAllMocks()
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

  it('definiuje zawężony kontrakt PRIVATE_EOG_VPS (TRANSCRIBE, REDACT) oraz zasób platform_ai_config (RPC_ONLY) @REQ: SUP-GLOBAL-AI-CONFIG', () => {
    const vps = PROVIDERS.find((p: { id: string }) => p.id === 'PRIVATE_EOG_VPS')
    expect(vps).toMatchObject({
      id: 'PRIVATE_EOG_VPS',
      status: 'ACTIVE',
      region: 'EU_POLAND',
      auth: 'BEARER_TOKEN',
      stages: ['TRANSCRIBE', 'REDACT'],
      allowedModels: ['faster-whisper'],
    })
    expect(PLATFORM_AI_CONFIG.sttProviders).toEqual(['private_vps', 'groq'])
    expect(PLATFORM_AI_CONFIG.sttFallbackProvider).toBe('groq')
    expect(PLATFORM_AI_CONFIG.redactFailClosed).toBe(true)
    expect('llmProviders' in PLATFORM_AI_CONFIG).toBe(false)
    expect('redactionProviders' in PLATFORM_AI_CONFIG).toBe(false)
    expect(RESOURCES).toContain('platform_ai_config')
    expect(MATRIX.find((m: { resource: string }) => m.resource === 'platform_ai_config')).toEqual({
      resource: 'platform_ai_config',
      read: ['super_admin'],
      create: [],
      update: [],
      delete: [],
    })
    expect(AUDIT_REQUIREMENTS.mustLog).toContain('PLATFORM_AI_CONFIG_UPDATED')
  })

  it('odczytuje platform_ai_config z bazy i wraca do bezpiecznych wartości domyślnych przy braku rekordu @REQ: SUP-GLOBAL-AI-CONFIG', async () => {
    const row = await getPlatformAiConfig({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                stt_provider: 'groq',
                auto_fallback_enabled: true,
                updated_by: 'admin-uuid',
                updated_at: '2026-12-04T10:00:00Z',
              },
              error: null,
            }),
          }),
        }),
      }),
    })
    expect(row).toEqual({
      sttProvider: 'groq',
      autoFallbackEnabled: true,
      updatedBy: 'admin-uuid',
      updatedAt: '2026-12-04T10:00:00Z',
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
    expect(validatePlatformAiConfigInput({ sttProvider: 'private_vps', autoFallbackEnabled: true })).toEqual({ valid: true })
  })

  it('ujednolica routing STT: przy wyborze UpCloud i wyłączonym fallbacku brak URL-a, tokenu lub awaria VPS daje zero żądań do Groq także w /api/voice/transcribe @REQ: SUP-GLOBAL-AI-CONFIG @REQ: INFRA-GROQ-TRANSCRIPTION', async () => {
    process.env.GROQ_API_KEY = 'groq-key-present'
    setPlatformAiConfigTestOverride({ sttProvider: 'private_vps', autoFallbackEnabled: false })

    const calledUrls: string[] = []
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      calledUrls.push(String(input))
      return new Response('Service Unavailable', { status: 503 })
    }) as unknown as typeof fetch

    const audio = new Blob(['syntetyczne-audio'], { type: 'audio/webm' })

    // 1. Brak VOICE_PRIVATE_STT_URL -> błąd konfiguracji, 0 żądań do Groq w workerze i w /api/voice/transcribe
    await expect(transcribeSpeechWithRouting(audio)).rejects.toThrow('VOICE_STT_CONFIGURATION')
    mockAuthenticatedNurse()
    const formNoUrl = new FormData()
    formNoUrl.set('file', audio, 'test.webm')
    const resNoUrl = await transcribeVoiceRoute(
      new Request('http://localhost/api/voice/transcribe', {
        method: 'POST',
        headers: { authorization: 'Bearer test-jwt' },
        body: formNoUrl,
      }),
    )
    expect(resNoUrl.status).toBeGreaterThanOrEqual(500)
    expect(calledUrls).toHaveLength(0)

    // 2. Brak VOICE_PRIVATE_STT_TOKEN -> 0 żądań do Groq
    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    await expect(transcribeSpeechWithRouting(audio)).rejects.toThrow('VOICE_STT_CONFIGURATION')
    expect(calledUrls).toHaveLength(0)

    // 3. Awaria 503 na UpCloud przy wyłączonym fallbacku -> 0 żądań do Groq
    process.env.VOICE_PRIVATE_STT_TOKEN = 'upcloud-token'
    await expect(transcribeSpeechWithRouting(audio)).rejects.toThrow('VOICE_STT_UNAVAILABLE')
    mockAuthenticatedNurse()
    const formDown = new FormData()
    formDown.set('file', audio, 'test.webm')
    const resDown = await transcribeVoiceRoute(
      new Request('http://localhost/api/voice/transcribe', {
        method: 'POST',
        headers: { authorization: 'Bearer test-jwt' },
        body: formDown,
      }),
    )
    expect(resDown.status).toBeGreaterThanOrEqual(500)
    expect(calledUrls.every((url) => url === 'https://185.70.199.41.sslip.io/v1/private/stt')).toBe(true)
    expect(calledUrls.some((url) => url.includes('groq.com'))).toBe(false)
  })

  it('obsługuje ręczny wybór Groq w workerze i cronie bez konfiguracji STT na UpCloud, a redakcja sprawdza własną konfigurację na swoim etapie @REQ: SUP-GLOBAL-AI-CONFIG @REQ: VOICE-RESIDENT-ASSIGN', async () => {
    process.env.CRON_SECRET = 'cron-secret-test'
    process.env.GROQ_API_KEY = 'groq-key-only'
    setPlatformAiConfigTestOverride({ sttProvider: 'groq', autoFallbackEnabled: false })

    // Brak jakichkolwiek zmiennych VOICE_PRIVATE_STT_* — cron i worker transkrypcji ruszają normalnie
    mocks.adminRpc.mockImplementation(async (fn: string) => {
      if (fn === 'claim_voice_capture') return { data: [], error: null }
      if (fn === 'refresh_due_shift_handovers') return { data: 0, error: null }
      return { data: null, error: null }
    })

    const cronRes = await runVoiceCron(
      new Request('http://localhost/api/cron/process-voice-captures', {
        headers: { authorization: 'Bearer cron-secret-test' },
      }),
    )
    expect(cronRes.status).toBe(200)
    // #434: bez konfiguracji redakcji projekcja nie pobiera zadań (skipped), żeby nie zużywać prób.
    expect(await cronRes.json()).toMatchObject({ capture: 'idle', part: 'idle', projection: 'skipped' })

    // Redakcja sprawdza własną konfigurację na swoim etapie (niezależnie od braku VOICE_PRIVATE_STT_URL)
    await expect(redactTranscriptPrivately('Tekst do redakcji.')).rejects.toThrow('VOICE_REDACTION_CONFIGURATION')

    process.env.VOICE_PRIVATE_REDACT_URL = 'https://185.70.199.41.sslip.io/v1/private/redact'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'upcloud-token'
    const redactFetcher = vi.fn(async () => Response.json({ redacted_transcript: 'Zredagowany tekst.' }))
    expect(await redactTranscriptPrivately('Tekst do redakcji.', { fetcher: redactFetcher as unknown as typeof fetch }))
      .toBe('Zredagowany tekst.')
    expect(redactFetcher).toHaveBeenCalledTimes(1)
  })

  it('wymusza verbose_json dla Groq, zapisuje rzeczywiste czasy segmentów z odpowiedzi i odrzuca odpowiedź bez czasów @REQ: SUP-GLOBAL-AI-CONFIG @REQ: VOICE-RESIDENT-ASSIGN', async () => {
    process.env.GROQ_API_KEY = 'groq-key'
    const audio = new Blob(['syntetyczne-audio'], { type: 'audio/wav' })

    let capturedForm: FormData | null = null
    const validGroqFetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedForm = init?.body as FormData
      return Response.json({
        segments: [
          { start: 0.32, end: 1.95, text: 'Dzień dobry, tutaj mówi Anna Kowalczyk.' },
          { start: 2.15, end: 5.4, text: 'Podopieczny zjadł całe śniadanie.' },
        ],
      })
    })

    const segments = await transcribeSpeechWithRouting(audio, {
      config: { sttProvider: 'groq', autoFallbackEnabled: false },
      fetcher: validGroqFetcher as unknown as typeof fetch,
    })

    expect(capturedForm?.get('response_format')).toBe('verbose_json')
    expect(segments).toEqual([
      { start_ms: 320, end_ms: 1950, text: 'Dzień dobry, tutaj mówi Anna Kowalczyk.' },
      { start_ms: 2150, end_ms: 5400, text: 'Podopieczny zjadł całe śniadanie.' },
    ])

    // Brak tablicy segments (sam text) -> błąd, nigdy sztuczne szacowanie czasu!
    await expect(
      transcribeSpeechWithRouting(audio, {
        config: { sttProvider: 'groq', autoFallbackEnabled: false },
        fetcher: (async () => Response.json({ text: 'Sam tekst bez czasów segmentów.' })) as unknown as typeof fetch,
      }),
    ).rejects.toThrow('VOICE_STT_RESPONSE_INVALID')

    // Segment bez start/end -> błąd!
    await expect(
      transcribeSpeechWithRouting(audio, {
        config: { sttProvider: 'groq', autoFallbackEnabled: false },
        fetcher: (async () => Response.json({ segments: [{ text: 'Brak znaczników czasu' }] })) as unknown as typeof fetch,
      }),
    ).rejects.toThrow('VOICE_STT_RESPONSE_INVALID')
  })

  it('ogranicza automatyczny fallback z UpCloud do Groq wyłącznie do błędu sieci, timeoutu i HTTP 5xx (błąd konfiguracji, 4xx i zły JSON kończą próbę bez Groq) @REQ: SUP-GLOBAL-AI-CONFIG', async () => {
    process.env.GROQ_API_KEY = 'groq-key'
    const audio = new Blob(['syntetyczne-audio-tajne'], { type: 'audio/wav' })

    // 1. Błąd konfiguracji przy włączonym fallbacku -> 0 żądań do Groq
    const spyCfg = vi.fn()
    await expect(
      transcribeSpeechWithRouting(audio, {
        config: { sttProvider: 'private_vps', autoFallbackEnabled: true },
        fetcher: spyCfg as unknown as typeof fetch,
      }),
    ).rejects.toThrow('VOICE_STT_CONFIGURATION')
    expect(spyCfg).not.toHaveBeenCalled()

    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'upcloud-token'

    // 2. HTTP 4xx (400, 401, 422, 429) -> kończy próbę na UpCloud, 0 żądań do Groq
    for (const status of [400, 401, 422, 429]) {
      const urls4xx: string[] = []
      await expect(
        transcribeSpeechWithRouting(audio, {
          config: { sttProvider: 'private_vps', autoFallbackEnabled: true },
          fetcher: (async (input: RequestInfo | URL) => {
            urls4xx.push(String(input))
            return new Response('Client error', { status })
          }) as unknown as typeof fetch,
        }),
      ).rejects.toThrow()
      expect(urls4xx).toEqual(['https://185.70.199.41.sslip.io/v1/private/stt'])
    }

    // 3. Niepoprawna odpowiedź JSON z UpCloud -> kończy próbę na UpCloud, 0 żądań do Groq
    const urlsInvalid: string[] = []
    await expect(
      transcribeSpeechWithRouting(audio, {
        config: { sttProvider: 'private_vps', autoFallbackEnabled: true },
        fetcher: (async (input: RequestInfo | URL) => {
          urlsInvalid.push(String(input))
          return Response.json({ text: 'brak pola segments' })
        }) as unknown as typeof fetch,
      }),
    ).rejects.toThrow('VOICE_STT_RESPONSE_INVALID')
    expect(urlsInvalid).toEqual(['https://185.70.199.41.sslip.io/v1/private/stt'])

    // 4. Błąd sieci, timeout oraz HTTP 503 -> przełączają na Groq verbose_json bez PII w logach
    const transientFailures: Array<() => Promise<Response>> = [
      async () => { throw new TypeError('fetch failed') },
      async () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError') },
      async () => new Response('Bad Gateway', { status: 502 }),
    ]

    for (const triggerFailure of transientFailures) {
      const urls: string[] = []
      const segments = await transcribeSpeechWithRouting(audio, {
        config: { sttProvider: 'private_vps', autoFallbackEnabled: true },
        fetcher: (async (input: RequestInfo | URL) => {
          const target = String(input)
          urls.push(target)
          if (target.includes('185.70.199.41.sslip.io')) return triggerFailure()
          return Response.json({ segments: [{ start: 0.5, end: 2.0, text: 'Transkrypt awaryjny z Groq.' }] })
        }) as unknown as typeof fetch,
      })
      expect(urls).toEqual([
        'https://185.70.199.41.sslip.io/v1/private/stt',
        'https://api.groq.com/openai/v1/audio/transcriptions',
      ])
      expect(segments).toEqual([{ start_ms: 500, end_ms: 2000, text: 'Transkrypt awaryjny z Groq.' }])
    }
  })

  it('regresja fail-closed: po nieudanej redakcji syntetycznego imienia, nazwiska i adresu zatrzymuje zadanie, a LLM otrzymuje zero żądań @REQ: SUP-GLOBAL-AI-CONFIG @REQ: VOICE-MEDICAL-STRIP', async () => {
    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    process.env.VOICE_PRIVATE_REDACT_URL = 'https://185.70.199.41.sslip.io/v1/private/redact'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'upcloud-token'
    process.env.MISTRAL_API_KEY = 'mistral-eu-key'
    process.env.GROQ_API_KEY = 'groq-key'
    process.env.ALLOW_DEMO_GROQ_FALLBACK = 'true'
    setPlatformAiConfigTestOverride({ sttProvider: 'private_vps', autoFallbackEnabled: true })

    const llmRequests: string[] = []
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/redact')) {
        return new Response('Redaction service down', { status: 503 })
      }
      llmRequests.push(url)
      return Response.json({ choices: [{ message: { content: '{}' } }] })
    }) as unknown as typeof fetch

    // Ścieżka 1: /api/voice/process — notatka z syntetycznym imieniem, nazwiskiem i adresem
    mockAuthenticatedNurse()
    const processRes = await processVoiceDraft(
      new NextRequest('http://localhost/api/voice/process', {
        method: 'POST',
        headers: { authorization: 'Bearer test-jwt' },
        body: JSON.stringify({ draftId: 'draft-1' }),
      }),
      { params: Promise.resolve({}) },
    )
    expect(processRes.status).toBe(503)
    expect(llmRequests).toHaveLength(0)

    // Ścieżka 2: worker kolejki voice-projection-worker — zwalnia blokadę i wysyła 0 żądań do LLM
    const releaseCalls: unknown[] = []
    mocks.adminRpc.mockImplementation(async (fn: string, args: unknown) => {
      if (fn === 'claim_voice_segment_projection') {
        return {
          data: {
            token: 'lease-1',
            organization_id: 'org-1',
            segment_id: 'seg-1',
            resident_id: 'c17c419d-f28a-42b9-bd4d-bda951177633',
            source: 'APP',
            scope: 'resident',
            transcript_path: 'org-1/transcripts/cap-1/lease-1/0',
            registry: { residentNames: [], rooms: [], beds: [] },
          },
          error: null,
        }
      }
      if (fn === 'complete_voice_segment_projection') {
        releaseCalls.push(args)
        return { data: true, error: null }
      }
      return { data: null, error: null }
    })
    mocks.adminFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            is: async () => ({ data: [], error: null }),
          }),
        }),
      }),
    })
    mocks.storageFrom.mockReturnValue({
      download: async () => ({
        data: new Blob(['Katarzyna Wiśniewska mieszka przy ul. Słonecznej 18/4 w Warszawie i prosiła o herbatę.']),
        error: null,
      }),
    })

    const workerOutcome = await processNextVoiceProjection()
    expect(workerOutcome).toBe('failed')
    expect(releaseCalls).toEqual([{ p_segment_id: 'seg-1', p_token: 'lease-1', p_result: null }])
    expect(llmRequests).toHaveLength(0)
  })

  it('zwraca diagnostykę zmiennych env wyłącznie jako boolean i bada /health prywatnego VPS po stronie serwera @REQ: SUP-GLOBAL-AI-CONFIG', async () => {
    process.env.VOICE_PRIVATE_STT_URL = 'https://185.70.199.41.sslip.io/v1/private/stt'
    process.env.VOICE_PRIVATE_STT_TOKEN = 'super-secret-bearer-123456'

    const diag = getPlatformAiDiagnostics()
    expect(diag.voicePrivateSttUrl).toBe(true)
    expect(diag.voicePrivateSttToken).toBe(true)
    expect(diag.groqApiKey).toBe(false)
    expect(JSON.stringify(diag)).not.toContain('super-secret-bearer-123456')

    const requested: string[] = []
    const health = await checkPrivateVpsHealth((async (input: RequestInfo | URL) => {
      requested.push(String(input))
      return Response.json({ status: 'ok', model: 'small' }, { status: 200 })
    }) as typeof fetch)

    expect(requested).toEqual(['https://185.70.199.41.sslip.io/health'])
    expect(health.ok).toBe(true)
    expect(health.status).toBe(200)
    expect(health.latencyMs).toBeGreaterThanOrEqual(0)
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * @REQ: SUP-GLOBAL-AI-CONFIG
 *
 * #434 (regresja z #414): konfiguracja STT i redakcji była sprawdzana dopiero po pobraniu zadania
 * z kolejki, więc każdy przebieg crona przy brakującej zmiennej zużywał próbę, a po pięciu próbach
 * nagranie trwale dostawało FAILED. Cron sprawdza konfigurację przed claimem i nie pobiera zadań
 * etapu, którego konfiguracji brakuje.
 */

const mocks = vi.hoisted(() => ({ adminRpc: vi.fn() }))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: mocks.adminRpc,
    from: () => { throw new Error('UNEXPECTED_TABLE_ACCESS') },
    storage: { from: () => { throw new Error('UNEXPECTED_STORAGE_ACCESS') } },
  }),
}))

import { GET as runVoiceCron } from '../../apps/web/src/app/api/cron/process-voice-captures/route'
import { setPlatformAiConfigTestOverride } from '../../apps/web/src/lib/platform-ai-config'

const STT_CLAIMS = ['claim_voice_capture', 'claim_voice_segment_transcription']
const REDACT_CLAIMS = ['claim_voice_segment_projection', 'claim_processed_app_voice_draft']
const ENV = {
  CRON_SECRET: 'cron-secret-test',
  VOICE_PRIVATE_STT_URL: 'https://vps.example.test/v1/private/stt',
  VOICE_PRIVATE_REDACT_URL: 'https://vps.example.test/v1/private/redact',
  VOICE_PRIVATE_STT_TOKEN: 'synthetic-token',
  GROQ_API_KEY: 'synthetic-groq-key',
}

async function runCron() {
  const response = await runVoiceCron(new Request('http://localhost/api/cron/process-voice-captures', {
    headers: { authorization: `Bearer ${ENV.CRON_SECRET}` },
  }))
  const calls = mocks.adminRpc.mock.calls.map(([fn]) => fn as string)
  return { status: response.status, body: await response.json(), calls }
}

describe('Cron kolejki głosowej sprawdza konfigurację przed pobraniem zadania (@REQ: SUP-GLOBAL-AI-CONFIG)', () => {
  beforeEach(() => {
    mocks.adminRpc.mockReset()
    mocks.adminRpc.mockImplementation(async (fn: string) => {
      if (fn === 'claim_voice_capture') return { data: [], error: null }
      if (fn === 'refresh_due_shift_handovers') return { data: 0, error: null }
      return { data: null, error: null }
    })
    for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value)
    setPlatformAiConfigTestOverride({ sttProvider: 'private_vps', autoFallbackEnabled: false })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    setPlatformAiConfigTestOverride(null)
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('@REQ: SUP-GLOBAL-AI-CONFIG - przy pełnej konfiguracji pobiera zadania wszystkich etapów', async () => {
    const { status, calls } = await runCron()
    expect(status).toBe(200)
    expect(calls).toEqual(expect.arrayContaining([...STT_CLAIMS, ...REDACT_CLAIMS]))
  })

  it('@REQ: SUP-GLOBAL-AI-CONFIG - brak URL-a STT na UpCloud: zero claimów transkrypcji, redakcja działa dalej', async () => {
    vi.stubEnv('VOICE_PRIVATE_STT_URL', undefined)
    const { status, body, calls } = await runCron()
    expect(calls).not.toEqual(expect.arrayContaining([STT_CLAIMS[0]]))
    expect(calls).not.toEqual(expect.arrayContaining([STT_CLAIMS[1]]))
    expect(calls).toEqual(expect.arrayContaining(REDACT_CLAIMS))
    expect(body).toMatchObject({ capture: 'skipped', part: 'skipped' })
    expect(status).toBe(200)
  })

  it('@REQ: SUP-GLOBAL-AI-CONFIG - brak tokenu UpCloud blokuje claim transkrypcji', async () => {
    vi.stubEnv('VOICE_PRIVATE_STT_TOKEN', undefined)
    vi.stubEnv('VOICE_PRIVATE_REDACT_TOKEN', undefined)
    const { body, calls } = await runCron()
    for (const claim of [...STT_CLAIMS, ...REDACT_CLAIMS]) expect(calls).not.toContain(claim)
    expect(body).toMatchObject({ capture: 'skipped', part: 'skipped', projection: 'skipped', selectedWeb: 'skipped' })
  })

  it('@REQ: SUP-GLOBAL-AI-CONFIG - brak URL-a redakcji: zero claimów projekcji i raportu z aplikacji', async () => {
    vi.stubEnv('VOICE_PRIVATE_REDACT_URL', undefined)
    const { body, calls } = await runCron()
    for (const claim of REDACT_CLAIMS) expect(calls).not.toContain(claim)
    expect(calls).toEqual(expect.arrayContaining(STT_CLAIMS))
    expect(body).toMatchObject({ projection: 'skipped', selectedWeb: 'skipped' })
  })

  it('@REQ: SUP-GLOBAL-AI-CONFIG - wybrany Groq bez GROQ_API_KEY: zero claimów transkrypcji', async () => {
    setPlatformAiConfigTestOverride({ sttProvider: 'groq', autoFallbackEnabled: false })
    vi.stubEnv('GROQ_API_KEY', undefined)
    const { body, calls } = await runCron()
    for (const claim of STT_CLAIMS) expect(calls).not.toContain(claim)
    expect(body).toMatchObject({ capture: 'skipped', part: 'skipped' })
  })

  it('@REQ: SUP-GLOBAL-AI-CONFIG @REQ: SEC-NO-PII-LOGS - pominięcie zostawia techniczny ślad bez treści', async () => {
    vi.stubEnv('VOICE_PRIVATE_REDACT_URL', undefined)
    await runCron()
    const lines = vi.mocked(console.warn).mock.calls.map((args) => args.join(' '))
    expect(lines).toContain('[VOICE-QUEUE-CONFIG] stage=REDACT reason=CONFIGURATION_MISSING')
    expect(vi.mocked(console.warn).mock.calls.every((args) => args.every((arg) => typeof arg === 'string'))).toBe(true)
  })
})

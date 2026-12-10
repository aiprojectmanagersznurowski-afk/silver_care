import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import vercelConfig from '../../apps/web/vercel.json'

const mocks = vi.hoisted(() => ({
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  storageFrom: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mocks.adminFrom,
    rpc: mocks.adminRpc,
    storage: { from: mocks.storageFrom },
  }),
}))

import { GET as runOutboxCron } from '../../apps/web/src/app/api/cron/process-outbox/route'
import { GET as runVoiceCron } from '../../apps/web/src/app/api/cron/process-voice-captures/route'

describe('Harmonogram i autoryzacja endpointów cron (@REQ: VOICE-RETENTION @REQ: NTF-REPORT-READY)', () => {
  const originalCronSecret = process.env.CRON_SECRET

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.adminRpc.mockImplementation(async (fn: string) => {
      if (fn === 'fetch_pending_outbox_notifications') return { data: [], error: null }
      if (fn === 'claim_voice_capture') return { data: [], error: null }
      if (fn === 'refresh_due_shift_handovers') return { data: 0, error: null }
      return { data: null, error: null }
    })
  })

  afterEach(() => {
    if (originalCronSecret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = originalCronSecret
  })

  it('@REQ: VOICE-RETENTION @REQ: NTF-REPORT-READY - vercel.json deklaruje cykliczne wywołania obu endpointów crona', () => {
    const crons = (vercelConfig as { crons?: Array<{ path: string; schedule: string }> }).crons ?? []
    expect(crons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/api/cron/process-voice-captures', schedule: expect.any(String) }),
        expect.objectContaining({ path: '/api/cron/process-outbox', schedule: expect.any(String) }),
      ]),
    )
  })

  it('@REQ: VOICE-RETENTION @REQ: NTF-REPORT-READY - oba endpointy działają fail-closed i odrzucają żądanie przy braku skonfigurowanego CRON_SECRET', async () => {
    delete process.env.CRON_SECRET

    const voiceRes = await runVoiceCron(
      new Request('http://localhost/api/cron/process-voice-captures', {
        headers: { authorization: 'Bearer dowolny-token' },
      }),
    )
    const outboxRes = await runOutboxCron(
      new Request('http://localhost/api/cron/process-outbox', {
        headers: { authorization: 'Bearer dowolny-token' },
      }),
    )

    expect(voiceRes.status).toBe(401)
    expect(outboxRes.status).toBe(401)
    expect(mocks.adminRpc).not.toHaveBeenCalled()
  })

  it('@REQ: VOICE-RETENTION @REQ: NTF-REPORT-READY - oba endpointy odrzucają wywołanie bez nagłówka lub z błędnym CRON_SECRET i przepuszczają poprawny Bearer', async () => {
    process.env.CRON_SECRET = 'test-cron-secret-value'

    for (const headers of [undefined, { authorization: 'Bearer bledny-sekret' }]) {
      const voiceRes = await runVoiceCron(
        new Request('http://localhost/api/cron/process-voice-captures', { headers }),
      )
      const outboxRes = await runOutboxCron(
        new Request('http://localhost/api/cron/process-outbox', { headers }),
      )
      expect(voiceRes.status).toBe(401)
      expect(outboxRes.status).toBe(401)
    }
    expect(mocks.adminRpc).not.toHaveBeenCalled()

    const okHeaders = { authorization: 'Bearer test-cron-secret-value' }
    const voiceOk = await runVoiceCron(
      new Request('http://localhost/api/cron/process-voice-captures', { headers: okHeaders }),
    )
    const outboxOk = await runOutboxCron(
      new Request('http://localhost/api/cron/process-outbox', { headers: okHeaders }),
    )

    expect(voiceOk.status).toBe(200)
    expect(outboxOk.status).toBe(200)
  })
})

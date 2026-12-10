import { NextRequest } from 'next/server'
import { NO_FAMILY_REPORT_DATA } from '../../packages/contracts/src/prompts'
import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(), from: vi.fn(), adminFrom: vi.fn(), complete: vi.fn(), redact: vi.fn(), save: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: mocks.adminFrom }) }))
vi.mock('@/lib/feature-flags', () => ({ assertOrgFeatureForApi: async () => null, isOrgFeatureEnabled: async () => true }))
vi.mock('@/lib/impersonation-guards', () => ({ isImpersonationSessionActive: () => false, safeGetCookieStore: async () => ({}) }))
vi.mock('next/headers', () => ({ cookies: async () => ({}) }))
vi.mock('next/headers.js', () => ({ cookies: async () => ({}) }))
vi.mock('@/lib/llm-client', () => ({ callLlmCompletion: mocks.complete }))
vi.mock('@/lib/voice-private-speech', () => ({ readSpeechConfiguration: () => ({}), redactPrivately: mocks.redact }))
vi.mock('@/lib/voice-process-persistence', () => ({ saveProcessedVoiceDraft: mocks.save }))

import { POST } from '../../apps/web/src/app/api/voice/process/route'
import { POST as submit } from '../../apps/web/src/app/api/voice/submit/route'

const user = { id: 'staff-1', app_metadata: { role: 'nurse', organization_id: 'our-site' } }
const draft = { id: 'draft-1', resident_id: 'resident-1', transcript: 'Anna Testowa zjadła obiad.', status: 'DRAFT' }

function session(aal: string) {
  mocks.createClient.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user } }), getClaims: async () => ({ data: { claims: { sub: user.id, aal } } }) },
    from: mocks.from, rpc: async () => ({ data: false }),
  })
}

function request() {
  return new NextRequest('http://localhost/api/voice/process', {
    method: 'POST', headers: { authorization: 'Bearer fixture' }, body: JSON.stringify({ draftId: draft.id }),
  })
}

const route = { params: Promise.resolve({}) }
const groqModel = 'groq/llama-3.3-70b-versatile'
const llm = (text: string) => ({ text, model: groqModel })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.from.mockReturnValue({ select: () => ({ eq: () => ({ single: async () => ({ data: draft }) }) }) })
  mocks.save.mockResolvedValue({ success: true })
})

it('odmawia bez MFA przed odczytem szkicu @REQ: SEC-MFA-STAFF', async () => {
  session('aal1')
  expect((await POST(request(), route)).status).toBe(403)
  expect(mocks.from).not.toHaveBeenCalled()
  expect(mocks.complete).not.toHaveBeenCalled()
})

it('zachowuje szkic i nie wywołuje modelu bez działającej redakcji @REQ: VOICE-MEDICAL-STRIP', async () => {
  session('aal2')
  mocks.redact.mockRejectedValue(new Error('VOICE_REDACTION_UNAVAILABLE'))
  expect((await POST(request(), route)).status).toBe(503)
  expect(mocks.complete).not.toHaveBeenCalled()
  expect(mocks.save).not.toHaveBeenCalled()
})

it('przekazuje klasyfikatorowi tekst po prywatnej redakcji @REQ: VOICE-ZERO-GUESSING', async () => {
  session('aal2')
  mocks.redact.mockResolvedValue('Podopieczna zjadła obiad.')
  mocks.complete.mockResolvedValueOnce(llm(JSON.stringify({ behavioral: 'Zjadła obiad.' })))
    .mockResolvedValueOnce(llm('Twój bliski zjadł obiad.'))
  expect((await POST(request(), route)).status).toBe(200)
  expect(mocks.complete.mock.calls[0][0][1].content).toBe('Podopieczna zjadła obiad.')
})

// ADR-024 (#377): ai_model to model faktycznie użyty, a nie wartość z REPORT_LLM_MODEL/EU_LLM_MODEL,
// która zapisywała nazwę modelu Mistrala także dla raportów wygenerowanych przez Groq.
it('zapisuje w ai_model model, który wygenerował raport dla bliskich @REQ: SEC-AI-LLM-EGRESS', async () => {
  session('aal2')
  mocks.redact.mockResolvedValue('Podopieczna zjadła obiad.')
  mocks.complete.mockResolvedValueOnce({ text: JSON.stringify({ behavioral: 'Zjadła obiad.' }), model: 'groq/classifier-fixture' })
    .mockResolvedValueOnce({ text: 'Twój bliski zjadł obiad.', model: groqModel })
  expect((await POST(request(), route)).status).toBe(200)
  expect(mocks.save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ aiModel: groqModel }))
})

it('bez raportu dla bliskich ai_model nie wskazuje żadnego modelu językowego @REQ: SEC-AI-LLM-EGRESS', async () => {
  session('aal2')
  mocks.redact.mockResolvedValue('Odnotowano zdarzenie.')
  mocks.complete.mockResolvedValueOnce(llm(JSON.stringify({ medication_event: 'refused' })))
  mocks.save.mockResolvedValue({ success: true, reportContent: null })
  expect((await POST(request(), route)).status).toBe(200)
  expect(mocks.save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ aiModel: 'rule-based-no-data-v1' }))
})

it('zapisuje zdarzenie lekowe bez treści dla bliskich @REQ: VOICE-MEDICAL-STRIP', async () => {
  session('aal2')
  mocks.redact.mockResolvedValue('Odnotowano zdarzenie.')
  mocks.complete.mockResolvedValueOnce(llm(JSON.stringify({ medication_event: 'refused' })))
  mocks.save.mockResolvedValue({ success: true, reportContent: null })

  const response = await POST(request(), route)

  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    report: null, reportNotice: NO_FAMILY_REPORT_DATA, medication_event: 'refused',
  })
  expect(mocks.save).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    dailyLogData: expect.objectContaining({ medication_event: 'refused' }),
    reportContent: expect.objectContaining({ text: '' }),
  }))
  expect(mocks.complete).toHaveBeenCalledTimes(1)
})

it.each([true, false])('ponowienie zwraca dostępny szkic i własny wpis lekowy (%s) @REQ: REPORT-APPROVAL @REQ: VOICE-DRAFT-ISOLATION', async (reportVisible) => {
  session('aal2')
  const reportText = 'Zjadła obiad.'
  const reportFilter = vi.fn().mockReturnThis()
  const logFilter = vi.fn().mockReturnThis()
  const reportQuery = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    or: reportFilter, order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    maybeSingle: async () => ({ data: reportVisible ? { content: { text: reportText } } : null }),
  }
  const logQuery = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), contains: logFilter,
    maybeSingle: async () => ({ data: { data: { medication_event: 'refused', medication_alert_requires_confirmation: true } } }),
  }
  mocks.from.mockImplementation((table: string) => {
    if (table === 'daily_reports') return reportQuery
    if (table === 'daily_logs') return logQuery
    return { select: () => ({ eq: () => ({ single: async () => ({ data: { ...draft, status: 'PROCESSED' } }) }) }) }
  })

  const response = await POST(request(), route)

  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    report: reportVisible ? reportText : null, idempotent: true,
    reportNotice: reportVisible ? null : expect.any(String),
    medication_event: 'refused', medication_alert_requires_confirmation: true,
  })
  expect(reportFilter).toHaveBeenCalledWith(expect.stringContaining(JSON.stringify({ draft_ids: [draft.id] })))
  expect(logQuery.eq).toHaveBeenCalledWith('nurse_id', user.id)
  expect(logFilter).toHaveBeenCalledWith('data', { draft_id: draft.id })
  expect(mocks.complete).not.toHaveBeenCalled()
  expect(mocks.save).not.toHaveBeenCalled()
})

function submission() {
  return new NextRequest('http://localhost/api/voice/submit', {
    method: 'POST', headers: { authorization: 'Bearer fixture' },
    body: JSON.stringify({ resident_id: draft.resident_id, client_uuid: 'client-1' }),
  })
}

it('odrzuca wysłanie dawnego szkicu bez MFA @REQ: SEC-MFA-STAFF', async () => {
  session('aal1')
  const post = submit as typeof POST
  expect((await post(submission(), route)).status).toBe(403)
  expect(mocks.adminFrom).not.toHaveBeenCalled()
})

it('szuka poprzedniego zgłoszenia tylko dla autora i podopiecznego @REQ: VOICE-DRAFT-ISOLATION', async () => {
  session('aal2')
  const existing = { id: draft.id, async_status: 'QUEUED' }
  const match = vi.fn(() => ({ maybeSingle: async () => ({ data: existing }) }))
  mocks.adminFrom.mockImplementation((table: string) => table === 'residents' ? {
    select: () => ({ eq: () => ({ single: async () => ({ data: { organization_id: 'our-site' } }) }) }),
  } : { select: () => ({ match }) })
  const post = submit as typeof POST
  expect((await post(submission(), route)).status).toBe(202)
  expect(match).toHaveBeenCalledWith({ client_uuid: 'client-1', nurse_id: user.id, resident_id: draft.resident_id })
})

import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * @REQ: SEC-NO-PII-LOGS
 *
 * #376 (audyt SEC-AI-001): logi zaproszeń nie zawierają adresu e-mail odbiorcy,
 * linku zaproszenia ani tokenu, także gdy dostawca poczty lub Supabase Auth
 * zwracają je w treści błędu. W logach zostają kody techniczne.
 * Dane w teście są syntetyczne.
 */

const EMAIL = 'kierownik.syntetyczny@example.test'
const TOKEN = 'SYNTH-TOKEN-7f3a'
const ACTION_LINK = `https://auth.example.test/verify?token=${TOKEN}&type=invite`
const REGISTER_URL = `https://app.example.test/register?token=${TOKEN}`
const FORBIDDEN = [EMAIL, TOKEN, 'accept-invite?url=', encodeURIComponent(ACTION_LINK)]

const generateLink = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ auth: { admin: { generateLink } } }),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const { sendAdminInviteEmail } = await import('../../apps/web/src/lib/org-admin-invite')
const { sendFamilyInviteEmail } = await import('../../apps/web/src/lib/family-invite-helpers')

const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => undefined),
)

function loggedText(): string {
  return consoleSpies
    .flatMap((spy) => spy.mock.calls)
    .map((args) => args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 5 }))).join(' '))
    .join('\n')
}

function expectNoPiiInLogs() {
  const text = loggedText()
  for (const value of FORBIDDEN) expect(text).not.toContain(value)
}

const familyAdminClient = {
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { name: 'Placówka testowa' } }) }) }) }),
}

describe('Logi zaproszeń bez danych osobowych i linków (@REQ: SEC-NO-PII-LOGS)', () => {
  const fetchSpy = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchSpy)
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.example.test')
    vi.stubEnv('EMAIL_PROVIDER_KEY', 'synthetic-mail-key')
    generateLink.mockResolvedValue({ data: { properties: { action_link: ACTION_LINK } }, error: null })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    fetchSpy.mockReset()
    generateLink.mockReset()
    consoleSpies.forEach((spy) => spy.mockClear())
  })

  it('udana wysyłka zaproszenia kierownika nie loguje adresu @REQ: SEC-NO-PII-LOGS', async () => {
    fetchSpy.mockResolvedValue(new Response('{}', { status: 200 }))

    const res = await sendAdminInviteEmail(EMAIL, 'Placówka testowa')

    expect(res.emailSent).toBe(true)
    expect(res.inviteUrl).toContain('accept-invite?url=')
    expectNoPiiInLogs()
  })

  it('brak klucza poczty nie wypisuje linku zaproszenia do logu @REQ: SEC-NO-PII-LOGS', async () => {
    vi.stubEnv('EMAIL_PROVIDER_KEY', '')

    const res = await sendAdminInviteEmail(EMAIL, 'Placówka testowa')

    expect(res.emailSent).toBe(false)
    expect(res.inviteUrl).toContain(encodeURIComponent(ACTION_LINK))
    expect(fetchSpy).not.toHaveBeenCalled()
    expectNoPiiInLogs()
  })

  it('błąd dostawcy poczty loguje status, nie treść odpowiedzi @REQ: SEC-NO-PII-LOGS', async () => {
    fetchSpy.mockResolvedValue(new Response(`{"errors":["invalid recipient ${EMAIL}"]}`, { status: 422 }))

    const res = await sendAdminInviteEmail(EMAIL, 'Placówka testowa')

    expect(res.emailSent).toBe(false)
    expect(loggedText()).toContain('422')
    expectNoPiiInLogs()
  })

  it('wyjątek wysyłki nie loguje treści błędu z adresem @REQ: SEC-NO-PII-LOGS', async () => {
    fetchSpy.mockRejectedValue(new TypeError(`fetch failed for ${EMAIL} via ${ACTION_LINK}`))

    const res = await sendAdminInviteEmail(EMAIL, 'Placówka testowa')

    expect(res.emailSent).toBe(false)
    expectNoPiiInLogs()
  })

  it('błąd generowania linku loguje kod techniczny, nie adres @REQ: SEC-NO-PII-LOGS', async () => {
    const authError = Object.assign(new Error(`User ${EMAIL} already registered`), { status: 422, code: 'email_exists' })
    generateLink.mockResolvedValue({ data: null, error: authError })

    const res = await sendAdminInviteEmail(EMAIL, 'Placówka testowa')

    expect(res).toMatchObject({ inviteUrl: null, emailSent: false })
    expect(loggedText()).toContain('email_exists')
    expectNoPiiInLogs()
  })

  it('błąd dostawcy przy zaproszeniu bliskiego loguje status, nie treść @REQ: SEC-NO-PII-LOGS', async () => {
    fetchSpy.mockResolvedValue(new Response(`recipient ${EMAIL} rejected, link ${REGISTER_URL}`, { status: 400 }))

    const sent = await sendFamilyInviteEmail({ email: EMAIL, orgId: 'org-uuid', registerUrl: REGISTER_URL, adminClient: familyAdminClient })

    expect(sent).toBe(false)
    expect(loggedText()).toContain('400')
    expectNoPiiInLogs()
  })

  it('wyjątek przy zaproszeniu bliskiego nie loguje treści błędu @REQ: SEC-NO-PII-LOGS', async () => {
    fetchSpy.mockRejectedValue(new TypeError(`fetch failed for ${EMAIL}`))

    const sent = await sendFamilyInviteEmail({ email: EMAIL, orgId: null, registerUrl: REGISTER_URL, adminClient: familyAdminClient })

    expect(sent).toBe(false)
    expectNoPiiInLogs()
  })
})

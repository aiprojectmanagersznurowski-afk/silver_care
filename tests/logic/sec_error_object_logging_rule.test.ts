import { describe, expect, it } from 'vitest'
import * as guard from '../../tools/guard-core.mjs'

const { checkWrite, kkConfig } = guard

/**
 * @REQ: SEC-NO-PII-LOGS
 *
 * #385: AC2 „Obsługa błędów operuje na identyfikatorach UUID i kodach technicznych”.
 * Cały obiekt błędu albo jego `message` w logu przenosi treść z Supabase Auth, PostgREST
 * i dostawców (adres e-mail, wartości z zapytania). Do logu trafia nazwa i kod błędu.
 * Zastane pliki (dług z 2026-12-04) są w allowIn i lista może tylko maleć — kolejne
 * partie #385 usuwają z niej pliki po poprawce.
 */
const FILE = 'apps/web/src/app/api/example/route.ts'
const RULE = 'adr008-error-object-logging'

const DEBT_2026_12_04 = [
  'actions/iam.ts', 'actions/impersonation.ts', 'actions/organizations.ts', 'actions/resident-lifecycle.ts',
  'actions/staff-management.ts', 'actions/system-status.ts',
  'app/(admin)/admin/facility/FacilityManagementScreen.tsx', 'app/(admin)/admin/iam/page.tsx',
  'app/(admin)/admin/organizations/page.tsx', 'app/(admin)/admin/staff/page.tsx',
  'app/(admin)/error.tsx', 'app/(family)/error.tsx', 'app/(staff)/error.tsx',
  'app/api/admin/messages/route.ts', 'app/api/facility/beds/assign/route.ts', 'app/api/facility/beds/deactivate/route.ts',
  'app/api/facility/beds/unassign/route.ts', 'app/api/family/invite/route.ts', 'app/api/family/invite/validate/route.ts',
  'app/api/family/register/route.ts', 'app/api/messages/route.ts', 'app/api/places/autocomplete/route.ts',
  'app/api/residents/[id]/agenda/route.ts', 'app/api/residents/[id]/report/latest/route.ts',
  'app/api/staff/invite/route.ts', 'app/auth/callback/route.ts',
  'components/CommunicationWidget.tsx', 'components/FamilyMessageForm.tsx', 'components/ManageResidentBedDialog.tsx',
  'components/MediaUploader.tsx', 'components/PwaRegister.tsx', 'components/ResidentZsnCheckbox.tsx',
  'components/facility/AssignBedDialog.tsx', 'components/facility/BedList.tsx',
  'hooks/useAgenda.ts', 'hooks/useLatestReport.ts',
  'lib/api-errors.ts', 'lib/iam-actions-helpers.ts', 'lib/staff-management-helpers.ts',
].map((path) => `apps/web/src/${path}`)

const ALWAYS_ALLOWED = ['/tests/', '.test.', 'docs/', 'e2e/']

const rule = () => kkConfig.forbiddenPatterns.find((p: { id: string }) => p.id === RULE)
const blocked = (code: string, file = FILE) => {
  const res = checkWrite(file, code)
  return res.blocked && res.rule === RULE
}

describe('Reguła adr008-error-object-logging (@REQ: SEC-NO-PII-LOGS)', () => {
  it('reguła istnieje i jest blokująca @REQ: SEC-NO-PII-LOGS', () => {
    expect(rule()).toBeDefined()
    expect(rule().severity).not.toBe('warn')
  })

  it('blokuje cały obiekt błędu jako argument logu @REQ: SEC-NO-PII-LOGS', () => {
    for (const code of [
      "console.error('Błąd provisioningu placówki:', rpcErr)",
      "console.error('API error:', error)",
      "console.warn('x', err)",
      "console.error(error)",
      "console.error('x', e)",
      "console.log('Create user error:', createError)",
    ]) {
      expect(blocked(code), code).toBe(true)
    }
  })

  it('blokuje message błędu w argumencie i w szablonie @REQ: SEC-NO-PII-LOGS', () => {
    expect(blocked("console.error('x', error.message)")).toBe(true)
    expect(blocked('console.error(`DailyReport API error: ${error.message}`)')).toBe(true)
  })

  it('przepuszcza kody techniczne, statusy i pomocnik errorCodeForLog @REQ: SEC-NO-PII-LOGS', () => {
    for (const code of [
      "console.error('[SHIFT_TASK_ASSIGN_FAIL]', error.code)",
      "console.error('[ADMIN_INVITE] unexpected', errorCodeForLog(err))",
      "console.error('[FAMILY_INVITE] mail_provider_rejected status', providerStatus)",
      "console.info('[ADMIN_INVITE] sent')",
      "console.warn('[IMPORT] rows', errors.length)",
    ]) {
      expect(blocked(code), code).toBe(false)
    }
  })

  it('nie dotyczy testów E2E i testów logiki @REQ: SEC-NO-PII-LOGS', () => {
    expect(blocked("console.error('x', err)", 'e2e/roles/example.spec.ts')).toBe(false)
    expect(blocked("console.error('x', err)", 'tests/logic/example.test.ts')).toBe(false)
  })

  it('lista zastanych plików (dług z 2026-12-04) może tylko maleć @REQ: SEC-NO-PII-LOGS', () => {
    for (const entry of rule().allowIn || []) {
      expect([...ALWAYS_ALLOWED, ...DEBT_2026_12_04], `nowy wyjątek „${entry}”`).toContain(entry)
    }
  })
})

// Review #387 (Darek, 2026-12-04): skan w verify.sh nie może powielać w logu CI treści linii,
// w której reguła znalazła adres albo sekret. Wynik: ścieżka, numer linii i identyfikator reguły.
describe('Wynik skanu reguł w verify.sh bez treści kodu (@REQ: SEC-NO-PII-LOGS)', () => {
  const SECRET_LINE = "console.error('kierownik.syntetyczny@example.test SYNTH-SECRET-9c1d', err)"
  const formatRuleScan = (guard as Record<string, unknown>).formatRuleScan as
    ((rule: unknown, path: string, text: string) => string[]) | undefined

  it('skan zwraca ścieżkę, linię i regułę, bez treści linii @REQ: SEC-NO-PII-LOGS', () => {
    expect(typeof formatRuleScan).toBe('function')
    const out = formatRuleScan!(rule(), 'apps/web/src/lib/example.ts', `const a = 1\n${SECRET_LINE}\n`)
    expect(out).toEqual([`apps/web/src/lib/example.ts:2: [${RULE}]`])
    expect(out.join('\n')).not.toContain('example.test')
    expect(out.join('\n')).not.toContain('SYNTH-SECRET')
  })

  it('skan reguły callArgs sprawdza argumenty wywołania, nie każdą nazwę w pliku @REQ: SEC-NO-PII-LOGS', () => {
    const pii = kkConfig.forbiddenPatterns.find((p: { id: string }) => p.id === 'adr008-pii-logging')
    const text = "const adminEmail = form.email\nconsole.info('[X] sent', count)\nconsole.error('[X]', fn(a), adminEmail)\n"
    expect(formatRuleScan!(pii, 'apps/web/src/lib/example.ts', text)).toEqual(['apps/web/src/lib/example.ts:3: [adr008-pii-logging]'])
  })
})

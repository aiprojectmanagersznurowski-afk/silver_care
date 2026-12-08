import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { OPERATIONAL_REPORT_ENGINE } from '@silvercare/contracts/src/generated/voice'
import postgres from 'postgres'
import { createClient } from '../apps/web/node_modules/@supabase/supabase-js'
import { LoginPage } from './page-objects/LoginPage'
import { OperationalReportsPage } from './page-objects/OperationalReportsPage'
import { StaffMfaPage } from './page-objects/StaffMfaPage'

test('@REQ: VOICE-DOCK-REPORTS @REQ: SEC-MFA-STAFF — filtrowanie, paginacja >100, MFA i rola nurse', async ({ page, isMobile }) => {
  test.setTimeout(120_000)
  const dbUrl = process.env.DATABASE_URL!
  const apiUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)!
  const sql = postgres(dbUrl, { prepare: false })
  const api = createClient(apiUrl, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const org = randomUUID()
  const adminEmail = `reports-admin-${org}@example.test`
  const nurseEmail = `reports-nurse-${org}@example.test`
  const password = `Test-${randomUUID()}!`
  const [catA, catB] = OPERATIONAL_REPORT_ENGINE.defaultCategories
  let adminId: string | undefined
  let nurseId: string | undefined

  try {
    await sql`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Placówka paginacja')`
    const [adminRes, nurseRes] = await Promise.all([
      api.auth.admin.createUser({
        email: adminEmail, password, email_confirm: true,
        app_metadata: { role: 'org_admin', organization_id: org },
      }),
      api.auth.admin.createUser({
        email: nurseEmail, password, email_confirm: true,
        app_metadata: { role: 'nurse', organization_id: org },
      }),
    ])
    if (adminRes.error || !adminRes.data.user || nurseRes.error || !nurseRes.data.user) {
      throw new Error('Cannot create test users')
    }
    adminId = adminRes.data.user.id
    nurseId = nurseRes.data.user.id

    // 105 raportów: 1 najstarszy (APPROVED, catB, unikalna treść) + 104 nowsze (DRAFT, catA)
    const rows = Array.from({ length: 105 }, (_, idx) => {
      const isOldest = idx === 0
      const end = new Date(Date.UTC(2026, 0, 1, 0, idx, 0)).toISOString()
      const start = new Date(Date.UTC(2026, 0, 1, 0, idx, 0) - 3600_000).toISOString()
      return {
        organization_id: org,
        category_code: isOldest ? catB.code : catA.code,
        period_start: start,
        period_end: end,
        source_event_ids: '{}',
        content: { summary: isOldest ? 'Najstarszy raport archiwalny kuchni' : `Raport bieżący ${idx}` },
        status: isOldest ? 'APPROVED' : 'DRAFT',
        ai_model: 'fixture',
        ai_prompt_version: 'fixture',
        ai_generated_at: end,
      }
    })
    const inserted = await sql`
      INSERT INTO public.operational_reports ${sql(rows)}
      RETURNING id, status
    `
    const oldestId = inserted.find((r) => r.status === 'APPROVED')!.id

    const login = new LoginPage(page)
    const mfa = new StaffMfaPage(page)
    const nav = new OperationalReportsPage(page)
    await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 1440, height: 900 })

    await login.goto()
    await login.login(adminEmail, password)
    await mfa.expectChallenge()

    // Wymagana MFA przy bezpośrednim wejściu przed zapisem TOTP
    await page.goto('/admin/reports/operational')
    await mfa.expectChallenge()
    await expect(page.getByRole('heading', { name: 'Raporty operacyjne', exact: true })).toHaveCount(0)

    await page.goto('/admin')
    await mfa.expectChallenge()
    await mfa.enrollTotp()
    await expect(page).toHaveURL(/\/admin\/?$/)

    await nav.navigateFromAdminMenu(isMobile)
    await expect(page.getByTestId('list-pagination-summary')).toContainText('1–20 z 105')

    // Bezpośredni link do raportu starszego niż 100 ostatnich
    await page.goto(`/admin/reports/operational/${oldestId}`)
    await expect(page.getByRole('region', { name: 'Treść raportu' }).getByText('Najstarszy raport archiwalny kuchni')).toBeVisible()
    await nav.expectAdminSidebarActive(isMobile)

    // Nieprawidłowy identyfikator raportu
    await page.goto('/admin/reports/operational/nieprawidlowy-id')
    await expect(page.getByText('Nie znaleziono raportu', { exact: true })).toBeVisible()

    // Powrót na listę i filtrowanie
    await page.getByRole('link', { name: 'Wróć do raportów operacyjnych', exact: true }).click()
    await page.getByLabel('Szukaj raportów operacyjnych').fill('archiwalny kuchni')
    await expect(page.getByText(catB.label)).toBeVisible()
    await expect(page.getByTestId('list-pagination-summary')).toHaveCount(0)

    // Brak wyników filtrowania
    await page.getByLabel('Szukaj raportów operacyjnych').fill('nieistniejąca fraza xyz')
    await expect(page.getByText('Brak raportów spełniających kryteria', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Wyczyść filtry', exact: true }).click()
    await expect(page.getByTestId('list-pagination-summary')).toContainText('1–20 z 105')

    // Rola nurse na /staff/reports/operational i bezpośredni link do najstarszego raportu
    await page.context().clearCookies()
    await login.goto()
    await login.login(nurseEmail, password)
    await mfa.expectChallenge()
    await mfa.enrollTotp()
    await expect(page).toHaveURL(/\/staff\/?$/)
    await page.goto('/staff/reports/operational')
    await nav.expectStaffSidebarActive(isMobile)
    await page.goto(`/staff/reports/operational/${oldestId}`)
    await expect(page.getByRole('region', { name: 'Treść raportu' }).getByText('Najstarszy raport archiwalny kuchni')).toBeVisible()
    await page.getByRole('link', { name: 'Wróć do raportów operacyjnych', exact: true }).click()
    await expect(page).toHaveURL(/\/staff\/reports\/operational\/?$/)
  } finally {
    await sql`DELETE FROM public.operational_reports WHERE organization_id = ${org}`
    if (adminId) await api.auth.admin.deleteUser(adminId)
    if (nurseId) await api.auth.admin.deleteUser(nurseId)
    await sql`DELETE FROM public.organizations WHERE id = ${org}
      AND NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE organization_id = organizations.id)`
    await sql.end()
  }
})

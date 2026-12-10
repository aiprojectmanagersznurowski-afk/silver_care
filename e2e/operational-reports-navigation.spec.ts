import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { OPERATIONAL_REPORT_ENGINE } from '@silvercare/contracts/src/generated/voice'
import postgres from 'postgres'
import { createClient } from '../apps/web/node_modules/@supabase/supabase-js'
import { LoginPage } from './page-objects/LoginPage'
import { OperationalReportsPage } from './page-objects/OperationalReportsPage'
import { StaffMfaPage } from './page-objects/StaffMfaPage'

class ManagerOperationalReportsPage {
  constructor(private readonly page: Page) {}

  get menuLink() {
    return this.page.getByRole('link', { name: 'Raporty operacyjne', exact: true })
  }

  async showMenu(isMobile: boolean) {
    await expect(this.page).toHaveURL(/\/admin\/?$/)
    if (isMobile) await this.page.getByRole('button', { name: 'Zwiń lub rozwiń menu' }).click()
  }

  async openFromMenu() {
    await expect(this.menuLink).toBeVisible()
    await this.menuLink.click()
    await expect(this.page.getByRole('heading', { name: 'Raporty operacyjne', exact: true })).toBeVisible()
  }

  async expectCategories(missingCategory: string) {
    await expect(this.page.getByRole('heading', { name: 'Kategorie raportów' })).toBeVisible()
    for (const { label } of OPERATIONAL_REPORT_ENGINE.defaultCategories) {
      await expect(this.page.getByRole('cell', { name: label, exact: true })).toBeVisible()
    }
    await expect(this.page.getByRole('cell', { name: missingCategory })).toHaveCount(0)
    await expect(this.page.getByText('Brak raportów operacyjnych', { exact: true })).toBeVisible()
  }

  async openGeneratedReport(summary: string) {
    await this.page.reload()
    const links = this.page.getByRole('link', { name: 'Otwórz raport', exact: true })
    await expect(links).toHaveCount(1)
    await links.click()
    await expect(this.page.getByRole('region', { name: 'Treść raportu' }).getByText(summary)).toBeVisible()
  }

  async expectDisabled(url: string) {
    await this.page.goto(url)
    await expect(this.page.getByText('Moduł niedostępny', { exact: true })).toBeVisible()
    await expect(this.page.getByRole('region', { name: 'Treść raportu' })).toHaveCount(0)
  }
}

test('@REQ: VOICE-DOCK-REPORTS @REQ: ORG-ISOLATION @REQ: SEC-MFA-STAFF — kierownik otwiera raport operacyjny z menu', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000)
  const dbUrl = process.env.DATABASE_URL!
  const apiUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)!
  if (![dbUrl, apiUrl].every((url) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname))) {
    throw new Error('Tests require local Supabase')
  }
  const sql = postgres(dbUrl, { prepare: false })
  const api = createClient(apiUrl, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const org = randomUUID()
  const otherOrg = randomUUID()
  const email = `reports-${org}@example.test`
  const password = `Test-${randomUUID()}!`
  const foreignCategory = 'Kategoria drugiej placówki'
  const summary = 'Syntetyczny raport operacyjny placówki.'
  const [category] = OPERATIONAL_REPORT_ENGINE.defaultCategories
  let userId: string | undefined
  try {
    await sql`INSERT INTO public.organizations (id, name)
      VALUES (${org}, 'Placówka testowa'), (${otherOrg}, 'Druga placówka testowa')`
    const { data, error } = await api.auth.admin.createUser({
      email, password, email_confirm: true, app_metadata: { role: 'org_admin', organization_id: org },
      user_metadata: { full_name: 'Kierownik testowy' },
    })
    if (error || !data.user) throw new Error('Cannot create test account')
    userId = data.user.id
    await sql`UPDATE public.organization_report_configs SET category_label = ${foreignCategory}
      WHERE organization_id = ${otherOrg} AND category_code = ${category.code}`
    const insertReport = (organizationId: string, text: string, periodEnd = '2026-11-19T00:00:00Z', categoryCode = category.code, status: 'DRAFT' | 'APPROVED' = 'DRAFT') => sql`
      INSERT INTO public.operational_reports (organization_id, category_code, period_start, period_end,
        source_event_ids, content, status, ai_model, ai_prompt_version, ai_generated_at)
      VALUES (${organizationId}, ${categoryCode}, '2026-11-18T00:00:00Z', ${periodEnd},
        '{}', ${sql.json({ summary: text })}, ${status}, 'fixture', 'fixture', now())
      RETURNING id`
    const [foreignReport] = await insertReport(otherOrg, 'Raport drugiej placówki.')

    const login = new LoginPage(page)
    const mfa = new StaffMfaPage(page)
    const reports = new ManagerOperationalReportsPage(page)
    const nav = new OperationalReportsPage(page)
    await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 1440, height: 900 })
    await login.goto()
    await login.login(email, password)
    await mfa.expectChallenge()
    await mfa.enrollTotp()
    await nav.navigateFromAdminMenu(isMobile)
    await nav.expectAdminSidebarActive(isMobile)
    await nav.expectNoHorizontalOverflow()
    await expect(page.getByText('Brak raportów operacyjnych', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Kategorie raportów' })).toHaveCount(0)

    const [inserted] = await insertReport(org, summary)
    await page.reload()
    await nav.openReportByTitleOrSummary(inserted.id, summary)
    await expect(page).toHaveURL(new RegExp(`/admin/reports/operational/${inserted.id}/?$`))
    await nav.expectAdminSidebarActive(isMobile)
    await page.reload()
    await nav.expectAdminSidebarActive(isMobile)
    await page.getByRole('link', { name: 'Wróć do raportów operacyjnych', exact: true }).click()
    await expect(page).toHaveURL(/\/admin\/reports\/operational\/?$/)
    await nav.expectAdminSidebarActive(isMobile)
    await page.screenshot({ path: testInfo.outputPath('raporty-operacyjne.png'), fullPage: true })

    // Izolacja drugiej placówki i błąd nieistniejącego raportu przy bezpośrednim wejściu
    await page.goto(`/admin/reports/operational/${foreignReport.id}`)
    await expect(page.getByText('Nie znaleziono raportu', { exact: true })).toBeVisible()

    await sql`INSERT INTO public.organization_feature_flags (organization_id, feature_key, enabled, updated_by)
      VALUES (${org}, ${OPERATIONAL_REPORT_ENGINE.moduleKey}, false, ${userId})`
    await reports.expectDisabled('/admin/reports/operational')
  } finally {
    await sql`DELETE FROM public.operational_reports WHERE organization_id IN (${org}, ${otherOrg})`
    await sql`DELETE FROM public.organization_feature_flags WHERE organization_id = ${org}`
    if (userId) await api.auth.admin.deleteUser(userId)
    await sql`DELETE FROM public.organizations WHERE id IN (${org}, ${otherOrg})
      AND NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE organization_id = organizations.id)`
    await sql.end()
  }
})

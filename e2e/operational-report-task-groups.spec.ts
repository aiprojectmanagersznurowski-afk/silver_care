import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import postgres from 'postgres'
import { createClient } from '../apps/web/node_modules/@supabase/supabase-js'
import { LoginPage } from './page-objects/LoginPage'
import { StaffMfaPage } from './page-objects/StaffMfaPage'

test('@REQ: OPERATIONAL-REPORT-TASK-GROUPS — obieg zadań kierownik → grupa → kierownik', async ({ page, browser, isMobile }) => {
  test.setTimeout(120_000)
  const dbUrl = process.env.DATABASE_URL!
  const apiUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)!
  const sql = postgres(dbUrl, { prepare: false })
  const api = createClient(apiUrl, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const org = randomUUID()
  const adminEmail = `tasks-admin-${org}@example.test`
  const nurseEmail = `tasks-nurse-${org}@example.test`
  const password = `Test-${randomUUID()}!`
  let adminId: string | undefined
  let nurseId: string | undefined

  try {
    await sql`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Placówka zadania')`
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

    const [kitchenReport] = await sql`
      INSERT INTO public.operational_reports (
        organization_id, category_code, period_start, period_end, source_event_ids, content, ai_model, ai_prompt_version, ai_generated_at
      ) VALUES (
        ${org}, 'catering_kitchen', '2026-11-18T00:00:00Z', '2026-11-19T00:00:00Z', '{}',
        ${sql.json({
          no_data: false,
          summary: 'Raport kuchni z działaniami',
          events: ['Brak masła'],
          action_items: ['Zamówić masło', 'Umyć piec', 'Sprawdzić zmywarkę'],
        })},
        'fixture', 'fixture', now()
      ) RETURNING id`

    const [techReport] = await sql`
      INSERT INTO public.operational_reports (
        organization_id, category_code, period_start, period_end, source_event_ids, content, ai_model, ai_prompt_version, ai_generated_at
      ) VALUES (
        ${org}, 'technical_maintenance', '2026-11-18T00:00:00Z', '2026-11-19T00:00:00Z', '{}',
        ${sql.json({
          no_data: false,
          summary: 'Raport techniczny bez domyślnej grupy',
          events: ['Klamka'],
          locations: ['Korytarz'],
          action_items: ['Dokręcić klamkę'],
        })},
        'fixture', 'fixture', now()
      ) RETURNING id`

    const login = new LoginPage(page)
    const mfa = new StaffMfaPage(page)
    await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 1440, height: 900 })

    // 1. Kierownik tworzy grupy i przypisuje członka oraz domyślną grupę kategorii
    await login.goto()
    await login.login(adminEmail, password)
    await mfa.expectChallenge()
    await mfa.enrollTotp()
    await expect(page).toHaveURL(/\/admin\/?$/)

    await page.goto('/admin/groups')
    await page.getByLabel('Nowa grupa zadaniowa').fill('Kuchnia')
    await page.getByRole('button', { name: 'Dodaj grupę', exact: true }).click()
    await expect(page.getByRole('cell', { name: 'Kuchnia', exact: true })).toBeVisible()

    await page.getByLabel(`Członek grupy Kuchnia: ${nurseEmail}`).click()
    await page.getByLabel('Nowa grupa zadaniowa').fill('Techniczny')
    await page.getByRole('button', { name: 'Dodaj grupę', exact: true }).click()
    await expect(page.getByRole('cell', { name: 'Techniczny', exact: true })).toBeVisible()

    await page.goto('/admin/reports')
    const defaultSelect = page.getByLabel('Domyślna grupa dla kategorii Raport o kuchni i cateringu')
    await defaultSelect.selectOption({ label: 'Kuchnia' })
    await expect(defaultSelect).not.toHaveValue('')

    // 2. Raport bez domyślnej grupy pokazuje wymóg wyboru grupy przed zapisem
    await page.goto(`/admin/reports/operational/${techReport.id}`, { waitUntil: 'networkidle' })
    await expect(page.getByText('Wybierz aktywną grupę przed zapisem.')).toBeVisible()
    await page.getByLabel('Treść działania 1').fill('Dokręcić klamkę w magazynie')
    await page.getByLabel('Zaznacz działanie 1').click()
    await page.getByRole('button', { name: 'Utwórz zadania (1)', exact: true }).click()
    await expect(page.getByText('Wybierz aktywną grupę dla każdej zaznaczonej pozycji oznaczonej „Do utworzenia”.')).toBeVisible()
    await expect(page.getByLabel('Treść działania 1')).toHaveValue('Dokręcić klamkę w magazynie')

    // 3. Raport kuchni z domyślną grupą: edycja, akcja masowa, odrzucenie i cofnięcie (tylko zaznaczone trafiają do zapisu)
    await page.goto(`/admin/reports/operational/${kitchenReport.id}`, { waitUntil: 'networkidle' })
    await page.getByLabel('Treść działania 1').fill('Zamówić 2kg masła')
    await page.getByLabel('Zaznacz działanie 2').click()
    await page.getByLabel('Zaznacz działanie 3').click()
    await page.getByLabel('Grupa dla zaznaczonych propozycji').selectOption({ label: 'Techniczny' })
    await page.getByRole('button', { name: 'Przypisz grupę zaznaczonym', exact: true }).click()

    await page.getByLabel('Zaznacz działanie 1').click()
    const rejectButtons = page.getByRole('button', { name: 'Odrzuć', exact: true })
    await rejectButtons.nth(2).click()
    await expect(page.getByRole('button', { name: 'Utwórz zadania (2)', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Cofnij odrzucenie', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Utwórz zadania (3)', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Odrzuć', exact: true }).nth(2).click()
    // Odznacz działanie 2 i sprawdź że nie zostanie utworzone; po zapisie zostanie jako PENDING
    await page.getByLabel('Zaznacz działanie 2').click()
    await page.getByRole('button', { name: 'Utwórz zadania (1)', exact: true }).click()

    await expect(page.getByText('Odrzucona', { exact: true })).toBeVisible()
    await expect(page.getByText('Grupa: Kuchnia')).toBeVisible()
    await expect(page.getByText('Grupa: Techniczny')).toHaveCount(0)
    await expect(page.getByLabel('Treść działania 2')).toHaveValue('Umyć piec')
    await expect(page.getByRole('button', { name: 'Zatwierdź raport operacyjny', exact: true })).toBeVisible()
    const adminStorage = await page.context().storageState()

    // 4. Członek grupy Kuchnia widzi tylko swoje zadanie, otwiera źródło, przejmuje i kończy
    await page.context().clearCookies()
    await login.goto()
    await login.login(nurseEmail, password)
    await mfa.expectChallenge()
    await mfa.enrollTotp()
    await expect(page).toHaveURL(/\/staff\/?$/)

    await page.goto('/staff/group-tasks')
    await expect(page.getByText('Zamówić 2kg masła')).toBeVisible()
    await expect(page.getByText('Umyć piec')).toHaveCount(0)

    await page.getByRole('link', { name: 'Raport źródłowy', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/staff/reports/operational/${kitchenReport.id}/?$`))
    await page.goto('/staff/group-tasks')

    await page.getByRole('button', { name: 'Przejmij', exact: true }).click()
    await expect(page.getByText('W realizacji', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click()
    await expect(page.getByText('Wykonane', { exact: true })).toBeVisible()

    // 5. Kierownik po powrocie widzi wykonawcę i status Wykonane
    const adminCtx = await browser.newContext({
      storageState: adminStorage,
      viewport: isMobile ? { width: 320, height: 568 } : { width: 1440, height: 900 },
    })
    const adminPage = await adminCtx.newPage()
    await adminPage.goto(`/admin/reports/operational/${kitchenReport.id}`)
    await expect(adminPage.getByText('Wykonane', { exact: true })).toBeVisible()
    await expect(adminPage.getByText(`Wykonawca: ${nurseEmail}`)).toBeVisible()
    const overflow = await adminPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    expect(overflow).toBe(false)
    await adminCtx.close()
  } finally {
    await sql`DELETE FROM public.operational_group_tasks WHERE organization_id = ${org}`
    await sql`DELETE FROM public.operational_report_action_proposals WHERE organization_id = ${org}`
    await sql`DELETE FROM public.operational_reports WHERE organization_id = ${org}`
    await sql`DELETE FROM public.operational_task_groups WHERE organization_id = ${org}`
    if (adminId) await api.auth.admin.deleteUser(adminId)
    if (nurseId) await api.auth.admin.deleteUser(nurseId)
    await sql`DELETE FROM public.organizations WHERE id = ${org}
      AND NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE organization_id = organizations.id)`
    await sql.end()
  }
})

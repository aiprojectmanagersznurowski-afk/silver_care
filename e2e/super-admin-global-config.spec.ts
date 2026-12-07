import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'
import postgres from 'postgres'
import { createClient } from '../apps/web/node_modules/@supabase/supabase-js'
import { PLATFORM_AI_CONFIG } from '../packages/contracts/src/generated/integration'
import { LoginPage } from './page-objects/LoginPage'
import { StaffMfaPage } from './page-objects/StaffMfaPage'
import { SuperAdminGlobalConfigPage } from './page-objects/SuperAdminGlobalConfigPage'

// @REQ: SUP-GLOBAL-AI-CONFIG
// @REQ: SEC-MFA-STAFF
// @REQ: UI-FOUR-STATES
// @REQ: UI-TERMINOLOGY

async function loginWithTotp(page: Page, email: string, password: string, expectedPrefix: string) {
  const login = new LoginPage(page)
  const mfa = new StaffMfaPage(page)
  await login.goto()
  await login.login(email, password)
  await mfa.expectChallenge()
  await mfa.enrollTotp()
  await page.waitForURL((url) => url.pathname.startsWith(expectedPrefix), { timeout: 20_000 })
}

test('@REQ: SUP-GLOBAL-AI-CONFIG - super_admin przełącza dostawcę STT (UpCloud / Groq) i automatyczny fallback do Groq, a org_admin i nurse nie mają dostępu', async ({
  browser,
  page,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const dbUrl = process.env.DATABASE_URL!
  const apiUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)!
  if (![dbUrl, apiUrl, baseURL!].every((url) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname))) {
    throw new Error('Test globalnej konfiguracji STT wymaga lokalnej aplikacji i lokalnego Supabase.')
  }

  const sql = postgres(dbUrl, { prepare: false })
  const adminAuth = createClient(apiUrl, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const [previousRow] = await sql`SELECT * FROM public.platform_ai_config WHERE id = true`
  const organizationId = randomUUID()
  const password = `GlobalStt-${randomUUID()}!`
  const userIds: string[] = []
  const contexts: Awaited<ReturnType<Browser['newContext']>>[] = []

  const createStaffAccount = async (role: 'super_admin' | 'org_admin' | 'nurse') => {
    const email = `global-stt-${role}-${randomUUID()}@example.test`
    const { data, error } = await adminAuth.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: role === 'super_admin' ? { role } : { role, organization_id: organizationId },
    })
    if (error || !data.user) throw new Error(`Nie udało się utworzyć konta testowego ${role}`)
    userIds.push(data.user.id)
    return { id: data.user.id, email }
  }

  try {
    await sql`INSERT INTO public.organizations (id, name) VALUES (${organizationId}, 'Placówka testu konfiguracji STT')`
    const superAdmin = await createStaffAccount('super_admin')
    const orgAdmin = await createStaffAccount('org_admin')
    const nurse = await createStaffAccount('nurse')

    await sql`
      UPDATE public.platform_ai_config
      SET stt_provider = ${PLATFORM_AI_CONFIG.defaults.sttProvider},
          auto_fallback_enabled = false
      WHERE id = true
    `

    const externalHealthRequests: string[] = []
    await page.route('**/*', async (route) => {
      const reqUrl = route.request().url()
      if (reqUrl.includes('sslip.io') || reqUrl.endsWith('/health')) {
        externalHealthRequests.push(reqUrl)
      }
      await route.continue()
    })

    await loginWithTotp(page, superAdmin.email, password, '/admin')
    const configPage = new SuperAdminGlobalConfigPage(page)
    await configPage.openFromSidebar()

    // Brak wycofanych przełączników redakcji lub modelu LLM
    await expect(page.getByLabel('Dostawca modelu językowego (LLM)')).toHaveCount(0)
    await expect(page.getByLabel('Dostawca redakcji PII i danych medycznych')).toHaveCount(0)

    // Opcje wyboru: dokładnie „UpCloud” i „Groq”
    await expect(configPage.sttSelect.locator('option')).toHaveText(['UpCloud', 'Groq'])
    await expect(configPage.sttSelect).toHaveValue('private_vps')
    await expect(configPage.autoFallbackSwitch).not.toBeChecked()

    // Diagnostyka env pokazuje wyłącznie statusy logiczne, bez wycieku sekretów
    await expect(page.getByText('VOICE_PRIVATE_STT_URL', { exact: true })).toBeVisible()
    await expect(page.getByText('VOICE_PRIVATE_REDACT_URL', { exact: true })).toBeVisible()
    await expect(page.getByText('GROQ_API_KEY', { exact: true })).toBeVisible()
    if (process.env.GROQ_API_KEY) {
      await expect(page.locator('body')).not.toContainText(process.env.GROQ_API_KEY)
    }

    // Sprawdzenie połączenia z VPS po stronie serwera
    await configPage.checkVpsConnection()
    expect(externalHealthRequests).toHaveLength(0)

    // Włączenie automatycznego fallbacku do Groq oraz przełączenie ręczne na Groq
    await configPage.autoFallbackSwitch.click()
    await expect(configPage.autoFallbackSwitch).toBeChecked()
    await configPage.sttSelect.selectOption({ label: 'Groq' })
    await expect(configPage.sttSelect).toHaveValue('groq')

    await configPage.saveConfiguration()

    await page.reload()
    await expect(configPage.heading).toBeVisible()
    await expect(configPage.sttSelect).toHaveValue('groq')
    await expect(configPage.autoFallbackSwitch).toBeChecked()

    // Weryfikacja braku dostępu i braku linku dla org_admin
    const orgContext = await browser.newContext()
    contexts.push(orgContext)
    const orgPage = await orgContext.newPage()
    await loginWithTotp(orgPage, orgAdmin.email, password, '/admin')
    const orgNav = orgPage.getByRole('navigation', { name: 'Nawigacja główna' })
    if (!await orgNav.isVisible()) {
      await orgPage.getByRole('button', { name: 'Zwiń lub rozwiń menu' }).click()
    }
    await expect(orgNav.getByRole('link', { name: 'Konfiguracja globalna', exact: true })).toHaveCount(0)
    await orgPage.goto('/admin/global-config')
    await expect(orgPage).not.toHaveURL(/\/admin\/global-config/)
    await expect(orgPage.getByRole('heading', { level: 1, name: 'Konfiguracja globalna' })).toHaveCount(0)

    // Weryfikacja braku dostępu dla nurse
    const nurseContext = await browser.newContext()
    contexts.push(nurseContext)
    const nursePage = await nurseContext.newPage()
    await loginWithTotp(nursePage, nurse.email, password, '/staff')
    await nursePage.goto('/admin/global-config')
    await expect(nursePage).toHaveURL(/\/unauthorized/)
    await expect(nursePage.getByRole('heading', { level: 1, name: 'Konfiguracja globalna' })).toHaveCount(0)
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close().catch(() => undefined)))
    if (previousRow) {
      await sql`
        UPDATE public.platform_ai_config
        SET stt_provider = ${previousRow.stt_provider},
            auto_fallback_enabled = ${previousRow.auto_fallback_enabled}
        WHERE id = true
      `.catch(() => undefined)
    }
    if (userIds.length) {
      await Promise.all(userIds.map((id) => adminAuth.auth.admin.deleteUser(id).catch(() => undefined)))
    }
    await sql`DELETE FROM public.organizations WHERE id = ${organizationId}`.catch(() => undefined)
    await sql.end()
  }
})

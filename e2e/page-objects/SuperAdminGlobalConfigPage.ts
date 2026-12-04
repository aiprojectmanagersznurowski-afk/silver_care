import { expect, type Page } from '@playwright/test'

export class SuperAdminGlobalConfigPage {
  constructor(readonly page: Page) {}

  get sidebarLink() {
    return this.page.getByRole('link', { name: 'Konfiguracja globalna', exact: true })
  }

  get heading() {
    return this.page.getByRole('heading', { level: 1, name: 'Konfiguracja globalna' })
  }

  get sttSelect() {
    return this.page.getByLabel('Dostawca transkrypcji (STT)')
  }

  get autoFallbackSwitch() {
    return this.page.getByRole('switch', { name: 'Automatyczny fallback do Groq' })
  }

  get saveButton() {
    return this.page.getByRole('button', { name: 'Zapisz konfigurację' })
  }

  get checkVpsButton() {
    return this.page.getByRole('button', { name: 'Sprawdź połączenie z VPS' })
  }

  get healthResult() {
    return this.page.getByTestId('vps-health-result')
  }

  async goto() {
    await this.page.goto('/admin/global-config')
  }

  async openFromSidebar() {
    const navigation = this.page.getByRole('navigation', { name: 'Nawigacja główna' })
    if (!await navigation.isVisible()) {
      await this.page.getByRole('button', { name: 'Zwiń lub rozwiń menu' }).click()
    }
    await expect(this.sidebarLink).toBeVisible()
    await this.sidebarLink.click()
    await expect(this.page).toHaveURL(/\/admin\/global-config$/)
    await expect(this.heading).toBeVisible()
  }

  async checkVpsConnection() {
    await this.checkVpsButton.click()
    await expect(this.healthResult).toBeVisible()
    await expect(this.healthResult).toContainText(/\d+\s*ms/)
  }

  async saveConfiguration() {
    await this.saveButton.click()
    await expect(
      this.page.getByRole('status').filter({ hasText: 'Zapisano konfigurację globalną transkrypcji STT.' }),
    ).toBeVisible()
  }
}

import { expect, type Page } from '@playwright/test'
import { totp } from './OrganizationFeatureFlagsPage'

export class StaffMfaPage {
  constructor(private readonly page: Page) {}

  async openProfile() {
    await this.page.goto('/settings/profile')
    await expect(this.page.getByRole('heading', { name: 'Profil i bezpieczeństwo konta' })).toBeVisible()
  }

  async expectProfileMfa(stage: 'setup' | 'verify' | 'active') {
    const setup = this.page.getByRole('button', { name: 'Skonfiguruj uwierzytelnianie' })
    const verify = this.page.getByRole('button', { name: 'Wpisz kod uwierzytelniający' })
    if (stage === 'active') {
      await expect(this.page.getByRole('status').filter({ hasText: 'Uwierzytelnianie dwuskładnikowe jest aktywne.' })).toBeVisible()
      await expect(setup).toHaveCount(0)
      await expect(verify).toHaveCount(0)
    } else {
      await expect(stage === 'setup' ? setup : verify).toBeVisible()
      await expect(this.page.getByText(/aby zmienić moduły placówki/)).toHaveCount(0)
    }
  }

  async openAudit() {
    await this.page.goto('/admin/audit?scope=shift')
  }

  async expectChallenge() {
    await expect(this.page).toHaveURL(/\/login\/mfa\?/)
    await expect(this.page.getByRole('heading', { name: 'Potwierdź logowanie' })).toBeVisible()
    await expect(this.page.getByRole('heading', { name: 'Rejestr audytowy' })).toHaveCount(0)
  }

  async enrollTotp() {
    await this.page.getByRole('button', { name: 'Skonfiguruj uwierzytelnianie' }).click()
    const secret = this.page.getByTestId('feature-flags-totp-secret')
    await expect(secret).toBeVisible()
    await this.page.getByLabel('Kod uwierzytelniający').fill(totp((await secret.textContent())!.trim()))
    await this.page.getByRole('button', { name: 'Potwierdź kod' }).click()
  }

  async expectAudit() {
    await expect(this.page).toHaveURL(/\/admin\/audit\?scope=shift$/)
    await expect(this.page.getByRole('heading', { name: 'Rejestr audytowy' })).toBeVisible()
    await expect(this.page.getByText('Nie udało się wczytać rejestru audytowego')).toHaveCount(0)
  }

  async expectVoiceQueue() {
    await this.page.goto('/voice/assignment')
    await expect(this.page.getByRole('heading', { name: 'Fragmenty do sprawdzenia' })).toBeVisible()
    await expect(this.page.getByText('Brak fragmentów do sprawdzenia').filter({ visible: true })).toBeVisible()
  }
}

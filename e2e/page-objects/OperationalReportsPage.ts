import { expect, type Page } from '@playwright/test'

export class OperationalReportsPage {
  constructor(private readonly page: Page) {}

  get menuLink() {
    return this.page.getByRole('link', { name: 'Raporty operacyjne', exact: true })
  }

  async openSidebarIfMobile(isMobileViewport: boolean) {
    if (isMobileViewport) {
      await this.page.getByRole('button', { name: 'Zwiń lub rozwiń menu' }).click()
    }
  }

  async closeSidebarIfMobile(isMobileViewport: boolean) {
    if (isMobileViewport) {
      await this.page.keyboard.press('Escape')
    }
  }

  async expectAdminSidebarActive(isMobileViewport: boolean) {
    await this.openSidebarIfMobile(isMobileViewport)
    await expect(this.page.getByRole('link', { name: 'Pulpit placówki', exact: true })).toBeVisible()
    await expect(this.page.getByRole('link', { name: 'Podopieczni', exact: true })).toBeVisible()
    await expect(this.page.getByRole('link', { name: 'Agenda na dziś', exact: true })).toHaveCount(0)
    await expect(this.menuLink).toBeVisible()
    await expect(this.menuLink).toHaveAttribute('data-active', '')
    await this.closeSidebarIfMobile(isMobileViewport)
  }

  async expectStaffSidebarActive(isMobileViewport: boolean) {
    await this.openSidebarIfMobile(isMobileViewport)
    await expect(this.page.getByRole('link', { name: 'Agenda na dziś', exact: true })).toBeVisible()
    await expect(this.page.getByRole('link', { name: 'Pulpit placówki', exact: true })).toHaveCount(0)
    await this.closeSidebarIfMobile(isMobileViewport)
  }

  async navigateFromAdminMenu(isMobileViewport: boolean) {
    await expect(this.page).toHaveURL(/\/admin\/?$/)
    await this.openSidebarIfMobile(isMobileViewport)
    await expect(this.menuLink).toBeVisible()
    await this.menuLink.click()
    await expect(this.page).toHaveURL(/\/admin\/reports\/operational\/?$/)
    await expect(this.page.getByRole('heading', { name: 'Raporty operacyjne', exact: true })).toBeVisible()
  }

  async openReportByTitleOrSummary(reportId: string, summary: string) {
    const link = this.page.locator(`a[href$="/reports/operational/${reportId}"]`)
    await expect(link).toBeVisible()
    await link.click()
    await expect(this.page).toHaveURL(new RegExp(`/reports/operational/${reportId}/?$`))
    await expect(this.page.getByRole('region', { name: 'Treść raportu' }).getByText(summary)).toBeVisible()
  }

  async expectNoHorizontalOverflow() {
    const overflow = await this.page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow).toBe(false)
  }
}

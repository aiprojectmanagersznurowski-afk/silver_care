import postgres from 'postgres';
import { test, expect } from '../fixtures/base-test';
import { ShiftsPage } from '../page-objects/ShiftsPage';
import { TEST_USERS } from '../fixtures/test-users';

/**
 * @REQ: NUR-SHIFT-CONFIG
 *
 * SC-NUR-12/AC1: kierownik placówki definiuje 2 albo 3 zmiany na dobę; zmiana nocna przechodzi przez północ;
 * czwartej aktywnej zmiany nie da się dodać. Zmiany testowe mają prefiks „E2E ” i są usuwane po teście.
 * Warunek wstępny: placówka kierownika testowego nie ma innych aktywnych zmian.
 */
const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const PREFIX = 'E2E ';

class ShiftConfigurationPage extends ShiftsPage {
  async openConfiguration() {
    await this.page.getByRole('button', { name: 'Konfiguracja zmian' }).click();
    await expect(this.page.getByRole('dialog', { name: 'Konfiguracja zmian' })).toBeVisible();
    await expect(this.countHint).toBeVisible();
  }
}

test.describe('Zmiany placówki (@REQ: NUR-SHIFT-CONFIG)', () => {
  test.describe.configure({ mode: 'serial' });
  let sql: postgres.Sql;
  let orgId = '';

  test.beforeAll(async () => {
    sql = postgres(dbUrl!, { prepare: false });
    const [admin] = await sql`SELECT raw_app_meta_data->>'organization_id' AS org FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}`;
    orgId = admin.org;
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
  });

  test.afterAll(async () => {
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
    await sql.end();
  });

  test('@REQ: NUR-SHIFT-CONFIG - kierownik dodaje zmianę dzienną i nocną; nocna oznaczona jako przechodząca przez północ', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const shifts = new ShiftConfigurationPage(page);
    await shifts.goto();
    await shifts.expectLoaded();
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByText('Ułóż grafik tygodnia i skonfiguruj zmiany placówki.')).toBeVisible();
    await expect(shifts.countHint).toBeHidden();
    await expect(shifts.addButton).toBeHidden();
    const first = page.getByRole('button', { name: 'Dodaj pierwszą zmianę' });
    await expect(first).toBeInViewport();
    await first.click();
    await expect(page.getByRole('dialog', { name: 'Nowa zmiana' })).toBeVisible();
    await shifts.nameInput.fill('E2E Dzienna');
    await shifts.startInput.fill('07:00');
    await shifts.endInput.fill('19:00');
    await shifts.saveButton.click();
    await expect(shifts.weekLabel).toBeVisible();
    await expect(first).toBeHidden();

    await shifts.openConfiguration();
    await expect(shifts.rowFor('E2E Dzienna')).toContainText('07:00–19:00');
    await shifts.addShift('E2E Nocna', '19:00', '07:00');
    await expect(shifts.rowFor('E2E Nocna')).toContainText('19:00–07:00 (przez północ)');
    await expect(shifts.countHint).toContainText('2');
  });

  test('@REQ: NUR-SHIFT-CONFIG - czwartej aktywnej zmiany nie da się dodać; dezaktywacja zwalnia miejsce', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const shifts = new ShiftConfigurationPage(page);
    await shifts.goto();
    await shifts.openConfiguration();

    await shifts.addShift('E2E Popołudniowa', '15:00', '23:00');
    await expect(shifts.rowFor('E2E Popołudniowa')).toBeVisible();

    await shifts.addShift('E2E Czwarta', '01:00', '05:00');
    await expect(shifts.formError).toContainText('3');
    await page.keyboard.press('Escape');
    await expect(shifts.rowFor('E2E Czwarta')).toHaveCount(0);

    await shifts.toggleActive('E2E Popołudniowa');
    await expect(shifts.rowFor('E2E Popołudniowa')).toContainText('Nieaktywna');
  });

  test('@REQ: NUR-SHIFT-CONFIG - kierownik przechodzi do ekranu zmian z menu bocznego', async ({ loginPage, page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginPage.loginAs('org_admin');
    await page.locator('[data-slot="sidebar"]').getByRole('link', { name: 'Zmiany i grafik' }).click();
    await expect(page).toHaveURL(/\/admin\/shifts/);
    await expect(new ShiftsPage(page).heading).toBeVisible();
  });

  test('@REQ: NUR-SHIFT-CONFIG - personel opiekuńczy nie ma dostępu do konfiguracji zmian', async ({ loginPage, page }) => {
    await loginPage.loginAs('nurse');
    await page.goto('/admin/shifts');
    await expect(page).not.toHaveURL(/\/admin\/shifts/);
  });
});

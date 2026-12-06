import postgres from 'postgres';
import { test, expect } from '../fixtures/base-test';
import { ShiftsPage } from '../page-objects/ShiftsPage';
import { TEST_USERS } from '../fixtures/test-users';
import { todayWarsaw } from '../../apps/web/src/lib/shifts/roster-week';

/**
 * @REQ: NUR-SHIFT-CONFIG
 * @REQ: NUR-SHIFT-LEAD
 *
 * SC-NUR-12/AC1a: kierownik placówki układa tygodniowy grafik i wyznacza jednego kierownika zmiany na zmianę i dzień.
 * Test tworzy własne zmiany z prefiksem „E2E ” (kasowane po teście razem z grafikiem) i używa stałego tygodnia w przyszłości.
 */
const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const PREFIX = 'E2E ';
const WEEK = '2026-11-02';
const DAY = '2026-11-02';
const DAY_CODE = 'E2E-DZIENNA';
const NIGHT_CODE = 'E2E-NOCNA';
const SUNDAY = '2026-11-08';

function seedStaff(sql: postgres.Sql, orgId: string, labels: string[]) {
  return sql<{ id: string; label: string }[]>`
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
      phone_change, phone_change_token, reauthentication_token
    )
    SELECT gen_random_uuid(), (SELECT instance_id FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}),
      'authenticated', 'authenticated',
      'e2e-roster-size-' || gen_random_uuid() || '@example.test',
      jsonb_build_object('role', 'nurse', 'organization_id', ${orgId}::text),
      jsonb_build_object('full_name', label), now(), now(), '', '', '', '', '', '', '', ''
    FROM unnest(${sql.array(labels, 25)}) AS label
    RETURNING id, raw_user_meta_data->>'full_name' AS label
  `;
}

test.describe('Grafik zmian (@REQ: NUR-SHIFT-LEAD)', () => {
  test.describe.configure({ mode: 'serial' });
  let sql: postgres.Sql;
  let orgId = '';
  let adminId = '';
  let nurses: { id: string; label: string }[] = [];

  test.beforeAll(async () => {
    sql = postgres(dbUrl!, { prepare: false });
    const [admin] = await sql`SELECT id, raw_app_meta_data->>'organization_id' AS org FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}`;
    orgId = admin.org;
    adminId = admin.id;
    nurses = await seedStaff(sql, orgId, ['E2E Alba Zmianowa', 'E2E Borys Zmianowy']);
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
    await sql`INSERT INTO public.shift_definitions (organization_id, code, name, start_time, end_time, order_index) VALUES
      (${orgId}, ${DAY_CODE}, ${PREFIX + 'Dzienna'}, '07:00', '19:00', 901), (${orgId}, ${NIGHT_CODE}, ${PREFIX + 'Nocna'}, '19:00', '07:00', 902),
      (${orgId}, 'E2E-POPOŁUDNIOWA', ${PREFIX + 'Popołudniowa'}, '15:00', '23:00', 903)`;
  });

  test.afterAll(async () => {
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
    if (nurses.length) await sql`DELETE FROM auth.users WHERE id = ANY(${sql.array(nurses.map(person => person.id), 2950)})`;
    await sql.end();
  });

  test('@REQ: NUR-SHIFT-LEAD - kierownik placówki wyznacza jednego kierownika zmiany', async ({ loginPage, page }) => {
    const [a, b] = nurses;
    await sql`INSERT INTO shift_roster (organization_id, shift_definition_id, shift_date, user_id)
      SELECT ${orgId}, d.id, ${DAY}, member
      FROM shift_definitions d CROSS JOIN unnest(${sql.array([a.id, b.id], 2950)}) AS member
      WHERE d.organization_id = ${orgId} AND d.code = ${DAY_CODE}`;
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginPage.loginAs('org_admin');
    const shifts = new ShiftsPage(page);
    await page.goto(`/admin/shifts?week=${WEEK}`);
    await shifts.expectLoaded();
    await expect(shifts.weekLabel).toContainText('2.11–8.11.2026');
    await shifts.openRosterCell(DAY, DAY_CODE);
    await expect(shifts.entry(DAY, DAY_CODE, a.label)).toBeVisible();
    await expect(shifts.entry(DAY, DAY_CODE, b.label)).toBeVisible();

    await shifts.entry(DAY, DAY_CODE, a.label).getByRole('button', { name: /jako kierownika zmiany/ }).click();
    await expect(shifts.entry(DAY, DAY_CODE, a.label)).toContainText('Kierownik zmiany');

    // Wyznaczenie drugiej osoby przenosi funkcję — w komórce jest dokładnie jeden kierownik
    await shifts.entry(DAY, DAY_CODE, b.label).getByRole('button', { name: /jako kierownika zmiany/ }).click();
    await expect(shifts.entry(DAY, DAY_CODE, b.label)).toContainText('Kierownik zmiany');
    await expect(shifts.entry(DAY, DAY_CODE, a.label)).not.toContainText('Kierownik zmiany');
    await expect(shifts.cell(DAY, DAY_CODE).getByText('Kierownik zmiany', { exact: true })).toHaveCount(1);

    await shifts.entry(DAY, DAY_CODE, a.label).getByRole('button', { name: /z grafiku/ }).click();
    await expect(shifts.entry(DAY, DAY_CODE, a.label)).toHaveCount(0);
  });

  test('@REQ: NUR-SHIFT-CONFIG - nawigacja po tygodniach zachowuje wpisy', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const shifts = new ShiftsPage(page);
    await page.goto(`/admin/shifts?week=${WEEK}`);
    await shifts.nextWeekLink.click();
    await expect(page).toHaveURL(/week=2026-11-09/);
    await expect(shifts.weekLabel).toContainText('9.11–15.11.2026');
    await shifts.prevWeekLink.click();
    await expect(shifts.weekLabel).toContainText('2.11–8.11.2026');
    await expect(shifts.summary(DAY, DAY_CODE)).toBeVisible();
  });
  test('@REQ: NUR-SHIFT-LEAD - tygodniowa tabela zachowuje wymiary, a filtr wskazuje zmianę nocną', async ({ loginPage, page }) => {
    const longName = 'E2EGrafik Bardzodługienazwiskopersonelu'.repeat(4);
    const people = await seedStaff(sql, orgId, [longName, ...Array.from({ length: 17 }, (_, i) => `E2E Opiekun ${i + 1}`)]);
    try {
      const lead = people.find((person) => person.label === longName)!;
      await sql`INSERT INTO shift_roster (organization_id, shift_definition_id, shift_date, user_id, is_shift_lead)
        SELECT ${orgId}, d.id, ${SUNDAY}, member, member = ${lead.id}
        FROM shift_definitions d CROSS JOIN unnest(${sql.array(people.map(person => person.id), 2950)}) AS member
        WHERE d.organization_id = ${orgId} AND d.code = ${NIGHT_CODE}`;

      await page.setViewportSize({ width: 1024, height: 900 });
      await loginPage.loginAs('org_admin');
      const shifts = new ShiftsPage(page);
      await page.goto(`/admin/shifts?week=${WEEK}`);
      const table = shifts.rosterTable;
      await expect(table).toHaveCount(1);
      const columns = table.getByRole('columnheader');
      await expect(columns).toHaveCount(8);
      await expect(columns.nth(1)).toHaveAccessibleName(/poniedziałek 2.11/i);
      await expect(columns.nth(7)).toHaveAccessibleName(/niedziela 8.11/i);
      await expect(table.getByRole('rowheader')).toHaveCount(3);
      await expect(table.getByRole('rowheader', { name: /E2E Popołudniowa.*15:00–23:00/ })).toBeVisible();

      const night = shifts.summary(SUNDAY, NIGHT_CODE);
      const emptyNight = shifts.summary(DAY, NIGHT_CODE);
      await expect(night).toContainText('Obsada: 18');
      await expect(night).toContainText(longName);
      await expect(emptyNight).toContainText('Brak obsady');
      for (const text of [night.getByText('Obsada: 18'), emptyNight.getByText('Brak obsady')]) {
        expect(await text.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
      }
      const cellBefore = await night.boundingBox();
      const emptyCell = await emptyNight.boundingBox();
      expect(cellBefore?.width).toBeCloseTo(emptyCell!.width, 0);
      expect(cellBefore?.height).toBe(emptyCell?.height);
      const tableBefore = await table.boundingBox();

      await shifts.openRosterCell(SUNDAY, NIGHT_CODE);
      const details = page.getByRole('dialog', { name: 'E2E Nocna' });
      await expect(details).toContainText(/niedziela 8.11.2026/i);
      await expect(details).toContainText('19:00–07:00 (przez północ)');
      await expect(details.getByTestId('roster-entry')).toHaveCount(18);
      const removed = people.find((person) => person.id !== lead.id)!;
      await shifts.entry(SUNDAY, NIGHT_CODE, removed.label).getByRole('button', { name: /z grafiku/ }).click();
      await expect(details.getByTestId('roster-entry')).toHaveCount(17);
      await shifts.closeRosterCell();

      const cellAfter = await night.boundingBox();
      const tableAfter = await table.boundingBox();
      expect(cellAfter?.width).toBe(cellBefore?.width);
      expect(cellAfter?.height).toBe(cellBefore?.height);
      expect(tableAfter?.width).toBe(tableBefore?.width);
      expect(tableAfter?.height).toBe(tableBefore?.height);

      await shifts.rosterPerson.selectOption(lead.id);
      await expect(night).toContainText('Obsada: 17');
      await expect(night).toHaveAttribute('data-highlight', 'true');
      await expect(night.getByText('Kierownik', { exact: true })).toBeVisible();
      await expect(emptyNight).toBeVisible();
      await expect(emptyNight).not.toHaveAttribute('data-highlight', 'true');
      await shifts.rosterPerson.selectOption(adminId);
      await expect(page.getByRole('status')).toContainText('Wybrana osoba nie ma zmian w tym tygodniu.');
      await shifts.rosterPerson.selectOption('');
      await page.setViewportSize({ width: 768, height: 900 });
      await expect(columns).toHaveCount(8);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
    } finally {
      await sql`DELETE FROM auth.users WHERE id = ANY(${sql.array(people.map(person => person.id), 2950)})`;
    }
  });

  test('@REQ: NUR-SHIFT-CONFIG - przy 320 px tabela pokazuje tylko wybrany dzień', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    await page.setViewportSize({ width: 320, height: 720 });
    const shifts = new ShiftsPage(page);
    await page.goto(`/admin/shifts?week=${WEEK}`);
    await expect(shifts.rosterDay).toBeVisible();
    await expect(shifts.rosterTable.getByRole('columnheader')).toHaveCount(2);
    await expect(shifts.rosterTable.getByRole('rowheader')).toHaveCount(3);
    await expect(shifts.summary(DAY, NIGHT_CODE)).toBeVisible();
    await shifts.rosterDay.selectOption(SUNDAY);
    await expect(shifts.summary(DAY, NIGHT_CODE)).toBeHidden();
    await expect(shifts.summary(SUNDAY, NIGHT_CODE)).toBeVisible();
    await shifts.openRosterCell(SUNDAY, NIGHT_CODE);
    await expect(page.getByRole('dialog')).toContainText(/niedziela 8.11.2026/i);
    await shifts.closeRosterCell();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.goto('/admin/shifts');
    await expect(shifts.rosterDay).toHaveValue(todayWarsaw());
  });

});

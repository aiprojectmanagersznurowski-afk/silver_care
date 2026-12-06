import postgres from 'postgres';
import type { Locator } from '@playwright/test';
import { test, expect } from '../fixtures/base-test';
import { ShiftsPage } from '../page-objects/ShiftsPage';
import { TEST_USERS } from '../fixtures/test-users';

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

async function openRosterEditor(shifts: ShiftsPage, date: string, code: string) {
  const editor = shifts.cell(date, code);
  const summary = shifts.page.getByTestId(`roster-summary-${date}-${code}`);
  await expect(editor.or(summary)).toBeVisible();
  if (await summary.isVisible()) await summary.click();
  return editor;
}

async function pickStaff(editor: Locator, label: string, query = label) {
  await editor.getByRole('searchbox', { name: 'Szukaj personelu' }).fill(query);
  await editor.getByRole('checkbox', { name: label, exact: true }).check();
}

test.describe('Grafik zmian (@REQ: NUR-SHIFT-LEAD)', () => {
  test.describe.configure({ mode: 'serial' });
  let sql: postgres.Sql;
  let orgId = '';
  let nurses: { id: string; label: string }[] = [];

  test.beforeAll(async () => {
    sql = postgres(dbUrl!, { prepare: false });
    const [admin] = await sql`SELECT raw_app_meta_data->>'organization_id' AS org FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}`;
    orgId = admin.org;
    nurses = await sql<{ id: string; label: string }[]>`
      INSERT INTO auth.users (
        id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
        phone_change, phone_change_token, reauthentication_token
      )
      SELECT gen_random_uuid(), (SELECT instance_id FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}),
        'authenticated', 'authenticated',
        'e2e-roster-lead-' || gen_random_uuid() || '@example.test',
        jsonb_build_object('role', 'nurse', 'organization_id', ${orgId}::text),
        jsonb_build_object('full_name', 'E2EGrafik Zmianowy ' || i),
        now(), now(), '', '', '', '', '', '', '', ''
      FROM generate_series(1, 2) AS i
      RETURNING id, raw_user_meta_data->>'full_name' AS label
    `;
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
    await sql`INSERT INTO public.shift_definitions (organization_id, code, name, start_time, end_time, order_index) VALUES
      (${orgId}, ${DAY_CODE}, ${PREFIX + 'Dzienna'}, '07:00', '19:00', 901), (${orgId}, ${'E2E-NOCNA'}, ${PREFIX + 'Nocna'}, '19:00', '07:00', 902)`;
  });

  test.afterAll(async () => {
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
    if (nurses.length) await sql`DELETE FROM auth.users WHERE id = ANY(${sql.array(nurses.map(person => person.id), 2950)})`;
    await sql.end();
  });

  test('@REQ: NUR-SHIFT-LEAD - kierownik placówki wpisuje personel do grafiku i wyznacza jednego kierownika zmiany', async ({ loginPage, page }) => {
    expect(nurses.length, 'placówka testowa musi mieć co najmniej 2 aktywne osoby z personelu opiekuńczego').toBe(2);
    const [a, b] = nurses;
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginPage.loginAs('org_admin');
    const shifts = new ShiftsPage(page);
    await page.goto(`/admin/shifts?week=${WEEK}`);
    await shifts.expectLoaded();
    await expect(shifts.weekLabel).toContainText('2.11–8.11.2026');

    const editor = await openRosterEditor(shifts, DAY, DAY_CODE);
    await pickStaff(editor, a.label);
    await pickStaff(editor, b.label);
    await editor.getByRole('button', { name: 'Dodaj do grafiku' }).click();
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

  test('@REQ: NUR-SHIFT-CONFIG - grupowy zapis zachowuje wybór i nie powiela wpisów', async ({ loginPage, page }) => {
    const people = await sql<{ id: string; label: string }[]>`
      INSERT INTO auth.users (
        id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
        phone_change, phone_change_token, reauthentication_token
      )
      SELECT gen_random_uuid(), (SELECT instance_id FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}),
        'authenticated', 'authenticated',
        'e2e-roster-' || gen_random_uuid() || '@example.test',
        jsonb_build_object('role', 'nurse', 'organization_id', ${orgId}::text),
        jsonb_build_object('full_name', 'E2EGrafik Opiekun' || lpad(i::text, 2, '0')),
        now(), now(), '', '', '', '', '', '', '', ''
      FROM generate_series(1, 60) AS i
      RETURNING id, raw_user_meta_data->>'full_name' AS label
    `;
    try {
      const [shift] = await sql`SELECT id FROM shift_definitions WHERE organization_id = ${orgId} AND code = ${DAY_CODE}`;
      const date = '2026-11-03';
      await sql`INSERT INTO shift_roster (organization_id, shift_definition_id, shift_date, user_id)
        SELECT ${orgId}, ${shift.id}, ${date}, member FROM unnest(${sql.array(people.slice(0, 18).map(p => p.id), 2950)}) AS member`;

      await page.setViewportSize({ width: 1440, height: 900 });
      await loginPage.loginAs('org_admin');
      const shifts = new ShiftsPage(page);
      await page.goto(`/admin/shifts?week=${WEEK}`);
      const editor = await openRosterEditor(shifts, date, DAY_CODE);
      await expect(editor.getByTestId('roster-entry')).toHaveCount(18);

      const save = editor.getByRole('button', { name: 'Dodaj do grafiku' });
      const first = people[58];
      const second = people[59];
      await pickStaff(editor, first.label, first.label.split(' ')[1].toLowerCase());
      await pickStaff(editor, second.label, second.label.split(' ')[1]);
      await expect(editor.getByText('Wybrano: 2')).toBeVisible();

      // Konto zmienia rolę po otwarciu widoku. Baza odrzuca cały zapis.
      await sql`UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"role":"family"}'
        WHERE id = ${second.id}`;
      await save.click();
      await expect(editor.getByRole('alert')).toBeVisible();
      await expect(editor.getByText('Wybrano: 2')).toBeVisible();
      await expect(editor.getByRole('checkbox', { name: second.label })).toBeChecked();
      const [afterFailure] = await sql`SELECT count(*)::int AS count FROM shift_roster
        WHERE shift_definition_id = ${shift.id} AND shift_date = ${date}`;
      expect(afterFailure.count).toBe(18);

      await sql`UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"role":"nurse"}'
        WHERE id = ${second.id}`;
      // Inna sesja w międzyczasie zapisała i wyznaczyła pierwszą osobę.
      await sql`INSERT INTO shift_roster (organization_id, shift_definition_id, shift_date, user_id, is_shift_lead)
        VALUES (${orgId}, ${shift.id}, ${date}, ${first.id}, true)`;
      await save.click();
      await expect(editor.getByTestId('roster-entry')).toHaveCount(20);
      await expect(shifts.entry(date, DAY_CODE, first.label)).toContainText('Kierownik zmiany');
      await expect(shifts.entry(date, DAY_CODE, second.label)).toHaveCount(1);
      await expect(editor.getByRole('alert')).toHaveCount(0);
    } finally {
      await sql`DELETE FROM auth.users WHERE id = ANY(${sql.array(people.map(p => p.id), 2950)})`;
    }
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
    await expect(shifts.cell(DAY, DAY_CODE)).toBeVisible();
  });
});

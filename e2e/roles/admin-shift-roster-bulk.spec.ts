import postgres from 'postgres';
import { test, expect } from '../fixtures/base-test';
import { ShiftsPage } from '../page-objects/ShiftsPage';
import { TEST_USERS } from '../fixtures/test-users';

const DATE = '2026-11-02';
const CODE = 'E2E-GRUPOWA';

test('@REQ: NUR-SHIFT-CONFIG - zapis grupowy przy 320 px zachowuje zaznaczenia i ponawia zapis', async ({ loginPage, page }) => {
  test.setTimeout(60_000);
  const sql = postgres((process.env.DATABASE_URL || process.env.POSTGRES_URL)!, { prepare: false });
  let shiftId: string | undefined;
  let people: { id: string; label: string }[] = [];
  try {
    const [admin] = await sql`SELECT instance_id, raw_app_meta_data->>'organization_id' AS org
      FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}`;
    const [shift] = await sql`INSERT INTO shift_definitions (organization_id, code, name, start_time, end_time, order_index)
      VALUES (${admin.org}, ${CODE}, 'E2E Grupowa', '07:00', '19:00', 901) RETURNING id`;
    shiftId = shift.id;
    people = await sql<{ id: string; label: string }[]>`
      INSERT INTO auth.users (
        id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
        phone_change, phone_change_token, reauthentication_token
      )
      SELECT gen_random_uuid(), ${admin.instance_id}, 'authenticated', 'authenticated',
        'e2e-roster-bulk-' || gen_random_uuid() || '@example.test',
        jsonb_build_object('role', 'nurse', 'organization_id', ${admin.org}::text),
        jsonb_build_object('full_name', 'E2EGrafik Opiekun' || lpad(i::text, 2, '0')),
        now(), now(), '', '', '', '', '', '', '', ''
      FROM generate_series(1, 60) AS i
      RETURNING id, raw_user_meta_data->>'full_name' AS label
    `;
    people.sort((a, b) => a.label.localeCompare(b.label, 'pl'));
    const first = people[58];
    const second = people[59];
    await sql`INSERT INTO shift_roster (organization_id, shift_definition_id, shift_date, user_id)
      SELECT ${admin.org}, ${shift.id}, ${DATE}, member FROM unnest(${sql.array(people.slice(0, 18).map(p => p.id), 2950)}) AS member`;

    await page.setViewportSize({ width: 320, height: 720 });
    await loginPage.loginAs('org_admin');
    const shifts = new ShiftsPage(page);
    await page.goto(`/admin/shifts?week=${DATE}`);
    const editor = await shifts.openRosterCell(DATE, CODE);
    await expect(editor.getByTestId('roster-entry')).toHaveCount(18);

    const nestedScrolls = () => editor.evaluate(el => [...el.querySelectorAll('ul, [role=tabpanel]')]
      .filter(node => getComputedStyle(node).overflowY === 'auto' && node.scrollHeight > node.clientHeight).length);
    expect(await nestedScrolls()).toBe(0);
    await editor.getByRole('tab', { name: 'Dodaj osoby' }).click();
    const search = editor.getByRole('searchbox', { name: 'Szukaj personelu' });
    const selections = editor.getByRole('list', { name: 'Wybrane osoby' });
    const save = editor.getByRole('button', { name: 'Dodaj do grafiku' });
    await search.fill('nieistniejące nazwisko');
    await expect(editor.getByText('Brak wyników dla podanego wyszukiwania')).toBeVisible();

    const pick = async (label: string) => {
      await search.fill(label.split(' ')[1].toLowerCase());
      await editor.getByRole('checkbox', { name: label, exact: true }).check();
    };
    await pick(first.label);
    await pick(second.label);
    await expect(selections.getByText(first.label)).toBeVisible();
    await expect(selections.getByText(second.label)).toBeVisible();
    await editor.getByRole('button', { name: 'Wyczyść wybór' }).click();
    await expect(selections).toBeHidden();
    await expect(save).toBeDisabled();
    await pick(first.label);
    await pick(second.label);

    await sql`UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"role":"family"}'
      WHERE id = ${second.id}`;
    await save.click();
    await expect(editor.getByRole('alert')).toBeVisible();
    await expect(selections.getByText(first.label)).toBeVisible();
    await expect(editor.getByRole('checkbox', { name: second.label })).toBeChecked();
    const [afterFailure] = await sql`SELECT count(*)::int AS count FROM shift_roster
      WHERE shift_definition_id = ${shift.id} AND shift_date = ${DATE}`;
    expect(afterFailure.count).toBe(18);

    await sql`UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"role":"nurse"}'
      WHERE id = ${second.id}`;
    await sql`INSERT INTO shift_roster (organization_id, shift_definition_id, shift_date, user_id, is_shift_lead)
      VALUES (${admin.org}, ${shift.id}, ${DATE}, ${first.id}, true)`;
    await save.click();
    await expect(editor.getByTestId('roster-entry')).toHaveCount(20);
    await expect(shifts.entry(DATE, CODE, first.label)).toContainText('Kierownik zmiany');
    await expect(shifts.entry(DATE, CODE, second.label)).toHaveCount(1);

    await sql`INSERT INTO shift_roster (organization_id, shift_definition_id, shift_date, user_id)
      SELECT ${admin.org}, ${shift.id}, ${DATE}, id FROM auth.users
      WHERE raw_app_meta_data->>'organization_id' = ${admin.org}
        AND raw_app_meta_data->>'role' IN ('nurse', 'org_admin')
        AND raw_app_meta_data->'is_active' IS DISTINCT FROM 'false'::jsonb
      ON CONFLICT (shift_definition_id, shift_date, user_id) DO NOTHING`;
    await page.reload();
    await shifts.openRosterCell(DATE, CODE);
    await editor.getByRole('tab', { name: 'Dodaj osoby' }).click();
    await expect(editor.getByText('Wszyscy z zespołu są już przypisani do tej zmiany')).toBeVisible();
  } finally {
    if (shiftId) await sql`DELETE FROM shift_definitions WHERE id = ${shiftId}`;
    if (people.length) await sql`DELETE FROM auth.users WHERE id = ANY(${sql.array(people.map(person => person.id), 2950)})`;
    await sql.end();
  }
});

import postgres from 'postgres';
import { test, expect } from '../fixtures/base-test';
import { ShiftTasksPage } from '../page-objects/ShiftTasksPage';
import { TEST_USERS } from '../fixtures/test-users';

/**
 * @REQ: NUR-TASKS
 *
 * SC-NUR-13/15: lista zadań zmiany — dodawanie ręczne (kierownik placówki: od razu „Do zrobienia”, personel: „Propozycja”),
 * źródło zadania widoczne, grupowanie per pokój i per podopieczny. Test tworzy własną zmianę „E2E Zadania”
 * i zadania z prefiksem „E2E ”, kasowane po teście.
 */
const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const PREFIX = 'E2E ';
const CODE = 'E2E-ZADANIA';
const CODE_2 = 'E2E-ZADANIA-N';
const DATE = '2026-11-09';
const SETTLE_DATE = '2026-11-10';
const PRINT_DATE = SETTLE_DATE;

test.describe('Zadania zmiany (@REQ: NUR-TASKS)', () => {
  test.describe.configure({ mode: 'serial' });
  let sql: postgres.Sql;
  let orgId = '';
  let resident: { id: string; name: string } = { id: '', name: '' };

  test.beforeAll(async () => {
    sql = postgres(dbUrl!, { prepare: false });
    const [admin] = await sql`SELECT raw_app_meta_data->>'organization_id' AS org FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}`;
    orgId = admin.org;
    const [r] = await sql`SELECT id::text AS id, last_name || ' ' || first_name AS name FROM public.residents
      WHERE organization_id = ${orgId} AND archived_at IS NULL ORDER BY last_name LIMIT 1`;
    resident = { id: r.id, name: r.name };
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
    await sql`INSERT INTO public.shift_definitions (organization_id, code, name, start_time, end_time, order_index)
      VALUES (${orgId}, ${CODE}, ${PREFIX + 'Zadania'}, '07:00', '19:00', 903), (${orgId}, ${CODE_2}, ${PREFIX + 'Zadania nocna'}, '19:00', '07:00', 904)`;
    await sql`INSERT INTO public.shift_roster (organization_id, shift_definition_id, shift_date, user_id)
      SELECT ${orgId}, d.id, slots.day, u.id FROM public.shift_definitions d CROSS JOIN auth.users u
      CROSS JOIN (VALUES (${DATE}::date), (${SETTLE_DATE}::date)) slots(day)
      WHERE d.organization_id = ${orgId} AND d.code = ${CODE} AND u.email = ${TEST_USERS.nurse.email}`;
  });

  test.afterAll(async () => {
    await sql`DELETE FROM public.shift_definitions WHERE organization_id = ${orgId} AND name LIKE ${PREFIX + '%'}`;
    await sql.end();
  });

  test('@REQ: NUR-TASKS - kierownik placówki dodaje zadanie dla podopiecznego i zadanie placówki; widać źródło i status', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, DATE);

    await tasks.addTask('E2E Zmierzyć ilość płynów', resident.id);
    await expect(tasks.task('E2E Zmierzyć ilość płynów')).toContainText('Do zrobienia');
    await expect(tasks.task('E2E Zmierzyć ilość płynów')).toContainText('Ręczne');

    await tasks.addTask('E2E Przewietrzyć świetlicę');
    await expect(tasks.task('E2E Przewietrzyć świetlicę')).toContainText('Zadanie wspólne');
  });

  test('@REQ: NUR-TASKS - cztery warianty z panelu placówki są wspólne z widokiem dyżuru', async ({ loginPage, page }) => {
    test.slow();
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    const [nurse] = await sql`SELECT id,
      COALESCE(NULLIF(btrim(raw_user_meta_data->>'full_name'), ''), 'Pracownik ' || left(id::text, 8)) AS name
      FROM auth.users WHERE email = ${TEST_USERS.nurse.email}`;
    const cases = [
      { title: 'E2E Przygotować świetlicę', residentId: null, assigneeId: null },
      { title: 'E2E Uzupełnić ręczniki', residentId: null, assigneeId: nurse.id },
      { title: 'E2E Przygotować do odwiedzin', residentId: resident.id, assigneeId: null },
      { title: 'E2E Towarzyszyć na zajęciach', residentId: resident.id, assigneeId: nurse.id },
    ];

    await tasks.gotoAdmin(CODE, DATE);
    for (const { title, residentId, assigneeId } of cases) {
      await tasks.openAddTask();
      await expect(page.getByRole('dialog')).toContainText(/poniedziałek 9\.11.*E2E Zadania/);
      await expect(tasks.adminResident).toHaveValue('');
      await expect(tasks.adminAssignee).toHaveValue('');
      await expect(tasks.adminAssignee.locator('option')).toHaveText(['Każdy na zmianie', nurse.name]);
      await tasks.adminTitle.fill(title);
      if (residentId) await tasks.adminResident.selectOption(residentId);
      if (assigneeId) await tasks.adminAssignee.selectOption(assigneeId);
      await tasks.saveButton.click();
      await expect(tasks.adminForm).toBeHidden();
      const row = tasks.task(title);
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(residentId ? resident.name : 'Placówka');
      await expect(row).toContainText(assigneeId ? nurse.name : 'Zadanie wspólne');
      await expect(row).toContainText('Do zrobienia');
    }

    await tasks.chooseShift(PREFIX + 'Zadania nocna');
    await expect(tasks.task(cases[0].title)).toHaveCount(0);
    await tasks.chooseShift(PREFIX + 'Zadania');
    await expect(tasks.task(cases[0].title)).toHaveCount(1);
    await tasks.nextDay();
    await expect(tasks.task(cases[0].title)).toHaveCount(0);

    await tasks.gotoAdmin(CODE, DATE);
    await tasks.markDone(cases[0].title);
    await expect(tasks.task(cases[0].title)).toContainText('Wykonane');
    await tasks.approvePlanButton.click();
    await tasks.printLink.click();
    await tasks.returnToApproval.click();
    await expect(page).toHaveURL(/\/admin\/shifts\/tasks\?/);
    await expect(tasks.task(cases[0].title)).toContainText('Wykonane');

    await page.context().clearCookies();
    await loginPage.loginAs('nurse');
    await tasks.goto(CODE, DATE);
    for (const { title } of cases) await expect(tasks.task(title)).toHaveCount(1);
    await expect(tasks.task(cases[0].title)).toContainText('Wykonane');
    await tasks.showMyTasks();
    for (const { title, assigneeId } of cases) await expect(tasks.task(title)).toHaveCount(assigneeId ? 1 : 0);
  });

  test('@REQ: NUR-TASKS - usunięcie wykonawcy z grafiku pozostawia wartości formularza', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    const [nurse] = await sql`SELECT id FROM auth.users WHERE email = ${TEST_USERS.nurse.email}`;
    const [shift] = await sql`SELECT id FROM public.shift_definitions WHERE organization_id = ${orgId} AND code = ${CODE}`;
    const title = 'E2E Sprawdzić wyposażenie na zajęcia';
    await tasks.gotoAdmin(CODE, DATE);
    await tasks.openAddTask();
    await tasks.adminTitle.fill(title);
    await tasks.adminResident.selectOption(resident.id);
    await tasks.adminAssignee.selectOption(nurse.id);
    await sql`DELETE FROM public.shift_roster WHERE shift_definition_id = ${shift.id} AND shift_date = ${DATE} AND user_id = ${nurse.id}`;
    try {
      await tasks.saveButton.click();
      await expect(tasks.adminForm.getByRole('alert')).toContainText('Ta osoba nie jest już w grafiku zmiany.');
      await expect(tasks.adminTitle).toHaveValue(title);
      await expect(tasks.adminResident).toHaveValue(resident.id);
      await expect(tasks.adminAssignee).toHaveValue(nurse.id);
      await tasks.adminAssignee.selectOption('');
      await tasks.saveButton.click();
      await expect(tasks.task(title)).toContainText('Zadanie wspólne');
    } finally {
      await sql`INSERT INTO public.shift_roster (organization_id, shift_definition_id, shift_date, user_id)
        VALUES (${orgId}, ${shift.id}, ${DATE}, ${nurse.id})`;
    }
  });

  test('@REQ: NUR-TASKS - karta podopiecznego otwiera formularz w panelu kierownika', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    await tasks.openFromResidentCard(resident.id);
    await expect(page).toHaveURL(/\/admin\/shifts\/tasks\?/);
    await expect(tasks.adminResident).toHaveValue(resident.id);
  });

  test('@REQ: NUR-TASKS - osoba z obsady ma dostęp do dyżurki, a panel wymaga roli kierownika', async ({ loginPage, page }) => {
    await loginPage.loginAs('nurse');
    const tasks = new ShiftTasksPage(page);
    await page.goto('/admin/shifts/tasks?' + new URLSearchParams({ shift: CODE, date: DATE }));
    await expect(page).toHaveURL(/\/unauthorized$/);
    await tasks.goto(CODE, DATE);
    await expect(tasks.heading).toBeVisible();
  });

  test('@REQ: NUR-TASKS - wyłączony moduł ukrywa menu i blokuje bezpośrednie wejście kierownika', async ({ loginPage, adminDashboardPage, page }) => {
    await loginPage.loginAs('org_admin');
    const [admin] = await sql`SELECT id FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}`;
    const [original] = await sql`SELECT enabled, updated_by, updated_at FROM public.organization_feature_flags
      WHERE organization_id = ${orgId} AND feature_key = 'module_shift_tasks'`;
    await sql`INSERT INTO public.organization_feature_flags (organization_id, feature_key, enabled, updated_by)
      VALUES (${orgId}, 'module_shift_tasks', false, ${admin.id})
      ON CONFLICT (organization_id, feature_key) DO UPDATE SET enabled = false`;
    try {
      await page.goto('/admin/shifts/tasks');
      await expect(page.getByText('Moduł niedostępny', { exact: true })).toBeVisible();
      await adminDashboardPage.openFacilityMenu();
      await expect(adminDashboardPage.shiftTasksLink).toHaveCount(0);
    } finally {
      if (original) {
        await sql`UPDATE public.organization_feature_flags SET enabled = ${original.enabled},
          updated_by = ${original.updated_by}, updated_at = ${original.updated_at}
          WHERE organization_id = ${orgId} AND feature_key = 'module_shift_tasks'`;
      } else {
        await sql`DELETE FROM public.organization_feature_flags
          WHERE organization_id = ${orgId} AND feature_key = 'module_shift_tasks'`;
      }
    }
  });

  test('@REQ: NUR-TASKS - lista grupuje się według pokoi albo podopiecznych', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, DATE);

    await tasks.byRoomLink.click();
    await expect(tasks.group(/Pokój|Zadania placówki/).first()).toBeVisible();
    await tasks.byResidentLink.click();
    await expect(page).toHaveURL(/group=resident/);
    await expect(tasks.group(resident.name)).toContainText('E2E Zmierzyć ilość płynów');
    await tasks.byRoomLink.click();
    await expect(page).toHaveURL(/group=room/);
  });

  test('@REQ: NUR-TASKS - personel opiekuńczy dodaje wyłącznie propozycję', async ({ loginPage, page }) => {
    await loginPage.loginAs('nurse');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, DATE);

    await tasks.addTask('E2E Pomóc przy kolacji', resident.id);
    await expect(tasks.task('E2E Pomóc przy kolacji')).toContainText('Propozycja');
  });

  /** Zadania do rozliczenia wstawia baza, żeby test nie zależał od kolejności poprzednich. */
  async function seedTask(title: string, status: 'PROPOSED' | 'TODO', date = SETTLE_DATE, residentId: string | null = null) {
    const [admin] = await sql`SELECT id FROM auth.users WHERE email = ${TEST_USERS.org_admin.email}`;
    await sql`INSERT INTO public.shift_tasks (organization_id, shift_definition_id, shift_date, title, source, status, created_by, resident_id)
      SELECT ${orgId}, id, ${date}, ${title}, 'MANUAL', ${status}, ${admin.id}, ${residentId} FROM public.shift_definitions
      WHERE organization_id = ${orgId} AND code = ${CODE}`;
  }

  test('@REQ: NUR-TASKS - kierownik zatwierdza propozycję i oznacza zadanie jako wykonane', async ({ loginPage, page }) => {
    await seedTask('E2E Propozycja do zatwierdzenia', 'PROPOSED');
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, SETTLE_DATE);

    await expect(tasks.task('E2E Propozycja do zatwierdzenia')).toContainText('Propozycja');
    await tasks.approveProposal('E2E Propozycja do zatwierdzenia');
    await expect(tasks.task('E2E Propozycja do zatwierdzenia')).toContainText('Do zrobienia');
    await tasks.markDone('E2E Propozycja do zatwierdzenia');
    await expect(tasks.task('E2E Propozycja do zatwierdzenia')).toContainText('Wykonane');
  });

  test('@REQ: NUR-TASKS - anulowanie wymaga powodu i pokazuje go przy zadaniu', async ({ loginPage, page }) => {
    await seedTask('E2E Zadanie do anulowania', 'TODO');
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, SETTLE_DATE);

    await tasks.cancel('E2E Zadanie do anulowania', '');
    await expect(tasks.task('E2E Zadanie do anulowania').getByRole('alert')).toContainText('Podaj powód anulowania.');
    await tasks.cancel('E2E Zadanie do anulowania', 'Podopieczny odmówił');
    await expect(tasks.task('E2E Zadanie do anulowania')).toContainText('Anulowane');
    await expect(tasks.task('E2E Zadanie do anulowania')).toContainText('Powód: Podopieczny odmówił');
  });

  test('@REQ: NUR-TASKS - przeniesione zadanie znika ze zmiany źródłowej i wraca na docelowej z oznaczeniem', async ({ loginPage, page }) => {
    await seedTask('E2E Zadanie do przeniesienia', 'TODO');
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, SETTLE_DATE);

    await tasks.carry('E2E Zadanie do przeniesienia', PREFIX + 'Zadania nocna', SETTLE_DATE);
    await expect(tasks.task('E2E Zadanie do przeniesienia')).toHaveCount(0);

    await tasks.goto(CODE_2, SETTLE_DATE);
    await expect(tasks.task('E2E Zadanie do przeniesienia')).toContainText('Przeniesione z poprzedniej zmiany');
  });

  test('@REQ: NUR-SHIFT-PLAN-PRINT - kierownik zatwierdza plan zmiany; każde zatwierdzenie podnosi wersję', async ({ loginPage, page }) => {
    await loginPage.loginAs('org_admin');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, SETTLE_DATE);

    await expect(tasks.planStatus).toContainText('Plan nie został zatwierdzony');
    await tasks.approvePlanButton.click();
    await expect(tasks.planStatus).toContainText('Plan zatwierdzony, wersja 1');
    await tasks.approvePlanButton.click();
    await expect(tasks.planStatus).toContainText('Plan zatwierdzony, wersja 2');
  });

  test('@REQ: NUR-TASKS - personel bez roli kierownika zmiany nie ma przycisków rozliczenia ani zatwierdzenia planu', async ({ loginPage, page }) => {
    await seedTask('E2E Zadanie widoczne dla personelu', 'TODO');
    await loginPage.loginAs('nurse');
    const tasks = new ShiftTasksPage(page);
    await tasks.goto(CODE, SETTLE_DATE);

    await expect(tasks.task('E2E Zadanie widoczne dla personelu')).toBeVisible();
    await expect(tasks.task('E2E Zadanie widoczne dla personelu').getByRole('button')).toHaveCount(0);
    await expect(tasks.approvePlanButton).toHaveCount(0);
  });

  test('@REQ: NUR-SHIFT-PLAN-PRINT - wydruk pokazuje zatwierdzoną wersję w obu układach i wiąże ją z audytem', async ({ loginPage, page, browserName }, testInfo) => {
    test.slow();
    const chromiumDesktop = browserName === 'chromium' && testInfo.project.name === 'chromium';
    const sampleRows = chromiumDesktop ? 65 : 1;
    await seedTask('E2E Zadanie na wydruk', 'TODO');
    await seedTask('E2E Propozycja poza wydrukiem', 'PROPOSED', PRINT_DATE, resident.id);
    await sql`INSERT INTO public.shift_tasks (organization_id, shift_definition_id, shift_date, title, source, status, created_by, resident_id)
      SELECT ${orgId}, d.id, ${PRINT_DATE}, 'E2E Próbka ' || lpad(n::text, 3, '0') ||
        ' Sprawdzić przygotowanie pokoju i uzupełnić materiały na kolejną zmianę. ' ||
        'Zostawić uporządkowane miejsce pracy i przekazać brakujące materiały do uzupełnienia.',
        'MANUAL', 'TODO', u.id, ${resident.id}
      FROM public.shift_definitions d CROSS JOIN auth.users u CROSS JOIN generate_series(1, ${sampleRows}::int) AS n
      WHERE d.organization_id = ${orgId} AND d.code = ${CODE} AND u.email = ${TEST_USERS.org_admin.email}`;
    const [shift] = await sql`SELECT id FROM public.shift_definitions WHERE organization_id = ${orgId} AND code = ${CODE}`;
    const [facility] = await sql`SELECT name FROM public.organizations WHERE id = ${orgId}`;
    const [lead] = await sql`SELECT id, raw_user_meta_data->>'full_name' AS name FROM auth.users WHERE email = ${TEST_USERS.nurse.email}`;
    await sql`UPDATE public.shift_roster SET is_shift_lead = true
      WHERE shift_definition_id = ${shift.id} AND shift_date = ${PRINT_DATE} AND user_id = ${lead.id}`;
    await sql`DELETE FROM public.shift_plan_approvals WHERE shift_definition_id = ${shift.id} AND shift_date = ${PRINT_DATE}`;
    const printAudits = () => sql`SELECT (payload->>'version')::int AS version,
        (performed_by = (SELECT id FROM auth.users WHERE email = ${TEST_USERS.org_admin.email})) AS actor_ok,
        created_at IS NOT NULL AS time_ok,
        payload - 'shift_definition_id' - 'shift_date' - 'version' = '{}'::jsonb AS minimal
      FROM public.audit_logs
      WHERE organization_id = ${orgId} AND action = 'SHIFT_PLAN_PRINTED'
        AND payload->>'shift_definition_id' = ${shift.id} AND payload->>'shift_date' = ${PRINT_DATE}
      ORDER BY version`;
    const auditFor = (version: number) => ({ version, actor_ok: true, time_ok: true, minimal: true });
    const capturePdf = (groupBy: 'room' | 'resident') =>
      page.pdf({ path: testInfo.outputPath(`shift-plan-${groupBy}-a4.pdf`), preferCSSPageSize: true });
    await loginPage.loginAs('org_admin');
    await page.addInitScript(() => { (window as unknown as { __printed: number }).__printed = 0; window.print = () => { (window as unknown as { __printed: number }).__printed++; }; });
    const tasks = new ShiftTasksPage(page);

    await tasks.gotoPrint(CODE, PRINT_DATE);
    const print = tasks.printPreview;
    await expect(print.getByText('Najpierw zatwierdź plan zmiany')).toBeVisible();
    await expect(tasks.printButton).toHaveCount(0);

    await tasks.goto(CODE, PRINT_DATE, 'room');
    await tasks.approvePlanButton.click();
    await expect(tasks.planStatus).toContainText('Plan zatwierdzony', { timeout: 15_000 });
    const printCount = () => page.evaluate(() => (window as unknown as { __printed: number }).__printed);
    for (const groupBy of ['room', 'resident'] as const) {
      await tasks.goto(CODE, PRINT_DATE, groupBy);
      await tasks.printLink.click();
      await expect(page).toHaveURL(new RegExp(`shift-plan/print\\?.*groupBy=${groupBy}`));
      await expect(print.getByRole('heading', { name: groupBy === 'resident' ? new RegExp(resident.name) : /^(Pokój |Bez pokoju)/ })).toBeVisible();
      await expect(print.getByRole('heading', { name: 'Zadania placówki' })).toBeVisible();
      await expect(print.getByText('E2E Zadanie na wydruk')).toBeVisible();
      await expect(print.getByText('E2E Propozycja poza wydrukiem')).toHaveCount(0);
      await expect(print.getByText(facility.name, { exact: true })).toBeVisible();
      await expect(print.getByText(/E2E Zadania, 07:00.*19:00.*Wersja 1/)).toBeVisible();
      await expect(print.getByText(/10 listopada 2026/)).toBeVisible();
      await expect(print.getByText('Podpis kierownika zmiany', { exact: true })).toBeVisible();
      await expect(print.getByText('Dokument wewnętrzny placówki — nie przekazywać osobom trzecim')).toBeVisible();
      if (lead.name) await expect(print.getByText(lead.name, { exact: true })).toHaveCount(0);
      if (groupBy === 'room') {
        await tasks.printButton.click();
        await expect.poll(printCount).toBe(1);
        if (chromiumDesktop) await capturePdf('room');
      }
    }
    await page.emulateMedia({ media: 'print' });
    await expect(print.getByText('E2E Zadanie na wydruk')).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
    await tasks.printButton.click();
    await expect.poll(printCount).toBe(1);
    await expect(print.getByText(/Data wydruku.*\d{2}:\d{2}/)).toBeVisible();
    expect(await printAudits()).toEqual([auditFor(1), auditFor(1)]);

    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(print.getByText('E2E Zadanie na wydruk')).toBeHidden();
    await page.emulateMedia({ media: 'screen' });

    const otherPage = await page.context().newPage();
    const otherTasks = new ShiftTasksPage(otherPage);
    await otherTasks.goto(CODE, PRINT_DATE);
    await otherTasks.approvePlanButton.click();
    await expect(otherTasks.planStatus).toContainText('Plan zatwierdzony, wersja 2', { timeout: 15_000 });
    await otherPage.close();

    await tasks.printButton.click();
    const outdatedPreview = 'Zatwierdzono nowszą wersję planu. Odśwież podgląd przed wydrukiem.';
    await expect(page.getByRole('alert').filter({ hasText: outdatedPreview })).toBeVisible();
    expect(await printCount()).toBe(1);
    expect(await printAudits()).toEqual([auditFor(1), auditFor(1)]);
    await expect(page.locator('[data-slot=page-header-description]:visible').filter({ hasText: 'Wersja 1' })).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-slot=page-header-description]:visible').filter({ hasText: 'Wersja 2' })).toBeVisible();
    await tasks.printButton.click();
    await expect.poll(printCount).toBe(1);
    expect(await printAudits()).toEqual([auditFor(1), auditFor(1), auditFor(2)]);

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('[data-slot=page-header-description]:visible').filter({ hasText: 'Wersja 2' })).toBeVisible();
    await expect(print.getByText('E2E Zadanie na wydruk')).toBeVisible();
    await expect(tasks.printButton).toBeHidden();
    await expect(page.getByRole('banner')).toBeHidden();
    await expect(page.locator('[data-slot="sidebar"]:visible')).toHaveCount(0);
    if (chromiumDesktop) await capturePdf('resident');

    await seedTask('E2E Zadanie dodane po zatwierdzeniu', 'TODO', PRINT_DATE);
    await page.emulateMedia({ media: 'screen' });
    await tasks.printButton.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Zadania zmieniły się po akceptacji.' })).toBeVisible();
    expect(await printCount()).toBe(1);
    await tasks.gotoPrint(CODE, PRINT_DATE, 'resident');
    await expect(print.getByText('Plan wymaga ponownego zatwierdzenia')).toBeVisible();
    await expect(tasks.printButton).toHaveCount(0);
    await tasks.returnToApproval.click();
    await expect(page).toHaveURL(new RegExp(`/staff/shift-tasks\\?shift=${CODE}&date=${PRINT_DATE}`));
    await expect(tasks.approvePlanButton).toBeVisible();
    expect(await printAudits()).toEqual([auditFor(1), auditFor(1), auditFor(2)]);
  });

  test('@REQ: NUR-SHIFT-CLOSURE - kierownik przypisuje z grafiku, a personel widzi pracownika i zadania wspólne', async ({ loginPage, page }) => {
    const date = '2026-11-11';
    const assigned = 'E2E Zadanie przypisane';
    const shared = 'E2E Zadanie wspólne';
    await seedTask(assigned, 'TODO', date);
    await seedTask(shared, 'TODO', date);
    const [nurse] = await sql`SELECT id, raw_app_meta_data AS metadata FROM auth.users WHERE email = ${TEST_USERS.nurse.email}`;
    try {
      await sql`UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"is_active":true}'::jsonb WHERE id = ${nurse.id}`;
      await sql`INSERT INTO public.shift_roster (organization_id, shift_definition_id, shift_date, user_id)
        SELECT ${orgId}, id, ${date}, ${nurse.id} FROM public.shift_definitions WHERE organization_id = ${orgId} AND code = ${CODE}`;

      await loginPage.loginAs('org_admin');
      const tasks = new ShiftTasksPage(page);
      await tasks.goto(CODE, date);
      const option = tasks.assigneeSelect(assigned).locator(`option[value="${nurse.id}"]`);
      await expect(option).toHaveCount(1);
      const name = (await option.textContent())!;
      await tasks.approvePlanButton.click();
      await expect(tasks.planStatus).toContainText('Plan zatwierdzony, wersja 1');
      await tasks.assign(assigned, nurse.id);
      await expect(tasks.planStatus).toContainText('Plan wymaga ponownego zatwierdzenia');
      await expect(tasks.printLink).toHaveCount(0);
      await page.getByRole('link', { name: 'Według pracowników' }).click();
      await expect(tasks.group(name)).toContainText(assigned);
      await expect(tasks.group('Zadania wspólne')).toContainText(shared);
      await tasks.approvePlanButton.click();
      await expect(tasks.planStatus).toContainText('Plan zatwierdzony, wersja 2');
      await tasks.printLink.click();
      await expect(page.getByRole('row').filter({ hasText: assigned })).toContainText(name);

      await page.context().clearCookies();
      await loginPage.loginAs('nurse');
      await tasks.goto(CODE, date);
      await page.getByRole('link', { name: 'Według pracowników' }).click();
      await expect(tasks.group(name)).toContainText(assigned);
      await expect(tasks.assigneeSelect(assigned)).toHaveCount(0);
    } finally {
      await sql`UPDATE auth.users SET raw_app_meta_data = ${sql.json(nurse.metadata)} WHERE id = ${nurse.id}`;
    }
  });

});

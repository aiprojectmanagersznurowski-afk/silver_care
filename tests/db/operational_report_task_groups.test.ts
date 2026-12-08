import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'

const database = new URL(process.env.DATABASE_URL!)
if (!['127.0.0.1', 'localhost'].includes(database.hostname) || database.port !== '54322'
  || database.username !== 'postgres' || database.pathname !== '/postgres') {
  throw new Error('Operational report task group tests require the local Supabase test database')
}
const sql = postgres(database.toString(), { prepare: false })
type Tx = postgres.TransactionSql
const rollback = Symbol('rollback')

afterAll(() => sql.end())

async function transaction(test: (tx: Tx) => Promise<void>) {
  await sql.begin(async (tx) => {
    await test(tx)
    throw rollback
  }).catch((error: unknown) => {
    if (error !== rollback) throw error
  })
}

async function staff(tx: Tx | postgres.Sql, user: string, org: string, role = 'org_admin', aal = 'aal2') {
  await tx`SET LOCAL ROLE authenticated`
  await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({
    sub: user, role: 'authenticated', aal, session_id: randomUUID(),
    app_metadata: { role, organization_id: org },
  })}, true)`
}

async function service(tx: Tx | postgres.Sql) {
  await tx`SET LOCAL ROLE service_role`
  await tx`SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true)`
}

async function setupFixture(tx: Tx | postgres.Sql) {
  const org = randomUUID()
  const other = randomUUID()
  const admin = randomUUID()
  const nurseMember = randomUUID()
  const nurseOther = randomUUID()
  await tx`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Placówka A'), (${other}, 'Placówka B')`
  await tx`INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data) VALUES
    (${admin}, 'authenticated', 'authenticated', ${`admin-${admin}@test.local`}, jsonb_build_object('role', 'org_admin', 'organization_id', ${org}::uuid)),
    (${nurseMember}, 'authenticated', 'authenticated', ${`n1-${nurseMember}@test.local`}, jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid)),
    (${nurseOther}, 'authenticated', 'authenticated', ${`n2-${nurseOther}@test.local`}, jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid))`
  return { org, other, admin, nurseMember, nurseOther }
}

describe('@REQ: OPERATIONAL-REPORT-TASK-GROUPS — grupy zadaniowe i kolejki', () => {
  it('tworzy grupę, przypisuje członka, ustawia domyślną grupę i chroni przed duplikatami/błędną wersją', async () => {
    await transaction(async (tx) => {
      const { org, other, admin, nurseMember, nurseOther } = await setupFixture(tx)
      await staff(tx, admin, org, 'org_admin')

      const [group] = await tx`SELECT * FROM public.upsert_operational_task_group(${org}, NULL, 'Kuchnia', false)`
      const [archivedGroup] = await tx`SELECT * FROM public.upsert_operational_task_group(${org}, NULL, 'Stara grupa', false)`
      await tx`SELECT * FROM public.upsert_operational_task_group(${org}, ${archivedGroup.id}, NULL, true)`

      await tx`SELECT public.set_operational_task_group_member(${org}, ${group.id}, ${nurseMember}, true)`
      await tx`SELECT public.set_organization_report_category_default_group(${org}, 'catering_kitchen', ${group.id})`

      await expect(
        tx.savepoint((sp) => sp`SELECT public.set_organization_report_category_default_group(${org}, 'catering_kitchen', ${archivedGroup.id})`),
      ).rejects.toThrow(/ACTIVE_GROUP_REQUIRED/)

      await tx`RESET ROLE`
      const [report] = await tx`INSERT INTO public.operational_reports (
        organization_id, category_code, period_start, period_end, source_event_ids, content, ai_model, ai_prompt_version, ai_generated_at
      ) VALUES (
        ${org}, 'catering_kitchen', '2026-11-18T00:00:00Z', '2026-11-19T00:00:00Z', '{}',
        '{"no_data":false,"summary":"Podsumowanie kuchni","events":["Brak masła"],"action_items":["Zamówić masło","Sprawdzić lodówkę"]}',
        'fixture', 'fixture', now()
      ) RETURNING *`

      await staff(tx, admin, org, 'org_admin')
      const proposals = await tx`SELECT * FROM public.sync_operational_report_proposals(${report.id})`
      expect(proposals).toHaveLength(2)
      expect(proposals[0].target_group_id).toBe(group.id)

      // Błędna wersja raportu odrzucona
      await expect(tx.savepoint((sp) => sp`SELECT public.decide_operational_report_proposals(${report.id}, 99, ${sp.json([
        { proposalId: proposals[0].id, action: 'CREATE', text: 'Zamówić 2kg masła', groupId: group.id },
      ])})`)).rejects.toThrow(/STALE_REPORT_VERSION/)

      // Archiwalna grupa odrzucona
      await expect(tx.savepoint((sp) => sp`SELECT public.decide_operational_report_proposals(${report.id}, ${report.content_version}, ${sp.json([
        { proposalId: proposals[0].id, action: 'CREATE', text: 'Zamówić 2kg masła', groupId: archivedGroup.id },
      ])})`)).rejects.toThrow(/ACTIVE_GROUP_REQUIRED/)

      // Zapis decyzji + idempotentne ponowienie
      const decisions = [
        { proposalId: proposals[0].id, action: 'CREATE', text: 'Zamówić 2kg masła', groupId: group.id },
        { proposalId: proposals[1].id, action: 'REJECT' },
      ]
      const [res1] = await tx`SELECT public.decide_operational_report_proposals(${report.id}, ${report.content_version}, ${tx.json(decisions)}) AS res`
      const [res2] = await tx`SELECT public.decide_operational_report_proposals(${report.id}, ${report.content_version}, ${tx.json(decisions)}) AS res`
      expect(res1.res.created).toBe(1)
      expect(res1.res.rejected).toBe(1)
      expect(res2.res.created).toBe(0)

      const tasks = await tx`SELECT * FROM public.operational_group_tasks WHERE organization_id = ${org}`
      expect(tasks).toHaveLength(1)
      expect(tasks[0].title).toBe('Zamówić 2kg masła')

      // Nie-członek nie widzi i nie może przejąć zadania
      await staff(tx, nurseOther, org, 'nurse')
      const nonMemberTasks = await tx`SELECT * FROM public.operational_group_tasks WHERE organization_id = ${org}`
      expect(nonMemberTasks).toHaveLength(0)
      await expect(tx.savepoint((sp) => sp`SELECT public.update_operational_group_task_status(${tasks[0].id}, 'IN_PROGRESS')`)).rejects.toThrow(/GROUP_MEMBERSHIP_REQUIRED/)

      // Członek widzi, przejmuje i kończy zadanie
      await staff(tx, nurseMember, org, 'nurse')
      const memberTasks = await tx`SELECT * FROM public.operational_group_tasks WHERE organization_id = ${org}`
      expect(memberTasks).toHaveLength(1)
      const [claimed] = await tx`SELECT * FROM public.update_operational_group_task_status(${tasks[0].id}, 'IN_PROGRESS')`
      expect(claimed.status).toBe('IN_PROGRESS')
      const [done] = await tx`SELECT * FROM public.update_operational_group_task_status(${tasks[0].id}, 'DONE')`
      expect(done.status).toBe('DONE')

      // Izolacja placówki B
      await staff(tx, admin, other, 'org_admin')
      const foreignTasks = await tx`SELECT * FROM public.operational_group_tasks WHERE organization_id = ${org}`
      expect(foreignTasks).toHaveLength(0)

      // Retencja raportu (usunięcie raportu źródłowego) zachowuje zadanie w kolejce z NULL source_report_id i proposal_id
      await tx`RESET ROLE`
      await tx`DELETE FROM public.operational_reports WHERE id = ${report.id}`
      const surviving = await tx`SELECT id, source_report_id, proposal_id, title FROM public.operational_group_tasks WHERE id = ${tasks[0].id}`
      expect(surviving).toHaveLength(1)
      expect(surviving[0].source_report_id).toBeNull()
      expect(surviving[0].proposal_id).toBeNull()
      expect(surviving[0].title).toBe('Zamówić 2kg masła')
    })
  })

  it('równoczesne ponowienia zapisu nie tworzą duplikatów zadań', async () => {
    const f = await sql.begin(async (tx) => setupFixture(tx))
    try {
      const [group] = await sql.begin(async (tx) => {
        await staff(tx, f.admin, f.org, 'org_admin')
        return tx`SELECT * FROM public.upsert_operational_task_group(${f.org}, NULL, 'Techniczny', false)`
      })
      const [report] = await sql.begin(async (tx) => {
        await tx`RESET ROLE`
        return tx`INSERT INTO public.operational_reports (
          organization_id, category_code, period_start, period_end, source_event_ids, content, ai_model, ai_prompt_version, ai_generated_at
        ) VALUES (
          ${f.org}, 'technical_maintenance', '2026-11-18T00:00:00Z', '2026-11-19T00:00:00Z', '{}',
          '{"no_data":false,"summary":"Podsumowanie","events":["Klamka"],"locations":["Korytarz"],"action_items":["Naprawić klamkę"]}',
          'fixture', 'fixture', now()
        ) RETURNING *`
      })
      const [proposal] = await sql.begin(async (tx) => {
        await staff(tx, f.admin, f.org, 'org_admin')
        return tx`SELECT * FROM public.sync_operational_report_proposals(${report.id})`
      })

      const payload = [{ proposalId: proposal.id, action: 'CREATE', text: 'Naprawić klamkę', groupId: group.id }]
      await Promise.all([
        sql.begin(async (tx) => {
          await staff(tx, f.admin, f.org, 'org_admin')
          return tx`SELECT public.decide_operational_report_proposals(${report.id}, ${report.content_version}, ${tx.json(payload)})`
        }),
        sql.begin(async (tx) => {
          await staff(tx, f.admin, f.org, 'org_admin')
          return tx`SELECT public.decide_operational_report_proposals(${report.id}, ${report.content_version}, ${tx.json(payload)})`
        }),
      ])

      const tasks = await sql`SELECT * FROM public.operational_group_tasks WHERE proposal_id = ${proposal.id}`
      expect(tasks).toHaveLength(1)
    } finally {
      await sql`DELETE FROM public.operational_group_tasks WHERE organization_id = ${f.org}`
      await sql`DELETE FROM public.operational_report_action_proposals WHERE organization_id = ${f.org}`
      await sql`DELETE FROM public.operational_reports WHERE organization_id = ${f.org}`
      await sql`DELETE FROM public.operational_task_groups WHERE organization_id = ${f.org}`
      await sql`DELETE FROM auth.users WHERE id IN (${f.admin}, ${f.nurseMember}, ${f.nurseOther})`
      await sql`DELETE FROM public.organizations WHERE id IN (${f.org}, ${f.other})
        AND NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE organization_id = organizations.id)`
    }
  })

  it('odrzuca wywołanie 6 funkcji SECURITY DEFINER z roli anon (REVOKE FROM PUBLIC, anon)', async () => {
    await transaction(async (tx) => {
      const dummyId = randomUUID()
      await tx`SET LOCAL ROLE anon`
      const calls: Array<() => Promise<unknown>> = [
        () => tx.savepoint((sp) => sp`SELECT public.upsert_operational_task_group(${dummyId}, NULL, 'Kuchnia', false)`),
        () => tx.savepoint((sp) => sp`SELECT public.set_operational_task_group_member(${dummyId}, ${dummyId}, ${dummyId}, true)`),
        () => tx.savepoint((sp) => sp`SELECT public.set_organization_report_category_default_group(${dummyId}, 'catering_kitchen', ${dummyId})`),
        () => tx.savepoint((sp) => sp`SELECT public.sync_operational_report_proposals(${dummyId})`),
        () => tx.savepoint((sp) => sp`SELECT public.decide_operational_report_proposals(${dummyId}, 1, '[]'::jsonb)`),
        () => tx.savepoint((sp) => sp`SELECT public.update_operational_group_task_status(${dummyId}, 'IN_PROGRESS')`),
      ]
      for (const call of calls) {
        await expect(call()).rejects.toThrow(/permission denied/i)
      }
    })
  })

  it('retencja po 365 dniach usuwa wygasłe zadania grup i zachowuje aktualne', async () => {
    await transaction(async (tx) => {
      const { org, admin } = await setupFixture(tx)
      await staff(tx, admin, org, 'org_admin')
      const [group] = await tx`SELECT * FROM public.upsert_operational_task_group(${org}, NULL, 'Kuchnia', false)`

      await tx`RESET ROLE`
      const [expiredTask] = await tx`INSERT INTO public.operational_group_tasks (
        organization_id, group_id, title, assigned_by, created_at
      ) VALUES (
        ${org}, ${group.id}, 'Zadanie sprzed ponad roku', ${admin}, now() - interval '366 days'
      ) RETURNING id`
      const [freshTask] = await tx`INSERT INTO public.operational_group_tasks (
        organization_id, group_id, title, assigned_by, created_at
      ) VALUES (
        ${org}, ${group.id}, 'Aktualne zadanie', ${admin}, now() - interval '10 days'
      ) RETURNING id`

      await service(tx)
      const [cleanup] = await tx`SELECT public.cleanup_expired_operational_reports(${org}) AS res`
      expect(cleanup.res.group_tasks_deleted).toBe(1)

      await tx`RESET ROLE`
      const remaining = await tx`SELECT id FROM public.operational_group_tasks WHERE organization_id = ${org}`
      expect(remaining.map((r) => r.id)).toEqual([freshTask.id])
      expect(remaining.map((r) => r.id)).not.toContain(expiredTask.id)
    })
  })
})

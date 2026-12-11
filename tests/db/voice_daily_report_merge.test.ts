import { randomUUID } from 'node:crypto'
import { NO_FAMILY_REPORT_DATA } from '../../packages/contracts/src/prompts'
import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'

const database = new URL(process.env.DATABASE_URL!)
if (
  !['127.0.0.1', 'localhost'].includes(database.hostname) ||
  !database.port ||
  database.username !== 'postgres' ||
  database.pathname !== '/postgres'
) {
  throw new Error('Local database required')
}

const sql = postgres(database.toString(), { prepare: false })
const rollback = Symbol('rollback')
const AI_DISCLOSURE = 'Podsumowanie generowane przy wsparciu AI, zatwierdzone przez personel placówki'

afterAll(() => sql.end())

async function createProjectedGeneralSegment(
  tx: postgres.Sql | postgres.TransactionSql,
  params: { org: string; author: string; resident: string; recordedAt: string; behavioralFacts: string[] }
) {
  const capture = randomUUID()
  const segment = randomUUID()
  await tx`INSERT INTO public.voice_captures
    (id, organization_id, source, source_key, storage_path, sha256, author_id, recorded_at, status)
    VALUES (${capture}, ${params.org}, 'APP_GENERAL', ${capture}, ${params.org + '/fixture/' + capture}, ${'b'.repeat(64)}, ${params.author}, ${params.recordedAt}, 'SEGMENTED')`
  await tx`INSERT INTO public.voice_segments
    (id, organization_id, capture_id, ordinal, start_ms, end_ms, transcript_path, assignment_status, author_id, author_attribution, resident_id)
    VALUES (${segment}, ${params.org}, ${capture}, 0, 0, 1000, ${params.org + '/fixture/' + segment}, 'RESIDENT', ${params.author}, 'AUTHENTICATED_SESSION', ${params.resident})`

  const [claimed] = await tx`SELECT set_config('role', 'service_role', true), public.claim_voice_segment_projection(${segment}) AS result`
  const payload = tx.json({
    behavioral_facts: params.behavioralFacts,
    operational_facts: [],
    category_codes: [],
    restricted_medical: [],
    proposed_tasks: [],
  })
  await tx`SELECT public.complete_voice_segment_projection(${segment}, ${claimed.result.token}, ${payload}::jsonb)`
  await tx`RESET ROLE`
  return segment
}

describe('Mergowanie raportów dobowych z notatki ogólnej i notatki podopiecznego', () => {
  it.each(['nagranie ogólne najpierw', 'notatka o podopiecznym najpierw'])(
    'łączy źródła dwóch osób w jeden szkic (%s) @REQ: REPORT-APPROVAL @REQ: VOICE-DOCK-REPORTS', async (order) => {
    await sql.begin(async (tx) => {
      const org = randomUUID()
      const author = randomUUID()
      const appAuthor = randomUUID()
      const resident = randomUUID()
      // W Warszawie jest już 25 listopada, mimo że UTC nadal wskazuje 24 listopada.
      const recordedAt = '2026-11-24T23:59:00Z'
      const generatedAt = '2026-11-25T00:01:00Z'

      await tx`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Fixture shared daily report')`
      await tx`INSERT INTO auth.users (id, aud, role, raw_app_meta_data)
        SELECT id, 'authenticated', 'authenticated', jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid)
        FROM unnest(${[author, appAuthor]}::uuid[]) AS u(id)`
      await tx`INSERT INTO public.residents (id, organization_id, first_name, last_name)
        VALUES (${resident}, ${org}, 'Anna', 'Testowa')`

      const segment1 = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident,
        recordedAt,
        behavioralFacts: ['Zjadła całe śniadanie.'],
      })
      const segment2 = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident,
        recordedAt,
        behavioralFacts: ['Wieczorem rozmawiała z bliskimi.'],
      })

      const generalFirst = order === 'nagranie ogólne najpierw'
      const lateAuthor = generalFirst ? appAuthor : author
      const [medicalDraft] = await tx`INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript, created_at)
        VALUES (${resident}, ${appAuthor}, 'local-pending-storage', 'Odnotowano odmowę przyjęcia leków.', ${generatedAt}) RETURNING id`
      const [draft] = await tx`INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript, created_at)
        VALUES (${resident}, ${appAuthor}, 'local-pending-storage', 'Po południu spacerowała po ogrodzie.', ${generatedAt})
        RETURNING id`
      const [lateDraft] = await tx`INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript, created_at)
        VALUES (${resident}, ${lateAuthor}, 'local-pending-storage', 'Jedna późna notatka.', ${generatedAt}) RETURNING id`

      await tx`SET LOCAL ROLE authenticated`
      const assumeNurse = (id: string) => tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({
        sub: id, role: 'authenticated', aal: 'aal2', session_id: randomUUID(),
        app_metadata: { role: 'nurse', organization_id: org },
      })}, true)`
      const review = async (id: string) => {
        await assumeNurse(author)
        const [result] = await tx`SELECT public.review_voice_family_facts(${id}, true) AS report_id`
        return result.report_id
      }
      const firstReportId = generalFirst ? await review(segment1) : null

      await assumeNurse(appAuthor)
      const [medical] = await tx`SELECT public.process_voice_draft_atomic(
        ${medicalDraft.id}, ${resident}, ${appAuthor},
        '{"medication_event":"refused"}'::jsonb,
        ${tx.json({ text: generalFirst ? `${NO_FAMILY_REPORT_DATA}\n\n${AI_DISCLOSURE}` : '' })},
        'test', 'test', ${generatedAt}
      ) AS result`
      expect(medical.result).toMatchObject({ success: true, log_id: expect.any(String), report_id: null })
      if (!generalFirst) {
        expect(await tx`SELECT id FROM public.daily_reports WHERE resident_id = ${resident}`).toEqual([])
      }

      const [appRes] = await tx`SELECT public.process_voice_draft_atomic(
        ${draft.id},
        ${resident},
        ${appAuthor},
        ${tx.json({ draft_id: draft.id, medical: null, medication_event: 'none' })},
        ${tx.json({
          draft_id: draft.id,
          text: `Po południu spacerowała po ogrodzie.\n\n${AI_DISCLOSURE}`,
          requires_staff_review: true,
        })},
        'test', 'test', ${generatedAt}
      ) AS res`

      const reportId = firstReportId ?? appRes.res.report_id
      expect(appRes.res.report_id).toBe(reportId)
      if (!generalFirst) expect(await review(segment1)).toBe(reportId)
      expect(await review(segment2)).toBe(reportId)

      await tx.savepoint(async (scope) => {
        // Współautorstwo raportu nie daje dostępu do cudzego źródła.
        await expect(scope`SELECT public.process_voice_draft_atomic(
          ${draft.id}, ${resident}, ${author}, '{}'::jsonb, '{}'::jsonb
        )`).rejects.toMatchObject({ code: '42501' })
        throw rollback
      }).catch((error: unknown) => { if (error !== rollback) throw error })

      await tx`RESET ROLE`
      const reports = await tx`SELECT id, author_id, status, content FROM public.daily_reports WHERE resident_id = ${resident}`
      expect(reports).toHaveLength(1)
      expect(reports[0].author_id).toBe(generalFirst ? author : appAuthor)
      expect(reports[0].status).toBe('DRAFT')
      expect(reports[0].content.requires_staff_review).toBe(true)
      const [provenance] = await tx`SELECT app_draft_entries, source_segment_ids
        FROM public.family_voice_report_provenance WHERE report_id = ${reportId}`
      expect(provenance.app_draft_entries).toEqual([expect.objectContaining({ draft_id: draft.id, author_id: appAuthor })])
      expect(provenance.source_segment_ids).toEqual(expect.arrayContaining([segment1, segment2]))

      const text = String(reports[0].content.text)
      expect(text).toContain('Zjadła całe śniadanie.')
      expect(text).toContain('Po południu spacerowała po ogrodzie.')
      expect(text).toContain('Wieczorem rozmawiała z bliskimi.')
      expect(text).not.toContain(NO_FAMILY_REPORT_DATA)
      expect(text.split(AI_DISCLOSURE).length - 1).toBe(1)

      await tx`UPDATE public.daily_reports SET status = 'PUBLISHED' WHERE id = ${reportId}`
      await tx`SET LOCAL ROLE authenticated`
      await assumeNurse(lateAuthor)
      const [late] = await tx`SELECT public.process_voice_draft_atomic(
        ${lateDraft.id}, ${resident}, ${lateAuthor}, '{"medication_event":"missed"}'::jsonb,
        '{"text":"Późna notatka"}'::jsonb, 'test', 'test', ${generatedAt}
      ) AS result`
      expect(late.result).toMatchObject({ success: true, log_id: expect.any(String), report_id: null })
      await tx`RESET ROLE`
      const [lateLog] = await tx`SELECT data FROM public.daily_logs WHERE id = ${late.result.log_id}`
      expect(lateLog.data).toMatchObject({ draft_id: lateDraft.id, medication_event: 'missed' })
      expect(await tx`SELECT status, content FROM public.daily_reports WHERE resident_id = ${resident}`)
        .toEqual([{ status: 'PUBLISHED', content: reports[0].content }])

      throw rollback
    }).catch((error: unknown) => {
      if (error !== rollback) throw error
    })
  })

  it('chroni ręczną korektę szkicu w całej sekwencji: ręczna korekta -> kolejna notatka o podopiecznym -> akceptacja kolejnego fragmentu ogólnego @REQ: REPORT-APPROVAL @REQ: VOICE-DOCK-REPORTS @REQ: VOICE-RESIDENT-ASSIGN', async () => {
    await sql.begin(async (tx) => {
      const org = randomUUID()
      const author = randomUUID()
      const resident = randomUUID()
      const nowIso = new Date().toISOString()

      await tx`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Fixture manual edit sequence')`
      await tx`INSERT INTO auth.users (id, aud, role, raw_app_meta_data)
        VALUES (${author}, 'authenticated', 'authenticated',
          jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid))`
      await tx`INSERT INTO public.residents (id, organization_id, first_name, last_name)
        VALUES (${resident}, ${org}, 'Marek', 'Przykładowy')`

      const segment1 = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident,
        recordedAt: nowIso,
        behavioralFacts: ['W południe zjadł zupę pomidorową.'],
      })
      const segment2 = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident,
        recordedAt: nowIso,
        behavioralFacts: ['Brał udział w zajęciach muzycznych.'],
      })

      await tx`SET LOCAL ROLE authenticated`
      await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({
        sub: author,
        role: 'authenticated',
        aal: 'aal2',
        session_id: randomUUID(),
        app_metadata: { role: 'nurse', organization_id: org },
      })}, true)`

      const [draft1] = await tx`INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript)
        VALUES (${resident}, ${author}, 'local-pending-storage', 'Rano wypił ciepłą herbatę.')
        RETURNING id`

      const [res1] = await tx`SELECT public.process_voice_draft_atomic(
        ${draft1.id},
        ${resident},
        ${author},
        ${tx.json({ draft_id: draft1.id, medical: null, medication_event: 'none' })},
        ${tx.json({
          draft_id: draft1.id,
          text: `Rano wypił ciepłą herbatę.\n\n${AI_DISCLOSURE}`,
          requires_staff_review: false,
        })}
      ) AS res`

      const [rev1] = await tx`SELECT public.review_voice_family_facts(${segment1}, true) AS report_id`
      expect(rev1.report_id).toBe(res1.res.report_id)

      // Krok 1: Ręczna korekta szkicu przez personel
      const manualText = 'Ręcznie zredagowany przez opiekunkę raport dnia — nie nadpisywać.'
      await tx`UPDATE public.daily_reports
        SET content = ${tx.json({ text: manualText })}::jsonb
        WHERE id = ${res1.res.report_id}`

      // Krok 2: Kolejna notatka o podopiecznym — musi uszanować ręczną edycję (nie nadpisywać ani nie resetować odcisku)
      const [draft2] = await tx`INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript)
        VALUES (${resident}, ${author}, 'local-pending-storage', 'Popołudnie spędził na czytaniu.')
        RETURNING id`

      const [followup] = await tx`SELECT public.process_voice_draft_atomic(
        ${draft2.id},
        ${resident},
        ${author},
        ${tx.json({ medical: 'Informacja tylko dla personelu.', medication_event: 'refused' })},
        ${tx.json({
          text: `Popołudnie spędził na czytaniu.\n\n${AI_DISCLOSURE}`,
          requires_staff_review: false,
        })}
      ) AS result`
      expect(followup.result).toMatchObject({ success: true, log_id: expect.any(String), report_id: null })
      const [log] = await tx`SELECT data FROM public.daily_logs WHERE id = ${followup.result.log_id}`
      expect(log.data).toMatchObject({ draft_id: draft2.id, medication_event: 'refused' })
      const [retry] = await tx`SELECT public.process_voice_draft_atomic(
        ${draft2.id}, ${resident}, ${author}, '{}'::jsonb, '{}'::jsonb
      ) AS result`
      expect(retry.result).toMatchObject({ success: true, idempotent: true, report_id: null })
      const matchingLogs = await tx`SELECT id FROM public.daily_logs WHERE data->>'draft_id' = ${draft2.id}`
      expect(matchingLogs).toEqual([{ id: followup.result.log_id }])

      // Krok 3: Akceptacja kolejnego fragmentu ogólnego — nadal musi odrzucić przebudowę i zachować ręczną korektę
      await tx`SAVEPOINT sp_general_after_manual`
      let generalAfterManualErr: { code?: string; message?: string } | null = null
      try {
        await tx`SELECT public.review_voice_family_facts(${segment2}, true)`
      } catch (err) {
        generalAfterManualErr = err as { code?: string; message?: string }
        await tx`ROLLBACK TO SAVEPOINT sp_general_after_manual`
      }
      expect(generalAfterManualErr?.message).toContain('VOICE_FAMILY_DRAFT_ALREADY_REVIEWED')

      const finalReports = await tx`SELECT id, status, content FROM public.daily_reports WHERE resident_id = ${resident}`
      expect(finalReports).toHaveLength(1)
      expect(finalReports[0].id).toBe(res1.res.report_id)
      expect(finalReports[0].content.text).toBe(manualText)

      throw rollback
    }).catch((error: unknown) => {
      if (error !== rollback) throw error
    })
  })

  it.each(['Notatka sprzed migracji o śniadaniu.', NO_FAMILY_REPORT_DATA])('adoptuje szkice sprzed migracji (bez wpisu w family_voice_report_provenance) z zachowaniem ID oraz ochrony edycji, publikacji i RLS nurse:own (%s) @REQ: REPORT-APPROVAL @REQ: VOICE-DOCK-REPORTS @REQ: VOICE-DRAFT-ISOLATION', async (legacyText) => {
    await sql.begin(async (tx) => {
      const org = randomUUID()
      const author = randomUUID()
      const otherNurse = randomUUID()
      const resUnedited = randomUUID()
      const resEdited = randomUUID()
      const resPublished = randomUUID()
      const resForeign = randomUUID()
      const nowIso = new Date().toISOString()

      await tx`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Fixture pre-migration drafts')`
      await tx`INSERT INTO auth.users (id, aud, role, raw_app_meta_data)
        VALUES
          (${author}, 'authenticated', 'authenticated', jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid)),
          (${otherNurse}, 'authenticated', 'authenticated', jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid))`
      await tx`INSERT INTO public.residents (id, organization_id, first_name, last_name)
        VALUES
          (${resUnedited}, ${org}, 'Irena', 'Szkicowa'),
          (${resEdited}, ${org}, 'Zofia', 'Edytowana'),
          (${resPublished}, ${org}, 'Jan', 'Opublikowany'),
          (${resForeign}, ${org}, 'Piotr', 'Obcy')`

      const legacyDraftId = randomUUID()
      const createdTs = nowIso

      // A. Nieedytowany szkic sprzed migracji (brak wiersza w family_voice_report_provenance)
      const [legacyClean] = await tx`INSERT INTO public.daily_reports
        (resident_id, author_id, content, status, ai_generated, created_at, updated_at)
        VALUES (
          ${resUnedited},
          ${author},
          ${tx.json({
            draft_id: legacyDraftId,
            text: `${legacyText}\n\n${AI_DISCLOSURE}`,
            requires_staff_review: true,
          })},
          'DRAFT',
          true,
          ${createdTs},
          ${createdTs}
        )
        RETURNING id`

      // B. Ręcznie edytowany szkic sprzed migracji (brak draft_id po zapisie z ReportCard, brak provenance)
      const [legacyEdited] = await tx`INSERT INTO public.daily_reports
        (resident_id, author_id, content, status, ai_generated, created_at, updated_at)
        VALUES (
          ${resEdited},
          ${author},
          ${tx.json({ text: 'Ręcznie poprawiony szkic sprzed migracji.' })},
          'DRAFT',
          true,
          ${createdTs},
          ${createdTs}
        )
        RETURNING id`

      // C. Opublikowany raport sprzed migracji (brak provenance)
      const [legacyPublished] = await tx`INSERT INTO public.daily_reports
        (resident_id, author_id, content, status, ai_generated, created_at, updated_at)
        VALUES (
          ${resPublished},
          ${author},
          ${tx.json({ draft_id: randomUUID(), text: 'Opublikowany raport sprzed migracji.' })},
          'PUBLISHED',
          true,
          ${createdTs},
          ${createdTs}
        )
        RETURNING id`

      // D. Szkic sprzed migracji należący do innej opiekunki (nurse:own)
      const [legacyForeign] = await tx`INSERT INTO public.daily_reports
        (resident_id, author_id, content, status, ai_generated, created_at, updated_at)
        VALUES (
          ${resForeign},
          ${otherNurse},
          ${tx.json({ draft_id: randomUUID(), text: 'Szkic innej opiekunki.' })},
          'DRAFT',
          true,
          ${createdTs},
          ${createdTs}
        ) RETURNING id`

      const [provBefore] = await tx`SELECT count(*)::int AS cnt FROM public.family_voice_report_provenance
        WHERE resident_id IN (${resUnedited}, ${resEdited}, ${resPublished}, ${resForeign})`
      expect(provBefore.cnt).toBe(0)

      const segClean = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident: resUnedited,
        recordedAt: nowIso,
        behavioralFacts: ['Po południu grała w szachy.'],
      })
      const segEdited = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident: resEdited,
        recordedAt: nowIso,
        behavioralFacts: ['Spacerowała po korytarzu.'],
      })
      const segPublished = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident: resPublished,
        recordedAt: nowIso,
        behavioralFacts: ['Obejrzał film przyrodniczy.'],
      })
      const segForeign = await createProjectedGeneralSegment(tx, {
        org,
        author,
        resident: resForeign,
        recordedAt: nowIso,
        behavioralFacts: ['Wypił kompot.'],
      })

      await tx`SET LOCAL ROLE authenticated`
      await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({
        sub: author,
        role: 'authenticated',
        aal: 'aal2',
        session_id: randomUUID(),
        app_metadata: { role: 'nurse', organization_id: org },
      })}, true)`

      // A: adopcja szkicu sprzed migracji — ten sam ID, zachowana treść i metadane, brak drugiego wiersza
      const [adopted] = await tx`SELECT public.review_voice_family_facts(${segClean}, true) AS report_id`
      expect(adopted.report_id).toBe(legacyClean.id)

      const cleanReports = await tx`SELECT id, content FROM public.daily_reports WHERE resident_id = ${resUnedited}`
      expect(cleanReports).toHaveLength(1)
      expect(cleanReports[0].id).toBe(legacyClean.id)
      expect(cleanReports[0].content.draft_id).toBe(legacyDraftId)
      expect(cleanReports[0].content.requires_staff_review).toBe(true)
      if (legacyText !== NO_FAMILY_REPORT_DATA) expect(cleanReports[0].content.text).toContain(legacyText)
      expect(cleanReports[0].content.text).not.toContain(NO_FAMILY_REPORT_DATA)
      expect(String(cleanReports[0].content.text)).toContain('Po południu grała w szachy.')
      expect(String(cleanReports[0].content.text).split(AI_DISCLOSURE).length - 1).toBe(1)

      // B: ochrona edycji dla szkicu sprzed migracji
      await tx`SAVEPOINT sp_legacy_edited`
      let legacyEditErr: { message?: string } | null = null
      try {
        await tx`SELECT public.review_voice_family_facts(${segEdited}, true)`
      } catch (err) {
        legacyEditErr = err as { message?: string }
        await tx`ROLLBACK TO SAVEPOINT sp_legacy_edited`
      }
      expect(legacyEditErr?.message).toContain('VOICE_FAMILY_DRAFT_ALREADY_REVIEWED')
      const [editedAfter] = await tx`SELECT content FROM public.daily_reports WHERE id = ${legacyEdited.id}`
      expect(editedAfter.content.text).toBe('Ręcznie poprawiony szkic sprzed migracji.')

      // C: ochrona publikacji dla raportu sprzed migracji
      await tx`SAVEPOINT sp_legacy_pub`
      let legacyPubErr: { message?: string } | null = null
      try {
        await tx`SELECT public.review_voice_family_facts(${segPublished}, true)`
      } catch (err) {
        legacyPubErr = err as { message?: string }
        await tx`ROLLBACK TO SAVEPOINT sp_legacy_pub`
      }
      expect(legacyPubErr?.message).toContain('VOICE_FAMILY_DRAFT_ALREADY_REVIEWED')
      const pubReports = await tx`SELECT id, status FROM public.daily_reports WHERE resident_id = ${resPublished}`
      expect(pubReports).toEqual([{ id: legacyPublished.id, status: 'PUBLISHED' }])

      // D: wspólne dopisanie przez RPC, z zachowaniem bezpośredniej izolacji nurse:own.
      const [foreign] = await tx`SELECT public.review_voice_family_facts(${segForeign}, true) AS report_id`
      expect(foreign.report_id).toBe(legacyForeign.id)
      expect(await tx`SELECT id FROM public.daily_reports WHERE id = ${legacyForeign.id}`).toEqual([])
      await tx`RESET ROLE`
      const [shared] = await tx`SELECT content FROM public.daily_reports WHERE id = ${legacyForeign.id}`
      expect(shared.content.text).toContain('Szkic innej opiekunki.')
      expect(shared.content.text).toContain('Wypił kompot.')

      throw rollback
    }).catch((error: unknown) => {
      if (error !== rollback) throw error
    })
  })

  it('koordynuje równoległy pierwszy zapis na dwóch połączeniach wspólną blokadą podopieczny-dzień @REQ: REPORT-APPROVAL @REQ: VOICE-DOCK-REPORTS @REQ: VOICE-RESIDENT-ASSIGN', async () => {
    const conn1 = postgres(database.toString(), { max: 1, prepare: false })
    const conn2 = postgres(database.toString(), { max: 1, prepare: false })
    const org = randomUUID()
    const author = randomUUID()
    const resident = randomUUID()
    const nowIso = new Date().toISOString()

    try {
      await sql`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Fixture concurrent first write')`
      await sql`INSERT INTO auth.users (id, aud, role, raw_app_meta_data)
        VALUES (${author}, 'authenticated', 'authenticated',
          jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid))`
      await sql`INSERT INTO public.residents (id, organization_id, first_name, last_name)
        VALUES (${resident}, ${org}, 'Kazimierz', 'Równoległy')`

      const segment = await sql.begin((setupTx) =>
        createProjectedGeneralSegment(setupTx, {
          org,
          author,
          resident,
          recordedAt: nowIso,
          behavioralFacts: ['Zjadł drugie śniadanie.'],
        })
      )
      const [draft] = await sql`INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript)
        VALUES (${resident}, ${author}, 'local-pending-storage', 'Uczestniczył w gimnastyce porannej.')
        RETURNING id`

      const claims = JSON.stringify({
        sub: author,
        role: 'authenticated',
        aal: 'aal2',
        session_id: randomUUID(),
        app_metadata: { role: 'nurse', organization_id: org },
      })

      let notifyConn1Locked!: () => void
      const conn1Locked = new Promise<void>((resolve) => {
        notifyConn1Locked = resolve
      })

      // Połączenie 1 otwiera transakcję, wywołuje review_voice_family_facts (pierwszy zapis)
      // i wstrzymuje commit na 80 ms, podczas gdy połączenie 2 startuje równolegle process_voice_draft_atomic.
      const tx1Promise = conn1.begin(async (tx1) => {
        await tx1`SET LOCAL ROLE authenticated`
        await tx1`SELECT set_config('request.jwt.claims', ${claims}, true)`
        const [rev] = await tx1`SELECT public.review_voice_family_facts(${segment}, true) AS report_id`
        notifyConn1Locked()
        await new Promise((r) => setTimeout(r, 80))
        return rev.report_id as string
      })

      const tx2Promise = (async () => {
        await conn1Locked
        return conn2.begin(async (tx2) => {
          await tx2`SET LOCAL ROLE authenticated`
          await tx2`SELECT set_config('request.jwt.claims', ${claims}, true)`
          const [app] = await tx2`SELECT public.process_voice_draft_atomic(
            ${draft.id},
            ${resident},
            ${author},
            ${tx2.json({ draft_id: draft.id, medical: null, medication_event: 'none' })},
            ${tx2.json({
              draft_id: draft.id,
              text: `Uczestniczył w gimnastyce porannej.\n\n${AI_DISCLOSURE}`,
              requires_staff_review: false,
            })},
            'model',
            'v1',
            ${nowIso}
          ) AS res`
          return app.res.report_id as string
        })
      })()

      const [reportId1, reportId2] = await Promise.all([tx1Promise, tx2Promise])
      expect(reportId2).toBe(reportId1)

      const reports = await sql`SELECT id, status, content FROM public.daily_reports WHERE resident_id = ${resident}`
      expect(reports).toHaveLength(1)
      expect(reports[0].id).toBe(reportId1)
      expect(String(reports[0].content.text)).toContain('Zjadł drugie śniadanie.')
      expect(String(reports[0].content.text)).toContain('Uczestniczył w gimnastyce porannej.')
      expect(String(reports[0].content.text).split(AI_DISCLOSURE).length - 1).toBe(1)
    } finally {
      await conn1.end()
      await conn2.end()
      await sql.begin(async (cleanup) => {
        await cleanup`SELECT set_config('audit.allow_redact', 'true', true)`
        await cleanup`DELETE FROM public.voice_captures WHERE organization_id = ${org}`
        await cleanup`DELETE FROM public.organizations WHERE id = ${org}`
        await cleanup`DELETE FROM auth.users WHERE id = ${author}`
        // Deleting captures and segments queues their fixture paths even without Storage objects.
        await cleanup`DELETE FROM public.voice_storage_deletions WHERE split_part(path, '/', 1) = ${org}`
      })
    }
  })

  it('uzasadnia SECURITY DEFINER i nie wyznacza doby z parametru klienta @REQ: REPORT-APPROVAL', async () => {
    await sql.begin(async (tx) => {
      const [meta] = await tx`
        SELECT pg_catalog.obj_description(
          'public.process_voice_draft_atomic(uuid,uuid,uuid,jsonb,jsonb,text,text,timestamptz,uuid)'::regprocedure,
          'pg_proc'
        ) AS comment,
        prosecdef
        FROM pg_proc
        WHERE oid = 'public.process_voice_draft_atomic(uuid,uuid,uuid,jsonb,jsonb,text,text,timestamptz,uuid)'::regprocedure`
      expect(meta.prosecdef).toBe(true)
      expect(String(meta.comment)).toContain('SECURITY DEFINER')
      expect(String(meta.comment)).toContain('REPORT-APPROVAL')

      const org = randomUUID()
      const otherOrg = randomUUID()
      const nurse = randomUUID()
      const resident = randomUUID()
      const otherResident = randomUUID()
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

      await tx`INSERT INTO public.organizations (id, name) VALUES (${org}, 'Org A'), (${otherOrg}, 'Org B')`
      await tx`INSERT INTO auth.users (id, aud, role, raw_app_meta_data)
        VALUES (${nurse}, 'authenticated', 'authenticated', jsonb_build_object('role', 'nurse', 'organization_id', ${org}::uuid))`
      await tx`INSERT INTO public.residents (id, organization_id, first_name, last_name)
        VALUES (${resident}, ${org}, 'Jan', 'Kowalski'), (${otherResident}, ${otherOrg}, 'Ewa', 'Nowak')`

      const [oldDraftReport] = await tx`
        INSERT INTO public.daily_reports (resident_id, author_id, content, status, ai_generated, created_at, updated_at)
        VALUES (${resident}, ${nurse}, '{"text":"Szkic sprzed tygodnia."}'::jsonb, 'DRAFT', true, ${weekAgo}, ${weekAgo})
        RETURNING id`

      const [foreignDraft] = await tx`
        INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript)
        VALUES (${otherResident}, ${nurse}, 'local-pending-storage', 'Syntetyczna notatka w innej placówce.')
        RETURNING id`

      await tx`SET LOCAL ROLE authenticated`
      await tx`SELECT set_config('request.jwt.claims', ${JSON.stringify({
        sub: nurse, role: 'authenticated', aal: 'aal2', session_id: randomUUID(),
        app_metadata: { role: 'nurse', organization_id: org },
      })}, true)`

      const [draft] = await tx`
        INSERT INTO public.voice_draft_notes (resident_id, nurse_id, audio_url, transcript, created_at)
        VALUES (${resident}, ${nurse}, 'local-pending-storage', 'Dzisiejsza notatka.', now() + interval '1 second')
        RETURNING id, created_at`
      const [serverTime] = await tx`SELECT now() AS created_at`
      expect(draft.created_at).toEqual(serverTime.created_at)

      const [editedDraft] = await tx`
        UPDATE public.voice_draft_notes SET transcript = 'Poprawiona syntetyczna notatka.', created_at = now() + interval '1 second'
        WHERE id = ${draft.id}
        RETURNING created_at`
      expect(editedDraft.created_at).toEqual(draft.created_at)

      // Próba przekazania daty sprzed tygodnia w p_ai_generated_at nie może dopisać do starego szkicu.
      const [res] = await tx`SELECT public.process_voice_draft_atomic(
        ${draft.id}, ${resident}, ${nurse},
        ${tx.json({ draft_id: draft.id, medical: null, medication_event: 'none' })},
        ${tx.json({ draft_id: draft.id, text: `Dzisiejsza notatka.\n\n${AI_DISCLOSURE}`, requires_staff_review: false })},
        'test', 'v1', ${weekAgo}
      ) AS result`

      expect(res.result.report_id).toBeTruthy()
      expect(res.result.report_id).not.toBe(oldDraftReport.id)

      // Próba wywołania dla podopiecznego z innej placówki jest odrzucana (42501).
      await tx.savepoint(async (scope) => {
        await expect(scope`SELECT public.process_voice_draft_atomic(
          ${foreignDraft.id}, ${otherResident}, ${nurse}, '{}'::jsonb, '{}'::jsonb
        )`).rejects.toMatchObject({ code: '42501' })
        throw rollback
      }).catch((err: unknown) => { if (err !== rollback) throw err })

      throw rollback
    }).catch((err: unknown) => { if (err !== rollback) throw err })
  })

  it('granica szkiców w shift_task_voice_source_current i sync_voice_task_suggestions używa retencji placówki @REQ: VOICE-RETENTION', async () => {
    await sql.begin(async (tx) => {
      const orgLong = randomUUID()
      const orgShort = randomUUID()
      const nurse = randomUUID()
      const resLong = randomUUID()
      const resShort = randomUUID()
      const shiftLong = randomUUID()
      const shiftShort = randomUUID()
      const taskLong = randomUUID()
      const taskShort = randomUUID()
      const draftLong = randomUUID()
      const draftShort = randomUUID()
      const tokenLong = randomUUID()
      const tokenShort = randomUUID()

      const days35Ago = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString()
      const days15Ago = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString()
      const todayWarsaw = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Warsaw' })

      await tx`INSERT INTO public.organizations (id, name) VALUES (${orgLong}, 'Org Ret 45'), (${orgShort}, 'Org Ret 10')`
      await tx`INSERT INTO public.voice_retention_settings (organization_id, retention_days) VALUES (${orgLong}, 45), (${orgShort}, 10)`
      await tx`INSERT INTO auth.users (id, aud, role, raw_app_meta_data)
        VALUES (${nurse}, 'authenticated', 'authenticated', jsonb_build_object('role', 'nurse', 'organization_id', ${orgLong}::uuid))`
      await tx`INSERT INTO public.residents (id, organization_id, first_name, last_name)
        VALUES (${resLong}, ${orgLong}, 'Anna', 'Długa'), (${resShort}, ${orgShort}, 'Jan', 'Krótki')`
      await tx`INSERT INTO public.shift_definitions (id, organization_id, code, name, start_time, end_time)
        VALUES (${shiftLong}, ${orgLong}, 'DAY', 'Całodobowa', '00:00', '23:59'), (${shiftShort}, ${orgShort}, 'DAY', 'Całodobowa', '00:00', '23:59')`
      await tx`INSERT INTO public.shift_tasks (id, organization_id, shift_definition_id, shift_date, resident_id, title, status, created_by)
        VALUES
          (${taskLong}, ${orgLong}, ${shiftLong}, ${todayWarsaw}, ${resLong}, 'Podanie wody', 'TODO', ${nurse}),
          (${taskShort}, ${orgShort}, ${shiftShort}, ${todayWarsaw}, ${resShort}, 'Spacer', 'TODO', ${nurse})`

      await tx`INSERT INTO public.voice_draft_notes (id, resident_id, nurse_id, audio_url, transcript, status, created_at, updated_at)
        VALUES
          (${draftLong}, ${resLong}, ${nurse}, 'local', 'Wypiła wodę.', 'PROCESSED', ${days35Ago}, ${days35Ago}),
          (${draftShort}, ${resShort}, ${nurse}, 'local', 'Był na spacerze.', 'PROCESSED', ${days15Ago}, ${days15Ago})`

      const hashLong = await tx`SELECT sha256(convert_to('Wypiła wodę.', 'UTF8')) AS h`
      const hashShort = await tx`SELECT sha256(convert_to('Był na spacerze.', 'UTF8')) AS h`
      const audioSha = 'a'.repeat(64)
      await tx`INSERT INTO private.app_voice_task_recordings (draft_id, recorded_at, received_at, audio_sha256, transcript_sha256)
        VALUES
          (${draftLong}, now(), ${days35Ago}, ${audioSha}, ${hashLong[0].h}),
          (${draftShort}, now(), ${days15Ago}, ${audioSha}, ${hashShort[0].h})`
      await tx`INSERT INTO public.voice_app_report_jobs (draft_id, token)
        VALUES (${draftLong}, ${tokenLong}), (${draftShort}, ${tokenShort})
        ON CONFLICT (draft_id) DO UPDATE SET token = EXCLUDED.token, completed_at = NULL`

      await tx`SET LOCAL ROLE service_role`
      await tx`SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true)`

      // Retencja 45 dni: szkic sprzed 35 dni jest nadal aktualny i dostaje listę zadań.
      const [longRes] = await tx`SELECT public.sync_voice_task_suggestions(NULL, ${draftLong}, ${tokenLong}, NULL) AS tasks`
      expect(longRes.tasks).toHaveLength(1)
      expect(longRes.tasks[0].id).toBe(taskLong)

      // Retencja 10 dni: szkic sprzed 15 dni jest już przeterminowany.
      const [shortRes] = await tx`SELECT public.sync_voice_task_suggestions(NULL, ${draftShort}, ${tokenShort}, NULL) AS tasks`
      expect(shortRes.tasks).toEqual([])

      await tx`RESET ROLE`

      // Sprawdź także bezpośrednio funkcję private.shift_task_voice_source_current.
      const [curLong] = await tx`SELECT private.shift_task_voice_source_current(
        jsonb_populate_record(NULL::public.shift_task_voice_suggestions, ${tx.json({
          organization_id: orgLong,
          resident_id: resLong,
          draft_id: draftLong,
          author_id: nurse,
          received_at: days35Ago,
          draft_updated_at: days35Ago,
        })})
      ) AS ok`
      expect(curLong.ok).toBe(true)

      const [curShort] = await tx`SELECT private.shift_task_voice_source_current(
        jsonb_populate_record(NULL::public.shift_task_voice_suggestions, ${tx.json({
          organization_id: orgShort,
          resident_id: resShort,
          draft_id: draftShort,
          author_id: nurse,
          received_at: days15Ago,
          draft_updated_at: days15Ago,
        })})
      ) AS ok`
      expect(curShort.ok).toBe(false)

      throw rollback
    }).catch((err: unknown) => { if (err !== rollback) throw err })
  })
})

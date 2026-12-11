-- @REQ: REPORT-APPROVAL
-- @REQ: VOICE-RETENTION
--
-- #374 (uwagi z review #373):
-- 1. Jawne uzasadnienie SECURITY DEFINER dla public.process_voice_draft_atomic (REPORT-APPROVAL).
-- 2. Doba raportu (v_report_day) i znaczniki created_at/updated_at wyznaczane po stronie serwera
--    z voice_draft_notes.created_at (fallback NOW()), a p_ai_generated_at wyłącznie jako metadane AI.
-- 3. Spójna granica retencji szkiców (COALESCE(retention_days, 30) z voice_retention_settings)
--    w private.shift_task_voice_source_current oraz public.sync_voice_task_suggestions.

-- Direct writes by signed-in users cannot set or move the server receipt time.
CREATE FUNCTION private.set_voice_draft_receipt_time()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.created_at := pg_catalog.now();
    ELSE
        NEW.created_at := OLD.created_at;
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.set_voice_draft_receipt_time() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER voice_draft_server_receipt_time
BEFORE INSERT OR UPDATE OF created_at ON public.voice_draft_notes
FOR EACH ROW WHEN (current_user = 'authenticated')
EXECUTE FUNCTION private.set_voice_draft_receipt_time();

CREATE OR REPLACE FUNCTION public.process_voice_draft_atomic(
    p_draft_id UUID,
    p_resident_id UUID,
    p_nurse_id UUID,
    p_daily_log_data JSONB,
    p_report_content JSONB,
    p_ai_model TEXT DEFAULT NULL,
    p_ai_prompt_version TEXT DEFAULT NULL,
    p_ai_generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    p_organization_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
-- Uprawnienia do wspólnego zapisu dotyczą wyłącznie tego RPC. Własność źródła,
-- placówka, rola, MFA i aktywny moduł są sprawdzane przed odczytem i zapisem.
SECURITY DEFINER
SET search_path = ''
SET log_parameter_max_length_on_error = 0
AS $$
DECLARE
    c_disclosure CONSTANT TEXT := 'Podsumowanie generowane przy wsparciu AI, zatwierdzone przez personel placówki';
    v_caller_uid UUID;
    v_caller_role TEXT;
    v_jwt_org_id UUID;
    v_effective_org_id UUID;
    v_draft_created_at TIMESTAMPTZ;
    v_effective_ts TIMESTAMPTZ;
    v_draft_status TEXT;
    v_existing_report_id UUID;
    v_existing_report_status TEXT;
    v_existing_report_content JSONB;
    v_log_id UUID;
    v_report_id UUID;
    v_report_day DATE;
    v_day_start TIMESTAMPTZ;
    v_day_end TIMESTAMPTZ;
    v_new_raw_text TEXT;
    v_new_has_disclosure BOOLEAN;
    v_new_clean_body TEXT;
    v_prev_raw_text TEXT;
    v_prev_has_disclosure BOOLEAN;
    v_prev_clean_body TEXT;
    v_combined_text TEXT;
    v_draft_ids JSONB;
    v_req_review BOOLEAN;
    v_final_content JSONB;
    v_is_same_single_draft BOOLEAN;
    v_write_family_report BOOLEAN;
BEGIN
    -- 0A. Weryfikacja tożsamości wywołującego (auth.uid())
    v_caller_uid := auth.uid();
    IF v_caller_uid IS NULL THEN
        RAISE EXCEPTION 'Unauthorized caller: nurse_id must match auth.uid()' USING ERRCODE = '42501';
    END IF;

    -- 0B. Weryfikacja roli z JWT ściśle według contracts/roles.contract.mjs
    v_caller_role := COALESCE(
        NULLIF(current_setting('request.jwt.claims', true), '')::jsonb -> 'app_metadata' ->> 'role',
        ''
    );
    IF v_caller_role <> 'nurse' THEN
        RAISE EXCEPTION 'Forbidden role for voice processing' USING ERRCODE = '42501';
    END IF;

    -- 0C. Weryfikacja zgodności p_nurse_id z auth.uid()
    IF p_nurse_id IS DISTINCT FROM v_caller_uid THEN
        RAISE EXCEPTION 'Unauthorized caller: nurse_id must match auth.uid()' USING ERRCODE = '42501';
    END IF;

    -- 0D. Weryfikacja izolacji organizacji
    v_jwt_org_id := public.get_jwt_organization_id();
    v_effective_org_id := COALESCE(p_organization_id, v_jwt_org_id);
    IF v_jwt_org_id IS NULL OR v_effective_org_id IS DISTINCT FROM v_jwt_org_id THEN
        RAISE EXCEPTION 'Draft resident/organization mismatch' USING ERRCODE = '42501';
    END IF;

    PERFORM private.require_report_staff(v_effective_org_id, ARRAY['nurse'], true);

    -- Doba raportu pochodzi z czasu utworzenia szkicu w bazie (nie z parametru klienta p_ai_generated_at).
    SELECT vdn.created_at INTO v_draft_created_at
    FROM public.voice_draft_notes vdn
    JOIN public.residents r ON r.id = vdn.resident_id
    WHERE vdn.id = p_draft_id AND vdn.nurse_id = v_caller_uid
      AND r.id = p_resident_id AND r.organization_id = v_effective_org_id
      AND r.archived_at IS NULL;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Draft resident/organization mismatch' USING ERRCODE = '42501';
    END IF;

    v_effective_ts := COALESCE(v_draft_created_at, NOW());
    v_report_day := (v_effective_ts AT TIME ZONE 'Europe/Warsaw')::date;
    v_day_start := v_report_day::timestamp AT TIME ZONE 'Europe/Warsaw';
    v_day_end := (v_report_day + 1)::timestamp AT TIME ZONE 'Europe/Warsaw';

    -- Wspólna blokada transakcyjna na parę (resident_id, report_day) — identyczny klucz jak w review_voice_family_facts.
    PERFORM pg_advisory_xact_lock(
        hashtextextended(concat('voice-family/', p_resident_id::text, '/', to_char(v_report_day, 'YYYY-MM-DD')), 0)
    );

    -- Rola wykonująca RPC widzi wyłącznie wynik dla swojego źródła i swojej placówki.
    SELECT vdn.status INTO v_draft_status
    FROM public.voice_draft_notes vdn
    JOIN public.residents r ON r.id = vdn.resident_id
    WHERE vdn.id = p_draft_id AND vdn.nurse_id = v_caller_uid
      AND r.id = p_resident_id AND r.organization_id = v_effective_org_id
      AND r.archived_at IS NULL
    FOR UPDATE OF vdn FOR KEY SHARE OF r;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Draft resident/organization mismatch' USING ERRCODE = '42501';
    END IF;

    IF v_draft_status = 'PROCESSED' THEN
        SELECT id, CASE WHEN author_id = v_caller_uid THEN content END
        INTO v_existing_report_id, v_existing_report_content
        FROM public.daily_reports
        WHERE resident_id = p_resident_id
          AND (
            content @> jsonb_build_object('draft_id', p_draft_id::text)
            OR content @> jsonb_build_object('draft_ids', jsonb_build_array(p_draft_id::text))
          )
        ORDER BY created_at DESC
        LIMIT 1;

        RETURN jsonb_build_object(
            'success', true,
            'idempotent', true,
            'report_id', v_existing_report_id,
            'report_content', v_existing_report_content
        );
    END IF;

    IF jsonb_typeof(p_daily_log_data) IS DISTINCT FROM 'object'
       OR jsonb_typeof(p_report_content) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Voice processing expects JSON objects' USING ERRCODE = '22023';
    END IF;
    p_daily_log_data := p_daily_log_data || jsonb_build_object('draft_id', p_draft_id);

    -- 2. Zapis / aktualizacja daily_logs (dane medyczne dla personelu)
    SELECT id INTO v_log_id
    FROM public.daily_logs
    WHERE resident_id = p_resident_id
      AND nurse_id = v_caller_uid
      AND data @> jsonb_build_object('draft_id', p_draft_id::text)
    LIMIT 1;

    IF v_log_id IS NOT NULL THEN
        UPDATE public.daily_logs
        SET data = p_daily_log_data,
            updated_at = NOW()
        WHERE id = v_log_id;
    ELSE
        INSERT INTO public.daily_logs (resident_id, nurse_id, data, created_at, updated_at)
        VALUES (p_resident_id, p_nurse_id, p_daily_log_data, NOW(), NOW())
        RETURNING id INTO v_log_id;
    END IF;

    v_new_raw_text := COALESCE(p_report_content->>'text', '');
    v_new_has_disclosure := position(c_disclosure in v_new_raw_text) > 0;
    v_new_clean_body := private.voice_app_report_body(v_new_raw_text, c_disclosure);

    -- 3. Wybierz kanoniczny raport dobowy, niezależnie od autora pierwszego źródła.
    -- Opublikowany raport zamyka dobę także wtedy, gdy istnieje starszy drugi szkic.
    SELECT d.id, d.status, d.content
    INTO v_report_id, v_existing_report_status, v_existing_report_content
    FROM public.daily_reports d
    LEFT JOIN public.family_voice_report_provenance p
      ON p.resident_id = d.resident_id AND p.report_day = v_report_day
    WHERE v_new_clean_body <> '' AND d.resident_id = p_resident_id
      AND d.created_at >= v_day_start AND d.created_at < v_day_end
    ORDER BY (d.status = 'PUBLISHED') DESC, (d.id = p.report_id) DESC NULLS LAST, d.created_at DESC, d.id DESC
    LIMIT 1
    FOR UPDATE OF d;

    v_write_family_report := v_new_clean_body <> '' AND v_existing_report_status IS DISTINCT FROM 'PUBLISHED';
    IF v_write_family_report THEN
        PERFORM set_config('sc.voice_auto_merge', 'true', true);
        PERFORM set_config('sc.voice_current_draft_id', p_draft_id::text, true);
        PERFORM set_config('sc.voice_current_draft_body', v_new_clean_body, true);
    END IF;

    IF NOT v_write_family_report THEN
        v_report_id := NULL;
    ELSIF v_report_id IS NOT NULL THEN
        v_is_same_single_draft :=
            (v_existing_report_content->>'draft_id') = p_draft_id::text
            AND jsonb_array_length(COALESCE(v_existing_report_content->'draft_ids', '[]'::jsonb)) <= 1
            AND NOT (COALESCE(v_existing_report_content, '{}'::jsonb) ? 'source_segment_ids');

        IF v_is_same_single_draft THEN
            v_combined_text := v_new_raw_text;
        ELSE
            v_prev_raw_text := COALESCE(v_existing_report_content->>'text', '');
            v_prev_has_disclosure := position(c_disclosure in v_prev_raw_text) > 0;
            v_prev_clean_body := private.voice_app_report_body(v_prev_raw_text, c_disclosure);

            IF v_prev_clean_body = '' THEN
                v_combined_text := v_new_clean_body;
            ELSIF v_new_clean_body = '' OR position(v_new_clean_body in v_prev_clean_body) > 0 THEN
                v_combined_text := v_prev_clean_body;
            ELSE
                v_combined_text := v_prev_clean_body || E'\n\n' || v_new_clean_body;
            END IF;

            IF (v_prev_has_disclosure OR v_new_has_disclosure) AND v_combined_text <> '' THEN
                v_combined_text := v_combined_text || E'\n\n' || c_disclosure;
            END IF;
        END IF;

        SELECT COALESCE(jsonb_agg(val ORDER BY min_ord), jsonb_build_array(p_draft_id::text))
        INTO v_draft_ids
        FROM (
            SELECT val, MIN(ord) AS min_ord
            FROM (
                SELECT elem #>> '{}' AS val, ord
                FROM jsonb_array_elements(COALESCE(v_existing_report_content->'draft_ids', '[]'::jsonb)) WITH ORDINALITY AS e(elem, ord)
                UNION ALL
                SELECT v_existing_report_content->>'draft_id', 999998
                WHERE NULLIF(v_existing_report_content->>'draft_id', '') IS NOT NULL
                UNION ALL
                SELECT p_draft_id::text, 999999
            ) raw_ids
            WHERE val IS NOT NULL AND val <> ''
            GROUP BY val
        ) dedup_ids;

        v_req_review := COALESCE((v_existing_report_content->>'requires_staff_review')::boolean, false)
            OR COALESCE((p_report_content->>'requires_staff_review')::boolean, false);

        v_final_content := COALESCE(v_existing_report_content, '{}'::jsonb)
            || jsonb_build_object(
                'text', v_combined_text,
                'draft_id', p_draft_id::text,
                'draft_ids', v_draft_ids,
                'requires_staff_review', v_req_review
            );

        -- Tylko zapis raportu jest wycofywany, gdy trigger wykryje ręczną korektę.
        BEGIN
            UPDATE public.daily_reports
            SET content = v_final_content,
                status = 'DRAFT',
                updated_at = NOW()
            WHERE id = v_report_id
              AND status <> 'PUBLISHED';
        EXCEPTION WHEN check_violation THEN
            IF SQLERRM <> 'VOICE_FAMILY_DRAFT_ALREADY_REVIEWED' THEN
                RAISE;
            END IF;
            v_report_id := NULL;
        END;
    ELSE
        v_final_content := jsonb_build_object(
            'text', v_new_raw_text,
            'draft_id', p_draft_id,
            'draft_ids', jsonb_build_array(p_draft_id),
            'requires_staff_review', COALESCE((p_report_content->>'requires_staff_review')::boolean, false)
        );

        INSERT INTO public.daily_reports (
            resident_id, author_id, content, status, ai_generated,
            ai_model, ai_prompt_version, ai_generated_at, created_at, updated_at
        ) VALUES (
            p_resident_id, p_nurse_id, v_final_content, 'DRAFT', true,
            p_ai_model, p_ai_prompt_version, COALESCE(p_ai_generated_at, v_effective_ts), v_effective_ts, v_effective_ts
        )
        RETURNING id INTO v_report_id;
    END IF;

    PERFORM set_config('sc.voice_auto_merge', '', true);

    -- 4. Aktualizacja voice_draft_notes do PROCESSED
    UPDATE public.voice_draft_notes
    SET status = 'PROCESSED',
        followup_question = NULL,
        updated_at = NOW()
    WHERE id = p_draft_id;

    RETURN jsonb_build_object(
        'success', true,
        'idempotent', false,
        'log_id', v_log_id,
        'report_id', v_report_id
    ) || CASE WHEN v_report_id IS NULL
        THEN jsonb_build_object('report_content', NULL)
        ELSE '{}'::jsonb
    END;
END;
$$;

REVOKE ALL ON FUNCTION public.process_voice_draft_atomic(uuid, uuid, uuid, jsonb, jsonb, text, text, timestamptz, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.process_voice_draft_atomic(uuid, uuid, uuid, jsonb, jsonb, text, text, timestamptz, uuid)
  TO authenticated;

COMMENT ON FUNCTION public.process_voice_draft_atomic(uuid, uuid, uuid, jsonb, jsonb, text, text, timestamptz, uuid) IS
  'Atomowa transakcja zapisu logów personelu, raportu dla rodziny oraz finalizacji statusu szkicu głosu. SECURITY DEFINER jest celowe (REPORT-APPROVAL): umożliwia dopisanie notatki pielęgniarki do wspólnego szkicu dobowego innego autora w tej samej placówce przy weryfikacji JWT, roli nurse, MFA, blokady PUBLISHED i własności źródła.';

CREATE OR REPLACE FUNCTION private.shift_task_voice_source_current(p_evidence public.shift_task_voice_suggestions)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_evidence.draft_id IS NOT NULL THEN EXISTS (
    SELECT 1 FROM public.voice_draft_notes d
    JOIN public.residents r ON r.id = d.resident_id
    LEFT JOIN public.voice_retention_settings ret ON ret.organization_id = r.organization_id
    WHERE d.id = p_evidence.draft_id AND d.status = 'PROCESSED'
      AND d.resident_id = p_evidence.resident_id AND d.nurse_id = p_evidence.author_id
      AND d.updated_at = p_evidence.draft_updated_at AND d.created_at = p_evidence.received_at
      -- Spójna granica retencji placówki z expire_voice_captures (VOICE-RETENTION).
      AND d.created_at >= now() - make_interval(days => COALESCE(ret.retention_days, 30))
      AND r.organization_id = p_evidence.organization_id AND r.archived_at IS NULL
  ) ELSE EXISTS (
    SELECT 1 FROM public.voice_segments s JOIN public.voice_captures c ON c.id = s.capture_id
    LEFT JOIN public.voice_retention_settings r ON r.organization_id = c.organization_id
    WHERE s.id = p_evidence.segment_id AND s.organization_id = p_evidence.organization_id
      AND s.resident_id IS NOT DISTINCT FROM p_evidence.resident_id AND s.author_id = p_evidence.author_id
      AND s.author_attribution = p_evidence.author_attribution AND s.assignment_status IN ('RESIDENT','FACILITY')
      AND (c.source = 'DEVICE' OR c.author_id = s.author_id)
      AND (c.source <> 'APP' OR s.resident_id = c.selected_resident_id)
      AND (s.resident_id IS NULL OR EXISTS (SELECT 1 FROM public.residents person
        WHERE person.id = s.resident_id AND person.organization_id = s.organization_id AND person.archived_at IS NULL))
      AND c.status = 'SEGMENTED' AND c.source = p_evidence.source_kind
      AND private.voice_segment_effective_at(s, c) = p_evidence.recorded_at AND c.received_at = p_evidence.received_at
      AND c.received_at >= now() - make_interval(days => COALESCE(r.retention_days, 30))
  ) END;
$$;

CREATE OR REPLACE FUNCTION public.sync_voice_task_suggestions(
  p_segment_id uuid, p_draft_id uuid, p_token uuid, p_matches jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_source record;
  v_shift uuid;
  v_date date;
  v_item record;
  v_task public.shift_tasks;
BEGIN
  PERFORM private.require_report_service();
  IF (p_segment_id IS NULL) = (p_draft_id IS NULL) OR p_token IS NULL THEN
    RAISE EXCEPTION 'INVALID_VOICE_TASK_LEASE' USING ERRCODE = '22023';
  END IF;
  IF p_segment_id IS NOT NULL THEN
    -- Utrzymuj kolejność zgodną z retencją i decyzją kierownika.
    PERFORM c.id FROM public.voice_captures c JOIN public.voice_segments s ON s.capture_id = c.id
      WHERE s.id = p_segment_id FOR SHARE OF c;
    SELECT s.organization_id, s.resident_id, s.author_id, s.author_attribution, c.source AS source_kind,
      private.voice_segment_effective_at(s, c) AS recorded_at, c.received_at, NULL::timestamptz AS draft_updated_at, s.projection_attempts AS attempts INTO v_source
    FROM public.voice_segments s JOIN public.voice_captures c ON c.id = s.capture_id
    LEFT JOIN public.voice_retention_settings r ON r.organization_id = c.organization_id
    WHERE s.id = p_segment_id AND s.projection_token = p_token AND s.projection_status = 'PROCESSING'
      AND s.assignment_status IN ('RESIDENT','FACILITY') AND s.author_id IS NOT NULL
      AND ((c.source IN ('APP', 'APP_GENERAL') AND s.author_attribution = 'AUTHENTICATED_SESSION' AND s.author_id = c.author_id)
        OR (c.source = 'DEVICE' AND s.author_attribution IN ('DECLARED_SESSION','MANUAL_SEGMENT_CORRECTION')))
      AND (c.source <> 'APP' OR s.resident_id = c.selected_resident_id)
      AND (s.resident_id IS NULL OR EXISTS (SELECT 1 FROM public.residents person
        WHERE person.id = s.resident_id AND person.organization_id = s.organization_id AND person.archived_at IS NULL))
      AND c.status = 'SEGMENTED' AND private.voice_segment_effective_at(s, c) IS NOT NULL
      AND c.received_at >= now() - make_interval(days => COALESCE(r.retention_days, 30))
    FOR NO KEY UPDATE OF s;
  ELSE
    PERFORM d.id FROM public.voice_draft_notes d WHERE d.id = p_draft_id FOR SHARE;
    SELECT r.organization_id, d.resident_id, d.nurse_id AS author_id, 'AUTHENTICATED_SESSION'::text AS author_attribution,
      'APP'::text AS source_kind, a.recorded_at, a.received_at, d.updated_at AS draft_updated_at, j.attempts INTO v_source
    FROM public.voice_draft_notes d JOIN private.app_voice_task_recordings a ON a.draft_id = d.id
    JOIN public.voice_app_report_jobs j ON j.draft_id = d.id JOIN public.residents r ON r.id = d.resident_id
    LEFT JOIN public.voice_retention_settings ret ON ret.organization_id = r.organization_id
    WHERE d.id = p_draft_id AND d.status = 'PROCESSED' AND j.token = p_token AND j.completed_at IS NULL
      AND r.archived_at IS NULL AND d.updated_at IS NOT NULL AND d.created_at = a.received_at
      AND a.received_at >= now() - make_interval(days => COALESCE(ret.retention_days, 30))
      AND a.transcript_sha256 = sha256(convert_to(d.transcript, 'UTF8'))
    FOR UPDATE OF j;
  END IF;
  IF NOT FOUND OR NOT public.has_org_feature(v_source.organization_id, 'module_voice_and_reports')
    OR NOT public.has_org_feature(v_source.organization_id, 'module_shift_tasks') THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT shift_definition_id, shift_date INTO v_shift, v_date
    FROM private.voice_shift_at(v_source.organization_id, v_source.recorded_at);
  IF v_shift IS NULL THEN RETURN '[]'::jsonb; END IF;

  IF p_matches IS NULL THEN
    RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'updated_at', t.updated_at) ORDER BY t.id), '[]'::jsonb)
      FROM public.shift_tasks t WHERE t.organization_id = v_source.organization_id
        AND t.shift_definition_id = v_shift AND t.shift_date = v_date AND t.status = 'TODO'
        AND (t.resident_id = v_source.resident_id OR (v_source.resident_id IS NULL AND t.resident_id IS NULL))
        AND NOT EXISTS (SELECT 1 FROM public.shift_tasks WHERE carried_from_task_id = t.id));
  END IF;
  IF jsonb_typeof(p_matches) <> 'array' OR length(p_matches::text) > 16000 THEN
    RAISE EXCEPTION 'INVALID_VOICE_TASK_MATCHES' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_matches)
    AS m(task_id uuid, task_updated_at timestamptz, fragment_index integer, kind text, quote text) ORDER BY task_id, fragment_index
  LOOP
    SELECT * INTO v_task FROM public.shift_tasks WHERE id = v_item.task_id AND organization_id = v_source.organization_id
      AND shift_definition_id = v_shift AND shift_date = v_date AND status = 'TODO'
      AND resident_id IS NOT DISTINCT FROM v_source.resident_id AND updated_at = v_item.task_updated_at FOR NO KEY UPDATE;
    IF NOT FOUND OR EXISTS (SELECT 1 FROM public.shift_tasks WHERE carried_from_task_id = v_task.id) THEN CONTINUE; END IF;
    PERFORM private.assert_no_org_registry_identifiers(v_source.organization_id, v_item.quote);
    INSERT INTO public.shift_task_voice_suggestions (
      organization_id, shift_definition_id, shift_date, task_id, resident_id, segment_id, draft_id, source_id,
      fragment_index, source_kind, author_id, author_attribution, recorded_at, received_at, draft_updated_at, task_updated_at, kind, quote
    ) VALUES (
      v_source.organization_id, v_shift, v_date, v_task.id, v_source.resident_id, p_segment_id, p_draft_id, COALESCE(p_segment_id, p_draft_id),
      v_item.fragment_index, v_source.source_kind, v_source.author_id, v_source.author_attribution,
      v_source.recorded_at, v_source.received_at, v_source.draft_updated_at, v_task.updated_at, v_item.kind, v_item.quote
    ) ON CONFLICT (task_id, source_kind, source_id, fragment_index) DO UPDATE
    SET author_id = EXCLUDED.author_id, author_attribution = EXCLUDED.author_attribution,
      task_updated_at = EXCLUDED.task_updated_at, kind = EXCLUDED.kind, quote = EXCLUDED.quote
    WHERE shift_task_voice_suggestions.decision IS NULL
      AND (shift_task_voice_suggestions.author_id, shift_task_voice_suggestions.author_attribution,
        shift_task_voice_suggestions.task_updated_at)
      IS DISTINCT FROM (EXCLUDED.author_id, EXCLUDED.author_attribution, EXCLUDED.task_updated_at);
  END LOOP;
  RETURN jsonb_build_object(
    'queue_delay_ms', GREATEST(0, floor(extract(epoch FROM clock_timestamp() - v_source.received_at) * 1000)),
    'retry_count', GREATEST(0, v_source.attempts - 1)
  );
END $$;

NOTIFY pgrst, 'reload schema';

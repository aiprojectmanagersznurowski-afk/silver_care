-- ADR-024 (#377, 2026-12-07): Groq jest jedynym zewnętrznym dostawcą AI.
-- record_generated_operational_report przyjmowała wyłącznie dawną listę modeli „-eu”, więc raport
-- operacyjny wygenerowany przez Groq (ai_model = 'groq/<model>') padałby na INVALID_REPORT_AI_MODEL.
-- Lista dozwolonych modeli odpowiada PROVIDERS.GROQ.allowedModels.LLM w contracts/integration.contract.mjs
-- (test: tests/db/operational_report_ai_model.test.ts). Zmiana modelu w kontrakcie wymaga nowej migracji.
-- Istniejące wiersze operational_reports zostają bez zmian. Treść funkcji poza sprawdzeniem modelu
-- jest identyczna z 20261122162000_operational_report_scheduling.sql.

CREATE OR REPLACE FUNCTION private.is_allowed_report_ai_model(p_model text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(p_model IN ('groq/llama-3.3-70b-versatile'), false)
$$;

CREATE OR REPLACE FUNCTION public.record_generated_operational_report(
  p_org_id text, p_category_code text, p_period_start text, p_period_end text, p_source_event_ids_json text,
  p_content_json text, p_ai_model text, p_ai_prompt_version text, p_ai_generated_at text
) RETURNS public.operational_reports
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_org uuid; v_start timestamptz; v_end timestamptz; v_generated timestamptz; v_source_ids uuid[];
  v_content jsonb; v_config public.organization_report_configs; v_row public.operational_reports;
  v_no_data boolean; v_matching integer;
BEGIN
  PERFORM private.require_report_service();
  v_org := private.parse_uuid_strict(p_org_id);
  v_start := private.parse_timestamptz_strict(p_period_start);
  v_end := private.parse_timestamptz_strict(p_period_end);
  v_generated := private.parse_timestamptz_strict(p_ai_generated_at);
  v_source_ids := private.parse_uuid_array_json_strict(p_source_event_ids_json);
  v_content := private.parse_jsonb_strict(p_content_json);
  PERFORM private.report_required(p_category_code);
  PERFORM private.report_required(p_ai_model);
  PERFORM private.report_required(p_ai_prompt_version);
  IF NOT public.has_org_feature(v_org, 'module_voice_and_reports') THEN
    RAISE EXCEPTION 'FEATURE_DISABLED_FOR_ORG' USING ERRCODE = '42501';
  END IF;
  IF v_end <= v_start OR p_ai_prompt_version !~ '^[A-Za-z0-9._-]{1,80}$' THEN
    RAISE EXCEPTION 'INVALID_REPORT_PARAMETERS' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_config FROM public.organization_report_configs
    WHERE organization_id = v_org AND category_code = p_category_code AND is_enabled AND archived_at IS NULL
    FOR KEY SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'REPORT_CATEGORY_NOT_FOUND' USING ERRCODE = '42501'; END IF;

  v_source_ids := ARRAY(SELECT DISTINCT id FROM unnest(v_source_ids) id ORDER BY id);
  PERFORM r.id FROM public.residents r WHERE r.id IN (
    SELECT e.resident_id FROM public.voice_sanitized_events e
      WHERE e.organization_id = v_org AND e.id = ANY(v_source_ids)
  ) ORDER BY r.id FOR KEY SHARE;
  PERFORM e.id FROM public.voice_sanitized_events e
    WHERE e.organization_id = v_org AND e.id = ANY(v_source_ids) ORDER BY e.id FOR KEY SHARE;
  SELECT count(*) INTO v_matching FROM public.voice_sanitized_events e
    WHERE e.organization_id = v_org AND e.id = ANY(v_source_ids) AND e.recorded_at >= v_start AND e.recorded_at < v_end
      AND e.metadata->>'pipeline_stage' = 'CLASSIFY' AND p_category_code = ANY(e.matched_categories);
  IF v_matching <> cardinality(v_source_ids) THEN
    RAISE EXCEPTION 'INVALID_SOURCE_EVENTS_FOR_PERIOD' USING ERRCODE = '23514';
  END IF;
  PERFORM private.validate_operational_report_content(v_org, v_content, v_config.allowed_sections, v_source_ids);
  v_no_data := (v_content->>'no_data')::boolean;
  IF v_no_data IS DISTINCT FROM (cardinality(v_source_ids) = 0) THEN
    RAISE EXCEPTION 'INVALID_SOURCE_EVENTS_FOR_PERIOD' USING ERRCODE = '23514';
  END IF;
  IF v_no_data THEN
    IF p_ai_model <> 'rule-based-no-data-v1'
      OR v_content IS DISTINCT FROM private.operational_report_placeholder(true, v_config.allowed_sections) THEN
      RAISE EXCEPTION 'INVALID_NO_DATA_REPORT' USING ERRCODE = '23514';
    END IF;
  ELSIF NOT private.is_allowed_report_ai_model(p_ai_model) THEN
    RAISE EXCEPTION 'INVALID_REPORT_AI_MODEL' USING ERRCODE = '23514';
  END IF;

  PERFORM private.lock_operational_report_writes(v_org);
  IF v_no_data AND EXISTS (SELECT 1 FROM public.voice_sanitized_events e
    WHERE e.organization_id = v_org AND e.recorded_at >= v_start AND e.recorded_at < v_end
      AND e.metadata->>'pipeline_stage' = 'CLASSIFY' AND p_category_code = ANY(e.matched_categories)) THEN
    RAISE EXCEPTION 'QUALIFYING_EVENTS_EXIST_FOR_PERIOD' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO v_row FROM public.operational_reports
    WHERE organization_id = v_org AND category_code = p_category_code AND period_start = v_start AND period_end = v_end
    ORDER BY id FOR UPDATE;
  IF v_row.id IS NOT NULL AND NOT v_row.requires_regeneration
    AND ROW(v_row.source_event_ids, v_row.content, v_row.ai_model, v_row.ai_prompt_version)
      IS NOT DISTINCT FROM ROW(v_source_ids, v_content, p_ai_model, p_ai_prompt_version) THEN
    RETURN v_row;
  END IF;
  IF v_row.status = 'APPROVED' THEN RAISE EXCEPTION 'REPORT_ALREADY_APPROVED' USING ERRCODE = '23514'; END IF;
  INSERT INTO public.operational_reports
    (organization_id, category_code, period_start, period_end, source_event_ids, content,
      ai_model, ai_prompt_version, ai_generated_at)
  VALUES (v_org, p_category_code, v_start, v_end, v_source_ids, v_content,
    p_ai_model, p_ai_prompt_version, v_generated)
  ON CONFLICT (organization_id, category_code, period_start, period_end) DO UPDATE SET
    source_event_ids = EXCLUDED.source_event_ids, content = EXCLUDED.content, requires_regeneration = false,
    ai_model = EXCLUDED.ai_model, ai_prompt_version = EXCLUDED.ai_prompt_version,
    ai_generated_at = EXCLUDED.ai_generated_at, updated_at = pg_catalog.now()
  RETURNING * INTO v_row;
  INSERT INTO public.audit_logs (organization_id, action, payload)
    VALUES (v_org, 'OPERATIONAL_REPORT_GENERATED', jsonb_build_object('report_id', v_row.id));
  RETURN v_row;
END $$;


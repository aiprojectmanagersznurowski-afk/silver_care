-- Globalna konfiguracja dostawców AI i polityki auto-fallbacku (SC-SUP-07, SUP-GLOBAL-AI-CONFIG)
-- Singleton platform_ai_config (poza organizations.settings), brak sekretów/tokenów w bazie,
-- RLS + zapis wyłącznie przez atomowe RPC set_platform_ai_config z blokadą impersonacji i wpisem w audit_logs.

CREATE TABLE IF NOT EXISTS public.platform_ai_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  stt_provider text NOT NULL CHECK (stt_provider IN ('private_vps', 'groq')),
  redaction_provider text NOT NULL CHECK (redaction_provider IN ('private_vps', 'deterministic_only')),
  llm_provider text NOT NULL CHECK (llm_provider IN ('private_vps', 'mistral_eu', 'groq_demo')),
  auto_fallback_enabled boolean NOT NULL DEFAULT false,
  stt_fallback_provider text CHECK (stt_fallback_provider IS NULL OR stt_fallback_provider IN ('groq')),
  llm_fallback_provider text CHECK (llm_fallback_provider IS NULL OR llm_fallback_provider IN ('mistral_eu', 'groq_demo')),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_ai_config_distinct_fallbacks CHECK (
    (stt_fallback_provider IS NULL OR stt_fallback_provider <> stt_provider)
    AND (llm_fallback_provider IS NULL OR llm_fallback_provider <> llm_provider)
  )
);

COMMENT ON TABLE public.platform_ai_config IS 'Globalny wybór dostawców AI (STT / Redakcja / LLM) i polityki auto-fallbacku. Nigdy nie przechowuje kluczy API ani tokenów.';

INSERT INTO public.platform_ai_config (
  id,
  stt_provider,
  redaction_provider,
  llm_provider,
  auto_fallback_enabled,
  stt_fallback_provider,
  llm_fallback_provider
) VALUES (
  true,
  'private_vps',
  'private_vps',
  'mistral_eu',
  false,
  NULL,
  NULL
) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_ai_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_ai_config FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.platform_ai_config TO authenticated, service_role;
REVOKE UPDATE, DELETE ON public.audit_logs FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS platform_ai_config_super_admin_select ON public.platform_ai_config;
CREATE POLICY platform_ai_config_super_admin_select ON public.platform_ai_config
  FOR SELECT TO authenticated
  USING (
    (auth.jwt()->'app_metadata'->>'role') = 'super_admin'
    AND public.staff_mfa_satisfied()
  );

CREATE OR REPLACE FUNCTION public.set_platform_ai_config(
  p_stt_provider text,
  p_redaction_provider text,
  p_llm_provider text,
  p_auto_fallback_enabled boolean,
  p_stt_fallback_provider text DEFAULT NULL,
  p_llm_fallback_provider text DEFAULT NULL
) RETURNS public.platform_ai_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET log_parameter_max_length_on_error = 0
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_claims jsonb := COALESCE(auth.jwt(), '{}'::jsonb);
  v_stt_fb text := NULLIF(pg_catalog.btrim(p_stt_fallback_provider), '');
  v_llm_fb text := NULLIF(pg_catalog.btrim(p_llm_fallback_provider), '');
  v_prev public.platform_ai_config;
  v_next public.platform_ai_config;
BEGIN
  IF v_actor IS NULL
     OR v_claims->'app_metadata'->>'role' IS DISTINCT FROM 'super_admin'
     OR NOT public.staff_mfa_satisfied() THEN
    RAISE EXCEPTION 'PLATFORM_AI_CONFIG_AUTHORIZATION_REQUIRED' USING ERRCODE = '42501';
  END IF;

  PERFORM private.impersonation_actor_lock(v_actor);
  IF NULLIF(v_claims->>'impersonator_id', '') IS NOT NULL
     OR NULLIF(v_claims->'app_metadata'->>'impersonator_id', '') IS NOT NULL
     OR EXISTS (
       SELECT 1
       FROM public.active_impersonation_sessions
       WHERE actor_id = v_actor AND expires_at > pg_catalog.now()
     ) THEN
    RAISE EXCEPTION 'PLATFORM_AI_CONFIG_IMPERSONATION_BLOCKED' USING ERRCODE = '42501';
  END IF;

  IF p_auto_fallback_enabled IS NULL
     OR p_stt_provider IS NULL OR p_stt_provider NOT IN ('private_vps', 'groq')
     OR p_redaction_provider IS NULL OR p_redaction_provider NOT IN ('private_vps', 'deterministic_only')
     OR p_llm_provider IS NULL OR p_llm_provider NOT IN ('private_vps', 'mistral_eu', 'groq_demo')
     OR (v_stt_fb IS NOT NULL AND v_stt_fb NOT IN ('groq'))
     OR (v_llm_fb IS NOT NULL AND v_llm_fb NOT IN ('mistral_eu', 'groq_demo'))
     OR (v_stt_fb IS NOT NULL AND v_stt_fb = p_stt_provider)
     OR (v_llm_fb IS NOT NULL AND v_llm_fb = p_llm_provider) THEN
    RAISE EXCEPTION 'PLATFORM_AI_CONFIG_INVALID' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('platform_ai_config'));
  SELECT * INTO v_prev FROM public.platform_ai_config WHERE id = true FOR UPDATE;

  INSERT INTO public.platform_ai_config (
    id,
    stt_provider,
    redaction_provider,
    llm_provider,
    auto_fallback_enabled,
    stt_fallback_provider,
    llm_fallback_provider,
    updated_by,
    updated_at
  ) VALUES (
    true,
    p_stt_provider,
    p_redaction_provider,
    p_llm_provider,
    p_auto_fallback_enabled,
    v_stt_fb,
    v_llm_fb,
    v_actor,
    pg_catalog.now()
  )
  ON CONFLICT (id) DO UPDATE SET
    stt_provider = EXCLUDED.stt_provider,
    redaction_provider = EXCLUDED.redaction_provider,
    llm_provider = EXCLUDED.llm_provider,
    auto_fallback_enabled = EXCLUDED.auto_fallback_enabled,
    stt_fallback_provider = EXCLUDED.stt_fallback_provider,
    llm_fallback_provider = EXCLUDED.llm_fallback_provider,
    updated_by = EXCLUDED.updated_by,
    updated_at = EXCLUDED.updated_at
  RETURNING * INTO v_next;

  INSERT INTO public.audit_logs (organization_id, action, performed_by, payload)
  VALUES (
    NULL,
    'PLATFORM_AI_CONFIG_UPDATED',
    v_actor,
    jsonb_build_object(
      'previous', CASE WHEN v_prev.id IS NULL THEN NULL ELSE jsonb_build_object(
        'stt_provider', v_prev.stt_provider,
        'redaction_provider', v_prev.redaction_provider,
        'llm_provider', v_prev.llm_provider,
        'auto_fallback_enabled', v_prev.auto_fallback_enabled,
        'stt_fallback_provider', v_prev.stt_fallback_provider,
        'llm_fallback_provider', v_prev.llm_fallback_provider
      ) END,
      'next', jsonb_build_object(
        'stt_provider', v_next.stt_provider,
        'redaction_provider', v_next.redaction_provider,
        'llm_provider', v_next.llm_provider,
        'auto_fallback_enabled', v_next.auto_fallback_enabled,
        'stt_fallback_provider', v_next.stt_fallback_provider,
        'llm_fallback_provider', v_next.llm_fallback_provider
      )
    )
  );

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.set_platform_ai_config(text, text, text, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_platform_ai_config(text, text, text, boolean, text, text) TO authenticated;

-- Rozszerzenie białej listy proweniencji modelu EOG dla raportów operacyjnych o prywatny VPS (qwen2.5-3b-eu)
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
  ELSIF p_ai_model NOT IN ('mistral-large-eu', 'mistral-small-eu', 'gemini-2.5-flash-eu', 'gemini-2.5-pro-eu',
    'gpt-4o-mini-eu', 'gpt-4o-eu', 'claude-3-5-sonnet-eu', 'bielik-11b-v2.3-instruct-eu', 'qwen2.5-3b-eu') THEN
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

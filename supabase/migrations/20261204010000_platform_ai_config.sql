-- Globalny przełącznik transkrypcji STT (UpCloud / Groq) i automatycznego fallbacku do Groq (SC-SUP-07, SUP-GLOBAL-AI-CONFIG)
-- Singleton platform_ai_config (poza organizations.settings), brak sekretów/tokenów w bazie,
-- RLS + zapis wyłącznie przez atomowe RPC set_platform_ai_config z blokadą impersonacji i wpisem w audit_logs.

CREATE TABLE IF NOT EXISTS public.platform_ai_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  stt_provider text NOT NULL CHECK (stt_provider IN ('private_vps', 'groq')),
  auto_fallback_enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.platform_ai_config IS 'Globalny wybór dostawcy transkrypcji STT (private_vps / groq) i automatycznego fallbacku do Groq. Nigdy nie przechowuje kluczy API ani tokenów.';

INSERT INTO public.platform_ai_config (
  id,
  stt_provider,
  auto_fallback_enabled
) VALUES (
  true,
  'private_vps',
  false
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
  p_auto_fallback_enabled boolean
) RETURNS public.platform_ai_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET log_parameter_max_length_on_error = 0
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_claims jsonb := COALESCE(auth.jwt(), '{}'::jsonb);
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
     OR p_stt_provider IS NULL
     OR p_stt_provider NOT IN ('private_vps', 'groq') THEN
    RAISE EXCEPTION 'PLATFORM_AI_CONFIG_INVALID' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('platform_ai_config'));
  SELECT * INTO v_prev FROM public.platform_ai_config WHERE id = true FOR UPDATE;

  INSERT INTO public.platform_ai_config (
    id,
    stt_provider,
    auto_fallback_enabled,
    updated_by,
    updated_at
  ) VALUES (
    true,
    p_stt_provider,
    p_auto_fallback_enabled,
    v_actor,
    pg_catalog.now()
  )
  ON CONFLICT (id) DO UPDATE SET
    stt_provider = EXCLUDED.stt_provider,
    auto_fallback_enabled = EXCLUDED.auto_fallback_enabled,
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
        'auto_fallback_enabled', v_prev.auto_fallback_enabled
      ) END,
      'next', jsonb_build_object(
        'stt_provider', v_next.stt_provider,
        'auto_fallback_enabled', v_next.auto_fallback_enabled
      )
    )
  );

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.set_platform_ai_config(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_platform_ai_config(text, boolean) TO authenticated;

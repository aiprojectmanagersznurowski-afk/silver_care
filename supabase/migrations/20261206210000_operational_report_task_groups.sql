-- SC-ADM-28 / OPERATIONAL-REPORT-TASK-GROUPS
-- Grupy zadaniowe, członkostwa, domyślna grupa kategorii, propozycje działań i kolejki zadań grup.

CREATE TABLE public.operational_task_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  archived_at timestamptz NULL,
  created_by uuid NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id)
);

CREATE UNIQUE INDEX operational_task_groups_active_name_idx
  ON public.operational_task_groups (organization_id, lower(btrim(name)))
  WHERE archived_at IS NULL;

CREATE TABLE public.operational_task_group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  group_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_by uuid NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (group_id, organization_id)
    REFERENCES public.operational_task_groups(id, organization_id) ON DELETE CASCADE,
  UNIQUE (group_id, user_id)
);

CREATE INDEX operational_task_group_members_user_idx
  ON public.operational_task_group_members (user_id, organization_id);

ALTER TABLE public.organization_report_configs
  ADD COLUMN IF NOT EXISTS default_group_id uuid NULL;

ALTER TABLE public.organization_report_configs
  ADD CONSTRAINT organization_report_configs_default_group_fkey
  FOREIGN KEY (default_group_id, organization_id)
  REFERENCES public.operational_task_groups(id, organization_id) ON DELETE SET NULL (default_group_id);

ALTER TABLE public.operational_reports
  ADD COLUMN IF NOT EXISTS content_version integer NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION private.bump_operational_report_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.content IS DISTINCT FROM OLD.content THEN
    NEW.content_version := OLD.content_version + 1;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER operational_report_content_version_bump
  BEFORE UPDATE ON public.operational_reports
  FOR EACH ROW EXECUTE FUNCTION private.bump_operational_report_version();

CREATE TABLE public.operational_report_action_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  report_id uuid NOT NULL REFERENCES public.operational_reports(id) ON DELETE CASCADE,
  source_version integer NOT NULL,
  item_index integer NOT NULL CHECK (item_index >= 0),
  original_text text NOT NULL CHECK (char_length(btrim(original_text)) BETWEEN 1 AND 500),
  edited_text text NOT NULL CHECK (char_length(btrim(edited_text)) BETWEEN 1 AND 500),
  target_group_id uuid NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CREATED', 'REJECTED')),
  decided_by uuid NULL REFERENCES auth.users(id),
  decided_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (report_id, source_version, item_index),
  UNIQUE (id, organization_id),
  FOREIGN KEY (target_group_id, organization_id)
    REFERENCES public.operational_task_groups(id, organization_id)
);

CREATE TABLE public.operational_group_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  group_id uuid NOT NULL,
  proposal_id uuid NULL,
  source_report_id uuid NULL REFERENCES public.operational_reports(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 500),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'DONE')),
  assigned_by uuid NULL REFERENCES auth.users(id),
  claimed_by uuid NULL REFERENCES auth.users(id),
  claimed_at timestamptz NULL,
  completed_by uuid NULL REFERENCES auth.users(id),
  completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proposal_id),
  FOREIGN KEY (group_id, organization_id)
    REFERENCES public.operational_task_groups(id, organization_id),
  FOREIGN KEY (proposal_id, organization_id)
    REFERENCES public.operational_report_action_proposals(id, organization_id) ON DELETE SET NULL (proposal_id)
);

CREATE INDEX operational_group_tasks_queue_idx
  ON public.operational_group_tasks (organization_id, group_id, status, created_at DESC);

-- RLS & uprawnienia
DO $$
DECLARE v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'operational_task_groups',
    'operational_task_group_members',
    'operational_report_action_proposals',
    'operational_group_tasks'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_table);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', v_table);
    EXECUTE format(
      'CREATE POLICY op_task_groups_mfa ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.staff_mfa_satisfied()))',
      v_table
    );
    EXECUTE format(
      'CREATE POLICY op_task_groups_feature ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_org_feature(organization_id, %L))',
      v_table,
      'module_voice_and_reports'
    );
  END LOOP;
END $$;

CREATE POLICY op_task_groups_select ON public.operational_task_groups
  FOR SELECT TO authenticated
  USING (
    organization_id = public.get_jwt_organization_id()
    AND (auth.jwt()->'app_metadata'->>'role') IN ('org_admin', 'nurse')
  );

CREATE POLICY op_task_group_members_select ON public.operational_task_group_members
  FOR SELECT TO authenticated
  USING (
    organization_id = public.get_jwt_organization_id()
    AND (auth.jwt()->'app_metadata'->>'role') IN ('org_admin', 'nurse')
  );

CREATE POLICY op_report_proposals_select ON public.operational_report_action_proposals
  FOR SELECT TO authenticated
  USING (
    organization_id = public.get_jwt_organization_id()
    AND (auth.jwt()->'app_metadata'->>'role') IN ('org_admin', 'nurse')
    AND EXISTS (
      SELECT 1 FROM public.operational_reports r
      WHERE r.id = operational_report_action_proposals.report_id
    )
  );

CREATE POLICY op_group_tasks_select ON public.operational_group_tasks
  FOR SELECT TO authenticated
  USING (
    organization_id = public.get_jwt_organization_id()
    AND (
      (auth.jwt()->'app_metadata'->>'role') = 'org_admin'
      OR (
        (auth.jwt()->'app_metadata'->>'role') = 'nurse'
        AND EXISTS (
          SELECT 1 FROM public.operational_task_group_members m
          WHERE m.group_id = operational_group_tasks.group_id
            AND m.organization_id = operational_group_tasks.organization_id
            AND m.user_id = auth.uid()
        )
      )
    )
  );

-- RPC: zarządzanie grupami zadaniowymi
CREATE OR REPLACE FUNCTION public.upsert_operational_task_group(
  p_org_id text,
  p_group_id text DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_archived boolean DEFAULT false
) RETURNS public.operational_task_groups
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_org uuid := private.parse_uuid_strict(p_org_id);
  v_group_id uuid := private.parse_optional_uuid_strict(p_group_id);
  v_name text := NULLIF(btrim(COALESCE(p_name, '')), '');
  v_row public.operational_task_groups;
BEGIN
  PERFORM private.require_report_staff(v_org, ARRAY['org_admin'], true);

  IF v_group_id IS NULL THEN
    IF v_name IS NULL OR char_length(v_name) > 80 THEN
      RAISE EXCEPTION 'INVALID_GROUP_NAME' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.operational_task_groups (organization_id, name, created_by)
    VALUES (v_org, v_name, auth.uid())
    RETURNING * INTO v_row;
  ELSE
    SELECT * INTO v_row FROM public.operational_task_groups
    WHERE id = v_group_id AND organization_id = v_org FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'GROUP_NOT_FOUND' USING ERRCODE = '42501';
    END IF;
    UPDATE public.operational_task_groups SET
      name = COALESCE(v_name, name),
      archived_at = CASE WHEN p_archived THEN COALESCE(archived_at, now()) ELSE NULL END,
      updated_at = now()
    WHERE id = v_group_id AND organization_id = v_org
    RETURNING * INTO v_row;
  END IF;

  INSERT INTO public.audit_logs (organization_id, performed_by, action, payload)
  VALUES (
    v_org, auth.uid(),
    CASE WHEN p_archived THEN 'OPERATIONAL_TASK_GROUP_ARCHIVED' ELSE 'OPERATIONAL_TASK_GROUP_UPSERTED' END,
    jsonb_build_object('archived', v_row.archived_at IS NOT NULL)
  );

  RETURN v_row;
END $$;

-- RPC: członkostwo w grupie
CREATE OR REPLACE FUNCTION public.set_operational_task_group_member(
  p_org_id text,
  p_group_id text,
  p_user_id text,
  p_member boolean
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_org uuid := private.parse_uuid_strict(p_org_id);
  v_group_id uuid := private.parse_uuid_strict(p_group_id);
  v_user_id uuid := private.parse_uuid_strict(p_user_id);
BEGIN
  PERFORM private.require_report_staff(v_org, ARRAY['org_admin'], true);

  IF NOT EXISTS (
    SELECT 1 FROM public.operational_task_groups g
    WHERE g.id = v_group_id AND g.organization_id = v_org
  ) THEN
    RAISE EXCEPTION 'GROUP_NOT_FOUND' USING ERRCODE = '42501';
  END IF;

  IF p_member THEN
    IF NOT EXISTS (
      SELECT 1 FROM auth.users u
      WHERE u.id = v_user_id
        AND (u.raw_app_meta_data->>'organization_id') = v_org::text
        AND (u.raw_app_meta_data->>'role') IN ('org_admin', 'nurse')
    ) THEN
      RAISE EXCEPTION 'INVALID_GROUP_MEMBER' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.operational_task_group_members (organization_id, group_id, user_id, created_by)
    VALUES (v_org, v_group_id, v_user_id, auth.uid())
    ON CONFLICT (group_id, user_id) DO NOTHING;
  ELSE
    DELETE FROM public.operational_task_group_members
    WHERE organization_id = v_org AND group_id = v_group_id AND user_id = v_user_id;
  END IF;

  INSERT INTO public.audit_logs (organization_id, performed_by, action, payload)
  VALUES (
    v_org, auth.uid(),
    CASE WHEN p_member THEN 'OPERATIONAL_TASK_GROUP_MEMBER_ADDED' ELSE 'OPERATIONAL_TASK_GROUP_MEMBER_REMOVED' END,
    jsonb_build_object('member_id', v_user_id)
  );

  RETURN p_member;
END $$;

-- RPC: domyślna grupa kategorii raportu
CREATE OR REPLACE FUNCTION public.set_organization_report_category_default_group(
  p_org_id text,
  p_category_code text,
  p_group_id text DEFAULT NULL
) RETURNS public.organization_report_configs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_org uuid := private.parse_uuid_strict(p_org_id);
  v_code text := private.report_required(p_category_code);
  v_group_id uuid := private.parse_optional_uuid_strict(p_group_id);
  v_row public.organization_report_configs;
BEGIN
  PERFORM private.require_report_staff(v_org, ARRAY['org_admin'], true);

  IF v_group_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.operational_task_groups g
    WHERE g.id = v_group_id AND g.organization_id = v_org AND g.archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'ACTIVE_GROUP_REQUIRED' USING ERRCODE = '22023';
  END IF;

  UPDATE public.organization_report_configs SET
    default_group_id = v_group_id,
    updated_at = now()
  WHERE organization_id = v_org AND category_code = v_code AND archived_at IS NULL
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CATEGORY_NOT_FOUND' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_logs (organization_id, performed_by, action, payload)
  VALUES (
    v_org, auth.uid(), 'ORG_REPORT_CONFIG_UPDATED',
    jsonb_build_object('category_code', v_code, 'default_group_id', v_group_id)
  );

  RETURN v_row;
END $$;

-- RPC: materializacja propozycji z content.action_items dla bieżącej wersji raportu
CREATE OR REPLACE FUNCTION public.sync_operational_report_proposals(p_report_id text)
RETURNS SETOF public.operational_report_action_proposals
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_report_id uuid := private.parse_uuid_strict(p_report_id);
  v_report public.operational_reports;
  v_default_group uuid;
  v_items jsonb;
  v_idx integer := 0;
  v_elem jsonb;
  v_text text;
BEGIN
  SELECT * INTO v_report FROM public.operational_reports WHERE id = v_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPORT_NOT_FOUND' USING ERRCODE = '42501';
  END IF;

  PERFORM private.require_report_staff(v_report.organization_id, ARRAY['org_admin', 'nurse'], false);

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_report_configs c
    WHERE c.organization_id = v_report.organization_id
      AND c.category_code = v_report.category_code
      AND (auth.jwt()->'app_metadata'->>'role') = ANY(c.recipient_roles)
  ) THEN
    RAISE EXCEPTION 'REPORT_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;

  SELECT g.id INTO v_default_group
  FROM public.organization_report_configs c
  JOIN public.operational_task_groups g
    ON g.id = c.default_group_id AND g.organization_id = c.organization_id AND g.archived_at IS NULL
  WHERE c.organization_id = v_report.organization_id AND c.category_code = v_report.category_code;

  v_items := COALESCE(v_report.content->'action_items', '[]'::jsonb);
  IF jsonb_typeof(v_items) = 'array' THEN
    FOR v_elem IN SELECT value FROM jsonb_array_elements(v_items) LOOP
      IF jsonb_typeof(v_elem) = 'string' THEN
        v_text := left(btrim(v_elem #>> '{}'), 500);
        IF char_length(v_text) > 0 THEN
          INSERT INTO public.operational_report_action_proposals (
            organization_id, report_id, source_version, item_index, original_text, edited_text, target_group_id
          ) VALUES (
            v_report.organization_id, v_report.id, v_report.content_version, v_idx, v_text, v_text, v_default_group
          )
          ON CONFLICT (report_id, source_version, item_index) DO NOTHING;
        END IF;
      END IF;
      v_idx := v_idx + 1;
    END LOOP;
  END IF;

  RETURN QUERY
  SELECT * FROM public.operational_report_action_proposals
  WHERE report_id = v_report.id AND source_version = v_report.content_version
  ORDER BY item_index ASC;
END $$;

-- RPC: atomowa decyzja nad propozycjami działań raportu (idempotentna, z ochroną wersji i duplikatów)
CREATE OR REPLACE FUNCTION public.decide_operational_report_proposals(
  p_report_id text,
  p_expected_version integer,
  p_decisions jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_report_id uuid := private.parse_uuid_strict(p_report_id);
  v_report public.operational_reports;
  v_item jsonb;
  v_proposal_id uuid;
  v_action text;
  v_text text;
  v_group_id uuid;
  v_proposal public.operational_report_action_proposals;
  v_task public.operational_group_tasks;
  v_created integer := 0;
  v_rejected integer := 0;
BEGIN
  SELECT * INTO v_report FROM public.operational_reports WHERE id = v_report_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPORT_NOT_FOUND' USING ERRCODE = '42501';
  END IF;

  PERFORM private.require_report_staff(v_report.organization_id, ARRAY['org_admin'], true);

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_report_configs c
    WHERE c.organization_id = v_report.organization_id
      AND c.category_code = v_report.category_code
      AND (auth.jwt()->'app_metadata'->>'role') = ANY(c.recipient_roles)
  ) THEN
    RAISE EXCEPTION 'REPORT_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;

  IF v_report.requires_regeneration THEN
    RAISE EXCEPTION 'REPORT_NEEDS_REGENERATION' USING ERRCODE = '40001';
  END IF;
  IF v_report.content_version IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'STALE_REPORT_VERSION' USING ERRCODE = '40001';
  END IF;
  IF p_decisions IS NULL OR jsonb_typeof(p_decisions) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_DECISIONS' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_decisions) LOOP
    v_proposal_id := private.parse_uuid_strict(v_item->>'proposalId');
    v_action := v_item->>'action';

    SELECT * INTO v_proposal
    FROM public.operational_report_action_proposals
    WHERE id = v_proposal_id
      AND report_id = v_report.id
      AND source_version = v_report.content_version
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PROPOSAL_NOT_FOUND' USING ERRCODE = '42501';
    END IF;

    IF v_proposal.status = 'CREATED' THEN
      CONTINUE;
    END IF;

    IF v_action = 'REJECT' THEN
      UPDATE public.operational_report_action_proposals SET
        status = 'REJECTED',
        decided_by = auth.uid(),
        decided_at = now()
      WHERE id = v_proposal.id;
      v_rejected := v_rejected + 1;
    ELSIF v_action = 'CREATE' THEN
      v_text := btrim(COALESCE(v_item->>'text', v_proposal.edited_text));
      IF char_length(v_text) < 1 OR char_length(v_text) > 500 THEN
        RAISE EXCEPTION 'INVALID_ACTION_TEXT' USING ERRCODE = '22023';
      END IF;
      PERFORM private.assert_no_org_registry_identifiers(v_report.organization_id, v_text);

      v_group_id := private.parse_optional_uuid_strict(v_item->>'groupId');
      IF v_group_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.operational_task_groups g
        WHERE g.id = v_group_id AND g.organization_id = v_report.organization_id AND g.archived_at IS NULL
      ) THEN
        RAISE EXCEPTION 'ACTIVE_GROUP_REQUIRED' USING ERRCODE = '22023';
      END IF;

      UPDATE public.operational_report_action_proposals SET
        edited_text = v_text,
        target_group_id = v_group_id,
        status = 'CREATED',
        decided_by = auth.uid(),
        decided_at = now()
      WHERE id = v_proposal.id;

      INSERT INTO public.operational_group_tasks (
        organization_id, group_id, proposal_id, source_report_id, title, assigned_by
      ) VALUES (
        v_report.organization_id, v_group_id, v_proposal.id, v_report.id, v_text, auth.uid()
      )
      ON CONFLICT (proposal_id) DO NOTHING
      RETURNING * INTO v_task;

      IF FOUND THEN
        v_created := v_created + 1;
      END IF;
    ELSE
      RAISE EXCEPTION 'INVALID_DECISION_ACTION' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  INSERT INTO public.audit_logs (organization_id, performed_by, action, payload)
  VALUES (
    v_report.organization_id, auth.uid(), 'OPERATIONAL_REPORT_PROPOSALS_DECIDED',
    jsonb_build_object('created', v_created, 'rejected', v_rejected, 'version', v_report.content_version)
  );

  RETURN jsonb_build_object('created', v_created, 'rejected', v_rejected);
END $$;

-- RPC: przejęcie i wykonanie zadania w kolejce grupy
CREATE OR REPLACE FUNCTION public.update_operational_group_task_status(
  p_task_id text,
  p_status text
) RETURNS public.operational_group_tasks
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_task_id uuid := private.parse_uuid_strict(p_task_id);
  v_task public.operational_group_tasks;
  v_role text := auth.jwt()->'app_metadata'->>'role';
BEGIN
  SELECT * INTO v_task FROM public.operational_group_tasks WHERE id = v_task_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TASK_NOT_FOUND' USING ERRCODE = '42501';
  END IF;

  PERFORM private.require_report_staff(v_task.organization_id, ARRAY['org_admin', 'nurse'], true);

  IF v_role <> 'org_admin' AND NOT EXISTS (
    SELECT 1 FROM public.operational_task_group_members m
    WHERE m.group_id = v_task.group_id AND m.organization_id = v_task.organization_id AND m.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'GROUP_MEMBERSHIP_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_status = 'IN_PROGRESS' THEN
    UPDATE public.operational_group_tasks SET
      status = 'IN_PROGRESS',
      claimed_by = COALESCE(claimed_by, auth.uid()),
      claimed_at = COALESCE(claimed_at, now()),
      updated_at = now()
    WHERE id = v_task.id
    RETURNING * INTO v_task;
  ELSIF p_status = 'DONE' THEN
    UPDATE public.operational_group_tasks SET
      status = 'DONE',
      claimed_by = COALESCE(claimed_by, auth.uid()),
      claimed_at = COALESCE(claimed_at, now()),
      completed_by = auth.uid(),
      completed_at = now(),
      updated_at = now()
    WHERE id = v_task.id
    RETURNING * INTO v_task;
  ELSE
    RAISE EXCEPTION 'INVALID_TASK_STATUS' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (organization_id, performed_by, action, payload)
  VALUES (
    v_task.organization_id, auth.uid(),
    CASE WHEN p_status = 'DONE' THEN 'OPERATIONAL_GROUP_TASK_COMPLETED' ELSE 'OPERATIONAL_GROUP_TASK_CLAIMED' END,
    jsonb_build_object('group_id', v_task.group_id, 'status', v_task.status)
  );

  RETURN v_task;
END $$;

CREATE OR REPLACE FUNCTION public.cleanup_expired_operational_reports(p_org_id text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET log_parameter_max_length_on_error = 0 AS $$
DECLARE
  v_target uuid; v_org uuid; v_event_ids uuid[]; v_residents uuid[];
  v_report_count integer := 0; v_event_count integer := 0; v_task_count integer := 0; v_count integer; v_retention integer;
BEGIN
  PERFORM private.require_report_service();
  IF p_org_id = '' THEN RAISE EXCEPTION 'INVALID_UUID_PARAMETER' USING ERRCODE = '22023'; END IF;
  v_target := private.parse_optional_uuid_strict(p_org_id);
  FOR v_org IN SELECT id FROM public.organizations WHERE v_target IS NULL OR id = v_target ORDER BY id LOOP
    SELECT COALESCE(max(retention_days), 365) INTO v_retention
      FROM public.organization_report_configs WHERE organization_id = v_org;
    SELECT COALESCE(array_agg(id ORDER BY id), '{}'), COALESCE(array_agg(DISTINCT resident_id)
      FILTER (WHERE resident_id IS NOT NULL), '{}') INTO v_event_ids, v_residents
    FROM public.voice_sanitized_events WHERE organization_id = v_org
      AND recorded_at < pg_catalog.now() - make_interval(days => v_retention);
    PERFORM id FROM public.residents WHERE id = ANY(v_residents) ORDER BY id FOR KEY SHARE;
    PERFORM id FROM public.voice_sanitized_events WHERE id = ANY(v_event_ids) ORDER BY id FOR UPDATE;
    PERFORM private.lock_operational_report_writes(v_org);
    WITH expired AS MATERIALIZED (
      SELECT r.id FROM public.operational_reports r
      JOIN public.organization_report_configs c ON c.organization_id = r.organization_id AND c.category_code = r.category_code
      WHERE r.organization_id = v_org AND r.period_end < pg_catalog.now() - make_interval(days => c.retention_days)
      ORDER BY r.id FOR UPDATE OF r
    )
    DELETE FROM public.operational_reports WHERE id IN (SELECT id FROM expired);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_report_count := v_report_count + v_count;
    DELETE FROM public.voice_sanitized_events e WHERE e.id = ANY(v_event_ids)
      AND NOT EXISTS (SELECT 1 FROM public.operational_reports r WHERE r.source_event_ids @> ARRAY[e.id]);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_event_count := v_event_count + v_count;
    -- Retencja zadań grup z kontraktu OPERATIONAL_REPORT_TASK_GROUPS.retentionDays = 365
    DELETE FROM public.operational_group_tasks
    WHERE organization_id = v_org
      AND created_at < pg_catalog.now() - interval '365 days';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_task_count := v_task_count + v_count;
  END LOOP;
  RETURN jsonb_build_object(
    'reports_deleted', v_report_count,
    'events_deleted', v_event_count,
    'group_tasks_deleted', v_task_count
  );
END $$;

REVOKE ALL ON FUNCTION private.bump_operational_report_version() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.cleanup_expired_operational_reports(text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.upsert_operational_task_group(text, text, text, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_operational_task_group_member(text, text, text, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_organization_report_category_default_group(text, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.sync_operational_report_proposals(text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.decide_operational_report_proposals(text, integer, jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_operational_group_task_status(text, text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.cleanup_expired_operational_reports(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.upsert_operational_task_group(text, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_operational_task_group_member(text, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_organization_report_category_default_group(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_operational_report_proposals(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_operational_report_proposals(text, integer, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_operational_group_task_status(text, text) TO authenticated;

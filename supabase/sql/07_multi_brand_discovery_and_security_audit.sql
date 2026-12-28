-- =============================================================================
-- AfiliOps PLpgSQL Core Module 07: Invite Validation, Public Discovery & RLS Self-Check
-- Target: Supabase PostgreSQL 17
-- =============================================================================

CREATE OR REPLACE FUNCTION public.afiliops_validate_invite_code(
  p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inv public.brand_invites%ROWTYPE;
  v_brand_name text;
  v_brand_niche text;
BEGIN
  SELECT * INTO v_inv
  FROM public.brand_invites
  WHERE upper(code) = upper(trim(coalesce(p_code, '')))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'NOT_FOUND');
  END IF;

  IF NOT v_inv.is_active THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'INACTIVE');
  END IF;

  IF v_inv.expires_at IS NOT NULL AND v_inv.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'EXPIRED');
  END IF;

  IF v_inv.max_uses IS NOT NULL AND v_inv.used_count >= v_inv.max_uses THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'MAX_USES_REACHED');
  END IF;

  SELECT name, niche INTO v_brand_name, v_brand_niche
  FROM public.brands
  WHERE id = v_inv.brand_id;

  RETURN jsonb_build_object(
    'valid', true,
    'inviteId', v_inv.id,
    'brandId', v_inv.brand_id,
    'brandName', v_brand_name,
    'brandNiche', v_brand_niche,
    'targetRole', v_inv.target_role,
    'usedCount', v_inv.used_count,
    'maxUses', v_inv.max_uses
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_public_campaign_discovery(
  p_user_id uuid,
  p_niche text DEFAULT NULL,
  p_search text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH discovered AS (
    SELECT
      c.id,
      c.brand_id,
      b.name AS brand_name,
      b.niche AS brand_niche,
      c.name,
      c.niche,
      c.rulebook_preset,
      coalesce(c.rulebook_config ->> 'name', c.rulebook_preset) AS rulebook_name,
      coalesce(c.rulebook_config ->> 'briefSummary', '') AS brief_summary,
      EXISTS (
        SELECT 1
        FROM public.brand_memberships bm
        WHERE bm.brand_id = c.brand_id
          AND bm.user_id = p_user_id
          AND bm.status = 'active'
      ) AS is_already_member,
      (
        SELECT ca.status
        FROM public.campaign_applications ca
        WHERE ca.campaign_id = c.id
          AND ca.user_id = p_user_id
        LIMIT 1
      ) AS application_status,
      c.created_at
    FROM public.campaigns c
    INNER JOIN public.brands b ON b.id = c.brand_id
    WHERE c.is_public = true
      AND (p_niche IS NULL OR trim(p_niche) = '' OR lower(c.niche) = lower(trim(p_niche)))
      AND (
        p_search IS NULL
        OR trim(p_search) = ''
        OR c.name ILIKE '%' || trim(p_search) || '%'
        OR b.name ILIKE '%' || trim(p_search) || '%'
      )
    ORDER BY c.created_at DESC
    LIMIT 100
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'brandId', brand_id,
        'brandName', brand_name,
        'brandNiche', brand_niche,
        'name', name,
        'niche', niche,
        'rulebookPreset', rulebook_preset,
        'rulebookName', rulebook_name,
        'briefSummary', brief_summary,
        'isAlreadyMember', is_already_member,
        'applicationStatus', application_status,
        'createdAt', created_at
      )
      ORDER BY created_at DESC
    ),
    '[]'::jsonb
  )
  FROM discovered;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_brand_isolation_self_check()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tables_total int := 0;
  v_rls_enabled int := 0;
  v_policies_total int := 0;
  v_audit_trigger_active boolean := false;
  v_unprotected text[] := ARRAY[]::text[];
BEGIN
  SELECT
    count(*)::int,
    count(*) FILTER (WHERE rowsecurity = true)::int,
    coalesce(array_agg(tablename) FILTER (WHERE rowsecurity = false), ARRAY[]::text[])
  INTO v_tables_total, v_rls_enabled, v_unprotected
  FROM pg_tables
  WHERE schemaname = 'public';

  SELECT count(*)::int INTO v_policies_total
  FROM pg_policies
  WHERE schemaname = 'public';

  SELECT EXISTS (
    SELECT 1
    FROM pg_trigger t
    INNER JOIN pg_class c ON c.oid = t.tgrelid
    INNER JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'audit_logs'
      AND t.tgname = 'trg_audit_logs_immutability'
      AND NOT t.tgisinternal
  ) INTO v_audit_trigger_active;

  RETURN jsonb_build_object(
    'passed', (v_tables_total = v_rls_enabled AND v_audit_trigger_active),
    'publicTablesCount', v_tables_total,
    'rlsEnabledTablesCount', v_rls_enabled,
    'unprotectedTables', to_jsonb(v_unprotected),
    'rlsPoliciesCount', v_policies_total,
    'auditImmutabilityTriggerActive', v_audit_trigger_active,
    'checkedAt', now()
  );
END;
$$;

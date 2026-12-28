-- =============================================================================
-- Migration 0008: AfiliOps PLpgSQL Core Engine (Supabase PostgreSQL 17)
-- Source modules: supabase/sql/01..04
-- =============================================================================

-- 01. Multi-Tenant Helpers & Profile Completeness
CREATE OR REPLACE FUNCTION public.afiliops_normalize_handle(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean text;
BEGIN
  IF p_raw IS NULL THEN
    RETURN NULL;
  END IF;
  v_clean := lower(trim(p_raw));
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;
  IF left(v_clean, 1) <> '@' THEN
    v_clean := '@' || v_clean;
  END IF;
  RETURN v_clean;
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_brand_role(
  p_user_id uuid,
  p_brand_id uuid
)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT bm.role
  FROM public.brand_memberships bm
  WHERE bm.user_id = p_user_id
    AND bm.brand_id = p_brand_id
    AND bm.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_is_brand_member(
  p_user_id uuid,
  p_brand_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.brand_memberships bm
    WHERE bm.user_id = p_user_id
      AND bm.brand_id = p_brand_id
      AND bm.status = 'active'
  )
  OR EXISTS (
    SELECT 1
    FROM public.user_profiles up
    WHERE up.id = p_user_id
      AND up.is_platform_developer = true
  );
$$;

CREATE OR REPLACE FUNCTION public.afiliops_can_manage_brand(
  p_user_id uuid,
  p_brand_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.brand_memberships bm
    WHERE bm.user_id = p_user_id
      AND bm.brand_id = p_brand_id
      AND bm.status = 'active'
      AND bm.role IN ('owner', 'admin')
  )
  OR EXISTS (
    SELECT 1
    FROM public.user_profiles up
    WHERE up.id = p_user_id
      AND up.is_platform_developer = true
  );
$$;

CREATE OR REPLACE FUNCTION public.afiliops_compute_profile_completeness(
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile public.user_profiles%ROWTYPE;
  v_total int := 0;
  v_done int := 0;
  v_missing text[] := ARRAY[]::text[];
  v_has_socials boolean := false;
BEGIN
  SELECT * INTO v_profile
  FROM public.user_profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'percentage', 0,
      'completedCount', 0,
      'totalCount', 0,
      'missingLabels', '[]'::jsonb
    );
  END IF;

  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.full_name, ''))) >= 2 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Nama Lengkap');
  END IF;

  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.avatar_url, ''))) > 0 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Foto Profil');
  END IF;

  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.phone, ''))) >= 8 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Nomor WhatsApp');
  END IF;

  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.bio, ''))) >= 6 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Bio Singkat');
  END IF;

  IF v_profile.role = 'kreator' THEN
    v_total := v_total + 1;
    v_has_socials := (
      jsonb_typeof(coalesce(v_profile.social_accounts, '[]'::jsonb)) = 'array'
      AND jsonb_array_length(coalesce(v_profile.social_accounts, '[]'::jsonb)) > 0
    ) OR length(trim(coalesce(v_profile.creator_handle, ''))) >= 2;
    IF v_has_socials THEN
      v_done := v_done + 1;
    ELSE
      v_missing := array_append(v_missing, 'Akun Sosial Media');
    END IF;

    v_total := v_total + 1;
    IF v_profile.payout_account IS NOT NULL
       AND length(trim(coalesce(v_profile.payout_account ->> 'accountNumber', ''))) >= 6 THEN
      v_done := v_done + 1;
    ELSE
      v_missing := array_append(v_missing, 'Rekening Pencairan');
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'percentage', CASE WHEN v_total > 0 THEN round((v_done::numeric * 100) / v_total)::int ELSE 0 END,
    'completedCount', v_done,
    'totalCount', v_total,
    'missingLabels', to_jsonb(v_missing)
  );
END;
$$;

-- 02. Analytics Views & Single-Roundtrip RPCs
CREATE OR REPLACE VIEW public.v_brand_campaign_health
WITH (security_invoker = true) AS
SELECT
  c.brand_id,
  c.id AS campaign_id,
  c.name AS campaign_name,
  c.niche,
  c.rulebook_preset,
  c.is_public,
  count(DISTINCT s.id)::int AS total_submissions,
  count(DISTINCT s.id) FILTER (
    WHERE s.status IN ('APPROVED_TO_PUBLISH', 'OVERRIDDEN_APPROVED')
  )::int AS approved_submissions,
  count(DISTINCT s.id) FILTER (
    WHERE s.status = 'REVISION_REQUESTED'
  )::int AS revision_submissions,
  coalesce(round(avg(s.compliance_score))::int, 0) AS avg_compliance_score,
  count(DISTINCT ar.id) FILTER (
    WHERE ar.status = 'WAITING_HUMAN_APPROVAL'
  )::int AS pending_hitl_count,
  coalesce(sum(pb.net_payout_idr), 0)::bigint AS total_net_payout_idr,
  coalesce(sum(pb.prevented_leakage_idr), 0)::bigint AS total_prevented_leakage_idr
FROM public.campaigns c
LEFT JOIN public.submissions s
  ON s.campaign_id = c.id AND s.brand_id = c.brand_id
LEFT JOIN public.approval_requests ar
  ON ar.campaign_id = c.id AND ar.brand_id = c.brand_id
LEFT JOIN public.payout_batches pb
  ON pb.campaign_id = c.id AND pb.brand_id = c.brand_id
GROUP BY c.brand_id, c.id, c.name, c.niche, c.rulebook_preset, c.is_public;

CREATE OR REPLACE VIEW public.v_creator_risk_matrix
WITH (security_invoker = true) AS
WITH latest_sub AS (
  SELECT DISTINCT ON (s.brand_id, s.campaign_id, s.creator_id)
    s.brand_id,
    s.campaign_id,
    s.creator_id,
    s.id AS latest_submission_id,
    s.version AS latest_version,
    s.status AS latest_status,
    s.compliance_score AS latest_score,
    s.created_at AS latest_submission_at
  FROM public.submissions s
  ORDER BY s.brand_id, s.campaign_id, s.creator_id, s.version DESC, s.created_at DESC
),
latest_batch AS (
  SELECT DISTINCT ON (pb.brand_id, pb.campaign_id, pb.creator_id)
    pb.brand_id,
    pb.campaign_id,
    pb.creator_id,
    pb.id AS latest_batch_id,
    pb.period AS latest_period,
    pb.net_payout_idr,
    pb.prevented_leakage_idr,
    pb.status AS payout_status,
    coalesce((pb.order_stats ->> 'returnRatePct')::int, 0) AS return_rate_pct
  FROM public.payout_batches pb
  ORDER BY pb.brand_id, pb.campaign_id, pb.creator_id, pb.created_at DESC
)
SELECT
  cr.brand_id,
  ls.campaign_id,
  cr.id AS creator_id,
  cr.handle,
  cr.display_name,
  cr.platform,
  cr.tier,
  ls.latest_submission_id,
  ls.latest_version,
  ls.latest_status,
  ls.latest_score,
  lb.latest_batch_id,
  lb.latest_period,
  coalesce(lb.net_payout_idr, 0)::bigint AS net_payout_idr,
  coalesce(lb.prevented_leakage_idr, 0)::bigint AS prevented_leakage_idr,
  lb.payout_status,
  coalesce(lb.return_rate_pct, 0)::int AS return_rate_pct
FROM public.creators cr
LEFT JOIN latest_sub ls
  ON ls.creator_id = cr.id AND ls.brand_id = cr.brand_id
LEFT JOIN latest_batch lb
  ON lb.creator_id = cr.id
 AND lb.brand_id = cr.brand_id
 AND (ls.campaign_id IS NULL OR lb.campaign_id = ls.campaign_id);

CREATE OR REPLACE FUNCTION public.afiliops_get_campaign_dashboard_metrics(
  p_brand_id uuid,
  p_campaign_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub_total int := 0;
  v_sub_approved int := 0;
  v_sub_revision int := 0;
  v_avg_score int := 0;
  v_pending_hitl int := 0;
  v_valid_orders int := 0;
  v_returned_orders int := 0;
  v_cancelled_orders int := 0;
  v_net_payout bigint := 0;
  v_prevented bigint := 0;
  v_creators_count int := 0;
BEGIN
  SELECT
    count(*)::int,
    count(*) FILTER (WHERE status IN ('APPROVED_TO_PUBLISH', 'OVERRIDDEN_APPROVED'))::int,
    count(*) FILTER (WHERE status = 'REVISION_REQUESTED')::int,
    coalesce(round(avg(compliance_score))::int, 0)
  INTO v_sub_total, v_sub_approved, v_sub_revision, v_avg_score
  FROM public.submissions
  WHERE brand_id = p_brand_id AND campaign_id = p_campaign_id;

  SELECT count(*)::int
  INTO v_pending_hitl
  FROM public.approval_requests
  WHERE brand_id = p_brand_id
    AND campaign_id = p_campaign_id
    AND status = 'WAITING_HUMAN_APPROVAL';

  SELECT
    coalesce(sum((order_stats ->> 'validCompletedCount')::int), 0),
    coalesce(sum((order_stats ->> 'returnedCount')::int), 0),
    coalesce(sum((order_stats ->> 'cancelledCount')::int), 0),
    coalesce(sum(net_payout_idr), 0),
    coalesce(sum(prevented_leakage_idr), 0)
  INTO v_valid_orders, v_returned_orders, v_cancelled_orders, v_net_payout, v_prevented
  FROM public.payout_batches
  WHERE brand_id = p_brand_id AND campaign_id = p_campaign_id;

  SELECT count(*)::int
  INTO v_creators_count
  FROM public.creators
  WHERE brand_id = p_brand_id;

  RETURN jsonb_build_object(
    'brandId', p_brand_id,
    'campaignId', p_campaign_id,
    'totalSubmissions', v_sub_total,
    'approvedSubmissions', v_sub_approved,
    'revisionSubmissions', v_sub_revision,
    'avgComplianceScore', v_avg_score,
    'pendingHitlCount', v_pending_hitl,
    'totalValidOrders', v_valid_orders,
    'totalReturnedOrders', v_returned_orders,
    'totalCancelledOrders', v_cancelled_orders,
    'totalNetPayoutIdr', v_net_payout::text,
    'totalPreventedLeakageIdr', v_prevented::text,
    'creatorsCount', v_creators_count,
    'computedBy', 'supabase-plpgsql-rpc'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_get_developer_telemetry(
  p_brand_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_counts jsonb;
BEGIN
  v_counts := jsonb_build_object(
    'user_profiles', (SELECT count(*)::int FROM public.user_profiles),
    'brands', (SELECT count(*)::int FROM public.brands WHERE p_brand_id IS NULL OR id = p_brand_id),
    'brand_memberships', (SELECT count(*)::int FROM public.brand_memberships WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'brand_invites', (SELECT count(*)::int FROM public.brand_invites WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'campaigns', (SELECT count(*)::int FROM public.campaigns WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'campaign_applications', (SELECT count(*)::int FROM public.campaign_applications WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'creators', (SELECT count(*)::int FROM public.creators WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'submissions', (SELECT count(*)::int FROM public.submissions WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'agent_runs', (SELECT count(*)::int FROM public.agent_runs WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'tool_call_logs', (SELECT count(*)::int FROM public.tool_call_logs WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'approval_requests', (SELECT count(*)::int FROM public.approval_requests WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'brand_exceptions', (SELECT count(*)::int FROM public.brand_exceptions WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'payout_batches', (SELECT count(*)::int FROM public.payout_batches WHERE p_brand_id IS NULL OR brand_id = p_brand_id),
    'audit_logs', (SELECT count(*)::int FROM public.audit_logs WHERE p_brand_id IS NULL OR brand_id = p_brand_id)
  );

  RETURN jsonb_build_object(
    'scopeBrandId', p_brand_id,
    'postgresVersion', current_setting('server_version'),
    'plpgsqlCoreVersion', '0.2.0',
    'tableCounts', v_counts,
    'measuredAt', now()
  );
END;
$$;

-- 03. Exact IDR Finance Math & Atomic Policy Gate Recomputation
CREATE OR REPLACE FUNCTION public.afiliops_mul_bps_round_half_up(
  p_amount_idr bigint,
  p_bps integer
)
RETURNS bigint
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_amount_idr IS NULL OR p_bps IS NULL OR p_amount_idr <= 0 OR p_bps <= 0 THEN 0::bigint
    ELSE floor(((p_amount_idr::numeric * p_bps::numeric) + 5000) / 10000)::bigint
  END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_recompute_campaign_payout_gates(
  p_brand_id uuid,
  p_campaign_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_policy jsonb;
  v_max_auto bigint;
  v_require_phase_a boolean;
  v_updated_count int := 0;
  v_batch RECORD;
  v_has_anomalies boolean;
  v_requires_hitl boolean;
  v_next_status text;
BEGIN
  SELECT autonomy_policy INTO v_policy
  FROM public.campaigns
  WHERE id = p_campaign_id AND brand_id = p_brand_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('updatedCount', 0, 'status', 'campaign_not_found');
  END IF;

  v_max_auto := coalesce((v_policy ->> 'maxAutoQueuePayoutIdr')::bigint, 500000);
  v_require_phase_a := coalesce((v_policy ->> 'requireApprovedPhaseAForPayout')::boolean, true);

  FOR v_batch IN
    SELECT id, net_payout_idr, anomalies, phase_a_cleared, status
    FROM public.payout_batches
    WHERE brand_id = p_brand_id
      AND campaign_id = p_campaign_id
      AND status NOT IN ('SETTLED', 'APPROVED_FOR_SETTLEMENT', 'REJECTED')
    FOR UPDATE
  LOOP
    v_has_anomalies := (
      jsonb_typeof(coalesce(v_batch.anomalies, '[]'::jsonb)) = 'array'
      AND jsonb_array_length(coalesce(v_batch.anomalies, '[]'::jsonb)) > 0
    );
    v_requires_hitl := (
      v_batch.net_payout_idr > v_max_auto
      OR v_has_anomalies
      OR (v_require_phase_a AND NOT v_batch.phase_a_cleared)
    );

    v_next_status := CASE
      WHEN v_requires_hitl AND v_has_anomalies THEN 'HELD_ANOMALY'
      WHEN v_requires_hitl THEN 'WAITING_HUMAN_APPROVAL'
      ELSE 'AUTO_QUEUE_READY'
    END;

    IF v_next_status <> v_batch.status THEN
      UPDATE public.payout_batches
      SET status = v_next_status
      WHERE id = v_batch.id;
      v_updated_count := v_updated_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'updatedCount', v_updated_count,
    'maxAutoQueuePayoutIdr', v_max_auto::text,
    'requireApprovedPhaseA', v_require_phase_a,
    'computedBy', 'supabase-plpgsql-rpc'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_creator_commission_summary(
  p_user_id uuid,
  p_brand_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total_net bigint := 0;
  v_settled bigint := 0;
  v_pending bigint := 0;
  v_valid_orders int := 0;
  v_returned_orders int := 0;
  v_return_rate int := 0;
  v_batch_count int := 0;
BEGIN
  SELECT
    count(*)::int,
    coalesce(sum(pb.net_payout_idr), 0),
    coalesce(sum(pb.net_payout_idr) FILTER (WHERE pb.status = 'SETTLED'), 0),
    coalesce(sum(pb.net_payout_idr) FILTER (WHERE pb.status <> 'SETTLED' AND pb.status <> 'REJECTED'), 0),
    coalesce(sum((pb.order_stats ->> 'validCompletedCount')::int), 0),
    coalesce(sum((pb.order_stats ->> 'returnedCount')::int), 0)
  INTO
    v_batch_count,
    v_total_net,
    v_settled,
    v_pending,
    v_valid_orders,
    v_returned_orders
  FROM public.payout_batches pb
  INNER JOIN public.creators cr
    ON cr.id = pb.creator_id AND cr.brand_id = pb.brand_id
  WHERE cr.user_id = p_user_id
    AND (p_brand_id IS NULL OR pb.brand_id = p_brand_id);

  IF (v_valid_orders + v_returned_orders) > 0 THEN
    v_return_rate := round(
      (v_returned_orders::numeric * 100) / (v_valid_orders + v_returned_orders)
    )::int;
  END IF;

  RETURN jsonb_build_object(
    'batchCount', v_batch_count,
    'totalNetPayoutIdr', v_total_net::text,
    'settledIdr', v_settled::text,
    'pendingIdr', v_pending::text,
    'totalValidOrders', v_valid_orders,
    'totalReturnedOrders', v_returned_orders,
    'returnRatePct', v_return_rate,
    'computedBy', 'supabase-plpgsql-rpc'
  );
END;
$$;

-- 04. Append-Only Audit Integrity & Updated_At Triggers
CREATE OR REPLACE FUNCTION public.afiliops_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_touch_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_touch_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.afiliops_touch_updated_at();

DROP TRIGGER IF EXISTS trg_brands_touch_updated_at ON public.brands;
CREATE TRIGGER trg_brands_touch_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW
  EXECUTE FUNCTION public.afiliops_touch_updated_at();

CREATE OR REPLACE FUNCTION public.afiliops_enforce_audit_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'audit_logs is append-only: DELETE operations are forbidden.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.brand_id IS DISTINCT FROM OLD.brand_id
       OR NEW.campaign_id IS DISTINCT FROM OLD.campaign_id
       OR NEW.agent_run_id IS DISTINCT FROM OLD.agent_run_id
       OR NEW.actor_type IS DISTINCT FROM OLD.actor_type
       OR NEW.actor_id IS DISTINCT FROM OLD.actor_id
       OR NEW.event_type IS DISTINCT FROM OLD.event_type
       OR NEW.summary IS DISTINCT FROM OLD.summary
       OR NEW.entity_type IS DISTINCT FROM OLD.entity_type
       OR NEW.entity_id IS DISTINCT FROM OLD.entity_id
       OR NEW.reversible IS DISTINCT FROM OLD.reversible
       OR NEW.payload_before IS DISTINCT FROM OLD.payload_before
       OR NEW.payload_after IS DISTINCT FROM OLD.payload_after
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR (OLD.rolled_back = true AND NEW.rolled_back = false) THEN
      RAISE EXCEPTION 'audit_logs is append-only: immutable columns cannot be altered.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutability ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutability
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.afiliops_enforce_audit_immutability();

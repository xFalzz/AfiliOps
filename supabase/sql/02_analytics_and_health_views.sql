-- =============================================================================
-- AfiliOps PLpgSQL Core Module 02: Analytics Views & Single-Roundtrip RPCs
-- Target: Supabase PostgreSQL 17 (security_invoker = true on views)
-- =============================================================================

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

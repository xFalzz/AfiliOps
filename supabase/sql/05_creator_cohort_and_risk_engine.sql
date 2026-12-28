-- =============================================================================
-- AfiliOps PLpgSQL Core Module 05: Creator Cohort Risk, Ledger & Compliance Trend
-- Target: Supabase PostgreSQL 17
-- =============================================================================

CREATE OR REPLACE FUNCTION public.afiliops_creator_risk_score(
  p_brand_id uuid,
  p_creator_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_avg_score numeric := 100;
  v_sub_count int := 0;
  v_rev_count int := 0;
  v_avg_return numeric := 0;
  v_held_count int := 0;
  v_risk int := 0;
  v_grade text := 'LOW';
BEGIN
  SELECT
    count(*)::int,
    coalesce(avg(compliance_score), 100),
    count(*) FILTER (WHERE status = 'REVISION_REQUESTED')::int
  INTO v_sub_count, v_avg_score, v_rev_count
  FROM public.submissions
  WHERE brand_id = p_brand_id AND creator_id = p_creator_id;

  SELECT
    coalesce(avg((order_stats ->> 'returnRatePct')::numeric), 0),
    count(*) FILTER (WHERE status = 'HELD_ANOMALY')::int
  INTO v_avg_return, v_held_count
  FROM public.payout_batches
  WHERE brand_id = p_brand_id AND creator_id = p_creator_id;

  IF v_sub_count > 0 AND v_avg_score < 60 THEN
    v_risk := v_risk + 35;
  ELSIF v_sub_count > 0 AND v_avg_score < 80 THEN
    v_risk := v_risk + 18;
  END IF;

  IF v_avg_return >= 40 THEN
    v_risk := v_risk + 40;
  ELSIF v_avg_return >= 25 THEN
    v_risk := v_risk + 25;
  ELSIF v_avg_return >= 15 THEN
    v_risk := v_risk + 10;
  END IF;

  IF v_held_count > 0 THEN
    v_risk := greatest(v_risk + 25, 70);
  END IF;

  v_risk := least(100, greatest(0, v_risk));
  v_grade := CASE
    WHEN v_risk >= 70 THEN 'CRITICAL_HOLD'
    WHEN v_risk >= 45 THEN 'HIGH_RISK'
    WHEN v_risk >= 20 THEN 'WATCH'
    ELSE 'LOW'
  END;

  RETURN jsonb_build_object(
    'brandId', p_brand_id,
    'creatorId', p_creator_id,
    'riskScore', v_risk,
    'riskGrade', v_grade,
    'submissionCount', v_sub_count,
    'revisionCount', v_rev_count,
    'avgComplianceScore', round(v_avg_score)::int,
    'avgReturnRatePct', round(v_avg_return)::int,
    'heldBatchesCount', v_held_count,
    'computedBy', 'supabase-plpgsql-rpc'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_brand_financial_ledger(
  p_brand_id uuid,
  p_period text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_gross bigint := 0;
  v_base bigint := 0;
  v_valid_comm bigint := 0;
  v_bonus bigint := 0;
  v_ret_ded bigint := 0;
  v_debt bigint := 0;
  v_net bigint := 0;
  v_prevented bigint := 0;
  v_settled bigint := 0;
  v_held bigint := 0;
  v_valid_orders int := 0;
  v_returned_orders int := 0;
  v_cancelled_orders int := 0;
  v_batches int := 0;
  v_ret_pct int := 0;
BEGIN
  SELECT
    count(*)::int,
    coalesce(sum(gross_sales_idr), 0),
    coalesce(sum(base_fee_idr), 0),
    coalesce(sum(valid_commission_idr), 0),
    coalesce(sum(bonus_idr), 0),
    coalesce(sum(return_deduction_idr), 0),
    coalesce(sum(carry_forward_debt_idr), 0),
    coalesce(sum(net_payout_idr), 0),
    coalesce(sum(prevented_leakage_idr), 0),
    coalesce(sum(net_payout_idr) FILTER (WHERE status = 'SETTLED'), 0),
    coalesce(sum(net_payout_idr) FILTER (WHERE status = 'HELD_ANOMALY'), 0),
    coalesce(sum((order_stats ->> 'validCompletedCount')::int), 0),
    coalesce(sum((order_stats ->> 'returnedCount')::int), 0),
    coalesce(sum((order_stats ->> 'cancelledCount')::int), 0)
  INTO
    v_batches,
    v_gross,
    v_base,
    v_valid_comm,
    v_bonus,
    v_ret_ded,
    v_debt,
    v_net,
    v_prevented,
    v_settled,
    v_held,
    v_valid_orders,
    v_returned_orders,
    v_cancelled_orders
  FROM public.payout_batches
  WHERE brand_id = p_brand_id
    AND (p_period IS NULL OR p_period = '' OR period = p_period);

  IF (v_valid_orders + v_returned_orders) > 0 THEN
    v_ret_pct := round((v_returned_orders::numeric * 100) / (v_valid_orders + v_returned_orders))::int;
  END IF;

  RETURN jsonb_build_object(
    'brandId', p_brand_id,
    'period', coalesce(nullif(p_period, ''), 'ALL'),
    'batchCount', v_batches,
    'grossSalesIdr', v_gross::text,
    'baseFeeIdr', v_base::text,
    'validCommissionIdr', v_valid_comm::text,
    'bonusIdr', v_bonus::text,
    'returnDeductionIdr', v_ret_ded::text,
    'carryForwardDebtIdr', v_debt::text,
    'netPayoutIdr', v_net::text,
    'settledIdr', v_settled::text,
    'heldAnomalyIdr', v_held::text,
    'preventedLeakageIdr', (v_prevented + v_held)::text,
    'validOrders', v_valid_orders,
    'returnedOrders', v_returned_orders,
    'cancelledOrders', v_cancelled_orders,
    'returnRatePct', v_ret_pct,
    'computedBy', 'supabase-plpgsql-ledger'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_campaign_compliance_trend(
  p_brand_id uuid,
  p_campaign_id uuid,
  p_days integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH bounded AS (
    SELECT least(90, greatest(7, coalesce(p_days, 30))) AS win_days
  ),
  daily AS (
    SELECT
      date_trunc('day', s.created_at AT TIME ZONE 'Asia/Jakarta')::date AS day_bucket,
      count(*)::int AS submissions_count,
      round(avg(s.compliance_score))::int AS avg_score,
      count(*) FILTER (WHERE s.status IN ('APPROVED_TO_PUBLISH', 'OVERRIDDEN_APPROVED'))::int AS approved_count
    FROM public.submissions s, bounded b
    WHERE s.brand_id = p_brand_id
      AND s.campaign_id = p_campaign_id
      AND s.compliance_score IS NOT NULL
      AND s.created_at >= now() - make_interval(days => b.win_days)
    GROUP BY 1
    ORDER BY 1 ASC
  ),
  with_ma AS (
    SELECT
      day_bucket,
      submissions_count,
      avg_score,
      approved_count,
      round(avg(avg_score) OVER (ORDER BY day_bucket ROWS BETWEEN 2 PRECEDING AND CURRENT ROW))::int AS moving_avg_3d
    FROM daily
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'day', to_char(day_bucket, 'YYYY-MM-DD'),
        'submissionsCount', submissions_count,
        'avgScore', avg_score,
        'approvedCount', approved_count,
        'movingAvg3d', moving_avg_3d
      )
      ORDER BY day_bucket ASC
    ),
    '[]'::jsonb
  )
  FROM with_ma;
$$;

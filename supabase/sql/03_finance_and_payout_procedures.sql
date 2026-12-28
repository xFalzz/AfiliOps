-- =============================================================================
-- AfiliOps PLpgSQL Core Module 03: Exact IDR Finance Math & Atomic Policy Gates
-- Target: Supabase PostgreSQL 17
-- =============================================================================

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

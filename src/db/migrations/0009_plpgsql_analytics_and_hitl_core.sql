-- =============================================================================
-- Migration 0009: AfiliOps PLpgSQL Analytics, Atomic HITL & Security Self-Audit
-- Source modules: supabase/sql/05..07
-- =============================================================================

-- 05. Creator Cohort Risk, Brand Financial Ledger & Compliance Trend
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

-- 06. Atomic HITL Decision, Audit Search & AI Training Dataset Extractor
CREATE OR REPLACE FUNCTION public.afiliops_atomic_decide_content_hitl(
  p_brand_id uuid,
  p_approval_id uuid,
  p_actor_label text,
  p_decision text,
  p_edited_message text DEFAULT NULL,
  p_exception_pattern text DEFAULT NULL,
  p_exception_rule_code text DEFAULT 'ANY',
  p_exception_rationale text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_approval public.approval_requests%ROWTYPE;
  v_next_sub_status text;
  v_next_app_status text;
  v_exception_id uuid := NULL;
  v_clean_pattern text;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_approval
  FROM public.approval_requests
  WHERE id = p_approval_id AND brand_id = p_brand_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Permintaan persetujuan HITL tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_approval.status <> 'WAITING_HUMAN_APPROVAL' THEN
    RAISE EXCEPTION 'Permintaan HITL sudah diputuskan sebelumnya (%).', v_approval.status
      USING ERRCODE = '23505';
  END IF;

  IF p_decision = 'APPROVE' THEN
    v_next_app_status := 'APPROVED';
    v_next_sub_status := 'REVISION_REQUESTED';
  ELSIF p_decision = 'OVERRIDE_ADD_EXCEPTION' THEN
    v_next_app_status := 'OVERRIDDEN';
    v_next_sub_status := 'OVERRIDDEN_APPROVED';
    v_clean_pattern := trim(coalesce(p_exception_pattern, ''));
    IF length(v_clean_pattern) >= 6 THEN
      INSERT INTO public.brand_exceptions (
        brand_id,
        campaign_id,
        rule_code,
        exception_pattern,
        rationale,
        approved_by,
        is_active
      )
      VALUES (
        v_approval.brand_id,
        v_approval.campaign_id,
        coalesce(nullif(trim(p_exception_rule_code), ''), 'ANY'),
        v_clean_pattern,
        coalesce(nullif(trim(p_exception_rationale), ''), 'Disetujui melalui keputusan override HITL.'),
        p_actor_label,
        true
      )
      RETURNING id INTO v_exception_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Keputusan HITL tidak dikenali: %', p_decision USING ERRCODE = '22023';
  END IF;

  UPDATE public.approval_requests
  SET
    status = v_next_app_status,
    draft_message = coalesce(nullif(trim(p_edited_message), ''), draft_message),
    decided_by = p_actor_label,
    decided_at = v_now
  WHERE id = v_approval.id;

  IF v_approval.submission_id IS NOT NULL THEN
    UPDATE public.submissions
    SET status = v_next_sub_status
    WHERE id = v_approval.submission_id AND brand_id = p_brand_id;
  END IF;

  INSERT INTO public.audit_logs (
    brand_id,
    campaign_id,
    agent_run_id,
    actor_type,
    actor_id,
    event_type,
    summary,
    entity_type,
    entity_id,
    reversible,
    payload_before,
    payload_after
  )
  VALUES (
    v_approval.brand_id,
    v_approval.campaign_id,
    v_approval.agent_run_id,
    'HUMAN_MANAGER',
    p_actor_label,
    CASE WHEN p_decision = 'APPROVE' THEN 'hitl.approved_content' ELSE 'hitl.overridden_content' END,
    format('Keputusan %s oleh %s pada antrean %s', v_next_app_status, p_actor_label, v_approval.title),
    'approval_request',
    v_approval.id::text,
    true,
    jsonb_build_object(
      'approvalStatus', v_approval.status,
      'submissionId', v_approval.submission_id
    ),
    jsonb_build_object(
      'approvalStatus', v_next_app_status,
      'submissionStatus', v_next_sub_status,
      'exceptionId', v_exception_id
    )
  );

  RETURN jsonb_build_object(
    'approvalId', v_approval.id,
    'approvalStatus', v_next_app_status,
    'submissionStatus', v_next_sub_status,
    'exceptionId', v_exception_id,
    'decidedAt', v_now,
    'executedBy', 'supabase-plpgsql-atomic'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_search_audit_logs(
  p_brand_id uuid,
  p_campaign_id uuid DEFAULT NULL,
  p_actor_type text DEFAULT NULL,
  p_query text DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH filtered AS (
    SELECT
      id,
      campaign_id,
      agent_run_id,
      actor_type,
      actor_id,
      event_type,
      summary,
      entity_type,
      entity_id,
      reversible,
      rolled_back,
      created_at
    FROM public.audit_logs
    WHERE brand_id = p_brand_id
      AND (p_campaign_id IS NULL OR campaign_id = p_campaign_id)
      AND (p_actor_type IS NULL OR p_actor_type = '' OR actor_type = p_actor_type)
      AND (
        p_query IS NULL
        OR trim(p_query) = ''
        OR summary ILIKE '%' || trim(p_query) || '%'
        OR event_type ILIKE '%' || trim(p_query) || '%'
        OR actor_id ILIKE '%' || trim(p_query) || '%'
      )
    ORDER BY created_at DESC
    LIMIT least(200, greatest(1, coalesce(p_limit, 50)))
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'campaignId', campaign_id,
        'agentRunId', agent_run_id,
        'actorType', actor_type,
        'actorId', actor_id,
        'eventType', event_type,
        'summary', summary,
        'entityType', entity_type,
        'entityId', entity_id,
        'reversible', reversible,
        'rolledBack', rolled_back,
        'createdAt', created_at
      )
      ORDER BY created_at DESC
    ),
    '[]'::jsonb
  )
  FROM filtered;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_get_training_dataset_candidates(
  p_brand_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 100
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH rows_q AS (
    SELECT
      s.id AS submission_id,
      c.rulebook_preset,
      s.caption,
      coalesce(s.inspection_artifact ->> 'transcript', '') AS transcript,
      coalesce(s.compliance_score, 0) AS score,
      ar.status AS human_decision,
      ar.draft_message AS human_note,
      coalesce(s.violations, '[]'::jsonb) AS violations,
      ar.decided_at
    FROM public.approval_requests ar
    INNER JOIN public.submissions s
      ON s.id = ar.submission_id AND s.brand_id = ar.brand_id
    INNER JOIN public.campaigns c
      ON c.id = ar.campaign_id AND c.brand_id = ar.brand_id
    WHERE ar.type = 'CONTENT'
      AND ar.status IN ('APPROVED', 'OVERRIDDEN', 'REJECTED')
      AND (p_brand_id IS NULL OR ar.brand_id = p_brand_id)
    ORDER BY ar.decided_at DESC NULLS LAST
    LIMIT least(500, greatest(1, coalesce(p_limit, 100)))
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'submissionId', submission_id,
        'rulebookPreset', rulebook_preset,
        'caption', caption,
        'transcript', transcript,
        'score', score,
        'humanDecision', CASE
          WHEN human_decision = 'APPROVED' THEN 'APPROVE'
          WHEN human_decision = 'OVERRIDDEN' THEN 'OVERRIDE'
          ELSE 'REJECT'
        END,
        'humanNote', coalesce(human_note, ''),
        'violations', violations
      )
    ),
    '[]'::jsonb
  )
  FROM rows_q;
$$;

-- 07. Invite Validation, Public Discovery & RLS Self-Audit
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

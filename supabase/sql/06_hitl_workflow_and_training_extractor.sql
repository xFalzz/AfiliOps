-- =============================================================================
-- AfiliOps PLpgSQL Core Module 06: Atomic HITL Procedures, Audit Search & AI Training Extractor
-- Target: Supabase PostgreSQL 17
-- =============================================================================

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

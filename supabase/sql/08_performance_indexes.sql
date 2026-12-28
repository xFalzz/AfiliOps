-- =============================================================================
-- AfiliOps PLpgSQL Core Module 08: Partial & Composite Performance Indexes
-- Target: Supabase PostgreSQL 17 (accelerates HITL queue, public discovery & analytics)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_campaigns_public_created_desc
  ON public.campaigns (created_at DESC)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS idx_approvals_pending_hitl_queue
  ON public.approval_requests (brand_id, campaign_id, created_at DESC)
  WHERE status = 'WAITING_HUMAN_APPROVAL';

CREATE INDEX IF NOT EXISTS idx_submissions_brand_campaign_version_desc
  ON public.submissions (brand_id, campaign_id, creator_id, version DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payout_batches_brand_period_status
  ON public.payout_batches (brand_id, period, status);

CREATE INDEX IF NOT EXISTS idx_audit_logs_brand_actor_created_desc
  ON public.audit_logs (brand_id, actor_type, created_at DESC);

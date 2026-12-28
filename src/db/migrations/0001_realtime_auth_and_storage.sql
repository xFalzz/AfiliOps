-- ============================================================================
-- AfiliOps (AI-Training-Finishing): 100% Realtime Production Migration
-- Target: Supabase PostgreSQL 17 (project_ref: xpcqydqqsnznnjbrpvva)
-- ============================================================================

-- 1. Purge all legacy demo/dummy rows (explicitly approved by owner)
TRUNCATE TABLE
  public.tool_call_logs,
  public.approval_requests,
  public.audit_logs,
  public.payout_batches,
  public.brand_exceptions,
  public.agent_runs,
  public.submissions,
  public.creators,
  public.campaigns
RESTART IDENTITY CASCADE;

-- 2. Additive schema alignment for multi-tenant ownership, storyboard frames,
--    persistent transactional rollback, and finance fields
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.creators
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

-- Allow different owners to manage the same creator handle without colliding
ALTER TABLE public.creators
  DROP CONSTRAINT IF EXISTS creators_handle_key;
ALTER TABLE public.creators
  DROP CONSTRAINT IF EXISTS creators_handle_unique;
CREATE UNIQUE INDEX IF NOT EXISTS creators_owner_handle_uidx
  ON public.creators (owner_id, lower(handle));

ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS frames jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS video_mime_type varchar(40),
  ADD COLUMN IF NOT EXISTS file_size_bytes integer;

ALTER TABLE public.tool_call_logs
  ADD COLUMN IF NOT EXISTS summary text NOT NULL DEFAULT '';

ALTER TABLE public.approval_requests
  ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'approval_requests_payout_batch_id_fkey'
  ) THEN
    ALTER TABLE public.approval_requests
      ADD CONSTRAINT approval_requests_payout_batch_id_fkey
      FOREIGN KEY (payout_batch_id) REFERENCES public.payout_batches(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE public.payout_batches
  ADD COLUMN IF NOT EXISTS carry_forward_debt_idr bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_bps_applied integer NOT NULL DEFAULT 1000;

ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS payload_before jsonb;

-- 3. Performance & RLS Indexes
CREATE INDEX IF NOT EXISTS campaigns_owner_created_idx
  ON public.campaigns (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS creators_owner_created_idx
  ON public.creators (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS submissions_campaign_created_idx
  ON public.submissions (campaign_id, created_at DESC);

CREATE INDEX IF NOT EXISTS submissions_creator_idx
  ON public.submissions (creator_id);

CREATE INDEX IF NOT EXISTS agent_runs_campaign_created_idx
  ON public.agent_runs (campaign_id, created_at DESC);

CREATE INDEX IF NOT EXISTS agent_runs_submission_created_idx
  ON public.agent_runs (submission_id, created_at DESC);

CREATE INDEX IF NOT EXISTS tool_call_logs_run_seq_idx
  ON public.tool_call_logs (agent_run_id, sequence_no);

CREATE INDEX IF NOT EXISTS approval_requests_campaign_status_idx
  ON public.approval_requests (campaign_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS brand_exceptions_campaign_active_idx
  ON public.brand_exceptions (campaign_id, is_active);

CREATE INDEX IF NOT EXISTS payout_batches_campaign_period_idx
  ON public.payout_batches (campaign_id, period);

CREATE INDEX IF NOT EXISTS audit_logs_campaign_created_idx
  ON public.audit_logs (campaign_id, created_at DESC);

-- 4. Row Level Security Policies (scalar subquery (select auth.uid()) for perf)
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS campaigns_owner_all ON public.campaigns;
CREATE POLICY campaigns_owner_all ON public.campaigns
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS creators_owner_all ON public.creators;
CREATE POLICY creators_owner_all ON public.creators
  FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS submissions_owner_all ON public.submissions;
CREATE POLICY submissions_owner_all ON public.submissions
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = submissions.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = submissions.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS agent_runs_owner_all ON public.agent_runs;
CREATE POLICY agent_runs_owner_all ON public.agent_runs
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = agent_runs.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = agent_runs.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS tool_call_logs_owner_all ON public.tool_call_logs;
CREATE POLICY tool_call_logs_owner_all ON public.tool_call_logs
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.agent_runs r
      JOIN public.campaigns c ON c.id = r.campaign_id
      WHERE r.id = tool_call_logs.agent_run_id AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.agent_runs r
      JOIN public.campaigns c ON c.id = r.campaign_id
      WHERE r.id = tool_call_logs.agent_run_id AND c.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS approval_requests_owner_all ON public.approval_requests;
CREATE POLICY approval_requests_owner_all ON public.approval_requests
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = approval_requests.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = approval_requests.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS brand_exceptions_owner_all ON public.brand_exceptions;
CREATE POLICY brand_exceptions_owner_all ON public.brand_exceptions
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = brand_exceptions.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = brand_exceptions.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS payout_batches_owner_all ON public.payout_batches;
CREATE POLICY payout_batches_owner_all ON public.payout_batches
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = payout_batches.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = payout_batches.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS audit_logs_owner_all ON public.audit_logs;
CREATE POLICY audit_logs_owner_all ON public.audit_logs
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = audit_logs.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = audit_logs.campaign_id AND c.owner_id = (SELECT auth.uid())
    )
  );

-- 5. Enable Supabase Realtime on all 9 operational tables
ALTER TABLE public.campaigns REPLICA IDENTITY FULL;
ALTER TABLE public.creators REPLICA IDENTITY FULL;
ALTER TABLE public.submissions REPLICA IDENTITY FULL;
ALTER TABLE public.agent_runs REPLICA IDENTITY FULL;
ALTER TABLE public.tool_call_logs REPLICA IDENTITY FULL;
ALTER TABLE public.approval_requests REPLICA IDENTITY FULL;
ALTER TABLE public.brand_exceptions REPLICA IDENTITY FULL;
ALTER TABLE public.payout_batches REPLICA IDENTITY FULL;
ALTER TABLE public.audit_logs REPLICA IDENTITY FULL;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'campaigns',
    'creators',
    'submissions',
    'agent_runs',
    'tool_call_logs',
    'approval_requests',
    'brand_exceptions',
    'payout_batches',
    'audit_logs'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

-- 6. Private Supabase Storage bucket for uploaded creator videos (<= 12 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'creator-videos',
  'creator-videos',
  false,
  12582912,
  ARRAY['video/mp4', 'video/webm']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS creator_videos_owner_select ON storage.objects;
CREATE POLICY creator_videos_owner_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'creator-videos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS creator_videos_owner_insert ON storage.objects;
CREATE POLICY creator_videos_owner_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'creator-videos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS creator_videos_owner_delete ON storage.objects;
CREATE POLICY creator_videos_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'creator-videos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

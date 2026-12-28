-- ============================================================================
-- AfiliOps Developer Full-Test Access Migration
-- Grants 'developer' role full end-to-end testing permissions across operational
-- tables and storage while keeping owner/admin/kreator/affiliator strictly isolated.
-- ============================================================================

DROP POLICY IF EXISTS campaigns_rbac_write ON public.campaigns;
CREATE POLICY campaigns_rbac_write ON public.campaigns
  FOR ALL TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
  )
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
  );

DROP POLICY IF EXISTS creators_rbac_write ON public.creators;
CREATE POLICY creators_rbac_write ON public.creators
  FOR ALL TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
  )
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
  );

DROP POLICY IF EXISTS submissions_rbac_insert ON public.submissions;
CREATE POLICY submissions_rbac_insert ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('owner', 'admin', 'kreator', 'developer')
  );

DROP POLICY IF EXISTS submissions_rbac_update ON public.submissions;
CREATE POLICY submissions_rbac_update ON public.submissions
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
  )
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
  );

DROP POLICY IF EXISTS payout_batches_rbac_write ON public.payout_batches;
CREATE POLICY payout_batches_rbac_write ON public.payout_batches
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'));

DROP POLICY IF EXISTS agent_runs_rbac_all ON public.agent_runs;
CREATE POLICY agent_runs_rbac_all ON public.agent_runs
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'));

DROP POLICY IF EXISTS tool_call_logs_rbac_all ON public.tool_call_logs;
CREATE POLICY tool_call_logs_rbac_all ON public.tool_call_logs
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'));

DROP POLICY IF EXISTS approval_requests_rbac_write ON public.approval_requests;
CREATE POLICY approval_requests_rbac_write ON public.approval_requests
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'));

DROP POLICY IF EXISTS brand_exceptions_rbac_all ON public.brand_exceptions;
CREATE POLICY brand_exceptions_rbac_all ON public.brand_exceptions
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'));

DROP POLICY IF EXISTS audit_logs_rbac_all ON public.audit_logs;
CREATE POLICY audit_logs_rbac_all ON public.audit_logs
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'));

DROP POLICY IF EXISTS creator_videos_developer_all ON storage.objects;
CREATE POLICY creator_videos_developer_all ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'creator-videos'
    AND (SELECT public.current_user_role()) = 'developer'
  )
  WITH CHECK (
    bucket_id = 'creator-videos'
    AND (SELECT public.current_user_role()) = 'developer'
  );

-- ============================================================================
-- AfiliOps RBAC Multi-Role Migration (owner, admin, kreator, affiliator, developer)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email varchar(255) NOT NULL,
  full_name varchar(120) NOT NULL,
  role varchar(24) NOT NULL DEFAULT 'kreator'
    CHECK (role IN ('owner', 'admin', 'kreator', 'affiliator', 'developer')),
  creator_handle varchar(80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_profiles_role_idx
  ON public.user_profiles (role);

CREATE INDEX IF NOT EXISTS user_profiles_handle_idx
  ON public.user_profiles (lower(creator_handle));

ALTER TABLE public.creators
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS creators_user_id_idx
  ON public.creators (user_id);

-- Auto-create user_profiles row on Supabase Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  raw_role text;
  valid_role text;
  raw_name text;
  raw_handle text;
BEGIN
  raw_role := lower(coalesce(NEW.raw_user_meta_data ->> 'role', 'kreator'));
  IF raw_role IN ('owner', 'admin', 'kreator', 'affiliator', 'developer') THEN
    valid_role := raw_role;
  ELSE
    valid_role := 'kreator';
  END IF;

  raw_name := nullif(trim(coalesce(
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name',
    split_part(coalesce(NEW.email, 'pengguna'), '@', 1)
  )), '');

  raw_handle := nullif(trim(coalesce(NEW.raw_user_meta_data ->> 'creator_handle', '')), '');
  IF raw_handle IS NOT NULL AND left(raw_handle, 1) <> '@' THEN
    raw_handle := '@' || lower(raw_handle);
  ELSIF raw_handle IS NOT NULL THEN
    raw_handle := lower(raw_handle);
  END IF;

  INSERT INTO public.user_profiles (id, email, full_name, role, creator_handle)
  VALUES (
    NEW.id,
    coalesce(NEW.email, ''),
    coalesce(raw_name, 'Pengguna'),
    valid_role,
    raw_handle
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = coalesce(nullif(EXCLUDED.full_name, ''), public.user_profiles.full_name),
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Role helper function for RLS (cached via scalar subquery in policies)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role FROM public.user_profiles WHERE id = (SELECT auth.uid()) LIMIT 1;
$$;

-- RLS on user_profiles
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_profiles_select ON public.user_profiles;
CREATE POLICY user_profiles_select ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'developer')
  );

DROP POLICY IF EXISTS user_profiles_insert_self ON public.user_profiles;
CREATE POLICY user_profiles_insert_self ON public.user_profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS user_profiles_update_owner_or_self ON public.user_profiles;
CREATE POLICY user_profiles_update_owner_or_self ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'developer')
  )
  WITH CHECK (
    (
      id = (SELECT auth.uid())
      AND role = (SELECT public.current_user_role())
    )
    OR (SELECT public.current_user_role()) IN ('owner', 'developer')
  );

-- Update operational table RLS policies for 5-role collaboration
DROP POLICY IF EXISTS campaigns_owner_all ON public.campaigns;
CREATE POLICY campaigns_rbac_select ON public.campaigns
  FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin', 'kreator', 'affiliator', 'developer')
  );
CREATE POLICY campaigns_rbac_write ON public.campaigns
  FOR ALL TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin')
  )
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin')
  );

DROP POLICY IF EXISTS creators_owner_all ON public.creators;
CREATE POLICY creators_rbac_select ON public.creators
  FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
  );
CREATE POLICY creators_rbac_write ON public.creators
  FOR ALL TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin')
  )
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin')
  );

DROP POLICY IF EXISTS submissions_owner_all ON public.submissions;
CREATE POLICY submissions_rbac_select ON public.submissions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
    OR EXISTS (
      SELECT 1 FROM public.creators cr
      WHERE cr.id = submissions.creator_id AND cr.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY submissions_rbac_insert ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('owner', 'admin', 'kreator')
  );
CREATE POLICY submissions_rbac_update ON public.submissions
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('owner', 'admin')
  )
  WITH CHECK (
    (SELECT public.current_user_role()) IN ('owner', 'admin')
  );

DROP POLICY IF EXISTS payout_batches_owner_all ON public.payout_batches;
CREATE POLICY payout_batches_rbac_select ON public.payout_batches
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
    OR EXISTS (
      SELECT 1 FROM public.creators cr
      WHERE cr.id = payout_batches.creator_id AND cr.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY payout_batches_rbac_write ON public.payout_batches
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin'));

DROP POLICY IF EXISTS agent_runs_owner_all ON public.agent_runs;
CREATE POLICY agent_runs_rbac_all ON public.agent_runs
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin'));

DROP POLICY IF EXISTS tool_call_logs_owner_all ON public.tool_call_logs;
CREATE POLICY tool_call_logs_rbac_all ON public.tool_call_logs
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin'));

DROP POLICY IF EXISTS approval_requests_owner_all ON public.approval_requests;
CREATE POLICY approval_requests_rbac_select ON public.approval_requests
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_user_role()) IN ('owner', 'admin', 'developer')
    OR EXISTS (
      SELECT 1 FROM public.creators cr
      WHERE cr.id = approval_requests.creator_id AND cr.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY approval_requests_rbac_write ON public.approval_requests
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin'));

DROP POLICY IF EXISTS brand_exceptions_owner_all ON public.brand_exceptions;
CREATE POLICY brand_exceptions_rbac_all ON public.brand_exceptions
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin'));

DROP POLICY IF EXISTS audit_logs_owner_all ON public.audit_logs;
CREATE POLICY audit_logs_rbac_all ON public.audit_logs
  FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('owner', 'admin', 'developer'))
  WITH CHECK ((SELECT public.current_user_role()) IN ('owner', 'admin'));

-- Enable Supabase Realtime on user_profiles
ALTER TABLE public.user_profiles REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_profiles;
  END IF;
END $$;

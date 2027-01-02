-- Multi-tenant brand isolation, invite codes, public campaign applications, and hardened Smart Auth RBAC.

CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(160) NOT NULL,
  slug varchar(120) NOT NULL UNIQUE,
  niche varchar(64) NOT NULL DEFAULT 'skincare',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS brands_created_by_idx
  ON public.brands (created_by, created_at DESC);

CREATE TABLE IF NOT EXISTS public.brand_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role varchar(24) NOT NULL CHECK (role IN ('owner', 'admin', 'kreator')),
  status varchar(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, user_id)
);

CREATE INDEX IF NOT EXISTS brand_memberships_user_status_idx
  ON public.brand_memberships (user_id, status);

CREATE INDEX IF NOT EXISTS brand_memberships_brand_role_status_idx
  ON public.brand_memberships (brand_id, role, status);

CREATE TABLE IF NOT EXISTS public.brand_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  code varchar(32) NOT NULL UNIQUE,
  target_role varchar(24) NOT NULL CHECK (target_role IN ('admin', 'kreator')),
  is_active boolean NOT NULL DEFAULT true,
  max_uses integer,
  used_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS brand_invites_brand_role_active_idx
  ON public.brand_invites (brand_id, target_role, is_active);

-- Close public Developer self-signup and introduce DB-verified platform developer flag.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_platform_developer boolean NOT NULL DEFAULT false;

UPDATE public.user_profiles
SET is_platform_developer = true,
    role = 'developer',
    updated_at = now()
WHERE role = 'developer'
   OR lower(email) IN ('nawfalirfan005@gmail.com', 'nawfalirfan052@gmail.com');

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
  -- Public signup may only initialize as owner or kreator; admin requires an invite code and developer is DB-only.
  IF raw_role = 'owner' THEN
    valid_role := 'owner';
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

  INSERT INTO public.user_profiles (id, email, full_name, role, creator_handle, is_platform_developer)
  VALUES (
    NEW.id,
    coalesce(NEW.email, ''),
    coalesce(raw_name, 'Pengguna'),
    valid_role,
    raw_handle,
    false
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = coalesce(nullif(EXCLUDED.full_name, ''), public.user_profiles.full_name),
    updated_at = now();

  RETURN NEW;
END;
$$;

-- Add brand_id across all 9 operational tables and is_public on campaigns.
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.campaigns'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) ILIKE '%(slug)%'
  LOOP
    EXECUTE format('ALTER TABLE public.campaigns DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS campaigns_brand_slug_uidx
  ON public.campaigns (brand_id, slug);

CREATE INDEX IF NOT EXISTS campaigns_brand_created_idx
  ON public.campaigns (brand_id, created_at DESC);

CREATE INDEX IF NOT EXISTS campaigns_public_created_idx
  ON public.campaigns (is_public, created_at DESC)
  WHERE is_public = true;

ALTER TABLE public.creators
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

DROP INDEX IF EXISTS public.creators_owner_handle_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS creators_brand_handle_uidx
  ON public.creators (brand_id, lower(handle));

CREATE INDEX IF NOT EXISTS creators_brand_created_idx
  ON public.creators (brand_id, created_at DESC);

CREATE INDEX IF NOT EXISTS creators_user_brand_idx
  ON public.creators (user_id, brand_id);

ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS submissions_brand_campaign_created_idx
  ON public.submissions (brand_id, campaign_id, created_at DESC);

CREATE INDEX IF NOT EXISTS submissions_brand_creator_idx
  ON public.submissions (brand_id, creator_id);

ALTER TABLE public.agent_runs
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS agent_runs_brand_campaign_created_idx
  ON public.agent_runs (brand_id, campaign_id, created_at DESC);

ALTER TABLE public.tool_call_logs
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS tool_call_logs_brand_run_seq_idx
  ON public.tool_call_logs (brand_id, agent_run_id, sequence_no);

ALTER TABLE public.payout_batches
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS payout_batches_brand_campaign_period_idx
  ON public.payout_batches (brand_id, campaign_id, period);

ALTER TABLE public.approval_requests
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS approval_requests_brand_campaign_status_idx
  ON public.approval_requests (brand_id, campaign_id, status, created_at DESC);

ALTER TABLE public.brand_exceptions
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS brand_exceptions_brand_campaign_active_idx
  ON public.brand_exceptions (brand_id, campaign_id, is_active);

ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS audit_logs_brand_campaign_created_idx
  ON public.audit_logs (brand_id, campaign_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.campaign_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  creator_handle varchar(80) NOT NULL,
  pitch_note text NOT NULL DEFAULT '',
  status varchar(24) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, user_id)
);

CREATE INDEX IF NOT EXISTS campaign_applications_brand_status_idx
  ON public.campaign_applications (brand_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS campaign_applications_user_created_idx
  ON public.campaign_applications (user_id, created_at DESC);

-- Multi-tenant RLS helper functions (cached scalar subqueries in policies).
CREATE OR REPLACE FUNCTION public.is_platform_developer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(
    (SELECT is_platform_developer FROM public.user_profiles WHERE id = (SELECT auth.uid()) LIMIT 1),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_brand_member(target_brand_id uuid, allowed_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.brand_memberships bm
    WHERE bm.brand_id = target_brand_id
      AND bm.user_id = (SELECT auth.uid())
      AND bm.status = 'active'
      AND bm.role = ANY(allowed_roles)
  );
$$;

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_applications ENABLE ROW LEVEL SECURITY;

-- Drop legacy global-role policies before installing brand-scoped policies.
DROP POLICY IF EXISTS user_profiles_select ON public.user_profiles;
DROP POLICY IF EXISTS user_profiles_insert_self ON public.user_profiles;
DROP POLICY IF EXISTS user_profiles_update_owner_or_self ON public.user_profiles;
DROP POLICY IF EXISTS campaigns_rbac_select ON public.campaigns;
DROP POLICY IF EXISTS campaigns_rbac_write ON public.campaigns;
DROP POLICY IF EXISTS creators_rbac_select ON public.creators;
DROP POLICY IF EXISTS creators_rbac_write ON public.creators;
DROP POLICY IF EXISTS submissions_rbac_select ON public.submissions;
DROP POLICY IF EXISTS submissions_rbac_insert ON public.submissions;
DROP POLICY IF EXISTS submissions_rbac_update ON public.submissions;
DROP POLICY IF EXISTS payout_batches_rbac_select ON public.payout_batches;
DROP POLICY IF EXISTS payout_batches_rbac_write ON public.payout_batches;
DROP POLICY IF EXISTS agent_runs_rbac_all ON public.agent_runs;
DROP POLICY IF EXISTS tool_call_logs_rbac_all ON public.tool_call_logs;
DROP POLICY IF EXISTS approval_requests_rbac_select ON public.approval_requests;
DROP POLICY IF EXISTS approval_requests_rbac_write ON public.approval_requests;
DROP POLICY IF EXISTS brand_exceptions_rbac_all ON public.brand_exceptions;
DROP POLICY IF EXISTS audit_logs_rbac_all ON public.audit_logs;
DROP POLICY IF EXISTS creator_videos_owner_select ON storage.objects;
DROP POLICY IF EXISTS creator_videos_owner_insert ON storage.objects;
DROP POLICY IF EXISTS creator_videos_owner_delete ON storage.objects;
DROP POLICY IF EXISTS creator_videos_developer_all ON storage.objects;

-- user_profiles policies
CREATE POLICY user_profiles_select_mt ON public.user_profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_platform_developer())
    OR EXISTS (
      SELECT 1
      FROM public.brand_memberships m1
      JOIN public.brand_memberships m2 ON m1.brand_id = m2.brand_id
      WHERE m1.user_id = (SELECT auth.uid())
        AND m1.status = 'active'
        AND m1.role IN ('owner', 'admin')
        AND m2.user_id = user_profiles.id
    )
  );

CREATE POLICY user_profiles_insert_mt ON public.user_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    id = (SELECT auth.uid())
    AND is_platform_developer = false
    AND role IN ('owner', 'kreator')
  );

CREATE POLICY user_profiles_update_mt ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_platform_developer())
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR (
      id = (SELECT auth.uid())
      AND is_platform_developer = false
      AND role = (SELECT public.current_user_role())
    )
  );

-- brands policies
CREATE POLICY brands_select_mt ON public.brands
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(id, ARRAY['owner', 'admin', 'kreator'])
    OR EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.brand_id = brands.id AND c.is_public = true
    )
  );

CREATE POLICY brands_insert_mt ON public.brands
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()));

CREATE POLICY brands_update_mt ON public.brands
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(id, ARRAY['owner'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(id, ARRAY['owner'])
  );

CREATE POLICY brands_delete_mt ON public.brands
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(id, ARRAY['owner'])
  );

-- brand_memberships policies
CREATE POLICY brand_memberships_select_mt ON public.brand_memberships
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY brand_memberships_insert_mt ON public.brand_memberships
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner'])
  );

CREATE POLICY brand_memberships_update_mt ON public.brand_memberships
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner'])
  );

CREATE POLICY brand_memberships_delete_mt ON public.brand_memberships
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner'])
  );

-- brand_invites policies
CREATE POLICY brand_invites_all_mt ON public.brand_invites
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner'])
  );

-- campaign_applications policies
CREATE POLICY campaign_applications_select_mt ON public.campaign_applications
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY campaign_applications_insert_mt ON public.campaign_applications
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'PENDING'
    AND EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = campaign_applications.campaign_id
        AND c.brand_id = campaign_applications.brand_id
        AND c.is_public = true
    )
  );

CREATE POLICY campaign_applications_update_mt ON public.campaign_applications
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

-- campaigns policies
CREATE POLICY campaigns_select_mt ON public.campaigns
  FOR SELECT TO authenticated
  USING (
    is_public = true
    OR (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin', 'kreator'])
  );

CREATE POLICY campaigns_insert_mt ON public.campaigns
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY campaigns_update_mt ON public.campaigns
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY campaigns_delete_mt ON public.campaigns
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

-- creators policies
CREATE POLICY creators_select_mt ON public.creators
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY creators_insert_mt ON public.creators
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY creators_update_mt ON public.creators
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY creators_delete_mt ON public.creators
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

-- submissions policies
CREATE POLICY submissions_select_mt ON public.submissions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
    OR EXISTS (
      SELECT 1 FROM public.creators cr
      WHERE cr.id = submissions.creator_id
        AND cr.brand_id = submissions.brand_id
        AND cr.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY submissions_insert_mt ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin', 'kreator'])
  );

CREATE POLICY submissions_update_mt ON public.submissions
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY submissions_delete_mt ON public.submissions
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

-- payout_batches policies
CREATE POLICY payout_batches_select_mt ON public.payout_batches
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
    OR EXISTS (
      SELECT 1 FROM public.creators cr
      WHERE cr.id = payout_batches.creator_id
        AND cr.brand_id = payout_batches.brand_id
        AND cr.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY payout_batches_insert_mt ON public.payout_batches
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY payout_batches_update_mt ON public.payout_batches
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY payout_batches_delete_mt ON public.payout_batches
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

-- approval_requests policies
CREATE POLICY approval_requests_select_mt ON public.approval_requests
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
    OR EXISTS (
      SELECT 1 FROM public.creators cr
      WHERE cr.id = approval_requests.creator_id
        AND cr.brand_id = approval_requests.brand_id
        AND cr.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY approval_requests_insert_mt ON public.approval_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY approval_requests_update_mt ON public.approval_requests
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY approval_requests_delete_mt ON public.approval_requests
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

-- agent_runs, tool_call_logs, brand_exceptions, audit_logs policies
CREATE POLICY agent_runs_all_mt ON public.agent_runs
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY tool_call_logs_all_mt ON public.tool_call_logs
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY brand_exceptions_all_mt ON public.brand_exceptions
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

CREATE POLICY audit_logs_all_mt ON public.audit_logs
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    (SELECT public.is_platform_developer())
    OR public.is_brand_member(brand_id, ARRAY['owner', 'admin'])
  );

-- Storage RLS for creator-videos bucket using {brand_id}/{campaign_id}/{sub_id}.{ext}
CREATE POLICY creator_videos_select_mt ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'creator-videos'
    AND (
      (SELECT public.is_platform_developer())
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.is_brand_member(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'admin', 'kreator'])
      )
    )
  );

CREATE POLICY creator_videos_insert_mt ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'creator-videos'
    AND (
      (SELECT public.is_platform_developer())
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.is_brand_member(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'admin', 'kreator'])
      )
    )
  );

CREATE POLICY creator_videos_delete_mt ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'creator-videos'
    AND (
      (SELECT public.is_platform_developer())
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.is_brand_member(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'admin'])
      )
    )
  );

-- Enable Supabase Realtime on the 4 new multi-tenant tables
ALTER TABLE public.brands REPLICA IDENTITY FULL;
ALTER TABLE public.brand_memberships REPLICA IDENTITY FULL;
ALTER TABLE public.brand_invites REPLICA IDENTITY FULL;
ALTER TABLE public.campaign_applications REPLICA IDENTITY FULL;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'brands',
    'brand_memberships',
    'brand_invites',
    'campaign_applications'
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

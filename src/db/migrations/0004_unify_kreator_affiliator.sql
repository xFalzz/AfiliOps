-- ============================================================================
-- AfiliOps Unify Kreator & Affiliator Role Migration
-- Merges 'affiliator' into the unified 'kreator' role (Kreator & Afiliator).
-- Final 4 canonical roles: owner, admin, kreator, developer.
-- ============================================================================

UPDATE public.user_profiles
SET role = 'kreator', updated_at = now()
WHERE role = 'affiliator';

DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.user_profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.user_profiles DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_role_check
  CHECK (role IN ('owner', 'admin', 'kreator', 'developer'));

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
  IF raw_role = 'affiliator' THEN
    valid_role := 'kreator';
  ELSIF raw_role IN ('owner', 'admin', 'kreator', 'developer') THEN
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

DROP POLICY IF EXISTS campaigns_rbac_select ON public.campaigns;
CREATE POLICY campaigns_rbac_select ON public.campaigns
  FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('owner', 'admin', 'kreator', 'developer')
  );

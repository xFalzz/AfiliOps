-- =============================================================================
-- AfiliOps PLpgSQL Core Module 01: Multi-Tenant Helpers & Profile Completeness
-- Target: Supabase PostgreSQL 17
-- =============================================================================

CREATE OR REPLACE FUNCTION public.afiliops_normalize_handle(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean text;
BEGIN
  IF p_raw IS NULL THEN
    RETURN NULL;
  END IF;
  v_clean := lower(trim(p_raw));
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;
  IF left(v_clean, 1) <> '@' THEN
    v_clean := '@' || v_clean;
  END IF;
  RETURN v_clean;
END;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_brand_role(
  p_user_id uuid,
  p_brand_id uuid
)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT bm.role
  FROM public.brand_memberships bm
  WHERE bm.user_id = p_user_id
    AND bm.brand_id = p_brand_id
    AND bm.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.afiliops_is_brand_member(
  p_user_id uuid,
  p_brand_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.brand_memberships bm
    WHERE bm.user_id = p_user_id
      AND bm.brand_id = p_brand_id
      AND bm.status = 'active'
  )
  OR EXISTS (
    SELECT 1
    FROM public.user_profiles up
    WHERE up.id = p_user_id
      AND up.is_platform_developer = true
  );
$$;

CREATE OR REPLACE FUNCTION public.afiliops_can_manage_brand(
  p_user_id uuid,
  p_brand_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.brand_memberships bm
    WHERE bm.user_id = p_user_id
      AND bm.brand_id = p_brand_id
      AND bm.status = 'active'
      AND bm.role IN ('owner', 'admin')
  )
  OR EXISTS (
    SELECT 1
    FROM public.user_profiles up
    WHERE up.id = p_user_id
      AND up.is_platform_developer = true
  );
$$;

CREATE OR REPLACE FUNCTION public.afiliops_compute_profile_completeness(
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile public.user_profiles%ROWTYPE;
  v_total int := 0;
  v_done int := 0;
  v_missing text[] := ARRAY[]::text[];
  v_has_socials boolean := false;
BEGIN
  SELECT * INTO v_profile
  FROM public.user_profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'percentage', 0,
      'completedCount', 0,
      'totalCount', 0,
      'missingLabels', '[]'::jsonb
    );
  END IF;

  -- 1. Full name
  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.full_name, ''))) >= 2 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Nama Lengkap');
  END IF;

  -- 2. Avatar photo
  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.avatar_url, ''))) > 0 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Foto Profil');
  END IF;

  -- 3. WhatsApp / phone
  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.phone, ''))) >= 8 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Nomor WhatsApp');
  END IF;

  -- 4. Short bio
  v_total := v_total + 1;
  IF length(trim(coalesce(v_profile.bio, ''))) >= 6 THEN
    v_done := v_done + 1;
  ELSE
    v_missing := array_append(v_missing, 'Bio Singkat');
  END IF;

  -- Role-specific checks for Kreator & Afiliator
  IF v_profile.role = 'kreator' THEN
    v_total := v_total + 1;
    v_has_socials := (
      jsonb_typeof(coalesce(v_profile.social_accounts, '[]'::jsonb)) = 'array'
      AND jsonb_array_length(coalesce(v_profile.social_accounts, '[]'::jsonb)) > 0
    ) OR length(trim(coalesce(v_profile.creator_handle, ''))) >= 2;
    IF v_has_socials THEN
      v_done := v_done + 1;
    ELSE
      v_missing := array_append(v_missing, 'Akun Sosial Media');
    END IF;

    v_total := v_total + 1;
    IF v_profile.payout_account IS NOT NULL
       AND length(trim(coalesce(v_profile.payout_account ->> 'accountNumber', ''))) >= 6 THEN
      v_done := v_done + 1;
    ELSE
      v_missing := array_append(v_missing, 'Rekening Pencairan');
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'percentage', CASE WHEN v_total > 0 THEN round((v_done::numeric * 100) / v_total)::int ELSE 0 END,
    'completedCount', v_done,
    'totalCount', v_total,
    'missingLabels', to_jsonb(v_missing)
  );
END;
$$;

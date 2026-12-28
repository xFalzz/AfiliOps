-- =============================================================================
-- AfiliOps PLpgSQL Core Module 04: Append-Only Audit Integrity & Timestamps
-- Target: Supabase PostgreSQL 17
-- =============================================================================

CREATE OR REPLACE FUNCTION public.afiliops_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_touch_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_touch_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.afiliops_touch_updated_at();

DROP TRIGGER IF EXISTS trg_brands_touch_updated_at ON public.brands;
CREATE TRIGGER trg_brands_touch_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW
  EXECUTE FUNCTION public.afiliops_touch_updated_at();

CREATE OR REPLACE FUNCTION public.afiliops_enforce_audit_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'audit_logs is append-only: DELETE operations are forbidden.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Allow ONLY marking rolled_back from false -> true during a verified rollback transaction.
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.brand_id IS DISTINCT FROM OLD.brand_id
       OR NEW.campaign_id IS DISTINCT FROM OLD.campaign_id
       OR NEW.agent_run_id IS DISTINCT FROM OLD.agent_run_id
       OR NEW.actor_type IS DISTINCT FROM OLD.actor_type
       OR NEW.actor_id IS DISTINCT FROM OLD.actor_id
       OR NEW.event_type IS DISTINCT FROM OLD.event_type
       OR NEW.summary IS DISTINCT FROM OLD.summary
       OR NEW.entity_type IS DISTINCT FROM OLD.entity_type
       OR NEW.entity_id IS DISTINCT FROM OLD.entity_id
       OR NEW.reversible IS DISTINCT FROM OLD.reversible
       OR NEW.payload_before IS DISTINCT FROM OLD.payload_before
       OR NEW.payload_after IS DISTINCT FROM OLD.payload_after
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR (OLD.rolled_back = true AND NEW.rolled_back = false) THEN
      RAISE EXCEPTION 'audit_logs is append-only: immutable columns cannot be altered.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutability ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutability
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.afiliops_enforce_audit_immutability();

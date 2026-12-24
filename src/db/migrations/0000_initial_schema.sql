-- AfiliOps Initial PostgreSQL Migration (9 Core Tables + Luna Companion Mode + Immutable Audit Ledger)
-- Topological order: campaigns -> creators -> submissions -> payout_batches -> agent_runs -> tool_call_logs -> approval_requests -> brand_exceptions -> audit_logs

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- === Enums ===
CREATE TYPE "campaign_status" AS ENUM ('draft', 'active', 'paused', 'completed', 'archived');
CREATE TYPE "creator_platform" AS ENUM ('tiktok_shop', 'shopee_video', 'instagram_reels');
CREATE TYPE "creator_risk_tier" AS ENUM ('low', 'medium', 'high_risk');
CREATE TYPE "submission_status" AS ENUM (
  'PENDING_AUDIT',
  'AUDITING',
  'APPROVED_TO_PUBLISH',
  'NEEDS_REVISION',
  'WAITING_HUMAN_APPROVAL',
  'REJECTED',
  'OVERRIDDEN_APPROVED'
);
CREATE TYPE "agent_phase" AS ENUM ('PHASE_A_COMPLIANCE', 'PHASE_B_PAYOUT');
CREATE TYPE "agent_run_status" AS ENUM (
  'QUEUED',
  'RUNNING',
  'WAITING_HUMAN_APPROVAL',
  'REPLANNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'ROLLED_BACK'
);
CREATE TYPE "tool_tier" AS ENUM ('TIER_1', 'TIER_2', 'TIER_3');
CREATE TYPE "tool_name" AS ENUM (
  'inspect_creator_submission',
  'get_campaign_rulebook_and_exceptions',
  'evaluate_compliance_rules',
  'get_creator_performance_history',
  'parse_and_clean_affiliate_csv',
  'detect_payout_anomalies',
  'calculate_deterministic_payouts',
  'draft_timestamped_revision',
  'dispatch_revision_or_rejection',
  'flag_creator_high_risk',
  'release_payout_settlement'
);
CREATE TYPE "tool_execution_status" AS ENUM (
  'AUTO_EXECUTED',
  'AUTO_DRAFTED',
  'INTERCEPTED_HITL',
  'APPROVED_EXECUTED',
  'REJECTED_BY_HUMAN',
  'FAILED'
);
CREATE TYPE "hitl_gate_type" AS ENUM ('TIER_3_HARD_GATE', 'POLICY_SLIDER_THRESHOLD', 'ANOMALY_HOLD');
CREATE TYPE "approval_status" AS ENUM (
  'WAITING_HUMAN_APPROVAL',
  'APPROVED',
  'OVERRIDDEN_WITH_EXCEPTION',
  'REJECTED_REPLAN',
  'EXPIRED',
  'ROLLED_BACK'
);
CREATE TYPE "approval_decision" AS ENUM (
  'APPROVE',
  'OVERRIDE_ADD_EXCEPTION',
  'REJECT_WITH_FEEDBACK'
);
CREATE TYPE "exception_scope" AS ENUM ('CAMPAIGN', 'GLOBAL_NICHE');
CREATE TYPE "payout_status" AS ENUM (
  'CALCULATED',
  'AUTO_QUEUE_READY',
  'WAITING_HUMAN_APPROVAL',
  'RELEASED',
  'HELD_ANOMALY',
  'ROLLED_BACK'
);
CREATE TYPE "audit_actor_type" AS ENUM ('SYSTEM', 'AGENT', 'HUMAN', 'POLICY_GATE');

-- === 1. campaigns ===
CREATE TABLE IF NOT EXISTS "campaigns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "niche" text NOT NULL,
  "rulebook_preset" text NOT NULL,
  "rulebook_config" jsonb NOT NULL,
  "autonomy_policy" jsonb NOT NULL,
  "currency" char(3) NOT NULL DEFAULT 'IDR' CHECK ("currency" = 'IDR'),
  "status" "campaign_status" NOT NULL DEFAULT 'active',
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_campaigns_status_created" ON "campaigns" ("status", "created_at" DESC);

-- === 2. creators ===
CREATE TABLE IF NOT EXISTS "creators" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "handle" text NOT NULL UNIQUE,
  "display_name" text NOT NULL,
  "platform" "creator_platform" NOT NULL,
  "risk_tier" "creator_risk_tier" NOT NULL DEFAULT 'low',
  "default_base_fee_idr" bigint NOT NULL DEFAULT 0 CHECK ("default_base_fee_idr" >= 0),
  "default_commission_bps" integer NOT NULL DEFAULT 1000 CHECK ("default_commission_bps" BETWEEN 0 AND 10000),
  "payout_account_ref" text,
  "is_flagged" boolean NOT NULL DEFAULT false,
  "flagged_reason" text,
  "performance_summary" jsonb NOT NULL DEFAULT '{"totalSubmissions":0,"approvedCount":0,"revisionCount":0,"avgComplianceScore":null,"historicalReturnRateBps":0,"lastAuditedAt":null}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_creators_risk_flagged" ON "creators" ("risk_tier", "is_flagged");

-- === 3. submissions (includes Luna Companion Mode columns: source_engine, parent_submission_id, version) ===
CREATE TABLE IF NOT EXISTS "submissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "creator_id" uuid NOT NULL REFERENCES "creators"("id") ON DELETE RESTRICT,
  "source_engine" varchar(32) NOT NULL DEFAULT 'direct_upload' CHECK ("source_engine" IN ('direct_upload', 'luna_companion')),
  "parent_submission_id" uuid REFERENCES "submissions"("id") ON DELETE SET NULL,
  "version" integer NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "caption" text NOT NULL DEFAULT '',
  "storage_bucket" text NOT NULL,
  "storage_path" text NOT NULL UNIQUE,
  "file_sha256" char(64) NOT NULL,
  "mime_type" varchar(64) NOT NULL CHECK ("mime_type" = 'video/mp4'),
  "file_size_bytes" integer NOT NULL CHECK ("file_size_bytes" > 0 AND "file_size_bytes" <= 12582912),
  "duration_sec" integer CHECK ("duration_sec" IS NULL OR "duration_sec" BETWEEN 1 AND 120),
  "status" "submission_status" NOT NULL DEFAULT 'PENDING_AUDIT',
  "compliance_score" integer CHECK ("compliance_score" IS NULL OR "compliance_score" BETWEEN 0 AND 100),
  "violations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "inspection_artifact" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_submissions_campaign_status" ON "submissions" ("campaign_id", "status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_submissions_creator_created" ON "submissions" ("creator_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_submissions_parent" ON "submissions" ("parent_submission_id") WHERE "parent_submission_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "uq_submissions_parent_version" ON "submissions" ("parent_submission_id", "version") WHERE "parent_submission_id" IS NOT NULL;

-- === 4. payout_batches (Idempotency Lock + Zero-Float IDR Ledger) ===
CREATE TABLE IF NOT EXISTS "payout_batches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "creator_id" uuid NOT NULL REFERENCES "creators"("id") ON DELETE RESTRICT,
  "period" varchar(32) NOT NULL,
  "idempotency_key" char(64) NOT NULL UNIQUE,
  "source_csv_sha256" char(64),
  "currency" char(3) NOT NULL DEFAULT 'IDR' CHECK ("currency" = 'IDR'),
  "base_fee_idr" bigint NOT NULL DEFAULT 0 CHECK ("base_fee_idr" >= 0),
  "gross_sales_idr" bigint NOT NULL DEFAULT 0 CHECK ("gross_sales_idr" >= 0),
  "valid_commission_idr" bigint NOT NULL DEFAULT 0 CHECK ("valid_commission_idr" >= 0),
  "bonus_idr" bigint NOT NULL DEFAULT 0 CHECK ("bonus_idr" >= 0),
  "return_deduction_idr" bigint NOT NULL DEFAULT 0 CHECK ("return_deduction_idr" >= 0),
  "carry_forward_debt_idr" bigint NOT NULL DEFAULT 0 CHECK ("carry_forward_debt_idr" >= 0),
  "net_payout_idr" bigint NOT NULL DEFAULT 0 CHECK (
    "net_payout_idr" = GREATEST(0, "base_fee_idr" + "valid_commission_idr" + "bonus_idr" - "return_deduction_idr")
  ),
  "prevented_leakage_idr" bigint NOT NULL DEFAULT 0 CHECK ("prevented_leakage_idr" >= 0),
  "commission_bps_applied" integer NOT NULL CHECK ("commission_bps_applied" BETWEEN 0 AND 10000),
  "order_stats" jsonb NOT NULL,
  "anomalies" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "phase_a_submission_id" uuid REFERENCES "submissions"("id") ON DELETE SET NULL,
  "phase_a_cleared" boolean NOT NULL DEFAULT false,
  "status" "payout_status" NOT NULL DEFAULT 'CALCULATED',
  "released_at" timestamptz,
  "released_by" text,
  "slip_storage_path" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_payout_batches_idempotency_tuple" ON "payout_batches" ("campaign_id", "creator_id", "period");
CREATE INDEX IF NOT EXISTS "idx_payout_batches_campaign_status" ON "payout_batches" ("campaign_id", "status", "period");
CREATE INDEX IF NOT EXISTS "idx_payout_batches_creator_period" ON "payout_batches" ("creator_id", "period");

-- === 5. agent_runs ===
CREATE TABLE IF NOT EXISTS "agent_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "submission_id" uuid REFERENCES "submissions"("id") ON DELETE SET NULL,
  "creator_id" uuid REFERENCES "creators"("id") ON DELETE SET NULL,
  "phase" "agent_phase" NOT NULL,
  "status" "agent_run_status" NOT NULL DEFAULT 'QUEUED',
  "iteration" integer NOT NULL DEFAULT 1 CHECK ("iteration" >= 1),
  "parent_run_id" uuid REFERENCES "agent_runs"("id") ON DELETE SET NULL,
  "provider_interaction_id" text,
  "model_id" text NOT NULL,
  "trigger_source" text NOT NULL,
  "input_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "human_feedback" text,
  "final_output" jsonb,
  "error_summary" jsonb,
  "started_at" timestamptz,
  "completed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_agent_runs_campaign_phase_status" ON "agent_runs" ("campaign_id", "phase", "status");
CREATE INDEX IF NOT EXISTS "idx_agent_runs_submission_iter" ON "agent_runs" ("submission_id", "iteration" DESC);
CREATE INDEX IF NOT EXISTS "idx_agent_runs_parent" ON "agent_runs" ("parent_run_id") WHERE "parent_run_id" IS NOT NULL;

-- === 6. tool_call_logs ===
CREATE TABLE IF NOT EXISTS "tool_call_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "agent_run_id" uuid NOT NULL REFERENCES "agent_runs"("id") ON DELETE RESTRICT,
  "sequence_no" integer NOT NULL CHECK ("sequence_no" >= 1),
  "tool_name" "tool_name" NOT NULL,
  "tier" "tool_tier" NOT NULL,
  "execution_status" "tool_execution_status" NOT NULL,
  "args" jsonb NOT NULL,
  "args_sha256" char(64) NOT NULL,
  "result" jsonb,
  "policy_reason" text,
  "latency_ms" integer CHECK ("latency_ms" IS NULL OR "latency_ms" >= 0),
  "error_code" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tool_call_logs_run_seq" ON "tool_call_logs" ("agent_run_id", "sequence_no");
CREATE INDEX IF NOT EXISTS "idx_tool_call_logs_tool_status" ON "tool_call_logs" ("tool_name", "execution_status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_tool_call_logs_tier_status" ON "tool_call_logs" ("tier", "execution_status");

-- === 7. approval_requests ===
CREATE TABLE IF NOT EXISTS "approval_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "agent_run_id" uuid NOT NULL REFERENCES "agent_runs"("id") ON DELETE RESTRICT,
  "tool_call_log_id" uuid NOT NULL UNIQUE REFERENCES "tool_call_logs"("id") ON DELETE RESTRICT,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "submission_id" uuid REFERENCES "submissions"("id") ON DELETE SET NULL,
  "creator_id" uuid REFERENCES "creators"("id") ON DELETE SET NULL,
  "payout_batch_id" uuid REFERENCES "payout_batches"("id") ON DELETE SET NULL,
  "gate_type" "hitl_gate_type" NOT NULL,
  "tool_name" "tool_name" NOT NULL,
  "proposed_args" jsonb NOT NULL,
  "proposed_args_sha256" char(64) NOT NULL,
  "risk_summary" text NOT NULL,
  "policy_snapshot" jsonb NOT NULL,
  "status" "approval_status" NOT NULL DEFAULT 'WAITING_HUMAN_APPROVAL',
  "decision" "approval_decision",
  "decided_by" text,
  "decision_note" text,
  "decided_at" timestamptz,
  "executed_at" timestamptz,
  "execution_result" jsonb,
  "version" integer NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_approval_requests_pending" ON "approval_requests" ("status", "created_at" ASC) WHERE "status" = 'WAITING_HUMAN_APPROVAL';
CREATE INDEX IF NOT EXISTS "idx_approval_requests_campaign_status" ON "approval_requests" ("campaign_id", "status");
CREATE INDEX IF NOT EXISTS "idx_approval_requests_run" ON "approval_requests" ("agent_run_id");

-- === 8. brand_exceptions ===
CREATE TABLE IF NOT EXISTS "brand_exceptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "source_approval_id" uuid REFERENCES "approval_requests"("id") ON DELETE SET NULL,
  "rule_code" text NOT NULL,
  "exception_pattern" text NOT NULL,
  "scope" "exception_scope" NOT NULL DEFAULT 'CAMPAIGN',
  "rationale" text NOT NULL,
  "approved_by" text NOT NULL,
  "is_active" boolean NOT NULL DEFAULT true,
  "expires_at" timestamptz,
  "revoked_at" timestamptz,
  "revoked_reason" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_brand_exceptions_active_lookup" ON "brand_exceptions" ("campaign_id", "rule_code") WHERE "is_active" = true;

-- === 9. audit_logs (Append-Only Immutable Ledger) ===
CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "seq_id" bigserial NOT NULL UNIQUE,
  "campaign_id" uuid REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "agent_run_id" uuid,
  "actor_type" "audit_actor_type" NOT NULL,
  "actor_id" text NOT NULL,
  "event_type" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" uuid NOT NULL,
  "request_id" text,
  "payload_before" jsonb,
  "payload_after" jsonb,
  "prev_hash" char(64),
  "entry_hash" char(64) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_audit_logs_entity_seq" ON "audit_logs" ("entity_type", "entity_id", "seq_id" DESC);
CREATE INDEX IF NOT EXISTS "idx_audit_logs_campaign_seq" ON "audit_logs" ("campaign_id", "seq_id" DESC);
CREATE INDEX IF NOT EXISTS "idx_audit_logs_event_created" ON "audit_logs" ("event_type", "created_at" DESC);

-- Enforce append-only immutability on audit_logs at the database level
CREATE OR REPLACE FUNCTION "prevent_audit_logs_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % operations are forbidden', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS "trg_audit_logs_no_update_delete" ON "audit_logs";
CREATE TRIGGER "trg_audit_logs_no_update_delete"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION "prevent_audit_logs_mutation"();

DROP TRIGGER IF EXISTS "trg_audit_logs_no_truncate" ON "audit_logs";
CREATE TRIGGER "trg_audit_logs_no_truncate"
  BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT
  EXECUTE FUNCTION "prevent_audit_logs_mutation"();

-- Enable & force Row Level Security and revoke direct client privileges (server backend accesses via privileged service role)
ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "creators" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "submissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payout_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "agent_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tool_call_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "approval_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "brand_exceptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "campaigns" FORCE ROW LEVEL SECURITY;
ALTER TABLE "creators" FORCE ROW LEVEL SECURITY;
ALTER TABLE "submissions" FORCE ROW LEVEL SECURITY;
ALTER TABLE "payout_batches" FORCE ROW LEVEL SECURITY;
ALTER TABLE "agent_runs" FORCE ROW LEVEL SECURITY;
ALTER TABLE "tool_call_logs" FORCE ROW LEVEL SECURITY;
ALTER TABLE "approval_requests" FORCE ROW LEVEL SECURITY;
ALTER TABLE "brand_exceptions" FORCE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  "campaigns",
  "creators",
  "submissions",
  "payout_batches",
  "agent_runs",
  "tool_call_logs",
  "approval_requests",
  "brand_exceptions",
  "audit_logs"
FROM PUBLIC;

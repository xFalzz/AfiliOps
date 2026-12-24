import { pgEnum } from 'drizzle-orm/pg-core';

export const campaignStatusEnum = pgEnum('campaign_status', [
  'draft',
  'active',
  'paused',
  'completed',
  'archived',
]);

export const creatorPlatformEnum = pgEnum('creator_platform', [
  'tiktok_shop',
  'shopee_video',
  'instagram_reels',
]);

export const creatorRiskTierEnum = pgEnum('creator_risk_tier', [
  'low',
  'medium',
  'high_risk',
]);

export const submissionStatusEnum = pgEnum('submission_status', [
  'PENDING_AUDIT',
  'AUDITING',
  'APPROVED_TO_PUBLISH',
  'NEEDS_REVISION',
  'WAITING_HUMAN_APPROVAL',
  'REJECTED',
  'OVERRIDDEN_APPROVED',
]);

export const agentPhaseEnum = pgEnum('agent_phase', [
  'PHASE_A_COMPLIANCE',
  'PHASE_B_PAYOUT',
]);

export const agentRunStatusEnum = pgEnum('agent_run_status', [
  'QUEUED',
  'RUNNING',
  'WAITING_HUMAN_APPROVAL',
  'REPLANNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'ROLLED_BACK',
]);

export const toolTierEnum = pgEnum('tool_tier', ['TIER_1', 'TIER_2', 'TIER_3']);

export const toolNameEnum = pgEnum('tool_name', [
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
  'release_payout_settlement',
]);

export const toolExecutionStatusEnum = pgEnum('tool_execution_status', [
  'AUTO_EXECUTED',
  'AUTO_DRAFTED',
  'INTERCEPTED_HITL',
  'APPROVED_EXECUTED',
  'REJECTED_BY_HUMAN',
  'FAILED',
]);

export const hitlGateTypeEnum = pgEnum('hitl_gate_type', [
  'TIER_3_HARD_GATE',
  'POLICY_SLIDER_THRESHOLD',
  'ANOMALY_HOLD',
]);

export const approvalStatusEnum = pgEnum('approval_status', [
  'WAITING_HUMAN_APPROVAL',
  'APPROVED',
  'OVERRIDDEN_WITH_EXCEPTION',
  'REJECTED_REPLAN',
  'EXPIRED',
  'ROLLED_BACK',
]);

export const approvalDecisionEnum = pgEnum('approval_decision', [
  'APPROVE',
  'OVERRIDE_ADD_EXCEPTION',
  'REJECT_WITH_FEEDBACK',
]);

export const exceptionScopeEnum = pgEnum('exception_scope', [
  'CAMPAIGN',
  'GLOBAL_NICHE',
]);

export const payoutStatusEnum = pgEnum('payout_status', [
  'CALCULATED',
  'AUTO_QUEUE_READY',
  'WAITING_HUMAN_APPROVAL',
  'RELEASED',
  'HELD_ANOMALY',
  'ROLLED_BACK',
]);

export const auditActorTypeEnum = pgEnum('audit_actor_type', [
  'SYSTEM',
  'AGENT',
  'HUMAN',
  'POLICY_GATE',
]);

export type SourceEngine = 'direct_upload' | 'luna_companion';
export type CampaignStatus = (typeof campaignStatusEnum.enumValues)[number];
export type CreatorPlatform = (typeof creatorPlatformEnum.enumValues)[number];
export type CreatorRiskTier = (typeof creatorRiskTierEnum.enumValues)[number];
export type SubmissionStatus = (typeof submissionStatusEnum.enumValues)[number];
export type AgentPhase = (typeof agentPhaseEnum.enumValues)[number];
export type AgentRunStatus = (typeof agentRunStatusEnum.enumValues)[number];
export type ToolTier = (typeof toolTierEnum.enumValues)[number];
export type ToolName = (typeof toolNameEnum.enumValues)[number];
export type ToolExecutionStatus = (typeof toolExecutionStatusEnum.enumValues)[number];
export type HitlGateType = (typeof hitlGateTypeEnum.enumValues)[number];
export type ApprovalStatus = (typeof approvalStatusEnum.enumValues)[number];
export type ApprovalDecision = (typeof approvalDecisionEnum.enumValues)[number];
export type ExceptionScope = (typeof exceptionScopeEnum.enumValues)[number];
export type PayoutStatus = (typeof payoutStatusEnum.enumValues)[number];
export type AuditActorType = (typeof auditActorTypeEnum.enumValues)[number];

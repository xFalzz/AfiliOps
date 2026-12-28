import type { SocialAccountEntry } from "@/lib/social-platforms";

export type RulebookPresetId = "skincare_anti_overclaim" | "fnb_health" | "fashion_local";

export type BrandRole = "owner" | "admin" | "kreator";

export type BrandMembershipStatus = "active" | "suspended";

export type CampaignApplicationStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface BrandRecord {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly niche: string;
  readonly createdBy: string | null;
  readonly createdAt: string;
}

export interface BrandMembershipRecord {
  readonly id: string;
  readonly brandId: string;
  readonly brandName: string;
  readonly brandSlug: string;
  readonly brandNiche: string;
  readonly userId: string;
  readonly role: BrandRole;
  readonly status: BrandMembershipStatus;
  readonly createdAt: string;
}

export interface BrandInviteRecord {
  readonly id: string;
  readonly brandId: string;
  readonly code: string;
  readonly targetRole: "admin" | "kreator";
  readonly isActive: boolean;
  readonly maxUses: number | null;
  readonly usedCount: number;
  readonly expiresAt: string | null;
  readonly createdAt: string;
}

export interface CampaignApplicationRecord {
  readonly id: string;
  readonly brandId: string;
  readonly brandName: string;
  readonly campaignId: string;
  readonly campaignName: string;
  readonly campaignNiche: string;
  readonly userId: string;
  readonly applicantName: string;
  readonly applicantEmail: string;
  readonly creatorHandle: string;
  readonly socialAccounts: readonly SocialAccountEntry[];
  readonly pitchNote: string;
  readonly status: CampaignApplicationStatus;
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly createdAt: string;
}

export type ToolTier = "TIER_1" | "TIER_2" | "TIER_3";

export type ToolName =
  | "inspect_creator_submission"
  | "get_campaign_rulebook_and_exceptions"
  | "evaluate_compliance_rules"
  | "get_creator_performance_history"
  | "parse_and_clean_affiliate_csv"
  | "detect_payout_anomalies"
  | "calculate_deterministic_payouts"
  | "draft_timestamped_revision"
  | "dispatch_revision_or_rejection"
  | "flag_creator_high_risk"
  | "release_payout_settlement";

export type ViolationSeverity = "CRITICAL" | "WARNING" | "INFO";

export type SubmissionStatus =
  | "PENDING_AUDIT"
  | "APPROVED_TO_PUBLISH"
  | "OVERRIDDEN_APPROVED"
  | "WAITING_HUMAN_APPROVAL"
  | "REVISION_REQUESTED";

export type PayoutStatus =
  | "AUTO_QUEUE_READY"
  | "WAITING_HUMAN_APPROVAL"
  | "HELD_ANOMALY"
  | "SETTLED";

export type ApprovalStatus =
  | "WAITING_HUMAN_APPROVAL"
  | "APPROVED"
  | "OVERRIDDEN"
  | "ROLLED_BACK";

export interface AutonomyPolicy {
  readonly minAutoApproveScore: number;
  readonly maxAutoQueuePayoutIdr: number;
  readonly maxReturnRatePct: number;
  readonly requireApprovedPhaseAForPayout: boolean;
}

export interface StoryboardFrame {
  readonly startSec: number;
  readonly endSec: number;
  readonly scene: string;
  readonly visual: string;
  readonly spoken: string;
  readonly severity: "safe" | "hitl" | "crit";
}

export interface SubmissionViolation {
  readonly id: string;
  readonly timestampSec: number;
  readonly timestampLabel: string;
  readonly suggestedCutRange: string;
  readonly severity: ViolationSeverity;
  readonly category: string;
  readonly ruleCode: string;
  readonly violationQuote: string;
  readonly reason: string;
  readonly detectionSource: "deterministic_rulebook" | "semantic_ai" | "mandatory_checklist";
  readonly channel: "audio" | "visual" | "on_screen_text" | "caption";
  readonly safeSubtitleReplacement: string;
  readonly lunaToolHint: string;
}

export interface CutFixOperation {
  readonly op: "MUTE_AUDIO_RANGE" | "TRIM_CLIP_RANGE" | "ADD_OVERLAY_CAPTION" | "UPDATE_CAPTION";
  readonly startSec: number;
  readonly endSec: number;
  readonly reason: string;
  readonly replacementText?: string;
}

export interface CutFixDirective {
  readonly directiveId: string;
  readonly sourceRunId: string;
  readonly approvedByHuman: boolean;
  readonly lunaStudioUrl: string | null;
  readonly operations: readonly CutFixOperation[];
}

export interface InspectionSegment {
  readonly timestampSec: number;
  readonly timestampLabel: string;
  readonly channel: "audio" | "visual" | "on_screen_text" | "caption";
  readonly text: string;
}

export interface InspectionArtifact {
  readonly transcript: string;
  readonly onScreenTexts: readonly string[];
  readonly visualObservations: readonly string[];
  readonly analysisEngine: "gemini-interactions" | "sandbox-deterministic";
  readonly modelId: string;
  readonly inspectedAt: string;
  readonly durationMs: number;
  readonly segments: readonly InspectionSegment[];
}

export interface CampaignRecord {
  readonly id: string;
  readonly brandId?: string;
  readonly brandName?: string;
  readonly slug: string;
  readonly name: string;
  readonly niche: string;
  readonly isPublic?: boolean;
  rulebookPreset: RulebookPresetId;
  autonomyPolicy: AutonomyPolicy;
  readonly createdAt: string;
}

export interface CreatorRecord {
  readonly id: string;
  readonly brandId?: string;
  readonly userId?: string | null;
  readonly handle: string;
  readonly displayName: string;
  readonly initials: string;
  readonly tier: string;
  readonly platform: string;
  readonly socialAccounts: readonly SocialAccountEntry[];
  readonly defaultBaseFeeIdr: bigint;
  readonly defaultCommissionBps: number;
}

export interface SubmissionRecord {
  readonly id: string;
  readonly brandId?: string;
  readonly brandName?: string;
  readonly campaignId: string;
  readonly creatorId: string;
  readonly creatorHandle: string;
  readonly parentSubmissionId: string | null;
  readonly version: number;
  readonly sourceEngine: "direct_upload" | "luna_companion" | "demo_sample";
  readonly sampleKey?: string;
  readonly caption: string;
  readonly durationSec: number;
  readonly storagePath: string;
  readonly videoMimeType?: string | null;
  readonly fileSizeBytes?: number | null;
  readonly videoSignedUrl?: string | null;
  readonly frames: readonly StoryboardFrame[];
  status: SubmissionStatus;
  complianceScore: number | null;
  violations: readonly SubmissionViolation[];
  inspectionArtifact: InspectionArtifact | null;
  readonly createdAt: string;
}

export interface ToolCallTraceEntry {
  readonly id: string;
  readonly agentRunId: string;
  readonly sequenceNo: number;
  readonly toolName: ToolName;
  readonly tier: ToolTier;
  readonly executionStatus: "AUTO_EXECUTED" | "AUTO_DRAFTED" | "INTERCEPTED_HITL";
  readonly args: Readonly<Record<string, unknown>>;
  readonly argsSha256: string;
  readonly summary: string;
  readonly latencyMs: number;
  readonly createdAt: string;
}

export interface AgentRunRecord {
  readonly id: string;
  readonly campaignId: string;
  readonly submissionId: string | null;
  readonly creatorId: string | null;
  readonly phase: "PHASE_A_COMPLIANCE" | "PHASE_B_PAYOUT" | "DASHBOARD_INSIGHTS";
  status: "RUNNING" | "WAITING_HUMAN_APPROVAL" | "COMPLETED" | "FAILED";
  iteration: number;
  geminiInteractionId: string | null;
  readonly modelId: string;
  readonly triggerSource: string;
  readonly humanFeedback: string | null;
  readonly toolCalls: ToolCallTraceEntry[];
  readonly createdAt: string;
}

export interface ApprovalRequestRecord {
  readonly id: string;
  readonly agentRunId: string;
  readonly campaignId: string;
  readonly submissionId: string | null;
  readonly creatorId: string | null;
  readonly creatorHandle: string;
  readonly payoutBatchId: string | null;
  readonly type: "CONTENT" | "PAYOUT";
  readonly gateType: "TIER_3_HARD_GATE" | "POLICY_THRESHOLD_GATE" | "ANOMALY_HOLD_GATE";
  readonly toolName: ToolName;
  idempotencyKey: string;
  iteration: number;
  status: ApprovalStatus;
  title: string;
  riskSummary: string;
  evidenceSummary: string;
  beforeLabel: string;
  afterLabel: string;
  draftMessage: string;
  cutFixDirective: CutFixDirective | null;
  proposedArgs: Readonly<Record<string, unknown>>;
  proposedArgsSha256: string;
  decidedBy: string | null;
  decidedAt: string | null;
  readonly createdAt: string;
}

export interface BrandExceptionRecord {
  readonly id: string;
  readonly campaignId: string;
  readonly ruleCode: string;
  readonly exceptionPattern: string;
  readonly rationale: string;
  readonly approvedBy: string;
  isActive: boolean;
  readonly createdAt: string;
}

export interface PayoutAnomaly {
  readonly code: "RETURN_SPIKE" | "POSTAL_BURST" | "UNAPPROVED_PHASE_A" | "DUPLICATE_ORDERS";
  readonly severity: "CRITICAL" | "WARNING";
  readonly message: string;
}

export interface PayoutOrderStats {
  readonly totalRawRows: number;
  readonly validCompletedCount: number;
  readonly cancelledCount: number;
  readonly returnedCount: number;
  readonly duplicateCount: number;
  readonly returnRatePct: number;
}

export interface PayoutBatchRecord {
  readonly id: string;
  readonly brandId?: string;
  readonly brandName?: string;
  readonly campaignId: string;
  readonly creatorId: string;
  readonly creatorHandle: string;
  readonly creatorInitials: string;
  readonly creatorTier: string;
  readonly period: string;
  readonly idempotencyKey: string;
  readonly baseFeeIdr: bigint;
  readonly grossSalesIdr: bigint;
  readonly validCommissionIdr: bigint;
  readonly bonusIdr: bigint;
  readonly returnDeductionIdr: bigint;
  readonly carryForwardDebtIdr: bigint;
  readonly netPayoutIdr: bigint;
  readonly preventedLeakageIdr: bigint;
  readonly commissionBpsApplied: number;
  readonly orderStats: PayoutOrderStats;
  anomalies: readonly PayoutAnomaly[];
  phaseACleared: boolean;
  status: PayoutStatus;
  readonly createdAt: string;
}

export interface AuditLogRecord {
  readonly id: string;
  readonly campaignId: string;
  readonly agentRunId: string | null;
  readonly actorType: "AGENT_TIER_1" | "POLICY_GATE" | "HUMAN_HITL" | "ROLLBACK";
  readonly actorId: string;
  readonly eventType: string;
  readonly summary: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly reversible: boolean;
  rolledBack: boolean;
  readonly createdAt: string;
}

export interface AiDashboardSummary {
  readonly generatedAt: string;
  readonly analysisEngine: "gemini-interactions" | "sandbox-deterministic";
  readonly modelId: string;
  readonly executiveHeadline: string;
  readonly overallHealthStatus: "HEALTHY" | "ATTENTION_REQUIRED" | "HIGH_RISK";
  readonly metrics: {
    readonly totalCampaigns: number;
    readonly totalSubmissions: number;
    readonly avgComplianceScore: number;
    readonly pendingHitlCount: number;
    readonly totalValidOrders: number;
    readonly totalDroppedOrders: number;
    readonly totalNetPayoutIdr: string;
    readonly totalPreventedLeakageIdr: string;
    readonly activeExceptionsCount: number;
    readonly auditLogEntriesCount: number;
  };
  readonly topRisks: readonly {
    readonly severity: "CRITICAL" | "WARNING" | "INFO";
    readonly title: string;
    readonly detail: string;
    readonly targetRoute: "compliance" | "payouts" | "approvals" | "policies";
  }[];
  readonly priorityActions: readonly {
    readonly actionTitle: string;
    readonly rationale: string;
    readonly impactLabel: string;
    readonly targetRoute: "compliance" | "payouts" | "approvals" | "policies";
  }[];
  readonly creatorBreakdown: readonly {
    readonly handle: string;
    readonly complianceScore: number | null;
    readonly contentStatus: SubmissionStatus;
    readonly payoutStatus: PayoutStatus | "NONE";
    readonly netPayoutIdr: string;
    readonly returnRatePct: number;
  }[];
}

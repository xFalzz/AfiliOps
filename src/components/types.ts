import type {
  AgentRunRecord,
  AiDashboardSummary,
  ApprovalRequestRecord,
  AuditLogRecord,
  BrandExceptionRecord,
  CampaignRecord,
  CutFixDirective,
  PayoutAnomaly,
  PayoutOrderStats,
  PayoutStatus,
  SubmissionRecord,
} from "@/db/types";
import type { CompanionStatusResponse } from "@/services/be-bridge";

export type WorkspaceTab = "overview" | "compliance" | "payouts" | "approvals" | "policies";

export interface SerializedPayoutBatch {
  readonly id: string;
  readonly campaignId: string;
  readonly creatorId: string;
  readonly creatorHandle: string;
  readonly creatorInitials: string;
  readonly creatorTier: string;
  readonly period: string;
  readonly idempotencyKey: string;
  readonly baseFeeIdr: string;
  readonly grossSalesIdr: string;
  readonly validCommissionIdr: string;
  readonly bonusIdr: string;
  readonly returnDeductionIdr: string;
  readonly carryForwardDebtIdr: string;
  readonly netPayoutIdr: string;
  readonly preventedLeakageIdr: string;
  readonly commissionBpsApplied: number;
  readonly orderStats: PayoutOrderStats;
  readonly anomalies: readonly PayoutAnomaly[];
  readonly phaseACleared: boolean;
  readonly status: PayoutStatus;
  readonly createdAt: string;
}

export interface PayoutSummaryDto {
  readonly totalOrders: number;
  readonly totalValidOrders: number;
  readonly totalDroppedOrders: number;
  readonly directReturnDeductionsIdr: string;
  readonly heldEscrowIdr: string;
  readonly totalPreventedLeakageIdr: string;
  readonly totalNetPayoutIdr: string;
}

export interface RulebookSummaryDto {
  readonly presetId: CampaignRecord["rulebookPreset"];
  readonly name: string;
  readonly briefSummary: string;
  readonly rulesCount: number;
  readonly mandatoryChecksCount: number;
}

export interface RevisionGuideDto {
  readonly submissionId: string;
  readonly creatorHandle: string;
  readonly version: number;
  readonly complianceScore: number | null;
  readonly companionMode: "local-companion" | "cloud-sandbox";
  readonly lunaStudioUrl: string | null;
  readonly summary: string;
  readonly actionItems: readonly {
    readonly timestamp: string;
    readonly suggestedCutRange: string;
    readonly severity: string;
    readonly violationQuote: string;
    readonly lunaToolRecommendation: string;
    readonly safeSubtitleReplacement: string;
  }[];
  readonly cutFixDirective: CutFixDirective;
}

export interface SystemRuntimeStatus {
  readonly aiProvider: "gemini" | "sandbox";
  readonly model: string;
  readonly liteModel: string;
  readonly databaseMode: "postgresql-drizzle" | "sandbox-in-memory";
}

export interface DashboardBootstrapState {
  readonly campaign: CampaignRecord | null;
  readonly rulebooks: readonly RulebookSummaryDto[];
  readonly summary: AiDashboardSummary | null;
  readonly companion: CompanionStatusResponse | null;
  readonly submissions: readonly SubmissionRecord[];
  readonly batches: readonly SerializedPayoutBatch[];
  readonly payoutSummary: PayoutSummaryDto | null;
  readonly approvals: readonly ApprovalRequestRecord[];
  readonly exceptions: readonly BrandExceptionRecord[];
  readonly auditLogs: readonly AuditLogRecord[];
  readonly latestRun: AgentRunRecord | null;
  readonly systemStatus: SystemRuntimeStatus;
}

export function formatRp(raw: string | number): string {
  const n = typeof raw === "number" ? raw : Number(raw || "0");
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

export function formatRpCompact(raw: string | number): string {
  const n = typeof raw === "number" ? raw : Number(raw || "0");
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(2)} jt`;
  if (n >= 1_000) return `Rp ${Math.round(n / 1_000)} rb`;
  return `Rp ${Math.round(n)}`;
}

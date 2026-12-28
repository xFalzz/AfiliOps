import type {
  AgentRunRecord,
  AiDashboardSummary,
  ApprovalRequestRecord,
  AuditLogRecord,
  BrandExceptionRecord,
  BrandMembershipRecord,
  BrandRecord,
  BrandRole,
  CampaignRecord,
  CutFixDirective,
  PayoutAnomaly,
  PayoutOrderStats,
  PayoutStatus,
  SubmissionRecord,
} from "@/db/types";
import type { AppRole } from "@/lib/roles";
import type {
  NotificationPreferences,
  PayoutAccountInfo,
} from "@/lib/profile-settings";
import type { SocialAccountEntry } from "@/lib/social-platforms";
import type { CompanionStatusResponse } from "@/services/be-bridge";

export type WorkspaceTab =
  | "overview"
  | "compliance"
  | "creators"
  | "payouts"
  | "approvals"
  | "policies"
  | "team"
  | "audit"
  | "profile";

export interface AuthUserDto {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: AppRole;
  readonly profileRole?: AppRole;
  readonly isPlatformDeveloper?: boolean;
  readonly creatorHandle: string | null;
  readonly socialAccounts?: readonly SocialAccountEntry[];
  readonly phone?: string | null;
  readonly bio?: string;
  readonly avatarUrl?: string | null;
  readonly payoutAccount?: PayoutAccountInfo | null;
  readonly notificationPreferences?: NotificationPreferences;
  readonly timezone?: string;
  readonly createdAt?: string;
  readonly lastSignInAt?: string | null;
  readonly emailConfirmedAt?: string | null;
  readonly memberships?: readonly BrandMembershipRecord[];
  readonly activeBrand?: BrandRecord | null;
  readonly activeBrandRole?: BrandRole | null;
  readonly availableBrands?: readonly BrandRecord[];
  readonly recommendedRedirect?: string;
}

export interface SerializedCreatorDto {
  readonly id: string;
  readonly brandId?: string;
  readonly handle: string;
  readonly displayName: string;
  readonly initials: string;
  readonly tier: string;
  readonly platform: string;
  readonly socialAccounts: readonly SocialAccountEntry[];
  readonly defaultBaseFeeIdr: string;
  readonly defaultCommissionBps: number;
}

export interface SerializedPayoutBatch {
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

export interface DashboardBootstrapState {
  readonly activeBrand: BrandRecord | null;
  readonly campaigns: readonly CampaignRecord[];
  readonly activeCampaign: CampaignRecord | null;
  readonly creators: readonly SerializedCreatorDto[];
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
}

export function formatRp(raw: string | number): string {
  const n = typeof raw === "number" ? raw : Number(raw || "0");
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

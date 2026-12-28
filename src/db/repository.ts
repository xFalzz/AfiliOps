import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { getPostgresDb, type AfiliOpsDb } from "./client";
import {
  agentRuns,
  approvalRequests,
  auditLogs,
  brandExceptions,
  campaigns,
  creators,
  payoutBatches,
  submissions,
  toolCallLogs,
} from "./schema";
import type {
  AgentRunRecord,
  ApprovalRequestRecord,
  ApprovalStatus,
  AuditLogRecord,
  AutonomyPolicy,
  BrandExceptionRecord,
  CampaignRecord,
  CreatorRecord,
  CutFixDirective,
  InspectionArtifact,
  PayoutAnomaly,
  PayoutBatchRecord,
  PayoutOrderStats,
  PayoutStatus,
  RulebookPresetId,
  StoryboardFrame,
  SubmissionRecord,
  SubmissionStatus,
  SubmissionViolation,
  ToolCallTraceEntry,
  ToolName,
  ToolTier,
} from "./types";
import { ApiError } from "@/lib/errors";
import {
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
  type SocialAccountEntry,
} from "@/lib/social-platforms";
import { getRulebookPreset } from "@/services/compliance/rulebooks";

export const DEFAULT_REALTIME_POLICY: AutonomyPolicy = {
  minAutoApproveScore: 90,
  maxAutoQueuePayoutIdr: 500_000,
  maxReturnRatePct: 20,
  requireApprovedPhaseAForPayout: true,
};

export type RollbackPayload =
  | {
      readonly kind: "policy_update";
      readonly campaignId: string;
      readonly prevPolicy: AutonomyPolicy;
      readonly prevPreset: RulebookPresetId;
      readonly prevIsPublic?: boolean;
    }
  | {
      readonly kind: "exception_added";
      readonly exceptionId: string;
    }
  | {
      readonly kind: "exception_revoked";
      readonly exceptionId: string;
    }
  | {
      readonly kind: "approval_approved";
      readonly approvalId: string;
      readonly prevApprovalStatus: ApprovalStatus;
      readonly submissionId: string | null;
      readonly prevSubStatus: SubmissionStatus | null;
      readonly payoutBatchId: string | null;
      readonly prevBatchStatus: PayoutStatus | null;
    }
  | {
      readonly kind: "approval_overridden";
      readonly approvalId: string;
      readonly prevApprovalStatus: ApprovalStatus;
      readonly createdExceptionId: string;
      readonly submissionId: string | null;
      readonly prevSubStatus: SubmissionStatus | null;
      readonly prevSubScore: number | null;
      readonly payoutBatchId: string | null;
      readonly prevBatchStatus: PayoutStatus | null;
    };

function mapCampaign(row: typeof campaigns.$inferSelect): CampaignRecord {
  return {
    id: row.id,
    brandId: row.brandId,
    slug: row.slug,
    name: row.name,
    niche: row.niche,
    isPublic: row.isPublic,
    rulebookPreset: row.rulebookPreset as RulebookPresetId,
    autonomyPolicy: row.autonomyPolicy as AutonomyPolicy,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapCreator(row: typeof creators.$inferSelect): CreatorRecord {
  return {
    id: row.id,
    brandId: row.brandId,
    userId: row.userId,
    handle: row.handle,
    displayName: row.displayName,
    initials: row.initials,
    tier: row.tier,
    platform: row.platform,
    socialAccounts: resolveSocialAccountsWithFallback(
      row.socialAccounts,
      row.platform,
      row.handle,
    ),
    defaultBaseFeeIdr: BigInt(row.defaultBaseFeeIdr ?? 0),
    defaultCommissionBps: row.defaultCommissionBps,
  };
}

function mapSubmission(
  row: typeof submissions.$inferSelect,
  creatorHandle: string,
): SubmissionRecord {
  return {
    id: row.id,
    brandId: row.brandId,
    campaignId: row.campaignId,
    creatorId: row.creatorId,
    creatorHandle,
    parentSubmissionId: row.parentSubmissionId,
    version: row.version,
    sourceEngine: row.sourceEngine as SubmissionRecord["sourceEngine"],
    caption: row.caption,
    durationSec: row.durationSec,
    storagePath: row.storagePath,
    videoMimeType: row.videoMimeType,
    fileSizeBytes: row.fileSizeBytes,
    frames: Array.isArray(row.frames) ? (row.frames as StoryboardFrame[]) : [],
    status: row.status as SubmissionStatus,
    complianceScore: row.complianceScore,
    violations: Array.isArray(row.violations) ? (row.violations as SubmissionViolation[]) : [],
    inspectionArtifact: (row.inspectionArtifact as InspectionArtifact | null) ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapToolCall(row: typeof toolCallLogs.$inferSelect): ToolCallTraceEntry {
  return {
    id: row.id,
    agentRunId: row.agentRunId,
    sequenceNo: row.sequenceNo,
    toolName: row.toolName as ToolName,
    tier: row.tier as ToolTier,
    executionStatus: row.executionStatus as ToolCallTraceEntry["executionStatus"],
    args: (row.args as Record<string, unknown>) ?? {},
    argsSha256: row.argsSha256,
    summary: row.summary || row.policyReason || "",
    latencyMs: row.latencyMs,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapAgentRun(
  row: typeof agentRuns.$inferSelect,
  calls: ToolCallTraceEntry[],
): AgentRunRecord {
  return {
    id: row.id,
    campaignId: row.campaignId,
    submissionId: row.submissionId,
    creatorId: row.creatorId,
    phase: row.phase as AgentRunRecord["phase"],
    status: row.status as AgentRunRecord["status"],
    iteration: row.iteration,
    geminiInteractionId: row.geminiInteractionId,
    modelId: row.modelId,
    triggerSource: row.triggerSource,
    humanFeedback: row.humanFeedback,
    toolCalls: calls,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapApproval(
  row: typeof approvalRequests.$inferSelect,
  creatorHandle: string,
): ApprovalRequestRecord {
  return {
    id: row.id,
    agentRunId: row.agentRunId,
    campaignId: row.campaignId,
    submissionId: row.submissionId,
    creatorId: row.creatorId,
    creatorHandle,
    payoutBatchId: row.payoutBatchId,
    type: row.type as ApprovalRequestRecord["type"],
    gateType: row.gateType as ApprovalRequestRecord["gateType"],
    toolName: row.toolName as ToolName,
    idempotencyKey: row.idempotencyKey,
    iteration: row.iteration,
    status: row.status as ApprovalStatus,
    title: row.title || `${row.toolName} (${creatorHandle})`,
    riskSummary: row.riskSummary,
    evidenceSummary: row.evidenceSummary,
    beforeLabel: row.beforeLabel,
    afterLabel: row.afterLabel,
    draftMessage: row.draftMessage,
    cutFixDirective: (row.cutFixDirective as CutFixDirective | null) ?? null,
    proposedArgs: (row.proposedArgs as Record<string, unknown>) ?? {},
    proposedArgsSha256: row.proposedArgsSha256,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapException(row: typeof brandExceptions.$inferSelect): BrandExceptionRecord {
  return {
    id: row.id,
    campaignId: row.campaignId,
    ruleCode: row.ruleCode,
    exceptionPattern: row.exceptionPattern,
    rationale: row.rationale,
    approvedBy: row.approvedBy,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapPayoutBatch(
  row: typeof payoutBatches.$inferSelect,
  creator: { handle: string; initials: string; tier: string },
): PayoutBatchRecord {
  return {
    id: row.id,
    brandId: row.brandId,
    campaignId: row.campaignId,
    creatorId: row.creatorId,
    creatorHandle: creator.handle,
    creatorInitials: creator.initials,
    creatorTier: creator.tier,
    period: row.period,
    idempotencyKey: row.idempotencyKey,
    baseFeeIdr: BigInt(row.baseFeeIdr ?? 0),
    grossSalesIdr: BigInt(row.grossSalesIdr ?? 0),
    validCommissionIdr: BigInt(row.validCommissionIdr ?? 0),
    bonusIdr: BigInt(row.bonusIdr ?? 0),
    returnDeductionIdr: BigInt(row.returnDeductionIdr ?? 0),
    carryForwardDebtIdr: BigInt(row.carryForwardDebtIdr ?? 0),
    netPayoutIdr: BigInt(row.netPayoutIdr ?? 0),
    preventedLeakageIdr: BigInt(row.preventedLeakageIdr ?? 0),
    commissionBpsApplied: row.commissionBpsApplied,
    orderStats: row.orderStats as PayoutOrderStats,
    anomalies: Array.isArray(row.anomalies) ? (row.anomalies as PayoutAnomaly[]) : [],
    phaseACleared: row.phaseACleared,
    status: row.status as PayoutStatus,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapAuditLog(row: typeof auditLogs.$inferSelect): AuditLogRecord {
  return {
    id: row.id,
    campaignId: row.campaignId,
    agentRunId: row.agentRunId,
    actorType: row.actorType as AuditLogRecord["actorType"],
    actorId: row.actorId,
    eventType: row.eventType,
    summary: row.summary,
    entityType: row.entityType,
    entityId: row.entityId,
    reversible: row.reversible,
    rolledBack: row.rolledBack,
    createdAt: row.createdAt.toISOString(),
  };
}

function db(): AfiliOpsDb {
  return getPostgresDb();
}

export async function listCampaignsForBrand(brandId: string): Promise<CampaignRecord[]> {
  const rows = await db()
    .select()
    .from(campaigns)
    .where(eq(campaigns.brandId, brandId))
    .orderBy(desc(campaigns.createdAt));
  return rows.map(mapCampaign);
}

export async function getCampaignForBrand(
  brandId: string,
  campaignId: string,
): Promise<CampaignRecord | null> {
  const rows = await db()
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.brandId, brandId), eq(campaigns.id, campaignId)))
    .limit(1);
  return rows[0] ? mapCampaign(rows[0]) : null;
}

export async function getCampaignByIdUnscoped(campaignId: string): Promise<CampaignRecord | null> {
  const rows = await db()
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  return rows[0] ? mapCampaign(rows[0]) : null;
}

export async function requireCampaignForBrand(
  brandId: string,
  campaignId: string,
): Promise<CampaignRecord> {
  const campaign = await getCampaignForBrand(brandId, campaignId);
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", `Kampanye '${campaignId}' tidak ditemukan pada brand aktif.`);
  }
  return campaign;
}

export async function createCampaignForBrand(params: {
  readonly brandId: string;
  readonly ownerId: string;
  readonly name: string;
  readonly niche: string;
  readonly rulebookPreset: RulebookPresetId;
  readonly isPublic?: boolean;
  readonly actorLabel: string;
}): Promise<CampaignRecord> {
  const id = randomUUID();
  const baseSlug = params.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  const slug = `${baseSlug || "campaign"}-${id.slice(0, 6)}`;
  const preset = getRulebookPreset(params.rulebookPreset);

  const inserted = await db().transaction(async (tx) => {
    const [row] = await tx
      .insert(campaigns)
      .values({
        id,
        brandId: params.brandId,
        ownerId: params.ownerId,
        slug,
        name: params.name.trim(),
        niche: params.niche.trim(),
        isPublic: Boolean(params.isPublic),
        rulebookPreset: params.rulebookPreset,
        rulebookConfig: {
          presetId: preset.presetId,
          name: preset.name,
          briefSummary: preset.briefSummary,
        },
        autonomyPolicy: DEFAULT_REALTIME_POLICY,
      })
      .returning();

    await tx.insert(auditLogs).values({
      brandId: params.brandId,
      campaignId: row.id,
      agentRunId: null,
      actorType: "HUMAN_HITL",
      actorId: params.actorLabel,
      eventType: "campaign.created",
      summary: `Membuat kampanye baru '${row.name}' (${row.isPublic ? "Terbuka untuk Lamaran Publik" : "Privat Undangan"}) dengan standar ${params.rulebookPreset}.`,
      entityType: "campaign",
      entityId: row.id,
      reversible: false,
      rolledBack: false,
      payloadAfter: {
        name: row.name,
        niche: row.niche,
        isPublic: row.isPublic,
        rulebookPreset: row.rulebookPreset,
      },
    });

    return row;
  });

  return mapCampaign(inserted);
}

export async function listCreatorsForBrand(brandId: string): Promise<CreatorRecord[]> {
  const rows = await db()
    .select()
    .from(creators)
    .where(eq(creators.brandId, brandId))
    .orderBy(desc(creators.createdAt));
  return rows.map(mapCreator);
}

export async function findOrCreateCreatorForBrand(params: {
  readonly brandId: string;
  readonly ownerId: string;
  readonly userId?: string | null;
  readonly handle: string;
  readonly displayName?: string;
  readonly tier?: string;
  readonly platform?: string;
  readonly socialAccounts?: readonly SocialAccountEntry[];
  readonly defaultBaseFeeIdr?: bigint;
  readonly defaultCommissionBps?: number;
}): Promise<CreatorRecord> {
  const cleanSocials = sanitizeSocialAccounts(params.socialAccounts);
  const normalized =
    cleanSocials[0]?.handle ??
    (params.handle.trim().startsWith("@")
      ? params.handle.trim().toLowerCase()
      : `@${params.handle.trim().toLowerCase()}`);
  const resolvedPlatform = cleanSocials[0]?.platform ?? params.platform?.trim() ?? "tiktok_shop";
  const effectiveSocials = resolveSocialAccountsWithFallback(
    cleanSocials,
    resolvedPlatform,
    normalized,
  );

  const existing = await db()
    .select()
    .from(creators)
    .where(and(eq(creators.brandId, params.brandId), sql`lower(${creators.handle}) = ${normalized}`))
    .limit(1);

  if (existing[0]) {
    if (params.userId && !existing[0].userId) {
      await db()
        .update(creators)
        .set({ userId: params.userId })
        .where(and(eq(creators.brandId, params.brandId), eq(creators.id, existing[0].id)));
    }
    return mapCreator(existing[0]);
  }

  const cleanLabel = normalized.replace(/^@/, "");
  const displayName =
    params.displayName?.trim() ||
    cleanLabel
      .split(/[._-]+/)
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(" ") ||
    cleanLabel;
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("")
      .slice(0, 4) || "CR";

  const [created] = await db()
    .insert(creators)
    .values({
      brandId: params.brandId,
      ownerId: params.ownerId,
      userId: params.userId ?? null,
      handle: normalized,
      displayName,
      initials,
      tier: params.tier?.trim() || "Kreator Mikro",
      platform: resolvedPlatform,
      socialAccounts: effectiveSocials,
      defaultBaseFeeIdr: params.defaultBaseFeeIdr ?? 0n,
      defaultCommissionBps: params.defaultCommissionBps ?? 1000,
    })
    .returning();

  return mapCreator(created);
}

export async function createCreatorForBrand(params: {
  readonly brandId: string;
  readonly ownerId: string;
  readonly handle: string;
  readonly displayName: string;
  readonly tier: string;
  readonly platform: string;
  readonly socialAccounts?: readonly SocialAccountEntry[];
  readonly defaultBaseFeeIdr: bigint;
  readonly defaultCommissionBps: number;
}): Promise<CreatorRecord> {
  const cleanSocials = sanitizeSocialAccounts(params.socialAccounts);
  const normalized =
    cleanSocials[0]?.handle ??
    (params.handle.trim().startsWith("@")
      ? params.handle.trim().toLowerCase()
      : `@${params.handle.trim().toLowerCase()}`);

  const existing = await db()
    .select()
    .from(creators)
    .where(and(eq(creators.brandId, params.brandId), sql`lower(${creators.handle}) = ${normalized}`))
    .limit(1);

  if (existing[0]) {
    throw new ApiError(409, "CREATOR_EXISTS", `Kreator ${normalized} sudah terdaftar di brand ini.`);
  }

  return findOrCreateCreatorForBrand({
    brandId: params.brandId,
    ownerId: params.ownerId,
    handle: normalized,
    displayName: params.displayName,
    tier: params.tier,
    platform: cleanSocials[0]?.platform ?? params.platform,
    socialAccounts: cleanSocials,
    defaultBaseFeeIdr: params.defaultBaseFeeIdr,
    defaultCommissionBps: params.defaultCommissionBps,
  });
}

export async function updateCreatorForBrand(params: {
  readonly brandId: string;
  readonly creatorId: string;
  readonly displayName?: string;
  readonly tier?: string;
  readonly platform?: string;
  readonly socialAccounts?: readonly SocialAccountEntry[];
  readonly defaultBaseFeeIdr?: bigint;
  readonly defaultCommissionBps?: number;
}): Promise<CreatorRecord | null> {
  const existing = await db()
    .select()
    .from(creators)
    .where(and(eq(creators.brandId, params.brandId), eq(creators.id, params.creatorId)))
    .limit(1);

  if (!existing[0]) return null;

  const nextDisplayName = params.displayName?.trim() || existing[0].displayName;
  const nextInitials =
    nextDisplayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("")
      .slice(0, 4) || existing[0].initials;

  const cleanSocials =
    params.socialAccounts !== undefined
      ? sanitizeSocialAccounts(params.socialAccounts)
      : undefined;

  const nextPlatform =
    cleanSocials && cleanSocials[0]
      ? cleanSocials[0].platform
      : params.platform?.trim() || existing[0].platform;

  const nextSocialAccounts =
    cleanSocials && cleanSocials.length > 0
      ? cleanSocials
      : resolveSocialAccountsWithFallback(
          existing[0].socialAccounts,
          nextPlatform,
          existing[0].handle,
        );

  const [updated] = await db()
    .update(creators)
    .set({
      displayName: nextDisplayName,
      initials: nextInitials,
      tier: params.tier?.trim() || existing[0].tier,
      platform: nextPlatform,
      socialAccounts: nextSocialAccounts,
      defaultBaseFeeIdr: params.defaultBaseFeeIdr ?? existing[0].defaultBaseFeeIdr,
      defaultCommissionBps: params.defaultCommissionBps ?? existing[0].defaultCommissionBps,
    })
    .where(and(eq(creators.brandId, params.brandId), eq(creators.id, params.creatorId)))
    .returning();

  return updated ? mapCreator(updated) : null;
}

export async function deleteCreatorForBrand(
  brandId: string,
  creatorId: string,
): Promise<boolean> {
  const deleted = await db()
    .delete(creators)
    .where(and(eq(creators.brandId, brandId), eq(creators.id, creatorId)))
    .returning({ id: creators.id });
  return deleted.length > 0;
}

export async function listSubmissionsForCampaign(
  brandId: string,
  campaignId: string,
): Promise<SubmissionRecord[]> {
  await requireCampaignForBrand(brandId, campaignId);
  const rows = await db()
    .select({
      submission: submissions,
      creatorHandle: creators.handle,
    })
    .from(submissions)
    .innerJoin(creators, eq(submissions.creatorId, creators.id))
    .where(and(eq(submissions.brandId, brandId), eq(submissions.campaignId, campaignId)))
    .orderBy(desc(submissions.createdAt));

  return rows.map((r) => mapSubmission(r.submission, r.creatorHandle));
}

export async function getSubmissionForBrand(
  brandId: string,
  submissionId: string,
): Promise<SubmissionRecord | null> {
  const rows = await db()
    .select({
      submission: submissions,
      creatorHandle: creators.handle,
    })
    .from(submissions)
    .innerJoin(creators, eq(submissions.creatorId, creators.id))
    .where(and(eq(submissions.brandId, brandId), eq(submissions.id, submissionId)))
    .limit(1);

  return rows[0] ? mapSubmission(rows[0].submission, rows[0].creatorHandle) : null;
}

export async function getSubmissionForCreatorUser(
  userId: string,
  submissionId: string,
): Promise<SubmissionRecord | null> {
  const rows = await db()
    .select({
      submission: submissions,
      creatorHandle: creators.handle,
    })
    .from(submissions)
    .innerJoin(creators, eq(submissions.creatorId, creators.id))
    .where(and(eq(submissions.id, submissionId), eq(creators.userId, userId)))
    .limit(1);

  return rows[0] ? mapSubmission(rows[0].submission, rows[0].creatorHandle) : null;
}

export async function createSubmissionRecord(params: {
  readonly id?: string;
  readonly brandId: string;
  readonly campaignId: string;
  readonly creatorId: string;
  readonly creatorHandle: string;
  readonly parentSubmissionId: string | null;
  readonly version: number;
  readonly sourceEngine: SubmissionRecord["sourceEngine"];
  readonly caption: string;
  readonly durationSec: number;
  readonly storagePath: string;
  readonly videoMimeType: string | null;
  readonly fileSizeBytes: number | null;
  readonly frames: readonly StoryboardFrame[];
  readonly inspectionArtifact: InspectionArtifact | null;
}): Promise<SubmissionRecord> {
  await requireCampaignForBrand(params.brandId, params.campaignId);
  const [inserted] = await db()
    .insert(submissions)
    .values({
      id: params.id ?? randomUUID(),
      brandId: params.brandId,
      campaignId: params.campaignId,
      creatorId: params.creatorId,
      parentSubmissionId: params.parentSubmissionId,
      version: params.version,
      sourceEngine: params.sourceEngine,
      caption: params.caption,
      durationSec: params.durationSec,
      storagePath: params.storagePath,
      videoMimeType: params.videoMimeType,
      fileSizeBytes: params.fileSizeBytes,
      frames: params.frames as unknown as Record<string, unknown>[],
      status: "PENDING_AUDIT",
      complianceScore: null,
      violations: [],
      inspectionArtifact: params.inspectionArtifact as unknown as Record<string, unknown> | null,
    })
    .returning();

  return mapSubmission(inserted, params.creatorHandle);
}

export async function updateSubmissionRecord(
  brandId: string,
  submissionId: string,
  patch: {
    status?: SubmissionStatus;
    complianceScore?: number | null;
    violations?: readonly SubmissionViolation[];
    inspectionArtifact?: InspectionArtifact | null;
    frames?: readonly StoryboardFrame[];
  },
): Promise<void> {
  const values: Partial<typeof submissions.$inferInsert> = {};
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.complianceScore !== undefined) values.complianceScore = patch.complianceScore;
  if (patch.violations !== undefined) {
    values.violations = patch.violations as unknown as Record<string, unknown>[];
  }
  if (patch.inspectionArtifact !== undefined) {
    values.inspectionArtifact = patch.inspectionArtifact as unknown as Record<string, unknown> | null;
  }
  if (patch.frames !== undefined) {
    values.frames = patch.frames as unknown as Record<string, unknown>[];
  }
  if (Object.keys(values).length === 0) return;
  await db()
    .update(submissions)
    .set(values)
    .where(and(eq(submissions.brandId, brandId), eq(submissions.id, submissionId)));
}

export async function createAgentRunRecord(input: {
  readonly id?: string;
  readonly brandId: string;
  readonly campaignId: string;
  readonly submissionId: string | null;
  readonly creatorId: string | null;
  readonly phase: AgentRunRecord["phase"];
  readonly status: AgentRunRecord["status"];
  readonly iteration?: number;
  readonly geminiInteractionId?: string | null;
  readonly modelId: string;
  readonly triggerSource: string;
  readonly humanFeedback?: string | null;
}): Promise<AgentRunRecord> {
  const [row] = await db()
    .insert(agentRuns)
    .values({
      id: input.id ?? randomUUID(),
      brandId: input.brandId,
      campaignId: input.campaignId,
      submissionId: input.submissionId,
      creatorId: input.creatorId,
      phase: input.phase,
      status: input.status,
      iteration: input.iteration ?? 1,
      geminiInteractionId: input.geminiInteractionId ?? null,
      modelId: input.modelId,
      triggerSource: input.triggerSource,
      humanFeedback: input.humanFeedback ?? null,
    })
    .returning();

  return mapAgentRun(row, []);
}

export async function updateAgentRunRecord(
  brandId: string,
  runId: string,
  patch: {
    status?: AgentRunRecord["status"];
    geminiInteractionId?: string | null;
    iteration?: number;
    humanFeedback?: string | null;
  },
): Promise<void> {
  const values: Partial<typeof agentRuns.$inferInsert> = {};
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.geminiInteractionId !== undefined) {
    values.geminiInteractionId = patch.geminiInteractionId;
  }
  if (patch.iteration !== undefined) values.iteration = patch.iteration;
  if (patch.humanFeedback !== undefined) values.humanFeedback = patch.humanFeedback;
  if (Object.keys(values).length === 0) return;
  await db()
    .update(agentRuns)
    .set(values)
    .where(and(eq(agentRuns.brandId, brandId), eq(agentRuns.id, runId)));
}

export async function insertToolCallRecord(
  brandId: string,
  entry: ToolCallTraceEntry,
): Promise<void> {
  await db().insert(toolCallLogs).values({
    id: entry.id,
    brandId,
    agentRunId: entry.agentRunId,
    sequenceNo: entry.sequenceNo,
    toolName: entry.toolName,
    tier: entry.tier,
    executionStatus: entry.executionStatus,
    args: entry.args as Record<string, unknown>,
    argsSha256: entry.argsSha256,
    summary: entry.summary,
    policyReason: entry.summary,
    latencyMs: entry.latencyMs,
  });
}

export async function getLatestRunForSubmission(
  brandId: string,
  submissionId: string,
): Promise<AgentRunRecord | null> {
  const rows = await db()
    .select({ run: agentRuns })
    .from(agentRuns)
    .where(and(eq(agentRuns.brandId, brandId), eq(agentRuns.submissionId, submissionId)))
    .orderBy(desc(agentRuns.createdAt))
    .limit(1);

  if (!rows[0]) return null;
  const runRow = rows[0].run;
  const callRows = await db()
    .select()
    .from(toolCallLogs)
    .where(and(eq(toolCallLogs.brandId, brandId), eq(toolCallLogs.agentRunId, runRow.id)))
    .orderBy(toolCallLogs.sequenceNo);

  return mapAgentRun(runRow, callRows.map(mapToolCall));
}

export async function listApprovalsForCampaign(
  brandId: string,
  campaignId: string,
  statusFilter?: string | null,
): Promise<{ readonly approvals: ApprovalRequestRecord[]; readonly pendingCount: number }> {
  await requireCampaignForBrand(brandId, campaignId);
  const rows = await db()
    .select({
      approval: approvalRequests,
      creatorHandle: creators.handle,
    })
    .from(approvalRequests)
    .leftJoin(creators, eq(approvalRequests.creatorId, creators.id))
    .where(and(eq(approvalRequests.brandId, brandId), eq(approvalRequests.campaignId, campaignId)))
    .orderBy(desc(approvalRequests.createdAt));

  const mapped = rows.map((r) => mapApproval(r.approval, r.creatorHandle ?? "@creator"));
  const pendingCount = mapped.filter((a) => a.status === "WAITING_HUMAN_APPROVAL").length;
  const filtered = statusFilter ? mapped.filter((a) => a.status === statusFilter) : mapped;
  return { approvals: filtered, pendingCount };
}

export async function getApprovalForBrand(
  brandId: string,
  approvalId: string,
): Promise<ApprovalRequestRecord | null> {
  const rows = await db()
    .select({
      approval: approvalRequests,
      creatorHandle: creators.handle,
    })
    .from(approvalRequests)
    .leftJoin(creators, eq(approvalRequests.creatorId, creators.id))
    .where(and(eq(approvalRequests.brandId, brandId), eq(approvalRequests.id, approvalId)))
    .limit(1);

  return rows[0] ? mapApproval(rows[0].approval, rows[0].creatorHandle ?? "@creator") : null;
}

export async function upsertPendingApprovalRecord(input: {
  readonly brandId: string;
  readonly agentRunId: string;
  readonly campaignId: string;
  readonly submissionId: string | null;
  readonly creatorId: string | null;
  readonly creatorHandle: string;
  readonly payoutBatchId: string | null;
  readonly type: "CONTENT" | "PAYOUT";
  readonly gateType: ApprovalRequestRecord["gateType"];
  readonly toolName: ToolName;
  readonly idempotencyKey: string;
  readonly title: string;
  readonly riskSummary: string;
  readonly evidenceSummary: string;
  readonly beforeLabel: string;
  readonly afterLabel: string;
  readonly draftMessage: string;
  readonly cutFixDirective: CutFixDirective | null;
  readonly proposedArgs: Record<string, unknown>;
  readonly proposedArgsSha256: string;
}): Promise<{ readonly approval: ApprovalRequestRecord; readonly isNew: boolean }> {
  const existingRows = await db()
    .select()
    .from(approvalRequests)
    .where(
      and(
        eq(approvalRequests.brandId, input.brandId),
        eq(approvalRequests.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);

  const existing = existingRows[0];
  if (existing) {
    if (existing.status === "WAITING_HUMAN_APPROVAL") {
      const [updated] = await db()
        .update(approvalRequests)
        .set({
          agentRunId: input.agentRunId,
          title: input.title,
          riskSummary: input.riskSummary,
          evidenceSummary: input.evidenceSummary,
          beforeLabel: input.beforeLabel,
          afterLabel: input.afterLabel,
          draftMessage: input.draftMessage,
          cutFixDirective: input.cutFixDirective as unknown as Record<string, unknown> | null,
          proposedArgs: input.proposedArgs,
          proposedArgsSha256: input.proposedArgsSha256,
        })
        .where(and(eq(approvalRequests.brandId, input.brandId), eq(approvalRequests.id, existing.id)))
        .returning();
      return { approval: mapApproval(updated, input.creatorHandle), isNew: false };
    }
    const versionedKey = `${input.idempotencyKey}-${createHash("sha256").update(randomUUID()).digest("hex").slice(0, 6)}`;
    const [inserted] = await db()
      .insert(approvalRequests)
      .values({
        brandId: input.brandId,
        agentRunId: input.agentRunId,
        campaignId: input.campaignId,
        submissionId: input.submissionId,
        creatorId: input.creatorId,
        payoutBatchId: input.payoutBatchId,
        type: input.type,
        gateType: input.gateType,
        toolName: input.toolName,
        idempotencyKey: versionedKey,
        iteration: 1,
        status: "WAITING_HUMAN_APPROVAL",
        title: input.title,
        riskSummary: input.riskSummary,
        evidenceSummary: input.evidenceSummary,
        beforeLabel: input.beforeLabel,
        afterLabel: input.afterLabel,
        draftMessage: input.draftMessage,
        cutFixDirective: input.cutFixDirective as unknown as Record<string, unknown> | null,
        proposedArgs: input.proposedArgs,
        proposedArgsSha256: input.proposedArgsSha256,
      })
      .returning();
    return { approval: mapApproval(inserted, input.creatorHandle), isNew: true };
  }

  const [inserted] = await db()
    .insert(approvalRequests)
    .values({
      brandId: input.brandId,
      agentRunId: input.agentRunId,
      campaignId: input.campaignId,
      submissionId: input.submissionId,
      creatorId: input.creatorId,
      payoutBatchId: input.payoutBatchId,
      type: input.type,
      gateType: input.gateType,
      toolName: input.toolName,
      idempotencyKey: input.idempotencyKey,
      iteration: 1,
      status: "WAITING_HUMAN_APPROVAL",
      title: input.title,
      riskSummary: input.riskSummary,
      evidenceSummary: input.evidenceSummary,
      beforeLabel: input.beforeLabel,
      afterLabel: input.afterLabel,
      draftMessage: input.draftMessage,
      cutFixDirective: input.cutFixDirective as unknown as Record<string, unknown> | null,
      proposedArgs: input.proposedArgs,
      proposedArgsSha256: input.proposedArgsSha256,
    })
    .returning();

  return { approval: mapApproval(inserted, input.creatorHandle), isNew: true };
}

export async function listActiveExceptionsForCampaign(
  brandId: string,
  campaignId: string,
): Promise<BrandExceptionRecord[]> {
  await requireCampaignForBrand(brandId, campaignId);
  const rows = await db()
    .select()
    .from(brandExceptions)
    .where(
      and(
        eq(brandExceptions.brandId, brandId),
        eq(brandExceptions.campaignId, campaignId),
        eq(brandExceptions.isActive, true),
      ),
    )
    .orderBy(desc(brandExceptions.createdAt));
  return rows.map(mapException);
}

export async function createExceptionForCampaign(params: {
  readonly brandId: string;
  readonly campaignId: string;
  readonly ruleCode: string;
  readonly exceptionPattern: string;
  readonly rationale: string;
  readonly approvedBy: string;
}): Promise<BrandExceptionRecord> {
  await requireCampaignForBrand(params.brandId, params.campaignId);
  const inserted = await db().transaction(async (tx) => {
    const [exc] = await tx
      .insert(brandExceptions)
      .values({
        brandId: params.brandId,
        campaignId: params.campaignId,
        ruleCode: params.ruleCode,
        exceptionPattern: params.exceptionPattern.trim(),
        rationale: params.rationale.trim(),
        approvedBy: params.approvedBy,
        isActive: true,
      })
      .returning();

    const before: RollbackPayload = { kind: "exception_added", exceptionId: exc.id };
    await tx.insert(auditLogs).values({
      brandId: params.brandId,
      campaignId: params.campaignId,
      agentRunId: null,
      actorType: "HUMAN_HITL",
      actorId: params.approvedBy,
      eventType: "exception.added",
      summary: `Menambahkan pengecualian kalimat brand: "${exc.exceptionPattern}" (${exc.ruleCode}).`,
      entityType: "brand_exception",
      entityId: exc.id,
      reversible: true,
      rolledBack: false,
      payloadBefore: before as unknown as Record<string, unknown>,
      payloadAfter: { isActive: true, exceptionPattern: exc.exceptionPattern },
    });

    return exc;
  });

  return mapException(inserted);
}

export async function revokeExceptionForBrand(params: {
  readonly brandId: string;
  readonly exceptionId: string;
  readonly actorLabel: string;
}): Promise<{ readonly revoked: boolean; readonly id: string }> {
  const rows = await db()
    .select({ exc: brandExceptions })
    .from(brandExceptions)
    .where(
      and(eq(brandExceptions.brandId, params.brandId), eq(brandExceptions.id, params.exceptionId)),
    )
    .limit(1);

  const target = rows[0]?.exc;
  if (!target) {
    throw new ApiError(404, "EXCEPTION_NOT_FOUND", "Memori pengecualian tidak ditemukan pada brand ini.");
  }

  await db().transaction(async (tx) => {
    await tx
      .update(brandExceptions)
      .set({ isActive: false })
      .where(and(eq(brandExceptions.brandId, params.brandId), eq(brandExceptions.id, target.id)));

    const before: RollbackPayload = { kind: "exception_revoked", exceptionId: target.id };
    await tx.insert(auditLogs).values({
      brandId: params.brandId,
      campaignId: target.campaignId,
      agentRunId: null,
      actorType: "HUMAN_HITL",
      actorId: params.actorLabel,
      eventType: "exception.revoked",
      summary: `Mencabut pengecualian kalimat brand: "${target.exceptionPattern}".`,
      entityType: "brand_exception",
      entityId: target.id,
      reversible: true,
      rolledBack: false,
      payloadBefore: before as unknown as Record<string, unknown>,
      payloadAfter: { isActive: false },
    });
  });

  return { revoked: true, id: target.id };
}

export async function listPayoutBatchesForCampaign(
  brandId: string,
  campaignId: string,
): Promise<PayoutBatchRecord[]> {
  await requireCampaignForBrand(brandId, campaignId);
  const rows = await db()
    .select({
      batch: payoutBatches,
      handle: creators.handle,
      initials: creators.initials,
      tier: creators.tier,
    })
    .from(payoutBatches)
    .innerJoin(creators, eq(payoutBatches.creatorId, creators.id))
    .where(and(eq(payoutBatches.brandId, brandId), eq(payoutBatches.campaignId, campaignId)))
    .orderBy(desc(payoutBatches.createdAt));

  return rows.map((r) =>
    mapPayoutBatch(r.batch, { handle: r.handle, initials: r.initials, tier: r.tier }),
  );
}

export async function getPayoutBatchForBrand(
  brandId: string,
  batchId: string,
): Promise<PayoutBatchRecord | null> {
  const rows = await db()
    .select({
      batch: payoutBatches,
      handle: creators.handle,
      initials: creators.initials,
      tier: creators.tier,
    })
    .from(payoutBatches)
    .innerJoin(creators, eq(payoutBatches.creatorId, creators.id))
    .where(and(eq(payoutBatches.brandId, brandId), eq(payoutBatches.id, batchId)))
    .limit(1);

  return rows[0]
    ? mapPayoutBatch(rows[0].batch, {
        handle: rows[0].handle,
        initials: rows[0].initials,
        tier: rows[0].tier,
      })
    : null;
}

export async function getPayoutBatchForCreatorUser(
  userId: string,
  batchId: string,
): Promise<PayoutBatchRecord | null> {
  const rows = await db()
    .select({
      batch: payoutBatches,
      handle: creators.handle,
      initials: creators.initials,
      tier: creators.tier,
    })
    .from(payoutBatches)
    .innerJoin(creators, eq(payoutBatches.creatorId, creators.id))
    .where(and(eq(payoutBatches.id, batchId), eq(creators.userId, userId)))
    .limit(1);

  return rows[0]
    ? mapPayoutBatch(rows[0].batch, {
        handle: rows[0].handle,
        initials: rows[0].initials,
        tier: rows[0].tier,
      })
    : null;
}

export async function replaceUnsettledBatchesForPeriod(params: {
  readonly brandId: string;
  readonly campaignId: string;
  readonly period: string;
  readonly batches: readonly PayoutBatchRecord[];
}): Promise<void> {
  await db().transaction(async (tx) => {
    await tx
      .delete(payoutBatches)
      .where(
        and(
          eq(payoutBatches.brandId, params.brandId),
          eq(payoutBatches.campaignId, params.campaignId),
          eq(payoutBatches.period, params.period),
          ne(payoutBatches.status, "SETTLED"),
        ),
      );

    for (const b of params.batches) {
      await tx
        .insert(payoutBatches)
        .values({
          id: b.id,
          brandId: params.brandId,
          campaignId: b.campaignId,
          creatorId: b.creatorId,
          period: b.period,
          idempotencyKey: b.idempotencyKey,
          baseFeeIdr: b.baseFeeIdr,
          grossSalesIdr: b.grossSalesIdr,
          validCommissionIdr: b.validCommissionIdr,
          bonusIdr: b.bonusIdr,
          returnDeductionIdr: b.returnDeductionIdr,
          carryForwardDebtIdr: b.carryForwardDebtIdr,
          netPayoutIdr: b.netPayoutIdr,
          preventedLeakageIdr: b.preventedLeakageIdr,
          commissionBpsApplied: b.commissionBpsApplied,
          orderStats: b.orderStats as unknown as Record<string, unknown>,
          anomalies: b.anomalies as unknown as Record<string, unknown>[],
          phaseACleared: b.phaseACleared,
          status: b.status,
        })
        .onConflictDoNothing();
    }
  });
}

export async function updatePayoutBatchState(
  brandId: string,
  batchId: string,
  patch: {
    phaseACleared: boolean;
    anomalies: readonly PayoutAnomaly[];
    status: PayoutStatus;
  },
): Promise<void> {
  await db()
    .update(payoutBatches)
    .set({
      phaseACleared: patch.phaseACleared,
      anomalies: patch.anomalies as unknown as Record<string, unknown>[],
      status: patch.status,
    })
    .where(and(eq(payoutBatches.brandId, brandId), eq(payoutBatches.id, batchId)));
}

export async function listAuditLogsForCampaign(
  brandId: string,
  campaignId: string,
): Promise<AuditLogRecord[]> {
  await requireCampaignForBrand(brandId, campaignId);
  const rows = await db()
    .select()
    .from(auditLogs)
    .where(and(eq(auditLogs.brandId, brandId), eq(auditLogs.campaignId, campaignId)))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);
  return rows.map(mapAuditLog);
}

export async function appendAuditLogRecord(input: {
  readonly brandId: string;
  readonly campaignId: string;
  readonly agentRunId: string | null;
  readonly actorType: AuditLogRecord["actorType"];
  readonly actorId: string;
  readonly eventType: string;
  readonly summary: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly reversible: boolean;
  readonly payloadBefore?: RollbackPayload | null;
  readonly payloadAfter?: Record<string, unknown> | null;
}): Promise<AuditLogRecord> {
  const [row] = await db()
    .insert(auditLogs)
    .values({
      brandId: input.brandId,
      campaignId: input.campaignId,
      agentRunId: input.agentRunId,
      actorType: input.actorType,
      actorId: input.actorId,
      eventType: input.eventType,
      summary: input.summary,
      entityType: input.entityType,
      entityId: input.entityId,
      reversible: input.reversible,
      rolledBack: false,
      payloadBefore: (input.payloadBefore as unknown as Record<string, unknown> | null) ?? null,
      payloadAfter: input.payloadAfter ?? null,
    })
    .returning();
  return mapAuditLog(row);
}

export async function updateCampaignPolicyTransaction(params: {
  readonly brandId: string;
  readonly campaignId: string;
  readonly actorLabel: string;
  readonly patch: {
    minAutoApproveScore?: number;
    maxAutoQueuePayoutIdr?: number;
    maxReturnRatePct?: number;
    requireApprovedPhaseAForPayout?: boolean;
    rulebookPreset?: RulebookPresetId;
    isPublic?: boolean;
  };
}): Promise<CampaignRecord> {
  const current = await requireCampaignForBrand(params.brandId, params.campaignId);
  const nextPolicy: AutonomyPolicy = {
    minAutoApproveScore:
      params.patch.minAutoApproveScore ?? current.autonomyPolicy.minAutoApproveScore,
    maxAutoQueuePayoutIdr:
      params.patch.maxAutoQueuePayoutIdr ?? current.autonomyPolicy.maxAutoQueuePayoutIdr,
    maxReturnRatePct: params.patch.maxReturnRatePct ?? current.autonomyPolicy.maxReturnRatePct,
    requireApprovedPhaseAForPayout:
      params.patch.requireApprovedPhaseAForPayout ??
      current.autonomyPolicy.requireApprovedPhaseAForPayout,
  };
  const nextPreset = params.patch.rulebookPreset ?? current.rulebookPreset;
  const nextIsPublic = params.patch.isPublic ?? Boolean(current.isPublic);
  const presetMeta = getRulebookPreset(nextPreset);

  const updated = await db().transaction(async (tx) => {
    const [row] = await tx
      .update(campaigns)
      .set({
        autonomyPolicy: nextPolicy,
        rulebookPreset: nextPreset,
        isPublic: nextIsPublic,
        rulebookConfig: {
          presetId: presetMeta.presetId,
          name: presetMeta.name,
          briefSummary: presetMeta.briefSummary,
        },
      })
      .where(and(eq(campaigns.brandId, params.brandId), eq(campaigns.id, current.id)))
      .returning();

    const before: RollbackPayload = {
      kind: "policy_update",
      campaignId: current.id,
      prevPolicy: current.autonomyPolicy,
      prevPreset: current.rulebookPreset,
      prevIsPublic: Boolean(current.isPublic),
    };

    await tx.insert(auditLogs).values({
      brandId: params.brandId,
      campaignId: current.id,
      agentRunId: null,
      actorType: "HUMAN_HITL",
      actorId: params.actorLabel,
      eventType: "policy.updated",
      summary: `Memperbarui aturan kampanye: Skor >= ${nextPolicy.minAutoApproveScore}, Batas Komisi Rp ${nextPolicy.maxAutoQueuePayoutIdr.toLocaleString("id-ID")}, Max Retur ${nextPolicy.maxReturnRatePct}%, Akses ${nextIsPublic ? "Publik" : "Privat"}.`,
      entityType: "campaign",
      entityId: current.id,
      reversible: true,
      rolledBack: false,
      payloadBefore: before as unknown as Record<string, unknown>,
      payloadAfter: { autonomyPolicy: nextPolicy, rulebookPreset: nextPreset, isPublic: nextIsPublic },
    });

    return row;
  });

  return mapCampaign(updated);
}

export async function commitApprovalReplanTransaction(params: {
  readonly brandId: string;
  readonly approvalId: string;
  readonly campaignId: string;
  readonly agentRunId: string;
  readonly creatorHandle: string;
  readonly actorLabel: string;
  readonly nextIteration: number;
  readonly draftMessage: string;
  readonly cutFixDirective: CutFixDirective | null;
  readonly feedbackText: string;
}): Promise<{ readonly approval: ApprovalRequestRecord; readonly auditLogId: string }> {
  return db().transaction(async (tx) => {
    const [updated] = await tx
      .update(approvalRequests)
      .set({
        iteration: params.nextIteration,
        draftMessage: params.draftMessage,
        cutFixDirective: params.cutFixDirective as unknown as Record<string, unknown> | null,
      })
      .where(
        and(eq(approvalRequests.brandId, params.brandId), eq(approvalRequests.id, params.approvalId)),
      )
      .returning();

    const [audit] = await tx
      .insert(auditLogs)
      .values({
        brandId: params.brandId,
        campaignId: params.campaignId,
        agentRunId: params.agentRunId,
        actorType: "HUMAN_HITL",
        actorId: params.actorLabel,
        eventType: "agent.replanned_from_feedback",
        summary: `Menyusun ulang arahan revisi #${params.nextIteration} untuk ${params.creatorHandle}: "${params.feedbackText.slice(0, 90)}"`,
        entityType: "approval_request",
        entityId: params.approvalId,
        reversible: false,
        rolledBack: false,
        payloadAfter: { iteration: params.nextIteration },
      })
      .returning({ id: auditLogs.id });

    return {
      approval: mapApproval(updated, params.creatorHandle),
      auditLogId: audit.id,
    };
  });
}

export async function commitApprovalApproveTransaction(params: {
  readonly brandId: string;
  readonly approval: ApprovalRequestRecord;
  readonly actorLabel: string;
  readonly draftMessage: string;
}): Promise<{ readonly approval: ApprovalRequestRecord; readonly auditLogId: string }> {
  const { brandId, approval, actorLabel, draftMessage } = params;
  const decidedAt = new Date();
  const nextDirective = approval.cutFixDirective
    ? { ...approval.cutFixDirective, approvedByHuman: true }
    : null;

  return db().transaction(async (tx) => {
    let prevSubStatus: SubmissionStatus | null = null;
    if (approval.submissionId && approval.type === "CONTENT") {
      const [subRow] = await tx
        .select({ status: submissions.status })
        .from(submissions)
        .where(and(eq(submissions.brandId, brandId), eq(submissions.id, approval.submissionId)))
        .limit(1);
      if (subRow) {
        prevSubStatus = subRow.status as SubmissionStatus;
        await tx
          .update(submissions)
          .set({ status: "REVISION_REQUESTED" })
          .where(and(eq(submissions.brandId, brandId), eq(submissions.id, approval.submissionId)));
      }
    }

    let prevBatchStatus: PayoutStatus | null = null;
    if (approval.payoutBatchId && approval.type === "PAYOUT") {
      const [batchRow] = await tx
        .select({ status: payoutBatches.status })
        .from(payoutBatches)
        .where(and(eq(payoutBatches.brandId, brandId), eq(payoutBatches.id, approval.payoutBatchId)))
        .limit(1);
      if (batchRow) {
        prevBatchStatus = batchRow.status as PayoutStatus;
        const nextBatchStatus: PayoutStatus =
          approval.toolName === "flag_creator_high_risk" ? "HELD_ANOMALY" : "SETTLED";
        await tx
          .update(payoutBatches)
          .set({ status: nextBatchStatus })
          .where(
            and(eq(payoutBatches.brandId, brandId), eq(payoutBatches.id, approval.payoutBatchId)),
          );
      }
    }

    const [updated] = await tx
      .update(approvalRequests)
      .set({
        status: "APPROVED",
        draftMessage,
        cutFixDirective: nextDirective as unknown as Record<string, unknown> | null,
        decidedBy: actorLabel,
        decidedAt,
      })
      .where(and(eq(approvalRequests.brandId, brandId), eq(approvalRequests.id, approval.id)))
      .returning();

    const before: RollbackPayload = {
      kind: "approval_approved",
      approvalId: approval.id,
      prevApprovalStatus: approval.status,
      submissionId: approval.submissionId,
      prevSubStatus,
      payoutBatchId: approval.payoutBatchId,
      prevBatchStatus,
    };

    const [audit] = await tx
      .insert(auditLogs)
      .values({
        brandId,
        campaignId: approval.campaignId,
        agentRunId: approval.agentRunId,
        actorType: "HUMAN_HITL",
        actorId: actorLabel,
        eventType: "approval.approved",
        summary: `Menyetujui keputusan '${approval.title}'.`,
        entityType: "approval_request",
        entityId: approval.id,
        reversible: true,
        rolledBack: false,
        payloadBefore: before as unknown as Record<string, unknown>,
        payloadAfter: { status: "APPROVED", decidedBy: actorLabel },
      })
      .returning({ id: auditLogs.id });

    return {
      approval: mapApproval(updated, approval.creatorHandle),
      auditLogId: audit.id,
    };
  });
}

export async function commitApprovalOverrideTransaction(params: {
  readonly brandId: string;
  readonly approval: ApprovalRequestRecord;
  readonly actorLabel: string;
  readonly draftMessage: string;
  readonly exceptionPattern: string;
  readonly ruleCode: string;
  readonly rationale: string;
}): Promise<{
  readonly approval: ApprovalRequestRecord;
  readonly auditLogId: string;
  readonly addedException: BrandExceptionRecord;
}> {
  const { brandId, approval, actorLabel, draftMessage } = params;
  const decidedAt = new Date();

  return db().transaction(async (tx) => {
    let prevSubStatus: SubmissionStatus | null = null;
    let prevSubScore: number | null = null;
    if (approval.submissionId && approval.type === "CONTENT") {
      const [subRow] = await tx
        .select({ status: submissions.status, score: submissions.complianceScore })
        .from(submissions)
        .where(and(eq(submissions.brandId, brandId), eq(submissions.id, approval.submissionId)))
        .limit(1);
      if (subRow) {
        prevSubStatus = subRow.status as SubmissionStatus;
        prevSubScore = subRow.score;
        await tx
          .update(submissions)
          .set({
            status: "OVERRIDDEN_APPROVED",
            complianceScore: Math.max(subRow.score ?? 0, 92),
          })
          .where(and(eq(submissions.brandId, brandId), eq(submissions.id, approval.submissionId)));
      }
    }

    let prevBatchStatus: PayoutStatus | null = null;
    if (approval.payoutBatchId && approval.type === "PAYOUT") {
      const [batchRow] = await tx
        .select({ status: payoutBatches.status })
        .from(payoutBatches)
        .where(and(eq(payoutBatches.brandId, brandId), eq(payoutBatches.id, approval.payoutBatchId)))
        .limit(1);
      if (batchRow) {
        prevBatchStatus = batchRow.status as PayoutStatus;
        await tx
          .update(payoutBatches)
          .set({ status: "AUTO_QUEUE_READY" })
          .where(
            and(eq(payoutBatches.brandId, brandId), eq(payoutBatches.id, approval.payoutBatchId)),
          );
      }
    }

    const [exc] = await tx
      .insert(brandExceptions)
      .values({
        brandId,
        campaignId: approval.campaignId,
        ruleCode: params.ruleCode,
        exceptionPattern: params.exceptionPattern,
        rationale: params.rationale,
        approvedBy: actorLabel,
        isActive: true,
      })
      .returning();

    const [updated] = await tx
      .update(approvalRequests)
      .set({
        status: "OVERRIDDEN",
        draftMessage,
        decidedBy: actorLabel,
        decidedAt,
      })
      .where(and(eq(approvalRequests.brandId, brandId), eq(approvalRequests.id, approval.id)))
      .returning();

    const before: RollbackPayload = {
      kind: "approval_overridden",
      approvalId: approval.id,
      prevApprovalStatus: approval.status,
      createdExceptionId: exc.id,
      submissionId: approval.submissionId,
      prevSubStatus,
      prevSubScore,
      payoutBatchId: approval.payoutBatchId,
      prevBatchStatus,
    };

    const [audit] = await tx
      .insert(auditLogs)
      .values({
        brandId,
        campaignId: approval.campaignId,
        agentRunId: approval.agentRunId,
        actorType: "HUMAN_HITL",
        actorId: actorLabel,
        eventType: "approval.overridden_with_exception",
        summary: `Meloloskan '${approval.title}' dan menyimpan pola "${params.exceptionPattern.slice(0, 50)}" sebagai pengecualian brand.`,
        entityType: "approval_request",
        entityId: approval.id,
        reversible: true,
        rolledBack: false,
        payloadBefore: before as unknown as Record<string, unknown>,
        payloadAfter: { status: "OVERRIDDEN", createdExceptionId: exc.id },
      })
      .returning({ id: auditLogs.id });

    return {
      approval: mapApproval(updated, approval.creatorHandle),
      auditLogId: audit.id,
      addedException: mapException(exc),
    };
  });
}

export async function executePersistentRollbackTransaction(params: {
  readonly brandId: string;
  readonly targetId: string;
  readonly actorLabel: string;
}): Promise<{ readonly rolledBack: boolean; readonly auditId: string; readonly campaignId: string }> {
  const directRows = await db()
    .select({ log: auditLogs })
    .from(auditLogs)
    .where(and(eq(auditLogs.brandId, params.brandId), eq(auditLogs.id, params.targetId)))
    .limit(1);

  let target = directRows[0]?.log;
  if (!target) {
    const byEntity = await db()
      .select({ log: auditLogs })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.brandId, params.brandId),
          eq(auditLogs.entityId, params.targetId),
          eq(auditLogs.reversible, true),
          eq(auditLogs.rolledBack, false),
        ),
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    target = byEntity[0]?.log;
  }

  if (!target) {
    throw new ApiError(
      404,
      "ROLLBACK_TARGET_NOT_FOUND",
      "Tidak ditemukan catatan riwayat yang dapat dibatalkan pada brand ini.",
    );
  }
  if (!target.reversible) {
    throw new ApiError(409, "ACTION_NOT_REVERSIBLE", "Catatan ini tidak mendukung pembatalan.");
  }
  if (target.rolledBack) {
    throw new ApiError(409, "ALREADY_ROLLED_BACK", "Keputusan ini sudah dibatalkan sebelumnya.");
  }

  const before = target.payloadBefore as RollbackPayload | null;
  if (!before || typeof before !== "object" || !("kind" in before)) {
    throw new ApiError(
      409,
      "ROLLBACK_SNAPSHOT_MISSING",
      "Data kondisi sebelumnya tidak tersedia pada catatan ini.",
    );
  }

  const rbAuditId = await db().transaction(async (tx) => {
    if (before.kind === "policy_update") {
      const preset = getRulebookPreset(before.prevPreset);
      await tx
        .update(campaigns)
        .set({
          autonomyPolicy: before.prevPolicy,
          rulebookPreset: before.prevPreset,
          isPublic: before.prevIsPublic ?? false,
          rulebookConfig: {
            presetId: preset.presetId,
            name: preset.name,
            briefSummary: preset.briefSummary,
          },
        })
        .where(and(eq(campaigns.brandId, params.brandId), eq(campaigns.id, before.campaignId)));
    } else if (before.kind === "exception_added") {
      await tx
        .delete(brandExceptions)
        .where(
          and(eq(brandExceptions.brandId, params.brandId), eq(brandExceptions.id, before.exceptionId)),
        );
    } else if (before.kind === "exception_revoked") {
      await tx
        .update(brandExceptions)
        .set({ isActive: true })
        .where(
          and(eq(brandExceptions.brandId, params.brandId), eq(brandExceptions.id, before.exceptionId)),
        );
    } else if (before.kind === "approval_approved") {
      const [currApp] = await tx
        .select({ cutFixDirective: approvalRequests.cutFixDirective })
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.brandId, params.brandId),
            eq(approvalRequests.id, before.approvalId),
          ),
        )
        .limit(1);
      const restoredDir = currApp?.cutFixDirective
        ? { ...(currApp.cutFixDirective as Record<string, unknown>), approvedByHuman: false }
        : null;
      await tx
        .update(approvalRequests)
        .set({
          status: before.prevApprovalStatus,
          decidedBy: null,
          decidedAt: null,
          cutFixDirective: restoredDir,
        })
        .where(
          and(
            eq(approvalRequests.brandId, params.brandId),
            eq(approvalRequests.id, before.approvalId),
          ),
        );
      if (before.submissionId && before.prevSubStatus) {
        await tx
          .update(submissions)
          .set({ status: before.prevSubStatus })
          .where(
            and(eq(submissions.brandId, params.brandId), eq(submissions.id, before.submissionId)),
          );
      }
      if (before.payoutBatchId && before.prevBatchStatus) {
        await tx
          .update(payoutBatches)
          .set({ status: before.prevBatchStatus })
          .where(
            and(
              eq(payoutBatches.brandId, params.brandId),
              eq(payoutBatches.id, before.payoutBatchId),
            ),
          );
      }
    } else if (before.kind === "approval_overridden") {
      await tx
        .update(approvalRequests)
        .set({
          status: before.prevApprovalStatus,
          decidedBy: null,
          decidedAt: null,
        })
        .where(
          and(
            eq(approvalRequests.brandId, params.brandId),
            eq(approvalRequests.id, before.approvalId),
          ),
        );
      await tx
        .delete(brandExceptions)
        .where(
          and(
            eq(brandExceptions.brandId, params.brandId),
            eq(brandExceptions.id, before.createdExceptionId),
          ),
        );
      if (before.submissionId && before.prevSubStatus) {
        await tx
          .update(submissions)
          .set({
            status: before.prevSubStatus,
            complianceScore: before.prevSubScore,
          })
          .where(
            and(eq(submissions.brandId, params.brandId), eq(submissions.id, before.submissionId)),
          );
      }
      if (before.payoutBatchId && before.prevBatchStatus) {
        await tx
          .update(payoutBatches)
          .set({ status: before.prevBatchStatus })
          .where(
            and(
              eq(payoutBatches.brandId, params.brandId),
              eq(payoutBatches.id, before.payoutBatchId),
            ),
          );
      }
    }

    await tx
      .update(auditLogs)
      .set({ rolledBack: true })
      .where(and(eq(auditLogs.brandId, params.brandId), eq(auditLogs.id, target.id)));

    const [rbLog] = await tx
      .insert(auditLogs)
      .values({
        brandId: params.brandId,
        campaignId: target.campaignId,
        agentRunId: target.agentRunId,
        actorType: "ROLLBACK",
        actorId: params.actorLabel,
        eventType: "audit.rolled_back",
        summary: `Membatalkan keputusan sebelumnya: ${target.summary}`,
        entityType: target.entityType,
        entityId: target.entityId,
        reversible: false,
        rolledBack: false,
      })
      .returning({ id: auditLogs.id });

    return rbLog.id;
  });

  return { rolledBack: true, auditId: rbAuditId, campaignId: target.campaignId };
}

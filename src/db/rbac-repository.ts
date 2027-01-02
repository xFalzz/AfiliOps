import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getPostgresDb } from "./client";
import {
  agentRuns,
  approvalRequests,
  auditLogs,
  brandExceptions,
  brandInvites,
  brandMemberships,
  brands,
  campaignApplications,
  campaigns,
  creators,
  payoutBatches,
  submissions,
  toolCallLogs,
  userProfiles,
} from "./schema";
import {
  listAllBrands,
  listCampaignsForBrandIds,
  listPublicCampaignsForCreator,
  listUserBrandMemberships,
  listUserCampaignApplications,
  sanitizePublicSignupRole,
  type PublicCampaignListing,
} from "./brand-repository";
import { ApiError } from "@/lib/errors";
import {
  normalizePhoneNumber,
  sanitizeNotificationPreferences,
  sanitizePayoutAccount,
  sanitizeTimezone,
  type NotificationPreferences,
  type PayoutAccountInfo,
} from "@/lib/profile-settings";
import { normalizeAppRole, type AppRole } from "@/lib/roles";
import {
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
  type SocialAccountEntry,
} from "@/lib/social-platforms";
import { getRulebookPreset } from "@/services/compliance/rulebooks";
import type {
  AgentRunRecord,
  ApprovalRequestRecord,
  AuditLogRecord,
  BrandMembershipRecord,
  BrandRecord,
  CampaignApplicationRecord,
  CutFixDirective,
  PayoutBatchRecord,
  RulebookPresetId,
  SubmissionRecord,
  ToolCallTraceEntry,
  ToolName,
  ToolTier,
} from "./types";

export interface UserProfileRecord {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: AppRole;
  readonly creatorHandle: string | null;
  readonly socialAccounts: readonly SocialAccountEntry[];
  readonly phone: string | null;
  readonly bio: string;
  readonly avatarUrl: string | null;
  readonly payoutAccount: PayoutAccountInfo | null;
  readonly notificationPreferences: NotificationPreferences;
  readonly timezone: string;
  readonly isPlatformDeveloper: boolean;
  readonly createdAt: string;
}

function mapUserProfileRow(row: typeof userProfiles.$inferSelect): UserProfileRecord {
  const isDev = Boolean(row.isPlatformDeveloper);
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: isDev ? "developer" : normalizeAppRole(row.role, "kreator"),
    creatorHandle: row.creatorHandle,
    socialAccounts: resolveSocialAccountsWithFallback(
      row.socialAccounts,
      "tiktok_shop",
      row.creatorHandle,
    ),
    phone: row.phone ?? null,
    bio: row.bio ?? "",
    avatarUrl: row.avatarUrl ?? null,
    payoutAccount: sanitizePayoutAccount(row.payoutAccount),
    notificationPreferences: sanitizeNotificationPreferences(row.notificationPreferences),
    timezone: sanitizeTimezone(row.timezone),
    isPlatformDeveloper: isDev,
    createdAt: row.createdAt.toISOString(),
  };
}

function normalizeHandle(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  return trimmed.startsWith("@") ? trimmed.toLowerCase() : `@${trimmed.toLowerCase()}`;
}

export async function getOrSyncUserProfile(params: {
  readonly id: string;
  readonly email: string;
  readonly fallbackName: string;
  readonly metadataRole?: unknown;
  readonly metadataHandle?: string | null;
  readonly metadataSocialAccounts?: unknown;
}): Promise<UserProfileRecord> {
  const db = getPostgresDb();
  const existing = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.id, params.id))
    .limit(1);

  if (existing[0]) {
    return mapUserProfileRow(existing[0]);
  }

  // Public fallback insert can never assign developer or admin privileges.
  const safeRole = sanitizePublicSignupRole(params.metadataRole);
  const socialAccounts = sanitizeSocialAccounts(params.metadataSocialAccounts);
  const handle = socialAccounts[0]?.handle ?? normalizeHandle(params.metadataHandle);
  const [inserted] = await db
    .insert(userProfiles)
    .values({
      id: params.id,
      email: params.email,
      fullName: params.fallbackName,
      role: safeRole,
      creatorHandle: handle,
      socialAccounts,
      isPlatformDeveloper: false,
    })
    .onConflictDoUpdate({
      target: userProfiles.id,
      set: {
        email: params.email,
        updatedAt: new Date(),
      },
    })
    .returning();

  return mapUserProfileRow(inserted);
}

export async function updateOwnUserProfile(params: {
  readonly userId: string;
  readonly fullName?: string;
  readonly creatorHandle?: string | null;
  readonly socialAccounts?: readonly SocialAccountEntry[] | null;
  readonly phone?: string | null;
  readonly bio?: string;
  readonly avatarUrl?: string | null;
  readonly payoutAccount?: PayoutAccountInfo | null;
  readonly notificationPreferences?: NotificationPreferences;
  readonly timezone?: string;
}): Promise<UserProfileRecord> {
  const db = getPostgresDb();
  const cleanAccounts =
    params.socialAccounts !== undefined && params.socialAccounts !== null
      ? sanitizeSocialAccounts(params.socialAccounts)
      : undefined;
  const handle =
    cleanAccounts && cleanAccounts.length > 0
      ? cleanAccounts[0]!.handle
      : normalizeHandle(params.creatorHandle);

  const values: Partial<typeof userProfiles.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (params.fullName && params.fullName.trim().length >= 2) {
    values.fullName = params.fullName.trim();
  }
  if (cleanAccounts !== undefined) {
    values.socialAccounts = cleanAccounts;
    if (cleanAccounts[0]) {
      values.creatorHandle = cleanAccounts[0].handle;
    }
  } else if (params.creatorHandle !== undefined) {
    values.creatorHandle = handle;
  }
  if (params.phone !== undefined) {
    values.phone = params.phone ? normalizePhoneNumber(params.phone) : null;
  }
  if (params.bio !== undefined) {
    values.bio = params.bio.trim().slice(0, 320);
  }
  if (params.avatarUrl !== undefined) {
    values.avatarUrl = params.avatarUrl;
  }
  if (params.payoutAccount !== undefined) {
    values.payoutAccount = params.payoutAccount ? sanitizePayoutAccount(params.payoutAccount) : null;
  }
  if (params.notificationPreferences !== undefined) {
    values.notificationPreferences = sanitizeNotificationPreferences(
      params.notificationPreferences,
    );
  }
  if (params.timezone !== undefined) {
    values.timezone = sanitizeTimezone(params.timezone);
  }

  const [updated] = await db
    .update(userProfiles)
    .set(values)
    .where(eq(userProfiles.id, params.userId))
    .returning();

  if (!updated) {
    throw new ApiError(404, "PROFILE_NOT_FOUND", "Profil pengguna tidak ditemukan.");
  }

  const creatorUpdate: Partial<typeof creators.$inferInsert> = {
    displayName: updated.fullName,
  };
  if (cleanAccounts && cleanAccounts.length > 0) {
    creatorUpdate.socialAccounts = cleanAccounts;
    creatorUpdate.platform = cleanAccounts[0]!.platform;
  }

  if (params.fullName || handle || (cleanAccounts && cleanAccounts.length > 0)) {
    await db
      .update(creators)
      .set(creatorUpdate)
      .where(eq(creators.userId, params.userId));
  }

  return mapUserProfileRow(updated);
}

export async function listAllUserProfiles(): Promise<UserProfileRecord[]> {
  const db = getPostgresDb();
  const rows = await db
    .select()
    .from(userProfiles)
    .orderBy(desc(userProfiles.createdAt));
  return rows.map(mapUserProfileRow);
}

export interface KreatorBrandRateSummary {
  readonly brandId: string;
  readonly brandName: string;
  readonly brandNiche: string;
  readonly handle: string;
  readonly platform: string;
  readonly tier: string;
  readonly defaultBaseFeeIdr: bigint;
  readonly defaultCommissionBps: number;
}

export async function getKreatorPortalPayload(params: {
  readonly userId: string;
  readonly creatorHandle: string | null;
  readonly filterBrandId?: string | null;
  readonly isPlatformDeveloper?: boolean;
}): Promise<{
  readonly memberships: readonly BrandMembershipRecord[];
  readonly campaigns: readonly {
    readonly id: string;
    readonly brandId: string;
    readonly brandName: string;
    readonly name: string;
    readonly niche: string;
    readonly rulebookPreset: RulebookPresetId;
    readonly rulebookName: string;
    readonly briefSummary: string;
    readonly isPublic: boolean;
  }[];
  readonly publicCampaigns: readonly PublicCampaignListing[];
  readonly applications: readonly CampaignApplicationRecord[];
  readonly submissions: readonly (SubmissionRecord & {
    readonly brandRevisionNote: string | null;
    readonly approvedDirective: CutFixDirective | null;
  })[];
  readonly batches: readonly PayoutBatchRecord[];
  readonly brandRates: readonly KreatorBrandRateSummary[];
  readonly creatorProfile: {
    readonly handle: string;
    readonly platform: string;
    readonly tier: string;
    readonly defaultBaseFeeIdr: bigint;
    readonly defaultCommissionBps: number;
  } | null;
}> {
  const db = getPostgresDb();
  const [memberships, publicCampaigns, applications] = await Promise.all([
    listUserBrandMemberships(params.userId),
    listPublicCampaignsForCreator(params.userId),
    listUserCampaignApplications(params.userId),
  ]);

  let accessibleBrandIds = memberships
    .filter((m) => m.status === "active")
    .map((m) => m.brandId);

  if (params.isPlatformDeveloper && accessibleBrandIds.length === 0) {
    const allBrands = await listAllBrands();
    accessibleBrandIds = allBrands.map((b) => b.id);
  }

  const scopedBrandIds =
    params.filterBrandId && accessibleBrandIds.includes(params.filterBrandId)
      ? [params.filterBrandId]
      : accessibleBrandIds;

  const brandCampaigns = await listCampaignsForBrandIds(scopedBrandIds);

  const creatorRows =
    scopedBrandIds.length > 0
      ? await db
          .select({
            creator: creators,
            brand: brands,
          })
          .from(creators)
          .innerJoin(brands, eq(creators.brandId, brands.id))
          .where(
            and(
              inArray(creators.brandId, scopedBrandIds),
              params.creatorHandle
                ? sql`(${creators.userId} = ${params.userId} OR lower(${creators.handle}) = ${params.creatorHandle.toLowerCase()})`
                : eq(creators.userId, params.userId),
            ),
          )
      : [];

  const creatorIds = creatorRows.map((c) => c.creator.id);
  const creatorMap = new Map(creatorRows.map((c) => [c.creator.id, c]));

  let subRows: (typeof submissions.$inferSelect)[] = [];
  let batchRows: (typeof payoutBatches.$inferSelect)[] = [];
  if (creatorIds.length > 0) {
    [subRows, batchRows] = await Promise.all([
      db
        .select()
        .from(submissions)
        .where(inArray(submissions.creatorId, creatorIds))
        .orderBy(desc(submissions.createdAt)),
      db
        .select()
        .from(payoutBatches)
        .where(inArray(payoutBatches.creatorId, creatorIds))
        .orderBy(desc(payoutBatches.createdAt)),
    ]);
  }

  const approvalRows =
    subRows.length > 0
      ? await db
          .select()
          .from(approvalRequests)
          .where(inArray(approvalRequests.submissionId, subRows.map((s) => s.id)))
          .orderBy(desc(approvalRequests.createdAt))
      : [];

  const enrichedSubs = subRows.map((row) => {
    const approvedReq = approvalRows.find(
      (a) => a.submissionId === row.id && a.status === "APPROVED",
    );
    const cr = creatorMap.get(row.creatorId);
    return {
      id: row.id,
      brandId: row.brandId,
      brandName: cr?.brand.name ?? "Brand",
      campaignId: row.campaignId,
      creatorId: row.creatorId,
      creatorHandle: cr?.creator.handle ?? params.creatorHandle ?? "@kreator",
      parentSubmissionId: row.parentSubmissionId,
      version: row.version,
      sourceEngine: row.sourceEngine as SubmissionRecord["sourceEngine"],
      caption: row.caption,
      durationSec: row.durationSec,
      storagePath: row.storagePath,
      videoMimeType: row.videoMimeType,
      fileSizeBytes: row.fileSizeBytes,
      frames: Array.isArray(row.frames) ? (row.frames as SubmissionRecord["frames"]) : [],
      status: row.status as SubmissionRecord["status"],
      complianceScore: row.complianceScore,
      violations: Array.isArray(row.violations)
        ? (row.violations as SubmissionRecord["violations"])
        : [],
      inspectionArtifact: (row.inspectionArtifact as SubmissionRecord["inspectionArtifact"]) ?? null,
      createdAt: row.createdAt.toISOString(),
      brandRevisionNote: approvedReq?.draftMessage ?? null,
      approvedDirective: (approvedReq?.cutFixDirective as CutFixDirective | null) ?? null,
    };
  });

  const mappedBatches: PayoutBatchRecord[] = batchRows.map((row) => {
    const cr = creatorMap.get(row.creatorId);
    return {
      id: row.id,
      brandId: row.brandId,
      brandName: cr?.brand.name ?? "Brand",
      campaignId: row.campaignId,
      creatorId: row.creatorId,
      creatorHandle: cr?.creator.handle ?? params.creatorHandle ?? "@kreator",
      creatorInitials: cr?.creator.initials ?? "KR",
      creatorTier: cr?.creator.tier ?? "Kreator & Afiliator",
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
      orderStats: row.orderStats as PayoutBatchRecord["orderStats"],
      anomalies: Array.isArray(row.anomalies)
        ? (row.anomalies as PayoutBatchRecord["anomalies"])
        : [],
      phaseACleared: row.phaseACleared,
      status: row.status as PayoutBatchRecord["status"],
      createdAt: row.createdAt.toISOString(),
    };
  });

  const brandRates: KreatorBrandRateSummary[] = creatorRows.map((r) => ({
    brandId: r.brand.id,
    brandName: r.brand.name,
    brandNiche: r.brand.niche,
    handle: r.creator.handle,
    platform: r.creator.platform,
    tier: r.creator.tier,
    defaultBaseFeeIdr: BigInt(r.creator.defaultBaseFeeIdr ?? 0),
    defaultCommissionBps: r.creator.defaultCommissionBps,
  }));

  const primary = creatorRows[0]?.creator ?? null;

  return {
    memberships,
    campaigns: brandCampaigns.map((c) => {
      const rb = getRulebookPreset(c.rulebookPreset);
      return {
        id: c.id,
        brandId: c.brandId,
        brandName: c.brandName,
        name: c.name,
        niche: c.niche,
        rulebookPreset: c.rulebookPreset,
        rulebookName: rb.name,
        briefSummary: rb.briefSummary,
        isPublic: c.isPublic,
      };
    }),
    publicCampaigns,
    applications,
    submissions: enrichedSubs,
    batches: mappedBatches,
    brandRates,
    creatorProfile: primary
      ? {
          handle: primary.handle,
          platform: primary.platform,
          tier: primary.tier,
          defaultBaseFeeIdr: BigInt(primary.defaultBaseFeeIdr ?? 0),
          defaultCommissionBps: primary.defaultCommissionBps,
        }
      : null,
  };
}

export async function getDeveloperDiagnosticsPayload(
  filterBrandId?: string | null,
): Promise<{
  readonly brands: readonly BrandRecord[];
  readonly selectedBrandId: string | null;
  readonly tableCounts: Readonly<Record<string, number>>;
  readonly recentRuns: readonly AgentRunRecord[];
  readonly recentAuditLogs: readonly AuditLogRecord[];
  readonly recentApprovals: readonly ApprovalRequestRecord[];
  readonly users: readonly UserProfileRecord[];
}> {
  const db = getPostgresDb();
  const allBrands = await listAllBrands();
  const scopedBrandId =
    filterBrandId && allBrands.some((b) => b.id === filterBrandId) ? filterBrandId : null;

  const [
    cBrands,
    cMemberships,
    cInvites,
    cApps,
    cUsers,
    cCamps,
    cCreators,
    cSubs,
    cRuns,
    cTools,
    cApprovals,
    cExc,
    cBatches,
    cLogs,
    runRows,
    logRows,
    approvalRows,
    users,
  ] = await Promise.all([
    db.select({ c: sql<number>`count(*)::int` }).from(brands),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(brandMemberships).where(eq(brandMemberships.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(brandMemberships),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(brandInvites).where(eq(brandInvites.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(brandInvites),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(campaignApplications).where(eq(campaignApplications.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(campaignApplications),
    db.select({ c: sql<number>`count(*)::int` }).from(userProfiles),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(campaigns).where(eq(campaigns.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(campaigns),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(creators).where(eq(creators.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(creators),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(submissions).where(eq(submissions.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(submissions),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(agentRuns).where(eq(agentRuns.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(agentRuns),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(toolCallLogs).where(eq(toolCallLogs.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(toolCallLogs),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(approvalRequests).where(eq(approvalRequests.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(approvalRequests),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(brandExceptions).where(eq(brandExceptions.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(brandExceptions),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(payoutBatches).where(eq(payoutBatches.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(payoutBatches),
    scopedBrandId
      ? db.select({ c: sql<number>`count(*)::int` }).from(auditLogs).where(eq(auditLogs.brandId, scopedBrandId))
      : db.select({ c: sql<number>`count(*)::int` }).from(auditLogs),
    scopedBrandId
      ? db.select().from(agentRuns).where(eq(agentRuns.brandId, scopedBrandId)).orderBy(desc(agentRuns.createdAt)).limit(15)
      : db.select().from(agentRuns).orderBy(desc(agentRuns.createdAt)).limit(15),
    scopedBrandId
      ? db.select().from(auditLogs).where(eq(auditLogs.brandId, scopedBrandId)).orderBy(desc(auditLogs.createdAt)).limit(30)
      : db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(30),
    scopedBrandId
      ? db
          .select({ approval: approvalRequests, handle: creators.handle })
          .from(approvalRequests)
          .leftJoin(creators, eq(approvalRequests.creatorId, creators.id))
          .where(eq(approvalRequests.brandId, scopedBrandId))
          .orderBy(desc(approvalRequests.createdAt))
          .limit(15)
      : db
          .select({ approval: approvalRequests, handle: creators.handle })
          .from(approvalRequests)
          .leftJoin(creators, eq(approvalRequests.creatorId, creators.id))
          .orderBy(desc(approvalRequests.createdAt))
          .limit(15),
    listAllUserProfiles(),
  ]);

  const runIds = runRows.map((r) => r.id);
  const toolRows =
    runIds.length > 0
      ? await db
          .select()
          .from(toolCallLogs)
          .where(inArray(toolCallLogs.agentRunId, runIds))
          .orderBy(toolCallLogs.sequenceNo)
      : [];

  const callsByRun = new Map<string, ToolCallTraceEntry[]>();
  for (const t of toolRows) {
    const arr = callsByRun.get(t.agentRunId) ?? [];
    arr.push({
      id: t.id,
      agentRunId: t.agentRunId,
      sequenceNo: t.sequenceNo,
      toolName: t.toolName as ToolName,
      tier: t.tier as ToolTier,
      executionStatus: t.executionStatus as ToolCallTraceEntry["executionStatus"],
      args: (t.args as Record<string, unknown>) ?? {},
      argsSha256: t.argsSha256,
      summary: t.summary || t.policyReason || "",
      latencyMs: t.latencyMs,
      createdAt: t.createdAt.toISOString(),
    });
    callsByRun.set(t.agentRunId, arr);
  }

  return {
    brands: allBrands,
    selectedBrandId: scopedBrandId,
    tableCounts: {
      brands: cBrands[0]?.c ?? 0,
      brand_memberships: cMemberships[0]?.c ?? 0,
      brand_invites: cInvites[0]?.c ?? 0,
      campaign_applications: cApps[0]?.c ?? 0,
      user_profiles: cUsers[0]?.c ?? 0,
      campaigns: cCamps[0]?.c ?? 0,
      creators: cCreators[0]?.c ?? 0,
      submissions: cSubs[0]?.c ?? 0,
      agent_runs: cRuns[0]?.c ?? 0,
      tool_call_logs: cTools[0]?.c ?? 0,
      approval_requests: cApprovals[0]?.c ?? 0,
      brand_exceptions: cExc[0]?.c ?? 0,
      payout_batches: cBatches[0]?.c ?? 0,
      audit_logs: cLogs[0]?.c ?? 0,
    },
    recentRuns: runRows.map((r) => ({
      id: r.id,
      campaignId: r.campaignId,
      submissionId: r.submissionId,
      creatorId: r.creatorId,
      phase: r.phase as AgentRunRecord["phase"],
      status: r.status as AgentRunRecord["status"],
      iteration: r.iteration,
      geminiInteractionId: r.geminiInteractionId,
      modelId: r.modelId,
      triggerSource: r.triggerSource,
      humanFeedback: r.humanFeedback,
      toolCalls: callsByRun.get(r.id) ?? [],
      createdAt: r.createdAt.toISOString(),
    })),
    recentAuditLogs: logRows.map((row) => ({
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
    })),
    recentApprovals: approvalRows.map((r) => ({
      id: r.approval.id,
      agentRunId: r.approval.agentRunId,
      campaignId: r.approval.campaignId,
      submissionId: r.approval.submissionId,
      creatorId: r.approval.creatorId,
      creatorHandle: r.handle ?? "@creator",
      payoutBatchId: r.approval.payoutBatchId,
      type: r.approval.type as ApprovalRequestRecord["type"],
      gateType: r.approval.gateType as ApprovalRequestRecord["gateType"],
      toolName: r.approval.toolName as ToolName,
      idempotencyKey: r.approval.idempotencyKey,
      iteration: r.approval.iteration,
      status: r.approval.status as ApprovalRequestRecord["status"],
      title: r.approval.title,
      riskSummary: r.approval.riskSummary,
      evidenceSummary: r.approval.evidenceSummary,
      beforeLabel: r.approval.beforeLabel,
      afterLabel: r.approval.afterLabel,
      draftMessage: r.approval.draftMessage,
      cutFixDirective: (r.approval.cutFixDirective as CutFixDirective | null) ?? null,
      proposedArgs: (r.approval.proposedArgs as Record<string, unknown>) ?? {},
      proposedArgsSha256: r.approval.proposedArgsSha256,
      decidedBy: r.approval.decidedBy,
      decidedAt: r.approval.decidedAt ? r.approval.decidedAt.toISOString() : null,
      createdAt: r.approval.createdAt.toISOString(),
    })),
    users,
  };
}

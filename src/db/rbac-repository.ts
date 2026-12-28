import { eq, desc, sql } from "drizzle-orm";
import { getPostgresDb } from "./client";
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
  userProfiles,
} from "./schema";
import { ApiError } from "@/lib/errors";
import { normalizeAppRole, type AppRole } from "@/lib/roles";
import { getRulebookPreset } from "@/services/compliance/rulebooks";
import type {
  AgentRunRecord,
  ApprovalRequestRecord,
  AuditLogRecord,
  CampaignRecord,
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
  readonly createdAt: string;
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
}): Promise<UserProfileRecord> {
  const db = getPostgresDb();
  const existing = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.id, params.id))
    .limit(1);

  if (existing[0]) {
    return {
      id: existing[0].id,
      email: existing[0].email,
      fullName: existing[0].fullName,
      role: normalizeAppRole(existing[0].role, "kreator"),
      creatorHandle: existing[0].creatorHandle,
      createdAt: existing[0].createdAt.toISOString(),
    };
  }

  const role = normalizeAppRole(params.metadataRole, "kreator");
  const handle = normalizeHandle(params.metadataHandle);
  const [inserted] = await db
    .insert(userProfiles)
    .values({
      id: params.id,
      email: params.email,
      fullName: params.fallbackName,
      role,
      creatorHandle: handle,
    })
    .onConflictDoUpdate({
      target: userProfiles.id,
      set: {
        email: params.email,
        updatedAt: new Date(),
      },
    })
    .returning();

  return {
    id: inserted.id,
    email: inserted.email,
    fullName: inserted.fullName,
    role: normalizeAppRole(inserted.role, "kreator"),
    creatorHandle: inserted.creatorHandle,
    createdAt: inserted.createdAt.toISOString(),
  };
}

export async function updateOwnUserProfile(params: {
  readonly userId: string;
  readonly fullName?: string;
  readonly creatorHandle?: string | null;
}): Promise<UserProfileRecord> {
  const db = getPostgresDb();
  const handle = normalizeHandle(params.creatorHandle);
  const values: Partial<typeof userProfiles.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (params.fullName && params.fullName.trim().length >= 2) {
    values.fullName = params.fullName.trim();
  }
  if (params.creatorHandle !== undefined) {
    values.creatorHandle = handle;
  }

  const [updated] = await db
    .update(userProfiles)
    .set(values)
    .where(eq(userProfiles.id, params.userId))
    .returning();

  if (!updated) {
    throw new ApiError(404, "PROFILE_NOT_FOUND", "Profil pengguna tidak ditemukan.");
  }

  // Link matching creator row to this user_id for kreator/affiliator lookup
  if (handle) {
    const existingCreators = await db
      .select()
      .from(creators)
      .where(sql`lower(${creators.handle}) = ${handle}`)
      .limit(1);

    if (existingCreators[0]) {
      await db
        .update(creators)
        .set({ userId: params.userId })
        .where(eq(creators.id, existingCreators[0].id));
    } else {
      const initials =
        updated.fullName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((s) => s[0]?.toUpperCase() ?? "")
          .join("")
          .slice(0, 4) || "CR";

      await db.insert(creators).values({
        ownerId: params.userId,
        userId: params.userId,
        handle,
        displayName: updated.fullName,
        initials,
        tier: "Kreator Mikro",
        platform: "tiktok_shop",
        defaultBaseFeeIdr: 0n,
        defaultCommissionBps: 1000,
      });
    }
  }

  return {
    id: updated.id,
    email: updated.email,
    fullName: updated.fullName,
    role: normalizeAppRole(updated.role, "kreator"),
    creatorHandle: updated.creatorHandle,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function listAllUserProfiles(): Promise<UserProfileRecord[]> {
  const db = getPostgresDb();
  const rows = await db
    .select()
    .from(userProfiles)
    .orderBy(desc(userProfiles.createdAt));
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    fullName: r.fullName,
    role: normalizeAppRole(r.role, "kreator"),
    creatorHandle: r.creatorHandle,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function updateMemberRole(params: {
  readonly actorId: string;
  readonly targetUserId: string;
  readonly nextRole: AppRole;
}): Promise<UserProfileRecord> {
  const db = getPostgresDb();
  const targetRows = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.id, params.targetUserId))
    .limit(1);
  const target = targetRows[0];
  if (!target) {
    throw new ApiError(404, "USER_NOT_FOUND", "Akun anggota tidak ditemukan.");
  }

  if (target.role === "owner" && params.nextRole !== "owner") {
    const owners = await db
      .select({ id: userProfiles.id })
      .from(userProfiles)
      .where(eq(userProfiles.role, "owner"));
    if (owners.length <= 1) {
      throw new ApiError(
        409,
        "LAST_OWNER_REQUIRED",
        "Minimal harus ada satu akun Owner Brand aktif di sistem.",
      );
    }
  }

  const [updated] = await db
    .update(userProfiles)
    .set({ role: params.nextRole, updatedAt: new Date() })
    .where(eq(userProfiles.id, params.targetUserId))
    .returning();

  return {
    id: updated.id,
    email: updated.email,
    fullName: updated.fullName,
    role: normalizeAppRole(updated.role, "kreator"),
    creatorHandle: updated.creatorHandle,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function listAllWorkspaceCampaigns(): Promise<CampaignRecord[]> {
  const db = getPostgresDb();
  const rows = await db.select().from(campaigns).orderBy(desc(campaigns.createdAt));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    niche: row.niche,
    rulebookPreset: row.rulebookPreset as RulebookPresetId,
    autonomyPolicy: row.autonomyPolicy as CampaignRecord["autonomyPolicy"],
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function getKreatorPortalPayload(params: {
  readonly userId: string;
  readonly creatorHandle: string | null;
}): Promise<{
  readonly campaigns: readonly {
    readonly id: string;
    readonly name: string;
    readonly niche: string;
    readonly rulebookPreset: RulebookPresetId;
    readonly rulebookName: string;
    readonly briefSummary: string;
  }[];
  readonly submissions: readonly (SubmissionRecord & {
    readonly brandRevisionNote: string | null;
    readonly approvedDirective: CutFixDirective | null;
  })[];
  readonly batches: readonly PayoutBatchRecord[];
  readonly creatorProfile: {
    readonly handle: string;
    readonly platform: string;
    readonly tier: string;
    readonly defaultBaseFeeIdr: bigint;
    readonly defaultCommissionBps: number;
  } | null;
}> {
  const db = getPostgresDb();
  const allCampaigns = await listAllWorkspaceCampaigns();

  const matchingCreators = await db
    .select()
    .from(creators)
    .where(
      params.creatorHandle
        ? sql`${creators.userId} = ${params.userId} OR lower(${creators.handle}) = ${params.creatorHandle.toLowerCase()}`
        : eq(creators.userId, params.userId),
    );

  const creatorIds = matchingCreators.map((c) => c.id);
  const creatorMap = new Map(matchingCreators.map((c) => [c.id, c]));

  let subRows: (typeof submissions.$inferSelect)[] = [];
  let batchRows: (typeof payoutBatches.$inferSelect)[] = [];
  if (creatorIds.length > 0) {
    const idTuple = sql.join(
      creatorIds.map((id) => sql`${id}`),
      sql`, `,
    );
    [subRows, batchRows] = await Promise.all([
      db
        .select()
        .from(submissions)
        .where(sql`${submissions.creatorId} IN (${idTuple})`)
        .orderBy(desc(submissions.createdAt)),
      db
        .select()
        .from(payoutBatches)
        .where(sql`${payoutBatches.creatorId} IN (${idTuple})`)
        .orderBy(desc(payoutBatches.createdAt)),
    ]);
  }

  const approvalRows =
    subRows.length > 0
      ? await db
          .select()
          .from(approvalRequests)
          .where(
            sql`${approvalRequests.submissionId} IN (${sql.join(
              subRows.map((s) => sql`${s.id}`),
              sql`, `,
            )})`,
          )
          .orderBy(desc(approvalRequests.createdAt))
      : [];

  const enrichedSubs = subRows.map((row) => {
    const approvedReq = approvalRows.find(
      (a) => a.submissionId === row.id && a.status === "APPROVED",
    );
    const cr = creatorMap.get(row.creatorId);
    return {
      id: row.id,
      campaignId: row.campaignId,
      creatorId: row.creatorId,
      creatorHandle: cr?.handle ?? params.creatorHandle ?? "@kreator",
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
      campaignId: row.campaignId,
      creatorId: row.creatorId,
      creatorHandle: cr?.handle ?? params.creatorHandle ?? "@kreator",
      creatorInitials: cr?.initials ?? "KR",
      creatorTier: cr?.tier ?? "Kreator & Afiliator",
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

  const primary = matchingCreators[0] ?? null;

  return {
    campaigns: allCampaigns.map((c) => {
      const rb = getRulebookPreset(c.rulebookPreset);
      return {
        id: c.id,
        name: c.name,
        niche: c.niche,
        rulebookPreset: c.rulebookPreset,
        rulebookName: rb.name,
        briefSummary: rb.briefSummary,
      };
    }),
    submissions: enrichedSubs,
    batches: mappedBatches,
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

export async function getAffiliatorPortalPayload(params: {
  readonly userId: string;
  readonly creatorHandle: string | null;
}): Promise<{
  readonly campaigns: readonly {
    readonly id: string;
    readonly name: string;
    readonly niche: string;
    readonly briefSummary: string;
  }[];
  readonly batches: readonly PayoutBatchRecord[];
  readonly creatorProfile: {
    readonly handle: string;
    readonly platform: string;
    readonly tier: string;
    readonly defaultBaseFeeIdr: bigint;
    readonly defaultCommissionBps: number;
  } | null;
}> {
  const db = getPostgresDb();
  const allCampaigns = await listAllWorkspaceCampaigns();

  const matchingCreators = await db
    .select()
    .from(creators)
    .where(
      params.creatorHandle
        ? sql`${creators.userId} = ${params.userId} OR lower(${creators.handle}) = ${params.creatorHandle.toLowerCase()}`
        : eq(creators.userId, params.userId),
    );

  const creatorIds = matchingCreators.map((c) => c.id);
  const creatorMap = new Map(matchingCreators.map((c) => [c.id, c]));

  let batchRows: (typeof payoutBatches.$inferSelect)[] = [];
  if (creatorIds.length > 0) {
    batchRows = await db
      .select()
      .from(payoutBatches)
      .where(sql`${payoutBatches.creatorId} IN (${sql.join(creatorIds.map((id) => sql`${id}`), sql`, `)})`)
      .orderBy(desc(payoutBatches.createdAt));
  }

  const mappedBatches: PayoutBatchRecord[] = batchRows.map((row) => {
    const cr = creatorMap.get(row.creatorId);
    return {
      id: row.id,
      campaignId: row.campaignId,
      creatorId: row.creatorId,
      creatorHandle: cr?.handle ?? params.creatorHandle ?? "@affiliator",
      creatorInitials: cr?.initials ?? "AF",
      creatorTier: cr?.tier ?? "Afiliator",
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

  const primary = matchingCreators[0] ?? null;

  return {
    campaigns: allCampaigns.map((c) => ({
      id: c.id,
      name: c.name,
      niche: c.niche,
      briefSummary: getRulebookPreset(c.rulebookPreset).briefSummary,
    })),
    batches: mappedBatches,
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

export async function getDeveloperDiagnosticsPayload(): Promise<{
  readonly tableCounts: Readonly<Record<string, number>>;
  readonly recentRuns: readonly AgentRunRecord[];
  readonly recentAuditLogs: readonly AuditLogRecord[];
  readonly recentApprovals: readonly ApprovalRequestRecord[];
  readonly users: readonly UserProfileRecord[];
}> {
  const db = getPostgresDb();

  const [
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
    db.select({ c: sql<number>`count(*)::int` }).from(userProfiles),
    db.select({ c: sql<number>`count(*)::int` }).from(campaigns),
    db.select({ c: sql<number>`count(*)::int` }).from(creators),
    db.select({ c: sql<number>`count(*)::int` }).from(submissions),
    db.select({ c: sql<number>`count(*)::int` }).from(agentRuns),
    db.select({ c: sql<number>`count(*)::int` }).from(toolCallLogs),
    db.select({ c: sql<number>`count(*)::int` }).from(approvalRequests),
    db.select({ c: sql<number>`count(*)::int` }).from(brandExceptions),
    db.select({ c: sql<number>`count(*)::int` }).from(payoutBatches),
    db.select({ c: sql<number>`count(*)::int` }).from(auditLogs),
    db.select().from(agentRuns).orderBy(desc(agentRuns.createdAt)).limit(15),
    db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(30),
    db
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
          .where(sql`${toolCallLogs.agentRunId} IN (${sql.join(runIds.map((id) => sql`${id}`), sql`, `)})`)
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
    tableCounts: {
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

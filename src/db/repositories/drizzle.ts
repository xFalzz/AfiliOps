import { createHash } from 'node:crypto';
import { and, desc, eq, gt, isNull, max, ne, or, sql } from 'drizzle-orm';
import type { AfiliOpsDb } from '@/db/client';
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
} from '@/db/schema';
import { redactSensitiveObject } from '@/lib/security/redactor';
import type { AppendAuditLogInput, RepositoryBundle } from './interfaces';

const AUDIT_CHAIN_LOCK_ID = 732419;

export function computeCanonicalAuditHash(
  prevHash: string | null,
  fields: Readonly<{
    createdAtIso: string;
    campaignId: string | null;
    agentRunId: string | null;
    actorType: string;
    actorId: string;
    eventType: string;
    entityType: string;
    entityId: string;
    requestId: string | null;
    payloadBefore: Readonly<Record<string, unknown>> | null;
    payloadAfter: Readonly<Record<string, unknown>> | null;
  }>,
): string {
  return createHash('sha256')
    .update(`${prevHash ?? 'GENESIS'}:${JSON.stringify(fields)}`)
    .digest('hex');
}

export function createDrizzleRepositories(db: AfiliOpsDb): RepositoryBundle {
  return {
    campaigns: {
      async create(input) {
        const [row] = await db.insert(campaigns).values(input).returning();
        if (!row) throw new Error('Failed to create campaign');
        return row;
      },
      async findById(id) {
        const [row] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
        return row ?? null;
      },
      async findBySlug(slug) {
        const [row] = await db.select().from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
        return row ?? null;
      },
      async listAll(limit = 50) {
        if (limit <= 0) return [];
        return db.select().from(campaigns).orderBy(desc(campaigns.createdAt)).limit(limit);
      },
      async updatePolicy(id, policy) {
        const [row] = await db
          .update(campaigns)
          .set({ autonomyPolicy: policy, updatedAt: new Date() })
          .where(eq(campaigns.id, id))
          .returning();
        return row ?? null;
      },
    },

    creators: {
      async create(input) {
        const normalized = { ...input, handle: input.handle.trim().toLowerCase() };
        const [row] = await db.insert(creators).values(normalized).returning();
        if (!row) throw new Error('Failed to create creator');
        return row;
      },
      async findById(id) {
        const [row] = await db.select().from(creators).where(eq(creators.id, id)).limit(1);
        return row ?? null;
      },
      async findByHandle(handle) {
        const normalized = handle.trim().toLowerCase();
        const [row] = await db
          .select()
          .from(creators)
          .where(sql`lower(${creators.handle}) = ${normalized}`)
          .limit(1);
        return row ?? null;
      },
      async listAll(limit = 50) {
        if (limit <= 0) return [];
        return db.select().from(creators).orderBy(desc(creators.createdAt)).limit(limit);
      },
      async flagHighRisk(id, riskTier, reason) {
        const [row] = await db
          .update(creators)
          .set({
            riskTier,
            isFlagged: riskTier === 'high_risk',
            flaggedReason: reason,
            updatedAt: new Date(),
          })
          .where(eq(creators.id, id))
          .returning();
        return row ?? null;
      },
    },

    submissions: {
      async create(input) {
        const [row] = await db.insert(submissions).values(input).returning();
        if (!row) throw new Error('Failed to create submission');
        return row;
      },
      async findById(id) {
        const [row] = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
        return row ?? null;
      },
      async findByCampaignAndCreator(campaignId, creatorId) {
        return db
          .select()
          .from(submissions)
          .where(and(eq(submissions.campaignId, campaignId), eq(submissions.creatorId, creatorId)))
          .orderBy(desc(submissions.createdAt));
      },
      async getMaxLineageVersion(parentId) {
        const [parent] = await db
          .select({ version: submissions.version })
          .from(submissions)
          .where(eq(submissions.id, parentId))
          .limit(1);
        const [childMax] = await db
          .select({ maxVer: max(submissions.version) })
          .from(submissions)
          .where(eq(submissions.parentSubmissionId, parentId));
        return Math.max(parent?.version ?? 0, childMax?.maxVer ?? 0);
      },
      async updateAuditResult(id, update) {
        const [row] = await db
          .update(submissions)
          .set({
            status: update.status,
            complianceScore: update.complianceScore,
            violations: update.violations,
            inspectionArtifact: update.inspectionArtifact,
            updatedAt: new Date(),
          })
          .where(eq(submissions.id, id))
          .returning();
        return row ?? null;
      },
      async updateStatus(id, status) {
        const [row] = await db
          .update(submissions)
          .set({ status, updatedAt: new Date() })
          .where(eq(submissions.id, id))
          .returning();
        return row ?? null;
      },
    },

    agentRuns: {
      async create(input) {
        const now = new Date();
        const [row] = await db
          .insert(agentRuns)
          .values({ ...input, startedAt: input.startedAt ?? now })
          .returning();
        if (!row) throw new Error('Failed to create agent run');
        return row;
      },
      async findById(id) {
        const [row] = await db.select().from(agentRuns).where(eq(agentRuns.id, id)).limit(1);
        return row ?? null;
      },
      async updateStatus(id, status, finalOutput, errorSummary) {
        const isTerminal =
          status === 'COMPLETED' ||
          status === 'FAILED' ||
          status === 'CANCELLED' ||
          status === 'ROLLED_BACK';
        const [row] = await db
          .update(agentRuns)
          .set({
            status,
            ...(finalOutput !== undefined ? { finalOutput } : {}),
            ...(errorSummary !== undefined ? { errorSummary } : {}),
            ...(isTerminal ? { completedAt: new Date() } : {}),
            updatedAt: new Date(),
          })
          .where(eq(agentRuns.id, id))
          .returning();
        return row ?? null;
      },
    },

    toolCallLogs: {
      async create(input) {
        const [row] = await db.insert(toolCallLogs).values(input).returning();
        if (!row) throw new Error('Failed to create tool call log');
        return row;
      },
      async findByRunId(agentRunId) {
        return db
          .select()
          .from(toolCallLogs)
          .where(eq(toolCallLogs.agentRunId, agentRunId))
          .orderBy(toolCallLogs.sequenceNo);
      },
    },

    approvalRequests: {
      async create(input) {
        const [row] = await db.insert(approvalRequests).values(input).returning();
        if (!row) throw new Error('Failed to create approval request');
        return row;
      },
      async findById(id) {
        const [row] = await db
          .select()
          .from(approvalRequests)
          .where(eq(approvalRequests.id, id))
          .limit(1);
        return row ?? null;
      },
      async findMany(filter) {
        const limit = filter?.limit ?? 50;
        if (limit <= 0) return [];
        const query = filter?.status
          ? db
              .select()
              .from(approvalRequests)
              .where(eq(approvalRequests.status, filter.status))
          : db.select().from(approvalRequests);
        return query.orderBy(desc(approvalRequests.createdAt)).limit(limit);
      },
      async transitionDecision(input) {
        const now = new Date();
        const [row] = await db
          .update(approvalRequests)
          .set({
            status: input.status,
            decision: input.decision,
            decidedBy: input.decidedBy,
            decisionNote: input.decisionNote,
            decidedAt: now,
            executedAt:
              input.status === 'APPROVED' || input.status === 'OVERRIDDEN_WITH_EXCEPTION'
                ? now
                : null,
            executionResult: input.executionResult ?? null,
            version: input.expectedVersion + 1,
            updatedAt: now,
          })
          .where(
            and(
              eq(approvalRequests.id, input.id),
              eq(approvalRequests.status, 'WAITING_HUMAN_APPROVAL'),
              eq(approvalRequests.version, input.expectedVersion),
            ),
          )
          .returning();
        return row ?? null;
      },
      async markRolledBack(id, expectedVersion, note) {
        const [row] = await db
          .update(approvalRequests)
          .set({
            status: 'ROLLED_BACK',
            decisionNote: note,
            version: expectedVersion + 1,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(approvalRequests.id, id),
              ne(approvalRequests.status, 'ROLLED_BACK'),
              ne(approvalRequests.status, 'WAITING_HUMAN_APPROVAL'),
              eq(approvalRequests.version, expectedVersion),
            ),
          )
          .returning();
        return row ?? null;
      },
    },

    brandExceptions: {
      async create(input) {
        const [row] = await db.insert(brandExceptions).values(input).returning();
        if (!row) throw new Error('Failed to create brand exception');
        return row;
      },
      async findActiveByCampaign(campaignId) {
        const now = new Date();
        return db
          .select()
          .from(brandExceptions)
          .where(
            and(
              eq(brandExceptions.campaignId, campaignId),
              eq(brandExceptions.isActive, true),
              or(isNull(brandExceptions.expiresAt), gt(brandExceptions.expiresAt, now)),
            ),
          );
      },
      async revokeByApprovalId(approvalId, reason) {
        const rows = await db
          .update(brandExceptions)
          .set({ isActive: false, revokedAt: new Date(), revokedReason: reason })
          .where(
            and(
              eq(brandExceptions.sourceApprovalId, approvalId),
              eq(brandExceptions.isActive, true),
            ),
          )
          .returning({ id: brandExceptions.id });
        return rows.length;
      },
    },

    payoutBatches: {
      async create(input) {
        const [row] = await db.insert(payoutBatches).values(input).returning();
        if (!row) throw new Error('Failed to create payout batch');
        return row;
      },
      async findById(id) {
        const [row] = await db
          .select()
          .from(payoutBatches)
          .where(eq(payoutBatches.id, id))
          .limit(1);
        return row ?? null;
      },
      async findByIdempotencyTuple(campaignId, creatorId, period) {
        const [row] = await db
          .select()
          .from(payoutBatches)
          .where(
            and(
              eq(payoutBatches.campaignId, campaignId),
              eq(payoutBatches.creatorId, creatorId),
              eq(payoutBatches.period, period),
            ),
          )
          .limit(1);
        return row ?? null;
      },
      async findMany(filter) {
        const limit = filter?.limit ?? 50;
        if (limit <= 0) return [];
        const conditions = [];
        if (filter?.campaignId) conditions.push(eq(payoutBatches.campaignId, filter.campaignId));
        if (filter?.status) conditions.push(eq(payoutBatches.status, filter.status));
        const base =
          conditions.length > 0
            ? db
                .select()
                .from(payoutBatches)
                .where(and(...conditions))
            : db.select().from(payoutBatches);
        return base.orderBy(desc(payoutBatches.createdAt)).limit(limit);
      },
      async updateStatus(id, status, meta) {
        const [row] = await db
          .update(payoutBatches)
          .set({
            status,
            ...(meta && 'releasedBy' in meta ? { releasedBy: meta.releasedBy ?? null } : {}),
            ...(meta && 'releasedAt' in meta ? { releasedAt: meta.releasedAt ?? null } : {}),
            updatedAt: new Date(),
          })
          .where(eq(payoutBatches.id, id))
          .returning();
        return row ?? null;
      },
    },

    auditLogs: {
      async append(input: AppendAuditLogInput) {
        return db.transaction(async (tx) => {
          await tx.execute(sql`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_ID})`);
          const [latest] = await tx
            .select({ entryHash: auditLogs.entryHash })
            .from(auditLogs)
            .orderBy(desc(auditLogs.seqId))
            .limit(1);

          const prevHash = latest?.entryHash ?? null;
          const now = new Date();
          const safeBefore = input.payloadBefore ? redactSensitiveObject(input.payloadBefore) : null;
          const safeAfter = input.payloadAfter ? redactSensitiveObject(input.payloadAfter) : null;
          const entryHash = computeCanonicalAuditHash(prevHash, {
            createdAtIso: now.toISOString(),
            campaignId: input.campaignId ?? null,
            agentRunId: input.agentRunId ?? null,
            actorType: input.actorType,
            actorId: input.actorId,
            eventType: input.eventType,
            entityType: input.entityType,
            entityId: input.entityId,
            requestId: input.requestId ?? null,
            payloadBefore: safeBefore,
            payloadAfter: safeAfter,
          });

          const [row] = await tx
            .insert(auditLogs)
            .values({
              campaignId: input.campaignId ?? null,
              agentRunId: input.agentRunId ?? null,
              actorType: input.actorType,
              actorId: input.actorId,
              eventType: input.eventType,
              entityType: input.entityType,
              entityId: input.entityId,
              requestId: input.requestId ?? null,
              payloadBefore: safeBefore,
              payloadAfter: safeAfter,
              prevHash,
              entryHash,
              createdAt: now,
            })
            .returning();
          if (!row) throw new Error('Failed to append audit log');
          return row;
        });
      },
      async findByEntity(entityType, entityId) {
        return db
          .select()
          .from(auditLogs)
          .where(and(eq(auditLogs.entityType, entityType), eq(auditLogs.entityId, entityId)))
          .orderBy(desc(auditLogs.seqId));
      },
      async findMany(filter) {
        const limit = filter?.limit ?? 50;
        if (limit <= 0) return [];
        const conditions = [];
        if (filter?.entityType) conditions.push(eq(auditLogs.entityType, filter.entityType));
        if (filter?.entityId) conditions.push(eq(auditLogs.entityId, filter.entityId));
        if (filter?.eventType) conditions.push(eq(auditLogs.eventType, filter.eventType));
        const base =
          conditions.length > 0
            ? db
                .select()
                .from(auditLogs)
                .where(and(...conditions))
            : db.select().from(auditLogs);
        return base.orderBy(desc(auditLogs.seqId)).limit(limit);
      },
    },
  };
}

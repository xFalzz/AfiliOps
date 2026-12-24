import { randomUUID } from 'node:crypto';
import type {
  AgentRunRecord,
  ApprovalRequestRecord,
  AuditLogRecord,
  BrandExceptionRecord,
  CampaignRecord,
  CreatorRecord,
  PayoutBatchRecord,
  SubmissionRecord,
  ToolCallLogRecord,
} from '@/db/schema';
import { UniqueConstraintError } from '@/lib/errors';
import { redactSensitiveObject } from '@/lib/security/redactor';
import { computeCanonicalAuditHash } from './drizzle';
import type { AppendAuditLogInput, RepositoryBundle } from './interfaces';

function cloneRecord<T>(record: T): T {
  return structuredClone(record);
}

export function createInMemoryRepositories(): RepositoryBundle {
  const campaignMap = new Map<string, CampaignRecord>();
  const creatorMap = new Map<string, CreatorRecord>();
  const submissionMap = new Map<string, SubmissionRecord>();
  const agentRunMap = new Map<string, AgentRunRecord>();
  const toolLogMap = new Map<string, ToolCallLogRecord>();
  const approvalMap = new Map<string, ApprovalRequestRecord>();
  const exceptionMap = new Map<string, BrandExceptionRecord>();
  const payoutMap = new Map<string, PayoutBatchRecord>();
  const auditList: AuditLogRecord[] = [];
  let auditSeq = 0;

  return {
    campaigns: {
      async create(input) {
        for (const existing of campaignMap.values()) {
          if (existing.slug === input.slug) {
            throw new UniqueConstraintError('campaigns_slug_unique', 'Campaign slug already exists');
          }
        }
        const now = new Date();
        const record: CampaignRecord = {
          id: input.id ?? randomUUID(),
          slug: input.slug,
          name: input.name,
          niche: input.niche,
          rulebookPreset: input.rulebookPreset,
          rulebookConfig: cloneRecord(input.rulebookConfig),
          autonomyPolicy: cloneRecord(input.autonomyPolicy),
          currency: input.currency ?? 'IDR',
          status: input.status ?? 'active',
          startsAt: input.startsAt ?? null,
          endsAt: input.endsAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        campaignMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findById(id) {
        const found = campaignMap.get(id);
        return found ? cloneRecord(found) : null;
      },
      async findBySlug(slug) {
        for (const item of campaignMap.values()) {
          if (item.slug === slug) return cloneRecord(item);
        }
        return null;
      },
      async listAll(limit = 50) {
        if (limit <= 0) return [];
        return Array.from(campaignMap.values())
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, limit)
          .map(cloneRecord);
      },
      async updatePolicy(id, policy) {
        const found = campaignMap.get(id);
        if (!found) return null;
        const updated: CampaignRecord = {
          ...found,
          autonomyPolicy: cloneRecord(policy),
          updatedAt: new Date(),
        };
        campaignMap.set(id, updated);
        return cloneRecord(updated);
      },
    },

    creators: {
      async create(input) {
        const normalizedHandle = input.handle.trim().toLowerCase();
        for (const existing of creatorMap.values()) {
          if (existing.handle.toLowerCase() === normalizedHandle) {
            throw new UniqueConstraintError('creators_handle_unique', 'Creator handle already exists');
          }
        }
        const now = new Date();
        const record: CreatorRecord = {
          id: input.id ?? randomUUID(),
          handle: normalizedHandle,
          displayName: input.displayName,
          platform: input.platform,
          riskTier: input.riskTier ?? 'low',
          defaultBaseFeeIdr: input.defaultBaseFeeIdr ?? 0n,
          defaultCommissionBps: input.defaultCommissionBps ?? 1000,
          payoutAccountRef: input.payoutAccountRef ?? null,
          isFlagged: input.isFlagged ?? false,
          flaggedReason: input.flaggedReason ?? null,
          performanceSummary: input.performanceSummary
            ? cloneRecord(input.performanceSummary)
            : {
                totalSubmissions: 0,
                approvedCount: 0,
                revisionCount: 0,
                avgComplianceScore: null,
                historicalReturnRateBps: 0,
                lastAuditedAt: null,
              },
          createdAt: now,
          updatedAt: now,
        };
        creatorMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findById(id) {
        const found = creatorMap.get(id);
        return found ? cloneRecord(found) : null;
      },
      async findByHandle(handle) {
        const normalized = handle.trim().toLowerCase();
        for (const item of creatorMap.values()) {
          if (item.handle.toLowerCase() === normalized) return cloneRecord(item);
        }
        return null;
      },
      async listAll(limit = 50) {
        if (limit <= 0) return [];
        return Array.from(creatorMap.values())
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, limit)
          .map(cloneRecord);
      },
      async flagHighRisk(id, riskTier, reason) {
        const found = creatorMap.get(id);
        if (!found) return null;
        const updated: CreatorRecord = {
          ...found,
          riskTier,
          isFlagged: riskTier === 'high_risk',
          flaggedReason: reason,
          updatedAt: new Date(),
        };
        creatorMap.set(id, updated);
        return cloneRecord(updated);
      },
    },

    submissions: {
      async create(input) {
        const version = input.version ?? 1;
        for (const existing of submissionMap.values()) {
          if (existing.storagePath === input.storagePath) {
            throw new UniqueConstraintError('submissions_storage_path_unique', 'Storage path already exists');
          }
          if (
            input.parentSubmissionId &&
            existing.parentSubmissionId === input.parentSubmissionId &&
            existing.version === version
          ) {
            throw new UniqueConstraintError('uq_submissions_parent_version', 'Duplicate revision version');
          }
        }
        const now = new Date();
        const record: SubmissionRecord = {
          id: input.id ?? randomUUID(),
          campaignId: input.campaignId,
          creatorId: input.creatorId,
          sourceEngine: input.sourceEngine ?? 'direct_upload',
          parentSubmissionId: input.parentSubmissionId ?? null,
          version,
          caption: input.caption ?? '',
          storageBucket: input.storageBucket,
          storagePath: input.storagePath,
          fileSha256: input.fileSha256,
          mimeType: input.mimeType,
          fileSizeBytes: input.fileSizeBytes,
          durationSec: input.durationSec ?? null,
          status: input.status ?? 'PENDING_AUDIT',
          complianceScore: input.complianceScore ?? null,
          violations: input.violations ? cloneRecord(input.violations) : [],
          inspectionArtifact: input.inspectionArtifact ? cloneRecord(input.inspectionArtifact) : null,
          createdAt: now,
          updatedAt: now,
        };
        submissionMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findById(id) {
        const found = submissionMap.get(id);
        return found ? cloneRecord(found) : null;
      },
      async findByCampaignAndCreator(campaignId, creatorId) {
        return Array.from(submissionMap.values())
          .filter((item) => item.campaignId === campaignId && item.creatorId === creatorId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map(cloneRecord);
      },
      async getMaxLineageVersion(parentId) {
        const parent = submissionMap.get(parentId);
        let maxVersion = parent?.version ?? 0;
        for (const item of submissionMap.values()) {
          if (item.parentSubmissionId === parentId && item.version > maxVersion) {
            maxVersion = item.version;
          }
        }
        return maxVersion;
      },
      async updateAuditResult(id, update) {
        const found = submissionMap.get(id);
        if (!found) return null;
        const updated: SubmissionRecord = {
          ...found,
          status: update.status,
          complianceScore: update.complianceScore,
          violations: cloneRecord(update.violations),
          inspectionArtifact: cloneRecord(update.inspectionArtifact),
          updatedAt: new Date(),
        };
        submissionMap.set(id, updated);
        return cloneRecord(updated);
      },
      async updateStatus(id, status) {
        const found = submissionMap.get(id);
        if (!found) return null;
        const updated: SubmissionRecord = { ...found, status, updatedAt: new Date() };
        submissionMap.set(id, updated);
        return cloneRecord(updated);
      },
    },

    agentRuns: {
      async create(input) {
        const now = new Date();
        const record: AgentRunRecord = {
          id: input.id ?? randomUUID(),
          campaignId: input.campaignId,
          submissionId: input.submissionId ?? null,
          creatorId: input.creatorId ?? null,
          phase: input.phase,
          status: input.status ?? 'QUEUED',
          iteration: input.iteration ?? 1,
          parentRunId: input.parentRunId ?? null,
          providerInteractionId: input.providerInteractionId ?? null,
          modelId: input.modelId,
          triggerSource: input.triggerSource,
          inputSnapshot: input.inputSnapshot ? cloneRecord(input.inputSnapshot) : {},
          humanFeedback: input.humanFeedback ?? null,
          finalOutput: input.finalOutput ? cloneRecord(input.finalOutput) : null,
          errorSummary: input.errorSummary ? cloneRecord(input.errorSummary) : null,
          startedAt: input.startedAt ?? now,
          completedAt: input.completedAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        agentRunMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findById(id) {
        const found = agentRunMap.get(id);
        return found ? cloneRecord(found) : null;
      },
      async updateStatus(id, status, finalOutput, errorSummary) {
        const found = agentRunMap.get(id);
        if (!found) return null;
        const isTerminal =
          status === 'COMPLETED' ||
          status === 'FAILED' ||
          status === 'CANCELLED' ||
          status === 'ROLLED_BACK';
        const updated: AgentRunRecord = {
          ...found,
          status,
          finalOutput: finalOutput !== undefined ? cloneRecord(finalOutput) : found.finalOutput,
          errorSummary: errorSummary !== undefined ? cloneRecord(errorSummary) : found.errorSummary,
          completedAt: isTerminal ? new Date() : found.completedAt,
          updatedAt: new Date(),
        };
        agentRunMap.set(id, updated);
        return cloneRecord(updated);
      },
    },

    toolCallLogs: {
      async create(input) {
        for (const existing of toolLogMap.values()) {
          if (
            existing.agentRunId === input.agentRunId &&
            existing.sequenceNo === input.sequenceNo
          ) {
            throw new UniqueConstraintError('uq_tool_call_logs_run_seq', 'Duplicate run sequence');
          }
        }
        const record: ToolCallLogRecord = {
          id: input.id ?? randomUUID(),
          agentRunId: input.agentRunId,
          sequenceNo: input.sequenceNo,
          toolName: input.toolName,
          tier: input.tier,
          executionStatus: input.executionStatus,
          args: cloneRecord(input.args),
          argsSha256: input.argsSha256,
          result: input.result ? cloneRecord(input.result) : null,
          policyReason: input.policyReason ?? null,
          latencyMs: input.latencyMs ?? null,
          errorCode: input.errorCode ?? null,
          createdAt: new Date(),
        };
        toolLogMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findByRunId(agentRunId) {
        return Array.from(toolLogMap.values())
          .filter((item) => item.agentRunId === agentRunId)
          .sort((a, b) => a.sequenceNo - b.sequenceNo)
          .map(cloneRecord);
      },
    },

    approvalRequests: {
      async create(input) {
        for (const existing of approvalMap.values()) {
          if (existing.toolCallLogId === input.toolCallLogId) {
            throw new UniqueConstraintError(
              'approval_requests_tool_call_log_id_unique',
              'Approval request already exists for tool call',
            );
          }
        }
        const now = new Date();
        const record: ApprovalRequestRecord = {
          id: input.id ?? randomUUID(),
          agentRunId: input.agentRunId,
          toolCallLogId: input.toolCallLogId,
          campaignId: input.campaignId,
          submissionId: input.submissionId ?? null,
          creatorId: input.creatorId ?? null,
          payoutBatchId: input.payoutBatchId ?? null,
          gateType: input.gateType,
          toolName: input.toolName,
          proposedArgs: cloneRecord(input.proposedArgs),
          proposedArgsSha256: input.proposedArgsSha256,
          riskSummary: input.riskSummary,
          policySnapshot: cloneRecord(input.policySnapshot),
          status: input.status ?? 'WAITING_HUMAN_APPROVAL',
          decision: input.decision ?? null,
          decidedBy: input.decidedBy ?? null,
          decisionNote: input.decisionNote ?? null,
          decidedAt: input.decidedAt ?? null,
          executedAt: input.executedAt ?? null,
          executionResult: input.executionResult ? cloneRecord(input.executionResult) : null,
          version: input.version ?? 1,
          createdAt: now,
          updatedAt: now,
        };
        approvalMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findById(id) {
        const found = approvalMap.get(id);
        return found ? cloneRecord(found) : null;
      },
      async findMany(filter) {
        const limit = filter?.limit ?? 50;
        if (limit <= 0) return [];
        return Array.from(approvalMap.values())
          .filter((item) => !filter?.status || item.status === filter.status)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, limit)
          .map(cloneRecord);
      },
      async transitionDecision(input) {
        const found = approvalMap.get(input.id);
        if (!found) return null;
        if (found.status !== 'WAITING_HUMAN_APPROVAL' || found.version !== input.expectedVersion) {
          return null;
        }
        const now = new Date();
        const updated: ApprovalRequestRecord = {
          ...found,
          status: input.status,
          decision: input.decision,
          decidedBy: input.decidedBy,
          decisionNote: input.decisionNote,
          decidedAt: now,
          executedAt:
            input.status === 'APPROVED' || input.status === 'OVERRIDDEN_WITH_EXCEPTION' ? now : null,
          executionResult: input.executionResult ? cloneRecord(input.executionResult) : null,
          version: found.version + 1,
          updatedAt: now,
        };
        approvalMap.set(input.id, updated);
        return cloneRecord(updated);
      },
      async markRolledBack(id, expectedVersion, note) {
        const found = approvalMap.get(id);
        if (
          !found ||
          found.status === 'ROLLED_BACK' ||
          found.status === 'WAITING_HUMAN_APPROVAL' ||
          found.version !== expectedVersion
        ) {
          return null;
        }
        const updated: ApprovalRequestRecord = {
          ...found,
          status: 'ROLLED_BACK',
          decisionNote: note,
          version: found.version + 1,
          updatedAt: new Date(),
        };
        approvalMap.set(id, updated);
        return cloneRecord(updated);
      },
    },

    brandExceptions: {
      async create(input) {
        const record: BrandExceptionRecord = {
          id: input.id ?? randomUUID(),
          campaignId: input.campaignId,
          sourceApprovalId: input.sourceApprovalId ?? null,
          ruleCode: input.ruleCode,
          exceptionPattern: input.exceptionPattern,
          scope: input.scope ?? 'CAMPAIGN',
          rationale: input.rationale,
          approvedBy: input.approvedBy,
          isActive: input.isActive ?? true,
          expiresAt: input.expiresAt ?? null,
          revokedAt: input.revokedAt ?? null,
          revokedReason: input.revokedReason ?? null,
          createdAt: new Date(),
        };
        exceptionMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findActiveByCampaign(campaignId) {
        const now = Date.now();
        return Array.from(exceptionMap.values())
          .filter(
            (item) =>
              item.campaignId === campaignId &&
              item.isActive &&
              (item.expiresAt === null || item.expiresAt.getTime() > now),
          )
          .map(cloneRecord);
      },
      async revokeByApprovalId(approvalId, reason) {
        let count = 0;
        const now = new Date();
        for (const [id, item] of exceptionMap.entries()) {
          if (item.sourceApprovalId === approvalId && item.isActive) {
            exceptionMap.set(id, {
              ...item,
              isActive: false,
              revokedAt: now,
              revokedReason: reason,
            });
            count++;
          }
        }
        return count;
      },
    },

    payoutBatches: {
      async create(input) {
        for (const existing of payoutMap.values()) {
          if (
            existing.campaignId === input.campaignId &&
            existing.creatorId === input.creatorId &&
            existing.period === input.period
          ) {
            throw new UniqueConstraintError(
              'uq_payout_batches_idempotency_tuple',
              'Payout batch already exists for campaign, creator, and period',
            );
          }
          if (existing.idempotencyKey === input.idempotencyKey) {
            throw new UniqueConstraintError(
              'uq_payout_batches_idempotency_key',
              'Duplicate payout idempotency_key',
            );
          }
        }
        const now = new Date();
        const record: PayoutBatchRecord = {
          id: input.id ?? randomUUID(),
          campaignId: input.campaignId,
          creatorId: input.creatorId,
          period: input.period,
          idempotencyKey: input.idempotencyKey,
          sourceCsvSha256: input.sourceCsvSha256 ?? null,
          currency: input.currency ?? 'IDR',
          baseFeeIdr: input.baseFeeIdr ?? 0n,
          grossSalesIdr: input.grossSalesIdr ?? 0n,
          validCommissionIdr: input.validCommissionIdr ?? 0n,
          bonusIdr: input.bonusIdr ?? 0n,
          returnDeductionIdr: input.returnDeductionIdr ?? 0n,
          carryForwardDebtIdr: input.carryForwardDebtIdr ?? 0n,
          netPayoutIdr: input.netPayoutIdr ?? 0n,
          preventedLeakageIdr: input.preventedLeakageIdr ?? 0n,
          commissionBpsApplied: input.commissionBpsApplied,
          orderStats: cloneRecord(input.orderStats),
          anomalies: input.anomalies ? cloneRecord(input.anomalies) : [],
          phaseASubmissionId: input.phaseASubmissionId ?? null,
          phaseACleared: input.phaseACleared ?? false,
          status: input.status ?? 'CALCULATED',
          releasedAt: input.releasedAt ?? null,
          releasedBy: input.releasedBy ?? null,
          slipStoragePath: input.slipStoragePath ?? null,
          createdAt: now,
          updatedAt: now,
        };
        payoutMap.set(record.id, record);
        return cloneRecord(record);
      },
      async findById(id) {
        const found = payoutMap.get(id);
        return found ? cloneRecord(found) : null;
      },
      async findByIdempotencyTuple(campaignId, creatorId, period) {
        for (const item of payoutMap.values()) {
          if (
            item.campaignId === campaignId &&
            item.creatorId === creatorId &&
            item.period === period
          ) {
            return cloneRecord(item);
          }
        }
        return null;
      },
      async findMany(filter) {
        const limit = filter?.limit ?? 50;
        if (limit <= 0) return [];
        return Array.from(payoutMap.values())
          .filter(
            (item) =>
              (!filter?.campaignId || item.campaignId === filter.campaignId) &&
              (!filter?.status || item.status === filter.status),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, limit)
          .map(cloneRecord);
      },
      async updateStatus(id, status, meta) {
        const found = payoutMap.get(id);
        if (!found) return null;
        const updated: PayoutBatchRecord = {
          ...found,
          status,
          releasedBy: meta && 'releasedBy' in meta ? (meta.releasedBy ?? null) : found.releasedBy,
          releasedAt: meta && 'releasedAt' in meta ? (meta.releasedAt ?? null) : found.releasedAt,
          updatedAt: new Date(),
        };
        payoutMap.set(id, updated);
        return cloneRecord(updated);
      },
    },

    auditLogs: {
      async append(input: AppendAuditLogInput) {
        const prev = auditList.at(-1);
        const prevHash = prev?.entryHash ?? null;
        auditSeq += 1;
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
        const record: AuditLogRecord = {
          id: randomUUID(),
          seqId: auditSeq,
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
        };
        auditList.push(record);
        return cloneRecord(record);
      },
      async findByEntity(entityType, entityId) {
        return auditList
          .filter((item) => item.entityType === entityType && item.entityId === entityId)
          .slice()
          .reverse()
          .map(cloneRecord);
      },
      async findMany(filter) {
        const limit = filter?.limit ?? 50;
        if (limit <= 0) return [];
        return auditList
          .filter(
            (item) =>
              (!filter?.entityType || item.entityType === filter.entityType) &&
              (!filter?.entityId || item.entityId === filter.entityId) &&
              (!filter?.eventType || item.eventType === filter.eventType),
          )
          .slice(-limit)
          .reverse()
          .map(cloneRecord);
      },
    },
  };
}

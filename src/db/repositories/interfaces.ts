import type {
  AgentRunRecord,
  AgentRunStatus,
  ApprovalDecision,
  ApprovalRequestRecord,
  ApprovalStatus,
  AuditActorType,
  AuditLogRecord,
  AutonomyPolicy,
  BrandExceptionRecord,
  CampaignRecord,
  CreatorRecord,
  CreatorRiskTier,
  InspectionArtifact,
  NewAgentRunRecord,
  NewApprovalRequestRecord,
  NewBrandExceptionRecord,
  NewCampaignRecord,
  NewCreatorRecord,
  NewPayoutBatchRecord,
  NewSubmissionRecord,
  NewToolCallLogRecord,
  PayoutBatchRecord,
  PayoutStatus,
  SubmissionRecord,
  SubmissionStatus,
  SubmissionViolation,
  ToolCallLogRecord,
} from '@/db/schema';

export interface AppendAuditLogInput {
  readonly campaignId?: string | null;
  readonly agentRunId?: string | null;
  readonly actorType: AuditActorType;
  readonly actorId: string;
  readonly eventType: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly requestId?: string | null;
  readonly payloadBefore?: Readonly<Record<string, unknown>> | null;
  readonly payloadAfter?: Readonly<Record<string, unknown>> | null;
}

export interface CampaignRepository {
  create(input: NewCampaignRecord): Promise<CampaignRecord>;
  findById(id: string): Promise<CampaignRecord | null>;
  findBySlug(slug: string): Promise<CampaignRecord | null>;
  listAll(limit?: number): Promise<readonly CampaignRecord[]>;
  updatePolicy(id: string, policy: AutonomyPolicy): Promise<CampaignRecord | null>;
}

export interface CreatorRepository {
  create(input: NewCreatorRecord): Promise<CreatorRecord>;
  findById(id: string): Promise<CreatorRecord | null>;
  findByHandle(handle: string): Promise<CreatorRecord | null>;
  listAll(limit?: number): Promise<readonly CreatorRecord[]>;
  flagHighRisk(
    id: string,
    riskTier: CreatorRiskTier,
    reason: string | null,
  ): Promise<CreatorRecord | null>;
}

export interface SubmissionRepository {
  create(input: NewSubmissionRecord): Promise<SubmissionRecord>;
  findById(id: string): Promise<SubmissionRecord | null>;
  findByCampaignAndCreator(
    campaignId: string,
    creatorId: string,
  ): Promise<readonly SubmissionRecord[]>;
  getMaxLineageVersion(rootOrParentId: string): Promise<number>;
  updateAuditResult(
    id: string,
    update: {
      readonly status: SubmissionStatus;
      readonly complianceScore: number;
      readonly violations: readonly SubmissionViolation[];
      readonly inspectionArtifact: InspectionArtifact;
    },
  ): Promise<SubmissionRecord | null>;
  updateStatus(id: string, status: SubmissionStatus): Promise<SubmissionRecord | null>;
}

export interface AgentRunRepository {
  create(input: NewAgentRunRecord): Promise<AgentRunRecord>;
  findById(id: string): Promise<AgentRunRecord | null>;
  updateStatus(
    id: string,
    status: AgentRunStatus,
    finalOutput?: Readonly<Record<string, unknown>> | null,
    errorSummary?: { readonly code: string; readonly message: string; readonly retryable: boolean } | null,
  ): Promise<AgentRunRecord | null>;
}

export interface ToolCallLogRepository {
  create(input: NewToolCallLogRecord): Promise<ToolCallLogRecord>;
  findByRunId(agentRunId: string): Promise<readonly ToolCallLogRecord[]>;
}

export interface ApprovalRequestRepository {
  create(input: NewApprovalRequestRecord): Promise<ApprovalRequestRecord>;
  findById(id: string): Promise<ApprovalRequestRecord | null>;
  findMany(filter?: {
    readonly status?: ApprovalStatus;
    readonly limit?: number;
  }): Promise<readonly ApprovalRequestRecord[]>;
  transitionDecision(input: {
    readonly id: string;
    readonly expectedVersion: number;
    readonly status: ApprovalStatus;
    readonly decision: ApprovalDecision;
    readonly decidedBy: string;
    readonly decisionNote: string | null;
    readonly executionResult?: Readonly<Record<string, unknown>> | null;
  }): Promise<ApprovalRequestRecord | null>;
  markRolledBack(
    id: string,
    expectedVersion: number,
    note: string,
  ): Promise<ApprovalRequestRecord | null>;
}

export interface BrandExceptionRepository {
  create(input: NewBrandExceptionRecord): Promise<BrandExceptionRecord>;
  findActiveByCampaign(campaignId: string): Promise<readonly BrandExceptionRecord[]>;
  revokeByApprovalId(approvalId: string, reason: string): Promise<number>;
}

export interface PayoutBatchRepository {
  create(input: NewPayoutBatchRecord): Promise<PayoutBatchRecord>;
  findById(id: string): Promise<PayoutBatchRecord | null>;
  findByIdempotencyTuple(
    campaignId: string,
    creatorId: string,
    period: string,
  ): Promise<PayoutBatchRecord | null>;
  findMany(filter?: {
    readonly campaignId?: string;
    readonly status?: PayoutStatus;
    readonly limit?: number;
  }): Promise<readonly PayoutBatchRecord[]>;
  updateStatus(
    id: string,
    status: PayoutStatus,
    meta?: { readonly releasedBy?: string | null; readonly releasedAt?: Date | null },
  ): Promise<PayoutBatchRecord | null>;
}

export interface AuditLogRepository {
  append(input: AppendAuditLogInput): Promise<AuditLogRecord>;
  findByEntity(entityType: string, entityId: string): Promise<readonly AuditLogRecord[]>;
  findMany(filter?: {
    readonly entityType?: string;
    readonly entityId?: string;
    readonly eventType?: string;
    readonly limit?: number;
  }): Promise<readonly AuditLogRecord[]>;
}

export interface RepositoryBundle {
  readonly campaigns: CampaignRepository;
  readonly creators: CreatorRepository;
  readonly submissions: SubmissionRepository;
  readonly agentRuns: AgentRunRepository;
  readonly toolCallLogs: ToolCallLogRepository;
  readonly approvalRequests: ApprovalRequestRepository;
  readonly brandExceptions: BrandExceptionRepository;
  readonly payoutBatches: PayoutBatchRepository;
  readonly auditLogs: AuditLogRepository;
}

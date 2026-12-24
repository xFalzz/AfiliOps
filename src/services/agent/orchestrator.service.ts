import { createHash } from 'node:crypto';
import type {
  AgentRunRecord,
  ApprovalDecision,
  ApprovalRequestRecord,
  BrandExceptionRecord,
  CampaignRecord,
  PayoutBatchRecord,
  SubmissionRecord,
} from '@/db/schema';
import type { RepositoryBundle } from '@/db/repositories/interfaces';
import type { StorageAdapter } from '@/adapters/storage/storage.adapter';
import type { VideoInspectorAdapter } from '@/adapters/ai/video-inspector.adapter';
import { ApiError, isPgUniqueViolation } from '@/lib/errors';
import { evaluateComplianceRules } from '@/services/compliance/evaluator';
import { buildRevisionGuide } from '@/services/revision-guide.service';
import { resolveLocalEngineConfig } from '@/services/local-engine.service';
import {
  parseAndCleanAffiliateCsv,
  type CleanedAffiliateCsvResult,
} from '@/services/payout/csv-parser';
import { detectPayoutAnomalies } from '@/services/payout/anomaly-detector';
import { calculateDeterministicPayouts } from '@/services/payout/calculator';
import { computeArgsSha256, HitlPolicyInterceptor } from './hitl-policy.interceptor';

const MAX_REPLAN_ITERATIONS = 5;
const DEFAULT_EXCEPTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface FaseADeps {
  readonly repos: RepositoryBundle;
  readonly videoInspector: VideoInspectorAdapter;
  readonly storage?: StorageAdapter;
  readonly lunaStudioUrl?: string | null;
}

export interface FaseAResult {
  readonly submission: SubmissionRecord;
  readonly agentRun: AgentRunRecord;
  readonly approvalRequest: ApprovalRequestRecord | null;
  readonly suppressedByExceptionIds: readonly string[];
}

function requireResult<T>(value: T | null, label: string): T {
  if (value === null) {
    throw new Error(`Expected non-null result for ${label}`);
  }
  return value;
}

async function markRunFailedSafely(
  repos: RepositoryBundle,
  runId: string,
  error: unknown,
): Promise<void> {
  const message = error instanceof Error ? error.message : 'Unexpected agent failure';
  await repos.agentRuns
    .updateStatus(runId, 'FAILED', null, { code: 'agent_run_failed', message, retryable: true })
    .catch(() => undefined);
}

export async function runFaseACompliance(
  input: {
    readonly submissionId: string;
    readonly parentRunId?: string | null;
    readonly iteration?: number;
    readonly humanFeedback?: string | null;
  },
  deps: FaseADeps,
): Promise<FaseAResult> {
  const iteration = input.iteration ?? 1;
  if (iteration > MAX_REPLAN_ITERATIONS) {
    throw new ApiError(
      400,
      'max_replan_iterations_exceeded',
      `Batas maksimal ${MAX_REPLAN_ITERATIONS} iterasi re-planning telah tercapai.`,
    );
  }

  const submission = await deps.repos.submissions.findById(input.submissionId);
  if (!submission) {
    throw new ApiError(404, 'submission_not_found', 'Submission tidak ditemukan.');
  }

  const campaign = await deps.repos.campaigns.findById(submission.campaignId);
  if (!campaign) {
    throw new ApiError(404, 'campaign_not_found', 'Kampanye tidak ditemukan.');
  }

  const agentRun = await deps.repos.agentRuns.create({
    campaignId: campaign.id,
    submissionId: submission.id,
    creatorId: submission.creatorId,
    phase: 'PHASE_A_COMPLIANCE',
    status: 'RUNNING',
    iteration,
    parentRunId: input.parentRunId ?? null,
    modelId: 'afiliops-agent',
    triggerSource: input.humanFeedback ? 'hitl_feedback' : 'upload',
    humanFeedback: input.humanFeedback ?? null,
  });

  try {
    return await executeFaseAPipeline(submission, campaign, agentRun, input.humanFeedback ?? null, deps);
  } catch (error) {
    await markRunFailedSafely(deps.repos, agentRun.id, error);
    throw error;
  }
}

async function executeFaseAPipeline(
  submission: SubmissionRecord,
  campaign: CampaignRecord,
  agentRun: AgentRunRecord,
  humanFeedback: string | null,
  deps: FaseADeps,
): Promise<FaseAResult> {
  const interceptor = new HitlPolicyInterceptor(deps.repos);

  const inspectionOutcome = await interceptor.invoke({
    agentRunId: agentRun.id,
    campaignId: campaign.id,
    submissionId: submission.id,
    creatorId: submission.creatorId,
    sequenceNo: 1,
    toolName: 'inspect_creator_submission',
    args: { submissionId: submission.id },
    policy: campaign.autonomyPolicy,
    riskSummary: 'Tier 1 multimodal inspection',
    executor: async () => {
      const videoBytes = deps.storage
        ? (await deps.storage.download(submission.storageBucket, submission.storagePath)) ?? undefined
        : undefined;
      return deps.videoInspector.inspect({
        submissionId: submission.id,
        caption: submission.caption,
        durationSec: submission.durationSec,
        videoBytes,
      });
    },
  });
  const inspection = requireResult(inspectionOutcome.result, 'inspect_creator_submission');

  const rulebookOutcome = await interceptor.invoke({
    agentRunId: agentRun.id,
    campaignId: campaign.id,
    submissionId: submission.id,
    sequenceNo: 2,
    toolName: 'get_campaign_rulebook_and_exceptions',
    args: { campaignId: campaign.id },
    policy: campaign.autonomyPolicy,
    riskSummary: 'Tier 1 rulebook and Brand Exception Memory lookup',
    executor: async () => ({
      rulebook: campaign.rulebookConfig,
      exceptions: await deps.repos.brandExceptions.findActiveByCampaign(campaign.id),
    }),
  });
  const { exceptions } = requireResult(rulebookOutcome.result, 'rulebook_lookup');

  const evalOutcome = await interceptor.invoke({
    agentRunId: agentRun.id,
    campaignId: campaign.id,
    submissionId: submission.id,
    sequenceNo: 3,
    toolName: 'evaluate_compliance_rules',
    args: { submissionId: submission.id, campaignId: campaign.id },
    policy: campaign.autonomyPolicy,
    riskSummary: 'Tier 1 compliance rule evaluation',
    executor: async () =>
      evaluateComplianceRules({
        inspection,
        rulebook: campaign.rulebookConfig,
        activeExceptions: exceptions,
        policy: campaign.autonomyPolicy,
        durationSec: submission.durationSec,
      }),
  });
  const evaluation = requireResult(evalOutcome.result, 'evaluate_compliance_rules');

  const updatedStatus = evaluation.autoApproved ? 'APPROVED_TO_PUBLISH' : 'WAITING_HUMAN_APPROVAL';
  const updatedSubmission = requireResult(
    await deps.repos.submissions.updateAuditResult(submission.id, {
      status: updatedStatus,
      complianceScore: evaluation.score,
      violations: evaluation.violations,
      inspectionArtifact: {
        transcript: inspection.transcript,
        onScreenTexts: inspection.onScreenTexts,
        visualObservations: inspection.visualObservations,
        analysisEngine: inspection.analysisEngine,
        modelId: inspection.modelId,
        inspectedAt: inspection.inspectedAt,
        durationMs: inspection.durationMs,
      },
    }),
    'updateAuditResult',
  );

  if (evaluation.autoApproved) {
    const completedRun = requireResult(
      await deps.repos.agentRuns.updateStatus(agentRun.id, 'COMPLETED', {
        score: evaluation.score,
        status: updatedStatus,
      }),
      'complete_fase_a_run',
    );
    await deps.repos.auditLogs.append({
      campaignId: campaign.id,
      agentRunId: agentRun.id,
      actorType: 'AGENT',
      actorId: 'fase-a-orchestrator',
      eventType: 'submission.auto_approved',
      entityType: 'submission',
      entityId: submission.id,
      payloadAfter: { score: evaluation.score, status: updatedStatus },
    });
    return {
      submission: updatedSubmission,
      agentRun: completedRun,
      approvalRequest: null,
      suppressedByExceptionIds: evaluation.suppressedByExceptionIds,
    };
  }

  return pauseFaseAForHitl(
    updatedSubmission,
    campaign,
    agentRun,
    evaluation.score,
    evaluation.violations.length,
    evaluation.suppressedByExceptionIds,
    humanFeedback,
    interceptor,
    deps,
  );
}

async function pauseFaseAForHitl(
  updatedSubmission: SubmissionRecord,
  campaign: CampaignRecord,
  agentRun: AgentRunRecord,
  score: number,
  violationsCount: number,
  suppressedByExceptionIds: readonly string[],
  humanFeedback: string | null,
  interceptor: HitlPolicyInterceptor,
  deps: FaseADeps,
): Promise<FaseAResult> {
  const studioUrl =
    deps.lunaStudioUrl !== undefined
      ? deps.lunaStudioUrl
      : resolveLocalEngineConfig(process.env).studioUrl;

  const draftOutcome = await interceptor.invoke({
    agentRunId: agentRun.id,
    campaignId: campaign.id,
    submissionId: updatedSubmission.id,
    sequenceNo: 4,
    toolName: 'draft_timestamped_revision',
    args: {
      submissionId: updatedSubmission.id,
      ...(humanFeedback ? { humanFeedback } : {}),
    },
    policy: campaign.autonomyPolicy,
    riskSummary: 'Tier 2 draft timestamped revision',
    executor: async () => buildRevisionGuide(updatedSubmission, studioUrl),
  });
  const draft = requireResult(draftOutcome.result, 'draft_timestamped_revision');

  const gateOutcome = await interceptor.invoke({
    agentRunId: agentRun.id,
    campaignId: campaign.id,
    submissionId: updatedSubmission.id,
    creatorId: updatedSubmission.creatorId,
    sequenceNo: 5,
    toolName: 'dispatch_revision_or_rejection',
    args: {
      submissionId: updatedSubmission.id,
      action: 'request_revision',
      revisionSummary: humanFeedback
        ? `${draft.summary} Arahan manusia: ${humanFeedback}`
        : draft.summary,
    },
    policy: campaign.autonomyPolicy,
    riskSummary: `Ditemukan ${violationsCount} pelanggaran kepatuhan (skor ${score}/100).`,
    executor: async () => ({ dispatched: false }),
  });

  const pausedRun = (await deps.repos.agentRuns.findById(agentRun.id)) ?? agentRun;
  return {
    submission: updatedSubmission,
    agentRun: pausedRun,
    approvalRequest: gateOutcome.approvalRequest,
    suppressedByExceptionIds,
  };
}

export interface FaseBResult {
  readonly agentRun: AgentRunRecord;
  readonly batches: readonly PayoutBatchRecord[];
  readonly approvalRequests: readonly ApprovalRequestRecord[];
  readonly totalPreventedLeakageIdr: bigint;
  readonly rejectedCsvRowsCount: number;
}

async function reconcileSingleCreator(params: {
  readonly handle: string;
  readonly campaign: CampaignRecord;
  readonly period: string;
  readonly csvSha256: string;
  readonly cleaned: CleanedAffiliateCsvResult;
  readonly agentRunId: string;
  readonly seqCounter: { value: number };
  readonly interceptor: HitlPolicyInterceptor;
  readonly repos: RepositoryBundle;
}): Promise<{
  readonly batch: PayoutBatchRecord;
  readonly approval: ApprovalRequestRecord | null;
}> {
  const { handle, campaign, period, csvSha256, cleaned, agentRunId, seqCounter, interceptor, repos } = params;

  let creator = await repos.creators.findByHandle(handle);
  if (!creator) {
    creator = await repos.creators.create({
      handle,
      displayName: handle,
      platform: 'tiktok_shop',
      defaultBaseFeeIdr: 0n,
      defaultCommissionBps: 1000,
    });
  }

  const existingBatch = await repos.payoutBatches.findByIdempotencyTuple(
    campaign.id,
    creator.id,
    period,
  );
  if (existingBatch) {
    return { batch: existingBatch, approval: null };
  }

  const creatorSubs = await repos.submissions.findByCampaignAndCreator(campaign.id, creator.id);
  const approvedSub = creatorSubs.find(
    (s) => s.status === 'APPROVED_TO_PUBLISH' || s.status === 'OVERRIDDEN_APPROVED',
  );
  const phaseACleared = approvedSub !== undefined;

  const anomalyOutcome = await interceptor.invoke({
    agentRunId,
    campaignId: campaign.id,
    creatorId: creator.id,
    sequenceNo: seqCounter.value++,
    toolName: 'detect_payout_anomalies',
    args: { campaignId: campaign.id, creatorId: creator.id },
    policy: campaign.autonomyPolicy,
    riskSummary: 'Tier 1 anomaly detection',
    executor: async () =>
      detectPayoutAnomalies({
        creatorHandle: handle,
        cleaned,
        policy: campaign.autonomyPolicy,
        phaseACleared,
      }),
  });
  const anomalies = requireResult(anomalyOutcome.result, 'detect_payout_anomalies');

  const calcOutcome = await interceptor.invoke({
    agentRunId,
    campaignId: campaign.id,
    creatorId: creator.id,
    sequenceNo: seqCounter.value++,
    toolName: 'calculate_deterministic_payouts',
    args: { campaignId: campaign.id, creatorId: creator.id, period },
    policy: campaign.autonomyPolicy,
    riskSummary: 'Tier 1 deterministic IDR payout calculation',
    executor: async () =>
      calculateDeterministicPayouts({
        campaignId: campaign.id,
        creatorId: creator.id,
        creatorHandle: handle,
        period,
        baseFeeIdr: creator.defaultBaseFeeIdr,
        bonusIdr: 0n,
        commissionBps: creator.defaultCommissionBps,
        cleaned,
        anomalies,
        policy: campaign.autonomyPolicy,
        phaseACleared,
      }),
  });
  const calc = requireResult(calcOutcome.result, 'calculate_deterministic_payouts');

  let batch: PayoutBatchRecord;
  try {
    batch = await repos.payoutBatches.create({
      campaignId: campaign.id,
      creatorId: creator.id,
      period,
      idempotencyKey: calc.idempotencyKey,
      sourceCsvSha256: csvSha256,
      baseFeeIdr: calc.baseFeeIdr,
      grossSalesIdr: calc.grossSalesIdr,
      validCommissionIdr: calc.validCommissionIdr,
      bonusIdr: calc.bonusIdr,
      returnDeductionIdr: calc.returnDeductionIdr,
      carryForwardDebtIdr: calc.carryForwardDebtIdr,
      netPayoutIdr: calc.netPayoutIdr,
      preventedLeakageIdr: calc.preventedLeakageIdr,
      commissionBpsApplied: calc.commissionBpsApplied,
      orderStats: calc.orderStats,
      anomalies,
      phaseASubmissionId: approvedSub?.id ?? null,
      phaseACleared,
      status: calc.status,
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      const concurrent = await repos.payoutBatches.findByIdempotencyTuple(
        campaign.id,
        creator.id,
        period,
      );
      if (concurrent) return { batch: concurrent, approval: null };
    }
    throw error;
  }

  if (!calc.requiresHitl) {
    return { batch, approval: null };
  }

  const gateOutcome = await interceptor.invoke({
    agentRunId,
    campaignId: campaign.id,
    creatorId: creator.id,
    payoutBatchId: batch.id,
    sequenceNo: seqCounter.value++,
    toolName: 'release_payout_settlement',
    args: {
      payoutBatchId: batch.id,
      idempotencyKey: batch.idempotencyKey,
      netPayoutIdr: batch.netPayoutIdr.toString(),
    },
    policy: campaign.autonomyPolicy,
    riskSummary:
      anomalies.length > 0
        ? `Payout ditahan: ${anomalies.map((a) => a.code).join(', ')}`
        : `Nominal Rp ${batch.netPayoutIdr.toString()} melebihi batas auto-queue Rp ${campaign.autonomyPolicy.maxAutoQueuePayoutIdr}.`,
    executor: async () => ({ released: false }),
  });

  return { batch, approval: gateOutcome.approvalRequest };
}

export async function runFaseBReconciliation(
  input: { readonly campaignId: string; readonly period: string; readonly csvText: string },
  deps: { readonly repos: RepositoryBundle },
): Promise<FaseBResult> {
  const campaign = await deps.repos.campaigns.findById(input.campaignId);
  if (!campaign) {
    throw new ApiError(404, 'campaign_not_found', 'Kampanye tidak ditemukan.');
  }

  const csvSha256 = createHash('sha256').update(input.csvText).digest('hex');
  const interceptor = new HitlPolicyInterceptor(deps.repos);

  const agentRun = await deps.repos.agentRuns.create({
    campaignId: campaign.id,
    phase: 'PHASE_B_PAYOUT',
    status: 'RUNNING',
    iteration: 1,
    modelId: 'deterministic-payout-engine',
    triggerSource: 'csv_import',
  });

  try {
    const seqCounter = { value: 1 };
    const cleanedOutcome = await interceptor.invoke({
      agentRunId: agentRun.id,
      campaignId: campaign.id,
      sequenceNo: seqCounter.value++,
      toolName: 'parse_and_clean_affiliate_csv',
      args: { csvBytesLength: Buffer.byteLength(input.csvText, 'utf8') },
      policy: campaign.autonomyPolicy,
      riskSummary: 'Tier 1 CSV cleanup',
      executor: async () => parseAndCleanAffiliateCsv(input.csvText),
    });
    const cleaned = requireResult(cleanedOutcome.result, 'parse_and_clean_affiliate_csv');

    const handles = new Set<string>(
      [...cleaned.completedOrders, ...cleaned.cancelledOrders, ...cleaned.returnedOrders].map(
        (row) => row.creatorHandle,
      ),
    );

    const batches: PayoutBatchRecord[] = [];
    const approvals: ApprovalRequestRecord[] = [];
    let totalPreventedLeakageIdr = 0n;

    for (const handle of handles) {
      const outcome = await reconcileSingleCreator({
        handle,
        campaign,
        period: input.period,
        csvSha256,
        cleaned,
        agentRunId: agentRun.id,
        seqCounter,
        interceptor,
        repos: deps.repos,
      });
      batches.push(outcome.batch);
      totalPreventedLeakageIdr += outcome.batch.preventedLeakageIdr;
      if (outcome.approval) approvals.push(outcome.approval);
    }

    const finalStatus = approvals.length > 0 ? 'WAITING_HUMAN_APPROVAL' : 'COMPLETED';
    const finalRun = requireResult(
      await deps.repos.agentRuns.updateStatus(agentRun.id, finalStatus, {
        batchesCount: batches.length,
        totalPreventedLeakageIdr: totalPreventedLeakageIdr.toString(),
      }),
      'finalize_fase_b_run',
    );

    return {
      agentRun: finalRun,
      batches,
      approvalRequests: approvals,
      totalPreventedLeakageIdr,
      rejectedCsvRowsCount: cleaned.rejectedRows.length,
    };
  } catch (error) {
    await markRunFailedSafely(deps.repos, agentRun.id, error);
    throw error;
  }
}

export interface ApprovalDecisionInput {
  readonly approvalId: string;
  readonly decision: ApprovalDecision;
  readonly decidedBy: string;
  readonly note?: string | null;
  readonly exceptionRuleCode?: string;
  readonly exceptionPattern?: string;
}

export interface ApprovalDecisionResult {
  readonly approval: ApprovalRequestRecord;
  readonly createdException: BrandExceptionRecord | null;
  readonly replanRun: AgentRunRecord | null;
}

async function validateOverrideInputs(
  existing: ApprovalRequestRecord,
  input: ApprovalDecisionInput,
  repos: RepositoryBundle,
): Promise<void> {
  if (existing.toolName !== 'dispatch_revision_or_rejection') {
    throw new ApiError(
      400,
      'invalid_decision_for_tool',
      'OVERRIDE_ADD_EXCEPTION hanya berlaku untuk persetujuan kepatuhan konten Fase A.',
    );
  }
  const ruleCode = input.exceptionRuleCode?.trim() ?? '';
  const pattern = input.exceptionPattern?.trim() ?? '';
  if (ruleCode === '*' || ruleCode.length === 0) {
    throw new ApiError(400, 'invalid_exception_rule', 'exceptionRuleCode wildcard tidak diizinkan.');
  }
  if (pattern.length < 8) {
    throw new ApiError(
      400,
      'exception_pattern_too_short',
      'exceptionPattern minimal 8 karakter agar spesifik dan aman.',
    );
  }
  const campaign = await repos.campaigns.findById(existing.campaignId);
  const validRule = campaign?.rulebookConfig.rules.some((r) => r.code === ruleCode);
  if (!validRule) {
    throw new ApiError(
      400,
      'unknown_exception_rule_code',
      'exceptionRuleCode tidak terdaftar pada Rulebook kampanye.',
    );
  }
}

async function applyApprovedToolSideEffect(
  existing: ApprovalRequestRecord,
  input: ApprovalDecisionInput,
  repos: RepositoryBundle,
): Promise<void> {
  if (existing.toolName === 'dispatch_revision_or_rejection' && existing.submissionId) {
    const nextSubStatus =
      existing.proposedArgs.action === 'reject' ? 'REJECTED' : 'NEEDS_REVISION';
    await repos.submissions.updateStatus(existing.submissionId, nextSubStatus);
  } else if (existing.toolName === 'release_payout_settlement' && existing.payoutBatchId) {
    const liveBatch = await repos.payoutBatches.findById(existing.payoutBatchId);
    if (!liveBatch || liveBatch.idempotencyKey !== existing.proposedArgs.idempotencyKey) {
      throw new ApiError(409, 'payout_batch_mismatch', 'Data payout berubah sejak intercept HITL.');
    }
    await repos.payoutBatches.updateStatus(existing.payoutBatchId, 'RELEASED', {
      releasedBy: input.decidedBy,
      releasedAt: new Date(),
    });
  } else if (existing.toolName === 'flag_creator_high_risk' && existing.creatorId) {
    await repos.creators.flagHighRisk(
      existing.creatorId,
      'high_risk',
      input.note ?? existing.riskSummary,
    );
  }
  await repos.agentRuns.updateStatus(existing.agentRunId, 'COMPLETED');
}

export async function processApprovalDecision(
  input: ApprovalDecisionInput,
  deps: FaseADeps,
): Promise<ApprovalDecisionResult> {
  const existing = await deps.repos.approvalRequests.findById(input.approvalId);
  if (!existing) {
    throw new ApiError(404, 'approval_not_found', 'Permintaan persetujuan HITL tidak ditemukan.');
  }
  if (existing.status !== 'WAITING_HUMAN_APPROVAL') {
    throw new ApiError(
      409,
      'approval_already_decided',
      `Permintaan persetujuan sudah diproses dengan status ${existing.status}.`,
    );
  }

  const recomputedHash = computeArgsSha256(existing.proposedArgs);
  if (recomputedHash !== existing.proposedArgsSha256) {
    throw new ApiError(
      409,
      'approval_payload_tampered',
      'Hash argumen persetujuan tidak cocok dengan snapshot awal.',
    );
  }

  if (input.decision === 'OVERRIDE_ADD_EXCEPTION') {
    await validateOverrideInputs(existing, input, deps.repos);
  }

  const nextStatus =
    input.decision === 'APPROVE'
      ? 'APPROVED'
      : input.decision === 'OVERRIDE_ADD_EXCEPTION'
        ? 'OVERRIDDEN_WITH_EXCEPTION'
        : 'REJECTED_REPLAN';

  const transitioned = await deps.repos.approvalRequests.transitionDecision({
    id: existing.id,
    expectedVersion: existing.version,
    status: nextStatus,
    decision: input.decision,
    decidedBy: input.decidedBy,
    decisionNote: input.note ?? null,
    executionResult: { decision: input.decision, processedAt: new Date().toISOString() },
  });
  if (!transitioned) {
    throw new ApiError(409, 'approval_race_conflict', 'Permintaan sudah diproses secara paralel.');
  }

  let createdException: BrandExceptionRecord | null = null;
  let replanRun: AgentRunRecord | null = null;

  if (input.decision === 'APPROVE') {
    await applyApprovedToolSideEffect(existing, input, deps.repos);
  } else if (input.decision === 'OVERRIDE_ADD_EXCEPTION') {
    if (existing.submissionId) {
      await deps.repos.submissions.updateStatus(existing.submissionId, 'OVERRIDDEN_APPROVED');
    }
    if (input.exceptionRuleCode && input.exceptionPattern) {
      createdException = await deps.repos.brandExceptions.create({
        campaignId: existing.campaignId,
        sourceApprovalId: existing.id,
        ruleCode: input.exceptionRuleCode.trim(),
        exceptionPattern: input.exceptionPattern.trim(),
        scope: 'CAMPAIGN',
        rationale: input.note ?? 'Disetujui via HITL override oleh Brand Manager',
        approvedBy: input.decidedBy,
        expiresAt: new Date(Date.now() + DEFAULT_EXCEPTION_TTL_MS),
      });
    }
    await deps.repos.agentRuns.updateStatus(existing.agentRunId, 'COMPLETED');
  } else if (existing.submissionId) {
    const parentRun = await deps.repos.agentRuns.findById(existing.agentRunId);
    await deps.repos.agentRuns.updateStatus(existing.agentRunId, 'REPLANNING');
    const replanResult = await runFaseACompliance(
      {
        submissionId: existing.submissionId,
        parentRunId: existing.agentRunId,
        iteration: (parentRun?.iteration ?? 1) + 1,
        humanFeedback: input.note ?? 'Susun ulang revisi ringan tanpa reshoot.',
      },
      deps,
    );
    replanRun = replanResult.agentRun;
  } else {
    await deps.repos.agentRuns.updateStatus(existing.agentRunId, 'CANCELLED');
  }

  await deps.repos.auditLogs.append({
    campaignId: existing.campaignId,
    agentRunId: existing.agentRunId,
    actorType: 'HUMAN',
    actorId: input.decidedBy,
    eventType: `approval.${input.decision.toLowerCase()}`,
    entityType: 'approval_request',
    entityId: existing.id,
    payloadBefore: { status: existing.status },
    payloadAfter: {
      status: transitioned.status,
      decision: input.decision,
      createdExceptionId: createdException?.id ?? null,
      replanRunId: replanRun?.id ?? null,
    },
  });

  return { approval: transitioned, createdException, replanRun };
}

export async function rollbackApprovalAction(
  input: { readonly approvalId: string; readonly actorId: string; readonly reason: string },
  deps: { readonly repos: RepositoryBundle },
): Promise<{ readonly approval: ApprovalRequestRecord }> {
  const existing = await deps.repos.approvalRequests.findById(input.approvalId);
  if (!existing) {
    throw new ApiError(404, 'approval_not_found', 'Permintaan persetujuan HITL tidak ditemukan.');
  }
  if (existing.status === 'ROLLED_BACK') {
    throw new ApiError(409, 'already_rolled_back', 'Aksi ini sudah pernah di-rollback.');
  }
  if (existing.status === 'WAITING_HUMAN_APPROVAL') {
    throw new ApiError(
      409,
      'cannot_rollback_pending',
      'Permintaan yang belum diputuskan tidak dapat di-rollback.',
    );
  }

  // Atomic claim first to eliminate rollback TOCTOU race
  const rolledBack = await deps.repos.approvalRequests.markRolledBack(
    existing.id,
    existing.version,
    input.reason,
  );
  if (!rolledBack) {
    throw new ApiError(409, 'rollback_race_conflict', 'Rollback gagal karena perubahan paralel.');
  }

  if (existing.submissionId) {
    await deps.repos.submissions.updateStatus(existing.submissionId, 'WAITING_HUMAN_APPROVAL');
  }
  if (existing.payoutBatchId) {
    await deps.repos.payoutBatches.updateStatus(existing.payoutBatchId, 'ROLLED_BACK', {
      releasedBy: null,
      releasedAt: null,
    });
  }
  if (existing.toolName === 'flag_creator_high_risk' && existing.creatorId) {
    await deps.repos.creators.flagHighRisk(existing.creatorId, 'low', null);
  }
  await deps.repos.brandExceptions.revokeByApprovalId(existing.id, input.reason);
  await deps.repos.agentRuns.updateStatus(existing.agentRunId, 'ROLLED_BACK');

  await deps.repos.auditLogs.append({
    campaignId: existing.campaignId,
    agentRunId: existing.agentRunId,
    actorType: 'HUMAN',
    actorId: input.actorId,
    eventType: 'approval.rolled_back',
    entityType: 'approval_request',
    entityId: existing.id,
    payloadBefore: { status: existing.status },
    payloadAfter: { status: rolledBack.status, reason: input.reason },
  });

  return { approval: rolledBack };
}

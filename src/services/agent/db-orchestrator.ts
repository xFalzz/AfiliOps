import { randomUUID } from "node:crypto";
import {
  appendAuditLogRecord,
  commitApprovalApproveTransaction,
  commitApprovalOverrideTransaction,
  commitApprovalReplanTransaction,
  createAgentRunRecord,
  executePersistentRollbackTransaction,
  findOrCreateCreatorForOwner,
  getApprovalForOwner,
  getSubmissionForOwner,
  insertToolCallRecord,
  listActiveExceptionsForCampaign,
  listApprovalsForCampaign,
  listAuditLogsForCampaign,
  listCampaignsForOwner,
  listCreatorsForOwner,
  listPayoutBatchesForCampaign,
  listSubmissionsForCampaign,
  replaceUnsettledBatchesForPeriod,
  requireCampaignForOwner,
  updateAgentRunRecord,
  updatePayoutBatchState,
  updateSubmissionRecord,
  upsertPendingApprovalRecord,
} from "@/db/repository";
import type {
  AgentRunRecord,
  AiDashboardSummary,
  ApprovalRequestRecord,
  BrandExceptionRecord,
  CutFixDirective,
  PayoutBatchRecord,
  PayoutStatus,
  SubmissionRecord,
  ToolCallTraceEntry,
  ToolName,
} from "@/db/types";
import { getAiEnv, type EnvSource } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { formatIdr } from "@/lib/money";
import { checkLocalEngineStatus } from "@/services/be-bridge";
import {
  buildRevisionGuideAndDirective,
  evaluateComplianceRules,
} from "@/services/compliance/evaluator";
import { getRulebookPreset } from "@/services/compliance/rulebooks";
import { detectPayoutAnomalies } from "@/services/payout/anomaly-detector";
import { calculateDeterministicPayouts } from "@/services/payout/calculator";
import { parseAndCleanAffiliateCsv } from "@/services/payout/csv-parser";
import {
  extractSemanticComplianceWithGemini,
  generateDashboardAiNarrative,
  replanRevisionWithFeedback,
  runGeminiAutonomousComplianceLoop,
} from "./gemini-agent";
import { assertHumanApprovalGranted } from "./hitl-interceptor";
import type { AgentTraceStreamEvent } from "./orchestrator";
import { hashToolArgs, isTier3Tool, TOOL_REGISTRY } from "./tool-registry";

/**
 * 100% Realtime PostgreSQL-Backed Orchestrator.
 * Zero in-memory dummy store, zero fabricated fallback datasets.
 */

export async function runDbFaseACompliance(params: {
  readonly ownerId: string;
  readonly submissionId: string;
  readonly triggerSource?: string;
  readonly onEvent?: (evt: AgentTraceStreamEvent) => void;
  readonly env?: EnvSource;
}): Promise<{
  readonly run: AgentRunRecord;
  readonly submission: SubmissionRecord;
  readonly approvalRequest: ApprovalRequestRecord | null;
  readonly cutFixDirective: CutFixDirective;
}> {
  const { ownerId, submissionId, onEvent, env } = params;
  const submission = await getSubmissionForOwner(ownerId, submissionId);
  if (!submission) {
    throw new ApiError(404, "SUBMISSION_NOT_FOUND", `Submission '${submissionId}' tidak ditemukan.`);
  }
  const campaign = await requireCampaignForOwner(ownerId, submission.campaignId);
  const aiEnv = getAiEnv(env);

  const run = await createAgentRunRecord({
    campaignId: campaign.id,
    submissionId: submission.id,
    creatorId: submission.creatorId,
    phase: "PHASE_A_COMPLIANCE",
    status: "RUNNING",
    iteration: 1,
    modelId: aiEnv.provider === "gemini" ? aiEnv.model : `${aiEnv.model} (deterministic)`,
    triggerSource: params.triggerSource ?? "manual_audit",
  });

  onEvent?.({
    event: "run_started",
    data: {
      runId: run.id,
      submissionId: submission.id,
      creatorHandle: submission.creatorHandle,
      modelId: run.modelId,
    },
  });

  const recordTool = async (
    toolName: ToolName,
    executionStatus: ToolCallTraceEntry["executionStatus"],
    args: Record<string, unknown>,
    summary: string,
    latencyMs: number,
  ): Promise<ToolCallTraceEntry> => {
    const entry: ToolCallTraceEntry = {
      id: randomUUID(),
      agentRunId: run.id,
      sequenceNo: run.toolCalls.length + 1,
      toolName,
      tier: TOOL_REGISTRY[toolName].tier,
      executionStatus,
      args,
      argsSha256: hashToolArgs(args),
      summary,
      latencyMs,
      createdAt: new Date().toISOString(),
    };
    run.toolCalls.push(entry);
    await insertToolCallRecord(entry);
    onEvent?.({ event: "tool_call", data: { ...entry } });
    return entry;
  };

  const rulebook = getRulebookPreset(campaign.rulebookPreset);
  const [activeExceptions, companion, allCampaignSubs, ownerCreators] = await Promise.all([
    listActiveExceptionsForCampaign(ownerId, campaign.id),
    checkLocalEngineStatus(env),
    listSubmissionsForCampaign(ownerId, campaign.id),
    listCreatorsForOwner(ownerId),
  ]);

  const ctx: {
    latestEvalResult: ReturnType<typeof evaluateComplianceRules> | null;
    latestDraftMessage: string;
    latestDirective: CutFixDirective | null;
    approvalRequest: ApprovalRequestRecord | null;
  } = {
    latestEvalResult: null,
    latestDraftMessage: "",
    latestDirective: null,
    approvalRequest: null,
  };

  const executeNamedTool = async (
    toolName: ToolName,
    rawArgs: Record<string, unknown>,
  ): Promise<{ readonly result: unknown; readonly haltedByHitl?: boolean }> => {
    const t0 = Date.now();

    if (toolName === "inspect_creator_submission") {
      const artifact = submission.inspectionArtifact ?? {
        transcript: submission.frames.map((f) => f.spoken).join(" ").trim() || submission.caption,
        onScreenTexts: submission.frames.map((f) => f.visual).filter(Boolean),
        visualObservations: submission.frames.map((f) => `${f.scene}: ${f.visual}`),
        analysisEngine: aiEnv.provider === "gemini" ? "gemini-interactions" : "sandbox-deterministic",
        modelId: run.modelId,
        inspectedAt: new Date().toISOString(),
        durationMs: 0,
        segments:
          submission.frames.length > 0
            ? submission.frames.map((f) => ({
                timestampSec: f.startSec,
                timestampLabel: `00:${String(f.startSec).padStart(2, "0")}`,
                channel: "audio" as const,
                text: `${f.spoken} ${f.visual}`.trim(),
              }))
            : [
                {
                  timestampSec: 0,
                  timestampLabel: "00:00",
                  channel: "caption" as const,
                  text: submission.caption,
                },
              ],
      };
      submission.inspectionArtifact = artifact;
      await updateSubmissionRecord(submission.id, { inspectionArtifact: artifact });

      await recordTool(
        toolName,
        "AUTO_EXECUTED",
        { submissionId: submission.id },
        `Ekstrak transkrip ${submission.durationSec} dtk, ${artifact.onScreenTexts.length} teks layar, dan ${artifact.segments.length} segmen waktu.`,
        Math.max(10, Date.now() - t0),
      );
      return {
        result: {
          durationSec: submission.durationSec,
          transcript: artifact.transcript,
          onScreenTexts: artifact.onScreenTexts,
          segmentsCount: artifact.segments.length,
        },
      };
    }

    if (toolName === "get_campaign_rulebook_and_exceptions") {
      await recordTool(
        toolName,
        "AUTO_EXECUTED",
        { campaignId: campaign.id, preset: rulebook.presetId },
        `Memuat preset '${rulebook.name}' (${rulebook.rules.length} aturan, ${rulebook.mandatoryChecks.length} cek wajib) dan ${activeExceptions.length} Brand Exception aktif.`,
        Math.max(8, Date.now() - t0),
      );
      return {
        result: {
          rulebookName: rulebook.name,
          policy: campaign.autonomyPolicy,
          activeExceptionsCount: activeExceptions.length,
        },
      };
    }

    if (toolName === "get_creator_performance_history") {
      const creator = ownerCreators.find((c) => c.id === submission.creatorId);
      const pastSubs = allCampaignSubs.filter((s) => s.creatorId === submission.creatorId);
      await recordTool(
        toolName,
        "AUTO_EXECUTED",
        { creatorId: submission.creatorId },
        `Riwayat ${submission.creatorHandle}: ${pastSubs.length} draf tercatat, tier ${creator?.tier ?? "Micro"}.`,
        Math.max(6, Date.now() - t0),
      );
      return {
        result: {
          handle: submission.creatorHandle,
          tier: creator?.tier ?? "Micro",
          totalSubmissions: pastSubs.length,
        },
      };
    }

    if (toolName === "evaluate_compliance_rules") {
      const inspection = submission.inspectionArtifact!;
      const semanticFindings = await extractSemanticComplianceWithGemini({
        transcript: inspection.transcript,
        caption: submission.caption,
        rulebookSummary: rulebook.briefSummary,
        env,
      });

      ctx.latestEvalResult = evaluateComplianceRules({
        inspection,
        caption: submission.caption,
        rulebook,
        activeExceptions,
        policy: campaign.autonomyPolicy,
        durationSec: submission.durationSec,
        semanticFindings,
      });

      submission.complianceScore = ctx.latestEvalResult.score;
      submission.violations = ctx.latestEvalResult.violations;
      await updateSubmissionRecord(submission.id, {
        complianceScore: ctx.latestEvalResult.score,
        violations: ctx.latestEvalResult.violations,
      });

      const critCount = ctx.latestEvalResult.violations.filter((v) => v.severity === "CRITICAL").length;
      const warnCount = ctx.latestEvalResult.violations.filter((v) => v.severity === "WARNING").length;

      await recordTool(
        toolName,
        "AUTO_EXECUTED",
        { submissionId: submission.id, campaignId: campaign.id },
        ctx.latestEvalResult.autoApproved
          ? `Skor ${ctx.latestEvalResult.score}/100 (0 pelanggaran kritis, ${ctx.latestEvalResult.suppressedByExceptionIds.length} disaring memori brand): LULUS OTOMATIS.`
          : `Skor ${ctx.latestEvalResult.score}/100: ${critCount} KRITIS, ${warnCount} PERINGATAN (${ctx.latestEvalResult.suppressedByExceptionIds.length} disaring memori brand).`,
        Math.max(12, Date.now() - t0),
      );

      return {
        result: {
          score: ctx.latestEvalResult.score,
          autoApproved: ctx.latestEvalResult.autoApproved,
          requiresHitl: ctx.latestEvalResult.requiresHitl,
          violationsCount: ctx.latestEvalResult.violations.length,
        },
      };
    }

    if (toolName === "draft_timestamped_revision") {
      const guide = buildRevisionGuideAndDirective(
        submission,
        run.id,
        companion.studioUrl,
        false,
      );
      ctx.latestDirective = guide.cutFixDirective;

      const firstV = submission.violations[0];
      ctx.latestDraftMessage = firstV
        ? `Halo ${submission.creatorHandle}, mohon penyesuaian pada detik ${firstV.timestampLabel} (${firstV.ruleCode}). Ganti kalimat dengan "${firstV.safeSubtitleReplacement}" dan pastikan poin brief wajib tercantum.`
        : `Halo ${submission.creatorHandle}, draf konten Anda sudah memenuhi panduan kepatuhan.`;

      await recordTool(
        toolName,
        "AUTO_DRAFTED",
        { submissionId: submission.id, operationsCount: guide.cutFixDirective.operations.length },
        `Menyiapkan saran pesan revisi dan ${guide.cutFixDirective.operations.length} panduan perbaikan per detik.`,
        Math.max(12, Date.now() - t0),
      );
      return {
        result: {
          draftMessage: ctx.latestDraftMessage,
          operationsCount: guide.cutFixDirective.operations.length,
        },
      };
    }

    if (toolName === "dispatch_revision_or_rejection") {
      // Code-Enforced Tier 3 Hard HITL Policy Gate (deterministic, cannot be bypassed by LLM)
      if (!isTier3Tool(toolName)) {
        throw new ApiError(500, "POLICY_INVARIANT_ERROR", "Tier 3 policy gate invariant violated.");
      }

      const proposedDraft =
        typeof rawArgs.draftMessage === "string" && rawArgs.draftMessage.length >= 10
          ? rawArgs.draftMessage
          : ctx.latestDraftMessage;
      const firstV = submission.violations[0];
      const proposedArgs = {
        submissionId: submission.id,
        action: "request_revision",
        draftMessage: proposedDraft,
      };
      const idempotencyKey = `IDEMP-REV-${submission.id.slice(0, 8).toUpperCase()}-V${submission.version}`;
      const title = `Kirim permintaan revisi kepatuhan ke ${submission.creatorHandle}`;

      const { approval, isNew } = await upsertPendingApprovalRecord({
        agentRunId: run.id,
        campaignId: campaign.id,
        submissionId: submission.id,
        creatorId: submission.creatorId,
        creatorHandle: submission.creatorHandle,
        payoutBatchId: null,
        type: "CONTENT",
        gateType: "TIER_3_HARD_GATE",
        toolName,
        idempotencyKey,
        title,
        riskSummary: `Risiko Tinggi: Relasi Kreator & Revisi Konten (Skor ${submission.complianceScore ?? 0}/100)`,
        evidenceSummary: firstV
          ? `Detik ${firstV.timestampLabel} (${firstV.ruleCode}): "${firstV.violationQuote}". Total ${submission.violations.length} temuan.`
          : `Skor ${submission.complianceScore ?? 0}/100 di bawah ambang otonomi ${campaign.autonomyPolicy.minAutoApproveScore}.`,
        beforeLabel: "Potensi pelanggaran panduan / brief wajib",
        afterLabel: "Konten aman sesuai Rulebook aktif",
        draftMessage: proposedDraft,
        cutFixDirective: ctx.latestDirective,
        proposedArgs,
        proposedArgsSha256: hashToolArgs(proposedArgs),
      });

      if (isNew) {
        await appendAuditLogRecord({
          campaignId: campaign.id,
          agentRunId: run.id,
          actorType: "POLICY_GATE",
          actorId: "hitl-policy-interceptor",
          eventType: "tool.intercepted_hitl",
          summary: `Mencegat ${toolName} (TIER_3_HARD_GATE) untuk ${submission.creatorHandle}: ${title}`,
          entityType: "approval_request",
          entityId: approval.id,
          reversible: false,
        });
      }

      ctx.approvalRequest = approval;
      submission.status = "WAITING_HUMAN_APPROVAL";
      run.status = "WAITING_HUMAN_APPROVAL";
      await Promise.all([
        updateSubmissionRecord(submission.id, { status: "WAITING_HUMAN_APPROVAL" }),
        updateAgentRunRecord(run.id, { status: "WAITING_HUMAN_APPROVAL" }),
      ]);

      const reason = `Ditahan sementara sampai Anda menyetujui pengiriman revisi ke ${submission.creatorHandle}.`;
      await recordTool(
        toolName,
        "INTERCEPTED_HITL",
        { submissionId: submission.id, action: "request_revision" },
        reason,
        Math.max(4, Date.now() - t0),
      );

      onEvent?.({
        event: "hitl_intercepted",
        data: {
          approvalId: approval.id,
          gateType: approval.gateType,
          title: approval.title,
        },
      });

      return {
        result: {
          status: "INTERCEPTED_BY_POLICY_GATE",
          approvalId: approval.id,
        },
        haltedByHitl: true,
      };
    }

    return { result: { ok: true } };
  };

  // Autonomous Gemini multi-turn tool calling loop
  const liveLoop = await runGeminiAutonomousComplianceLoop({
    submission,
    campaignId: campaign.id,
    executeTool: executeNamedTool,
    env,
  });

  if (liveLoop?.interactionId) {
    run.geminiInteractionId = liveLoop.interactionId;
    await updateAgentRunRecord(run.id, { geminiInteractionId: liveLoop.interactionId });
  }

  // Deterministic completion guarantee
  if (!run.toolCalls.some((t) => t.toolName === "inspect_creator_submission")) {
    await executeNamedTool("inspect_creator_submission", { submissionId: submission.id });
  }
  if (!run.toolCalls.some((t) => t.toolName === "get_campaign_rulebook_and_exceptions")) {
    await executeNamedTool("get_campaign_rulebook_and_exceptions", { campaignId: campaign.id });
  }
  if (!ctx.latestEvalResult) {
    await executeNamedTool("evaluate_compliance_rules", {
      submissionId: submission.id,
      campaignId: campaign.id,
    });
  }

  const evalRes = ctx.latestEvalResult!;
  if (evalRes.autoApproved) {
    submission.status = "APPROVED_TO_PUBLISH";
    run.status = "COMPLETED";
    ctx.latestDirective = buildRevisionGuideAndDirective(
      submission,
      run.id,
      companion.studioUrl,
      true,
    ).cutFixDirective;

    await Promise.all([
      updateSubmissionRecord(submission.id, { status: "APPROVED_TO_PUBLISH" }),
      updateAgentRunRecord(run.id, { status: "COMPLETED" }),
      appendAuditLogRecord({
        campaignId: campaign.id,
        agentRunId: run.id,
        actorType: "AGENT_TIER_1",
        actorId: "fase-a-compliance-agent",
        eventType: "submission.auto_approved",
        summary: `Meloloskan draf ${submission.creatorHandle} v${submission.version} otomatis (Skor ${evalRes.score}/100, 0 pelanggaran kritis).`,
        entityType: "submission",
        entityId: submission.id,
        reversible: false,
      }),
    ]);
  } else {
    if (!ctx.latestDirective) {
      await executeNamedTool("draft_timestamped_revision", { submissionId: submission.id });
    }
    if (!ctx.approvalRequest) {
      await executeNamedTool("dispatch_revision_or_rejection", {
        submissionId: submission.id,
        action: "request_revision",
        draftMessage: ctx.latestDraftMessage,
      });
    }
  }

  await recomputeDbPayoutStatusesForPolicy(ownerId, campaign.id);

  onEvent?.({
    event: "run_completed",
    data: {
      runId: run.id,
      status: run.status,
      complianceScore: submission.complianceScore,
      submissionStatus: submission.status,
      approvalId: ctx.approvalRequest?.id ?? null,
    },
  });

  return {
    run,
    submission,
    approvalRequest: ctx.approvalRequest,
    cutFixDirective: ctx.latestDirective!,
  };
}

export async function runDbFaseBReconciliation(params: {
  readonly ownerId: string;
  readonly campaignId: string;
  readonly csvText: string;
  readonly period: string;
}): Promise<{
  readonly run: AgentRunRecord;
  readonly batches: readonly PayoutBatchRecord[];
  readonly totalValidOrders: number;
  readonly totalDroppedOrders: number;
  readonly duplicateCount: number;
  readonly totalPreventedLeakageIdr: bigint;
}> {
  const { ownerId, campaignId, csvText, period } = params;
  const campaign = await requireCampaignForOwner(ownerId, campaignId);

  let cleaned;
  try {
    cleaned = parseAndCleanAffiliateCsv(csvText);
  } catch (err) {
    throw new ApiError(
      422,
      "INVALID_CSV_FORMAT",
      err instanceof Error ? err.message : "Format CSV tidak valid.",
    );
  }

  if (cleaned.uniqueCreators.length === 0) {
    throw new ApiError(
      422,
      "EMPTY_CSV_RECORDS",
      "Tidak ada baris transaksi valid pada file CSV yang diunggah.",
    );
  }

  const run = await createAgentRunRecord({
    campaignId: campaign.id,
    submissionId: null,
    creatorId: null,
    phase: "PHASE_B_PAYOUT",
    status: "RUNNING",
    modelId: "deterministic-bigint-engine",
    triggerSource: "csv_reconciliation",
  });

  const csvToolEntry: ToolCallTraceEntry = {
    id: randomUUID(),
    agentRunId: run.id,
    sequenceNo: 1,
    toolName: "parse_and_clean_affiliate_csv",
    tier: "TIER_1",
    executionStatus: "AUTO_EXECUTED",
    args: {
      campaignId,
      period,
      rows:
        cleaned.completedOrders.length +
        cleaned.returnedOrders.length +
        cleaned.cancelledOrders.length,
    },
    argsSha256: hashToolArgs({ campaignId, period }),
    summary: `Membersihkan CSV: ${cleaned.completedOrders.length} valid, ${cleaned.returnedOrders.length} retur, ${cleaned.cancelledOrders.length} batal, ${cleaned.duplicateOrderIds.length} duplikat dibuang.`,
    latencyMs: 12,
    createdAt: new Date().toISOString(),
  };
  run.toolCalls.push(csvToolEntry);
  await insertToolCallRecord(csvToolEntry);

  const campaignSubs = await listSubmissionsForCampaign(ownerId, campaignId);
  const createdBatches: PayoutBatchRecord[] = [];
  const pendingHitlInputs: Array<{
    readonly batch: PayoutBatchRecord;
    readonly latestSubId: string | null;
    readonly isAnomaly: boolean;
  }> = [];

  for (const handle of cleaned.uniqueCreators) {
    const creator = await findOrCreateCreatorForOwner({
      ownerId,
      handle,
      defaultBaseFeeIdr: 0n,
      defaultCommissionBps: 1000,
    });

    const creatorSubs = campaignSubs
      .filter((s) => s.creatorHandle.toLowerCase() === handle.toLowerCase())
      .sort((a, b) => b.version - a.version);
    const latestSub = creatorSubs[0];
    const phaseACleared =
      !latestSub ||
      latestSub.status === "APPROVED_TO_PUBLISH" ||
      latestSub.status === "OVERRIDDEN_APPROVED";

    const anomalies = detectPayoutAnomalies({
      creatorHandle: handle,
      cleaned,
      policy: campaign.autonomyPolicy,
      phaseACleared,
    });

    const calc = calculateDeterministicPayouts({
      campaignId,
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
    });

    const batch: PayoutBatchRecord = {
      id: randomUUID(),
      campaignId,
      creatorId: creator.id,
      creatorHandle: creator.handle,
      creatorInitials: creator.initials,
      creatorTier: creator.tier,
      period,
      idempotencyKey: calc.idempotencyKey,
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
      phaseACleared,
      status: calc.status,
      createdAt: new Date().toISOString(),
    };
    createdBatches.push(batch);

    if (calc.requiresHitl) {
      pendingHitlInputs.push({
        batch,
        latestSubId: latestSub?.id ?? null,
        isAnomaly: anomalies.length > 0,
      });
    }
  }

  await replaceUnsettledBatchesForPeriod({
    campaignId,
    period,
    batches: createdBatches,
  });

  for (const item of pendingHitlInputs) {
    const { batch, latestSubId, isAnomaly } = item;
    const toolName: ToolName = isAnomaly ? "flag_creator_high_risk" : "release_payout_settlement";
    const title = isAnomaly
      ? `Tahan escrow ${formatIdr(batch.netPayoutIdr)} milik ${batch.creatorHandle}`
      : `Rilis payout ${formatIdr(batch.netPayoutIdr)} untuk ${batch.creatorHandle}`;
    const proposedArgs = {
      payoutBatchId: batch.id,
      idempotencyKey: batch.idempotencyKey,
      netPayoutIdr: batch.netPayoutIdr.toString(),
    };

    const { approval, isNew } = await upsertPendingApprovalRecord({
      agentRunId: run.id,
      campaignId,
      submissionId: latestSubId,
      creatorId: batch.creatorId,
      creatorHandle: batch.creatorHandle,
      payoutBatchId: batch.id,
      type: "PAYOUT",
      gateType: isAnomaly ? "ANOMALY_HOLD_GATE" : "POLICY_THRESHOLD_GATE",
      toolName,
      idempotencyKey: batch.idempotencyKey,
      title,
      riskSummary: isAnomaly
        ? `Risiko Kritis: ${batch.anomalies.map((a) => a.code).join(", ")}`
        : `Nominal Melebihi Ambang Otonomi (${formatIdr(campaign.autonomyPolicy.maxAutoQueuePayoutIdr)})`,
      evidenceSummary: isAnomaly
        ? batch.anomalies.map((a) => a.message).join(" ")
        : `${batch.orderStats.validCompletedCount} order valid, ${batch.orderStats.returnedCount} retur dipotong deterministik.`,
      beforeLabel: `Potensi klaim kotor: ${formatIdr(batch.netPayoutIdr + batch.preventedLeakageIdr)}`,
      afterLabel: isAnomaly
        ? `Ditahan aman di escrow: ${formatIdr(batch.netPayoutIdr)}`
        : `Net bersih terverifikasi: ${formatIdr(batch.netPayoutIdr)}`,
      draftMessage: isAnomaly
        ? `Halo ${batch.creatorHandle}, pencairan periode ${period} ditahan sementara di escrow untuk verifikasi (${batch.anomalies[0]?.message ?? "anomali terdeteksi"}).`
        : `Slip komisi ${campaign.name} untuk ${batch.creatorHandle}: Net bersih ${formatIdr(batch.netPayoutIdr)} (${batch.orderStats.validCompletedCount} order valid).`,
      cutFixDirective: null,
      proposedArgs,
      proposedArgsSha256: hashToolArgs(proposedArgs),
    });

    if (isNew) {
      await appendAuditLogRecord({
        campaignId,
        agentRunId: run.id,
        actorType: "POLICY_GATE",
        actorId: "hitl-policy-interceptor",
        eventType: "tool.intercepted_hitl",
        summary: `Mencegat ${toolName} (${approval.gateType}) untuk ${batch.creatorHandle}: ${title}`,
        entityType: "approval_request",
        entityId: approval.id,
        reversible: false,
      });
    }
  }

  run.status = pendingHitlInputs.length > 0 ? "WAITING_HUMAN_APPROVAL" : "COMPLETED";
  await updateAgentRunRecord(run.id, { status: run.status });

  const totalPreventedLeakageIdr = createdBatches.reduce(
    (sum, b) => sum + b.preventedLeakageIdr + (b.status === "HELD_ANOMALY" ? b.netPayoutIdr : 0n),
    0n,
  );

  await appendAuditLogRecord({
    campaignId,
    agentRunId: run.id,
    actorType: "AGENT_TIER_1",
    actorId: "fase-b-payout-engine",
    eventType: "payout.reconciled",
    summary: `Rekonsiliasi periode ${period}: ${createdBatches.length} kreator diproses, total proteksi kebocoran ${formatIdr(totalPreventedLeakageIdr)}.`,
    entityType: "campaign",
    entityId: campaignId,
    reversible: false,
  });

  return {
    run,
    batches: createdBatches,
    totalValidOrders: cleaned.completedOrders.length,
    totalDroppedOrders: cleaned.returnedOrders.length + cleaned.cancelledOrders.length,
    duplicateCount: cleaned.duplicateOrderIds.length,
    totalPreventedLeakageIdr,
  };
}

export async function recomputeDbPayoutStatusesForPolicy(
  ownerId: string,
  campaignId: string,
): Promise<PayoutBatchRecord[]> {
  const campaign = await requireCampaignForOwner(ownerId, campaignId);
  const policy = campaign.autonomyPolicy;
  const [batches, subs] = await Promise.all([
    listPayoutBatchesForCampaign(ownerId, campaignId),
    listSubmissionsForCampaign(ownerId, campaignId),
  ]);

  const updated: PayoutBatchRecord[] = [];
  for (const batch of batches) {
    if (batch.status === "SETTLED") {
      updated.push(batch);
      continue;
    }

    const creatorSubs = subs
      .filter((s) => s.creatorHandle.toLowerCase() === batch.creatorHandle.toLowerCase())
      .sort((a, b) => b.version - a.version);
    const latestSub = creatorSubs[0];
    const phaseACleared =
      !latestSub ||
      latestSub.status === "APPROVED_TO_PUBLISH" ||
      latestSub.status === "OVERRIDDEN_APPROVED";

    const newAnomalies = batch.anomalies.filter(
      (a) => a.code !== "RETURN_SPIKE" && a.code !== "UNAPPROVED_PHASE_A",
    );
    if (policy.requireApprovedPhaseAForPayout && !phaseACleared) {
      newAnomalies.push({
        code: "UNAPPROVED_PHASE_A",
        severity: "CRITICAL",
        message: "Konten draf video Fase A belum berstatus disetujui sehingga pencairan ditahan.",
      });
    }
    if (batch.orderStats.returnRatePct > policy.maxReturnRatePct) {
      newAnomalies.push({
        code: "RETURN_SPIKE",
        severity: "CRITICAL",
        message: `Tingkat retur ${batch.orderStats.returnRatePct}% melampaui ambang kebijakan ${policy.maxReturnRatePct}%.`,
      });
    }

    const hasAnomalies = newAnomalies.length > 0;
    const exceedsThreshold = batch.netPayoutIdr > BigInt(policy.maxAutoQueuePayoutIdr);
    const nextStatus: PayoutStatus = hasAnomalies
      ? "HELD_ANOMALY"
      : exceedsThreshold
        ? "WAITING_HUMAN_APPROVAL"
        : "AUTO_QUEUE_READY";

    batch.phaseACleared = phaseACleared;
    batch.anomalies = newAnomalies;
    batch.status = nextStatus;

    await updatePayoutBatchState(batch.id, {
      phaseACleared,
      anomalies: newAnomalies,
      status: nextStatus,
    });
    updated.push(batch);
  }

  return updated;
}

export async function processDbApprovalDecision(params: {
  readonly ownerId: string;
  readonly approvalId: string;
  readonly actorLabel: string;
  readonly decision: "APPROVE" | "OVERRIDE_ADD_EXCEPTION" | "REJECT_WITH_FEEDBACK";
  readonly editedDraftMessage?: string;
  readonly feedback?: string;
  readonly exceptionPattern?: string;
  readonly env?: EnvSource;
}): Promise<{
  readonly approval: ApprovalRequestRecord;
  readonly auditLogId: string;
  readonly replanSummary?: string;
  readonly addedException?: BrandExceptionRecord;
}> {
  const approval = await getApprovalForOwner(params.ownerId, params.approvalId);
  assertHumanApprovalGranted(approval ?? undefined);
  const target = approval!;
  const draftMessage =
    params.editedDraftMessage && params.editedDraftMessage.trim().length > 0
      ? params.editedDraftMessage.trim()
      : target.draftMessage;

  if (params.decision === "REJECT_WITH_FEEDBACK") {
    const feedbackText = params.feedback?.trim();
    if (!feedbackText || feedbackText.length < 5) {
      throw new ApiError(
        422,
        "FEEDBACK_REQUIRED",
        "Arahan koreksi minimal 5 karakter wajib diisi untuk memicu Agent Re-Planning.",
      );
    }

    const sub = target.submissionId
      ? await getSubmissionForOwner(params.ownerId, target.submissionId)
      : null;
    const nextIteration = target.iteration + 1;
    const replan = await replanRevisionWithFeedback({
      creatorHandle: target.creatorHandle,
      currentDraft: draftMessage,
      currentDirective: target.cutFixDirective,
      violations: sub?.violations ?? [],
      humanFeedback: feedbackText,
      iteration: nextIteration,
      runId: target.agentRunId,
      env: params.env,
    });

    const committed = await commitApprovalReplanTransaction({
      approvalId: target.id,
      campaignId: target.campaignId,
      agentRunId: target.agentRunId,
      creatorHandle: target.creatorHandle,
      actorLabel: params.actorLabel,
      nextIteration,
      draftMessage: replan.draftMessage,
      cutFixDirective: replan.cutFixDirective,
      feedbackText,
    });

    return {
      approval: committed.approval,
      auditLogId: committed.auditLogId,
      replanSummary: replan.reasoningSummary,
    };
  }

  if (params.decision === "APPROVE") {
    return commitApprovalApproveTransaction({
      approval: target,
      actorLabel: params.actorLabel,
      draftMessage,
    });
  }

  // OVERRIDE_ADD_EXCEPTION
  const sub = target.submissionId
    ? await getSubmissionForOwner(params.ownerId, target.submissionId)
    : null;
  const derivedPattern =
    params.exceptionPattern?.trim() ||
    sub?.violations[0]?.violationQuote.slice(0, 60) ||
    `Pengecualian konteks ${target.creatorHandle}`;
  const derivedRuleCode = sub?.violations[0]?.ruleCode || "ANY";
  const rationale =
    params.feedback?.trim() ||
    `Di-override aman oleh ${params.actorLabel} dari kartu HITL ${target.title}.`;

  const result = await commitApprovalOverrideTransaction({
    approval: target,
    actorLabel: params.actorLabel,
    draftMessage,
    exceptionPattern: derivedPattern,
    ruleCode: derivedRuleCode,
    rationale,
  });

  if (target.type === "CONTENT") {
    await recomputeDbPayoutStatusesForPolicy(params.ownerId, target.campaignId);
  }

  return result;
}

export async function rollbackDbAuditAction(params: {
  readonly ownerId: string;
  readonly targetId: string;
  readonly actorLabel: string;
}): Promise<{ readonly rolledBack: boolean; readonly auditId: string }> {
  const res = await executePersistentRollbackTransaction(params);
  await recomputeDbPayoutStatusesForPolicy(params.ownerId, res.campaignId);
  return { rolledBack: res.rolledBack, auditId: res.auditId };
}

export async function buildDbDashboardAiSummary(params: {
  readonly ownerId: string;
  readonly campaignId: string | null;
  readonly env?: EnvSource;
}): Promise<AiDashboardSummary | null> {
  const allCampaigns = await listCampaignsForOwner(params.ownerId);
  const campaign = params.campaignId
    ? allCampaigns.find((c) => c.id === params.campaignId) ?? allCampaigns[0] ?? null
    : allCampaigns[0] ?? null;

  if (!campaign) {
    return null;
  }

  const [subs, batches, approvalRes, activeExceptions, logs, ownerCreators] = await Promise.all([
    listSubmissionsForCampaign(params.ownerId, campaign.id),
    listPayoutBatchesForCampaign(params.ownerId, campaign.id),
    listApprovalsForCampaign(params.ownerId, campaign.id, "WAITING_HUMAN_APPROVAL"),
    listActiveExceptionsForCampaign(params.ownerId, campaign.id),
    listAuditLogsForCampaign(params.ownerId, campaign.id),
    listCreatorsForOwner(params.ownerId),
  ]);

  const scored = subs.filter((s) => typeof s.complianceScore === "number");
  const avgComplianceScore =
    scored.length > 0
      ? Math.round(scored.reduce((sum, s) => sum + (s.complianceScore ?? 0), 0) / scored.length)
      : 0;

  const totalValidOrders = batches.reduce((sum, b) => sum + b.orderStats.validCompletedCount, 0);
  const totalDroppedOrders = batches.reduce(
    (sum, b) => sum + b.orderStats.returnedCount + b.orderStats.cancelledCount,
    0,
  );
  const totalNetPayoutIdr = batches.reduce((sum, b) => sum + b.netPayoutIdr, 0n);
  const totalPreventedLeakageIdr = batches.reduce(
    (sum, b) => sum + b.preventedLeakageIdr + (b.status === "HELD_ANOMALY" ? b.netPayoutIdr : 0n),
    0n,
  );

  const creatorBreakdown: AiDashboardSummary["creatorBreakdown"] = ownerCreators.map((creator) => {
    const latestSub = subs
      .filter((s) => s.creatorId === creator.id)
      .sort((a, b) => b.version - a.version)[0];
    const batch = batches.find((b) => b.creatorId === creator.id);
    return {
      handle: creator.handle,
      complianceScore: latestSub?.complianceScore ?? null,
      contentStatus: latestSub?.status ?? "PENDING_AUDIT",
      payoutStatus: batch?.status ?? "NONE",
      netPayoutIdr: (batch?.netPayoutIdr ?? 0n).toString(),
      returnRatePct: batch?.orderStats.returnRatePct ?? 0,
    };
  });

  const metrics: AiDashboardSummary["metrics"] = {
    totalCampaigns: allCampaigns.length,
    totalSubmissions: subs.length,
    avgComplianceScore,
    pendingHitlCount: approvalRes.pendingCount,
    totalValidOrders,
    totalDroppedOrders,
    totalNetPayoutIdr: totalNetPayoutIdr.toString(),
    totalPreventedLeakageIdr: totalPreventedLeakageIdr.toString(),
    activeExceptionsCount: activeExceptions.length,
    auditLogEntriesCount: logs.length,
  };

  // If the campaign has zero activity yet, return an honest empty-data summary
  if (subs.length === 0 && batches.length === 0) {
    return {
      generatedAt: new Date().toISOString(),
      analysisEngine: "sandbox-deterministic",
      modelId: "siap-digunakan",
      executiveHeadline: `Kampanye ${campaign.name} siap digunakan. Mulai dengan mengunggah draf video kreator atau laporan penjualan agar analisis berjalan otomatis.`,
      overallHealthStatus: "HEALTHY",
      metrics,
      topRisks: [],
      priorityActions: [
        {
          actionTitle: "Unggah draf video kreator pertama",
          rationale:
            "Belum ada video yang diperiksa pada kampanye ini. Unggah video atau teks promosi untuk mengecek keamanan klaim dan kelengkapan brief.",
          impactLabel: "Pemeriksaan Video",
          targetRoute: "compliance",
        },
        {
          actionTitle: "Unggah laporan penjualan marketplace",
          rationale:
            "Unggah file laporan pesanan (CSV) untuk menghitung komisi bersih secara otomatis dan menyaring pesanan retur atau batal.",
          impactLabel: "Laporan Komisi",
          targetRoute: "payouts",
        },
      ],
      creatorBreakdown,
    };
  }

  const narrative = await generateDashboardAiNarrative({
    campaignName: campaign.name,
    metrics,
    creatorBreakdown,
    pendingApprovalTitles: approvalRes.approvals.map((a) => a.title),
    env: params.env,
  });

  return {
    generatedAt: new Date().toISOString(),
    analysisEngine: narrative.analysisEngine,
    modelId: narrative.modelId,
    executiveHeadline: narrative.executiveHeadline,
    overallHealthStatus: narrative.overallHealthStatus,
    metrics,
    topRisks: narrative.topRisks,
    priorityActions: narrative.priorityActions,
    creatorBreakdown,
  };
}

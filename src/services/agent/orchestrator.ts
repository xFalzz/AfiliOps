import { randomUUID } from "node:crypto";
import type { SandboxStore } from "@/db/store";
import type {
  AgentRunRecord,
  AiDashboardSummary,
  ApprovalRequestRecord,
  BrandExceptionRecord,
  CutFixDirective,
  PayoutBatchRecord,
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
import {
  assertHumanApprovalGranted,
  evaluateAndInterceptToolCall,
} from "./hitl-interceptor";
import { hashToolArgs, TOOL_REGISTRY } from "./tool-registry";

export interface AgentTraceStreamEvent {
  readonly event: "run_started" | "tool_call" | "hitl_intercepted" | "run_completed";
  readonly data: Record<string, unknown>;
}

/**
 * Generates a realistic 201-order Seller Center CSV sample matching the
 * GlowSerum Q1 benchmark (177 valid + 24 returned/cancelled, Rp 2.450.000 protected).
 */
export function buildSampleAffiliateCsv(): string {
  const rows: string[] = [
    "order_id,creator_handle,order_status,order_amount_idr,postal_code,order_date",
  ];
  let idx = 1;
  const addOrders = (
    handle: string,
    count: number,
    status: string,
    amount: number,
    postalPrefix: string,
    fixedPostal = false,
  ) => {
    for (let i = 0; i < count; i += 1) {
      const id = `ORD-2026-${String(idx).padStart(4, "0")}`;
      const postal = fixedPostal ? postalPrefix : `${postalPrefix}${String(10 + (i % 80))}`;
      rows.push(`${id},${handle},${status},${amount},${postal},2026-12-20T10:${String(i % 59).padStart(2, "0")}:00Z`);
      idx += 1;
    }
  };

  // @salsa.fit: 48 completed + 2 returned (4% return)
  addOrders("@salsa.fit", 48, "COMPLETED", 68750, "121");
  addOrders("@salsa.fit", 2, "RETURNED", 225000, "129");

  // @raka.daily: 92 completed + 4 returned (4% return)
  addOrders("@raka.daily", 92, "COMPLETED", 121739, "101");
  addOrders("@raka.daily", 4, "RETURNED", 275000, "109");

  // @dina.shop: 22 completed + 18 returned (45% return spike + postal burst 16110)
  addOrders("@dina.shop", 11, "COMPLETED", 295455, "16110", true);
  addOrders("@dina.shop", 11, "COMPLETED", 295455, "162");
  addOrders("@dina.shop", 18, "RETURNED", 441667, "163");

  // @nadia.glow: 15 completed (Phase A unapproved!) + 2 cancelled
  addOrders("@nadia.glow", 15, "COMPLETED", 166667, "141");

  // Add 1 duplicate row to test deduplication
  rows.push("ORD-2026-0001,@salsa.fit,COMPLETED,68750,12110,2026-12-20T10:00:00Z");

  return `${rows.join("\n")}\n`;
}

export async function runFaseACompliance(params: {
  readonly store: SandboxStore;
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
  const { store, submissionId, onEvent, env } = params;
  const submission = store.submissions.get(submissionId);
  if (!submission) {
    throw new ApiError(404, "SUBMISSION_NOT_FOUND", `Submission '${submissionId}' tidak ditemukan.`);
  }
  const campaign = store.campaigns.get(submission.campaignId);
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", `Kampanye '${submission.campaignId}' tidak ditemukan.`);
  }

  const aiEnv = getAiEnv(env);
  const runId = randomUUID();
  const run: AgentRunRecord = {
    id: runId,
    campaignId: campaign.id,
    submissionId: submission.id,
    creatorId: submission.creatorId,
    phase: "PHASE_A_COMPLIANCE",
    status: "RUNNING",
    iteration: 1,
    geminiInteractionId: null,
    modelId: aiEnv.provider === "gemini" ? aiEnv.model : `${aiEnv.model} (sandbox)`,
    triggerSource: params.triggerSource ?? "manual_audit",
    humanFeedback: null,
    toolCalls: [],
    createdAt: new Date().toISOString(),
  };
  store.agentRuns.set(run.id, run);

  onEvent?.({
    event: "run_started",
    data: {
      runId: run.id,
      submissionId: submission.id,
      creatorHandle: submission.creatorHandle,
      modelId: run.modelId,
    },
  });

  const recordTool = (
    toolName: ToolName,
    executionStatus: ToolCallTraceEntry["executionStatus"],
    args: Record<string, unknown>,
    summary: string,
    latencyMs: number,
  ): ToolCallTraceEntry => {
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
    onEvent?.({ event: "tool_call", data: { ...entry } });
    return entry;
  };

  const rulebook = getRulebookPreset(campaign.rulebookPreset);
  const activeExceptions = Array.from(store.brandExceptions.values()).filter(
    (e) => e.campaignId === campaign.id && e.isActive,
  );
  const companion = await checkLocalEngineStatus(env);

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
        transcript: submission.frames.map((f) => f.spoken).join(" ") || submission.caption,
        onScreenTexts: submission.frames.map((f) => f.visual),
        visualObservations: submission.frames.map((f) => `${f.scene}: ${f.visual}`),
        analysisEngine: aiEnv.provider === "gemini" ? "gemini-interactions" : "sandbox-deterministic",
        modelId: run.modelId,
        inspectedAt: new Date().toISOString(),
        durationMs: 420,
        segments: submission.frames.map((f) => ({
          timestampSec: f.startSec,
          timestampLabel: `00:${String(f.startSec).padStart(2, "0")}`,
          channel: "audio" as const,
          text: `${f.spoken} ${f.visual}`.trim(),
        })),
      };
      submission.inspectionArtifact = artifact;
      recordTool(
        toolName,
        "AUTO_EXECUTED",
        { submissionId: submission.id },
        `Ekstrak transkrip ${submission.durationSec} dtk, ${artifact.onScreenTexts.length} teks layar, dan ${artifact.segments.length} segmen waktu.`,
        Math.max(12, Date.now() - t0),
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
      recordTool(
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
      const creator = store.creators.get(submission.creatorId);
      const pastSubs = Array.from(store.submissions.values()).filter(
        (s) => s.creatorId === submission.creatorId,
      );
      recordTool(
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

      const critCount = ctx.latestEvalResult.violations.filter((v) => v.severity === "CRITICAL").length;
      const warnCount = ctx.latestEvalResult.violations.filter((v) => v.severity === "WARNING").length;

      recordTool(
        toolName,
        "AUTO_EXECUTED",
        { submissionId: submission.id, campaignId: campaign.id },
        ctx.latestEvalResult.autoApproved
          ? `Skor ${ctx.latestEvalResult.score}/100 (0 pelanggaran kritis, ${ctx.latestEvalResult.suppressedByExceptionIds.length} disaring memori brand): LULUS OTOMATIS.`
          : `Skor ${ctx.latestEvalResult.score}/100: ${critCount} KRITIS, ${warnCount} PERINGATAN (${ctx.latestEvalResult.suppressedByExceptionIds.length} disaring memori brand).`,
        Math.max(15, Date.now() - t0),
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
        ? `Halo ${submission.creatorHandle}, mohon penyesuaian pada detik ${firstV.timestampLabel} (${firstV.ruleCode}). Ganti kalimat dengan "${firstV.safeSubtitleReplacement}" dan pastikan poin brief wajib (GLOW15 & #ad) tercantum ya.`
        : `Halo ${submission.creatorHandle}, draf konten Anda sudah memenuhi panduan kepatuhan.`;

      recordTool(
        toolName,
        "AUTO_DRAFTED",
        { submissionId: submission.id, operationsCount: guide.cutFixDirective.operations.length },
        `Menyusun draf revisi per detik & ${guide.cutFixDirective.operations.length} operasi CutFixDirective untuk Luna Studio.`,
        Math.max(18, Date.now() - t0),
      );
      return {
        result: {
          draftMessage: ctx.latestDraftMessage,
          operationsCount: guide.cutFixDirective.operations.length,
        },
      };
    }

    if (toolName === "dispatch_revision_or_rejection") {
      const proposedDraft =
        typeof rawArgs.draftMessage === "string" && rawArgs.draftMessage.length >= 10
          ? rawArgs.draftMessage
          : ctx.latestDraftMessage;
      const firstV = submission.violations[0];
      const gateOutcome = evaluateAndInterceptToolCall({
        store,
        agentRunId: run.id,
        campaignId: campaign.id,
        submissionId: submission.id,
        creatorId: submission.creatorId,
        creatorHandle: submission.creatorHandle,
        payoutBatchId: null,
        type: "CONTENT",
        gateType: "TIER_3_HARD_GATE",
        toolName: "dispatch_revision_or_rejection",
        idempotencyKey: `IDEMP-REV-${submission.creatorHandle.replace("@", "").toUpperCase()}-V${submission.version}`,
        title: `Kirim permintaan revisi kepatuhan ke ${submission.creatorHandle}`,
        riskSummary: `Risiko Tinggi: Relasi Kreator & Revisi Konten (Skor ${submission.complianceScore ?? 0}/100)`,
        evidenceSummary: firstV
          ? `Detik ${firstV.timestampLabel} (${firstV.ruleCode}): "${firstV.violationQuote}". Total ${submission.violations.length} temuan.`
          : `Skor ${submission.complianceScore ?? 0}/100 di bawah ambang otonomi ${campaign.autonomyPolicy.minAutoApproveScore}.`,
        beforeLabel: "Potensi penalti iklan / pelanggaran brief",
        afterLabel: "Konten aman sesuai Rulebook + kode GLOW15",
        draftMessage: proposedDraft,
        cutFixDirective: ctx.latestDirective,
        proposedArgs: {
          submissionId: submission.id,
          action: "request_revision",
          draftMessage: proposedDraft,
        },
      });

      ctx.approvalRequest = gateOutcome.approvalRequest;
      submission.status = "WAITING_HUMAN_APPROVAL";
      run.status = "WAITING_HUMAN_APPROVAL";

      recordTool(
        toolName,
        "INTERCEPTED_HITL",
        { submissionId: submission.id, action: "request_revision" },
        gateOutcome.reason,
        Math.max(4, Date.now() - t0),
      );

      if (ctx.approvalRequest) {
        onEvent?.({
          event: "hitl_intercepted",
          data: {
            approvalId: ctx.approvalRequest.id,
            gateType: ctx.approvalRequest.gateType,
            title: ctx.approvalRequest.title,
          },
        });
      }

      return {
        result: {
          status: "INTERCEPTED_BY_POLICY_GATE",
          approvalId: ctx.approvalRequest?.id ?? null,
        },
        haltedByHitl: true,
      };
    }

    return { result: { ok: true } };
  };

  // Attempt true autonomous Gemini tool-calling loop when API key is present
  const liveLoop = await runGeminiAutonomousComplianceLoop({
    submission,
    campaignId: campaign.id,
    executeTool: executeNamedTool,
    env,
  });

  if (liveLoop) {
    run.geminiInteractionId = liveLoop.interactionId;
  }

  // Guarantee complete deterministic execution if sandbox mode OR if Gemini stopped before evaluating/gating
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

    store.appendAudit({
      campaignId: campaign.id,
      agentRunId: run.id,
      actorType: "AGENT_TIER_1",
      actorId: "fase-a-compliance-agent",
      eventType: "submission.auto_approved",
      summary: `Meloloskan draf ${submission.creatorHandle} v${submission.version} otomatis (Skor ${evalRes.score}/100, 0 pelanggaran kritis).`,
      entityType: "submission",
      entityId: submission.id,
      reversible: false,
    });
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

  // Sync payout phase-A clearance if creator has a pending batch
  recomputePayoutStatusesForPolicy(store, campaign.id);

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

export function runFaseBReconciliation(params: {
  readonly store: SandboxStore;
  readonly campaignId: string;
  readonly csvText: string;
  readonly period: string;
}): {
  readonly run: AgentRunRecord;
  readonly batches: readonly PayoutBatchRecord[];
  readonly totalValidOrders: number;
  readonly totalDroppedOrders: number;
  readonly duplicateCount: number;
  readonly totalPreventedLeakageIdr: bigint;
} {
  const { store, campaignId, csvText, period } = params;
  const campaign = store.campaigns.get(campaignId);
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", `Kampanye '${campaignId}' tidak ditemukan.`);
  }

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

  const runId = randomUUID();
  const run: AgentRunRecord = {
    id: runId,
    campaignId: campaign.id,
    submissionId: null,
    creatorId: null,
    phase: "PHASE_B_PAYOUT",
    status: "RUNNING",
    iteration: 1,
    geminiInteractionId: null,
    modelId: "deterministic-bigint-engine",
    triggerSource: "csv_reconciliation",
    humanFeedback: null,
    toolCalls: [],
    createdAt: new Date().toISOString(),
  };

  run.toolCalls.push({
    id: randomUUID(),
    agentRunId: runId,
    sequenceNo: 1,
    toolName: "parse_and_clean_affiliate_csv",
    tier: "TIER_1",
    executionStatus: "AUTO_EXECUTED",
    args: { campaignId, period, rows: cleaned.completedOrders.length + cleaned.returnedOrders.length + cleaned.cancelledOrders.length },
    argsSha256: hashToolArgs({ campaignId, period }),
    summary: `Membersihkan CSV: ${cleaned.completedOrders.length} valid, ${cleaned.returnedOrders.length} retur, ${cleaned.cancelledOrders.length} batal, ${cleaned.duplicateOrderIds.length} duplikat dibuang.`,
    latencyMs: 14,
    createdAt: new Date().toISOString(),
  });

  // Replace existing non-settled batches for this campaign & period
  for (const [id, existing] of store.payoutBatches.entries()) {
    if (existing.campaignId === campaignId && existing.period === period && existing.status !== "SETTLED") {
      store.payoutBatches.delete(id);
    }
  }

  const createdBatches: PayoutBatchRecord[] = [];
  let hasHitlBatch = false;

  for (const handle of cleaned.uniqueCreators) {
    const creator = Array.from(store.creators.values()).find(
      (c) => c.handle.toLowerCase() === handle.toLowerCase(),
    );
    const creatorId = creator?.id ?? randomUUID();
    const creatorInitials =
      creator?.initials ?? handle.replace("@", "").slice(0, 2).toUpperCase();
    const creatorTier = creator?.tier ?? "Micro Tier B";
    const baseFeeIdr = creator?.defaultBaseFeeIdr ?? 150_000n;
    const commissionBps = creator?.defaultCommissionBps ?? 1000;

    // Check latest Phase A submission status for this creator
    const creatorSubs = Array.from(store.submissions.values())
      .filter((s) => s.campaignId === campaignId && s.creatorHandle.toLowerCase() === handle.toLowerCase())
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
      creatorId,
      creatorHandle: handle,
      period,
      baseFeeIdr,
      bonusIdr: 0n,
      commissionBps,
      cleaned,
      anomalies,
      policy: campaign.autonomyPolicy,
      phaseACleared,
    });

    const batch: PayoutBatchRecord = {
      id: randomUUID(),
      campaignId,
      creatorId,
      creatorHandle: handle,
      creatorInitials,
      creatorTier,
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
    store.payoutBatches.set(batch.id, batch);
    createdBatches.push(batch);

    if (calc.requiresHitl) {
      hasHitlBatch = true;
      const isAnomaly = anomalies.length > 0;
      const toolName: ToolName = isAnomaly ? "flag_creator_high_risk" : "release_payout_settlement";
      evaluateAndInterceptToolCall({
        store,
        agentRunId: runId,
        campaignId,
        submissionId: latestSub?.id ?? null,
        creatorId,
        creatorHandle: handle,
        payoutBatchId: batch.id,
        type: "PAYOUT",
        gateType: isAnomaly ? "ANOMALY_HOLD_GATE" : "POLICY_THRESHOLD_GATE",
        toolName,
        idempotencyKey: batch.idempotencyKey,
        title: isAnomaly
          ? `Tahan escrow ${formatIdr(batch.netPayoutIdr)} milik ${handle}`
          : `Rilis payout ${formatIdr(batch.netPayoutIdr)} untuk ${handle}`,
        riskSummary: isAnomaly
          ? `Risiko Kritis: ${anomalies.map((a) => a.code).join(", ")}`
          : `Nominal Melebihi Ambang Otonomi (${formatIdr(campaign.autonomyPolicy.maxAutoQueuePayoutIdr)})`,
        evidenceSummary: isAnomaly
          ? anomalies.map((a) => a.message).join(" ")
          : `${batch.orderStats.validCompletedCount} order valid, ${batch.orderStats.returnedCount} retur sudah dipotong deterministik.`,
        beforeLabel: `Potensi klaim kotor: ${formatIdr(batch.netPayoutIdr + batch.preventedLeakageIdr)}`,
        afterLabel: isAnomaly
          ? `Ditahan aman di escrow: ${formatIdr(batch.netPayoutIdr)}`
          : `Net bersih terverifikasi: ${formatIdr(batch.netPayoutIdr)}`,
        draftMessage: isAnomaly
          ? `Halo ${handle}, pencairan periode ${period} ditahan sementara di escrow untuk verifikasi (${anomalies[0]?.message ?? "anomali terdeteksi"}).`
          : `Slip komisi ${campaign.name} untuk ${handle}: Net bersih ${formatIdr(batch.netPayoutIdr)} (${batch.orderStats.validCompletedCount} order valid).`,
        cutFixDirective: null,
        proposedArgs: {
          payoutBatchId: batch.id,
          idempotencyKey: batch.idempotencyKey,
          netPayoutIdr: batch.netPayoutIdr.toString(),
        },
      });
    }
  }

  run.status = hasHitlBatch ? "WAITING_HUMAN_APPROVAL" : "COMPLETED";
  store.agentRuns.set(run.id, run);

  const totalPreventedLeakageIdr = createdBatches.reduce(
    (sum, b) => sum + b.preventedLeakageIdr + (b.status === "HELD_ANOMALY" ? b.netPayoutIdr : 0n),
    0n,
  );

  store.appendAudit({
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

export function recomputePayoutStatusesForPolicy(
  store: SandboxStore,
  campaignId: string,
): readonly PayoutBatchRecord[] {
  const campaign = store.campaigns.get(campaignId);
  if (!campaign) return [];
  const policy = campaign.autonomyPolicy;
  const updated: PayoutBatchRecord[] = [];

  for (const batch of store.payoutBatches.values()) {
    if (batch.campaignId !== campaignId) continue;
    if (batch.status === "SETTLED") {
      updated.push(batch);
      continue;
    }

    // Re-check Phase A status
    const creatorSubs = Array.from(store.submissions.values())
      .filter(
        (s) =>
          s.campaignId === campaignId &&
          s.creatorHandle.toLowerCase() === batch.creatorHandle.toLowerCase(),
      )
      .sort((a, b) => b.version - a.version);
    const latestSub = creatorSubs[0];
    const phaseACleared =
      !latestSub ||
      latestSub.status === "APPROVED_TO_PUBLISH" ||
      latestSub.status === "OVERRIDDEN_APPROVED";
    batch.phaseACleared = phaseACleared;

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
    batch.anomalies = newAnomalies;

    const hasAnomalies = newAnomalies.length > 0;
    const exceedsThreshold = batch.netPayoutIdr > BigInt(policy.maxAutoQueuePayoutIdr);
    batch.status = hasAnomalies
      ? "HELD_ANOMALY"
      : exceedsThreshold
        ? "WAITING_HUMAN_APPROVAL"
        : "AUTO_QUEUE_READY";
    updated.push(batch);
  }

  return updated;
}

export async function processApprovalDecision(params: {
  readonly store: SandboxStore;
  readonly approvalId: string;
  readonly decision: "APPROVE" | "OVERRIDE_ADD_EXCEPTION" | "REJECT_WITH_FEEDBACK";
  readonly editedDraftMessage?: string;
  readonly feedback?: string;
  readonly exceptionPattern?: string;
  readonly decidedBy?: string;
  readonly env?: EnvSource;
}): Promise<{
  readonly approval: ApprovalRequestRecord;
  readonly auditLogId: string;
  readonly replanSummary?: string;
  readonly addedException?: BrandExceptionRecord;
}> {
  const { store, approvalId, decision } = params;
  const approval = store.approvals.get(approvalId);
  assertHumanApprovalGranted(approval);
  const target = approval!;
  const actor = params.decidedBy?.trim() || "Brand Manager (HITL)";

  if (params.editedDraftMessage && params.editedDraftMessage.trim().length > 0) {
    target.draftMessage = params.editedDraftMessage.trim();
  }

  if (decision === "REJECT_WITH_FEEDBACK") {
    const feedbackText = params.feedback?.trim();
    if (!feedbackText || feedbackText.length < 5) {
      throw new ApiError(
        422,
        "FEEDBACK_REQUIRED",
        "Arahan koreksi minimal 5 karakter wajib diisi untuk memicu Agent Re-Planning.",
      );
    }

    const sub = target.submissionId ? store.submissions.get(target.submissionId) : undefined;
    const nextIteration = target.iteration + 1;
    const replan = await replanRevisionWithFeedback({
      creatorHandle: target.creatorHandle,
      currentDraft: target.draftMessage,
      currentDirective: target.cutFixDirective,
      violations: sub?.violations ?? [],
      humanFeedback: feedbackText,
      iteration: nextIteration,
      runId: target.agentRunId,
      env: params.env,
    });

    target.iteration = nextIteration;
    target.draftMessage = replan.draftMessage;
    target.cutFixDirective = replan.cutFixDirective;

    const audit = store.appendAudit({
      campaignId: target.campaignId,
      agentRunId: target.agentRunId,
      actorType: "HUMAN_HITL",
      actorId: actor,
      eventType: "agent.replanned_from_feedback",
      summary: `Re-Plan Iterasi #${nextIteration} untuk ${target.creatorHandle} berdasarkan arahan: "${feedbackText.slice(0, 90)}"`,
      entityType: "approval_request",
      entityId: target.id,
      reversible: false,
    });

    return {
      approval: target,
      auditLogId: audit.id,
      replanSummary: replan.reasoningSummary,
    };
  }

  if (decision === "APPROVE") {
    const prevApprovalStatus = target.status;
    const sub = target.submissionId ? store.submissions.get(target.submissionId) : undefined;
    const prevSubStatus = sub?.status;
    const batch = target.payoutBatchId ? store.payoutBatches.get(target.payoutBatchId) : undefined;
    const prevBatchStatus = batch?.status;

    target.status = "APPROVED";
    target.decidedBy = actor;
    target.decidedAt = new Date().toISOString();
    if (target.cutFixDirective) {
      target.cutFixDirective = { ...target.cutFixDirective, approvedByHuman: true };
    }

    if (sub && target.type === "CONTENT") {
      sub.status = "REVISION_REQUESTED";
    }
    if (batch && target.type === "PAYOUT") {
      batch.status = target.toolName === "flag_creator_high_risk" ? "HELD_ANOMALY" : "SETTLED";
    }

    const audit = store.appendAudit(
      {
        campaignId: target.campaignId,
        agentRunId: target.agentRunId,
        actorType: "HUMAN_HITL",
        actorId: actor,
        eventType: "approval.approved",
        summary: `Menyetujui eksekusi '${target.title}' (kunci ${target.idempotencyKey.slice(0, 14)}).`,
        entityType: "approval_request",
        entityId: target.id,
        reversible: true,
      },
      () => {
        target.status = prevApprovalStatus;
        target.decidedBy = null;
        target.decidedAt = null;
        if (target.cutFixDirective) {
          target.cutFixDirective = { ...target.cutFixDirective, approvedByHuman: false };
        }
        if (sub && prevSubStatus) sub.status = prevSubStatus;
        if (batch && prevBatchStatus) batch.status = prevBatchStatus;
      },
    );

    return { approval: target, auditLogId: audit.id };
  }

  // Override approval and save a matching brand exception.
  const prevApprovalStatus = target.status;
  const sub = target.submissionId ? store.submissions.get(target.submissionId) : undefined;
  const prevSubStatus = sub?.status;
  const prevSubScore = sub?.complianceScore ?? null;
  const batch = target.payoutBatchId ? store.payoutBatches.get(target.payoutBatchId) : undefined;
  const prevBatchStatus = batch?.status;

  target.status = "OVERRIDDEN";
  target.decidedBy = actor;
  target.decidedAt = new Date().toISOString();

  const derivedPattern =
    params.exceptionPattern?.trim() ||
    sub?.violations[0]?.violationQuote.slice(0, 60) ||
    `Pengecualian konteks ${target.creatorHandle}`;
  const derivedRuleCode = sub?.violations[0]?.ruleCode || "ANY";

  const addedException: BrandExceptionRecord = {
    id: randomUUID(),
    campaignId: target.campaignId,
    ruleCode: derivedRuleCode,
    exceptionPattern: derivedPattern,
    rationale:
      params.feedback?.trim() ||
      `Di-override aman oleh ${actor} dari kartu HITL ${target.title}.`,
    approvedBy: actor,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  store.brandExceptions.set(addedException.id, addedException);

  if (sub && target.type === "CONTENT") {
    sub.status = "OVERRIDDEN_APPROVED";
    sub.complianceScore = Math.max(sub.complianceScore ?? 0, 92);
    recomputePayoutStatusesForPolicy(store, target.campaignId);
  }
  if (batch && target.type === "PAYOUT") {
    batch.status = "AUTO_QUEUE_READY";
  }

  const createdExcId = addedException.id;
  const audit = store.appendAudit(
    {
      campaignId: target.campaignId,
      agentRunId: target.agentRunId,
      actorType: "HUMAN_HITL",
      actorId: actor,
      eventType: "approval.overridden_with_exception",
      summary: `Override aman '${target.title}' dan menyimpan pola "${derivedPattern.slice(0, 50)}" ke Brand Exception Memory.`,
      entityType: "approval_request",
      entityId: target.id,
      reversible: true,
    },
    () => {
      target.status = prevApprovalStatus;
      target.decidedBy = null;
      target.decidedAt = null;
      store.brandExceptions.delete(createdExcId);
      if (sub && prevSubStatus) {
        sub.status = prevSubStatus;
        sub.complianceScore = prevSubScore;
      }
      if (batch && prevBatchStatus) {
        batch.status = prevBatchStatus;
      }
      recomputePayoutStatusesForPolicy(store, target.campaignId);
    },
  );

  return {
    approval: target,
    auditLogId: audit.id,
    addedException,
  };
}

export function rollbackAuditAction(
  store: SandboxStore,
  auditLogId: string,
): { readonly rolledBack: boolean; readonly auditId: string } {
  const entry = store.auditLogs.find((l) => l.id === auditLogId);
  if (!entry) {
    throw new ApiError(404, "AUDIT_LOG_NOT_FOUND", "Catatan audit log tidak ditemukan.");
  }
  if (!entry.reversible) {
    throw new ApiError(409, "ACTION_NOT_REVERSIBLE", "Catatan audit ini tidak mendukung rollback.");
  }
  if (entry.rolledBack) {
    throw new ApiError(409, "ALREADY_ROLLED_BACK", "Aksi ini sudah di-rollback sebelumnya.");
  }

  const ok = store.executeRollback(entry.id);
  if (!ok) {
    throw new ApiError(409, "ROLLBACK_HANDLER_MISSING", "State rollback untuk aksi ini tidak lagi tersedia.");
  }
  entry.rolledBack = true;

  const rbLog = store.appendAudit({
    campaignId: entry.campaignId,
    agentRunId: entry.agentRunId,
    actorType: "ROLLBACK",
    actorId: "Brand Manager (Rollback)",
    eventType: "audit.rolled_back",
    summary: `Membatalkan (Rollback) aksi sebelumnya: ${entry.summary}`,
    entityType: entry.entityType,
    entityId: entry.entityId,
    reversible: false,
  });

  return { rolledBack: true, auditId: rbLog.id };
}

/**
 * Builds the comprehensive AI Executive Dashboard summary across ALL user results
 * (Submissions, Compliance Scores, Payouts, Prevented Leakage, HITL Queue, Exceptions).
 */
export async function buildDashboardAiSummary(params: {
  readonly store: SandboxStore;
  readonly campaignId: string;
  readonly env?: EnvSource;
}): Promise<AiDashboardSummary> {
  const { store, campaignId, env } = params;
  const campaign = store.campaigns.get(campaignId);
  if (!campaign) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", `Kampanye '${campaignId}' tidak ditemukan.`);
  }

  const submissions = Array.from(store.submissions.values()).filter(
    (s) => s.campaignId === campaignId,
  );
  const batches = Array.from(store.payoutBatches.values()).filter(
    (b) => b.campaignId === campaignId,
  );
  const pendingApprovals = Array.from(store.approvals.values()).filter(
    (a) => a.campaignId === campaignId && a.status === "WAITING_HUMAN_APPROVAL",
  );
  const activeExceptions = Array.from(store.brandExceptions.values()).filter(
    (e) => e.campaignId === campaignId && e.isActive,
  );

  const scored = submissions.filter((s) => typeof s.complianceScore === "number");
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

  const creatorBreakdown: AiDashboardSummary["creatorBreakdown"] = Array.from(
    store.creators.values(),
  ).map((creator) => {
    const latestSub = submissions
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
    totalCampaigns: store.campaigns.size,
    totalSubmissions: submissions.length,
    avgComplianceScore,
    pendingHitlCount: pendingApprovals.length,
    totalValidOrders,
    totalDroppedOrders,
    totalNetPayoutIdr: totalNetPayoutIdr.toString(),
    totalPreventedLeakageIdr: totalPreventedLeakageIdr.toString(),
    activeExceptionsCount: activeExceptions.length,
    auditLogEntriesCount: store.auditLogs.length,
  };

  const narrative = await generateDashboardAiNarrative({
    campaignName: campaign.name,
    metrics,
    creatorBreakdown,
    pendingApprovalTitles: pendingApprovals.map((a) => a.title),
    env,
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

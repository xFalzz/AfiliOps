import { randomUUID } from "node:crypto";
import type { SandboxStore } from "@/db/store";
import type {
  ApprovalRequestRecord,
  CutFixDirective,
  ToolName,
} from "@/db/types";
import { ApiError } from "@/lib/errors";
import { hashToolArgs, isTier3Tool, TOOL_REGISTRY } from "./tool-registry";

export interface InterceptHitlInput {
  readonly store: SandboxStore;
  readonly agentRunId: string;
  readonly campaignId: string;
  readonly submissionId: string | null;
  readonly creatorId: string | null;
  readonly creatorHandle: string;
  readonly payoutBatchId: string | null;
  readonly type: "CONTENT" | "PAYOUT";
  readonly gateType: "TIER_3_HARD_GATE" | "POLICY_THRESHOLD_GATE" | "ANOMALY_HOLD_GATE";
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
}

export interface PolicyEvaluationOutcome {
  readonly intercepted: boolean;
  readonly reason: string;
  readonly approvalRequest: ApprovalRequestRecord | null;
}

/**
 * Code-Enforced HITL Policy Interceptor.
 * Deterministic backend boundary: NO Tier 3 tool or policy-violating action can ever
 * execute automatically regardless of LLM output or prompt injection attempts.
 */
export function evaluateAndInterceptToolCall(
  input: InterceptHitlInput,
  forceIntercept = false,
): PolicyEvaluationOutcome {
  const tier = TOOL_REGISTRY[input.toolName].tier;
  const mustIntercept = isTier3Tool(input.toolName) || forceIntercept;

  if (!mustIntercept) {
    return {
      intercepted: false,
      reason: `Tool ${input.toolName} (${tier}) diizinkan berjalan otonom.`,
      approvalRequest: null,
    };
  }

  // Deduplicate existing pending approval for the same idempotencyKey
  const existing = Array.from(input.store.approvals.values()).find(
    (a) =>
      a.idempotencyKey === input.idempotencyKey &&
      a.status === "WAITING_HUMAN_APPROVAL",
  );
  if (existing) {
    existing.draftMessage = input.draftMessage;
    existing.cutFixDirective = input.cutFixDirective;
    existing.proposedArgs = input.proposedArgs;
    existing.proposedArgsSha256 = hashToolArgs(input.proposedArgs);
    return {
      intercepted: true,
      reason: `DICEGAT POLICY GATE (${tier}): Memperbarui kartu antrean HITL ${existing.idempotencyKey}.`,
      approvalRequest: existing,
    };
  }

  const argsSha256 = hashToolArgs(input.proposedArgs);
  const approval: ApprovalRequestRecord = {
    id: randomUUID(),
    agentRunId: input.agentRunId,
    campaignId: input.campaignId,
    submissionId: input.submissionId,
    creatorId: input.creatorId,
    creatorHandle: input.creatorHandle,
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
    cutFixDirective: input.cutFixDirective,
    proposedArgs: input.proposedArgs,
    proposedArgsSha256: argsSha256,
    decidedBy: null,
    decidedAt: null,
    createdAt: new Date().toISOString(),
  };

  input.store.approvals.set(approval.id, approval);

  input.store.appendAudit({
    campaignId: input.campaignId,
    agentRunId: input.agentRunId,
    actorType: "POLICY_GATE",
    actorId: "hitl-policy-interceptor",
    eventType: "tool.intercepted_hitl",
    summary: `Mencegat ${input.toolName} (${input.gateType}) untuk ${input.creatorHandle}: ${input.title}`,
    entityType: "approval_request",
    entityId: approval.id,
    reversible: false,
  });

  return {
    intercepted: true,
    reason: `DICEGAT POLICY GATE (${tier}): Aksi '${input.toolName}' dihentikan deterministik dan dialihkan ke Antrean HITL.`,
    approvalRequest: approval,
  };
}

/**
 * Hard guard invoked before any Tier 3 side effect is committed.
 */
export function assertHumanApprovalGranted(approval: ApprovalRequestRecord | undefined): void {
  if (!approval) {
    throw new ApiError(404, "APPROVAL_NOT_FOUND", "Permintaan persetujuan HITL tidak ditemukan.");
  }
  if (approval.status !== "WAITING_HUMAN_APPROVAL") {
    throw new ApiError(
      409,
      "APPROVAL_ALREADY_DECIDED",
      `Permintaan HITL ini sudah berstatus ${approval.status} dan tidak dapat diproses ulang.`,
    );
  }
}

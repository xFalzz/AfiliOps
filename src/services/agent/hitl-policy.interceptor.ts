import { createHash } from 'node:crypto';
import type {
  ApprovalRequestRecord,
  AutonomyPolicy,
  HitlGateType,
  ToolCallLogRecord,
  ToolName,
} from '@/db/schema';
import type { RepositoryBundle } from '@/db/repositories/interfaces';
import { redactSensitiveObject } from '@/lib/security/redactor';
import { TOOL_REGISTRY } from './tool-registry';

export interface PolicyGateInvokeInput<TResult> {
  readonly agentRunId: string;
  readonly campaignId: string;
  readonly submissionId?: string | null;
  readonly creatorId?: string | null;
  readonly payoutBatchId?: string | null;
  readonly sequenceNo: number;
  readonly toolName: ToolName;
  readonly args: Readonly<Record<string, unknown>>;
  readonly policy: AutonomyPolicy;
  readonly riskSummary: string;
  readonly forceGateType?: HitlGateType;
  readonly executor: (validatedArgs: Readonly<Record<string, unknown>>) => Promise<TResult>;
}

export interface PolicyGateOutcome<TResult> {
  readonly intercepted: boolean;
  readonly toolCallLog: ToolCallLogRecord;
  readonly approvalRequest: ApprovalRequestRecord | null;
  readonly result: TResult | null;
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalizeValue((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function computeArgsSha256(args: Readonly<Record<string, unknown>>): string {
  return createHash('sha256')
    .update(JSON.stringify(canonicalizeValue(args)))
    .digest('hex');
}

export class HitlPolicyInterceptor {
  private readonly repos: RepositoryBundle;

  constructor(repos: RepositoryBundle) {
    this.repos = repos;
  }

  async invoke<TResult>(
    input: PolicyGateInvokeInput<TResult>,
  ): Promise<PolicyGateOutcome<TResult>> {
    const toolDef = TOOL_REGISTRY[input.toolName];
    const validatedArgs = toolDef.inputSchema.parse(input.args) as Readonly<
      Record<string, unknown>
    >;
    const safeArgs = redactSensitiveObject(validatedArgs);
    const argsSha256 = computeArgsSha256(safeArgs);

    const isTier3 = toolDef.tier === 'TIER_3';
    const gateType: HitlGateType | null = isTier3
      ? 'TIER_3_HARD_GATE'
      : input.forceGateType ?? null;

    if (gateType !== null) {
      return this.interceptAndHold(input, toolDef.name, toolDef.tier, gateType, safeArgs, argsSha256);
    }

    const start = Date.now();
    const result = await input.executor(validatedArgs);
    const latencyMs = Math.max(0, Date.now() - start);

    const toolLog = await this.repos.toolCallLogs.create({
      agentRunId: input.agentRunId,
      sequenceNo: input.sequenceNo,
      toolName: toolDef.name,
      tier: toolDef.tier,
      executionStatus: toolDef.tier === 'TIER_2' ? 'AUTO_DRAFTED' : 'AUTO_EXECUTED',
      args: safeArgs,
      argsSha256,
      result:
        typeof result === 'object' && result !== null
          ? (result as Readonly<Record<string, unknown>>)
          : { value: result },
      latencyMs,
    });

    return {
      intercepted: false,
      toolCallLog: toolLog,
      approvalRequest: null,
      result,
    };
  }

  private async interceptAndHold<TResult>(
    input: PolicyGateInvokeInput<TResult>,
    toolName: ToolName,
    tier: 'TIER_1' | 'TIER_2' | 'TIER_3',
    gateType: HitlGateType,
    safeArgs: Readonly<Record<string, unknown>>,
    argsSha256: string,
  ): Promise<PolicyGateOutcome<TResult>> {
    const toolLog = await this.repos.toolCallLogs.create({
      agentRunId: input.agentRunId,
      sequenceNo: input.sequenceNo,
      toolName,
      tier,
      executionStatus: 'INTERCEPTED_HITL',
      args: safeArgs,
      argsSha256,
      policyReason: input.riskSummary,
    });

    const approval = await this.repos.approvalRequests.create({
      agentRunId: input.agentRunId,
      toolCallLogId: toolLog.id,
      campaignId: input.campaignId,
      submissionId: input.submissionId ?? null,
      creatorId: input.creatorId ?? null,
      payoutBatchId: input.payoutBatchId ?? null,
      gateType,
      toolName,
      proposedArgs: safeArgs,
      proposedArgsSha256: argsSha256,
      riskSummary: input.riskSummary,
      policySnapshot: input.policy,
      status: 'WAITING_HUMAN_APPROVAL',
    });

    await this.repos.agentRuns.updateStatus(input.agentRunId, 'WAITING_HUMAN_APPROVAL');
    await this.repos.auditLogs.append({
      campaignId: input.campaignId,
      agentRunId: input.agentRunId,
      actorType: 'POLICY_GATE',
      actorId: 'hitl-policy-interceptor',
      eventType: 'tool.intercepted_hitl',
      entityType: 'approval_request',
      entityId: approval.id,
      payloadAfter: { toolName, tier, gateType, argsSha256 },
    });

    return {
      intercepted: true,
      toolCallLog: toolLog,
      approvalRequest: approval,
      result: null,
    };
  }
}

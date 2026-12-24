import {
  boolean,
  char,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  agentPhaseEnum,
  agentRunStatusEnum,
  approvalDecisionEnum,
  approvalStatusEnum,
  exceptionScopeEnum,
  hitlGateTypeEnum,
  toolExecutionStatusEnum,
  toolNameEnum,
  toolTierEnum,
} from './enums';
import type { AutonomyPolicy } from './types';
import { campaigns, creators, submissions } from './core';
import { payoutBatches } from './ledger';

export const agentRuns = pgTable(
  'agent_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    submissionId: uuid('submission_id').references(() => submissions.id, {
      onDelete: 'set null',
    }),
    creatorId: uuid('creator_id').references(() => creators.id, {
      onDelete: 'set null',
    }),
    phase: agentPhaseEnum('phase').notNull(),
    status: agentRunStatusEnum('status').default('QUEUED').notNull(),
    iteration: integer('iteration').default(1).notNull(),
    parentRunId: uuid('parent_run_id').references((): AnyPgColumn => agentRuns.id, {
      onDelete: 'set null',
    }),
    providerInteractionId: text('provider_interaction_id'),
    modelId: text('model_id').notNull(),
    triggerSource: text('trigger_source').notNull(),
    inputSnapshot: jsonb('input_snapshot')
      .$type<Readonly<Record<string, unknown>>>()
      .default({})
      .notNull(),
    humanFeedback: text('human_feedback'),
    finalOutput: jsonb('final_output').$type<Readonly<Record<string, unknown>> | null>(),
    errorSummary: jsonb('error_summary').$type<{
      readonly code: string;
      readonly message: string;
      readonly retryable: boolean;
    } | null>(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_agent_runs_campaign_phase_status').on(
      table.campaignId,
      table.phase,
      table.status,
    ),
    index('idx_agent_runs_submission_iter').on(table.submissionId, table.iteration),
    index('idx_agent_runs_parent')
      .on(table.parentRunId)
      .where(sql`${table.parentRunId} IS NOT NULL`),
  ],
);

export const toolCallLogs = pgTable(
  'tool_call_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agentRunId: uuid('agent_run_id')
      .notNull()
      .references(() => agentRuns.id, { onDelete: 'restrict' }),
    sequenceNo: integer('sequence_no').notNull(),
    toolName: toolNameEnum('tool_name').notNull(),
    tier: toolTierEnum('tier').notNull(),
    executionStatus: toolExecutionStatusEnum('execution_status').notNull(),
    args: jsonb('args').$type<Readonly<Record<string, unknown>>>().notNull(),
    argsSha256: char('args_sha256', { length: 64 }).notNull(),
    result: jsonb('result').$type<Readonly<Record<string, unknown>> | null>(),
    policyReason: text('policy_reason'),
    latencyMs: integer('latency_ms'),
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_tool_call_logs_run_seq').on(table.agentRunId, table.sequenceNo),
    index('idx_tool_call_logs_tool_status').on(
      table.toolName,
      table.executionStatus,
      table.createdAt,
    ),
    index('idx_tool_call_logs_tier_status').on(table.tier, table.executionStatus),
  ],
);

export const approvalRequests = pgTable(
  'approval_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agentRunId: uuid('agent_run_id')
      .notNull()
      .references(() => agentRuns.id, { onDelete: 'restrict' }),
    toolCallLogId: uuid('tool_call_log_id')
      .notNull()
      .unique()
      .references(() => toolCallLogs.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    submissionId: uuid('submission_id').references(() => submissions.id, {
      onDelete: 'set null',
    }),
    creatorId: uuid('creator_id').references(() => creators.id, {
      onDelete: 'set null',
    }),
    payoutBatchId: uuid('payout_batch_id').references(() => payoutBatches.id, {
      onDelete: 'set null',
    }),
    gateType: hitlGateTypeEnum('gate_type').notNull(),
    toolName: toolNameEnum('tool_name').notNull(),
    proposedArgs: jsonb('proposed_args')
      .$type<Readonly<Record<string, unknown>>>()
      .notNull(),
    proposedArgsSha256: char('proposed_args_sha256', { length: 64 }).notNull(),
    riskSummary: text('risk_summary').notNull(),
    policySnapshot: jsonb('policy_snapshot').$type<AutonomyPolicy>().notNull(),
    status: approvalStatusEnum('status').default('WAITING_HUMAN_APPROVAL').notNull(),
    decision: approvalDecisionEnum('decision'),
    decidedBy: text('decided_by'),
    decisionNote: text('decision_note'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    executedAt: timestamp('executed_at', { withTimezone: true }),
    executionResult: jsonb('execution_result').$type<Readonly<Record<string, unknown>> | null>(),
    version: integer('version').default(1).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_approval_requests_pending')
      .on(table.status, table.createdAt)
      .where(sql`${table.status} = 'WAITING_HUMAN_APPROVAL'`),
    index('idx_approval_requests_campaign_status').on(table.campaignId, table.status),
    index('idx_approval_requests_run').on(table.agentRunId),
  ],
);

export const brandExceptions = pgTable(
  'brand_exceptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    sourceApprovalId: uuid('source_approval_id').references(() => approvalRequests.id, {
      onDelete: 'set null',
    }),
    ruleCode: text('rule_code').notNull(),
    exceptionPattern: text('exception_pattern').notNull(),
    scope: exceptionScopeEnum('scope').default('CAMPAIGN').notNull(),
    rationale: text('rationale').notNull(),
    approvedBy: text('approved_by').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedReason: text('revoked_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_brand_exceptions_active_lookup')
      .on(table.campaignId, table.ruleCode)
      .where(sql`${table.isActive} = true`),
  ],
);

export type AgentRunRecord = typeof agentRuns.$inferSelect;
export type NewAgentRunRecord = typeof agentRuns.$inferInsert;
export type ToolCallLogRecord = typeof toolCallLogs.$inferSelect;
export type NewToolCallLogRecord = typeof toolCallLogs.$inferInsert;
export type ApprovalRequestRecord = typeof approvalRequests.$inferSelect;
export type NewApprovalRequestRecord = typeof approvalRequests.$inferInsert;
export type BrandExceptionRecord = typeof brandExceptions.$inferSelect;
export type NewBrandExceptionRecord = typeof brandExceptions.$inferInsert;

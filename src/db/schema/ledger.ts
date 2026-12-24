import {
  bigint,
  bigserial,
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
  varchar,
} from 'drizzle-orm/pg-core';
import { auditActorTypeEnum, payoutStatusEnum } from './enums';
import type { PayoutAnomaly, PayoutOrderStats } from './types';
import { campaigns, creators, submissions } from './core';

export const payoutBatches = pgTable(
  'payout_batches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    creatorId: uuid('creator_id')
      .notNull()
      .references(() => creators.id, { onDelete: 'restrict' }),
    period: varchar('period', { length: 32 }).notNull(),
    idempotencyKey: char('idempotency_key', { length: 64 }).notNull().unique(),
    sourceCsvSha256: char('source_csv_sha256', { length: 64 }),
    currency: char('currency', { length: 3 }).default('IDR').notNull(),
    baseFeeIdr: bigint('base_fee_idr', { mode: 'bigint' }).default(0n).notNull(),
    grossSalesIdr: bigint('gross_sales_idr', { mode: 'bigint' }).default(0n).notNull(),
    validCommissionIdr: bigint('valid_commission_idr', { mode: 'bigint' })
      .default(0n)
      .notNull(),
    bonusIdr: bigint('bonus_idr', { mode: 'bigint' }).default(0n).notNull(),
    returnDeductionIdr: bigint('return_deduction_idr', { mode: 'bigint' })
      .default(0n)
      .notNull(),
    carryForwardDebtIdr: bigint('carry_forward_debt_idr', { mode: 'bigint' })
      .default(0n)
      .notNull(),
    netPayoutIdr: bigint('net_payout_idr', { mode: 'bigint' }).default(0n).notNull(),
    preventedLeakageIdr: bigint('prevented_leakage_idr', { mode: 'bigint' })
      .default(0n)
      .notNull(),
    commissionBpsApplied: integer('commission_bps_applied').notNull(),
    orderStats: jsonb('order_stats').$type<PayoutOrderStats>().notNull(),
    anomalies: jsonb('anomalies').$type<readonly PayoutAnomaly[]>().default([]).notNull(),
    phaseASubmissionId: uuid('phase_a_submission_id').references(() => submissions.id, {
      onDelete: 'set null',
    }),
    phaseACleared: boolean('phase_a_cleared').default(false).notNull(),
    status: payoutStatusEnum('status').default('CALCULATED').notNull(),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    releasedBy: text('released_by'),
    slipStoragePath: text('slip_storage_path'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_payout_batches_idempotency_tuple').on(
      table.campaignId,
      table.creatorId,
      table.period,
    ),
    index('idx_payout_batches_campaign_status').on(
      table.campaignId,
      table.status,
      table.period,
    ),
    index('idx_payout_batches_creator_period').on(table.creatorId, table.period),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    seqId: bigserial('seq_id', { mode: 'number' }).notNull().unique(),
    campaignId: uuid('campaign_id').references(() => campaigns.id, {
      onDelete: 'restrict',
    }),
    agentRunId: uuid('agent_run_id'),
    actorType: auditActorTypeEnum('actor_type').notNull(),
    actorId: text('actor_id').notNull(),
    eventType: text('event_type').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    requestId: text('request_id'),
    payloadBefore: jsonb('payload_before').$type<Readonly<Record<string, unknown>> | null>(),
    payloadAfter: jsonb('payload_after').$type<Readonly<Record<string, unknown>> | null>(),
    prevHash: char('prev_hash', { length: 64 }),
    entryHash: char('entry_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_audit_logs_entity_seq').on(table.entityType, table.entityId, table.seqId),
    index('idx_audit_logs_campaign_seq').on(table.campaignId, table.seqId),
    index('idx_audit_logs_event_created').on(table.eventType, table.createdAt),
  ],
);

export type PayoutBatchRecord = typeof payoutBatches.$inferSelect;
export type NewPayoutBatchRecord = typeof payoutBatches.$inferInsert;
export type AuditLogRecord = typeof auditLogs.$inferSelect;
export type NewAuditLogRecord = typeof auditLogs.$inferInsert;

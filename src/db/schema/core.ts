import {
  bigint,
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
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  campaignStatusEnum,
  creatorPlatformEnum,
  creatorRiskTierEnum,
  submissionStatusEnum,
  type SourceEngine,
} from './enums';
import type {
  AutonomyPolicy,
  CreatorPerformanceSummary,
  InspectionArtifact,
  RulebookConfig,
  SubmissionViolation,
} from './types';

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    niche: text('niche').notNull(),
    rulebookPreset: text('rulebook_preset').notNull(),
    rulebookConfig: jsonb('rulebook_config').$type<RulebookConfig>().notNull(),
    autonomyPolicy: jsonb('autonomy_policy').$type<AutonomyPolicy>().notNull(),
    currency: char('currency', { length: 3 }).default('IDR').notNull(),
    status: campaignStatusEnum('status').default('active').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_campaigns_status_created').on(table.status, table.createdAt)],
);

export const creators = pgTable(
  'creators',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    handle: text('handle').notNull().unique(),
    displayName: text('display_name').notNull(),
    platform: creatorPlatformEnum('platform').notNull(),
    riskTier: creatorRiskTierEnum('risk_tier').default('low').notNull(),
    defaultBaseFeeIdr: bigint('default_base_fee_idr', { mode: 'bigint' })
      .default(0n)
      .notNull(),
    defaultCommissionBps: integer('default_commission_bps').default(1000).notNull(),
    payoutAccountRef: text('payout_account_ref'),
    isFlagged: boolean('is_flagged').default(false).notNull(),
    flaggedReason: text('flagged_reason'),
    performanceSummary: jsonb('performance_summary')
      .$type<CreatorPerformanceSummary>()
      .default({
        totalSubmissions: 0,
        approvedCount: 0,
        revisionCount: 0,
        avgComplianceScore: null,
        historicalReturnRateBps: 0,
        lastAuditedAt: null,
      })
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_creators_risk_flagged').on(table.riskTier, table.isFlagged)],
);

export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'restrict' }),
    creatorId: uuid('creator_id')
      .notNull()
      .references(() => creators.id, { onDelete: 'restrict' }),
    sourceEngine: varchar('source_engine', { length: 32 })
      .$type<SourceEngine>()
      .default('direct_upload')
      .notNull(),
    parentSubmissionId: uuid('parent_submission_id').references(
      (): AnyPgColumn => submissions.id,
      { onDelete: 'set null' },
    ),
    version: integer('version').default(1).notNull(),
    caption: text('caption').default('').notNull(),
    storageBucket: text('storage_bucket').notNull(),
    storagePath: text('storage_path').notNull().unique(),
    fileSha256: char('file_sha256', { length: 64 }).notNull(),
    mimeType: varchar('mime_type', { length: 64 }).notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    durationSec: integer('duration_sec'),
    status: submissionStatusEnum('status').default('PENDING_AUDIT').notNull(),
    complianceScore: integer('compliance_score'),
    violations: jsonb('violations').$type<readonly SubmissionViolation[]>().default([]).notNull(),
    inspectionArtifact: jsonb('inspection_artifact').$type<InspectionArtifact | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_submissions_campaign_status').on(
      table.campaignId,
      table.status,
      table.createdAt,
    ),
    index('idx_submissions_creator_created').on(table.creatorId, table.createdAt),
    index('idx_submissions_parent')
      .on(table.parentSubmissionId)
      .where(sql`${table.parentSubmissionId} IS NOT NULL`),
    uniqueIndex('uq_submissions_parent_version')
      .on(table.parentSubmissionId, table.version)
      .where(sql`${table.parentSubmissionId} IS NOT NULL`),
  ],
);

export type CampaignRecord = typeof campaigns.$inferSelect;
export type NewCampaignRecord = typeof campaigns.$inferInsert;
export type CreatorRecord = typeof creators.$inferSelect;
export type NewCreatorRecord = typeof creators.$inferInsert;
export type SubmissionRecord = typeof submissions.$inferSelect;
export type NewSubmissionRecord = typeof submissions.$inferInsert;

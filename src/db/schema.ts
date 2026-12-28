import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const userProfiles = pgTable(
  "user_profiles",
  {
    id: uuid("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    role: varchar("role", { length: 24 }).default("kreator").notNull(),
    creatorHandle: varchar("creator_handle", { length: 80 }),
    socialAccounts: jsonb("social_accounts").default([]).notNull(),
    phone: varchar("phone", { length: 32 }),
    bio: text("bio").default("").notNull(),
    avatarUrl: text("avatar_url"),
    payoutAccount: jsonb("payout_account"),
    notificationPreferences: jsonb("notification_preferences")
      .default({
        revisionAlerts: true,
        payoutAlerts: true,
        applicationAlerts: true,
        weeklyDigest: true,
      })
      .notNull(),
    timezone: varchar("timezone", { length: 64 }).default("Asia/Jakarta").notNull(),
    isPlatformDeveloper: boolean("is_platform_developer").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("user_profiles_role_idx").on(table.role)],
);

export const brands = pgTable(
  "brands",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    niche: varchar("niche", { length: 64 }).default("skincare").notNull(),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("brands_created_by_idx").on(table.createdBy, table.createdAt)],
);

export const brandMemberships = pgTable(
  "brand_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    userId: uuid("user_id").notNull(),
    role: varchar("role", { length: 24 }).notNull(),
    status: varchar("status", { length: 24 }).default("active").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("brand_memberships_brand_id_user_id_key").on(table.brandId, table.userId),
    index("brand_memberships_user_status_idx").on(table.userId, table.status),
    index("brand_memberships_brand_role_status_idx").on(table.brandId, table.role, table.status),
  ],
);

export const brandInvites = pgTable(
  "brand_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    targetRole: varchar("target_role", { length: 24 }).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    maxUses: integer("max_uses"),
    usedCount: integer("used_count").default(0).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("brand_invites_brand_role_active_idx").on(table.brandId, table.targetRole, table.isActive),
  ],
);

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    ownerId: uuid("owner_id"),
    slug: varchar("slug", { length: 120 }).notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    niche: varchar("niche", { length: 64 }).notNull(),
    isPublic: boolean("is_public").default(false).notNull(),
    rulebookPreset: varchar("rulebook_preset", { length: 64 }).notNull(),
    rulebookConfig: jsonb("rulebook_config").notNull(),
    autonomyPolicy: jsonb("autonomy_policy").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("campaigns_brand_slug_uidx").on(table.brandId, table.slug),
    index("campaigns_brand_created_idx").on(table.brandId, table.createdAt),
    index("campaigns_owner_created_idx").on(table.ownerId, table.createdAt),
  ],
);

export const campaignApplications = pgTable(
  "campaign_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    campaignId: uuid("campaign_id")
      .references(() => campaigns.id, { onDelete: "cascade" })
      .notNull(),
    userId: uuid("user_id").notNull(),
    creatorHandle: varchar("creator_handle", { length: 80 }).notNull(),
    socialAccounts: jsonb("social_accounts").default([]).notNull(),
    pitchNote: text("pitch_note").default("").notNull(),
    status: varchar("status", { length: 24 }).default("PENDING").notNull(),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("campaign_applications_campaign_id_user_id_key").on(table.campaignId, table.userId),
    index("campaign_applications_brand_status_idx").on(table.brandId, table.status, table.createdAt),
    index("campaign_applications_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const creators = pgTable(
  "creators",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    ownerId: uuid("owner_id"),
    userId: uuid("user_id"),
    handle: varchar("handle", { length: 80 }).notNull(),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    initials: varchar("initials", { length: 4 }).notNull(),
    tier: varchar("tier", { length: 64 }).notNull(),
    platform: varchar("platform", { length: 40 }).default("tiktok_shop").notNull(),
    socialAccounts: jsonb("social_accounts").default([]).notNull(),
    defaultBaseFeeIdr: bigint("default_base_fee_idr", { mode: "bigint" }).default(0n).notNull(),
    defaultCommissionBps: integer("default_commission_bps").default(1000).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("creators_brand_created_idx").on(table.brandId, table.createdAt),
    index("creators_user_brand_idx").on(table.userId, table.brandId),
    index("creators_owner_created_idx").on(table.ownerId, table.createdAt),
    index("creators_user_id_idx").on(table.userId),
  ],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    campaignId: uuid("campaign_id")
      .references(() => campaigns.id, { onDelete: "cascade" })
      .notNull(),
    creatorId: uuid("creator_id")
      .references(() => creators.id, { onDelete: "cascade" })
      .notNull(),
    parentSubmissionId: uuid("parent_submission_id"),
    version: integer("version").default(1).notNull(),
    sourceEngine: varchar("source_engine", { length: 32 }).default("direct_upload").notNull(),
    caption: text("caption").notNull(),
    durationSec: integer("duration_sec").default(15).notNull(),
    storagePath: text("storage_path").notNull(),
    videoMimeType: varchar("video_mime_type", { length: 40 }),
    fileSizeBytes: integer("file_size_bytes"),
    frames: jsonb("frames").default([]).notNull(),
    status: varchar("status", { length: 40 }).default("PENDING_AUDIT").notNull(),
    complianceScore: integer("compliance_score"),
    violations: jsonb("violations").default([]).notNull(),
    inspectionArtifact: jsonb("inspection_artifact"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("submissions_brand_campaign_created_idx").on(table.brandId, table.campaignId, table.createdAt),
    index("submissions_brand_creator_idx").on(table.brandId, table.creatorId),
    index("submissions_campaign_created_idx").on(table.campaignId, table.createdAt),
    index("submissions_creator_idx").on(table.creatorId),
  ],
);

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    campaignId: uuid("campaign_id")
      .references(() => campaigns.id, { onDelete: "cascade" })
      .notNull(),
    submissionId: uuid("submission_id").references(() => submissions.id, { onDelete: "set null" }),
    creatorId: uuid("creator_id").references(() => creators.id, { onDelete: "set null" }),
    phase: varchar("phase", { length: 32 }).notNull(),
    status: varchar("status", { length: 32 }).notNull(),
    iteration: integer("iteration").default(1).notNull(),
    geminiInteractionId: varchar("gemini_interaction_id", { length: 180 }),
    modelId: varchar("model_id", { length: 80 }).notNull(),
    triggerSource: varchar("trigger_source", { length: 40 }).notNull(),
    humanFeedback: text("human_feedback"),
    summary: jsonb("summary"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("agent_runs_brand_campaign_created_idx").on(table.brandId, table.campaignId, table.createdAt),
    index("agent_runs_campaign_created_idx").on(table.campaignId, table.createdAt),
    index("agent_runs_submission_created_idx").on(table.submissionId, table.createdAt),
  ],
);

export const toolCallLogs = pgTable(
  "tool_call_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    agentRunId: uuid("agent_run_id")
      .references(() => agentRuns.id, { onDelete: "cascade" })
      .notNull(),
    sequenceNo: integer("sequence_no").notNull(),
    toolName: varchar("tool_name", { length: 80 }).notNull(),
    tier: varchar("tier", { length: 16 }).notNull(),
    executionStatus: varchar("execution_status", { length: 32 }).notNull(),
    args: jsonb("args").notNull(),
    argsSha256: varchar("args_sha256", { length: 64 }).notNull(),
    summary: text("summary").default("").notNull(),
    result: jsonb("result"),
    policyReason: text("policy_reason"),
    latencyMs: integer("latency_ms").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("tool_call_logs_brand_run_seq_idx").on(table.brandId, table.agentRunId, table.sequenceNo),
    index("tool_call_logs_run_seq_idx").on(table.agentRunId, table.sequenceNo),
  ],
);

export const payoutBatches = pgTable(
  "payout_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    campaignId: uuid("campaign_id")
      .references(() => campaigns.id, { onDelete: "cascade" })
      .notNull(),
    creatorId: uuid("creator_id")
      .references(() => creators.id, { onDelete: "cascade" })
      .notNull(),
    period: varchar("period", { length: 32 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).notNull().unique(),
    baseFeeIdr: bigint("base_fee_idr", { mode: "bigint" }).notNull(),
    grossSalesIdr: bigint("gross_sales_idr", { mode: "bigint" }).notNull(),
    validCommissionIdr: bigint("valid_commission_idr", { mode: "bigint" }).notNull(),
    bonusIdr: bigint("bonus_idr", { mode: "bigint" }).default(0n).notNull(),
    returnDeductionIdr: bigint("return_deduction_idr", { mode: "bigint" }).notNull(),
    carryForwardDebtIdr: bigint("carry_forward_debt_idr", { mode: "bigint" }).default(0n).notNull(),
    netPayoutIdr: bigint("net_payout_idr", { mode: "bigint" }).notNull(),
    preventedLeakageIdr: bigint("prevented_leakage_idr", { mode: "bigint" }).notNull(),
    commissionBpsApplied: integer("commission_bps_applied").default(1000).notNull(),
    orderStats: jsonb("order_stats").notNull(),
    anomalies: jsonb("anomalies").default([]).notNull(),
    phaseACleared: boolean("phase_a_cleared").default(false).notNull(),
    status: varchar("status", { length: 32 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("payout_batches_campaign_creator_period_uidx").on(
      table.campaignId,
      table.creatorId,
      table.period,
    ),
    index("payout_batches_brand_campaign_period_idx").on(table.brandId, table.campaignId, table.period),
    index("payout_batches_campaign_period_idx").on(table.campaignId, table.period),
  ],
);

export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    agentRunId: uuid("agent_run_id")
      .references(() => agentRuns.id, { onDelete: "cascade" })
      .notNull(),
    campaignId: uuid("campaign_id")
      .references(() => campaigns.id, { onDelete: "cascade" })
      .notNull(),
    submissionId: uuid("submission_id").references(() => submissions.id, { onDelete: "set null" }),
    creatorId: uuid("creator_id").references(() => creators.id, { onDelete: "set null" }),
    payoutBatchId: uuid("payout_batch_id").references(() => payoutBatches.id, { onDelete: "set null" }),
    type: varchar("type", { length: 24 }).notNull(),
    gateType: varchar("gate_type", { length: 40 }).notNull(),
    toolName: varchar("tool_name", { length: 80 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).notNull().unique(),
    iteration: integer("iteration").default(1).notNull(),
    status: varchar("status", { length: 32 }).default("WAITING_HUMAN_APPROVAL").notNull(),
    title: text("title").default("").notNull(),
    riskSummary: text("risk_summary").notNull(),
    evidenceSummary: text("evidence_summary").notNull(),
    beforeLabel: text("before_label").notNull(),
    afterLabel: text("after_label").notNull(),
    draftMessage: text("draft_message").notNull(),
    cutFixDirective: jsonb("cut_fix_directive"),
    proposedArgs: jsonb("proposed_args").notNull(),
    proposedArgsSha256: varchar("proposed_args_sha256", { length: 64 }).notNull(),
    decidedBy: varchar("decided_by", { length: 120 }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("approval_requests_brand_campaign_status_idx").on(
      table.brandId,
      table.campaignId,
      table.status,
      table.createdAt,
    ),
    index("approval_requests_campaign_status_idx").on(
      table.campaignId,
      table.status,
      table.createdAt,
    ),
  ],
);

export const brandExceptions = pgTable(
  "brand_exceptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    campaignId: uuid("campaign_id")
      .references(() => campaigns.id, { onDelete: "cascade" })
      .notNull(),
    ruleCode: varchar("rule_code", { length: 80 }).notNull(),
    exceptionPattern: varchar("exception_pattern", { length: 300 }).notNull(),
    rationale: text("rationale").notNull(),
    approvedBy: varchar("approved_by", { length: 120 }).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("brand_exceptions_brand_campaign_active_idx").on(
      table.brandId,
      table.campaignId,
      table.isActive,
    ),
    index("brand_exceptions_campaign_active_idx").on(table.campaignId, table.isActive),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    campaignId: uuid("campaign_id")
      .references(() => campaigns.id, { onDelete: "cascade" })
      .notNull(),
    agentRunId: uuid("agent_run_id").references(() => agentRuns.id, { onDelete: "set null" }),
    actorType: varchar("actor_type", { length: 32 }).notNull(),
    actorId: varchar("actor_id", { length: 120 }).notNull(),
    eventType: varchar("event_type", { length: 80 }).notNull(),
    summary: text("summary").notNull(),
    entityType: varchar("entity_type", { length: 48 }).notNull(),
    entityId: varchar("entity_id", { length: 120 }).notNull(),
    reversible: boolean("reversible").default(false).notNull(),
    rolledBack: boolean("rolled_back").default(false).notNull(),
    payloadBefore: jsonb("payload_before"),
    payloadAfter: jsonb("payload_after"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("audit_logs_brand_campaign_created_idx").on(table.brandId, table.campaignId, table.createdAt),
    index("audit_logs_campaign_created_idx").on(table.campaignId, table.createdAt),
  ],
);

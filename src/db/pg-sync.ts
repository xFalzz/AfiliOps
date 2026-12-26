import { eq } from "drizzle-orm";
import { getOptionalPostgresDb } from "./client";
import * as schema from "./schema";
import type { SandboxStore } from "./store";
import { getRulebookPreset } from "@/services/compliance/rulebooks";

let seededOnce = false;

/**
 * Idempotently seeds all 9 PostgreSQL tables in Supabase from SandboxStore
 * whenever DATABASE_URL is configured. Never throws to crash user requests.
 */
export async function syncStoreToPostgres(
  store: SandboxStore,
  opts?: { force?: boolean },
): Promise<{ synced: boolean; tablesSeeded: number; error?: string }> {
  const db = getOptionalPostgresDb();
  if (!db) {
    return { synced: false, tablesSeeded: 0 };
  }
  if (seededOnce && !opts?.force) {
    return { synced: true, tablesSeeded: 9 };
  }

  try {
    // 1. Campaigns
    for (const c of store.campaigns.values()) {
      const rulebook = getRulebookPreset(c.rulebookPreset);
      await db
        .insert(schema.campaigns)
        .values({
          id: c.id,
          slug: c.slug,
          name: c.name,
          niche: c.niche,
          rulebookPreset: c.rulebookPreset,
          rulebookConfig: {
            presetId: rulebook.presetId,
            name: rulebook.name,
            briefSummary: rulebook.briefSummary,
          },
          autonomyPolicy: c.autonomyPolicy,
        })
        .onConflictDoUpdate({
          target: schema.campaigns.id,
          set: {
            rulebookPreset: c.rulebookPreset,
            autonomyPolicy: c.autonomyPolicy,
          },
        });
    }

    // 2. Creators
    for (const cr of store.creators.values()) {
      await db
        .insert(schema.creators)
        .values({
          id: cr.id,
          handle: cr.handle,
          displayName: cr.displayName,
          initials: cr.initials,
          tier: cr.tier,
          platform: cr.platform,
          defaultBaseFeeIdr: cr.defaultBaseFeeIdr,
          defaultCommissionBps: cr.defaultCommissionBps,
        })
        .onConflictDoNothing();
    }

    // 3. Submissions
    for (const sub of store.submissions.values()) {
      await db
        .insert(schema.submissions)
        .values({
          id: sub.id,
          campaignId: sub.campaignId,
          creatorId: sub.creatorId,
          parentSubmissionId: sub.parentSubmissionId,
          version: sub.version,
          sourceEngine: sub.sourceEngine,
          caption: sub.caption,
          durationSec: sub.durationSec,
          storagePath: sub.storagePath,
          status: sub.status,
          complianceScore: sub.complianceScore,
          violations: sub.violations,
          inspectionArtifact: sub.inspectionArtifact,
        })
        .onConflictDoUpdate({
          target: schema.submissions.id,
          set: {
            status: sub.status,
            complianceScore: sub.complianceScore,
            violations: sub.violations,
            inspectionArtifact: sub.inspectionArtifact,
          },
        });
    }

    // 4. Agent Runs & 5. Tool Call Logs
    for (const run of store.agentRuns.values()) {
      await db
        .insert(schema.agentRuns)
        .values({
          id: run.id,
          campaignId: run.campaignId,
          submissionId: run.submissionId,
          creatorId: run.creatorId,
          phase: run.phase,
          status: run.status,
          iteration: run.iteration,
          geminiInteractionId: run.geminiInteractionId,
          modelId: run.modelId,
          triggerSource: run.triggerSource,
          humanFeedback: run.humanFeedback,
          summary: { toolCallCount: run.toolCalls.length },
        })
        .onConflictDoUpdate({
          target: schema.agentRuns.id,
          set: {
            status: run.status,
            iteration: run.iteration,
            geminiInteractionId: run.geminiInteractionId,
          },
        });

      for (const tc of run.toolCalls) {
        await db
          .insert(schema.toolCallLogs)
          .values({
            id: tc.id,
            agentRunId: run.id,
            sequenceNo: tc.sequenceNo,
            toolName: tc.toolName,
            tier: tc.tier,
            executionStatus: tc.executionStatus,
            args: tc.args,
            argsSha256: tc.argsSha256,
            policyReason: tc.summary,
            latencyMs: tc.latencyMs,
          })
          .onConflictDoNothing();
      }
    }

    // 6. Brand Exceptions
    for (const exc of store.brandExceptions.values()) {
      await db
        .insert(schema.brandExceptions)
        .values({
          id: exc.id,
          campaignId: exc.campaignId,
          ruleCode: exc.ruleCode,
          exceptionPattern: exc.exceptionPattern,
          rationale: exc.rationale,
          approvedBy: exc.approvedBy,
          isActive: exc.isActive,
        })
        .onConflictDoUpdate({
          target: schema.brandExceptions.id,
          set: { isActive: exc.isActive },
        });
    }

    // 7. Payout Batches
    for (const batch of store.payoutBatches.values()) {
      await db
        .insert(schema.payoutBatches)
        .values({
          id: batch.id,
          campaignId: batch.campaignId,
          creatorId: batch.creatorId,
          period: batch.period,
          idempotencyKey: batch.idempotencyKey,
          baseFeeIdr: batch.baseFeeIdr,
          grossSalesIdr: batch.grossSalesIdr,
          validCommissionIdr: batch.validCommissionIdr,
          bonusIdr: batch.bonusIdr,
          returnDeductionIdr: batch.returnDeductionIdr,
          netPayoutIdr: batch.netPayoutIdr,
          preventedLeakageIdr: batch.preventedLeakageIdr,
          orderStats: batch.orderStats,
          anomalies: batch.anomalies,
          phaseACleared: batch.phaseACleared,
          status: batch.status,
        })
        .onConflictDoUpdate({
          target: schema.payoutBatches.idempotencyKey,
          set: {
            status: batch.status,
            phaseACleared: batch.phaseACleared,
            anomalies: batch.anomalies,
          },
        });
    }

    // 8. Approval Requests
    for (const app of store.approvals.values()) {
      await db
        .insert(schema.approvalRequests)
        .values({
          id: app.id,
          agentRunId: app.agentRunId,
          campaignId: app.campaignId,
          submissionId: app.submissionId,
          creatorId: app.creatorId,
          payoutBatchId: app.payoutBatchId,
          type: app.type,
          gateType: app.gateType,
          toolName: app.toolName,
          idempotencyKey: app.idempotencyKey,
          iteration: app.iteration,
          status: app.status,
          riskSummary: app.riskSummary,
          evidenceSummary: app.evidenceSummary,
          beforeLabel: app.beforeLabel,
          afterLabel: app.afterLabel,
          draftMessage: app.draftMessage,
          cutFixDirective: app.cutFixDirective,
          proposedArgs: app.proposedArgs,
          proposedArgsSha256: app.proposedArgsSha256,
          decidedBy: app.decidedBy,
          decidedAt: app.decidedAt ? new Date(app.decidedAt) : null,
        })
        .onConflictDoUpdate({
          target: schema.approvalRequests.idempotencyKey,
          set: {
            status: app.status,
            iteration: app.iteration,
            draftMessage: app.draftMessage,
            cutFixDirective: app.cutFixDirective,
            decidedBy: app.decidedBy,
            decidedAt: app.decidedAt ? new Date(app.decidedAt) : null,
          },
        });
    }

    // 9. Audit Logs (most recent 30)
    for (const log of store.auditLogs.slice(0, 30)) {
      await db
        .insert(schema.auditLogs)
        .values({
          id: log.id,
          campaignId: log.campaignId,
          agentRunId: log.agentRunId,
          actorType: log.actorType,
          actorId: log.actorId,
          eventType: log.eventType,
          summary: log.summary,
          entityType: log.entityType,
          entityId: log.entityId,
          reversible: log.reversible,
          rolledBack: log.rolledBack,
        })
        .onConflictDoUpdate({
          target: schema.auditLogs.id,
          set: { rolledBack: log.rolledBack },
        });
    }

    // Quick verification read on campaigns table
    await db
      .select({ id: schema.campaigns.id })
      .from(schema.campaigns)
      .where(eq(schema.campaigns.slug, "glowserum-q1-2026"))
      .limit(1);

    seededOnce = true;
    return { synced: true, tablesSeeded: 9 };
  } catch (err) {
    return {
      synced: false,
      tablesSeeded: 0,
      error: err instanceof Error ? err.message : "PostgreSQL sync failed",
    };
  }
}

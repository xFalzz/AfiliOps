import { isDatabaseConfigured } from "@/db/client";
import { syncStoreToPostgres } from "@/db/pg-sync";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { getAiEnv } from "@/lib/env";
import { serializePayoutBatch } from "@/lib/serialize";
import { buildDashboardAiSummary } from "@/services/agent/orchestrator";
import { checkLocalEngineStatus } from "@/services/be-bridge";
import { RULEBOOK_PRESETS } from "@/services/compliance/rulebooks";
import type { DashboardBootstrapState } from "@/components/types";

/**
 * Builds the full initial dashboard state directly on the server for 0ms SSR hydration
 * (uses deterministic summary for instant first paint; live Gemini runs on demand or refresh).
 */
export async function getInitialDashboardBootstrap(): Promise<DashboardBootstrapState> {
  const store = getStore();
  const campaign = store.campaigns.get(DEFAULT_CAMPAIGN_ID) ?? null;

  // Kick off idempotent Supabase PostgreSQL seeding when DATABASE_URL is present
  if (isDatabaseConfigured()) {
    void syncStoreToPostgres(store);
  }

  const [summary, companion] = await Promise.all([
    buildDashboardAiSummary({
      store,
      campaignId: DEFAULT_CAMPAIGN_ID,
      env: { ...process.env, AI_PROVIDER: "sandbox" },
    }),
    checkLocalEngineStatus(),
  ]);

  const submissions = Array.from(store.submissions.values())
    .filter((s) => s.campaignId === DEFAULT_CAMPAIGN_ID)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const rawBatches = Array.from(store.payoutBatches.values()).filter(
    (b) => b.campaignId === DEFAULT_CAMPAIGN_ID,
  );
  const totalValidOrders = rawBatches.reduce((s, b) => s + b.orderStats.validCompletedCount, 0);
  const totalDroppedOrders = rawBatches.reduce(
    (s, b) => s + b.orderStats.returnedCount + b.orderStats.cancelledCount,
    0,
  );
  const directReturnDeductionsIdr = rawBatches.reduce((s, b) => s + b.preventedLeakageIdr, 0n);
  const heldEscrowIdr = rawBatches.reduce(
    (s, b) => s + (b.status === "HELD_ANOMALY" ? b.netPayoutIdr : 0n),
    0n,
  );
  const totalPreventedLeakageIdr = directReturnDeductionsIdr + heldEscrowIdr;
  const totalNetPayoutIdr = rawBatches.reduce((s, b) => s + b.netPayoutIdr, 0n);

  const approvals = Array.from(store.approvals.values()).filter(
    (a) => a.campaignId === DEFAULT_CAMPAIGN_ID,
  );
  const exceptions = Array.from(store.brandExceptions.values()).filter(
    (e) => e.campaignId === DEFAULT_CAMPAIGN_ID && e.isActive,
  );
  const auditLogs = store.auditLogs.filter((l) => l.campaignId === DEFAULT_CAMPAIGN_ID);
  const firstSubId = submissions[0]?.id;
  const latestRun =
    (firstSubId
      ? Array.from(store.agentRuns.values())
          .filter((r) => r.submissionId === firstSubId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      : null) ?? null;

  const aiEnv = getAiEnv();

  return {
    campaign,
    rulebooks: Object.values(RULEBOOK_PRESETS).map((r) => ({
      presetId: r.presetId,
      name: r.name,
      briefSummary: r.briefSummary,
      rulesCount: r.rules.length,
      mandatoryChecksCount: r.mandatoryChecks.length,
    })),
    summary,
    companion,
    submissions,
    batches: rawBatches.map(serializePayoutBatch),
    payoutSummary: {
      totalOrders: totalValidOrders + totalDroppedOrders,
      totalValidOrders,
      totalDroppedOrders,
      directReturnDeductionsIdr: directReturnDeductionsIdr.toString(),
      heldEscrowIdr: heldEscrowIdr.toString(),
      totalPreventedLeakageIdr: totalPreventedLeakageIdr.toString(),
      totalNetPayoutIdr: totalNetPayoutIdr.toString(),
    },
    approvals,
    exceptions,
    auditLogs,
    latestRun,
    systemStatus: {
      aiProvider: aiEnv.provider,
      model: aiEnv.model,
      liteModel: aiEnv.liteModel,
      databaseMode: isDatabaseConfigured() ? "postgresql-drizzle" : "sandbox-in-memory",
    },
  };
}

import { NextResponse } from "next/server";
import { syncStoreToPostgres } from "@/db/pg-sync";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { buildDashboardAiSummary } from "@/services/agent/orchestrator";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "sandbox-seed");
    const store = getStore();
    store.seed();
    const [summary, pgSync] = await Promise.all([
      buildDashboardAiSummary({
        store,
        campaignId: DEFAULT_CAMPAIGN_ID,
        env: { ...process.env, AI_PROVIDER: "sandbox" },
      }),
      syncStoreToPostgres(store, { force: true }),
    ]);
    return NextResponse.json(
      {
        reset: true,
        campaignId: DEFAULT_CAMPAIGN_ID,
        supabaseSynced: pgSync.synced,
        tablesSeeded: pgSync.tablesSeeded,
        summary,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

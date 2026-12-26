import { NextResponse } from "next/server";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { buildDashboardAiSummary } from "@/services/agent/orchestrator";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "sandbox-seed");
    const store = getStore();
    store.seed();
    const summary = await buildDashboardAiSummary({
      store,
      campaignId: DEFAULT_CAMPAIGN_ID,
    });
    return NextResponse.json(
      {
        reset: true,
        campaignId: DEFAULT_CAMPAIGN_ID,
        summary,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

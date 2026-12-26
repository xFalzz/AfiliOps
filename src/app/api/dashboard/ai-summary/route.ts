import { NextResponse } from "next/server";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { buildDashboardAiSummary } from "@/services/agent/orchestrator";
import { checkLocalEngineStatus } from "@/services/be-bridge";

async function respondWithSummary(request: Request) {
  enforceRateLimit(request, "dashboard-ai-summary");
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaignId") || DEFAULT_CAMPAIGN_ID;
  const store = getStore();
  const [summary, companion] = await Promise.all([
    buildDashboardAiSummary({ store, campaignId }),
    checkLocalEngineStatus(),
  ]);
  return NextResponse.json(
    { summary, companion },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  try {
    return await respondWithSummary(request);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    return await respondWithSummary(request);
  } catch (error) {
    return handleApiError(error);
  }
}

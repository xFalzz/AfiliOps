import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireBrandAccess } from "@/lib/supabase/server";
import { buildDbDashboardAiSummary } from "@/services/agent/db-orchestrator";
import { checkLocalEngineStatus } from "@/services/be-bridge";

async function respondWithSummary(request: Request) {
  enforceRateLimit(request, "dashboard-ai-summary");
  const { brand } = await requireBrandAccess(["owner", "admin"]);
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaignId") || null;

  const [summary, companion] = await Promise.all([
    buildDbDashboardAiSummary({ brandId: brand.id, campaignId }),
    checkLocalEngineStatus(),
  ]);

  return NextResponse.json(
    { brand, summary, companion },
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

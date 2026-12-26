import { NextResponse } from "next/server";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const campaignId = url.searchParams.get("campaignId") || DEFAULT_CAMPAIGN_ID;
    const statusFilter = url.searchParams.get("status");
    const store = getStore();

    let approvals = Array.from(store.approvals.values()).filter(
      (a) => a.campaignId === campaignId,
    );
    if (statusFilter) {
      approvals = approvals.filter((a) => a.status === statusFilter);
    }

    const pendingCount = Array.from(store.approvals.values()).filter(
      (a) => a.campaignId === campaignId && a.status === "WAITING_HUMAN_APPROVAL",
    ).length;

    return NextResponse.json(
      { approvals, pendingCount },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

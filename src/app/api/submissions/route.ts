import { NextResponse } from "next/server";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const campaignId = url.searchParams.get("campaignId") || DEFAULT_CAMPAIGN_ID;
    const store = getStore();
    const submissions = Array.from(store.submissions.values())
      .filter((s) => s.campaignId === campaignId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({ submissions }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

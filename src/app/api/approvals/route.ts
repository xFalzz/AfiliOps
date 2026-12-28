import { NextResponse } from "next/server";
import { listApprovalsForCampaign, listCampaignsForOwner } from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const url = new URL(request.url);
    let campaignId = url.searchParams.get("campaignId")?.trim() || null;
    const statusFilter = url.searchParams.get("status");

    if (!campaignId) {
      const campaigns = await listCampaignsForOwner(actor.id);
      campaignId = campaigns[0]?.id ?? null;
    }
    if (!campaignId) {
      return NextResponse.json(
        { approvals: [], pendingCount: 0 },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const res = await listApprovalsForCampaign(actor.id, campaignId, statusFilter);
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

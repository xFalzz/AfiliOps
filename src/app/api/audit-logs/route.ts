import { NextResponse } from "next/server";
import { listAuditLogsForCampaign, listCampaignsForOwner } from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const url = new URL(request.url);
    let campaignId = url.searchParams.get("campaignId")?.trim() || null;

    if (!campaignId) {
      const campaigns = await listCampaignsForOwner(actor.id);
      campaignId = campaigns[0]?.id ?? null;
    }
    if (!campaignId) {
      return NextResponse.json({ auditLogs: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const auditLogs = await listAuditLogsForCampaign(actor.id, campaignId);
    return NextResponse.json({ auditLogs }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from "next/server";
import { listAuditLogsForCampaign, listCampaignsForBrand } from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { requireBrandAccess } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const { brand } = await requireBrandAccess(["owner", "admin"]);
    const url = new URL(request.url);
    let campaignId = url.searchParams.get("campaignId")?.trim() || null;

    if (!campaignId) {
      const campaigns = await listCampaignsForBrand(brand.id);
      campaignId = campaigns[0]?.id ?? null;
    }
    if (!campaignId) {
      return NextResponse.json({ auditLogs: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const auditLogs = await listAuditLogsForCampaign(brand.id, campaignId);
    return NextResponse.json({ auditLogs }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

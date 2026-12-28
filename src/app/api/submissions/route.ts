import { NextResponse } from "next/server";
import { listCampaignsForBrand, listSubmissionsForCampaign } from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { requireBrandAccess } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const { brand, supabase } = await requireBrandAccess(["owner", "admin"]);
    const url = new URL(request.url);
    let campaignId = url.searchParams.get("campaignId")?.trim() || null;

    if (!campaignId) {
      const campaigns = await listCampaignsForBrand(brand.id);
      campaignId = campaigns[0]?.id ?? null;
    }
    if (!campaignId) {
      return NextResponse.json({ submissions: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const list = await listSubmissionsForCampaign(brand.id, campaignId);
    const enriched = await Promise.all(
      list.map(async (sub) => {
        if (sub.videoMimeType && sub.storagePath && !sub.storagePath.startsWith("text-only/")) {
          const { data } = await supabase.storage
            .from("creator-videos")
            .createSignedUrl(sub.storagePath, 3600);
          return { ...sub, videoSignedUrl: data?.signedUrl ?? null };
        }
        return { ...sub, videoSignedUrl: null };
      }),
    );

    return NextResponse.json(
      { submissions: enriched },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

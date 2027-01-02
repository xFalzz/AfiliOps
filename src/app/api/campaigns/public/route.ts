import { NextResponse } from "next/server";
import {
  listPublicCampaignsForCreator,
  listUserCampaignApplications,
} from "@/db/brand-repository";
import { handleApiError } from "@/lib/errors";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { actor } = await requireAuthenticatedActor();
    const [campaigns, applications] = await Promise.all([
      listPublicCampaignsForCreator(actor.id),
      listUserCampaignApplications(actor.id),
    ]);
    return NextResponse.json(
      { campaigns, applications },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

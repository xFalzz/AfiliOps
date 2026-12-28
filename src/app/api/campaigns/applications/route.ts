import { NextResponse } from "next/server";
import { z } from "zod";
import {
  applyToPublicCampaign,
  listBrandApplications,
  listUserCampaignApplications,
} from "@/db/brand-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { requireAuthenticatedActor, requireBrandAccess } from "@/lib/supabase/server";

const ApplySchema = z.object({
  campaignId: z.string().uuid("ID kampanye tidak valid."),
  creatorHandle: z.string().trim().min(2).max(80).optional(),
  pitchNote: z.string().trim().max(600).default(""),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope");

    if (scope === "mine") {
      const { actor } = await requireAuthenticatedActor();
      const applications = await listUserCampaignApplications(actor.id);
      return NextResponse.json({ applications }, { headers: { "Cache-Control": "no-store" } });
    }

    const { brand } = await requireBrandAccess(["owner", "admin"]);
    const applications = await listBrandApplications(brand.id);
    return NextResponse.json(
      { brand, applications },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { actor } = await requireAuthenticatedActor();
    const body = await request.json();
    const parsed = ApplySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "INVALID_APPLICATION", parsed.error.issues[0]?.message ?? "Data lamaran tidak valid.");
    }

    const handle = parsed.data.creatorHandle || actor.creatorHandle || "";
    const application = await applyToPublicCampaign({
      userId: actor.id,
      campaignId: parsed.data.campaignId,
      creatorHandle: handle,
      pitchNote: parsed.data.pitchNote,
    });

    return NextResponse.json(
      { application },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { reviewCampaignApplication } from "@/db/brand-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { requireBrandAccess } from "@/lib/supabase/server";

const DecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { actor, brand } = await requireBrandAccess(["owner", "admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = DecisionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "INVALID_DECISION", "Keputusan harus APPROVED atau REJECTED.");
    }

    const application = await reviewCampaignApplication({
      brandId: brand.id,
      applicationId: id,
      decision: parsed.data.decision,
      reviewerUserId: actor.id,
      reviewerLabel: actor.displayName,
    });

    return NextResponse.json(
      { application },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

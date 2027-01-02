import { NextResponse } from "next/server";
import { z } from "zod";
import {
  requireCampaignForBrand,
  updateCampaignPolicyTransaction,
} from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { serializePayoutBatch } from "@/lib/serialize";
import { requireBrandAccess } from "@/lib/supabase/server";
import { recomputeDbPayoutStatusesForPolicy } from "@/services/agent/db-orchestrator";

const updatePolicySchema = z.object({
  minAutoApproveScore: z.number().int().min(70).max(100).optional(),
  maxAutoQueuePayoutIdr: z.number().int().min(100_000).max(50_000_000).optional(),
  maxReturnRatePct: z.number().int().min(5).max(50).optional(),
  requireApprovedPhaseAForPayout: z.boolean().optional(),
  rulebookPreset: z
    .enum(["skincare_anti_overclaim", "fnb_health", "fashion_local"])
    .optional(),
  isPublic: z.boolean().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { brand } = await requireBrandAccess(["owner", "admin"]);
    const { id } = await context.params;
    const campaign = await requireCampaignForBrand(brand.id, id);
    return NextResponse.json(
      {
        campaignId: campaign.id,
        rulebookPreset: campaign.rulebookPreset,
        autonomyPolicy: campaign.autonomyPolicy,
        isPublic: Boolean(campaign.isPublic),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "policy-patch");
    const { actor, brand } = await requireBrandAccess(["owner"]);
    const { id } = await context.params;
    const body = updatePolicySchema.parse(await request.json());

    const campaign = await updateCampaignPolicyTransaction({
      brandId: brand.id,
      campaignId: id,
      actorLabel: `${actor.displayName} (${actor.email})`,
      patch: body,
    });

    const updatedBatches = await recomputeDbPayoutStatusesForPolicy(brand.id, campaign.id);

    return NextResponse.json(
      {
        campaign,
        updatedBatches: updatedBatches.map(serializePayoutBatch),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

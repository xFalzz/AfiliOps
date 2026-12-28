import { NextResponse } from "next/server";
import { z } from "zod";
import {
  requireCampaignForOwner,
  updateCampaignPolicyTransaction,
} from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { serializePayoutBatch } from "@/lib/serialize";
import { requireAuthenticatedRole } from "@/lib/supabase/server";
import { recomputeDbPayoutStatusesForPolicy } from "@/services/agent/db-orchestrator";

const updatePolicySchema = z.object({
  minAutoApproveScore: z.number().int().min(70).max(100).optional(),
  maxAutoQueuePayoutIdr: z.number().int().min(100_000).max(50_000_000).optional(),
  maxReturnRatePct: z.number().int().min(5).max(50).optional(),
  requireApprovedPhaseAForPayout: z.boolean().optional(),
  rulebookPreset: z
    .enum(["skincare_anti_overclaim", "fnb_health", "fashion_local"])
    .optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const { id } = await context.params;
    const campaign = await requireCampaignForOwner(actor.id, id);
    return NextResponse.json(
      {
        campaignId: campaign.id,
        rulebookPreset: campaign.rulebookPreset,
        autonomyPolicy: campaign.autonomyPolicy,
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
    const { actor } = await requireAuthenticatedRole(["owner", "developer"]);
    const { id } = await context.params;
    const body = updatePolicySchema.parse(await request.json());

    const campaign = await updateCampaignPolicyTransaction({
      ownerId: actor.id,
      campaignId: id,
      actorLabel: `${actor.displayName} (${actor.email})`,
      patch: body,
    });

    const updatedBatches = await recomputeDbPayoutStatusesForPolicy(actor.id, campaign.id);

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

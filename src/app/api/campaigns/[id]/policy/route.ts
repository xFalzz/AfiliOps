import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { serializePayoutBatch } from "@/lib/serialize";
import { recomputePayoutStatusesForPolicy } from "@/services/agent/orchestrator";

const updatePolicySchema = z.object({
  minAutoApproveScore: z.number().int().min(70).max(100).optional(),
  maxAutoQueuePayoutIdr: z.number().int().min(100_000).max(5_000_000).optional(),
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
    const { id } = await context.params;
    const store = getStore();
    const campaign = store.campaigns.get(id);
    if (!campaign) {
      throw new ApiError(404, "CAMPAIGN_NOT_FOUND", `Kampanye '${id}' tidak ditemukan.`);
    }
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
    const { id } = await context.params;
    const store = getStore();
    const campaign = store.campaigns.get(id);
    if (!campaign) {
      throw new ApiError(404, "CAMPAIGN_NOT_FOUND", `Kampanye '${id}' tidak ditemukan.`);
    }

    const body = updatePolicySchema.parse(await request.json());
    const prevPolicy = { ...campaign.autonomyPolicy };
    const prevPreset = campaign.rulebookPreset;

    campaign.autonomyPolicy = {
      minAutoApproveScore: body.minAutoApproveScore ?? campaign.autonomyPolicy.minAutoApproveScore,
      maxAutoQueuePayoutIdr:
        body.maxAutoQueuePayoutIdr ?? campaign.autonomyPolicy.maxAutoQueuePayoutIdr,
      maxReturnRatePct: body.maxReturnRatePct ?? campaign.autonomyPolicy.maxReturnRatePct,
      requireApprovedPhaseAForPayout:
        body.requireApprovedPhaseAForPayout ??
        campaign.autonomyPolicy.requireApprovedPhaseAForPayout,
    };
    if (body.rulebookPreset) {
      campaign.rulebookPreset = body.rulebookPreset;
    }

    const updatedBatches = recomputePayoutStatusesForPolicy(store, campaign.id);

    store.appendAudit(
      {
        campaignId: campaign.id,
        agentRunId: null,
        actorType: "HUMAN_HITL",
        actorId: "Brand Manager (Policy)",
        eventType: "policy.updated",
        summary: `Memperbarui kebijakan otonomi: Skor >= ${campaign.autonomyPolicy.minAutoApproveScore}, Batas Payout Rp ${campaign.autonomyPolicy.maxAutoQueuePayoutIdr.toLocaleString("id-ID")}, Max Retur ${campaign.autonomyPolicy.maxReturnRatePct}%.`,
        entityType: "campaign",
        entityId: campaign.id,
        reversible: true,
      },
      () => {
        campaign.autonomyPolicy = prevPolicy;
        campaign.rulebookPreset = prevPreset;
        recomputePayoutStatusesForPolicy(store, campaign.id);
      },
    );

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

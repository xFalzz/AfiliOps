import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { AutonomyPolicy } from '@/db/schema';
import { getContainer } from '@/lib/container';
import { ApiError, handleApiError } from '@/lib/errors';
import { assertUuidParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';

export const dynamic = 'force-dynamic';

const policyPatchSchema = z
  .object({
    minAutoApproveScore: z.number().int().min(50).max(100).optional(),
    maxAutoQueuePayoutIdr: z.number().int().min(0).max(10_000_000).optional(),
    returnSpikeThresholdBps: z.number().int().min(100).max(8_000).optional(),
    postalBurstThreshold: z.number().int().min(2).max(50).optional(),
    requireApprovedPhaseAForPayout: z.boolean().optional(),
    actorId: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

function policyToRecord(policy: AutonomyPolicy): Record<string, unknown> {
  return {
    minAutoApproveScore: policy.minAutoApproveScore,
    maxAutoQueuePayoutIdr: policy.maxAutoQueuePayoutIdr,
    returnSpikeThresholdBps: policy.returnSpikeThresholdBps,
    postalBurstThreshold: policy.postalBurstThreshold,
    requireApprovedPhaseAForPayout: policy.requireApprovedPhaseAForPayout,
  };
}

export async function GET(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'campaigns:policy:read');

    const { id } = await context.params;
    const campaignId = assertUuidParam(id);
    const { repos } = getContainer();

    const campaign = await repos.campaigns.findById(campaignId);
    if (!campaign) {
      throw new ApiError(404, 'campaign_not_found', 'Kampanye tidak ditemukan.');
    }

    return NextResponse.json(
      { data: campaign.autonomyPolicy },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/campaigns/[id]/policy' });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    const principal = assertAuthorizedRequest(request, 'brand-manager');
    await enforceRateLimit(request, 'campaigns:policy:write');

    const { id } = await context.params;
    const campaignId = assertUuidParam(id);
    const body: unknown = await request.json();
    const patch = policyPatchSchema.parse(body);
    const { repos } = getContainer();

    const campaign = await repos.campaigns.findById(campaignId);
    if (!campaign) {
      throw new ApiError(404, 'campaign_not_found', 'Kampanye tidak ditemukan.');
    }

    const nextPolicy: AutonomyPolicy = {
      ...campaign.autonomyPolicy,
      ...(patch.minAutoApproveScore !== undefined
        ? { minAutoApproveScore: patch.minAutoApproveScore }
        : {}),
      ...(patch.maxAutoQueuePayoutIdr !== undefined
        ? { maxAutoQueuePayoutIdr: patch.maxAutoQueuePayoutIdr }
        : {}),
      ...(patch.returnSpikeThresholdBps !== undefined
        ? { returnSpikeThresholdBps: patch.returnSpikeThresholdBps }
        : {}),
      ...(patch.postalBurstThreshold !== undefined
        ? { postalBurstThreshold: patch.postalBurstThreshold }
        : {}),
      ...(patch.requireApprovedPhaseAForPayout !== undefined
        ? { requireApprovedPhaseAForPayout: patch.requireApprovedPhaseAForPayout }
        : {}),
    };

    const updated = await repos.campaigns.updatePolicy(campaignId, nextPolicy);
    if (!updated) {
      throw new ApiError(404, 'campaign_not_found', 'Kampanye tidak ditemukan.');
    }

    const actorId =
      principal.mode === 'production' ? principal.actorId : (patch.actorId ?? principal.actorId);

    await repos.auditLogs.append({
      campaignId,
      actorType: 'HUMAN',
      actorId,
      eventType: 'campaign.policy_updated',
      entityType: 'campaign',
      entityId: campaignId,
      payloadBefore: policyToRecord(campaign.autonomyPolicy),
      payloadAfter: policyToRecord(updated.autonomyPolicy),
    });

    return NextResponse.json(
      { data: updated.autonomyPolicy },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'PATCH /api/campaigns/[id]/policy' });
  }
}

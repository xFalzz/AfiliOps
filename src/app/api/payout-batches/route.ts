import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { payoutStatusEnum } from '@/db/schema';
import { getContainer } from '@/lib/container';
import { handleApiError } from '@/lib/errors';
import {
  assertUuidParam,
  parseLimitParam,
  serializePayoutBatch,
} from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';

export const dynamic = 'force-dynamic';

const statusSchema = z.enum(payoutStatusEnum.enumValues).optional();

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'payout-batches:list');

    const rawCampaignId = request.nextUrl.searchParams.get('campaignId');
    const campaignId = rawCampaignId ? assertUuidParam(rawCampaignId) : undefined;
    const rawStatus = request.nextUrl.searchParams.get('status') ?? undefined;
    const status = statusSchema.parse(rawStatus);
    const limit = parseLimitParam(request.nextUrl.searchParams.get('limit'));
    const { repos } = getContainer();

    const items = await repos.payoutBatches.findMany({ campaignId, status, limit });
    return NextResponse.json(
      {
        data: items.map(serializePayoutBatch),
        meta: { count: items.length, limit },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/payout-batches' });
  }
}

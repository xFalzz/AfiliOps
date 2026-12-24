import { NextRequest, NextResponse } from 'next/server';
import { getContainer } from '@/lib/container';
import { ApiError, handleApiError } from '@/lib/errors';
import { assertUuidParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { generatePayoutSlipCsv } from '@/services/payout/calculator';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'payout-batches:slip');

    const { id } = await context.params;
    const batchId = assertUuidParam(id);
    const { repos } = getContainer();

    const batch = await repos.payoutBatches.findById(batchId);
    if (!batch) {
      throw new ApiError(404, 'payout_batch_not_found', 'Batch payout tidak ditemukan.');
    }

    const creator = await repos.creators.findById(batch.creatorId);
    const csv = generatePayoutSlipCsv({
      batchId: batch.id,
      period: batch.period,
      creatorHandle: creator?.handle ?? batch.creatorId,
      baseFeeIdr: batch.baseFeeIdr,
      validCommissionIdr: batch.validCommissionIdr,
      bonusIdr: batch.bonusIdr,
      returnDeductionIdr: batch.returnDeductionIdr,
      netPayoutIdr: batch.netPayoutIdr,
      idempotencyKey: batch.idempotencyKey,
      status: batch.status,
    });

    const safeFileName = `slip-komisi-${batch.id.slice(0, 8)}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeFileName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/payout-batches/[id]/slip' });
  }
}

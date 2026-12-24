import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { MAX_CSV_BYTES } from '@/lib/constants';
import { getContainer } from '@/lib/container';
import { ApiError, handleApiError } from '@/lib/errors';
import {
  assertUuidParam,
  canonicalPeriodSchema,
  serializePayoutBatch,
} from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { runFaseBReconciliation } from '@/services/agent/orchestrator.service';

export const dynamic = 'force-dynamic';

const jsonReconcileSchema = z.object({
  period: canonicalPeriodSchema,
  csvText: z.string().min(1).max(MAX_CSV_BYTES),
});

async function extractReconcileInput(
  request: NextRequest,
): Promise<{ readonly period: string; readonly csvText: string }> {
  const contentLengthHeader = request.headers.get('content-length')?.trim();
  if (contentLengthHeader) {
    if (!/^\d+$/.test(contentLengthHeader)) {
      throw new ApiError(400, 'invalid_content_length', 'Header Content-Length tidak valid.');
    }
    if (Number.parseInt(contentLengthHeader, 10) > MAX_CSV_BYTES + 256 * 1024) {
      throw new ApiError(400, 'invalid_csv_size', 'Ukuran payload CSV melebihi batas 5 MB.');
    }
  }

  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const rawPeriod = formData.get('period');
    const period = canonicalPeriodSchema.parse(typeof rawPeriod === 'string' ? rawPeriod : '');
    const rawFile = formData.get('file');
    if (!(rawFile instanceof File)) {
      throw new ApiError(400, 'missing_csv', 'File CSV wajib disertakan.');
    }
    if (rawFile.size === 0 || rawFile.size > MAX_CSV_BYTES) {
      throw new ApiError(400, 'invalid_csv_size', 'Ukuran file CSV harus > 0 byte dan <= 5 MB.');
    }
    if (!rawFile.name.toLowerCase().endsWith('.csv')) {
      throw new ApiError(400, 'invalid_csv_extension', 'Ekstensi file wajib .csv.');
    }
    return { period, csvText: await rawFile.text() };
  }

  const body: unknown = await request.json();
  const parsed = jsonReconcileSchema.parse(body);
  if (Buffer.byteLength(parsed.csvText, 'utf8') > MAX_CSV_BYTES) {
    throw new ApiError(400, 'invalid_csv_size', 'Ukuran CSV melebihi batas 5 MB.');
  }
  return parsed;
}

export async function POST(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'campaigns:reconcile');

    const { id } = await context.params;
    const campaignId = assertUuidParam(id);
    const { period, csvText } = await extractReconcileInput(request);
    const { repos } = getContainer();

    const result = await runFaseBReconciliation(
      { campaignId, period, csvText },
      { repos },
    );

    return NextResponse.json(
      {
        data: {
          agentRun: result.agentRun,
          batches: result.batches.map(serializePayoutBatch),
          approvalRequests: result.approvalRequests,
          totalPreventedLeakageIdr: result.totalPreventedLeakageIdr.toString(),
          rejectedCsvRowsCount: result.rejectedCsvRowsCount,
        },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'POST /api/campaigns/[id]/reconcile' });
  }
}

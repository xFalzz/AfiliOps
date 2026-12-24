import { NextRequest, NextResponse } from 'next/server';
import { getContainer } from '@/lib/container';
import { handleApiError } from '@/lib/errors';
import { assertUuidParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { runFaseACompliance } from '@/services/agent/orchestrator.service';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'submissions:audit');

    const { id } = await context.params;
    const submissionId = assertUuidParam(id);
    const { repos, storage, videoInspector } = getContainer();

    const result = await runFaseACompliance(
      { submissionId },
      { repos, storage, videoInspector },
    );

    return NextResponse.json(
      { data: result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'POST /api/submissions/[id]/audit' });
  }
}

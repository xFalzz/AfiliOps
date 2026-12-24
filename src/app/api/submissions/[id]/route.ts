import { NextRequest, NextResponse } from 'next/server';
import { getContainer } from '@/lib/container';
import { ApiError, handleApiError } from '@/lib/errors';
import { assertUuidParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'submissions:read');
    const { id } = await context.params;
    const submissionId = assertUuidParam(id);
    const { repos } = getContainer();

    const submission = await repos.submissions.findById(submissionId);
    if (!submission) {
      throw new ApiError(404, 'submission_not_found', 'Submission tidak ditemukan.');
    }

    return NextResponse.json(
      { data: submission },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/submissions/[id]' });
  }
}

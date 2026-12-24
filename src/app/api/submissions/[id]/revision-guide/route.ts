import { NextRequest, NextResponse } from 'next/server';
import { getContainer } from '@/lib/container';
import { ApiError, handleApiError } from '@/lib/errors';
import { assertUuidParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { resolveLocalEngineConfig } from '@/services/local-engine.service';
import { buildRevisionGuide } from '@/services/revision-guide.service';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'submissions:revision-guide');

    const { id } = await context.params;
    const submissionId = assertUuidParam(id);
    const { repos } = getContainer();

    const submission = await repos.submissions.findById(submissionId);
    if (!submission) {
      throw new ApiError(404, 'submission_not_found', 'Submission tidak ditemukan.');
    }

    if (submission.status === 'PENDING_AUDIT' || submission.status === 'AUDITING') {
      throw new ApiError(
        409,
        'audit_not_completed',
        'Audit Fase A belum selesai untuk submission ini.',
      );
    }

    const { studioUrl } = resolveLocalEngineConfig(process.env);
    const guide = buildRevisionGuide(submission, studioUrl);

    return NextResponse.json(guide, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/submissions/[id]/revision-guide' });
  }
}

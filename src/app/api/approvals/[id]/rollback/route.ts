import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getContainer } from '@/lib/container';
import { handleApiError } from '@/lib/errors';
import { assertUuidParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { rollbackApprovalAction } from '@/services/agent/orchestrator.service';

export const dynamic = 'force-dynamic';

const rollbackSchema = z.object({
  actorId: z.string().trim().min(1).max(120),
  reason: z.string().trim().min(1).max(1000),
});

export async function POST(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    const principal = assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'approvals:rollback');

    const { id } = await context.params;
    const approvalId = assertUuidParam(id);
    const body: unknown = await request.json();
    const parsed = rollbackSchema.parse(body);
    const { repos } = getContainer();

    const actorId = principal.mode === 'production' ? principal.actorId : parsed.actorId;
    const result = await rollbackApprovalAction(
      { approvalId, actorId, reason: parsed.reason },
      { repos },
    );

    return NextResponse.json(
      { data: result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'POST /api/approvals/[id]/rollback' });
  }
}

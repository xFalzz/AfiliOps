import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getContainer } from '@/lib/container';
import { handleApiError } from '@/lib/errors';
import { assertUuidParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { processApprovalDecision } from '@/services/agent/orchestrator.service';

export const dynamic = 'force-dynamic';

const decisionSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('APPROVE'),
    decidedBy: z.string().trim().min(1).max(120),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    decision: z.literal('OVERRIDE_ADD_EXCEPTION'),
    decidedBy: z.string().trim().min(1).max(120),
    note: z.string().trim().min(1).max(1000),
    exceptionRuleCode: z.string().trim().min(1).max(120),
    exceptionPattern: z.string().trim().min(8).max(300),
  }),
  z.object({
    decision: z.literal('REJECT_WITH_FEEDBACK'),
    decidedBy: z.string().trim().min(1).max(120),
    note: z.string().trim().min(1).max(1000),
  }),
]);

export async function POST(
  request: NextRequest,
  context: { readonly params: Promise<{ readonly id: string }> },
): Promise<NextResponse> {
  try {
    const principal = assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'approvals:decision');

    const { id } = await context.params;
    const approvalId = assertUuidParam(id);
    const body: unknown = await request.json();
    const parsed = decisionSchema.parse(body);
    const { repos, storage, videoInspector } = getContainer();

    const decidedBy = principal.mode === 'production' ? principal.actorId : parsed.decidedBy;

    const result = await processApprovalDecision(
      {
        approvalId,
        decision: parsed.decision,
        decidedBy,
        note: parsed.note,
        ...(parsed.decision === 'OVERRIDE_ADD_EXCEPTION'
          ? {
              exceptionRuleCode: parsed.exceptionRuleCode,
              exceptionPattern: parsed.exceptionPattern,
            }
          : {}),
      },
      { repos, storage, videoInspector },
    );

    return NextResponse.json(
      { data: result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'POST /api/approvals/[id]/decision' });
  }
}

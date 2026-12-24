import { NextRequest, NextResponse } from 'next/server';
import { getContainer } from '@/lib/container';
import { handleApiError } from '@/lib/errors';
import { assertUuidParam, parseLimitParam } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'audit-logs:list');

    const entityType = request.nextUrl.searchParams.get('entityType') ?? undefined;
    const rawEntityId = request.nextUrl.searchParams.get('entityId');
    const entityId = rawEntityId ? assertUuidParam(rawEntityId) : undefined;
    const eventType = request.nextUrl.searchParams.get('eventType') ?? undefined;
    const limit = parseLimitParam(request.nextUrl.searchParams.get('limit'));
    const { repos } = getContainer();

    const logs = await repos.auditLogs.findMany({ entityType, entityId, eventType, limit });
    return NextResponse.json(
      { data: logs, meta: { count: logs.length, limit } },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/audit-logs' });
  }
}

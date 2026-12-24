import { NextRequest, NextResponse } from 'next/server';
import { getContainer } from '@/lib/container';
import { handleApiError } from '@/lib/errors';
import { parseLimitParam, serializeCreator } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    await enforceRateLimit(request, 'creators:list');
    assertAuthorizedRequest(request);
    const limit = parseLimitParam(request.nextUrl.searchParams.get('limit'));
    const { repos } = getContainer();
    const creators = await repos.creators.listAll(limit);
    return NextResponse.json(
      { data: creators.map(serializeCreator), meta: { count: creators.length, limit } },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/creators' });
  }
}

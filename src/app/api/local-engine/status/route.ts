import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/security/access-guard';
import { checkLocalEngineStatus } from '@/services/local-engine.service';

export const dynamic = 'force-dynamic';

export async function GET(request?: NextRequest): Promise<NextResponse> {
  try {
    if (request) {
      await enforceRateLimit(request, 'local-engine:status');
    }
    const status = await checkLocalEngineStatus(process.env);
    return NextResponse.json(status, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return handleApiError(error, { route: 'GET /api/local-engine/status' });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getContainer } from '@/lib/container';
import { getAppMode } from '@/lib/env';
import { ApiError, handleApiError } from '@/lib/errors';
import { serializeCreator } from '@/lib/http/serializers';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { seedSandboxWorkspace } from '@/services/sandbox-seed.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    await enforceRateLimit(request, 'sandbox:seed');
    assertAuthorizedRequest(request);

    if (getAppMode() !== 'sandbox') {
      throw new ApiError(
        403,
        'sandbox_disabled',
        'Endpoint seed sandbox hanya aktif pada APP_MODE=sandbox.',
      );
    }

    const { repos } = getContainer();
    const seeded = await seedSandboxWorkspace(repos);

    return NextResponse.json(
      {
        data: {
          campaign: seeded.campaign,
          creators: seeded.creators.map(serializeCreator),
          goldenCsvOrdersCount: seeded.goldenCsvOrdersCount,
          expectedPreventedLeakageIdr: seeded.expectedPreventedLeakageIdr,
        },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleApiError(error, { route: 'POST /api/sandbox/seed' });
  }
}

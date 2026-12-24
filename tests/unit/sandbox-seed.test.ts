import { beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import { InMemoryStorageAdapter } from '@/adapters/storage/in-memory-storage.adapter';
import { MockVideoInspectorAdapter } from '@/adapters/ai/video-inspector.adapter';
import { resetContainerForTests, setContainerForTests } from '@/lib/container';
import { POST as postSeed } from '@/app/api/sandbox/seed/route';
import { GET as getCampaigns } from '@/app/api/campaigns/route';
import { GET as getCreators } from '@/app/api/creators/route';

describe('1-Click Sandbox Seed & Discovery Endpoints', () => {
  beforeEach(() => {
    resetContainerForTests();
    setContainerForTests({
      repos: createInMemoryRepositories(),
      storage: new InMemoryStorageAdapter(),
      videoInspector: new MockVideoInspectorAdapter(),
    });
  });

  it('seeds sandbox campaign & 4 creators idempotently and exposes them via GET /api/campaigns & /api/creators', async () => {
    const req1 = new NextRequest('http://localhost/api/sandbox/seed', { method: 'POST' });
    const res1 = await postSeed(req1);
    expect(res1.status).toBe(200);
    const body1 = (await res1.json()) as {
      data: { campaign: { id: string; slug: string }; creators: Array<{ handle: string }> };
    };
    expect(body1.data.campaign.slug).toBe('skincare-glow-q4');
    expect(body1.data.creators).toHaveLength(4);

    const res2 = await postSeed(
      new NextRequest('http://localhost/api/sandbox/seed', { method: 'POST' }),
    );
    expect(res2.status).toBe(200);
    const body2 = (await res2.json()) as {
      data: { campaign: { id: string }; creators: Array<{ handle: string }> };
    };
    expect(body2.data.campaign.id).toBe(body1.data.campaign.id);
    expect(body2.data.creators).toHaveLength(4);

    const campRes = await getCampaigns(new NextRequest('http://localhost/api/campaigns'));
    expect(campRes.status).toBe(200);
    const campBody = (await campRes.json()) as { data: Array<{ slug: string }> };
    expect(campBody.data).toHaveLength(1);

    const creatorRes = await getCreators(new NextRequest('http://localhost/api/creators'));
    expect(creatorRes.status).toBe(200);
    const creatorBody = (await creatorRes.json()) as {
      data: Array<{ handle: string; defaultBaseFeeIdr: string }>;
    };
    expect(creatorBody.data).toHaveLength(4);
    expect(typeof creatorBody.data[0]?.defaultBaseFeeIdr).toBe('string');
  });

  it('forbids POST /api/sandbox/seed with 403 when APP_MODE=production', async () => {
    const prevMode = process.env.APP_MODE;
    const prevKey = process.env.AFILIOPS_API_KEY;
    process.env.APP_MODE = 'production';
    process.env.AFILIOPS_API_KEY = 'prod-key';
    try {
      const res = await postSeed(
        new NextRequest('http://localhost/api/sandbox/seed', {
          method: 'POST',
          headers: { Authorization: 'Bearer prod-key' },
        }),
      );
      expect(res.status).toBe(403);
    } finally {
      if (prevMode === undefined) delete process.env.APP_MODE;
      else process.env.APP_MODE = prevMode;
      if (prevKey === undefined) delete process.env.AFILIOPS_API_KEY;
      else process.env.AFILIOPS_API_KEY = prevKey;
    }
  });
});

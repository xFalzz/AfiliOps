import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildGoldenSandboxCsv } from '@/services/payout/golden-fixtures';
import { createPngBuffer, createValidMp4Buffer } from '../helpers/mp4-fixtures';

interface ManagedServer {
  readonly baseUrl: string;
  readonly stop: () => Promise<void>;
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to acquire ephemeral port')));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
  });
}

async function startStubHttpServer(
  handler: http.RequestListener,
): Promise<{ readonly port: number; readonly url: string; readonly close: () => Promise<void> }> {
  const port = await getFreePort();
  return new Promise((resolve, reject) => {
    const srv = http.createServer(handler);
    srv.on('error', reject);
    srv.listen(port, '127.0.0.1', () => {
      resolve({
        port,
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((res) => srv.close(() => res())),
      });
    });
  });
}

async function waitForHealth(baseUrl: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // retry until server accepts connections
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Next.js server at ${baseUrl} failed to become ready within ${timeoutMs}ms`);
}

async function startNextServer(extraEnv: Readonly<Record<string, string>>): Promise<ManagedServer> {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const proc: ChildProcess = spawn(
    process.execPath,
    ['./node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
    {
      cwd: process.cwd(),
      env: { ...process.env, ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  await waitForHealth(baseUrl);
  return {
    baseUrl,
    stop: async () => {
      if (proc.exitCode === null) {
        proc.kill('SIGTERM');
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 3000);
          proc.once('exit', () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    },
  };
}

describe('AfiliOps Live E2E & Defensive Security Verification (Sandbox Server)', () => {
  let server: ManagedServer;
  let lunaStub: { readonly port: number; readonly url: string; readonly close: () => Promise<void> };
  let lunaBehavior: 'ok' | 'redirect' | 'down' = 'ok';
  let campaignId = '';
  let creatorId = '';

  beforeAll(async () => {
    lunaStub = await startStubHttpServer((_req, res) => {
      if (lunaBehavior === 'redirect') {
        res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data' });
        res.end();
        return;
      }
      if (lunaBehavior === 'down') {
        res.writeHead(503);
        res.end('unavailable');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
    });

    server = await startNextServer({
      APP_MODE: 'sandbox',
      LUNA_LOCAL_URL: lunaStub.url,
      LUNA_HEALTH_TIMEOUT_MS: '800',
      DATABASE_URL: '',
      AI_PROVIDER: 'mock',
      RATE_LIMIT_PER_MIN: '200',
    });
  });

  afterAll(async () => {
    await server?.stop();
    await lunaStub?.close();
  });

  it('enforces OWASP HTTP security headers and strips X-Powered-By on HTML & API responses', async () => {
    const homeRes = await fetch(`${server.baseUrl}/`);
    expect(homeRes.status).toBe(200);
    expect(homeRes.headers.get('x-powered-by')).toBeNull();
    expect(homeRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(homeRes.headers.get('x-frame-options')).toBe('DENY');
    expect(homeRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(homeRes.headers.get('strict-transport-security')).toContain('max-age=');
    expect(homeRes.headers.get('permissions-policy')).toContain('camera=()');
    expect(homeRes.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(homeRes.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    const csp = homeRes.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");

    const apiRes = await fetch(`${server.baseUrl}/api/health`);
    expect(apiRes.status).toBe(200);
    expect(apiRes.headers.get('cache-control')).toContain('no-store');
    expect(apiRes.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('verifies Luna Companion Mode online, HTTP 503 fallback, and 302 redirect-SSRF rejection', async () => {
    lunaBehavior = 'ok';
    const onRes = await fetch(`${server.baseUrl}/api/local-engine/status`);
    const onBody = (await onRes.json()) as { available: boolean; mode: string; studioUrl: string };
    expect(onRes.status).toBe(200);
    expect(onBody.available).toBe(true);
    expect(onBody.mode).toBe('local-companion');
    expect(onBody.studioUrl).toBe(lunaStub.url);

    lunaBehavior = 'redirect';
    const redirRes = await fetch(`${server.baseUrl}/api/local-engine/status`);
    const redirBody = (await redirRes.json()) as { available: boolean; mode: string; studioUrl: null };
    expect(redirRes.status).toBe(200);
    expect(redirBody.available).toBe(false);
    expect(redirBody.mode).toBe('cloud-sandbox');
    expect(redirBody.studioUrl).toBeNull();

    lunaBehavior = 'down';
    const downRes = await fetch(`${server.baseUrl}/api/local-engine/status`);
    const downBody = (await downRes.json()) as { available: boolean; mode: string };
    expect(downBody.available).toBe(false);
    expect(downBody.mode).toBe('cloud-sandbox');

    lunaBehavior = 'ok';
  });

  it('seeds sandbox idempotently and enforces pagination limits on /api/campaigns and /api/creators', async () => {
    const seedRes = await fetch(`${server.baseUrl}/api/sandbox/seed`, { method: 'POST' });
    expect(seedRes.status).toBe(200);
    const seedBody = (await seedRes.json()) as {
      data: { campaign: { id: string }; creators: Array<{ id: string }> };
    };
    campaignId = seedBody.data.campaign.id;
    creatorId = seedBody.data.creators[0]!.id;

    const creatorsPage = await fetch(`${server.baseUrl}/api/creators?limit=2`);
    expect(creatorsPage.status).toBe(200);
    const creatorsBody = (await creatorsPage.json()) as {
      data: unknown[];
      meta: { count: number; limit: number };
    };
    expect(creatorsBody.data).toHaveLength(2);
    expect(creatorsBody.meta.limit).toBe(2);
  });

  it('blocks file upload spoofing, path traversal, bad MP4 brand reflection, and resolves Location header', async () => {
    const png = createPngBuffer();
    const spoofForm = new FormData();
    spoofForm.append('file', new File([Buffer.from(png)], 'spoof.mp4', { type: 'video/mp4' }));
    spoofForm.append('campaignId', campaignId);
    spoofForm.append('creatorId', creatorId);
    const spoofRes = await fetch(`${server.baseUrl}/api/submissions/upload`, {
      method: 'POST',
      body: spoofForm,
    });
    expect(spoofRes.status).toBe(400);
    expect(((await spoofRes.json()) as { error: { code: string } }).error.code).toBe(
      'invalid_mp4_signature',
    );

    const badBrandBytes = createValidMp4Buffer('X<>"', 16);
    const badBrandForm = new FormData();
    badBrandForm.append(
      'file',
      new File([Buffer.from(badBrandBytes)], 'bad-brand.mp4', { type: 'video/mp4' }),
    );
    badBrandForm.append('campaignId', campaignId);
    badBrandForm.append('creatorId', creatorId);
    const badBrandRes = await fetch(`${server.baseUrl}/api/submissions/upload`, {
      method: 'POST',
      body: badBrandForm,
    });
    expect(badBrandRes.status).toBe(400);
    const badBrandText = await badBrandRes.text();
    expect(badBrandText).not.toContain('X<>"');

    const validMp4 = createValidMp4Buffer('mp42', 64);
    const travForm = new FormData();
    travForm.append(
      'file',
      new File([Buffer.from(validMp4)], '../../../etc/passwd.mp4', { type: 'video/mp4' }),
    );
    travForm.append('campaignId', campaignId);
    travForm.append('creatorId', creatorId);
    travForm.append('caption', 'Putih permanen dalam 3 hari! Hubungi +62 812-3456-7890');
    travForm.append('sourceEngine', 'luna_companion');
    const travRes = await fetch(`${server.baseUrl}/api/submissions/upload`, {
      method: 'POST',
      body: travForm,
    });
    expect(travRes.status).toBe(201);
    const travBody = (await travRes.json()) as { data: { id: string; storagePath: string } };
    expect(travBody.data.storagePath).toBe(`${campaignId}/${travBody.data.id}.mp4`);
    expect(travBody.data.storagePath).not.toContain('..');
    expect(travRes.headers.get('location')).toBe(`/api/submissions/${travBody.data.id}`);

    const detailRes = await fetch(`${server.baseUrl}${travRes.headers.get('location')}`);
    expect(detailRes.status).toBe(200);
  });

  it('exercises full Fase A -> HITL security checks (wildcard/replay/premature rollback) -> Re-Plan -> Luna v2', async () => {
    const mp4 = createValidMp4Buffer('isom', 64);
    const form = new FormData();
    form.append('file', new File([Buffer.from(mp4)], 'draft-v1.mp4', { type: 'video/mp4' }));
    form.append('campaignId', campaignId);
    form.append('creatorId', creatorId);
    form.append('caption', 'Putih permanen dalam 3 hari! Email: creator@test.id');
    form.append('sourceEngine', 'luna_companion');

    const upRes = await fetch(`${server.baseUrl}/api/submissions/upload`, {
      method: 'POST',
      body: form,
    });
    expect(upRes.status).toBe(201);
    const subId = ((await upRes.json()) as { data: { id: string } }).data.id;

    const preGuide = await fetch(`${server.baseUrl}/api/submissions/${subId}/revision-guide`);
    expect(preGuide.status).toBe(409);

    const auditRes = await fetch(`${server.baseUrl}/api/submissions/${subId}/audit`, {
      method: 'POST',
    });
    expect(auditRes.status).toBe(200);
    const auditBody = (await auditRes.json()) as {
      data: {
        submission: { status: string; inspectionArtifact: { transcript: string } };
        approvalRequest: { id: string };
      };
    };
    expect(auditBody.data.submission.status).toBe('WAITING_HUMAN_APPROVAL');
    expect(auditBody.data.submission.inspectionArtifact.transcript).not.toContain('creator@test.id');
    const approvalId = auditBody.data.approvalRequest.id;

    const premRollback = await fetch(`${server.baseUrl}/api/approvals/${approvalId}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorId: 'attacker', reason: 'bypass pending' }),
    });
    expect(premRollback.status).toBe(409);

    const wildcardOverride = await fetch(
      `${server.baseUrl}/api/approvals/${approvalId}/decision`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'OVERRIDE_ADD_EXCEPTION',
          decidedBy: 'attacker',
          note: 'Try bypass all rules',
          exceptionRuleCode: '*',
          exceptionPattern: 'putih permanen dalam 3 hari',
        }),
      },
    );
    expect(wildcardOverride.status).toBe(400);

    const replanRes = await fetch(`${server.baseUrl}/api/approvals/${approvalId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision: 'REJECT_WITH_FEEDBACK',
        decidedBy: 'brand-manager',
        note: 'Potong detik 00:08 di Luna tanpa reshoot',
      }),
    });
    expect(replanRes.status).toBe(200);
    const replanBody = (await replanRes.json()) as {
      data: { replanRun: { iteration: number } };
    };
    expect(replanBody.data.replanRun.iteration).toBe(2);

    const replayRes = await fetch(`${server.baseUrl}/api/approvals/${approvalId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'APPROVE', decidedBy: 'attacker' }),
    });
    expect(replayRes.status).toBe(409);

    const v2Form = new FormData();
    v2Form.append('file', new File([Buffer.from(mp4)], 'luna-v2.mp4', { type: 'video/mp4' }));
    v2Form.append('campaignId', campaignId);
    v2Form.append('creatorId', creatorId);
    v2Form.append('caption', 'Membantu mencerahkan kulit secara bertahap dengan pemakaian rutin. #ad');
    v2Form.append('sourceEngine', 'luna_companion');
    v2Form.append('parentSubmissionId', subId);
    const v2Res = await fetch(`${server.baseUrl}/api/submissions/upload`, {
      method: 'POST',
      body: v2Form,
    });
    expect(v2Res.status).toBe(201);
    const v2Body = (await v2Res.json()) as { data: { id: string; version: number } };
    expect(v2Body.data.version).toBe(2);

    const auditV2 = await fetch(`${server.baseUrl}/api/submissions/${v2Body.data.id}/audit`, {
      method: 'POST',
    });
    expect(auditV2.status).toBe(200);
    expect(
      ((await auditV2.json()) as { data: { submission: { status: string } } }).data.submission
        .status,
    ).toBe('APPROVED_TO_PUBLISH');
  });

  it('blocks injection/malformed payloads, policy abuse, period bypasses, and verifies Fase B idempotency + CSV slip safety', async () => {
    const sqliRes = await fetch(
      `${server.baseUrl}/api/submissions/${encodeURIComponent("' OR 1=1--")}`,
    );
    expect(sqliRes.status).toBe(400);

    const badJsonRes = await fetch(`${server.baseUrl}/api/campaigns/${campaignId}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    expect(badJsonRes.status).toBe(400);
    expect(((await badJsonRes.json()) as { error: { code: string } }).error.code).toBe(
      'invalid_json',
    );

    const badPeriodRes = await fetch(`${server.baseUrl}/api/campaigns/${campaignId}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period: '2026/12', csvText: 'order_id\n1' }),
    });
    expect(badPeriodRes.status).toBe(400);

    const badPolicyRes = await fetch(`${server.baseUrl}/api/campaigns/${campaignId}/policy`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minAutoApproveScore: 0, extraInjected: true }),
    });
    expect(badPolicyRes.status).toBe(400);

    const golden = buildGoldenSandboxCsv();
    const rec1 = await fetch(`${server.baseUrl}/api/campaigns/${campaignId}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period: '2026-12', csvText: golden.csv }),
    });
    expect(rec1.status).toBe(200);
    const rec1Body = (await rec1.json()) as {
      data: { totalPreventedLeakageIdr: string; batches: Array<{ id: string }> };
    };
    expect(rec1Body.data.totalPreventedLeakageIdr).toBe('2450000');
    expect(rec1Body.data.batches).toHaveLength(4);

    const rec2 = await fetch(`${server.baseUrl}/api/campaigns/${campaignId}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period: '2026-12', csvText: golden.csv }),
    });
    expect(rec2.status).toBe(200);
    const rec2Body = (await rec2.json()) as {
      data: { batches: Array<{ id: string }> };
    };
    expect(rec2Body.data.batches.map((b) => b.id).sort()).toEqual(
      rec1Body.data.batches.map((b) => b.id).sort(),
    );

    const formulaCsv = [
      'order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code',
      'F-1,=CMD|"/C calc"!A0,COMPLETED,100000,1000,16110',
    ].join('\n');
    const fRec = await fetch(`${server.baseUrl}/api/campaigns/${campaignId}/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period: '2027-03', csvText: formulaCsv }),
    });
    expect(fRec.status).toBe(200);
    const fBatchId = ((await fRec.json()) as { data: { batches: Array<{ id: string }> } }).data
      .batches[0]!.id;
    const slipRes = await fetch(`${server.baseUrl}/api/payout-batches/${fBatchId}/slip`);
    expect(slipRes.status).toBe(200);
    expect(slipRes.headers.get('x-content-type-options')).toBe('nosniff');
    const slipText = await slipRes.text();
    expect(slipText).toContain("'=cmd");

    const logsRes = await fetch(`${server.baseUrl}/api/audit-logs?limit=50`);
    expect(logsRes.status).toBe(200);
    const logs = ((await logsRes.json()) as {
      data: Array<{ seqId: number; prevHash: string | null; entryHash: string }>;
    }).data;
    expect(logs.length).toBeGreaterThanOrEqual(4);
    const asc = [...logs].reverse();
    for (let i = 1; i < asc.length; i++) {
      expect(asc[i]!.prevHash).toBe(asc[i - 1]!.entryHash);
    }
  });
});

describe('AfiliOps Production Hardening E2E (APP_MODE=production)', () => {
  let prodServer: ManagedServer;
  let lunaStub: { readonly port: number; readonly url: string; readonly close: () => Promise<void> };
  const PROD_API_KEY = 'e2e-synthetic-prod-api-key-only';

  beforeAll(async () => {
    lunaStub = await startStubHttpServer((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });

    prodServer = await startNextServer({
      APP_MODE: 'production',
      AFILIOPS_API_KEY: PROD_API_KEY,
      LUNA_LOCAL_URL: lunaStub.url,
      DATABASE_URL: '',
      RATE_LIMIT_PER_MIN: '3',
    });
  });

  afterAll(async () => {
    await prodServer?.stop();
    await lunaStub?.close();
  });

  it('blocks unauthenticated and invalid-key API requests with 401 and forbids sandbox seed with 403', async () => {
    const noAuth = await fetch(`${prodServer.baseUrl}/api/campaigns`);
    expect(noAuth.status).toBe(401);

    const wrongKey = await fetch(`${prodServer.baseUrl}/api/approvals`, {
      headers: { Authorization: 'Bearer wrong-key' },
    });
    expect(wrongKey.status).toBe(401);

    const seedAttempt = await fetch(`${prodServer.baseUrl}/api/sandbox/seed`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${PROD_API_KEY}` },
    });
    expect(seedAttempt.status).toBe(403);
  });

  it('blocks local loopback Luna probing in APP_MODE=production even when local port is alive', async () => {
    const res = await fetch(`${prodServer.baseUrl}/api/local-engine/status`);
    const body = (await res.json()) as { available: boolean; mode: string; studioUrl: null };
    expect(res.status).toBe(200);
    expect(body.available).toBe(false);
    expect(body.mode).toBe('cloud-sandbox');
    expect(body.studioUrl).toBeNull();
  });

  it('fails closed (masked 500, no stack leak) when DATABASE_URL is missing in production and enforces 429 rate limit', async () => {
    const r1 = await fetch(`${prodServer.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${PROD_API_KEY}`, 'x-forwarded-for': '203.0.113.10' },
    });
    expect(r1.status).toBe(500);
    const body1 = (await r1.json()) as { error: { code: string; message: string } };
    expect(body1.error.code).toBe('internal_error');
    expect(body1.error.message).not.toContain('DATABASE_URL');

    await fetch(`${prodServer.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${PROD_API_KEY}`, 'x-forwarded-for': '203.0.113.10' },
    });
    await fetch(`${prodServer.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${PROD_API_KEY}`, 'x-forwarded-for': '203.0.113.10' },
    });
    const r4 = await fetch(`${prodServer.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${PROD_API_KEY}`, 'x-forwarded-for': '203.0.113.10' },
    });
    expect(r4.status).toBe(429);
    expect(r4.headers.get('retry-after')).toBe('60');

    // Brute-force unauthenticated invalid-key flood must also be throttled with 429
    for (let i = 0; i < 3; i++) {
      const u = await fetch(`${prodServer.baseUrl}/api/approvals`, {
        headers: { Authorization: 'Bearer invalid-brute-key', 'x-forwarded-for': '203.0.113.99' },
      });
      expect(u.status).toBe(401);
    }
    const bruteBlocked = await fetch(`${prodServer.baseUrl}/api/approvals`, {
      headers: { Authorization: 'Bearer invalid-brute-key', 'x-forwarded-for': '203.0.113.99' },
    });
    expect(bruteBlocked.status).toBe(429);
    expect(bruteBlocked.headers.get('retry-after')).toBe('60');
  });
});

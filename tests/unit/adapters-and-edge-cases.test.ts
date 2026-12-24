import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  GeminiVideoInspectorAdapter,
  createVideoInspector,
} from '@/adapters/ai/video-inspector.adapter';
import { assertSafeStorageKey } from '@/adapters/storage/storage.adapter';
import { InMemoryStorageAdapter } from '@/adapters/storage/in-memory-storage.adapter';
import { SupabaseStorageAdapter } from '@/adapters/storage/supabase-storage.adapter';
import { getAiEnv, getAppMode, getDatabaseUrl, getRateLimitPerMin } from '@/lib/env';
import { logger } from '@/lib/logger';
import { mulBpsRoundHalfUp, parseIdrString } from '@/lib/money/idr';
import { ApiError, handleApiError } from '@/lib/errors';
import { parseLimitParam } from '@/lib/http/serializers';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import {
  processApprovalDecision,
  rollbackApprovalAction,
  runFaseBReconciliation,
} from '@/services/agent/orchestrator.service';
import { HitlPolicyInterceptor } from '@/services/agent/hitl-policy.interceptor';
import {
  DEFAULT_AUTONOMY_POLICY,
  SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
} from '@/services/compliance/rulebooks';
import { MockVideoInspectorAdapter } from '@/adapters/ai/video-inspector.adapter';
import { getContainer, resetContainerForTests } from '@/lib/container';

const generateContentMock = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: generateContentMock,
    };
  },
}));

const storageUploadMock = vi.fn();
const storageDownloadMock = vi.fn();
const storageRemoveMock = vi.fn();
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        upload: storageUploadMock,
        download: storageDownloadMock,
        remove: storageRemoveMock,
      }),
    },
  }),
}));

describe('Adapters, Env, Logger, IDR, and Orchestrator Edge Coverage', () => {
  it('tests GeminiVideoInspectorAdapter success, PII redaction, invalid JSON, and createVideoInspector modes', async () => {
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        transcript: 'Hubungi +62 812-1111-2222 putih permanen!',
        onScreenTexts: ['user@test.com'],
        visualObservations: ['botol serum'],
        segments: [
          {
            timestampSec: 5,
            timestampLabel: '00:05',
            channel: 'audio',
            text: 'Email test@brand.id putih permanen!',
          },
        ],
      }),
    });

    const adapter = new GeminiVideoInspectorAdapter('fake-key', 'gemini-2.5-flash');
    const res = await adapter.inspect({
      submissionId: '11111111-1111-4111-8111-111111111111',
      caption: 'Caption test',
      durationSec: 15,
      videoBytes: new Uint8Array([1, 2, 3, 4]),
    });

    expect(res.analysisEngine).toBe('gemini');
    expect(res.transcript).not.toContain('812');
    expect(res.onScreenTexts[0]).toBe('[REDACTED_EMAIL]');
    expect(res.segments[0]?.text).not.toContain('test@brand.id');

    generateContentMock.mockResolvedValueOnce({ text: 'NOT-JSON' });
    await expect(
      adapter.inspect({
        submissionId: '11111111-1111-4111-8111-111111111111',
        caption: 'bad',
        durationSec: null,
      }),
    ).rejects.toThrow('non-JSON');

    expect(createVideoInspector({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'k' })).toBeInstanceOf(
      GeminiVideoInspectorAdapter,
    );
    expect(createVideoInspector({ AI_PROVIDER: 'gemini', APP_MODE: 'sandbox' })).toBeInstanceOf(
      MockVideoInspectorAdapter,
    );
    expect(() =>
      createVideoInspector({ AI_PROVIDER: 'gemini', APP_MODE: 'production' }),
    ).toThrowError();
  });

  it('tests StorageAdapter path validation, SupabaseStorageAdapter, and InMemoryStorageAdapter download/eviction', async () => {
    expect(() => assertSafeStorageKey('bad bucket!', 'a/b.mp4')).toThrow();
    expect(() => assertSafeStorageKey('submissions', '../escape.mp4')).toThrow();
    expect(() => assertSafeStorageKey('submissions', '/abs.mp4')).toThrow();
    expect(() => assertSafeStorageKey('submissions', 'a\\b.mp4')).toThrow();

    storageUploadMock.mockResolvedValueOnce({ error: null });
    storageDownloadMock.mockResolvedValueOnce({
      data: { arrayBuffer: async () => new Uint8Array([9, 8, 7]).buffer },
      error: null,
    });
    storageRemoveMock.mockResolvedValueOnce({ error: null });

    const supa = new SupabaseStorageAdapter('https://example.supabase.co', 'svc-key');
    const uploaded = await supa.upload({
      bucket: 'submissions',
      path: 'camp/file.mp4',
      bytes: new Uint8Array([1, 2]),
      contentType: 'video/mp4',
    });
    expect(uploaded.path).toBe('camp/file.mp4');
    const downloaded = await supa.download('submissions', 'camp/file.mp4');
    expect(downloaded).toEqual(new Uint8Array([9, 8, 7]));
    await supa.remove('submissions', 'camp/file.mp4');

    storageUploadMock.mockResolvedValueOnce({ error: { message: 'boom' } });
    await expect(
      supa.upload({
        bucket: 'submissions',
        path: 'camp/fail.mp4',
        bytes: new Uint8Array([1]),
        contentType: 'video/mp4',
      }),
    ).rejects.toThrow('boom');

    storageDownloadMock.mockResolvedValueOnce({ data: null, error: { message: 'missing' } });
    expect(await supa.download('submissions', 'camp/missing.mp4')).toBeNull();

    storageRemoveMock.mockResolvedValueOnce({ error: { message: 'rm-fail' } });
    await expect(supa.remove('submissions', 'camp/file.mp4')).rejects.toThrow('rm-fail');

    const mem = new InMemoryStorageAdapter();
    await mem.upload({
      bucket: 'submissions',
      path: 'c/1.mp4',
      bytes: new Uint8Array([4, 5]),
      contentType: 'video/mp4',
    });
    expect(await mem.download('submissions', 'c/1.mp4')).toEqual(new Uint8Array([4, 5]));
    expect(await mem.download('submissions', 'c/none.mp4')).toBeNull();
  });

  it('tests env helpers, logger levels/bigint safety, IDR edge cases, errors, and default container', () => {
    expect(getAppMode({ APP_MODE: 'production' })).toBe('production');
    expect(getAppMode({ APP_MODE: 'sandbox' })).toBe('sandbox');
    expect(getAppMode({ NODE_ENV: 'production' })).toBe('production');
    expect(getAppMode({ NODE_ENV: 'test' })).toBe('sandbox');
    expect(getDatabaseUrl({ DATABASE_URL: 'postgres://localhost/db' })).toBe('postgres://localhost/db');
    expect(getDatabaseUrl({})).toBeNull();
    expect(getRateLimitPerMin({ RATE_LIMIT_PER_MIN: '50' })).toBe(50);
    expect(getRateLimitPerMin({ RATE_LIMIT_PER_MIN: '50abc' })).toBe(30);
    expect(getAiEnv({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'abc' }).provider).toBe('gemini');
    expect(parseLimitParam('25')).toBe(25);
    expect(parseLimitParam('25xyz')).toBe(50);
    expect(parseLimitParam('999', 50, 100)).toBe(100);

    expect(parseIdrString(50_000n)).toBe(50_000n);
    expect(parseIdrString(75_000)).toBe(75_000n);
    expect(() => parseIdrString(-1n)).toThrow();
    expect(() => parseIdrString(-10)).toThrow();
    expect(() => parseIdrString(12.34)).toThrow();
    expect(() => parseIdrString(2_000_000_000_000n)).toThrow();
    expect(() => parseIdrString('2000000000000')).toThrow();
    expect(() => mulBpsRoundHalfUp(-1n, 1000)).toThrow();
    expect(() => mulBpsRoundHalfUp(1000n, 20_000)).toThrow();

    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      logger.info('hello', { amount: 100n, email: 'a@b.com' });
      logger.warn('warn-msg', { token: 'secret' });
      logger.error('err-msg', new Error('kaboom'));
      logger.error('non-error', 'raw-string');
      expect(stdoutSpy).toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalled();
      expect(errSpy).toHaveBeenCalledTimes(2);
    } finally {
      stdoutSpy.mockRestore();
      warnSpy.mockRestore();
      errSpy.mockRestore();
    }

    const resApi = handleApiError(new ApiError(418, 'teapot', 'Teapot'));
    expect(resApi.status).toBe(418);
    const resUnknown = handleApiError(new Error('secret db string'));
    expect(resUnknown.status).toBe(500);

    resetContainerForTests();
    const defaultContainer = getContainer();
    expect(defaultContainer.repos).toBeDefined();
    resetContainerForTests();
  });

  it('covers payout settlement approval/rollback, flag_creator_high_risk rollback, and Fase B idempotency rerun', async () => {
    const repos = createInMemoryRepositories();
    const inspector = new MockVideoInspectorAdapter();
    const campaign = await repos.campaigns.create({
      slug: 'orch-edge',
      name: 'Orch Edge',
      niche: 'skincare',
      rulebookPreset: 'skincare_anti_overclaim',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
    const creator = await repos.creators.create({
      handle: '@edge.user',
      displayName: 'Edge User',
      platform: 'tiktok_shop',
      defaultBaseFeeIdr: 600_000n,
      defaultCommissionBps: 1000,
    });

    const csv = [
      'order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code',
      'E-1,@edge.user,COMPLETED,200000,1000,16110',
    ].join('\n');

    const run1 = await runFaseBReconciliation(
      { campaignId: campaign.id, period: '2026-12', csvText: csv },
      { repos },
    );
    expect(run1.approvalRequests).toHaveLength(1);
    const payoutApprovalId = run1.approvalRequests[0]!.id;

    // Idempotent second run for same (campaign, creator, period) reuses batch without duplicating
    const run2 = await runFaseBReconciliation(
      { campaignId: campaign.id, period: '2026-12', csvText: csv },
      { repos },
    );
    expect(run2.batches[0]?.id).toBe(run1.batches[0]?.id);
    expect(run2.approvalRequests).toHaveLength(0);

    // Approve payout settlement -> RELEASED, then rollback -> ROLLED_BACK with null releasedBy
    await processApprovalDecision(
      {
        approvalId: payoutApprovalId,
        decision: 'APPROVE',
        decidedBy: 'finance-lead',
        note: 'Verified transfer',
      },
      { repos, videoInspector: inspector },
    );
    const released = await repos.payoutBatches.findById(run1.batches[0]!.id);
    expect(released?.status).toBe('RELEASED');

    await rollbackApprovalAction(
      { approvalId: payoutApprovalId, actorId: 'finance-lead', reason: 'Bank reversal' },
      { repos },
    );
    const rolledBatch = await repos.payoutBatches.findById(run1.batches[0]!.id);
    expect(rolledBatch?.status).toBe('ROLLED_BACK');
    expect(rolledBatch?.releasedBy).toBeNull();

    // Test flag_creator_high_risk approve + rollback restores creator riskTier='low'
    const run = await repos.agentRuns.create({
      campaignId: campaign.id,
      creatorId: creator.id,
      phase: 'PHASE_B_PAYOUT',
      status: 'RUNNING',
      modelId: 'engine',
      triggerSource: 'csv_import',
    });
    const interceptor = new HitlPolicyInterceptor(repos);
    const flagGate = await interceptor.invoke({
      agentRunId: run.id,
      campaignId: campaign.id,
      creatorId: creator.id,
      sequenceNo: 1,
      toolName: 'flag_creator_high_risk',
      args: { creatorId: creator.id, reason: 'Suspicious returns', riskTier: 'high_risk' },
      policy: DEFAULT_AUTONOMY_POLICY,
      riskSummary: 'High risk flag',
      executor: async () => ({ flagged: false }),
    });

    await processApprovalDecision(
      {
        approvalId: flagGate.approvalRequest!.id,
        decision: 'APPROVE',
        decidedBy: 'ops-lead',
      },
      { repos, videoInspector: inspector },
    );
    expect((await repos.creators.findById(creator.id))?.isFlagged).toBe(true);

    await rollbackApprovalAction(
      { approvalId: flagGate.approvalRequest!.id, actorId: 'ops-lead', reason: 'False alarm' },
      { repos },
    );
    expect((await repos.creators.findById(creator.id))?.isFlagged).toBe(false);
    expect((await repos.creators.findById(creator.id))?.riskTier).toBe('low');

    // Also test NextRequest helper import stays exercised
    expect(new NextRequest('http://localhost/api/health').method).toBe('GET');
  });
});

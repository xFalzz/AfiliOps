import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { handleApiError, isPgUniqueViolation } from '@/lib/errors';
import { parseIdrString } from '@/lib/money/idr';
import { sanitizeCsvCell } from '@/lib/security/csv-sanitizer';
import { redactPiiText, redactSensitiveObject } from '@/lib/security/redactor';
import {
  assertAuthorizedRequest,
  enforceRateLimit,
  resetSandboxRateLimiterForTests,
} from '@/lib/security/access-guard';
import { parseAndCleanAffiliateCsv } from '@/services/payout/csv-parser';
import { calculateDeterministicPayouts } from '@/services/payout/calculator';
import { evaluateComplianceRules } from '@/services/compliance/evaluator';
import {
  DEFAULT_AUTONOMY_POLICY,
  SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
} from '@/services/compliance/rulebooks';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import {
  processApprovalDecision,
  rollbackApprovalAction,
  runFaseACompliance,
} from '@/services/agent/orchestrator.service';
import { MockVideoInspectorAdapter } from '@/adapters/ai/video-inspector.adapter';
import { InMemoryStorageAdapter } from '@/adapters/storage/in-memory-storage.adapter';
import { uploadSubmission } from '@/services/submission-upload.service';
import { createValidMp4Buffer } from '../helpers/mp4-fixtures';

describe('Security & Code-Review Regression Hardening', () => {
  it('detects DrizzleQueryError nested cause.code 23505 as 409 Conflict', async () => {
    const wrapped = new Error('DrizzleQueryError', {
      cause: Object.assign(new Error('duplicate key'), { code: '23505' }),
    });
    expect(isPgUniqueViolation(wrapped)).toBe(true);

    const res = handleApiError(wrapped);
    expect(res.status).toBe(409);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const badJson = handleApiError(new SyntaxError('Unexpected token'));
    expect(badJson.status).toBe(400);
  });

  it('redacts PII inside arrays, preserves Date as ISO, and redacts NIK/Bearer tokens', () => {
    const now = new Date('2026-12-24T00:00:00.000Z');
    const redacted = redactSensitiveObject({
      items: ['Hubungi +62 812-3456-7890 atau user@example.com', { apiKey: 'secret-123' }],
      createdAt: now,
      note: 'Bearer eyJhbGciOiJIUzI1NiJ9.abc.def NIK 3201012345678901',
    });

    const items = redacted.items as unknown[];
    expect(String(items[0])).not.toContain('812');
    expect(String(items[0])).not.toContain('user@example.com');
    expect((items[1] as Record<string, unknown>).apiKey).toBe('[REDACTED]');
    expect(redacted.createdAt).toBe('2026-12-24T00:00:00.000Z');
    expect(redactPiiText('NIK 3201012345678901')).toContain('[REDACTED_NIK]');
  });

  it('enforces fail-closed auth in production mode and enforces rate limits', async () => {
    resetSandboxRateLimiterForTests();
    const reqNoAuth = new NextRequest('http://localhost/api/approvals');
    expect(() =>
      assertAuthorizedRequest(reqNoAuth, 'sandbox', {
        APP_MODE: 'production',
        AFILIOPS_API_KEY: 'top-secret-key',
      }),
    ).toThrowError();

    const reqWithAuth = new NextRequest('http://localhost/api/approvals', {
      headers: {
        Authorization: 'Bearer top-secret-key',
        'x-authenticated-actor': 'manager@brand.id',
      },
    });
    const principal = assertAuthorizedRequest(reqWithAuth, 'sandbox', {
      APP_MODE: 'production',
      AFILIOPS_API_KEY: 'top-secret-key',
    });
    expect(principal.actorId).toBe('manager@brand.id');

    const envLimit = { NODE_ENV: 'test', ENFORCE_TEST_RATE_LIMIT: '1', RATE_LIMIT_PER_MIN: '2' };
    await enforceRateLimit(reqNoAuth, 'test-scope', undefined, envLimit);
    await enforceRateLimit(reqNoAuth, 'test-scope', undefined, envLimit);
    await expect(
      enforceRateLimit(reqNoAuth, 'test-scope', undefined, envLimit),
    ).rejects.toMatchObject({ statusCode: 429 });
  });

  it('rejects malformed IDR dot groupings and neutralizes leading-space CSV formulas', () => {
    expect(() => parseIdrString('100..000')).toThrow();
    expect(() => parseIdrString('.500')).toThrow();
    expect(() => parseIdrString('10.5000')).toThrow();
    expect(parseIdrString('Rp 1.250.000')).toBe(1_250_000n);

    expect(sanitizeCsvCell('  =SUM(A1:A5)')).toBe("'  =SUM(A1:A5)");
    expect(sanitizeCsvCell('a\rb')).toBe('a b');
  });

  it('prevents duplicate RETURNED shrink & cross-creator hijack and uses authoritative contract BPS', () => {
    const csv = [
      'order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code',
      'ORD-1,@alice,RETURNED,500000,9999,16110',
      'ORD-1,@alice,RETURNED,1000,1000,16110',
      'ORD-2,@alice,COMPLETED,200000,9000,16111',
      'ORD-2,@mallory,COMPLETED,200000,9000,16111',
    ].join('\n');

    const cleaned = parseAndCleanAffiliateCsv(csv);
    expect(cleaned.returnedOrders[0]?.orderAmountIdr).toBe(500_000n);
    expect(cleaned.completedOrders[0]?.creatorHandle).toBe('@alice');
    expect(cleaned.rejectedRows.length).toBeGreaterThanOrEqual(1);

    const calc = calculateDeterministicPayouts({
      campaignId: 'c1',
      creatorId: 'u1',
      creatorHandle: '@alice',
      period: '2026-12',
      baseFeeIdr: 100_000n,
      bonusIdr: 0n,
      commissionBps: 1000,
      cleaned,
      anomalies: [],
      policy: { ...DEFAULT_AUTONOMY_POLICY, requireApprovedPhaseAForPayout: false },
      phaseACleared: false,
    });

    expect(calc.validCommissionIdr).toBe(20_000n);
    expect(calc.returnDeductionIdr).toBe(50_000n);
    expect(calc.requiresHitl).toBe(false);
  });

  it('blocks wildcard/expired brand_exceptions and blocks rolling back pending approvals', async () => {
    const evaluation = evaluateComplianceRules({
      inspection: {
        transcript: 'Putih permanen dalam 3 hari!',
        onScreenTexts: [],
        visualObservations: [],
        analysisEngine: 'sandbox-mock',
        modelId: 'mock',
        inspectedAt: new Date().toISOString(),
        durationMs: 1,
        segments: [
          {
            timestampSec: 4,
            timestampLabel: '00:04',
            channel: 'audio',
            text: 'Putih permanen dalam 3 hari!',
          },
        ],
      },
      rulebook: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      activeExceptions: [
        {
          id: 'wildcard-attempt',
          campaignId: 'c1',
          sourceApprovalId: null,
          ruleCode: '*',
          exceptionPattern: 'putih permanen dalam 3 hari',
          scope: 'CAMPAIGN',
          rationale: 'Attempt wildcard',
          approvedBy: 'attacker',
          isActive: true,
          expiresAt: null,
          revokedAt: null,
          revokedReason: null,
          createdAt: new Date(),
        },
        {
          id: 'expired-exc',
          campaignId: 'c1',
          sourceApprovalId: null,
          ruleCode: 'OVERCLAIM_WHITENING',
          exceptionPattern: 'putih permanen dalam 3 hari',
          scope: 'CAMPAIGN',
          rationale: 'Expired',
          approvedBy: 'manager',
          isActive: true,
          expiresAt: new Date(Date.now() - 10_000),
          revokedAt: null,
          revokedReason: null,
          createdAt: new Date(),
        },
      ],
      policy: DEFAULT_AUTONOMY_POLICY,
    });

    expect(evaluation.autoApproved).toBe(false);
    expect(evaluation.suppressedByExceptionIds).toEqual([]);

    const repos = createInMemoryRepositories();
    const storage = new InMemoryStorageAdapter();
    const inspector = new MockVideoInspectorAdapter();
    const campaign = await repos.campaigns.create({
      slug: 'sec-camp',
      name: 'Sec Camp',
      niche: 'skincare',
      rulebookPreset: 'skincare_anti_overclaim',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
    const creator = await repos.creators.create({
      handle: '@sec.creator',
      displayName: 'Sec Creator',
      platform: 'tiktok_shop',
    });
    const mp4 = createValidMp4Buffer('isom', 64);
    const sub = await uploadSubmission(
      {
        campaignId: campaign.id,
        creatorId: creator.id,
        caption: 'Putih permanen dalam 3 hari!',
        sourceEngine: 'direct_upload',
        parentSubmissionId: null,
        file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'a.mp4', reportedSize: mp4.byteLength },
      },
      { repos, storage },
    );

    const audited = await runFaseACompliance(
      { submissionId: sub.id },
      { repos, storage, videoInspector: inspector },
    );
    const approvalId = audited.approvalRequest!.id;

    await expect(
      rollbackApprovalAction({ approvalId, actorId: 'mgr', reason: 'premature' }, { repos }),
    ).rejects.toMatchObject({ statusCode: 409 });

    await expect(
      processApprovalDecision(
        {
          approvalId,
          decision: 'OVERRIDE_ADD_EXCEPTION',
          decidedBy: 'mgr',
          note: 'Try wildcard',
          exceptionRuleCode: '*',
          exceptionPattern: 'putih permanen dalam 3 hari',
        },
        { repos, storage, videoInspector: inspector },
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

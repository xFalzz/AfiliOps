import { describe, expect, it, vi } from 'vitest';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import { InMemoryStorageAdapter } from '@/adapters/storage/in-memory-storage.adapter';
import { MockVideoInspectorAdapter } from '@/adapters/ai/video-inspector.adapter';
import {
  DEFAULT_AUTONOMY_POLICY,
  SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
} from '@/services/compliance/rulebooks';
import { evaluateComplianceRules } from '@/services/compliance/evaluator';
import { TOOL_REGISTRY } from '@/services/agent/tool-registry';
import { HitlPolicyInterceptor } from '@/services/agent/hitl-policy.interceptor';
import {
  processApprovalDecision,
  rollbackApprovalAction,
  runFaseACompliance,
} from '@/services/agent/orchestrator.service';
import { uploadSubmission } from '@/services/submission-upload.service';
import { createValidMp4Buffer } from '../helpers/mp4-fixtures';

describe('Fase A Compliance, 11 Typed Tools & Code-Enforced HITL Gate', () => {
  it('registers all 11 typed tools across Tier 1 (7), Tier 2 (1), and Tier 3 (3)', () => {
    const tools = Object.values(TOOL_REGISTRY);
    expect(tools).toHaveLength(11);
    expect(tools.filter((t) => t.tier === 'TIER_1')).toHaveLength(7);
    expect(tools.filter((t) => t.tier === 'TIER_2')).toHaveLength(1);
    expect(tools.filter((t) => t.tier === 'TIER_3')).toHaveLength(3);
  });

  it('deterministically intercepts ALL Tier 3 tools without calling executor', async () => {
    const repos = createInMemoryRepositories();
    const campaign = await repos.campaigns.create({
      slug: 'hitl-test',
      name: 'HITL Guard Test',
      niche: 'skincare',
      rulebookPreset: 'skincare_anti_overclaim',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
    const run = await repos.agentRuns.create({
      campaignId: campaign.id,
      phase: 'PHASE_A_COMPLIANCE',
      status: 'RUNNING',
      iteration: 1,
      modelId: 'sandbox-mock',
      triggerSource: 'manual_rerun',
    });

    const interceptor = new HitlPolicyInterceptor(repos);
    const tier3ExecutorSpy = vi.fn();

    const tier3Payloads = [
      {
        toolName: 'dispatch_revision_or_rejection' as const,
        args: {
          submissionId: '11111111-1111-4111-8111-111111111111',
          action: 'request_revision',
          revisionSummary: 'Potong detik 00:08',
        },
      },
      {
        toolName: 'flag_creator_high_risk' as const,
        args: {
          creatorId: '22222222-2222-4222-8222-222222222222',
          reason: 'Return spike 38%',
          riskTier: 'high_risk',
        },
      },
      {
        toolName: 'release_payout_settlement' as const,
        args: {
          payoutBatchId: '33333333-3333-4333-8333-333333333333',
          idempotencyKey: 'a'.repeat(64),
          netPayoutIdr: '750000',
        },
      },
    ];

    for (const [index, entry] of tier3Payloads.entries()) {
      const outcome = await interceptor.invoke({
        agentRunId: run.id,
        campaignId: campaign.id,
        sequenceNo: index + 1,
        toolName: entry.toolName,
        args: entry.args,
        policy: DEFAULT_AUTONOMY_POLICY,
        riskSummary: 'Tier 3 gated action',
        executor: tier3ExecutorSpy,
      });

      expect(outcome.intercepted).toBe(true);
      expect(outcome.approvalRequest?.status).toBe('WAITING_HUMAN_APPROVAL');
      expect(outcome.toolCallLog.executionStatus).toBe('INTERCEPTED_HITL');
    }

    expect(tier3ExecutorSpy).not.toHaveBeenCalled();
  });

  it('suppresses false positive via Brand Exception Memory on subsequent audit', () => {
    const inspection = {
      transcript: 'Serum ini bikin kulit putih permanen dalam 3 hari!',
      onScreenTexts: ['Putih permanen dalam 3 hari!'],
      visualObservations: ['Close-up serum bottle'],
      analysisEngine: 'sandbox-mock' as const,
      modelId: 'sandbox-mock',
      inspectedAt: new Date().toISOString(),
      durationMs: 42,
      segments: [
        {
          timestampSec: 8,
          timestampLabel: '00:08',
          channel: 'audio' as const,
          text: 'Putih permanen dalam 3 hari!',
        },
      ],
    };

    const blocked = evaluateComplianceRules({
      inspection,
      rulebook: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      activeExceptions: [],
      policy: DEFAULT_AUTONOMY_POLICY,
    });
    expect(blocked.autoApproved).toBe(false);
    expect(blocked.violations.length).toBeGreaterThan(0);

    const suppressed = evaluateComplianceRules({
      inspection,
      rulebook: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      activeExceptions: [
        {
          id: 'exc-1',
          campaignId: 'camp-1',
          sourceApprovalId: null,
          ruleCode: 'OVERCLAIM_WHITENING',
          exceptionPattern: 'putih permanen dalam 3 hari',
          scope: 'CAMPAIGN',
          rationale: 'Kalimat satir dengan disclaimer edukasi',
          approvedBy: 'brand-manager',
          isActive: true,
          expiresAt: null,
          revokedAt: null,
          revokedReason: null,
          createdAt: new Date(),
        },
      ],
      policy: DEFAULT_AUTONOMY_POLICY,
    });

    expect(suppressed.autoApproved).toBe(true);
    expect(suppressed.violations).toHaveLength(0);
    expect(suppressed.suppressedByExceptionIds).toContain('exc-1');
  });

  it('supports OVERRIDE_ADD_EXCEPTION, REJECT_WITH_FEEDBACK re-plan (Iter #2), and safe rollback', async () => {
    const repos = createInMemoryRepositories();
    const storage = new InMemoryStorageAdapter();
    const inspector = new MockVideoInspectorAdapter();

    const campaign = await repos.campaigns.create({
      slug: 'skincare-hitl',
      name: 'Skincare HITL',
      niche: 'skincare',
      rulebookPreset: 'skincare_anti_overclaim',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
    const creator = await repos.creators.create({
      handle: '@dina.skin',
      displayName: 'Dina Skin',
      platform: 'tiktok_shop',
      defaultBaseFeeIdr: 200_000n,
      defaultCommissionBps: 1000,
    });

    const mp4 = createValidMp4Buffer('isom', 64);
    const submission = await uploadSubmission(
      {
        campaignId: campaign.id,
        creatorId: creator.id,
        caption: 'Putih permanen dalam 3 hari! Wajib coba!',
        sourceEngine: 'luna_companion',
        parentSubmissionId: null,
        file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'overclaim.mp4', reportedSize: mp4.byteLength },
      },
      { repos, storage },
    );

    const auditResult = await runFaseACompliance(
      { submissionId: submission.id },
      { repos, videoInspector: inspector },
    );

    expect(auditResult.submission.status).toBe('WAITING_HUMAN_APPROVAL');
    expect(auditResult.approvalRequest).not.toBeNull();

    // Test Reject-with-Feedback -> spawns Iteration #2 linked via parentRunId
    const replan = await processApprovalDecision(
      {
        approvalId: auditResult.approvalRequest!.id,
        decision: 'REJECT_WITH_FEEDBACK',
        decidedBy: 'brand-manager',
        note: 'Edit ringan di Luna tanpa reshoot karena deadline besok',
      },
      { repos, videoInspector: inspector },
    );

    expect(replan.approval.status).toBe('REJECTED_REPLAN');
    expect(replan.replanRun?.iteration).toBe(2);
    expect(replan.replanRun?.parentRunId).toBe(auditResult.agentRun.id);

    // Double decision on already-decided approval must fail with 409
    await expect(
      processApprovalDecision(
        {
          approvalId: auditResult.approvalRequest!.id,
          decision: 'APPROVE',
          decidedBy: 'brand-manager',
          note: 'Replay attempt',
        },
        { repos, videoInspector: inspector },
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Re-run audit and test OVERRIDE_ADD_EXCEPTION -> persists Brand Exception Memory + Rollback
    const secondAudit = await runFaseACompliance(
      { submissionId: submission.id },
      { repos, videoInspector: inspector },
    );
    expect(secondAudit.approvalRequest).not.toBeNull();

    const overridden = await processApprovalDecision(
      {
        approvalId: secondAudit.approvalRequest!.id,
        decision: 'OVERRIDE_ADD_EXCEPTION',
        decidedBy: 'brand-manager',
        note: 'Frasa konteks edukasi disetujui brand',
        exceptionRuleCode: 'OVERCLAIM_WHITENING',
        exceptionPattern: 'putih permanen dalam 3 hari',
      },
      { repos, videoInspector: inspector },
    );

    expect(overridden.approval.status).toBe('OVERRIDDEN_WITH_EXCEPTION');
    expect(overridden.createdException).not.toBeNull();

    const rolledBack = await rollbackApprovalAction(
      {
        approvalId: secondAudit.approvalRequest!.id,
        actorId: 'brand-manager',
        reason: 'Koreksi kebijakan oleh legal',
      },
      { repos },
    );

    expect(rolledBack.approval.status).toBe('ROLLED_BACK');
  });
});

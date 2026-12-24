import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getTableName } from 'drizzle-orm';
import {
  agentRuns,
  approvalRequests,
  auditLogs,
  brandExceptions,
  campaigns,
  creators,
  payoutBatches,
  submissions,
  toolCallLogs,
} from '@/db/schema';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import { DEFAULT_AUTONOMY_POLICY, SKINCARE_ANTI_OVERCLAIM_RULEBOOK } from '@/services/compliance/rulebooks';

describe('9-Table Drizzle Schema & Repository Contracts (Task 2)', () => {
  it('defines all 9 core PostgreSQL tables including Luna Companion columns on submissions', () => {
    expect(getTableName(campaigns)).toBe('campaigns');
    expect(getTableName(creators)).toBe('creators');
    expect(getTableName(submissions)).toBe('submissions');
    expect(getTableName(agentRuns)).toBe('agent_runs');
    expect(getTableName(toolCallLogs)).toBe('tool_call_logs');
    expect(getTableName(approvalRequests)).toBe('approval_requests');
    expect(getTableName(brandExceptions)).toBe('brand_exceptions');
    expect(getTableName(payoutBatches)).toBe('payout_batches');
    expect(getTableName(auditLogs)).toBe('audit_logs');

    // Luna Companion Mode 3 columns on submissions
    expect(submissions.sourceEngine.name).toBe('source_engine');
    expect(submissions.parentSubmissionId.name).toBe('parent_submission_id');
    expect(submissions.version.name).toBe('version');
  });

  it('initial SQL migration declares all 9 tables, idempotency locks, and append-only audit_logs trigger', () => {
    const sqlPath = path.resolve(process.cwd(), 'src/db/migrations/0000_initial_schema.sql');
    const migrationSql = readFileSync(sqlPath, 'utf8');

    expect(migrationSql).toContain('CREATE TABLE IF NOT EXISTS "campaigns"');
    expect(migrationSql).toContain('CREATE TABLE IF NOT EXISTS "creators"');
    expect(migrationSql).toContain('CREATE TABLE IF NOT EXISTS "submissions"');
    expect(migrationSql).toContain('"source_engine" varchar(32)');
    expect(migrationSql).toContain('"parent_submission_id" uuid REFERENCES "submissions"');
    expect(migrationSql).toContain('"version" integer NOT NULL DEFAULT 1');
    expect(migrationSql).toContain('uq_payout_batches_idempotency_tuple');
    expect(migrationSql).toContain('trg_audit_logs_no_update_delete');
    expect(migrationSql).toContain('ENABLE ROW LEVEL SECURITY');
  });

  it('enforces payout idempotency lock and append-only audit logs in repository', async () => {
    const repos = createInMemoryRepositories();
    const campaign = await repos.campaigns.create({
      slug: 'skincare-q4',
      name: 'Serum Glow Q4',
      niche: 'skincare',
      rulebookPreset: 'skincare_anti_overclaim',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
    const creator = await repos.creators.create({
      handle: '@nadia.glow',
      displayName: 'Nadia Glow',
      platform: 'tiktok_shop',
      defaultBaseFeeIdr: 200_000n,
      defaultCommissionBps: 1000,
    });

    await repos.payoutBatches.create({
      campaignId: campaign.id,
      creatorId: creator.id,
      period: '2026-12',
      idempotencyKey: 'f'.repeat(64),
      baseFeeIdr: 200_000n,
      grossSalesIdr: 1_000_000n,
      validCommissionIdr: 100_000n,
      bonusIdr: 0n,
      returnDeductionIdr: 0n,
      carryForwardDebtIdr: 0n,
      netPayoutIdr: 300_000n,
      preventedLeakageIdr: 0n,
      commissionBpsApplied: 1000,
      orderStats: {
        totalRawRows: 10,
        validCompletedCount: 10,
        cancelledCount: 0,
        returnedCount: 0,
        duplicateCount: 0,
        rejectedCount: 0,
        returnRateBps: 0,
      },
      anomalies: [],
      phaseACleared: true,
      status: 'AUTO_QUEUE_READY',
    });

    await expect(
      repos.payoutBatches.create({
        campaignId: campaign.id,
        creatorId: creator.id,
        period: '2026-12',
        idempotencyKey: 'e'.repeat(64),
        baseFeeIdr: 200_000n,
        grossSalesIdr: 1_000_000n,
        validCommissionIdr: 100_000n,
        bonusIdr: 0n,
        returnDeductionIdr: 0n,
        carryForwardDebtIdr: 0n,
        netPayoutIdr: 300_000n,
        preventedLeakageIdr: 0n,
        commissionBpsApplied: 1000,
        orderStats: {
          totalRawRows: 10,
          validCompletedCount: 10,
          cancelledCount: 0,
          returnedCount: 0,
          duplicateCount: 0,
          rejectedCount: 0,
          returnRateBps: 0,
        },
        anomalies: [],
        phaseACleared: true,
        status: 'AUTO_QUEUE_READY',
      }),
    ).rejects.toMatchObject({ code: '23505' });

    // AuditLogRepository must be append-only (no update/delete)
    expect('update' in repos.auditLogs).toBe(false);
    expect('delete' in repos.auditLogs).toBe(false);
  });
});

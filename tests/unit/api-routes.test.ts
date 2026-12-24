import { beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import { InMemoryStorageAdapter } from '@/adapters/storage/in-memory-storage.adapter';
import { MockVideoInspectorAdapter } from '@/adapters/ai/video-inspector.adapter';
import { resetContainerForTests, setContainerForTests } from '@/lib/container';
import {
  DEFAULT_AUTONOMY_POLICY,
  SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
} from '@/services/compliance/rulebooks';
import { buildGoldenSandboxCsv } from '@/services/payout/golden-fixtures';
import { GET as getHealth } from '@/app/api/health/route';
import { POST as postUpload } from '@/app/api/submissions/upload/route';
import { GET as getSubmission } from '@/app/api/submissions/[id]/route';
import { GET as getRevisionGuide } from '@/app/api/submissions/[id]/revision-guide/route';
import { POST as postAudit } from '@/app/api/submissions/[id]/audit/route';
import { POST as postReconcile } from '@/app/api/campaigns/[id]/reconcile/route';
import { GET as getPolicy, PATCH as patchPolicy } from '@/app/api/campaigns/[id]/policy/route';
import { GET as getApprovals } from '@/app/api/approvals/route';
import { POST as postDecision } from '@/app/api/approvals/[id]/decision/route';
import { POST as postRollback } from '@/app/api/approvals/[id]/rollback/route';
import { GET as getPayoutBatches } from '@/app/api/payout-batches/route';
import { GET as getPayoutSlip } from '@/app/api/payout-batches/[id]/slip/route';
import { GET as getAuditLogs } from '@/app/api/audit-logs/route';
import { createValidMp4Buffer } from '../helpers/mp4-fixtures';

describe('AfiliOps Backend API Routes Integration', () => {
  let campaignId: string;
  let creatorId: string;

  beforeEach(async () => {
    resetContainerForTests();
    const repos = createInMemoryRepositories();
    const storage = new InMemoryStorageAdapter();
    const videoInspector = new MockVideoInspectorAdapter();

    const campaign = await repos.campaigns.create({
      slug: 'sandbox-skincare',
      name: 'Sandbox Skincare Q4',
      niche: 'skincare',
      rulebookPreset: 'skincare_anti_overclaim',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
    const creator = await repos.creators.create({
      handle: '@nadia.glow',
      displayName: 'Nadia Glow',
      platform: 'tiktok_shop',
      defaultBaseFeeIdr: 150_000n,
      defaultCommissionBps: 1000,
    });

    campaignId = campaign.id;
    creatorId = creator.id;
    setContainerForTests({ repos, storage, videoInspector });
  });

  it('GET /api/health returns 200 OK', async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe('ok');
  });

  it('handles full Fase A flow: upload -> audit -> revision-guide -> HITL decision -> rollback -> audit-logs', async () => {
    const mp4 = createValidMp4Buffer('mp42', 128);
    const form = new FormData();
    form.append('file', new File([Buffer.from(mp4)], 'draft.mp4', { type: 'video/mp4' }));
    form.append('campaignId', campaignId);
    form.append('creatorId', creatorId);
    form.append('caption', 'Putih permanen dalam 3 hari!');
    form.append('sourceEngine', 'luna_companion');

    const uploadReq = new NextRequest('http://localhost/api/submissions/upload', {
      method: 'POST',
      body: form,
    });
    const uploadRes = await postUpload(uploadReq);
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as { data: { id: string; version: number } };
    expect(uploaded.data.version).toBe(1);

    // GET /api/submissions/[id] resolves Location header cleanly
    const detailRes = await getSubmission(
      new NextRequest(`http://localhost/api/submissions/${uploaded.data.id}`),
      { params: Promise.resolve({ id: uploaded.data.id }) },
    );
    expect(detailRes.status).toBe(200);

    // Invalid UUID and missing submission return 400 and 404
    const badIdRes = await getSubmission(
      new NextRequest('http://localhost/api/submissions/not-a-uuid'),
      { params: Promise.resolve({ id: 'not-a-uuid' }) },
    );
    expect(badIdRes.status).toBe(400);

    const missingSubRes = await getSubmission(
      new NextRequest('http://localhost/api/submissions/99999999-9999-4999-8999-999999999999'),
      { params: Promise.resolve({ id: '99999999-9999-4999-8999-999999999999' }) },
    );
    expect(missingSubRes.status).toBe(404);

    // Revision guide before audit returns 409
    const preAuditGuide = await getRevisionGuide(
      new NextRequest(`http://localhost/api/submissions/${uploaded.data.id}/revision-guide`),
      { params: Promise.resolve({ id: uploaded.data.id }) },
    );
    expect(preAuditGuide.status).toBe(409);

    // Run Fase A audit
    const auditRes = await postAudit(
      new NextRequest(`http://localhost/api/submissions/${uploaded.data.id}/audit`, {
        method: 'POST',
      }),
      { params: Promise.resolve({ id: uploaded.data.id }) },
    );
    expect(auditRes.status).toBe(200);

    // Revision guide after audit returns exact Luna contract
    const guideRes = await getRevisionGuide(
      new NextRequest(`http://localhost/api/submissions/${uploaded.data.id}/revision-guide`),
      { params: Promise.resolve({ id: uploaded.data.id }) },
    );
    expect(guideRes.status).toBe(200);
    const guide = (await guideRes.json()) as {
      submissionId: string;
      actionItems: Array<{ timestamp: string }>;
    };
    expect(guide.submissionId).toBe(uploaded.data.id);
    expect(guide.actionItems.length).toBeGreaterThan(0);

    // Approvals queue lists pending item
    const approvalsRes = await getApprovals(
      new NextRequest('http://localhost/api/approvals?status=WAITING_HUMAN_APPROVAL'),
    );
    expect(approvalsRes.status).toBe(200);
    const approvalsBody = (await approvalsRes.json()) as {
      data: Array<{ id: string }>;
    };
    expect(approvalsBody.data.length).toBe(1);
    const approvalId = approvalsBody.data[0]!.id;

    // Approve decision
    const decisionRes = await postDecision(
      new NextRequest(`http://localhost/api/approvals/${approvalId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'APPROVE',
          decidedBy: 'brand-manager',
          note: 'Kirim catatan revisi ke kreator',
        }),
      }),
      { params: Promise.resolve({ id: approvalId }) },
    );
    expect(decisionRes.status).toBe(200);

    // Rollback
    const rollbackRes = await postRollback(
      new NextRequest(`http://localhost/api/approvals/${approvalId}/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorId: 'brand-manager', reason: 'Salah klik' }),
      }),
      { params: Promise.resolve({ id: approvalId }) },
    );
    expect(rollbackRes.status).toBe(200);

    // Audit logs endpoint returns immutable entries
    const logsRes = await getAuditLogs(new NextRequest('http://localhost/api/audit-logs?limit=20'));
    expect(logsRes.status).toBe(200);
    const logsBody = (await logsRes.json()) as { data: unknown[] };
    expect(logsBody.data.length).toBeGreaterThanOrEqual(3);
  });

  it('handles policy slider update and Fase B CSV reconciliation + slip CSV download', async () => {
    const patchRes = await patchPolicy(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/policy`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          minAutoApproveScore: 90,
          maxAutoQueuePayoutIdr: 500_000,
          returnSpikeThresholdBps: 2000,
        }),
      }),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(patchRes.status).toBe(200);

    const getPolRes = await getPolicy(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/policy`),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(getPolRes.status).toBe(200);
    const polBody = (await getPolRes.json()) as { data: { minAutoApproveScore: number } };
    expect(polBody.data.minAutoApproveScore).toBe(90);

    // Reconcile golden sandbox CSV
    const golden = buildGoldenSandboxCsv();
    const recRes = await postReconcile(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period: '2026-12', csvText: golden.csv }),
      }),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(recRes.status).toBe(200);
    const recBody = (await recRes.json()) as {
      data: { totalPreventedLeakageIdr: string; batches: Array<{ id: string }> };
    };
    expect(recBody.data.totalPreventedLeakageIdr).toBe('2450000');
    expect(recBody.data.batches.length).toBeGreaterThan(0);

    const batchesRes = await getPayoutBatches(
      new NextRequest('http://localhost/api/payout-batches'),
    );
    expect(batchesRes.status).toBe(200);

    const firstBatchId = recBody.data.batches[0]!.id;
    const slipRes = await getPayoutSlip(
      new NextRequest(`http://localhost/api/payout-batches/${firstBatchId}/slip`),
      { params: Promise.resolve({ id: firstBatchId }) },
    );
    expect(slipRes.status).toBe(200);
    expect(slipRes.headers.get('content-type')).toContain('text/csv');
    expect(slipRes.headers.get('x-content-type-options')).toBe('nosniff');

    // Multipart CSV reconcile path + bad period rejection
    const csvForm = new FormData();
    csvForm.append('period', '2027-01');
    csvForm.append(
      'file',
      new File(
        ['order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code\nM1,@nadia.glow,COMPLETED,100000,1000,16110'],
        'orders.csv',
        { type: 'text/csv' },
      ),
    );
    const mpRecRes = await postReconcile(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/reconcile`, {
        method: 'POST',
        body: csvForm,
      }),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(mpRecRes.status).toBe(200);

    const badPeriodRes = await postReconcile(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period: 'dec-2026', csvText: 'order_id\n1' }),
      }),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(badPeriodRes.status).toBe(400);

    // Upload route error cases: missing file & invalid content-length
    const missingFileForm = new FormData();
    missingFileForm.append('campaignId', campaignId);
    const missingFileRes = await postUpload(
      new NextRequest('http://localhost/api/submissions/upload', {
        method: 'POST',
        body: missingFileForm,
      }),
    );
    expect(missingFileRes.status).toBe(400);

    const badLengthRes = await postUpload(
      new NextRequest('http://localhost/api/submissions/upload', {
        method: 'POST',
        headers: { 'content-length': '99999999' },
        body: missingFileForm,
      }),
    );
    expect(badLengthRes.status).toBe(400);

    // Policy 404, 400 out-of-range, and full slider fields
    const missingPolicyRes = await getPolicy(
      new NextRequest('http://localhost/api/campaigns/99999999-9999-4999-8999-999999999999/policy'),
      { params: Promise.resolve({ id: '99999999-9999-4999-8999-999999999999' }) },
    );
    expect(missingPolicyRes.status).toBe(404);

    const invalidPolicyRes = await patchPolicy(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/policy`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ minAutoApproveScore: 105 }),
      }),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(invalidPolicyRes.status).toBe(400);

    const fullPolicyRes = await patchPolicy(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/policy`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postalBurstThreshold: 6,
          requireApprovedPhaseAForPayout: false,
          actorId: 'ops-admin',
        }),
      }),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(fullPolicyRes.status).toBe(200);

    // Slip 404 + duplicate-order CSV anomaly detection branch
    const missingSlipRes = await getPayoutSlip(
      new NextRequest('http://localhost/api/payout-batches/99999999-9999-4999-8999-999999999999/slip'),
      { params: Promise.resolve({ id: '99999999-9999-4999-8999-999999999999' }) },
    );
    expect(missingSlipRes.status).toBe(404);

    const dupCsv = [
      'order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code',
      'DUP-1,@nadia.glow,COMPLETED,100000,1000,16110',
      'DUP-1,@nadia.glow,COMPLETED,100000,1000,16110',
    ].join('\n');
    const dupRecRes = await postReconcile(
      new NextRequest(`http://localhost/api/campaigns/${campaignId}/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period: '2027-02', csvText: dupCsv }),
      }),
      { params: Promise.resolve({ id: campaignId }) },
    );
    expect(dupRecRes.status).toBe(200);

    // Decision & rollback invalid JSON / bad body error paths
    const badDecisionRes = await postDecision(
      new NextRequest('http://localhost/api/approvals/99999999-9999-4999-8999-999999999999/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'INVALID' }),
      }),
      { params: Promise.resolve({ id: '99999999-9999-4999-8999-999999999999' }) },
    );
    expect(badDecisionRes.status).toBe(400);

    const badRollbackRes = await postRollback(
      new NextRequest('http://localhost/api/approvals/99999999-9999-4999-8999-999999999999/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorId: '', reason: '' }),
      }),
      { params: Promise.resolve({ id: '99999999-9999-4999-8999-999999999999' }) },
    );
    expect(badRollbackRes.status).toBe(400);
  });
});

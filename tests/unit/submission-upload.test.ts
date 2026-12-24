import { describe, expect, it, vi } from 'vitest';
import { createInMemoryRepositories } from '@/db/repositories/in-memory';
import { InMemoryStorageAdapter } from '@/adapters/storage/in-memory-storage.adapter';
import { uploadSubmission } from '@/services/submission-upload.service';
import { DEFAULT_AUTONOMY_POLICY, SKINCARE_ANTI_OVERCLAIM_RULEBOOK } from '@/services/compliance/rulebooks';
import { createPngBuffer, createValidMp4Buffer } from '../helpers/mp4-fixtures';
import { MAX_VIDEO_BYTES } from '@/lib/constants';

async function setupCampaignAndCreator() {
  const repos = createInMemoryRepositories();
  const storage = new InMemoryStorageAdapter();
  const campaign = await repos.campaigns.create({
    slug: 'serum-launch',
    name: 'Serum Launch',
    niche: 'skincare',
    rulebookPreset: 'skincare_anti_overclaim',
    rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
    autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
  });
  const creator = await repos.creators.create({
    handle: '@ayu.beauty',
    displayName: 'Ayu Beauty',
    platform: 'tiktok_shop',
    defaultBaseFeeIdr: 150_000n,
    defaultCommissionBps: 1000,
  });
  return { repos, storage, campaign, creator };
}

describe('POST /api/submissions/upload Service (Task 3 & Task 5)', () => {
  it('creates version 1 submission with traversal-safe storage path and audit log', async () => {
    const { repos, storage, campaign, creator } = await setupCampaignAndCreator();
    const mp4 = createValidMp4Buffer('isom', 128);

    const created = await uploadSubmission(
      {
        campaignId: campaign.id,
        creatorId: creator.id,
        caption: 'Review serum harian #skincare',
        sourceEngine: 'direct_upload',
        parentSubmissionId: null,
        file: {
          bytes: mp4,
          mimeType: 'video/mp4',
          fileName: '../../etc/passwd.mp4',
          reportedSize: mp4.byteLength,
        },
      },
      { repos, storage },
    );

    expect(created.version).toBe(1);
    expect(created.sourceEngine).toBe('direct_upload');
    expect(created.parentSubmissionId).toBeNull();
    expect(created.storagePath).toBe(`${campaign.id}/${created.id}.mp4`);
    expect(storage.has(created.storagePath)).toBe(true);

    const logs = await repos.auditLogs.findByEntity('submission', created.id);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.eventType).toBe('submission.uploaded');
  });

  it('auto-increments version when parentSubmissionId is provided (Luna Revision v2 -> v3)', async () => {
    const { repos, storage, campaign, creator } = await setupCampaignAndCreator();
    const mp4 = createValidMp4Buffer('mp42', 64);

    const v1 = await uploadSubmission(
      {
        campaignId: campaign.id,
        creatorId: creator.id,
        caption: 'Draft v1',
        sourceEngine: 'direct_upload',
        parentSubmissionId: null,
        file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'v1.mp4', reportedSize: mp4.byteLength },
      },
      { repos, storage },
    );

    const v2 = await uploadSubmission(
      {
        campaignId: campaign.id,
        creatorId: creator.id,
        caption: 'Revisi v2 dari Luna',
        sourceEngine: 'luna_companion',
        parentSubmissionId: v1.id,
        file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'v2.mp4', reportedSize: mp4.byteLength },
      },
      { repos, storage },
    );

    const v3 = await uploadSubmission(
      {
        campaignId: campaign.id,
        creatorId: creator.id,
        caption: 'Revisi v3 dari Luna',
        sourceEngine: 'luna_companion',
        parentSubmissionId: v2.id,
        file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'v3.mp4', reportedSize: mp4.byteLength },
      },
      { repos, storage },
    );

    expect(v1.version).toBe(1);
    expect(v2.version).toBe(2);
    expect(v2.sourceEngine).toBe('luna_companion');
    expect(v2.parentSubmissionId).toBe(v1.id);
    expect(v3.version).toBe(3);
  });

  it('rejects files > 12 MB and spoofed non-MP4 with 400 ApiError', async () => {
    const { repos, storage, campaign, creator } = await setupCampaignAndCreator();
    const mp4 = createValidMp4Buffer('isom', 16);
    const png = createPngBuffer();

    await expect(
      uploadSubmission(
        {
          campaignId: campaign.id,
          creatorId: creator.id,
          caption: 'Oversized',
          sourceEngine: 'direct_upload',
          parentSubmissionId: null,
          file: {
            bytes: mp4,
            mimeType: 'video/mp4',
            fileName: 'big.mp4',
            reportedSize: MAX_VIDEO_BYTES + 1,
          },
        },
        { repos, storage },
      ),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      uploadSubmission(
        {
          campaignId: campaign.id,
          creatorId: creator.id,
          caption: 'Spoofed PNG',
          sourceEngine: 'direct_upload',
          parentSubmissionId: null,
          file: {
            bytes: png,
            mimeType: 'video/mp4',
            fileName: 'fake.mp4',
            reportedSize: png.byteLength,
          },
        },
        { repos, storage },
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejects cross-campaign parentSubmissionId with 409 Conflict', async () => {
    const { repos, storage, campaign, creator } = await setupCampaignAndCreator();
    const otherCampaign = await repos.campaigns.create({
      slug: 'other-campaign',
      name: 'Other Campaign',
      niche: 'fnb_health',
      rulebookPreset: 'fnb_health',
      rulebookConfig: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
      autonomyPolicy: DEFAULT_AUTONOMY_POLICY,
    });
    const mp4 = createValidMp4Buffer('isom', 16);

    const v1 = await uploadSubmission(
      {
        campaignId: campaign.id,
        creatorId: creator.id,
        caption: 'v1',
        sourceEngine: 'direct_upload',
        parentSubmissionId: null,
        file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'v1.mp4', reportedSize: mp4.byteLength },
      },
      { repos, storage },
    );

    await expect(
      uploadSubmission(
        {
          campaignId: otherCampaign.id,
          creatorId: creator.id,
          caption: 'cross-campaign attempt',
          sourceEngine: 'luna_companion',
          parentSubmissionId: v1.id,
          file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'v2.mp4', reportedSize: mp4.byteLength },
        },
        { repos, storage },
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('performs compensating storage delete when DB persistence fails', async () => {
    const { repos, storage, campaign, creator } = await setupCampaignAndCreator();
    const mp4 = createValidMp4Buffer('isom', 32);
    const removeSpy = vi.spyOn(storage, 'remove');
    vi.spyOn(repos.submissions, 'create').mockRejectedValueOnce(new Error('DB write failure'));

    await expect(
      uploadSubmission(
        {
          campaignId: campaign.id,
          creatorId: creator.id,
          caption: 'Should rollback blob',
          sourceEngine: 'direct_upload',
          parentSubmissionId: null,
          file: { bytes: mp4, mimeType: 'video/mp4', fileName: 'rb.mp4', reportedSize: mp4.byteLength },
        },
        { repos, storage },
      ),
    ).rejects.toThrow('DB write failure');

    expect(removeSpy).toHaveBeenCalledTimes(1);
    expect(storage.size()).toBe(0);
  });
});

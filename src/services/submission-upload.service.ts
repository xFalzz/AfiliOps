import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { SourceEngine, SubmissionRecord } from '@/db/schema';
import type { RepositoryBundle } from '@/db/repositories/interfaces';
import type { StorageAdapter } from '@/adapters/storage/storage.adapter';
import { DEFAULT_STORAGE_BUCKET, MAX_CAPTION_LENGTH } from '@/lib/constants';
import { ApiError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { validateMp4Upload, type Mp4ValidationInput } from '@/lib/security/mp4-validator';

export const uploadMetadataSchema = z.object({
  campaignId: z.string().uuid('campaignId wajib UUID yang valid'),
  creatorId: z.string().uuid('creatorId wajib UUID yang valid'),
  caption: z.string().trim().max(MAX_CAPTION_LENGTH, 'Caption melebihi 2200 karakter').default(''),
  sourceEngine: z.enum(['direct_upload', 'luna_companion']).default('direct_upload'),
  parentSubmissionId: z
    .union([z.string().uuid('parentSubmissionId wajib UUID yang valid'), z.null()])
    .default(null),
});

export interface UploadSubmissionInput {
  readonly campaignId: string;
  readonly creatorId: string;
  readonly caption: string;
  readonly sourceEngine: SourceEngine | string;
  readonly parentSubmissionId: string | null;
  readonly file: Mp4ValidationInput;
  readonly bucket?: string;
}

export interface UploadSubmissionDeps {
  readonly repos: RepositoryBundle;
  readonly storage: StorageAdapter;
}

export async function uploadSubmission(
  rawInput: UploadSubmissionInput,
  deps: UploadSubmissionDeps,
): Promise<SubmissionRecord> {
  const metadata = uploadMetadataSchema.parse({
    campaignId: rawInput.campaignId,
    creatorId: rawInput.creatorId,
    caption: rawInput.caption,
    sourceEngine: rawInput.sourceEngine,
    parentSubmissionId: rawInput.parentSubmissionId,
  });

  const validatedFile = validateMp4Upload(rawInput.file);
  if (!validatedFile.ok) {
    throw new ApiError(400, validatedFile.error.code, validatedFile.error.message);
  }

  const [campaign, creator] = await Promise.all([
    deps.repos.campaigns.findById(metadata.campaignId),
    deps.repos.creators.findById(metadata.creatorId),
  ]);

  if (!campaign) {
    throw new ApiError(404, 'campaign_not_found', 'Kampanye tidak ditemukan.');
  }
  if (campaign.status !== 'active') {
    throw new ApiError(409, 'campaign_inactive', 'Kampanye tidak dalam status aktif.');
  }
  if (!creator) {
    throw new ApiError(404, 'creator_not_found', 'Kreator tidak ditemukan.');
  }

  let nextVersion = 1;
  if (metadata.parentSubmissionId !== null) {
    const parent = await deps.repos.submissions.findById(metadata.parentSubmissionId);
    if (!parent) {
      throw new ApiError(404, 'parent_submission_not_found', 'Submission induk tidak ditemukan.');
    }
    if (parent.campaignId !== metadata.campaignId || parent.creatorId !== metadata.creatorId) {
      throw new ApiError(
        409,
        'parent_submission_mismatch',
        'Submission induk berasal dari kampanye atau kreator berbeda.',
      );
    }
    const maxVersion = await deps.repos.submissions.getMaxLineageVersion(parent.id);
    nextVersion = Math.max(parent.version, maxVersion) + 1;
  }

  const submissionId = randomUUID();
  const bucket = rawInput.bucket ?? DEFAULT_STORAGE_BUCKET;
  const storagePath = `${metadata.campaignId}/${submissionId}.mp4`;

  await deps.storage.upload({
    bucket,
    path: storagePath,
    bytes: rawInput.file.bytes,
    contentType: 'video/mp4',
  });

  let created: SubmissionRecord;
  try {
    created = await deps.repos.submissions.create({
      id: submissionId,
      campaignId: metadata.campaignId,
      creatorId: metadata.creatorId,
      sourceEngine: metadata.sourceEngine,
      parentSubmissionId: metadata.parentSubmissionId,
      version: nextVersion,
      caption: metadata.caption,
      storageBucket: bucket,
      storagePath,
      fileSha256: validatedFile.value.sha256,
      mimeType: validatedFile.value.mimeType,
      fileSizeBytes: validatedFile.value.sizeBytes,
      status: 'PENDING_AUDIT',
    });
  } catch (error) {
    try {
      await deps.storage.remove(bucket, storagePath);
    } catch (cleanupError) {
      logger.error('Failed compensating storage cleanup after submission create error', cleanupError, {
        bucket,
        storagePath,
      });
    }
    throw error;
  }

  await deps.repos.auditLogs.append({
    campaignId: metadata.campaignId,
    actorType: 'SYSTEM',
    actorId: 'submission-upload-service',
    eventType: 'submission.uploaded',
    entityType: 'submission',
    entityId: created.id,
    payloadAfter: {
      version: created.version,
      sourceEngine: created.sourceEngine,
      parentSubmissionId: created.parentSubmissionId,
      fileSizeBytes: created.fileSizeBytes,
    },
  });

  return created;
}

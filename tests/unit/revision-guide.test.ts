import { describe, expect, it } from 'vitest';
import type { SubmissionRecord } from '@/db/schema';
import {
  buildRevisionGuide,
  computeSuggestedCutRange,
  recommendLunaTool,
} from '@/services/revision-guide.service';

function makeSubmission(overrides: Partial<SubmissionRecord> = {}): SubmissionRecord {
  const now = new Date();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    campaignId: '22222222-2222-4222-8222-222222222222',
    creatorId: '33333333-3333-4333-8333-333333333333',
    sourceEngine: 'luna_companion',
    parentSubmissionId: null,
    version: 1,
    caption: 'Serum pencerah harian',
    storageBucket: 'submissions',
    storagePath: '22222222-2222-4222-8222-222222222222/11111111-1111-4111-8111-111111111111.mp4',
    fileSha256: 'a'.repeat(64),
    mimeType: 'video/mp4',
    fileSizeBytes: 1024,
    durationSec: 15,
    status: 'NEEDS_REVISION',
    complianceScore: 42,
    violations: [
      {
        id: 'vio-1',
        timestampSec: 8,
        timestampLabel: '00:08',
        severity: 'CRITICAL',
        category: 'overclaim',
        ruleCode: 'OVERCLAIM_PERMANENT_WHITENING',
        violationQuote: 'Putih permanen dalam 3 hari!',
        reason: 'Klaim hasil permanen dalam waktu singkat melanggar aturan anti-overclaim.',
        channel: 'audio',
        safeSubtitleReplacement:
          'Membantu mencerahkan kulit secara bertahap dengan pemakaian rutin.',
      },
    ],
    inspectionArtifact: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Luna Companion Mode — Revision Guide Mapper (Task 4 & Task 5)', () => {
  it('maps dummy overclaim violation at 00:08 to exact Luna Studio actionItems contract', () => {
    const submission = makeSubmission();
    const guide = buildRevisionGuide(submission, 'http://127.0.0.1:8000');

    expect(guide).toEqual({
      submissionId: submission.id,
      status: 'NEEDS_REVISION',
      lunaStudioUrl: 'http://127.0.0.1:8000',
      summary:
        'Ditemukan 1 pelanggaran overclaim. Lakukan edit ringan di Luna Studio tanpa perlu reshoot.',
      actionItems: [
        {
          timestamp: '00:08',
          suggestedCutRange: '00:07 - 00:10',
          severity: 'CRITICAL',
          violationQuote: 'Putih permanen dalam 3 hari!',
          lunaToolRecommendation: 'Full Video Studio / Manual Video Trimmer',
          safeSubtitleReplacement:
            'Membantu mencerahkan kulit secara bertahap dengan pemakaian rutin.',
        },
      ],
    });
  });

  it('clamps suggestedCutRange at 00:00 and clip duration boundary', () => {
    expect(computeSuggestedCutRange(0, 15)).toBe('00:00 - 00:02');
    expect(computeSuggestedCutRange(14, 15)).toBe('00:13 - 00:15');
    expect(computeSuggestedCutRange(8, null)).toBe('00:07 - 00:10');
  });

  it('maps different violation categories to matching Luna tools', () => {
    expect(recommendLunaTool('overclaim')).toBe('Full Video Studio / Manual Video Trimmer');
    expect(recommendLunaTool('subtitle_mismatch')).toBe('Subtitle Editor');
    expect(recommendLunaTool('hook_pacing')).toBe('AI Clipper / Manual Video Trimmer');
    expect(recommendLunaTool('disclosure_missing')).toBe('Full Video Studio / Subtitle Editor');
  });

  it('returns empty actionItems and null lunaStudioUrl when compliant in cloud-sandbox', () => {
    const compliant = makeSubmission({
      status: 'APPROVED_TO_PUBLISH',
      complianceScore: 96,
      violations: [],
    });

    const guide = buildRevisionGuide(compliant, null);

    expect(guide.lunaStudioUrl).toBeNull();
    expect(guide.status).toBe('APPROVED_TO_PUBLISH');
    expect(guide.actionItems).toEqual([]);
    expect(guide.summary).toContain('Tidak ada pelanggaran');
  });
});

import type {
  SubmissionRecord,
  SubmissionStatus,
  SubmissionViolation,
  ViolationCategory,
  ViolationSeverity,
} from '@/db/schema';

export interface LunaRevisionActionItem {
  readonly timestamp: string;
  readonly suggestedCutRange: string;
  readonly severity: ViolationSeverity;
  readonly violationQuote: string;
  readonly lunaToolRecommendation: string;
  readonly safeSubtitleReplacement: string;
}

export interface RevisionGuideResponse {
  readonly submissionId: string;
  readonly status: SubmissionStatus;
  readonly lunaStudioUrl: string | null;
  readonly summary: string;
  readonly actionItems: readonly LunaRevisionActionItem[];
}

const TOOL_MAP: Readonly<Record<ViolationCategory, string>> = {
  overclaim: 'Full Video Studio / Manual Video Trimmer',
  prohibited_claim: 'Full Video Studio / Manual Video Trimmer',
  unverified_effect: 'Full Video Studio / Manual Video Trimmer',
  subtitle_mismatch: 'Subtitle Editor',
  text_overlay: 'Subtitle Editor',
  hook_pacing: 'AI Clipper / Manual Video Trimmer',
  clip_length: 'AI Clipper / Manual Video Trimmer',
  audio_claim: 'Full Video Studio / Subtitle Editor',
  disclosure_missing: 'Full Video Studio / Subtitle Editor',
};

export function formatSecondsToTimestamp(totalSec: number): string {
  const safeSec = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeSuggestedCutRange(
  timestampSec: number,
  durationSec: number | null,
): string {
  const start = Math.max(0, Math.floor(timestampSec) - 1);
  const rawEnd = Math.floor(timestampSec) + 2;
  const end = durationSec !== null && durationSec > 0 ? Math.min(durationSec, rawEnd) : rawEnd;
  return `${formatSecondsToTimestamp(start)} - ${formatSecondsToTimestamp(Math.max(start, end))}`;
}

export function recommendLunaTool(category: ViolationCategory): string {
  return TOOL_MAP[category] ?? 'Full Video Studio / Manual Video Trimmer';
}

function mapViolationToActionItem(
  violation: SubmissionViolation,
  durationSec: number | null,
): LunaRevisionActionItem {
  return {
    timestamp: violation.timestampLabel || formatSecondsToTimestamp(violation.timestampSec),
    suggestedCutRange:
      violation.suggestedCutRange ??
      computeSuggestedCutRange(violation.timestampSec, durationSec),
    severity: violation.severity,
    violationQuote: violation.violationQuote,
    lunaToolRecommendation:
      violation.lunaToolHint ?? recommendLunaTool(violation.category),
    safeSubtitleReplacement: violation.safeSubtitleReplacement,
  };
}

function buildSummary(violations: readonly SubmissionViolation[]): string {
  if (violations.length === 0) {
    return 'Tidak ada pelanggaran ditemukan. Video siap dipublikasikan.';
  }
  const hasOverclaim = violations.some(
    (v) => v.category === 'overclaim' || v.category === 'prohibited_claim',
  );
  const label = hasOverclaim ? 'pelanggaran overclaim' : 'pelanggaran kepatuhan';
  return `Ditemukan ${violations.length} ${label}. Lakukan edit ringan di Luna Studio tanpa perlu reshoot.`;
}

export function buildRevisionGuide(
  submission: SubmissionRecord,
  lunaStudioUrl: string | null,
): RevisionGuideResponse {
  const actionItems = submission.violations.map((violation) =>
    mapViolationToActionItem(violation, submission.durationSec),
  );

  return {
    submissionId: submission.id,
    status: submission.status,
    lunaStudioUrl,
    summary: buildSummary(submission.violations),
    actionItems,
  };
}

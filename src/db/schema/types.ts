export type ViolationSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export type ViolationCategory =
  | 'overclaim'
  | 'prohibited_claim'
  | 'unverified_effect'
  | 'subtitle_mismatch'
  | 'text_overlay'
  | 'hook_pacing'
  | 'clip_length'
  | 'audio_claim'
  | 'disclosure_missing';

export interface RulebookRule {
  readonly code: string;
  readonly label: string;
  readonly category: ViolationCategory;
  readonly severity: ViolationSeverity;
  readonly forbiddenPatterns: readonly string[];
  readonly safeAlternativeHint: string;
}

export interface RulebookConfig {
  readonly presetName: string;
  readonly forbiddenClaims: readonly string[];
  readonly requiredDisclosures: readonly string[];
  readonly toneGuidelines: readonly string[];
  readonly maxDurationSec: number;
  readonly rules: readonly RulebookRule[];
}

export interface AutonomyPolicy {
  readonly minAutoApproveScore: number;
  readonly maxAutoQueuePayoutIdr: number;
  readonly returnSpikeThresholdBps: number;
  readonly postalBurstThreshold: number;
  readonly requireApprovedPhaseAForPayout: boolean;
}

export interface CreatorPerformanceSummary {
  readonly totalSubmissions: number;
  readonly approvedCount: number;
  readonly revisionCount: number;
  readonly avgComplianceScore: number | null;
  readonly historicalReturnRateBps: number;
  readonly lastAuditedAt: string | null;
}

export interface SubmissionViolation {
  readonly id: string;
  readonly timestampSec: number;
  readonly timestampLabel: string;
  readonly suggestedCutRange?: string;
  readonly severity: ViolationSeverity;
  readonly category: ViolationCategory;
  readonly ruleCode: string;
  readonly violationQuote: string;
  readonly reason: string;
  readonly channel: 'audio' | 'visual' | 'on_screen_text' | 'caption';
  readonly safeSubtitleReplacement: string;
  readonly lunaToolHint?: string;
}

export interface InspectionArtifact {
  readonly transcript: string;
  readonly onScreenTexts: readonly string[];
  readonly visualObservations: readonly string[];
  readonly analysisEngine: 'gemini' | 'sandbox-mock';
  readonly modelId: string;
  readonly inspectedAt: string;
  readonly durationMs: number;
}

export interface PayoutOrderStats {
  readonly totalRawRows: number;
  readonly validCompletedCount: number;
  readonly cancelledCount: number;
  readonly returnedCount: number;
  readonly duplicateCount: number;
  readonly rejectedCount: number;
  readonly returnRateBps: number;
}

export type PayoutAnomalyCode =
  | 'RETURN_SPIKE'
  | 'POSTAL_BURST'
  | 'PHASE_A_NOT_APPROVED'
  | 'DUPLICATE_ORDER_ATTEMPT';

export interface PayoutAnomaly {
  readonly code: PayoutAnomalyCode;
  readonly severity: 'CRITICAL' | 'WARNING';
  readonly message: string;
  readonly evidence: Readonly<Record<string, string | number | boolean>>;
}

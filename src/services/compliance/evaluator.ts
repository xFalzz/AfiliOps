import type {
  AutonomyPolicy,
  BrandExceptionRecord,
  CutFixDirective,
  CutFixOperation,
  InspectionArtifact,
  SubmissionRecord,
  SubmissionViolation,
} from "@/db/types";
import type { RulebookConfig } from "./rulebooks";

export interface SemanticFindingInput {
  readonly timestampSec: number;
  readonly ruleCode: string;
  readonly severity: "CRITICAL" | "WARNING" | "INFO";
  readonly quote: string;
  readonly reason: string;
  readonly safeReplacement: string;
  readonly channel: "audio" | "visual" | "on_screen_text" | "caption";
}

export interface ComplianceEvaluationInput {
  readonly inspection: InspectionArtifact;
  readonly caption: string;
  readonly rulebook: RulebookConfig;
  readonly activeExceptions: readonly BrandExceptionRecord[];
  readonly policy: AutonomyPolicy;
  readonly durationSec: number;
  readonly semanticFindings?: readonly SemanticFindingInput[];
}

export interface ComplianceEvaluationResult {
  readonly score: number;
  readonly violations: readonly SubmissionViolation[];
  readonly suppressedByExceptionIds: readonly string[];
  readonly autoApproved: boolean;
  readonly requiresHitl: boolean;
}

const PENALTY_BY_SEVERITY = {
  CRITICAL: 45,
  WARNING: 18,
  INFO: 6,
} as const;

const MIN_EXCEPTION_PATTERN_LEN = 6;

export function formatSecondsToTimestamp(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function computeSuggestedCutRange(timestampSec: number, durationSec: number): string {
  const start = Math.max(0, Math.floor(timestampSec) - 1);
  const end = Math.min(Math.max(start, durationSec), Math.floor(timestampSec) + 2);
  return `${formatSecondsToTimestamp(start)} - ${formatSecondsToTimestamp(end)}`;
}

export function recommendLunaTool(category: string): string {
  if (category === "overclaim" || category === "prohibited_claim") {
    return "Full Video Studio / Manual Video Trimmer";
  }
  if (category === "unverified_effect" || category === "disclosure_missing") {
    return "Subtitle Editor";
  }
  return "AI Clipper / Full Video Studio";
}

function findMatchingException(
  ruleCode: string,
  textLower: string,
  exceptions: readonly BrandExceptionRecord[],
): BrandExceptionRecord | undefined {
  return exceptions.find((exc) => {
    if (!exc.isActive) return false;
    const ruleMatches = exc.ruleCode === ruleCode || exc.ruleCode === "ANY";
    if (!ruleMatches) return false;
    const pat = exc.exceptionPattern.trim().toLowerCase();
    if (pat.length < MIN_EXCEPTION_PATTERN_LEN) return false;
    return textLower.includes(pat);
  });
}

/**
 * Hybrid Compliance Evaluator:
 * 1) Deterministic exact forbidden patterns
 * 2) Semantic paraphrase / Indonesian slang regex + live Gemini semantic findings
 * 3) Mandatory brief checklist (promo code & disclosure)
 * 4) Brand Exception Memory suppression
 */
export function evaluateComplianceRules(
  input: ComplianceEvaluationInput,
): ComplianceEvaluationResult {
  const violations: SubmissionViolation[] = [];
  const suppressedSet = new Set<string>();
  const dedupeKeys = new Set<string>();

  const segments =
    input.inspection.segments.length > 0
      ? input.inspection.segments
      : [
          {
            timestampSec: 0,
            timestampLabel: "00:00",
            channel: "caption" as const,
            text: input.caption,
          },
        ];

  for (const seg of segments) {
    const textLower = seg.text.toLowerCase();

    for (const rule of input.rulebook.rules) {
      const exactMatch = rule.forbiddenPatterns.find((p) => textLower.includes(p.toLowerCase()));
      const semanticMatch = !exactMatch
        ? rule.semanticRegexes.find((rx) => rx.test(seg.text))
        : undefined;

      if (!exactMatch && !semanticMatch) continue;

      const exception = findMatchingException(rule.code, textLower, input.activeExceptions);
      if (exception) {
        suppressedSet.add(exception.id);
        continue;
      }

      const key = `${rule.code}@${seg.timestampSec}`;
      if (dedupeKeys.has(key)) continue;
      dedupeKeys.add(key);

      violations.push({
        id: `vio-${violations.length + 1}-${rule.code.toLowerCase()}`,
        timestampSec: seg.timestampSec,
        timestampLabel: seg.timestampLabel || formatSecondsToTimestamp(seg.timestampSec),
        suggestedCutRange: computeSuggestedCutRange(seg.timestampSec, input.durationSec),
        severity: rule.severity,
        category: rule.category,
        ruleCode: rule.code,
        violationQuote: seg.text,
        reason: exactMatch
          ? `${rule.label} (frasa terlarang: "${exactMatch}").`
          : `${rule.label} (terdeteksi parafrase/bahasa gaul oleh analisis semantik).`,
        detectionSource: exactMatch ? "deterministic_rulebook" : "semantic_ai",
        channel: seg.channel,
        safeSubtitleReplacement: rule.safeAlternativeHint,
        lunaToolHint: recommendLunaTool(rule.category),
      });
    }
  }

  // Merge live Gemini semantic findings (if provided by Interactions API)
  for (const sf of input.semanticFindings ?? []) {
    const textLower = sf.quote.toLowerCase();
    const exception = findMatchingException(sf.ruleCode, textLower, input.activeExceptions);
    if (exception) {
      suppressedSet.add(exception.id);
      continue;
    }
    const key = `${sf.ruleCode}@${sf.timestampSec}`;
    if (dedupeKeys.has(key)) continue;
    dedupeKeys.add(key);

    violations.push({
      id: `vio-${violations.length + 1}-sem`,
      timestampSec: sf.timestampSec,
      timestampLabel: formatSecondsToTimestamp(sf.timestampSec),
      suggestedCutRange: computeSuggestedCutRange(sf.timestampSec, input.durationSec),
      severity: sf.severity,
      category: sf.severity === "CRITICAL" ? "overclaim" : "unverified_effect",
      ruleCode: sf.ruleCode,
      violationQuote: sf.quote,
      reason: sf.reason,
      detectionSource: "semantic_ai",
      channel: sf.channel,
      safeSubtitleReplacement: sf.safeReplacement,
      lunaToolHint: recommendLunaTool(sf.severity === "CRITICAL" ? "overclaim" : "unverified_effect"),
    });
  }

  // Mandatory checklist evaluation across combined transcript + on-screen texts + caption
  const fullCorpus = [
    input.inspection.transcript,
    ...input.inspection.onScreenTexts,
    input.caption,
  ]
    .join(" ")
    .toLowerCase();

  for (const check of input.rulebook.mandatoryChecks) {
    const present = check.requiredTokens.some((tok) => fullCorpus.includes(tok.toLowerCase()));
    if (!present) {
      const checkSec = Math.max(0, input.durationSec - 1);
      violations.push({
        id: `vio-${violations.length + 1}-${check.code.toLowerCase()}`,
        timestampSec: checkSec,
        timestampLabel: formatSecondsToTimestamp(checkSec),
        suggestedCutRange: computeSuggestedCutRange(checkSec, input.durationSec),
        severity: check.severity,
        category: "disclosure_missing",
        ruleCode: check.code,
        violationQuote: check.label,
        reason: `${check.label}.`,
        detectionSource: "mandatory_checklist",
        channel: "caption",
        safeSubtitleReplacement: check.fixHint,
        lunaToolHint: "Subtitle Editor",
      });
    }
  }

  const totalPenalty = violations.reduce((sum, v) => sum + PENALTY_BY_SEVERITY[v.severity], 0);
  const score = Math.max(0, 100 - totalPenalty);
  const hasCritical = violations.some((v) => v.severity === "CRITICAL");
  const autoApproved = !hasCritical && score >= input.policy.minAutoApproveScore;

  return {
    score,
    violations,
    suppressedByExceptionIds: Array.from(suppressedSet),
    autoApproved,
    requiresHitl: !autoApproved,
  };
}

/**
 * Build Luna Companion revision guide & structured CutFixDirective JSON.
 */
export function buildRevisionGuideAndDirective(
  submission: SubmissionRecord,
  runId: string,
  lunaStudioUrl: string | null,
  approvedByHuman = false,
): {
  readonly summary: string;
  readonly actionItems: readonly {
    readonly timestamp: string;
    readonly suggestedCutRange: string;
    readonly severity: string;
    readonly violationQuote: string;
    readonly lunaToolRecommendation: string;
    readonly safeSubtitleReplacement: string;
  }[];
  readonly cutFixDirective: CutFixDirective;
} {
  const operations: CutFixOperation[] = [];
  const actionItems = submission.violations.map((v) => {
    const startSec = Math.max(0, v.timestampSec - 1);
    const endSec = Math.min(submission.durationSec, v.timestampSec + 2);

    if (v.severity === "CRITICAL") {
      operations.push({
        op: "MUTE_AUDIO_RANGE",
        startSec,
        endSec,
        reason: `Hapus/bisukan klaim berisiko (${v.ruleCode}) pada ${v.timestampLabel}`,
      });
      operations.push({
        op: "ADD_OVERLAY_CAPTION",
        startSec,
        endSec: Math.min(submission.durationSec, endSec + 1),
        reason: "Tambahkan subtitle pengganti aman sesuai panduan",
        replacementText: v.safeSubtitleReplacement,
      });
    } else if (v.channel === "caption") {
      operations.push({
        op: "UPDATE_CAPTION",
        startSec,
        endSec,
        reason: v.reason,
        replacementText: v.safeSubtitleReplacement,
      });
    } else {
      operations.push({
        op: "ADD_OVERLAY_CAPTION",
        startSec,
        endSec,
        reason: v.reason,
        replacementText: v.safeSubtitleReplacement,
      });
    }

    return {
      timestamp: v.timestampLabel,
      suggestedCutRange: v.suggestedCutRange,
      severity: v.severity,
      violationQuote: v.violationQuote,
      lunaToolRecommendation: v.lunaToolHint,
      safeSubtitleReplacement: v.safeSubtitleReplacement,
    };
  });

  const summary =
    submission.violations.length === 0
      ? "Tidak ada pelanggaran ditemukan. Konten siap dipublikasikan."
      : `Ditemukan ${submission.violations.length} temuan kepatuhan. Lakukan edit ringan di Luna Studio sesuai rentang waktu tanpa perlu reshoot total.`;

  return {
    summary,
    actionItems,
    cutFixDirective: {
      directiveId: `fix_${runId.slice(0, 8)}`,
      sourceRunId: runId,
      approvedByHuman,
      lunaStudioUrl,
      operations,
    },
  };
}

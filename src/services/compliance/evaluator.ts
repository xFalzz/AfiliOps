import type {
  AutonomyPolicy,
  BrandExceptionRecord,
  RulebookConfig,
  SubmissionViolation,
} from '@/db/schema';
import type { VideoInspectionResult } from '@/adapters/ai/video-inspector.adapter';
import { computeSuggestedCutRange, recommendLunaTool } from '@/services/revision-guide.service';

export interface ComplianceEvaluationInput {
  readonly inspection: VideoInspectionResult;
  readonly rulebook: RulebookConfig;
  readonly activeExceptions: readonly BrandExceptionRecord[];
  readonly policy: AutonomyPolicy;
  readonly durationSec?: number | null;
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
  WARNING: 15,
  INFO: 5,
} as const;

const MIN_EXCEPTION_PATTERN_LENGTH = 8;

function findMatchingException(
  ruleCode: string,
  textLower: string,
  exceptions: readonly BrandExceptionRecord[],
  nowMs: number,
): BrandExceptionRecord | undefined {
  return exceptions.find((exc) => {
    if (!exc.isActive) return false;
    if (exc.expiresAt !== null && exc.expiresAt.getTime() <= nowMs) return false;
    if (exc.ruleCode !== ruleCode) return false;
    const normalizedPattern = exc.exceptionPattern.trim().toLowerCase();
    if (normalizedPattern.length < MIN_EXCEPTION_PATTERN_LENGTH) return false;
    return textLower.includes(normalizedPattern);
  });
}

export function evaluateComplianceRules(
  input: ComplianceEvaluationInput,
): ComplianceEvaluationResult {
  const violations: SubmissionViolation[] = [];
  const suppressedSet = new Set<string>();
  const seenRulePerTimestamp = new Set<string>();
  const nowMs = Date.now();

  for (const segment of input.inspection.segments) {
    const textLower = segment.text.toLowerCase();

    for (const rule of input.rulebook.rules) {
      const matchedPattern = rule.forbiddenPatterns.find((pat) =>
        textLower.includes(pat.toLowerCase()),
      );
      if (!matchedPattern) continue;

      const exception = findMatchingException(
        rule.code,
        textLower,
        input.activeExceptions,
        nowMs,
      );
      if (exception) {
        suppressedSet.add(exception.id);
        continue;
      }

      const dedupeKey = `${rule.code}@${segment.timestampSec}`;
      if (seenRulePerTimestamp.has(dedupeKey)) continue;
      seenRulePerTimestamp.add(dedupeKey);

      violations.push({
        id: `vio-${violations.length + 1}-${rule.code.toLowerCase()}`,
        timestampSec: segment.timestampSec,
        timestampLabel: segment.timestampLabel,
        suggestedCutRange: computeSuggestedCutRange(
          segment.timestampSec,
          input.durationSec ?? null,
        ),
        severity: rule.severity,
        category: rule.category,
        ruleCode: rule.code,
        violationQuote: segment.text,
        reason: `${rule.label} (terdeteksi frasa "${matchedPattern}").`,
        channel: segment.channel,
        safeSubtitleReplacement: rule.safeAlternativeHint,
        lunaToolHint: recommendLunaTool(rule.category),
      });
    }
  }

  const totalPenalty = violations.reduce(
    (sum, item) => sum + PENALTY_BY_SEVERITY[item.severity],
    0,
  );
  const score = Math.max(0, 100 - totalPenalty);
  const hasCritical = violations.some((v) => v.severity === 'CRITICAL');
  const autoApproved = !hasCritical && score >= input.policy.minAutoApproveScore;

  return {
    score,
    violations,
    suppressedByExceptionIds: Array.from(suppressedSet),
    autoApproved,
    requiresHitl: !autoApproved,
  };
}

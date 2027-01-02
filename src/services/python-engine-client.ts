import type {
  AutonomyPolicy,
  BrandExceptionRecord,
  CutFixDirective,
  InspectionArtifact,
  PayoutAnomaly,
  PayoutOrderStats,
  PayoutStatus,
  RulebookPresetId,
  SubmissionViolation,
} from "@/db/types";
import { getPythonEngineEnv, type EnvSource } from "@/lib/env";
import { parseSafeLoopbackHttpUrl } from "@/lib/security";
import type { ComplianceEvaluationResult, SemanticFindingInput } from "./compliance/evaluator";

export interface PythonEngineHealthStatus {
  readonly available: boolean;
  readonly url: string | null;
  readonly rttMs: number | null;
  readonly service: string;
  readonly version: string | null;
  readonly pythonVersion: string | null;
  readonly capabilities: readonly string[];
  readonly lunaCompanionReachable: boolean;
  readonly fallbackActive: boolean;
  readonly message: string;
}

export interface PythonRevisionGuideResult {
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
  readonly engine: string;
}

export interface PythonReconcileBatchOutcome {
  readonly creatorId: string;
  readonly creatorHandle: string;
  readonly idempotencyKey: string;
  readonly baseFeeIdr: string;
  readonly grossSalesIdr: string;
  readonly validCommissionIdr: string;
  readonly bonusIdr: string;
  readonly returnDeductionIdr: string;
  readonly carryForwardDebtIdr: string;
  readonly netPayoutIdr: string;
  readonly preventedLeakageIdr: string;
  readonly commissionBpsApplied: number;
  readonly orderStats: PayoutOrderStats;
  readonly anomalies: readonly PayoutAnomaly[];
  readonly status: PayoutStatus;
  readonly requiresHitl: boolean;
}

export interface PythonReconcileCampaignResponse {
  readonly cleanedSummary: {
    readonly completedOrders: readonly {
      readonly orderId: string;
      readonly creatorHandle: string;
      readonly status: "COMPLETED";
      readonly orderAmountIdr: string;
      readonly postalCode: string;
      readonly orderTimestamp: string;
    }[];
    readonly cancelledOrders: readonly unknown[];
    readonly returnedOrders: readonly unknown[];
    readonly duplicateOrderIds: readonly string[];
    readonly rejectedRowsCount: number;
    readonly uniqueCreators: readonly string[];
  };
  readonly batches: readonly PythonReconcileBatchOutcome[];
  readonly totalValidOrders: number;
  readonly totalDroppedOrders: number;
  readonly duplicateCount: number;
  readonly totalPreventedLeakageIdr: string;
  readonly engine: string;
}

export interface PythonEvalSuiteResponse {
  readonly totalCases: number;
  readonly passedCases: number;
  readonly failedCases: number;
  readonly passRatePct: number;
  readonly cases: readonly {
    readonly caseId: string;
    readonly category: string;
    readonly passed: boolean;
    readonly detail: string;
  }[];
}

function resolveSafePythonBaseUrl(env: EnvSource = process.env): string | null {
  const cfg = getPythonEngineEnv(env);
  if (!cfg.url) return null;

  // Always allow loopback http://127.0.0.1:8001 / http://localhost:8001
  const loopback = parseSafeLoopbackHttpUrl(cfg.url);
  if (loopback) return loopback;

  // For deployed cloud services (Vercel Services / Railway / Render), require HTTPS and non-private host
  try {
    const parsed = new URL(cfg.url);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      host === "0.0.0.0"
    ) {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function buildEngineHeaders(env: EnvSource): Record<string, string> {
  const cfg = getPythonEngineEnv(env);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (cfg.apiKey) {
    headers["X-AfiliOps-Engine-Key"] = cfg.apiKey;
  }
  return headers;
}

export async function checkPythonEngineHealth(
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<PythonEngineHealthStatus> {
  const baseUrl = resolveSafePythonBaseUrl(env);
  const cfg = getPythonEngineEnv(env);

  if (!baseUrl) {
    return {
      available: false,
      url: null,
      rttMs: null,
      service: "afiliops-py-engine",
      version: null,
      pythonVersion: null,
      capabilities: [],
      lunaCompanionReachable: false,
      fallbackActive: true,
      message: "Python Engine tidak dikonfigurasi; fallback TypeScript Next.js aktif.",
    };
  }

  const t0 = Date.now();
  try {
    const res = await fetchFn(`${baseUrl}/health`, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(Math.min(cfg.timeoutMs, 1200)),
    });
    const rttMs = Date.now() - t0;
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      service?: string;
      version?: string;
      pythonVersion?: string;
      capabilities?: string[];
      lunaCompanionReachable?: boolean;
    };
    return {
      available: true,
      url: baseUrl,
      rttMs,
      service: json.service ?? "afiliops-py-engine",
      version: json.version ?? null,
      pythonVersion: json.pythonVersion ?? null,
      capabilities: json.capabilities ?? [],
      lunaCompanionReachable: Boolean(json.lunaCompanionReachable),
      fallbackActive: false,
      message: `Python FastAPI Engine aktif (${json.pythonVersion ?? "3.12"}) dalam ${rttMs} ms.`,
    };
  } catch {
    return {
      available: false,
      url: baseUrl,
      rttMs: null,
      service: "afiliops-py-engine",
      version: null,
      pythonVersion: null,
      capabilities: [],
      lunaCompanionReachable: false,
      fallbackActive: true,
      message:
        "Python FastAPI Engine belum dinyalakan di lokal (port 8001). Jalankan 'npm run dev:all' untuk mode polyglot penuh; fallback TypeScript berjalan otomatis.",
    };
  }
}

export async function evaluateComplianceWithPythonEngine(
  input: {
    readonly inspection: InspectionArtifact;
    readonly caption: string;
    readonly rulebookPreset: RulebookPresetId;
    readonly activeExceptions: readonly BrandExceptionRecord[];
    readonly policy: AutonomyPolicy;
    readonly durationSec: number;
    readonly semanticFindings?: readonly SemanticFindingInput[];
  },
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<(ComplianceEvaluationResult & { readonly engine: string }) | null> {
  const baseUrl = resolveSafePythonBaseUrl(env);
  if (!baseUrl) return null;
  const cfg = getPythonEngineEnv(env);

  try {
    const res = await fetchFn(`${baseUrl}/v1/compliance/evaluate`, {
      method: "POST",
      headers: buildEngineHeaders(env),
      body: JSON.stringify({
        inspection: input.inspection,
        caption: input.caption,
        rulebookPreset: input.rulebookPreset,
        activeExceptions: input.activeExceptions.map((e) => ({
          id: e.id,
          ruleCode: e.ruleCode,
          exceptionPattern: e.exceptionPattern,
          reason: e.rationale,
          isActive: e.isActive,
        })),
        policy: input.policy,
        durationSec: input.durationSec,
        semanticFindings: input.semanticFindings ?? [],
        runGeminiSemantic: false,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as ComplianceEvaluationResult & { engine?: string };
    return {
      score: json.score,
      violations: json.violations,
      suppressedByExceptionIds: json.suppressedByExceptionIds,
      autoApproved: json.autoApproved,
      requiresHitl: json.requiresHitl,
      engine: json.engine ?? "python-fastapi-hybrid",
    };
  } catch {
    return null;
  }
}

export async function buildRevisionGuideWithPythonEngine(
  input: {
    readonly submissionId: string;
    readonly runId: string;
    readonly durationSec: number;
    readonly violations: readonly SubmissionViolation[];
    readonly lunaStudioUrl: string | null;
    readonly approvedByHuman: boolean;
  },
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<PythonRevisionGuideResult | null> {
  const baseUrl = resolveSafePythonBaseUrl(env);
  if (!baseUrl) return null;
  const cfg = getPythonEngineEnv(env);

  try {
    const res = await fetchFn(`${baseUrl}/v1/compliance/revision-guide`, {
      method: "POST",
      headers: buildEngineHeaders(env),
      body: JSON.stringify(input),
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as PythonRevisionGuideResult;
  } catch {
    return null;
  }
}

export async function reconcileCampaignCsvWithPythonEngine(
  input: {
    readonly campaignId: string;
    readonly period: string;
    readonly csvText: string;
    readonly policy: AutonomyPolicy;
    readonly creators: readonly {
      readonly creatorId: string;
      readonly creatorHandle: string;
      readonly baseFeeIdr: string;
      readonly bonusIdr: string;
      readonly commissionBps: number;
      readonly phaseACleared: boolean;
    }[];
  },
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<PythonReconcileCampaignResponse | null> {
  const baseUrl = resolveSafePythonBaseUrl(env);
  if (!baseUrl) return null;
  const cfg = getPythonEngineEnv(env);

  try {
    const res = await fetchFn(`${baseUrl}/v1/finance/reconcile`, {
      method: "POST",
      headers: buildEngineHeaders(env),
      body: JSON.stringify(input),
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as PythonReconcileCampaignResponse;
  } catch {
    return null;
  }
}

export async function runPythonEvalSuite(
  env: EnvSource = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<PythonEvalSuiteResponse | null> {
  const baseUrl = resolveSafePythonBaseUrl(env);
  if (!baseUrl) return null;
  const cfg = getPythonEngineEnv(env);

  try {
    const res = await fetchFn(`${baseUrl}/v1/training/eval-run`, {
      method: "POST",
      headers: buildEngineHeaders(env),
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as PythonEvalSuiteResponse;
  } catch {
    return null;
  }
}

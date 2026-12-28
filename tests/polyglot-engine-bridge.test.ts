import { describe, expect, it } from "vitest";
import {
  buildRevisionGuideWithPythonEngine,
  checkPythonEngineHealth,
  evaluateComplianceWithPythonEngine,
  reconcileCampaignCsvWithPythonEngine,
} from "@/services/python-engine-client";

describe("Polyglot Python FastAPI Engine Bridge & Graceful Fallback", () => {
  it("reports available=true when Python FastAPI /health responds cleanly", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          status: "ok",
          service: "afiliops-py-engine",
          version: "0.2.0",
          pythonVersion: "3.12.10",
          capabilities: ["hybrid-compliance-evaluator", "deterministic-decimal-finance"],
          lunaCompanionReachable: false,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const status = await checkPythonEngineHealth(
      { AFILIOPS_PY_ENGINE_URL: "http://127.0.0.1:8001" },
      mockFetch,
    );
    expect(status.available).toBe(true);
    expect(status.fallbackActive).toBe(false);
    expect(status.pythonVersion).toBe("3.12.10");
    expect(status.capabilities).toContain("hybrid-compliance-evaluator");
  });

  it("falls back gracefully with available=false when Python Engine is unreachable", async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error("ECONNREFUSED");
    };

    const status = await checkPythonEngineHealth(
      { AFILIOPS_PY_ENGINE_URL: "http://127.0.0.1:8001" },
      failingFetch,
    );
    expect(status.available).toBe(false);
    expect(status.fallbackActive).toBe(true);
  });

  it("blocks private cloud metadata and non-HTTPS remote URLs against SSRF", async () => {
    let called = false;
    const spyFetch: typeof fetch = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };

    const metaStatus = await checkPythonEngineHealth(
      { AFILIOPS_PY_ENGINE_URL: "http://169.254.169.254/latest/meta-data" },
      spyFetch,
    );
    expect(metaStatus.available).toBe(false);
    expect(called).toBe(false);

    const plainHttpRemote = await checkPythonEngineHealth(
      { AFILIOPS_PY_ENGINE_URL: "http://example.com:8001" },
      spyFetch,
    );
    expect(plainHttpRemote.available).toBe(false);
    expect(called).toBe(false);
  });

  it("delegates compliance, revision guide, and CSV reconciliation cleanly with shared key", async () => {
    let capturedKey: string | null = null;
    const mockFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      capturedKey = headers.get("X-AfiliOps-Engine-Key");
      const url = String(input);

      if (url.endsWith("/v1/compliance/evaluate")) {
        return new Response(
          JSON.stringify({
            score: 55,
            violations: [],
            suppressedByExceptionIds: [],
            autoApproved: false,
            requiresHitl: true,
            engine: "python-fastapi-hybrid",
          }),
          { status: 200 },
        );
      }

      if (url.endsWith("/v1/compliance/revision-guide")) {
        return new Response(
          JSON.stringify({
            summary: "Edit di Luna Studio",
            actionItems: [],
            cutFixDirective: {
              directiveId: "fix_12345678",
              sourceRunId: "12345678-abcd",
              approvedByHuman: false,
              lunaStudioUrl: "http://127.0.0.1:8000",
              operations: [],
            },
            engine: "python-fastapi-luna-bridge",
          }),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({
          cleanedSummary: {
            completedOrders: [],
            cancelledOrders: [],
            returnedOrders: [],
            duplicateOrderIds: [],
            rejectedRowsCount: 0,
            uniqueCreators: ["@salsa.fit"],
          },
          batches: [],
          totalValidOrders: 1,
          totalDroppedOrders: 0,
          duplicateCount: 0,
          totalPreventedLeakageIdr: "0",
          engine: "python-decimal-deterministic",
        }),
        { status: 200 },
      );
    };

    const env = {
      AFILIOPS_PY_ENGINE_URL: "http://127.0.0.1:8001",
      AFILIOPS_PY_ENGINE_KEY: "test-key-42",
    };

    const comp = await evaluateComplianceWithPythonEngine(
      {
        inspection: {
          transcript: "Putih permanen",
          onScreenTexts: [],
          visualObservations: [],
          segments: [],
          analysisEngine: "sandbox-deterministic",
          modelId: "gemini-3.5-flash-lite",
          inspectedAt: new Date().toISOString(),
          durationMs: 120,
        },
        caption: "GLOW15 #ad",
        rulebookPreset: "skincare_anti_overclaim",
        activeExceptions: [],
        policy: {
          minAutoApproveScore: 85,
          maxAutoQueuePayoutIdr: 500000,
          maxReturnRatePct: 25,
          requireApprovedPhaseAForPayout: true,
        },
        durationSec: 15,
      },
      env,
      mockFetch,
    );
    expect(comp?.engine).toBe("python-fastapi-hybrid");
    expect(capturedKey).toBe("test-key-42");

    const guide = await buildRevisionGuideWithPythonEngine(
      {
        submissionId: "sub-1",
        runId: "12345678-abcd",
        durationSec: 15,
        violations: [],
        lunaStudioUrl: "http://127.0.0.1:8000",
        approvedByHuman: false,
      },
      env,
      mockFetch,
    );
    expect(guide?.cutFixDirective.directiveId).toBe("fix_12345678");

    const rec = await reconcileCampaignCsvWithPythonEngine(
      {
        campaignId: "camp-1",
        period: "2026-12",
        csvText: "order_id,creator_handle,order_status,order_amount_idr\nO1,@salsa.fit,COMPLETED,100000\n",
        policy: {
          minAutoApproveScore: 85,
          maxAutoQueuePayoutIdr: 500000,
          maxReturnRatePct: 25,
          requireApprovedPhaseAForPayout: true,
        },
        creators: [],
      },
      env,
      mockFetch,
    );
    expect(rec?.engine).toBe("python-decimal-deterministic");
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_CAMPAIGN_ID, SandboxStore } from "@/db/store";
import { getAiEnv } from "@/lib/env";
import {
  MAX_VIDEO_BYTES,
  parseSafeLoopbackHttpUrl,
  redactPiiText,
  validateMediaMagicBytes,
} from "@/lib/security";
import { evaluateAndInterceptToolCall } from "@/services/agent/hitl-interceptor";
import {
  processApprovalDecision,
  rollbackAuditAction,
} from "@/services/agent/orchestrator";

describe("Security Controls, Code-Enforced HITL Gate & Rollback", () => {
  it("enforces 100% interception on all Tier 3 tools regardless of caller intent", () => {
    const store = new SandboxStore();
    const tier3Tools = [
      "dispatch_revision_or_rejection",
      "flag_creator_high_risk",
      "release_payout_settlement",
    ] as const;

    for (const toolName of tier3Tools) {
      const outcome = evaluateAndInterceptToolCall({
        store,
        agentRunId: "run-sec-1",
        campaignId: DEFAULT_CAMPAIGN_ID,
        submissionId: null,
        creatorId: null,
        creatorHandle: "@test.creator",
        payoutBatchId: null,
        type: toolName === "dispatch_revision_or_rejection" ? "CONTENT" : "PAYOUT",
        gateType: "TIER_3_HARD_GATE",
        toolName,
        idempotencyKey: `TEST-IDEMP-${toolName}`,
        title: `Test ${toolName}`,
        riskSummary: "Risiko Tinggi",
        evidenceSummary: "Bukti uji",
        beforeLabel: "Before",
        afterLabel: "After",
        draftMessage: "Draft uji persetujuan HITL.",
        cutFixDirective: null,
        proposedArgs: { test: true },
      });

      expect(outcome.intercepted).toBe(true);
      expect(outcome.approvalRequest).not.toBeNull();
      expect(outcome.approvalRequest?.status).toBe("WAITING_HUMAN_APPROVAL");
    }
  });

  it("validates genuine MP4/WebM magic bytes and rejects spoofed or >12 MB files", () => {
    const validMp4 = new Uint8Array([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
    ]);
    expect(validateMediaMagicBytes(validMp4, "video/mp4").valid).toBe(true);

    const validWebm = new Uint8Array([
      0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81,
    ]);
    expect(validateMediaMagicBytes(validWebm, "video/webm").valid).toBe(true);

    const spoofedExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
    expect(validateMediaMagicBytes(spoofedExe, "video/mp4").valid).toBe(false);

    const oversized = new Uint8Array(MAX_VIDEO_BYTES + 1);
    oversized[4] = 0x66;
    oversized[5] = 0x74;
    oversized[6] = 0x79;
    oversized[7] = 0x70;
    expect(validateMediaMagicBytes(oversized, "video/mp4").valid).toBe(false);
  });

  it("blocks SSRF to non-loopback / cloud metadata hosts and redacts PII", () => {
    expect(parseSafeLoopbackHttpUrl("http://127.0.0.1:8000")).toBe("http://127.0.0.1:8000");
    expect(parseSafeLoopbackHttpUrl("http://localhost:8000/api")).toBe("http://localhost:8000");
    expect(parseSafeLoopbackHttpUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(parseSafeLoopbackHttpUrl("https://evil.example.com")).toBeNull();

    const redacted = redactPiiText("Hubungi budi@example.com atau 081234567890 NIK 3271012345678901");
    expect(redacted).toContain("[REDACTED_EMAIL]");
    expect(redacted).toContain("[REDACTED_PHONE]");
    expect(redacted).toContain("[REDACTED_NIK]");
  });

  it("rejects deprecated gemini-2.5/2.0/1.5 model names and upgrades to current default", () => {
    const env = getAiEnv({
      GEMINI_API_KEY: "test-key",
      GEMINI_MODEL: "gemini-2.5-flash",
      GEMINI_LITE_MODEL: "gemini-2.0-flash",
    });
    expect(env.model).toBe("gemini-4-hydrogen");
    expect(env.liteModel).toBe("gemini-3.5-flash-lite");
  });

  it("restores previous approval and submission state on Rollback", async () => {
    const store = new SandboxStore();
    const nadiaApproval = Array.from(store.approvals.values()).find(
      (a) => a.creatorHandle === "@nadia.glow",
    )!;

    const decisionRes = await processApprovalDecision({
      store,
      approvalId: nadiaApproval.id,
      decision: "APPROVE",
    });
    expect(nadiaApproval.status).toBe("APPROVED");

    const rb = rollbackAuditAction(store, decisionRes.auditLogId);
    expect(rb.rolledBack).toBe(true);
    expect(nadiaApproval.status).toBe("WAITING_HUMAN_APPROVAL");
  });
});

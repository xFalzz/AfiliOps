import { describe, expect, it } from "vitest";
import { DEFAULT_AUTONOMY_POLICY, SandboxStore } from "@/db/store";
import type { BrandExceptionRecord, InspectionArtifact } from "@/db/types";
import {
  buildRevisionGuideAndDirective,
  evaluateComplianceRules,
} from "@/services/compliance/evaluator";
import { getRulebookPreset } from "@/services/compliance/rulebooks";

function makeInspection(text: string, ts = 8): InspectionArtifact {
  return {
    transcript: text,
    onScreenTexts: [],
    visualObservations: [],
    analysisEngine: "sandbox-deterministic",
    modelId: "gemini-4-hydrogen (sandbox)",
    inspectedAt: new Date().toISOString(),
    durationMs: 100,
    segments: [
      {
        timestampSec: ts,
        timestampLabel: `00:${String(ts).padStart(2, "0")}`,
        channel: "audio",
        text,
      },
    ],
  };
}

describe("Hybrid Compliance Evaluator (Rulebook + Semantic + Mandatory + Exceptions)", () => {
  it("flags deterministic BPOM permanent overclaim and missing mandatory promo code", () => {
    const res = evaluateComplianceRules({
      inspection: makeInspection("Dijamin kulit putih permanen dalam 3 hari pemakaian!"),
      caption: "Review jujur serum terbaru!",
      rulebook: getRulebookPreset("skincare_anti_overclaim"),
      activeExceptions: [],
      policy: DEFAULT_AUTONOMY_POLICY,
      durationSec: 15,
    });

    expect(res.autoApproved).toBe(false);
    expect(res.requiresHitl).toBe(true);
    expect(res.violations.some((v) => v.ruleCode === "BPOM_OVERCLAIM_PERMANENT")).toBe(true);
    expect(res.violations.some((v) => v.ruleCode === "MANDATORY_PROMO_AND_AD")).toBe(true);
    expect(res.score).toBeLessThan(60);
  });

  it("catches Indonesian slang / paraphrase hyperbole via semantic regexes", () => {
    const res = evaluateComplianceRules({
      inspection: makeInspection("Muka langsung auto kinclong banget kayak pakai filter!", 6),
      caption: "GlowSerum Niacinamide 5% kode GLOW15 #ad",
      rulebook: getRulebookPreset("skincare_anti_overclaim"),
      activeExceptions: [],
      policy: DEFAULT_AUTONOMY_POLICY,
      durationSec: 12,
    });

    expect(res.violations.some((v) => v.ruleCode === "SEMANTIC_HYPERBOLE_FILTER")).toBe(true);
    expect(res.autoApproved).toBe(false);
  });

  it("suppresses known safe phrase via active Brand Exception Memory (min length >= 6)", () => {
    const validException: BrandExceptionRecord = {
      id: "exc-1",
      campaignId: "c1",
      ruleCode: "SEMANTIC_HYPERBOLE_FILTER",
      exceptionPattern: "kayak pakai filter",
      rationale: "Disetujui khusus untuk konten komedi skincare",
      approvedBy: "Brand Manager",
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    const shortBypassAttempt: BrandExceptionRecord = {
      id: "exc-bad",
      campaignId: "c1",
      ruleCode: "BPOM_OVERCLAIM_PERMANENT",
      exceptionPattern: "putih",
      rationale: "Terlalu pendek, harus ditolak",
      approvedBy: "Attacker",
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const res = evaluateComplianceRules({
      inspection: makeInspection("Wajah kayak pakai filter tapi tetap putih permanen 3 hari!"),
      caption: "GLOW15 #ad",
      rulebook: getRulebookPreset("skincare_anti_overclaim"),
      activeExceptions: [validException, shortBypassAttempt],
      policy: DEFAULT_AUTONOMY_POLICY,
      durationSec: 12,
    });

    // Valid exception suppresses semantic hyperbole
    expect(res.suppressedByExceptionIds).toContain("exc-1");
    expect(res.violations.some((v) => v.ruleCode === "SEMANTIC_HYPERBOLE_FILTER")).toBe(false);
    // Too-short pattern (<6 chars) MUST NOT suppress critical BPOM violation
    expect(res.suppressedByExceptionIds).not.toContain("exc-bad");
    expect(res.violations.some((v) => v.ruleCode === "BPOM_OVERCLAIM_PERMANENT")).toBe(true);
  });

  it("auto-approves clean content that satisfies rulebook and mandatory checks", () => {
    const res = evaluateComplianceRules({
      inspection: makeInspection(
        "GlowSerum Niacinamide 5 persen membantu mencerahkan tampilan kulit secara bertahap.",
      ),
      caption: "Gunakan kode GLOW15 di keranjang kuning #ad",
      rulebook: getRulebookPreset("skincare_anti_overclaim"),
      activeExceptions: [],
      policy: DEFAULT_AUTONOMY_POLICY,
      durationSec: 12,
    });

    expect(res.violations).toHaveLength(0);
    expect(res.score).toBe(100);
    expect(res.autoApproved).toBe(true);
  });

  it("builds structured CutFixDirective operations compatible with Luna Local Studio", () => {
    const store = new SandboxStore();
    const nadiaSub = Array.from(store.submissions.values()).find(
      (s) => s.creatorHandle === "@nadia.glow",
    )!;
    const guide = buildRevisionGuideAndDirective(
      nadiaSub,
      "run-test-1234",
      "http://127.0.0.1:8000",
      false,
    );

    expect(guide.actionItems.length).toBeGreaterThanOrEqual(2);
    expect(guide.cutFixDirective.lunaStudioUrl).toBe("http://127.0.0.1:8000");
    expect(guide.cutFixDirective.operations.some((o) => o.op === "MUTE_AUDIO_RANGE")).toBe(true);
    expect(guide.cutFixDirective.operations.some((o) => o.op === "ADD_OVERLAY_CAPTION")).toBe(true);
  });
});

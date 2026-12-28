import { describe, expect, it } from "vitest";
import {
  getGuideCatalog,
  resolveFeatureGuide,
  ROLE_GUIDES,
  type GuideRoleKey,
} from "@/lib/guides";

describe("Per-Role & Per-Feature Contextual Guides Registry", () => {
  it("provides complete guides for every role and feature tab with actionable steps", () => {
    const expectedCoverage: Record<GuideRoleKey, readonly string[]> = {
      owner: [
        "setup_brand",
        "overview",
        "approvals",
        "payouts",
        "compliance",
        "creators",
        "policies",
        "team",
        "audit",
        "profile",
      ],
      admin: [
        "compliance",
        "approvals",
        "creators",
        "payouts",
        "overview",
        "team",
        "audit",
        "profile",
      ],
      kreator: ["home", "explore", "upload", "drafts", "commissions", "profile"],
      developer: ["health", "agent_logs", "database", "users", "profile"],
      auth: ["login", "register"],
      onboarding: ["setup"],
    };

    for (const [roleKey, featureIds] of Object.entries(expectedCoverage)) {
      const role = roleKey as GuideRoleKey;
      const catalog = getGuideCatalog(role);
      expect(catalog.roleLabel.length).toBeGreaterThan(2);

      for (const fid of featureIds) {
        const guide = resolveFeatureGuide(role, fid);
        expect(guide.id).toBe(fid);
        expect(guide.title.length).toBeGreaterThan(5);
        expect(guide.summary.length).toBeGreaterThan(10);
        expect(guide.steps.length).toBeGreaterThanOrEqual(1);
        expect(guide.roleScopeNote.length).toBeGreaterThan(10);
      }
    }
  });

  it("falls back safely to the first role guide when an unknown featureId is passed", () => {
    const fallback = resolveFeatureGuide("admin", "nonexistent_tab");
    expect(fallback.id).toBe(ROLE_GUIDES.admin.items[0]!.id);
  });

  it("contains zero em-dash characters across all guide copy", () => {
    const serialized = JSON.stringify(ROLE_GUIDES);
    expect(serialized).not.toContain("\u2014");
  });
});

import { describe, expect, it } from "vitest";
import {
  buildBrandSlug,
  generateReadableInviteCode,
  normalizeInviteCode,
  resolveActiveBrandFromMemberships,
  resolveSmartPostLoginTarget,
  sanitizePublicSignupRole,
} from "@/db/brand-repository";
import type { BrandMembershipRecord, BrandRecord } from "@/db/types";

const BRAND_A: BrandRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "GlowSkin Indonesia",
  slug: "glowskin-id",
  niche: "skincare",
  createdBy: "u-owner-a",
  createdAt: "2026-12-28T00:00:00.000Z",
};

const BRAND_B: BrandRecord = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Kopi Nusantara",
  slug: "kopi-nusantara",
  niche: "fnb",
  createdBy: "u-owner-b",
  createdAt: "2026-12-28T00:00:00.000Z",
};

function makeMembership(
  brand: BrandRecord,
  role: BrandMembershipRecord["role"],
  status: BrandMembershipRecord["status"] = "active",
): BrandMembershipRecord {
  return {
    id: `m-${brand.slug}-${role}`,
    brandId: brand.id,
    brandName: brand.name,
    brandSlug: brand.slug,
    brandNiche: brand.niche,
    userId: "u-1",
    role,
    status,
    createdAt: "2026-12-28T00:00:00.000Z",
  };
}

describe("Multi-Tenant Brand Isolation & Smart Auth Rules", () => {
  it("blocks public signup role escalation into developer or admin", () => {
    expect(sanitizePublicSignupRole("developer")).toBe("kreator");
    expect(sanitizePublicSignupRole("admin")).toBe("kreator");
    expect(sanitizePublicSignupRole("superadmin")).toBe("kreator");
    expect(sanitizePublicSignupRole("owner")).toBe("owner");
    expect(sanitizePublicSignupRole("OWNER")).toBe("owner");
    expect(sanitizePublicSignupRole(null)).toBe("kreator");
  });

  it("rejects forged active_brand cookie pointing to another tenant and falls back to valid membership", () => {
    const ownerAMembership = makeMembership(BRAND_A, "owner");
    const result = resolveActiveBrandFromMemberships({
      memberships: [ownerAMembership],
      requestedBrandId: BRAND_B.id,
      isPlatformDeveloper: false,
    });

    expect(result.rejectedRequestedBrand).toBe(true);
    expect(result.activeBrand?.id).toBe(BRAND_A.id);
    expect(result.activeMembership?.brandId).toBe(BRAND_A.id);
  });

  it("ignores suspended brand memberships when resolving active tenant", () => {
    const suspendedA = makeMembership(BRAND_A, "owner", "suspended");
    const activeB = makeMembership(BRAND_B, "admin", "active");
    const result = resolveActiveBrandFromMemberships({
      memberships: [suspendedA, activeB],
      requestedBrandId: BRAND_A.id,
      isPlatformDeveloper: false,
    });

    expect(result.rejectedRequestedBrand).toBe(true);
    expect(result.activeBrand?.id).toBe(BRAND_B.id);
    expect(result.activeMembership?.role).toBe("admin");
  });

  it("allows multi-brand creator to switch cleanly between joined brands without cross-bleed", () => {
    const creatorA = makeMembership(BRAND_A, "kreator");
    const creatorB = makeMembership(BRAND_B, "kreator");

    const onA = resolveActiveBrandFromMemberships({
      memberships: [creatorA, creatorB],
      requestedBrandId: BRAND_A.id,
      isPlatformDeveloper: false,
    });
    const onB = resolveActiveBrandFromMemberships({
      memberships: [creatorA, creatorB],
      requestedBrandId: BRAND_B.id,
      isPlatformDeveloper: false,
    });

    expect(onA.activeBrand?.id).toBe(BRAND_A.id);
    expect(onA.rejectedRequestedBrand).toBe(false);
    expect(onB.activeBrand?.id).toBe(BRAND_B.id);
    expect(onB.rejectedRequestedBrand).toBe(false);
  });

  it("allows verified platform developer to inspect any brand across tenants", () => {
    const res = resolveActiveBrandFromMemberships({
      memberships: [],
      requestedBrandId: BRAND_B.id,
      isPlatformDeveloper: true,
      allBrandsForDeveloper: [BRAND_A, BRAND_B],
    });

    expect(res.rejectedRequestedBrand).toBe(false);
    expect(res.activeBrand?.id).toBe(BRAND_B.id);
  });

  it("routes Smart Login automatically by DB role and brand memberships", () => {
    const devRoute = resolveSmartPostLoginTarget({
      isPlatformDeveloper: true,
      profileRole: "developer",
      memberships: [],
      activeMembership: null,
    });
    expect(devRoute).toEqual({ effectiveRole: "developer", redirectTo: "/dashboard/developer" });

    const ownerWithBrand = makeMembership(BRAND_A, "owner");
    expect(
      resolveSmartPostLoginTarget({
        isPlatformDeveloper: false,
        profileRole: "owner",
        memberships: [ownerWithBrand],
        activeMembership: ownerWithBrand,
      }),
    ).toEqual({ effectiveRole: "owner", redirectTo: "/dashboard/owner" });

    // Owner without a brand yet is routed to /onboarding to finish workspace setup.
    expect(
      resolveSmartPostLoginTarget({
        isPlatformDeveloper: false,
        profileRole: "owner",
        memberships: [],
        activeMembership: null,
      }),
    ).toEqual({ effectiveRole: "owner", redirectTo: "/onboarding" });

    const adminMembership = makeMembership(BRAND_A, "admin");
    expect(
      resolveSmartPostLoginTarget({
        isPlatformDeveloper: false,
        profileRole: "admin",
        memberships: [adminMembership],
        activeMembership: adminMembership,
      }),
    ).toEqual({ effectiveRole: "admin", redirectTo: "/dashboard/admin" });

    // Creator with 0 joined brands can still enter /dashboard/kreator to browse public campaigns or redeem an invite code.
    expect(
      resolveSmartPostLoginTarget({
        isPlatformDeveloper: false,
        profileRole: "kreator",
        memberships: [],
        activeMembership: null,
      }),
    ).toEqual({ effectiveRole: "kreator", redirectTo: "/dashboard/kreator" });
  });

  it("generates normalized, readable invite codes and unique brand slugs", () => {
    const slug = buildBrandSlug("GlowSkin Beauty Nusantara!", "ab12cd");
    expect(slug).toBe("glowskin-beauty-nusantara-ab12cd");

    const adminCode = generateReadableInviteCode(slug, "admin");
    const kreatorCode = generateReadableInviteCode(slug, "kreator");
    expect(adminCode).toMatch(/^GLOW-ADM-[A-F0-9]{6}$/);
    expect(kreatorCode).toMatch(/^GLOW-KRT-[A-F0-9]{6}$/);
    expect(normalizeInviteCode("  glow-adm-12ab34  ")).toBe("GLOW-ADM-12AB34");
  });
});

import { describe, expect, it } from "vitest";
import {
  buildWhatsAppUrl,
  computeProfileCompleteness,
  normalizePhoneNumber,
  sanitizeNotificationPreferences,
  sanitizePayoutAccount,
  sanitizeTimezone,
} from "@/lib/profile-settings";
import { validateAvatarMagicBytes } from "@/lib/security";

describe("Universal Profile Settings Helpers & Avatar Security Validation", () => {
  it("normalizes Indonesian phone numbers and generates valid WhatsApp URLs", () => {
    expect(normalizePhoneNumber("0812-3456-7890")).toBe("+6281234567890");
    expect(normalizePhoneNumber("+62 813 9988 7766")).toBe("+6281399887766");
    expect(normalizePhoneNumber("6285112345678")).toBe("+6285112345678");
    expect(normalizePhoneNumber("123")).toBeNull();
    expect(buildWhatsAppUrl("0812-3456-7890")).toBe("https://wa.me/6281234567890");
  });

  it("sanitizes bank and e-wallet payout accounts safely", () => {
    expect(
      sanitizePayoutAccount({
        method: "bank",
        provider: "BCA",
        accountNumber: "1234 5678 90",
        accountHolderName: "Nadia Putri",
      }),
    ).toEqual({
      method: "bank",
      provider: "BCA",
      accountNumber: "1234567890",
      accountHolderName: "Nadia Putri",
    });

    expect(
      sanitizePayoutAccount({
        method: "ewallet",
        provider: "GoPay",
        accountNumber: "123",
        accountHolderName: "A",
      }),
    ).toBeNull();
  });

  it("sanitizes notification preferences and timezone with safe defaults", () => {
    expect(sanitizeNotificationPreferences({ revisionAlerts: false })).toEqual({
      revisionAlerts: false,
      payoutAlerts: true,
      applicationAlerts: true,
      weeklyDigest: true,
    });
    expect(sanitizeTimezone("Asia/Makassar")).toBe("Asia/Makassar");
    expect(sanitizeTimezone("Mars/Phobos")).toBe("Asia/Jakarta");
  });

  it("computes role-aware profile completeness accurately", () => {
    const ownerHalf = computeProfileCompleteness({
      fullName: "Nawfal Irfan",
      phone: "+6281234567890",
      bio: "",
      avatarUrl: null,
      isCreatorLike: false,
      socialCount: 0,
      hasPayoutAccount: false,
    });
    expect(ownerHalf.totalCount).toBe(4);
    expect(ownerHalf.completedCount).toBe(2);
    expect(ownerHalf.percentage).toBe(50);

    const creatorFull = computeProfileCompleteness({
      fullName: "Nadia Glow",
      phone: "+6281234567890",
      bio: "Skincare reviewer TikTok Shop",
      avatarUrl: "https://example.supabase.co/storage/v1/object/public/profile-avatars/u/a.png",
      isCreatorLike: true,
      socialCount: 2,
      hasPayoutAccount: true,
    });
    expect(creatorFull.totalCount).toBe(6);
    expect(creatorFull.percentage).toBe(100);
    expect(creatorFull.missingLabels).toEqual([]);
  });

  it("validates genuine JPEG, PNG, and WebP magic bytes and rejects forged image uploads", () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(validateAvatarMagicBytes(pngBytes, "image/png").valid).toBe(true);

    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(validateAvatarMagicBytes(jpegBytes, "image/jpeg").valid).toBe(true);

    const fakeBytes = new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x3e, 0, 0, 0, 0, 0, 0, 0]);
    expect(validateAvatarMagicBytes(fakeBytes, "image/png").valid).toBe(false);
  });
});

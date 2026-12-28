import { describe, expect, it } from "vitest";
import {
  buildSocialAccountEntry,
  buildSocialProfileUrl,
  extractCleanSocialUsername,
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
} from "@/lib/social-platforms";

describe("Multi-Platform Social Media Normalization & Accurate Profile URL Builder", () => {
  it("builds accurate profile URLs for all 6 supported platforms", () => {
    expect(buildSocialProfileUrl("tiktok_shop", "@nadiaglow")).toBe(
      "https://www.tiktok.com/@nadiaglow",
    );
    expect(buildSocialProfileUrl("instagram_reels", "@nadia.glow")).toBe(
      "https://www.instagram.com/nadia.glow/",
    );
    expect(buildSocialProfileUrl("shopee_video", "nadiaglow_official")).toBe(
      "https://shopee.co.id/nadiaglow_official",
    );
    expect(buildSocialProfileUrl("youtube_shorts", "@NadiaGlowChannel")).toBe(
      "https://www.youtube.com/@NadiaGlowChannel",
    );
    expect(buildSocialProfileUrl("facebook", "nadiaglow.id")).toBe(
      "https://www.facebook.com/nadiaglow.id",
    );
    expect(buildSocialProfileUrl("x_twitter", "@nadiaglow_id")).toBe(
      "https://x.com/nadiaglow_id",
    );
  });

  it("extracts exact username even when creator pastes a full profile URL with query params", () => {
    expect(
      extractCleanSocialUsername("https://www.tiktok.com/@bima.skin?is_from_webapp=1&sender=abc"),
    ).toBe("bima.skin");
    expect(extractCleanSocialUsername("https://instagram.com/salsa_fit/?hl=id")).toBe("salsa_fit");
    expect(extractCleanSocialUsername("https://www.youtube.com/@SalsaFitID/shorts")).toBe(
      "SalsaFitID",
    );
    expect(extractCleanSocialUsername("https://x.com/afiliops_id")).toBe("afiliops_id");
    expect(extractCleanSocialUsername("shopee.co.id/glowserum_store")).toBe("glowserum_store");
  });

  it("supports multiple social accounts per creator while deduplicating platforms and blocking unsafe strings", () => {
    const cleaned = sanitizeSocialAccounts([
      { platform: "tiktok_shop", username: "@nadiaglow" },
      { platform: "instagram_reels", username: "https://instagram.com/nadia.ig/" },
      { platform: "tiktok_shop", username: "@duplicate_ignored" },
      { platform: "youtube_shorts", username: "NadiaGlowYT" },
      { platform: "x_twitter", username: "javascript:alert(1)" },
    ]);

    expect(cleaned).toHaveLength(4);
    expect(cleaned.map((c) => c.platform)).toEqual([
      "tiktok_shop",
      "instagram_reels",
      "youtube_shorts",
      "x_twitter",
    ]);
    expect(cleaned[0]?.url).toBe("https://www.tiktok.com/@nadiaglow");
    expect(cleaned[1]?.url).toBe("https://www.instagram.com/nadia.ig/");
    expect(cleaned[2]?.url).toBe("https://www.youtube.com/@NadiaGlowYT");
    // Ensure javascript: protocol cannot survive into an href
    expect(cleaned[3]?.url.startsWith("https://x.com/")).toBe(true);
  });

  it("synthesizes a valid clickable fallback link for legacy single-handle creators", () => {
    const fallback = resolveSocialAccountsWithFallback([], "instagram_reels", "@salsa.fit");
    expect(fallback).toHaveLength(1);
    expect(fallback[0]).toEqual(buildSocialAccountEntry("instagram_reels", "salsa.fit"));
    expect(fallback[0]?.url).toBe("https://www.instagram.com/salsa.fit/");
  });
});

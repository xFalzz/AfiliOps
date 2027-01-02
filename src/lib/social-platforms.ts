export const SOCIAL_PLATFORM_IDS = [
  "tiktok_shop",
  "instagram_reels",
  "shopee_video",
  "youtube_shorts",
  "facebook",
  "x_twitter",
] as const;

export type SocialPlatformId = (typeof SOCIAL_PLATFORM_IDS)[number];

export interface SocialAccountEntry {
  readonly platform: SocialPlatformId;
  readonly username: string;
  readonly handle: string;
  readonly url: string;
}

export interface SocialAccountDraft {
  readonly platform: SocialPlatformId;
  readonly username: string;
}

export interface SocialPlatformMeta {
  readonly id: SocialPlatformId;
  readonly name: string;
  readonly shortName: string;
  readonly urlPrefixDisplay: string;
  readonly placeholder: string;
  readonly usesAtInUrl: boolean;
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformMeta[] = [
  {
    id: "tiktok_shop",
    name: "TikTok",
    shortName: "TikTok",
    urlPrefixDisplay: "tiktok.com/@",
    placeholder: "username.tiktok",
    usesAtInUrl: true,
  },
  {
    id: "instagram_reels",
    name: "Instagram",
    shortName: "Instagram",
    urlPrefixDisplay: "instagram.com/",
    placeholder: "username.ig",
    usesAtInUrl: false,
  },
  {
    id: "shopee_video",
    name: "Shopee",
    shortName: "Shopee",
    urlPrefixDisplay: "shopee.co.id/",
    placeholder: "nama_toko_atau_akun",
    usesAtInUrl: false,
  },
  {
    id: "youtube_shorts",
    name: "YouTube",
    shortName: "YouTube",
    urlPrefixDisplay: "youtube.com/@",
    placeholder: "ChannelAnda",
    usesAtInUrl: true,
  },
  {
    id: "facebook",
    name: "Facebook",
    shortName: "Facebook",
    urlPrefixDisplay: "facebook.com/",
    placeholder: "username.fb",
    usesAtInUrl: false,
  },
  {
    id: "x_twitter",
    name: "X (Twitter)",
    shortName: "X",
    urlPrefixDisplay: "x.com/",
    placeholder: "username_x",
    usesAtInUrl: false,
  },
] as const;

const PLATFORM_META_MAP: Readonly<Record<SocialPlatformId, SocialPlatformMeta>> = {
  tiktok_shop: SOCIAL_PLATFORMS[0]!,
  instagram_reels: SOCIAL_PLATFORMS[1]!,
  shopee_video: SOCIAL_PLATFORMS[2]!,
  youtube_shorts: SOCIAL_PLATFORMS[3]!,
  facebook: SOCIAL_PLATFORMS[4]!,
  x_twitter: SOCIAL_PLATFORMS[5]!,
};

export function isSocialPlatformId(raw: unknown): raw is SocialPlatformId {
  return (
    typeof raw === "string" &&
    (SOCIAL_PLATFORM_IDS as readonly string[]).includes(raw)
  );
}

export function normalizeSocialPlatformId(raw: unknown): SocialPlatformId {
  if (isSocialPlatformId(raw)) return raw;
  const lower = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (lower.includes("insta") || lower === "ig") return "instagram_reels";
  if (lower.includes("shopee")) return "shopee_video";
  if (lower.includes("youtube") || lower === "yt") return "youtube_shorts";
  if (lower.includes("facebook") || lower === "fb") return "facebook";
  if (lower === "x" || lower.includes("twitter")) return "x_twitter";
  return "tiktok_shop";
}

export function getSocialPlatformMeta(platform: unknown): SocialPlatformMeta {
  return PLATFORM_META_MAP[normalizeSocialPlatformId(platform)];
}

/**
 * Extracts a clean, safe username whether the creator types "@nadiaglow",
 * "nadiaglow", or pastes a full profile link like "https://www.tiktok.com/@nadiaglow?lang=id".
 */
export function extractCleanSocialUsername(rawInput: string): string {
  let val = rawInput.trim();
  if (!val) return "";

  // Strip protocol + known social hosts when user pastes a full profile URL
  const urlMatch = val.match(
    /^(?:https?:\/\/)?(?:www\.|m\.)?(?:tiktok\.com|instagram\.com|shopee\.co\.id|youtube\.com|youtu\.be|facebook\.com|fb\.com|x\.com|twitter\.com)\/(.+)$/i,
  );
  if (urlMatch?.[1]) {
    let path = urlMatch[1].split(/[?#]/)[0] ?? "";
    path = path.replace(/^\/+|\/+$/g, "");
    // Handle nested prefixes like youtube.com/c/name or instagram.com/username/reels
    const segments = path.split("/").filter(Boolean);
    if (segments[0] && ["c", "channel", "user", "shop"].includes(segments[0].toLowerCase()) && segments[1]) {
      val = segments[1];
    } else {
      val = segments[0] ?? "";
    }
  } else {
    val = val.split(/[?#\s]/)[0] ?? "";
  }

  val = val.replace(/^@+/, "").replace(/^\/+|\/+$/g, "");
  // Allow only safe URL username characters (letters, digits, dot, underscore, hyphen)
  val = val.replace(/[^a-zA-Z0-9._-]/g, "");
  // Prevent path traversal sequences
  val = val.replace(/\.{2,}/g, ".");
  return val.slice(0, 60);
}

export function buildSocialProfileUrl(
  platform: SocialPlatformId,
  rawUsername: string,
): string | null {
  const clean = extractCleanSocialUsername(rawUsername);
  if (clean.length < 1) return null;
  const encoded = encodeURIComponent(clean);

  switch (platform) {
    case "tiktok_shop":
      return `https://www.tiktok.com/@${encoded}`;
    case "instagram_reels":
      return `https://www.instagram.com/${encoded}/`;
    case "shopee_video":
      return `https://shopee.co.id/${encoded}`;
    case "youtube_shorts":
      return `https://www.youtube.com/@${encoded}`;
    case "facebook":
      return `https://www.facebook.com/${encoded}`;
    case "x_twitter":
      return `https://x.com/${encoded}`;
  }
}

export function buildSocialAccountEntry(
  platform: SocialPlatformId,
  rawUsername: string,
): SocialAccountEntry | null {
  const username = extractCleanSocialUsername(rawUsername);
  if (username.length < 2) return null;
  const url = buildSocialProfileUrl(platform, username);
  if (!url) return null;
  return {
    platform,
    username,
    handle: `@${username.toLowerCase()}`,
    url,
  };
}

export function sanitizeSocialAccounts(raw: unknown): SocialAccountEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<SocialPlatformId>();
  const result: SocialAccountEntry[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const platform = normalizeSocialPlatformId(rec.platform);
    if (seen.has(platform)) continue;

    const rawUser =
      typeof rec.username === "string"
        ? rec.username
        : typeof rec.handle === "string"
          ? rec.handle
          : "";
    const entry = buildSocialAccountEntry(platform, rawUser);
    if (!entry) continue;
    seen.add(platform);
    result.push(entry);
  }

  return result;
}

export function resolveSocialAccountsWithFallback(
  accounts: readonly SocialAccountEntry[] | unknown,
  fallbackPlatform?: string | null,
  fallbackHandle?: string | null,
): SocialAccountEntry[] {
  const cleaned = sanitizeSocialAccounts(accounts);
  if (cleaned.length > 0) return cleaned;

  if (fallbackHandle && fallbackHandle.trim().length >= 2) {
    const entry = buildSocialAccountEntry(
      normalizeSocialPlatformId(fallbackPlatform),
      fallbackHandle,
    );
    if (entry) return [entry];
  }

  return [];
}

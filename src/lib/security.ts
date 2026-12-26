import { ApiError } from "./errors";
import { getRateLimitPerMin, type EnvSource } from "./env";

export const MAX_VIDEO_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Verify genuine MP4 (ISO BMFF 'ftyp' at byte offset 4) or WebM (EBML 1A 45 DF A3).
 * Never trust filename extension or client MIME header alone.
 */
export function validateMediaMagicBytes(bytes: Uint8Array, mimeType: string): {
  readonly valid: boolean;
  readonly detectedFormat: "mp4" | "webm" | "unknown";
  readonly reason?: string;
} {
  if (bytes.byteLength === 0) {
    return { valid: false, detectedFormat: "unknown", reason: "File media kosong (0 bytes)." };
  }
  if (bytes.byteLength > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      detectedFormat: "unknown",
      reason: `Ukuran file ${(bytes.byteLength / (1024 * 1024)).toFixed(1)} MB melebihi batas maksimal 12 MB.`,
    };
  }
  if (bytes.byteLength < 12) {
    return { valid: false, detectedFormat: "unknown", reason: "Header media terlalu pendek / tidak valid." };
  }

  // ISO BMFF MP4 signature: bytes 4..7 === "ftyp" (0x66 0x74 0x79 0x70)
  const isMp4 =
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70;

  // WebM / Matroska EBML header: 0x1A 0x45 0xDF 0xA3
  const isWebm =
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3;

  if (isMp4 && (mimeType === "video/mp4" || mimeType === "")) {
    return { valid: true, detectedFormat: "mp4" };
  }
  if (isWebm && (mimeType === "video/webm" || mimeType === "")) {
    return { valid: true, detectedFormat: "webm" };
  }
  if (isMp4 || isWebm) {
    return {
      valid: false,
      detectedFormat: isMp4 ? "mp4" : "webm",
      reason: `MIME type '${mimeType}' tidak sesuai dengan magic bytes file.`,
    };
  }
  return {
    valid: false,
    detectedFormat: "unknown",
    reason: "Magic bytes bukan MP4 (ftyp) atau WebM yang valid. File ditolak demi keamanan.",
  };
}

/**
 * Neutralize Excel/Sheets CSV Formula Injection (=, +, -, @, TAB, CR).
 */
export function escapeCsvField(raw: string): string {
  const str = String(raw ?? "");
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Redact PII (emails, Indonesian phone numbers, NIK-like 16-digit IDs) before LLM calls or logs.
 */
export function redactPiiText(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/(?:\+62|62|0)8[1-9][0-9]{7,11}/g, "[REDACTED_PHONE]")
    .replace(/\b\d{16}\b/g, "[REDACTED_NIK]");
}

/**
 * Restrict companion / local bridge URLs strictly to loopback (SSRF defense).
 */
export function parseSafeLoopbackHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== "127.0.0.1" && host !== "localhost" && host !== "::1") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function enforceRateLimit(
  request: Request,
  scope: string,
  env: EnvSource = process.env,
): void {
  if (env.NODE_ENV === "test" && env.ENFORCE_TEST_RATE_LIMIT !== "1") {
    return;
  }
  const limit = getRateLimitPerMin(env);
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const existing = rateBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return;
  }
  if (existing.count >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    throw new ApiError(
      429,
      "RATE_LIMIT_EXCEEDED",
      `Batas permintaan terlampaui. Coba lagi dalam ${retryAfterSec} detik.`,
      { retryAfterSec },
    );
  }
  existing.count += 1;
}

export function resetRateLimiterForTests(): void {
  rateBuckets.clear();
}

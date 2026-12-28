export type PayoutMethod = "bank" | "ewallet";

export interface PayoutAccountInfo {
  readonly method: PayoutMethod;
  readonly provider: string;
  readonly accountNumber: string;
  readonly accountHolderName: string;
}

export interface NotificationPreferences {
  readonly revisionAlerts: boolean;
  readonly payoutAlerts: boolean;
  readonly applicationAlerts: boolean;
  readonly weeklyDigest: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  revisionAlerts: true,
  payoutAlerts: true,
  applicationAlerts: true,
  weeklyDigest: true,
};

export const INDONESIA_BANK_PROVIDERS = [
  "BCA",
  "Mandiri",
  "BRI",
  "BNI",
  "BSI",
  "CIMB Niaga",
  "SeaBank",
  "Bank Jago",
  "Permata",
] as const;

export const INDONESIA_EWALLET_PROVIDERS = [
  "GoPay",
  "OVO",
  "DANA",
  "ShopeePay",
  "LinkAja",
] as const;

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Jakarta", label: "WIB (Jakarta, UTC+7)" },
  { value: "Asia/Makassar", label: "WITA (Makassar / Bali, UTC+8)" },
  { value: "Asia/Jayapura", label: "WIT (Jayapura, UTC+9)" },
] as const;

export function normalizePhoneNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9+]/g, "").trim();
  if (!digits) return null;
  if (digits.startsWith("+62")) {
    const clean = digits.slice(1).replace(/[^0-9]/g, "");
    return clean.length >= 10 && clean.length <= 15 ? `+${clean}` : null;
  }
  if (digits.startsWith("62")) {
    const clean = digits.replace(/[^0-9]/g, "");
    return clean.length >= 10 && clean.length <= 15 ? `+${clean}` : null;
  }
  if (digits.startsWith("0")) {
    const clean = `62${digits.slice(1).replace(/[^0-9]/g, "")}`;
    return clean.length >= 10 && clean.length <= 15 ? `+${clean}` : null;
  }
  const onlyDigits = digits.replace(/[^0-9]/g, "");
  return onlyDigits.length >= 9 && onlyDigits.length <= 15 ? `+${onlyDigits}` : null;
}

export function buildWhatsAppUrl(phone: string | null | undefined): string | null {
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized.replace(/^\+/, "")}`;
}

export function sanitizeNotificationPreferences(raw: unknown): NotificationPreferences {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    revisionAlerts:
      typeof obj.revisionAlerts === "boolean"
        ? obj.revisionAlerts
        : DEFAULT_NOTIFICATION_PREFERENCES.revisionAlerts,
    payoutAlerts:
      typeof obj.payoutAlerts === "boolean"
        ? obj.payoutAlerts
        : DEFAULT_NOTIFICATION_PREFERENCES.payoutAlerts,
    applicationAlerts:
      typeof obj.applicationAlerts === "boolean"
        ? obj.applicationAlerts
        : DEFAULT_NOTIFICATION_PREFERENCES.applicationAlerts,
    weeklyDigest:
      typeof obj.weeklyDigest === "boolean"
        ? obj.weeklyDigest
        : DEFAULT_NOTIFICATION_PREFERENCES.weeklyDigest,
  };
}

export function sanitizePayoutAccount(raw: unknown): PayoutAccountInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const method: PayoutMethod = obj.method === "ewallet" ? "ewallet" : "bank";
  const provider = typeof obj.provider === "string" ? obj.provider.trim().slice(0, 48) : "";
  const accountNumber =
    typeof obj.accountNumber === "string"
      ? obj.accountNumber.replace(/[^0-9A-Za-z-]/g, "").slice(0, 32)
      : "";
  const accountHolderName =
    typeof obj.accountHolderName === "string"
      ? obj.accountHolderName.trim().slice(0, 120)
      : "";

  if (!provider || accountNumber.length < 5 || accountHolderName.length < 2) {
    return null;
  }

  return {
    method,
    provider,
    accountNumber,
    accountHolderName,
  };
}

export function sanitizeTimezone(raw: unknown): string {
  if (
    typeof raw === "string" &&
    TIMEZONE_OPTIONS.some((opt) => opt.value === raw.trim())
  ) {
    return raw.trim();
  }
  return "Asia/Jakarta";
}

export function computeProfileCompleteness(params: {
  readonly fullName: string;
  readonly phone: string | null;
  readonly bio: string;
  readonly avatarUrl: string | null;
  readonly isCreatorLike: boolean;
  readonly socialCount: number;
  readonly hasPayoutAccount: boolean;
}): {
  readonly percentage: number;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly missingLabels: readonly string[];
} {
  const checks: { readonly label: string; readonly done: boolean }[] = [
    { label: "Nama lengkap", done: params.fullName.trim().length >= 2 },
    { label: "Nomor WhatsApp", done: Boolean(params.phone) },
    { label: "Bio / jabatan singkat", done: params.bio.trim().length >= 5 },
    { label: "Foto profil", done: Boolean(params.avatarUrl) },
  ];

  if (params.isCreatorLike) {
    checks.push(
      { label: "Akun sosial media", done: params.socialCount > 0 },
      { label: "Rekening pencairan komisi", done: params.hasPayoutAccount },
    );
  }

  const completedCount = checks.filter((c) => c.done).length;
  const totalCount = checks.length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  const missingLabels = checks.filter((c) => !c.done).map((c) => c.label);

  return { percentage, completedCount, totalCount, missingLabels };
}

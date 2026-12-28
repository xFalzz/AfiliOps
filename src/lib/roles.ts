export const APP_ROLES = ["owner", "admin", "kreator", "developer"] as const;

export type AppRole = (typeof APP_ROLES)[number];

export interface RoleMeta {
  readonly id: AppRole;
  readonly label: string;
  readonly shortLabel: string;
  readonly dashboardPath: string;
  readonly loginTitle: string;
  readonly loginDescription: string;
  readonly needsCreatorHandle: boolean;
  readonly accentHint: string;
}

export const ROLE_META: Readonly<Record<AppRole, RoleMeta>> = {
  owner: {
    id: "owner",
    label: "Owner Brand",
    shortLabel: "Owner",
    dashboardPath: "/dashboard/owner",
    loginTitle: "Portal Owner Brand",
    loginDescription:
      "Kendali penuh kampanye, persetujuan pencairan komisi, aturan brand, dan manajemen peran tim.",
    needsCreatorHandle: false,
    accentHint: "Pengambil keputusan utama",
  },
  admin: {
    id: "admin",
    label: "Admin Operasional",
    shortLabel: "Admin",
    dashboardPath: "/dashboard/admin",
    loginTitle: "Portal Admin Operasional",
    loginDescription:
      "Kelola pemeriksaan video harian, daftar kreator, laporan penjualan, dan persetujuan revisi konten.",
    needsCreatorHandle: false,
    accentHint: "Operasional harian",
  },
  kreator: {
    id: "kreator",
    label: "Kreator & Afiliator",
    shortLabel: "Kreator & Afiliator",
    dashboardPath: "/dashboard/kreator",
    loginTitle: "Portal Kreator & Afiliator",
    loginDescription:
      "Unggah draf video promosi, terima panduan revisi per detik, pantau komisi bersih, dan unduh slip pembayaran Anda.",
    needsCreatorHandle: true,
    accentHint: "Konten video & komisi",
  },
  developer: {
    id: "developer",
    label: "Developer",
    shortLabel: "Developer",
    dashboardPath: "/dashboard/developer",
    loginTitle: "Developer Console",
    loginDescription:
      "Observability sistem, status koneksi database & Realtime, log eksekusi agen AI, dan diagnostik API.",
    needsCreatorHandle: false,
    accentHint: "Diagnostik & teknis",
  },
};

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && (APP_ROLES as readonly string[]).includes(value);
}

export function normalizeAppRole(value: unknown, fallback: AppRole = "kreator"): AppRole {
  if (typeof value === "string") {
    const clean = value.trim().toLowerCase();
    if (clean === "affiliator") return "kreator";
    if (isAppRole(clean)) return clean;
  }
  return fallback;
}

export function getDashboardPathForRole(role: AppRole): string {
  return ROLE_META[role].dashboardPath;
}

export function getRoleFromDashboardPath(pathname: string): AppRole | null {
  if (pathname === "/dashboard/affiliator" || pathname.startsWith("/dashboard/affiliator/")) {
    return "kreator";
  }
  for (const role of APP_ROLES) {
    const prefix = ROLE_META[role].dashboardPath;
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return role;
    }
  }
  return null;
}

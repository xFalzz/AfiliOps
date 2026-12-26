export type AppRole = "creator" | "admin" | "owner" | "developer";

export type WorkspaceSection =
  | "overview"
  | "clips"
  | "finance"
  | "approvals"
  | "governance"
  | "developer";

export interface RoleProfile {
  readonly id: AppRole;
  readonly label: string;
  readonly shortLabel: string;
  readonly personaName: string;
  readonly personaTitle: string;
  readonly personaInitials: string;
  readonly activeCreatorHandle?: string;
  readonly routePath: string;
  readonly welcomeTitle: string;
  readonly welcomeSubtitle: string;
  readonly navItems: readonly {
    readonly id: WorkspaceSection;
    readonly label: string;
    readonly icon: "home" | "video" | "wallet" | "check" | "sliders" | "terminal";
  }[];
}

export const ROLE_PROFILES: Readonly<Record<AppRole, RoleProfile>> = {
  creator: {
    id: "creator",
    label: "Clipper & Afiliator",
    shortLabel: "Kreator",
    personaName: "Nadia Glow",
    personaTitle: "Clipper & Afiliator · @nadia.glow",
    personaInitials: "NG",
    activeCreatorHandle: "@nadia.glow",
    routePath: "/creator",
    welcomeTitle: "Halo, Nadia",
    welcomeSubtitle:
      "Pantau penghasilan komisi, status review klip video terbaru, dan panduan perbaikan cepat sebelum tayang.",
    navItems: [
      { id: "overview", label: "Beranda", icon: "home" },
      { id: "clips", label: "Klip & Pengajuan", icon: "video" },
      { id: "finance", label: "Dompet & Komisi", icon: "wallet" },
    ],
  },
  admin: {
    id: "admin",
    label: "Admin Operasional",
    shortLabel: "Admin",
    personaName: "Rina Pratama",
    personaTitle: "Affiliate Operations Admin",
    personaInitials: "RP",
    routePath: "/admin",
    welcomeTitle: "Operasional Kampanye",
    welcomeSubtitle:
      "Kelola kurasi klip dari clipper dan afiliator, tinjau persetujuan revisi, serta proses rekonsiliasi pencairan komisi.",
    navItems: [
      { id: "overview", label: "Ringkasan", icon: "home" },
      { id: "clips", label: "Studio Review Klip", icon: "video" },
      { id: "approvals", label: "Pusat Persetujuan", icon: "check" },
      { id: "finance", label: "Keuangan & Pencairan", icon: "wallet" },
    ],
  },
  owner: {
    id: "owner",
    label: "Brand Owner",
    shortLabel: "Owner",
    personaName: "Ardian Kusuma",
    personaTitle: "Owner · GlowSerum Indonesia",
    personaInitials: "AK",
    routePath: "/owner",
    welcomeTitle: "Ringkasan Eksekutif",
    welcomeSubtitle:
      "Pantau performa penjualan afiliasi, perlindungan kas dari retur, persetujuan pencairan besar, dan kebijakan otomatisasi brand.",
    navItems: [
      { id: "overview", label: "Ringkasan", icon: "home" },
      { id: "finance", label: "Keuangan & Proteksi Kas", icon: "wallet" },
      { id: "approvals", label: "Persetujuan Eksekutif", icon: "check" },
      { id: "governance", label: "Kebijakan & Audit", icon: "sliders" },
    ],
  },
  developer: {
    id: "developer",
    label: "Developer Console",
    shortLabel: "Developer",
    personaName: "Nawfal Engineer",
    personaTitle: "Platform & AI Engineer",
    personaInitials: "NE",
    routePath: "/developer",
    welcomeTitle: "Developer & AI Console",
    welcomeSubtitle:
      "Pantau telemetri Gemini Interactions API, jejak tool calling SSE, kontrak CutFixDirective Luna Studio, dan sinkronisasi 9 tabel Supabase.",
    navItems: [
      { id: "developer", label: "AI & Sistem", icon: "terminal" },
      { id: "clips", label: "Inspector Review AI", icon: "video" },
      { id: "governance", label: "Policy & Audit Log", icon: "sliders" },
      { id: "overview", label: "Pratinjau Analitik", icon: "home" },
    ],
  },
};

export const ROLE_ORDER: readonly AppRole[] = ["creator", "admin", "owner", "developer"];

export function parseAppRole(raw: string | null | undefined, fallback: AppRole = "owner"): AppRole {
  if (raw === "creator" || raw === "admin" || raw === "owner" || raw === "developer") {
    return raw;
  }
  return fallback;
}

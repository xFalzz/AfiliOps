"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { BrandRecord, CampaignRecord } from "@/db/types";
import { useSupabaseRealtime, type RealtimeStatus } from "@/hooks/useSupabaseRealtime";
import { ROLE_META } from "@/lib/roles";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { HelpGuideTrigger } from "./HelpGuideModal";
import { OverviewTab } from "./OverviewTab";
import type { AuthUserDto, DashboardBootstrapState, WorkspaceTab } from "./types";

function TabModuleSkeleton() {
  return (
    <div
      className="panel"
      aria-busy="true"
      style={{ minHeight: "16rem", display: "grid", placeItems: "center" }}
    >
      <span className="muted" style={{ fontSize: "0.875rem" }}>
        Memuat modul ruang kerja...
      </span>
    </div>
  );
}

const ApprovalsTab = dynamic(
  () => import("./ApprovalsTab").then((m) => m.ApprovalsTab),
  { loading: TabModuleSkeleton },
);
const AuditLogsTab = dynamic(
  () => import("./AuditLogsTab").then((m) => m.AuditLogsTab),
  { loading: TabModuleSkeleton },
);
const ComplianceTab = dynamic(
  () => import("./ComplianceTab").then((m) => m.ComplianceTab),
  { loading: TabModuleSkeleton },
);
const CreatorsTab = dynamic(
  () => import("./CreatorsTab").then((m) => m.CreatorsTab),
  { loading: TabModuleSkeleton },
);
const PayoutsTab = dynamic(
  () => import("./PayoutsTab").then((m) => m.PayoutsTab),
  { loading: TabModuleSkeleton },
);
const PoliciesTab = dynamic(
  () => import("./PoliciesTab").then((m) => m.PoliciesTab),
  { loading: TabModuleSkeleton },
);
const ProfileSettingsPanel = dynamic(
  () => import("./ProfileSettingsPanel").then((m) => m.ProfileSettingsPanel),
  { loading: TabModuleSkeleton },
);
const TeamTab = dynamic(
  () => import("./TeamTab").then((m) => m.TeamTab),
  { loading: TabModuleSkeleton },
);

interface NavGroup {
  readonly label: string;
  readonly items: readonly {
    readonly id: WorkspaceTab;
    readonly label: string;
    readonly shortLabel: string;
  }[];
}

const OWNER_NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Utama",
    items: [
      { id: "overview", label: "Ringkasan Bisnis", shortLabel: "Ringkasan" },
      { id: "approvals", label: "Perlu Persetujuan", shortLabel: "Persetujuan" },
      { id: "payouts", label: "Laporan Komisi", shortLabel: "Komisi" },
      { id: "compliance", label: "Pemeriksaan Video", shortLabel: "Video" },
      { id: "creators", label: "Daftar Kreator", shortLabel: "Kreator" },
    ],
  },
  {
    label: "Kendali Brand",
    items: [
      { id: "policies", label: "Aturan Brand", shortLabel: "Aturan" },
      { id: "team", label: "Tim & Undangan", shortLabel: "Tim" },
      { id: "audit", label: "Riwayat Aktivitas", shortLabel: "Riwayat" },
      { id: "profile", label: "Pengaturan Profil", shortLabel: "Profil" },
    ],
  },
];

const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Operasional Harian",
    items: [
      { id: "compliance", label: "Pemeriksaan Video", shortLabel: "Video" },
      { id: "approvals", label: "Antrean Revisi", shortLabel: "Persetujuan" },
      { id: "creators", label: "Daftar Kreator", shortLabel: "Kreator" },
      { id: "payouts", label: "Laporan Penjualan", shortLabel: "Komisi" },
    ],
  },
  {
    label: "Pemantauan",
    items: [
      { id: "overview", label: "Ringkasan Kampanye", shortLabel: "Ringkasan" },
      { id: "team", label: "Undangan & Lamaran", shortLabel: "Lamaran" },
      { id: "audit", label: "Riwayat Aktivitas", shortLabel: "Riwayat" },
      { id: "profile", label: "Pengaturan Profil", shortLabel: "Profil" },
    ],
  },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  overview: "Ringkasan Kampanye",
  compliance: "Pemeriksaan Video Kreator",
  creators: "Daftar Kreator Afiliasi",
  payouts: "Laporan & Pembayaran Komisi",
  approvals: "Perlu Persetujuan Anda",
  policies: "Aturan & Preferensi Brand",
  team: "Tim, Undangan & Lamaran",
  audit: "Riwayat Aktivitas",
  profile: "Pengaturan Profil & Akun",
};

const EMPTY_STATE: DashboardBootstrapState = {
  activeBrand: null,
  campaigns: [],
  activeCampaign: null,
  creators: [],
  rulebooks: [],
  summary: null,
  companion: null,
  submissions: [],
  batches: [],
  payoutSummary: null,
  approvals: [],
  exceptions: [],
  auditLogs: [],
  latestRun: null,
};

function getSystemScheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredScheme(): "system" | "light" | "dark" {
  try {
    const val = localStorage.getItem("color-scheme");
    if (val === "light" || val === "dark") return val;
  } catch {
    // Ignore storage access errors.
  }
  return "system";
}

function subscribeSystemScheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

const themeListeners = new Set<() => void>();

function notifyThemeListeners(): void {
  for (const fn of themeListeners) fn();
}

function subscribeThemeStorage(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  themeListeners.add(onStoreChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === "color-scheme") onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    themeListeners.delete(onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

function applySchemeMeta(setting: "system" | "light" | "dark"): void {
  if (typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = setting === "system" ? "light dark" : setting;
  }
}

function syncStatusMeta(status: RealtimeStatus): { label: string; cls: string; live: boolean } {
  if (status === "SUBSCRIBED") {
    return { label: "Sinkron Langsung", cls: "status-safe", live: true };
  }
  if (status === "CONNECTING") {
    return { label: "Menyambungkan...", cls: "status-hitl", live: false };
  }
  return { label: "Segarkan Manual", cls: "", live: false };
}

function NavIcon({ id }: { readonly id: WorkspaceTab }) {
  switch (id) {
    case "overview":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="3" width="8" height="5" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="10" width="8" height="11" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3" y="13" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case "compliance":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M10 9.5L15 12L10 14.5V9.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case "creators":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="9" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 19C3.5 15.8 6 14 9 14C12 14 14.5 15.8 15 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 11C17.8 11 19 9.7 19 8C19 6.3 17.8 5 16 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M17.5 14.5C19.5 15 20.8 16.5 21 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "payouts":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 10H21" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7 15H11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "approvals":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L4 6.5V12C4 16.8 7.4 20.4 12 21.5C16.6 20.4 20 16.8 20 12V6.5L12 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8.5 12.2L10.8 14.5L15.8 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "policies":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9" cy="7" r="2" fill="currentColor" />
          <circle cx="15" cy="12" r="2" fill="currentColor" />
          <circle cx="11" cy="17" r="2" fill="currentColor" />
        </svg>
      );
    case "team":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 19C3.6 16 6 14.5 9 14.5C12 14.5 14.4 16 15 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 10H21M18.5 7.5V12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "audit":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M7 4H17L20 7V20H4V4H7Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8 11H16M8 15H13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "profile":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4 20C4 16.7 7.6 14 12 14C16.4 14 20 16.7 20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

interface AfiliOpsDashboardAppProps {
  readonly initialUser: AuthUserDto;
  readonly portalRole: "owner" | "admin";
}

export function AfiliOpsDashboardApp({
  initialUser,
  portalRole,
}: AfiliOpsDashboardAppProps) {
  const router = useRouter();
  const isOwner = portalRole === "owner";
  const navGroups = isOwner ? OWNER_NAV_GROUPS : ADMIN_NAV_GROUPS;
  const flatNavItems = navGroups.flatMap((g) => g.items);

  const [user, setUser] = useState<AuthUserDto>(initialUser);
  const [availableBrands, setAvailableBrands] = useState<BrandRecord[]>(
    () => [...(initialUser.availableBrands ?? [])],
  );
  const [activeBrand, setActiveBrand] = useState<BrandRecord | null>(
    initialUser.activeBrand ?? null,
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    isOwner ? "overview" : "compliance",
  );
  const [state, setState] = useState<DashboardBootstrapState>({
    ...EMPTY_STATE,
    activeBrand: initialUser.activeBrand ?? null,
  });
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);

  // Create Brand Modal
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const brandDialogRef = useRef<HTMLDialogElement | null>(null);
  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandNiche, setNewBrandNiche] = useState("skincare");
  const [isCreatingBrand, setIsCreatingBrand] = useState(false);
  const [brandFormError, setBrandFormError] = useState<string | null>(null);

  // Create Campaign Modal
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const campaignDialogRef = useRef<HTMLDialogElement | null>(null);
  const [newCampName, setNewCampName] = useState("");
  const [newCampNiche, setNewCampNiche] = useState("");
  const [newCampPreset, setNewCampPreset] =
    useState<CampaignRecord["rulebookPreset"]>("skincare_anti_overclaim");
  const [newCampPublic, setNewCampPublic] = useState(false);
  const [isCreatingCamp, setIsCreatingCamp] = useState(false);
  const [campFormError, setCampFormError] = useState<string | null>(null);

  const selectedCampaignIdRef = useRef(selectedCampaignId);
  useEffect(() => {
    selectedCampaignIdRef.current = selectedCampaignId;
  }, [selectedCampaignId]);

  const themeSetting = useSyncExternalStore<"system" | "light" | "dark">(
    subscribeThemeStorage,
    readStoredScheme,
    () => "system",
  );
  const systemScheme = useSyncExternalStore<"light" | "dark">(
    subscribeSystemScheme,
    getSystemScheme,
    () => "light",
  );

  function showToast(msg: string) {
    setToast(msg);
  }

  const fetchAllData = useCallback(
    async (opts?: { forceAiPost?: boolean; campaignIdOverride?: string }) => {
      try {
        const brandRes = await fetch("/api/brands", { cache: "no-store" });
        if (brandRes.status === 401) {
          router.push("/login");
          return;
        }
        const brandJson = await brandRes.json();
        const currentBrand: BrandRecord | null = brandJson.activeBrand ?? null;
        const brandsList: BrandRecord[] = brandJson.availableBrands ?? [];
        setActiveBrand(currentBrand);
        setAvailableBrands(brandsList);

        if (!currentBrand) {
          setSelectedCampaignId("");
          setSelectedSubmissionId("");
          setLoadError(null);
          setState({ ...EMPTY_STATE, activeBrand: null });
          return;
        }

        const [campRes, creatorRes] = await Promise.all([
          fetch("/api/campaigns", { cache: "no-store" }),
          fetch("/api/creators", { cache: "no-store" }),
        ]);

        if (campRes.status === 401 || creatorRes.status === 401) {
          router.push("/login");
          return;
        }
        if (!campRes.ok || !creatorRes.ok) {
          throw new Error("Gagal memuat data kampanye brand. Coba segarkan kembali.");
        }

        const [campJson, creatorJson] = await Promise.all([campRes.json(), creatorRes.json()]);
        const campaignsList: CampaignRecord[] = campJson.campaigns ?? [];
        const rulebooks = campJson.rulebooks ?? [];
        const creatorsList = creatorJson.creators ?? [];

        const requestedCampId = opts?.campaignIdOverride ?? selectedCampaignIdRef.current;
        const activeCampaign =
          campaignsList.find((c) => c.id === requestedCampId) ?? campaignsList[0] ?? null;

        if (!activeCampaign) {
          setSelectedCampaignId("");
          setSelectedSubmissionId("");
          setLoadError(null);
          setState({
            ...EMPTY_STATE,
            activeBrand: currentBrand,
            campaigns: campaignsList,
            activeCampaign: null,
            creators: creatorsList,
            rulebooks,
          });
          return;
        }

        setSelectedCampaignId(activeCampaign.id);
        const qs = `?campaignId=${encodeURIComponent(activeCampaign.id)}`;

        const [dashRes, subRes, payRes, appRes, excRes, logRes] = await Promise.all([
          fetch(`/api/dashboard/ai-summary${qs}`, {
            method: opts?.forceAiPost ? "POST" : "GET",
            cache: "no-store",
          }),
          fetch(`/api/submissions${qs}`, { cache: "no-store" }),
          fetch(`/api/payout-batches${qs}`, { cache: "no-store" }),
          fetch(`/api/approvals${qs}`, { cache: "no-store" }),
          fetch(`/api/exceptions${qs}`, { cache: "no-store" }),
          fetch(`/api/audit-logs${qs}`, { cache: "no-store" }),
        ]);

        if (!dashRes.ok || !subRes.ok || !payRes.ok || !appRes.ok) {
          throw new Error("Sebagian data gagal dimuat. Klik Muat Ulang untuk mencoba kembali.");
        }

        const [dashJson, subJson, payJson, appJson, excJson, logJson] = await Promise.all([
          dashRes.json(),
          subRes.json(),
          payRes.json(),
          appRes.json(),
          excRes.json(),
          logRes.json(),
        ]);

        const submissions = subJson.submissions ?? [];
        let latestRun = null;
        if (submissions[0]?.id) {
          const detailRes = await fetch(`/api/submissions/${submissions[0].id}`, {
            cache: "no-store",
          });
          if (detailRes.ok) {
            const detailJson = await detailRes.json();
            latestRun = detailJson.latestRun ?? null;
          }
        }

        setLoadError(null);
        setState({
          activeBrand: currentBrand,
          campaigns: campaignsList,
          activeCampaign,
          creators: creatorsList,
          rulebooks,
          summary: dashJson.summary ?? null,
          companion: dashJson.companion ?? null,
          submissions,
          batches: payJson.batches ?? [],
          payoutSummary: payJson.summary ?? null,
          approvals: appJson.approvals ?? [],
          exceptions: excJson.exceptions ?? [],
          auditLogs: logJson.auditLogs ?? [],
          latestRun,
        });

        setSelectedSubmissionId((prev) =>
          prev && submissions.some((s: { id: string }) => s.id === prev)
            ? prev
            : submissions[0]?.id ?? "",
        );
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : "Gagal memuat data dasbor. Silakan coba lagi.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [router, setSelectedSubmissionId],
  );

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void fetchAllData();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [fetchAllData]);

  const { status: realtimeStatus } = useSupabaseRealtime({
    enabled: true,
    brandId: activeBrand?.id ?? null,
    onDatabaseChange: () => {
      void fetchAllData();
    },
  });

  useEffect(() => {
    applySchemeMeta(themeSetting);
  }, [themeSetting]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const focusables = Array.from(
      sidebar.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled)',
      ),
    ).filter((el) => el.offsetParent !== null);

    focusables[0]?.focus();

    const mq = window.matchMedia("(min-width: 1025px)");
    const onResize = (ev: MediaQueryListEvent) => {
      if (ev.matches) setMobileDrawerOpen(false);
    };
    mq.addEventListener("change", onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileDrawerOpen(false);
        mobileMenuBtnRef.current?.focus();
        return;
      }
      if (e.key === "Tab" && focusables.length > 0) {
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      mq.removeEventListener("change", onResize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileDrawerOpen]);

  useEffect(() => {
    const dlg = campaignDialogRef.current;
    if (!dlg) return;
    if (campaignModalOpen && !dlg.open) dlg.showModal();
    else if (!campaignModalOpen && dlg.open) dlg.close();
  }, [campaignModalOpen]);

  useEffect(() => {
    const dlg = brandDialogRef.current;
    if (!dlg) return;
    if (brandModalOpen && !dlg.open) dlg.showModal();
    else if (!brandModalOpen && dlg.open) dlg.close();
  }, [brandModalOpen]);

  const effectiveScheme: "light" | "dark" =
    themeSetting === "system" ? systemScheme : themeSetting;

  function handleHeaderThemeToggle() {
    const target: "light" | "dark" = effectiveScheme === "dark" ? "light" : "dark";
    const sys = getSystemScheme();
    try {
      if (target === sys) {
        localStorage.removeItem("color-scheme");
        applySchemeMeta("system");
      } else {
        localStorage.setItem("color-scheme", target);
        applySchemeMeta(target);
      }
    } catch {
      // Ignore storage access errors.
    }
    notifyThemeListeners();
  }

  function handleSettingsThemeChange(next: "system" | "light" | "dark") {
    try {
      if (next === "system") localStorage.removeItem("color-scheme");
      else localStorage.setItem("color-scheme", next);
    } catch {
      // Ignore storage access errors.
    }
    applySchemeMeta(next);
    notifyThemeListeners();
  }

  function navigateTo(tab: WorkspaceTab, submissionId?: string) {
    if (submissionId) setSelectedSubmissionId(submissionId);
    setActiveTab(tab);
    setMobileDrawerOpen(false);
  }

  async function handleSwitchBrand(nextBrandId: string) {
    if (!nextBrandId || nextBrandId === activeBrand?.id) return;
    setIsLoading(true);
    try {
      const res = await fetch("/api/brands/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: nextBrandId }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal berpindah brand.");
      }
      setSelectedCampaignId("");
      setSelectedSubmissionId("");
      await fetchAllData({ campaignIdOverride: "" });
      showToast(`Berpindah ke ruang kerja ${json.activeBrand?.name ?? "brand"}.`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Gagal berpindah brand.");
      setIsLoading(false);
    }
  }

  async function handleCreateBrand(e: React.FormEvent) {
    e.preventDefault();
    setBrandFormError(null);
    setIsCreatingBrand(true);
    try {
      const res = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newBrandName.trim(), niche: newBrandNiche }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal membuat brand baru.");
      setNewBrandName("");
      setBrandModalOpen(false);
      setSelectedCampaignId("");
      await fetchAllData({ campaignIdOverride: "" });
      showToast(`Brand '${json.brand.name}' berhasil dibuat beserta kode undangannya.`);
    } catch (err) {
      setBrandFormError(err instanceof Error ? err.message : "Gagal membuat brand.");
    } finally {
      setIsCreatingBrand(false);
    }
  }

  async function handleRefreshAi() {
    setIsAnalyzingAi(true);
    await fetchAllData({ forceAiPost: true });
    setIsAnalyzingAi(false);
    showToast("Ringkasan kampanye berhasil diperbarui.");
  }

  async function handleSwitchCampaign(nextCampaignId: string) {
    setSelectedCampaignId(nextCampaignId);
    setSelectedSubmissionId("");
    setIsLoading(true);
    await fetchAllData({ campaignIdOverride: nextCampaignId });
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setCampFormError(null);
    setIsCreatingCamp(true);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCampName.trim(),
          niche: newCampNiche.trim() || activeBrand?.niche || "Produk Umum",
          rulebookPreset: newCampPreset,
          isPublic: newCampPublic,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal membuat kampanye baru.");
      setNewCampName("");
      setNewCampNiche("");
      setNewCampPublic(false);
      setCampaignModalOpen(false);
      await fetchAllData({ campaignIdOverride: data.campaign.id });
      showToast(`Kampanye '${data.campaign.name}' berhasil dibuat.`);
    } catch (err) {
      setCampFormError(err instanceof Error ? err.message : "Gagal membuat kampanye.");
    } finally {
      setIsCreatingCamp(false);
    }
  }

  async function handleChangeRulebook(presetId: CampaignRecord["rulebookPreset"]) {
    if (!state.activeCampaign) return;
    const res = await fetch(`/api/campaigns/${state.activeCampaign.id}/policy`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rulebookPreset: presetId }),
    });
    if (res.ok) {
      await fetchAllData();
      showToast("Standar pemeriksaan produk berhasil diperbarui.");
    }
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (supabase) await supabase.auth.signOut();
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  async function handleRefreshCompanion() {
    try {
      const res = await fetch("/api/local-engine/status", { cache: "no-store" });
      if (!res.ok) return;
      const nextCompanion = await res.json();
      setState((prev) => ({ ...prev, companion: nextCompanion }));
      showToast(
        nextCompanion.available
          ? "Editor Video Luna terdeteksi dan siap digunakan."
          : "Mode browser aktif. Editor Video Luna belum menyala di komputer Anda.",
      );
    } catch {
      showToast("Gagal memeriksa status Editor Video Luna.");
    }
  }

  async function handleDataMutated(message: string) {
    await fetchAllData();
    showToast(message);
  }

  const pendingHitlCount = state.approvals.filter(
    (a) => a.status === "WAITING_HUMAN_APPROVAL",
  ).length;
  const syncBadge = syncStatusMeta(realtimeStatus);

  return (
    <div
      className={`dashboard-shell ${sidebarCollapsed ? "is-sidebar-collapsed" : ""} ${
        mobileDrawerOpen ? "is-drawer-open" : ""
      }`}
    >
      {mobileDrawerOpen && (
        <div
          className="drawer-backdrop"
          aria-hidden="true"
          onClick={() => {
            setMobileDrawerOpen(false);
            mobileMenuBtnRef.current?.focus();
          }}
        />
      )}

      {/* Arah C Floating Left Rail */}
      <aside ref={sidebarRef} className="app-sidebar" aria-label="Menu navigasi AfiliOps">
        <div className="rail-surface">
          <div className="sidebar-brand-row">
            <a
              href="#main-content"
              className="brand-lockup"
              onClick={(e) => {
                e.preventDefault();
                navigateTo("overview");
              }}
            >
              <span className="brand-mark" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
                  <path d="M27.2 12.5H30.6V25.5L20.2 51H11.2L27.2 12.5Z" fill="currentColor" />
                  <path d="M33.4 12.5H36.8L52.8 51H43.8L33.4 25.5V12.5Z" fill="currentColor" />
                  <circle cx="32" cy="45.2" r="5" fill="currentColor" />
                </svg>
              </span>
              <span className="sidebar-label-text brand-name">AfiliOps</span>
            </a>

            <button
              type="button"
              className="sidebar-collapse-btn"
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? "Perluas menu samping" : "Ciutkan menu samping"}
              onClick={() => setSidebarCollapsed((c) => !c)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d={sidebarCollapsed ? "M9 6L15 12L9 18" : "M15 6L9 12L15 18"}
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <button
              type="button"
              className="sidebar-close-mobile-btn"
              aria-label="Tutup menu"
              onClick={() => {
                setMobileDrawerOpen(false);
                mobileMenuBtnRef.current?.focus();
              }}
            >
              Tutup
            </button>
          </div>

          {activeBrand && (
            <div className="sidebar-campaign-box">
              <div className="sidebar-group-title">Kampanye Brand</div>
              {state.campaigns.length > 0 ? (
                <>
                  <label htmlFor="sidebar-campaign-select" className="sr-only">
                    Pilih kampanye aktif
                  </label>
                  <select
                    id="sidebar-campaign-select"
                    className="select select-compact"
                    value={state.activeCampaign?.id ?? ""}
                    onChange={(e) => void handleSwitchCampaign(e.target.value)}
                  >
                    {state.campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <p className="text-xs muted">Belum ada kampanye aktif.</p>
              )}
              <button
                type="button"
                className="btn btn-sm btn-block"
                onClick={() => {
                  setCampFormError(null);
                  setCampaignModalOpen(true);
                }}
              >
                + Buat Kampanye
              </button>
            </div>
          )}

          <nav className="sidebar-nav" aria-label="Navigasi utama">
            {navGroups.map((group) => (
              <div key={group.label} className="sidebar-nav-group">
                <div className="sidebar-group-title">{group.label}</div>
                <ul className="sidebar-nav-list">
                  {group.items.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="sidebar-nav-btn"
                          aria-current={isActive ? "page" : undefined}
                          aria-label={item.label}
                          title={sidebarCollapsed ? item.label : undefined}
                          onClick={() => navigateTo(item.id)}
                        >
                          <span className="sidebar-nav-icon">
                            <NavIcon id={item.id} />
                          </span>
                          <span className="sidebar-label-text">{item.label}</span>
                          {item.id === "approvals" && (
                            <span
                              className={`nav-badge ${pendingHitlCount === 0 ? "is-zero" : ""}`}
                              aria-live="polite"
                              aria-label={`${pendingHitlCount} item menunggu persetujuan`}
                            >
                              {pendingHitlCount}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="sidebar-user-footer">
            <button
              type="button"
              className="sidebar-user-meta-btn"
              onClick={() => navigateTo("profile")}
              title="Buka Pengaturan Profil"
            >
              <span className="user-initials" aria-hidden="true" style={{ overflow: "hidden" }}>
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt=""
                    width={36}
                    height={36}
                    className="profile-avatar-img"
                  />
                ) : (
                  user.displayName.slice(0, 2).toUpperCase()
                )}
              </span>
              <div className="sidebar-user-text sidebar-label-text">
                <strong className="text-sm">{user.displayName}</strong>
                <span className="text-xs muted">
                  {ROLE_META[portalRole].label}
                </span>
              </div>
            </button>
            {(user.role === "developer" || user.isPlatformDeveloper) && (
              <Link href="/dashboard/developer" className="btn btn-sm btn-block">
                <span className="sidebar-label-text">Developer Console</span>
                {sidebarCollapsed && <span aria-hidden="true">Dev</span>}
              </Link>
            )}
            <button
              type="button"
              className="btn btn-sm btn-block"
              onClick={() => void handleSignOut()}
              disabled={isSigningOut}
              aria-label="Keluar dari akun"
            >
              <span className="sidebar-label-text">
                {isSigningOut ? "Keluar..." : "Keluar"}
              </span>
              {sidebarCollapsed && <span aria-hidden="true">Out</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace with Top Obsidian Pill Bar & Brand Switcher */}
      <div className="app-workspace">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              ref={mobileMenuBtnRef}
              type="button"
              className="mobile-menu-trigger"
              aria-expanded={mobileDrawerOpen}
              aria-label="Buka menu navigasi"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 7H20M4 12H20M4 17H20"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <span>Menu</span>
            </button>

            <div className="workspace-switcher">
              <span className="text-xs muted workspace-switcher-label">
                Brand:
              </span>
              {availableBrands.length > 0 ? (
                <>
                  <label htmlFor="brand-switcher-select" className="sr-only">
                    Pilih ruang kerja brand aktif
                  </label>
                  <select
                    id="brand-switcher-select"
                    className="workspace-switcher-select"
                    value={activeBrand?.id ?? ""}
                    onChange={(e) => void handleSwitchBrand(e.target.value)}
                  >
                    {availableBrands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <span className="text-sm" style={{ fontWeight: 700, paddingInlineEnd: "0.35rem" }}>
                  Belum Ada Brand
                </span>
              )}
              {(isOwner || user.isPlatformDeveloper) && (
                <button
                  type="button"
                  className="btn btn-sm workspace-add-btn"
                  onClick={() => {
                    setBrandFormError(null);
                    setBrandModalOpen(true);
                  }}
                >
                  + Brand
                </button>
              )}
            </div>
          </div>

          <nav className="topbar-pill-nav" aria-label="Navigasi cepat atas">
            {flatNavItems.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                className="topbar-pill-btn"
                aria-current={activeTab === item.id ? "page" : undefined}
                onClick={() => navigateTo(item.id)}
              >
                <span>{item.shortLabel}</span>
                {item.id === "approvals" && pendingHitlCount > 0 && (
                  <span className="nav-badge">{pendingHitlCount}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="topbar-right">
            <span className={`status-chip ${syncBadge.cls}`} role="status" aria-live="polite">
              <span
                className={`state-dot ${syncBadge.live ? "is-live" : "is-warn"}`}
                aria-hidden="true"
              />
              <span>{syncBadge.label}</span>
            </span>

            <HelpGuideTrigger
              role={portalRole}
              featureId={
                activeTab === "profile"
                  ? "profile"
                  : (!activeBrand || !state.activeCampaign) && isOwner
                    ? "setup_brand"
                    : activeTab
              }
              variant="topbar"
            />

            <button
              type="button"
              className="theme-toggle"
              onClick={handleHeaderThemeToggle}
              aria-label={
                effectiveScheme === "dark" ? "Ubah ke tema terang" : "Ubah ke tema gelap"
              }
            >
              <span aria-hidden="true">{effectiveScheme === "dark" ? "☀" : "☾"}</span>
              <span className="theme-toggle-text">
                {effectiveScheme === "dark" ? "Terang" : "Gelap"}
              </span>
            </button>
          </div>
        </header>

        <main id="main-content" className="app-canvas">
          <div className="page-header-strip">
            <div className="page-header-left">
              <h1 className="page-header-title">{TAB_TITLES[activeTab]}</h1>
              <HelpGuideTrigger
                role={portalRole}
                featureId={
                  activeTab === "profile"
                    ? "profile"
                    : (!activeBrand || !state.activeCampaign) && isOwner
                      ? "setup_brand"
                      : activeTab
                }
                variant="inline"
                label={`Cara menggunakan fitur ${TAB_TITLES[activeTab]}`}
              />
            </div>
            <span className="text-xs muted">
              {activeBrand
                ? state.activeCampaign
                  ? `${activeBrand.name} · ${state.activeCampaign.name}`
                  : `${activeBrand.name} · ${ROLE_META[portalRole].label}`
                : ROLE_META[portalRole].label}
            </span>
          </div>

          {toast && (
            <div
              className="alert-box alert-safe"
              role="status"
              aria-live="polite"
              style={{ marginBottom: "1rem" }}
            >
              <span>{toast}</span>
              <button type="button" className="btn btn-sm" onClick={() => setToast(null)}>
                Tutup
              </button>
            </div>
          )}

          {loadError && (
            <div className="alert-box alert-error" role="alert" style={{ marginBottom: "1rem" }}>
              <span>{loadError}</span>
              <button type="button" className="btn btn-sm" onClick={() => void fetchAllData()}>
                Muat Ulang
              </button>
            </div>
          )}

          {isLoading ? (
            <section className="surface-card stack-md" aria-label="Memuat data dasbor">
              <p className="text-sm muted">Memuat ruang kerja brand Anda...</p>
              <div className="skeleton-line" style={{ maxWidth: "35%" }} />
              <div className="skeleton-line" />
              <div className="skeleton-line" style={{ maxWidth: "70%" }} />
            </section>
          ) : activeTab === "profile" ? (
            <ProfileSettingsPanel
              user={{ ...user, activeBrand, availableBrands }}
              portalRole={portalRole}
              onSwitchBrand={handleSwitchBrand}
              onProfileUpdated={(next, msg) => {
                setUser(next);
                showToast(msg);
              }}
            />
          ) : !activeBrand ? (
            <section className="stack-lg" aria-labelledby="first-brand-heading">
              <div className="bento-hero-grid">
                <div className="surface-card stack-md" style={{ justifyContent: "space-between" }}>
                  <div className="stack-sm">
                    <div className="row-wrap">
                      <span className="status-chip status-safe">Langkah 1: Buat Brand</span>
                      <span className="status-chip">Isolasi Data Multi-Brand</span>
                    </div>
                    <h2 id="first-brand-heading" className="hero-editorial">
                      Buat ruang kerja brand pertama Anda
                    </h2>
                    <p className="text-sm muted" style={{ maxWidth: "60ch" }}>
                      Setiap brand memiliki kampanye, daftar kreator, laporan komisi, dan kode
                      undangan yang terpisah penuh sehingga operasional antar merek tidak pernah
                      bercampur.
                    </p>
                  </div>

                  {brandFormError && (
                    <div className="alert-box alert-error" role="alert">
                      <span>{brandFormError}</span>
                    </div>
                  )}

                  <form className="stack-md" onSubmit={handleCreateBrand}>
                    <div className="form-grid-2">
                      <div className="field-group">
                        <label htmlFor="first-brand-name" className="field-label">
                          Nama Brand
                        </label>
                        <input
                          id="first-brand-name"
                          type="text"
                          className="input"
                          placeholder="Contoh: GlowSkin Nusantara"
                          value={newBrandName}
                          onChange={(e) => setNewBrandName(e.target.value)}
                          required
                          minLength={2}
                        />
                      </div>
                      <div className="field-group">
                        <label htmlFor="first-brand-niche" className="field-label">
                          Kategori Produk
                        </label>
                        <select
                          id="first-brand-niche"
                          className="select"
                          value={newBrandNiche}
                          onChange={(e) => setNewBrandNiche(e.target.value)}
                        >
                          <option value="skincare">Skincare &amp; Kecantikan</option>
                          <option value="fnb">Makanan &amp; Minuman Sehat</option>
                          <option value="fashion">Fashion Lokal</option>
                          <option value="kesehatan">Kesehatan &amp; Herbal</option>
                          <option value="lainnya">Produk UMKM Lainnya</option>
                        </select>
                      </div>
                    </div>

                    <div className="row-wrap">
                      <button type="submit" className="btn btn-primary" disabled={isCreatingBrand}>
                        {isCreatingBrand ? "Menyiapkan Brand..." : "Buat Brand & Mulai"}
                      </button>
                      <span className="text-xs muted">
                        Kode undangan Admin &amp; Kreator dibuat otomatis setelah brand tersimpan.
                      </span>
                    </div>
                  </form>
                </div>

                {/* Interlocked Mint + Obsidian Architecture Highlights */}
                <div className="focal-pair-stack">
                  <div className="focal-mint-card">
                    <svg className="focal-rings" viewBox="0 0 160 160" fill="none" aria-hidden="true">
                      <circle cx="110" cy="50" r="34" stroke="currentColor" strokeWidth="1.2" />
                      <circle cx="110" cy="50" r="54" stroke="currentColor" strokeWidth="1.2" />
                      <circle cx="110" cy="50" r="72" stroke="currentColor" strokeWidth="1.2" />
                    </svg>
                    <span className="text-sm" style={{ fontWeight: 700 }}>
                      Isolasi Multi-Brand
                    </span>
                    <div className="stack-xs">
                      <span className="focal-big-figure">0% Tabrakan Data</span>
                      <p className="focal-subnote">
                        Video kreator, aturan produk, dan rekonsiliasi CSV terkunci ketat di level
                        database per brand.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="focal-notch-btn"
                    aria-label="Fokus ke input nama brand"
                    onClick={() => document.getElementById("first-brand-name")?.focus()}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M7 17L17 7M17 7H9M17 7V15"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <div className="focal-obsidian-card">
                    <svg className="focal-rings" viewBox="0 0 160 160" fill="none" aria-hidden="true">
                      <circle cx="110" cy="110" r="34" stroke="currentColor" strokeWidth="1.2" />
                      <circle cx="110" cy="110" r="54" stroke="currentColor" strokeWidth="1.2" />
                    </svg>
                    <span className="text-sm" style={{ fontWeight: 700, opacity: 0.9 }}>
                      Kendali Manusia &amp; Komisi Presisi
                    </span>
                    <div className="stack-xs">
                      <span className="focal-big-figure focal-obsidian-figure">
                        100% Terverifikasi
                      </span>
                      <p className="focal-subnote">
                        Revisi konten dan pencairan komisi besar selalu melewati persetujuan Anda
                        dengan perhitungan Rupiah eksak.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bento-3-grid">
                <article className="surface-card stack-sm">
                  <div className="row-between">
                    <h3>Audit Video Pra-Tayang</h3>
                    <span
                      className={`status-chip ${state.companion?.available ? "status-safe" : ""}`}
                    >
                      {state.companion?.available ? "Luna Lokal Aktif" : "Mode Cloud Siap"}
                    </span>
                  </div>
                  <p className="text-sm muted">
                    Deteksi otomatis kalimat klaim berlebihan per detik dan buat panduan edit siap
                    kirim ke kreator atau Editor Video Luna.
                  </p>
                </article>

                <article className="surface-card stack-sm">
                  <div className="row-between">
                    <h3>Rekonsiliasi Komisi Bersih</h3>
                    <span className="status-chip">Anti Salah Bayar</span>
                  </div>
                  <p className="text-sm muted">
                    Unggah laporan CSV TikTok Shop atau Shopee Video untuk memisahkan pesanan
                    batal/retur secara otomatis dan mengunduh slip komisi.
                  </p>
                </article>

                <article className="surface-card stack-sm">
                  <div className="row-between">
                    <h3>Undangan &amp; Kampanye Publik</h3>
                    <span className="status-chip status-safe">Multi-Peran</span>
                  </div>
                  <p className="text-sm muted">
                    Undang Admin operasional dan Kreator lewat kode khusus, atau buka kampanye
                    publik agar kreator baru dapat melamar langsung.
                  </p>
                </article>
              </div>
            </section>
          ) : !state.activeCampaign && activeTab !== "creators" && activeTab !== "team" ? (
            <section className="stack-lg" aria-labelledby="first-campaign-heading">
              <div className="bento-hero-grid">
                <div className="surface-card stack-md" style={{ justifyContent: "space-between" }}>
                  <div className="stack-sm">
                    <div className="row-wrap">
                      <span className="status-chip status-safe">Langkah 2: Buat Kampanye</span>
                      <span className="status-chip">{activeBrand.name}</span>
                    </div>
                    <h2 id="first-campaign-heading" className="hero-editorial">
                      Siapkan kampanye pertama untuk {activeBrand.name}
                    </h2>
                    <p className="text-sm muted" style={{ maxWidth: "60ch" }}>
                      Buat kampanye afiliasi pertama agar kreator di brand ini dapat mengunggah draf
                      video dan Anda bisa menghitung komisi bersih secara otomatis.
                    </p>
                  </div>

                  {campFormError && (
                    <div className="alert-box alert-error" role="alert">
                      <span>{campFormError}</span>
                    </div>
                  )}

                  <form className="stack-md" onSubmit={handleCreateCampaign}>
                    <div className="form-grid-2">
                      <div className="field-group">
                        <label htmlFor="onboard-camp-name" className="field-label">
                          Nama Kampanye
                        </label>
                        <input
                          id="onboard-camp-name"
                          type="text"
                          className="input"
                          placeholder="Contoh: Promo Serum Wajah Ramadan"
                          value={newCampName}
                          onChange={(e) => setNewCampName(e.target.value)}
                          required
                          minLength={3}
                        />
                      </div>
                      <div className="field-group">
                        <label htmlFor="onboard-camp-niche" className="field-label">
                          Kategori Produk
                        </label>
                        <input
                          id="onboard-camp-niche"
                          type="text"
                          className="input"
                          placeholder="Contoh: Perawatan Kulit, Minuman, Busana"
                          value={newCampNiche}
                          onChange={(e) => setNewCampNiche(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="field-group">
                      <label htmlFor="onboard-camp-preset" className="field-label">
                        Standar Pemeriksaan Produk
                      </label>
                      <select
                        id="onboard-camp-preset"
                        className="select"
                        value={newCampPreset}
                        onChange={(e) =>
                          setNewCampPreset(e.target.value as CampaignRecord["rulebookPreset"])
                        }
                      >
                        {state.rulebooks.map((rb) => (
                          <option key={rb.presetId} value={rb.presetId}>
                            {rb.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={newCampPublic}
                        onChange={(e) => setNewCampPublic(e.target.checked)}
                      />
                      <span className="text-sm">
                        Buka sebagai <strong>Kampanye Publik</strong> agar kreator baru dapat melihat dan melamar
                      </span>
                    </label>

                    <div className="row-wrap">
                      <button type="submit" className="btn btn-primary" disabled={isCreatingCamp}>
                        {isCreatingCamp ? "Menyimpan..." : "Buat Kampanye Pertama"}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => navigateTo("team")}
                      >
                        Lihat Kode Undangan
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => navigateTo("creators")}
                      >
                        Daftar Kreator ({state.creators.length})
                      </button>
                    </div>
                  </form>
                </div>

                <div className="focal-pair-stack">
                  <div className="focal-mint-card">
                    <span className="text-sm" style={{ fontWeight: 700 }}>
                      Standar Pemeriksaan Siap Pakai
                    </span>
                    <div className="stack-xs">
                      <span className="focal-big-figure">
                        {state.rulebooks.length} Panduan Produk
                      </span>
                      <p className="focal-subnote">
                        Mencakup Skincare anti-overclaim, F&amp;B kesehatan, dan Fashion lokal
                        dengan pengecualian kalimat yang bisa Anda sesuaikan.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="focal-notch-btn"
                    aria-label="Buka menu Tim dan Kode Undangan"
                    onClick={() => navigateTo("team")}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M7 17L17 7M17 7H9M17 7V15"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <div className="focal-obsidian-card">
                    <span className="text-sm" style={{ fontWeight: 700, opacity: 0.9 }}>
                      Kreator Tergabung Saat Ini
                    </span>
                    <div className="stack-xs">
                      <span className="focal-big-figure focal-obsidian-figure">
                        {state.creators.length} Kreator
                      </span>
                      <p className="focal-subnote">
                        Bagikan Kode Undangan Brand di menu Tim &amp; Undangan agar kreator segera
                        masuk ke ruang kerja {activeBrand.name}.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bento-3-grid">
                <article className="surface-card stack-sm">
                  <h3>1. Tentukan Aturan Produk</h3>
                  <p className="text-sm muted">
                    Pilih standar pemeriksaan sesuai kategori produk Anda agar sistem mengenali
                    klaim berisiko sebelum konten dipublikasikan.
                  </p>
                </article>
                <article className="surface-card stack-sm">
                  <h3>2. Undang Tim &amp; Kreator</h3>
                  <p className="text-sm muted">
                    Gunakan Kode Undangan terpisah untuk Admin dan Kreator, atau aktifkan Kampanye
                    Publik untuk menerima lamaran kreator baru.
                  </p>
                </article>
                <article className="surface-card stack-sm">
                  <h3>3. Audit Video &amp; Hitung Komisi</h3>
                  <p className="text-sm muted">
                    Periksa draf video per detik, kirim revisi setelah Anda setujui, lalu unggah
                    laporan penjualan CSV untuk menerbitkan slip komisi bersih.
                  </p>
                </article>
              </div>
            </section>
          ) : (
            <>
              {activeTab === "overview" && state.activeCampaign && (
                <OverviewTab
                  actorName={user.displayName}
                  brandName={activeBrand.name}
                  summary={state.summary}
                  companion={state.companion}
                  campaign={state.activeCampaign}
                  creators={state.creators}
                  submissions={state.submissions}
                  isAnalyzing={isAnalyzingAi}
                  onRefreshAi={() => void handleRefreshAi()}
                  onOpenNewCampaign={() => setCampaignModalOpen(true)}
                  onNavigate={navigateTo}
                />
              )}

              {activeTab === "compliance" && state.activeCampaign && (
                <ComplianceTab
                  campaign={state.activeCampaign}
                  rulebooks={state.rulebooks}
                  creators={state.creators}
                  submissions={state.submissions}
                  companion={state.companion}
                  selectedSubmissionId={selectedSubmissionId}
                  initialRun={state.latestRun}
                  onSelectSubmission={setSelectedSubmissionId}
                  onChangeRulebook={handleChangeRulebook}
                  onRefreshCompanion={handleRefreshCompanion}
                  onDataMutated={handleDataMutated}
                  onNavigate={navigateTo}
                />
              )}

              {activeTab === "creators" && (
                <CreatorsTab
                  creators={state.creators}
                  onDataMutated={handleDataMutated}
                />
              )}

              {activeTab === "payouts" && state.activeCampaign && (
                <PayoutsTab
                  campaignId={state.activeCampaign.id}
                  policy={state.activeCampaign.autonomyPolicy}
                  batches={state.batches}
                  summary={state.payoutSummary}
                  onDataMutated={handleDataMutated}
                  onNavigate={navigateTo}
                />
              )}

              {activeTab === "approvals" && (
                <ApprovalsTab
                  approvals={state.approvals}
                  canApprovePayouts={isOwner}
                  onDataMutated={handleDataMutated}
                />
              )}

              {activeTab === "policies" && isOwner && state.activeCampaign && (
                <PoliciesTab
                  key={state.activeCampaign.id}
                  campaign={state.activeCampaign}
                  exceptions={state.exceptions}
                  themeSetting={themeSetting}
                  systemScheme={systemScheme}
                  onChangeThemeSetting={handleSettingsThemeChange}
                  onDataMutated={handleDataMutated}
                />
              )}

              {activeTab === "team" && (
                <TeamTab
                  key={activeBrand.id}
                  currentUserId={user.id}
                  canManageRoles={isOwner}
                  onDataMutated={handleDataMutated}
                />
              )}

              {activeTab === "audit" && (
                <AuditLogsTab
                  auditLogs={state.auditLogs}
                  canRollback={isOwner}
                  onDataMutated={handleDataMutated}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Create Brand Dialog */}
      <dialog
        ref={brandDialogRef}
        className="modal-dialog"
        aria-labelledby="modal-new-brand-title"
        onClose={() => setBrandModalOpen(false)}
      >
        <form className="stack-md" onSubmit={handleCreateBrand}>
          <div className="row-between">
            <h2 id="modal-new-brand-title">Buat Ruang Kerja Brand Baru</h2>
            <button type="button" className="btn btn-sm" onClick={() => setBrandModalOpen(false)}>
              Tutup
            </button>
          </div>
          {brandFormError && (
            <div className="alert-box alert-error" role="alert">
              <span>{brandFormError}</span>
            </div>
          )}
          <div className="field-group">
            <label htmlFor="modal-brand-name" className="field-label">
              Nama Brand
            </label>
            <input
              id="modal-brand-name"
              type="text"
              className="input"
              placeholder="Contoh: Kopi Nusantara Sehat"
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              required
              minLength={2}
            />
          </div>
          <div className="field-group">
            <label htmlFor="modal-brand-niche" className="field-label">
              Kategori Produk
            </label>
            <select
              id="modal-brand-niche"
              className="select"
              value={newBrandNiche}
              onChange={(e) => setNewBrandNiche(e.target.value)}
            >
              <option value="skincare">Skincare &amp; Kecantikan</option>
              <option value="fnb">Makanan &amp; Minuman Sehat</option>
              <option value="fashion">Fashion Lokal</option>
              <option value="kesehatan">Kesehatan &amp; Herbal</option>
              <option value="lainnya">Produk UMKM Lainnya</option>
            </select>
          </div>
          <div className="row-wrap" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => setBrandModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={isCreatingBrand}>
              {isCreatingBrand ? "Menyimpan..." : "Buat Brand"}
            </button>
          </div>
        </form>
      </dialog>

      {/* Create Campaign Dialog */}
      <dialog
        ref={campaignDialogRef}
        className="modal-dialog"
        aria-labelledby="modal-new-campaign-title"
        onClose={() => setCampaignModalOpen(false)}
      >
        <form className="stack-md" onSubmit={handleCreateCampaign}>
          <div className="row-between">
            <h2 id="modal-new-campaign-title">Buat Kampanye Baru</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setCampaignModalOpen(false)}
            >
              Tutup
            </button>
          </div>

          {campFormError && (
            <div className="alert-box alert-error" role="alert">
              <span>{campFormError}</span>
            </div>
          )}

          <div className="field-group">
            <label htmlFor="modal-camp-name" className="field-label">
              Nama Kampanye
            </label>
            <input
              id="modal-camp-name"
              type="text"
              className="input"
              placeholder="Contoh: Promo Serum Wajah Ramadan"
              value={newCampName}
              onChange={(e) => setNewCampName(e.target.value)}
              required
              minLength={3}
            />
          </div>

          <div className="field-group">
            <label htmlFor="modal-camp-niche" className="field-label">
              Kategori Produk
            </label>
            <input
              id="modal-camp-niche"
              type="text"
              className="input"
              placeholder="Contoh: Perawatan Kulit, Minuman, Busana"
              value={newCampNiche}
              onChange={(e) => setNewCampNiche(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="modal-camp-preset" className="field-label">
              Standar Pemeriksaan Produk
            </label>
            <select
              id="modal-camp-preset"
              className="select"
              value={newCampPreset}
              onChange={(e) =>
                setNewCampPreset(e.target.value as CampaignRecord["rulebookPreset"])
              }
            >
              {state.rulebooks.map((rb) => (
                <option key={rb.presetId} value={rb.presetId}>
                  {rb.name}
                </option>
              ))}
            </select>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={newCampPublic}
              onChange={(e) => setNewCampPublic(e.target.checked)}
            />
            <span className="text-sm">
              Buka sebagai <strong>Kampanye Publik</strong> agar kreator baru dapat melamar
            </span>
          </label>

          <div className="row-wrap" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn"
              onClick={() => setCampaignModalOpen(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={isCreatingCamp}>
              {isCreatingCamp ? "Menyimpan..." : "Simpan Kampanye"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

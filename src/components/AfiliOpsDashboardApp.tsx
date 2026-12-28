"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CampaignRecord } from "@/db/types";
import { useSupabaseRealtime, type RealtimeStatus } from "@/hooks/useSupabaseRealtime";
import { ROLE_META } from "@/lib/roles";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ApprovalsTab } from "./ApprovalsTab";
import { AuditLogsTab } from "./AuditLogsTab";
import { ComplianceTab } from "./ComplianceTab";
import { CreatorsTab } from "./CreatorsTab";
import { OverviewTab } from "./OverviewTab";
import { PayoutsTab } from "./PayoutsTab";
import { PoliciesTab } from "./PoliciesTab";
import { TeamTab } from "./TeamTab";
import type { AuthUserDto, DashboardBootstrapState, WorkspaceTab } from "./types";

interface NavGroup {
  readonly label: string;
  readonly items: readonly {
    readonly id: WorkspaceTab;
    readonly label: string;
  }[];
}

const OWNER_NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Utama",
    items: [
      { id: "overview", label: "Ringkasan Bisnis" },
      { id: "approvals", label: "Perlu Persetujuan" },
      { id: "payouts", label: "Laporan Komisi" },
      { id: "compliance", label: "Pemeriksaan Video" },
      { id: "creators", label: "Daftar Kreator" },
    ],
  },
  {
    label: "Kendali Owner",
    items: [
      { id: "policies", label: "Aturan Brand" },
      { id: "team", label: "Tim & Peran" },
      { id: "audit", label: "Riwayat Aktivitas" },
    ],
  },
];

const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  {
    label: "Operasional Harian",
    items: [
      { id: "compliance", label: "Pemeriksaan Video" },
      { id: "approvals", label: "Antrean Revisi" },
      { id: "creators", label: "Daftar Kreator" },
      { id: "payouts", label: "Laporan Penjualan" },
    ],
  },
  {
    label: "Pemantauan",
    items: [
      { id: "overview", label: "Ringkasan Kampanye" },
      { id: "audit", label: "Riwayat Aktivitas" },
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
  team: "Manajemen Tim & Peran",
  audit: "Riwayat Aktivitas",
};

const EMPTY_STATE: DashboardBootstrapState = {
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
    // Ignore storage errors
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
  return { label: "Menyegarkan Manual", cls: "", live: false };
}

function NavIcon({ id }: { readonly id: WorkspaceTab }) {
  switch (id) {
    case "overview":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="3" width="8" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="10" width="8" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case "compliance":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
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
          <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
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
          <circle cx="9" cy="7" r="2" fill="var(--bg-surface)" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="15" cy="12" r="2" fill="var(--bg-surface)" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="11" cy="17" r="2" fill="var(--bg-surface)" stroke="currentColor" strokeWidth="1.8" />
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
  const [user] = useState<AuthUserDto>(initialUser);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    isOwner ? "overview" : "compliance",
  );
  const [state, setState] = useState<DashboardBootstrapState>(EMPTY_STATE);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Sidebar & Drawer states + focus management
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);

  // New Campaign Modal
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const campaignDialogRef = useRef<HTMLDialogElement | null>(null);
  const [newCampName, setNewCampName] = useState("");
  const [newCampNiche, setNewCampNiche] = useState("");
  const [newCampPreset, setNewCampPreset] =
    useState<CampaignRecord["rulebookPreset"]>("skincare_anti_overclaim");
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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const fetchAllData = useCallback(
    async (opts?: { forceAiPost?: boolean; campaignIdOverride?: string }) => {
      try {
        const [campRes, creatorRes] = await Promise.all([
          fetch("/api/campaigns", { cache: "no-store" }),
          fetch("/api/creators", { cache: "no-store" }),
        ]);

        if (campRes.status === 401 || creatorRes.status === 401) {
          router.push("/login");
          return;
        }
        if (!campRes.ok || !creatorRes.ok) {
          throw new Error("Gagal memuat data kampanye. Periksa koneksi internet Anda lalu coba lagi.");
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
    [router],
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
    onDatabaseChange: () => {
      void fetchAllData();
    },
  });

  useEffect(() => {
    applySchemeMeta(themeSetting);
  }, [themeSetting]);

  // Mobile drawer initial focus, Escape close, and Tab focus trap
  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const focusables = Array.from(
      sidebar.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled)',
      ),
    ).filter((el) => el.offsetParent !== null);

    focusables[0]?.focus();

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
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen]);

  useEffect(() => {
    const dlg = campaignDialogRef.current;
    if (!dlg) return;
    if (campaignModalOpen && !dlg.open) {
      dlg.showModal();
    } else if (!campaignModalOpen && dlg.open) {
      dlg.close();
    }
  }, [campaignModalOpen]);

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
      // Ignore
    }
    notifyThemeListeners();
  }

  function handleSettingsThemeChange(next: "system" | "light" | "dark") {
    try {
      if (next === "system") localStorage.removeItem("color-scheme");
      else localStorage.setItem("color-scheme", next);
    } catch {
      // Ignore
    }
    applySchemeMeta(next);
    notifyThemeListeners();
  }

  function navigateTo(tab: WorkspaceTab, submissionId?: string) {
    if (submissionId) {
      setSelectedSubmissionId(submissionId);
    }
    setActiveTab(tab);
    setMobileDrawerOpen(false);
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
          niche: newCampNiche.trim() || "Produk Umum",
          rulebookPreset: newCampPreset,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Gagal membuat kampanye baru.");
      }
      setNewCampName("");
      setNewCampNiche("");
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
      if (supabase) {
        await supabase.auth.signOut();
      }
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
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

      {/* Persistent Left Sidebar */}
      <aside ref={sidebarRef} className="app-sidebar" aria-label="Menu navigasi AfiliOps">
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
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 18L10 6L15 15L18 10L21 18H4Z"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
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

        {/* Active Campaign Switcher */}
        <div className="sidebar-campaign-box">
          <div className="sidebar-group-title">Kampanye Aktif</div>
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

        {/* Grouped Navigation */}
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

        {/* Account Footer */}
        <div className="sidebar-user-footer">
          <div className="sidebar-user-meta">
            <span className="user-initials" aria-hidden="true">
              {user.displayName.slice(0, 2).toUpperCase()}
            </span>
            <div className="sidebar-user-text sidebar-label-text">
              <strong className="text-sm">{user.displayName}</strong>
              <span className="text-xs muted">
                {ROLE_META[portalRole].label} · {user.email}
              </span>
            </div>
          </div>
          {user.role === "developer" && (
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
      </aside>

      {/* Main Content Area */}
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
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 7H20M4 12H20M4 17H20"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span>Menu</span>
            </button>

            <div className="topbar-title-group">
              <h1 className="topbar-title">{TAB_TITLES[activeTab]}</h1>
              {state.activeCampaign && !sidebarCollapsed && (
                <span className="topbar-subtitle muted text-xs">
                  {state.activeCampaign.name} ({state.activeCampaign.niche})
                </span>
              )}
            </div>

            {sidebarCollapsed && state.campaigns.length > 0 && (
              <div className="topbar-campaign-picker">
                <label htmlFor="topbar-campaign-select" className="sr-only">
                  Ganti kampanye aktif
                </label>
                <select
                  id="topbar-campaign-select"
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
              </div>
            )}
          </div>

          <div className="topbar-right">
            <span className="status-chip">{ROLE_META[portalRole].label}</span>
            <span className={`status-chip ${syncBadge.cls}`} role="status" aria-live="polite">
              <span
                className={`state-dot ${syncBadge.live ? "is-live" : "is-warn"}`}
                aria-hidden="true"
              />
              <span>{syncBadge.label}</span>
            </span>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void fetchAllData()}
              disabled={isLoading}
            >
              Segarkan
            </button>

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
              <p className="text-sm muted">Memuat data kampanye Anda...</p>
              <div className="skeleton-line" style={{ maxWidth: "35%" }} />
              <div className="skeleton-line" />
              <div className="skeleton-line" style={{ maxWidth: "70%" }} />
            </section>
          ) : !state.activeCampaign && activeTab !== "creators" && activeTab !== "team" ? (
            <section className="onboarding-grid" aria-labelledby="first-campaign-heading">
              <div className="surface-card stack-md">
                <div className="stack-sm">
                  <h2 id="first-campaign-heading">Buat Kampanye Pertama Anda</h2>
                  <p className="muted">
                    Selamat datang, {user.displayName}. Buat kampanye afiliasi pertama untuk mulai
                    memeriksa draf video kreator dan menghitung komisi otomatis.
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
                    {(() => {
                      const selectedRb = state.rulebooks.find((r) => r.presetId === newCampPreset);
                      return selectedRb ? (
                        <p className="text-xs muted" style={{ marginTop: "0.25rem" }}>
                          {selectedRb.briefSummary}
                        </p>
                      ) : null;
                    })()}
                  </div>

                  <div className="row-wrap">
                    <button type="submit" className="btn btn-brand" disabled={isCreatingCamp}>
                      {isCreatingCamp ? "Menyimpan..." : "Buat Kampanye Pertama"}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => navigateTo("creators")}
                    >
                      Atur Daftar Kreator ({state.creators.length})
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => navigateTo("team")}
                      >
                        Kelola Tim &amp; Peran
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="surface-card stack-md">
                <h2>Cara Kerja AfiliOps</h2>
                <ol className="onboarding-steps">
                  <li>
                    <strong>Buat kampanye &amp; pilih panduan produk:</strong> Sesuaikan aturan
                    klaim dengan kategori produk Anda (Skincare, F&amp;B Kesehatan, atau Fashion).
                  </li>
                  <li>
                    <strong>Tambahkan profil kreator:</strong> Simpan nama akun kreator beserta fee
                    tetap dan persentase komisinya.
                  </li>
                  <li>
                    <strong>Periksa video &amp; hitung komisi:</strong> Unggah draf video untuk
                    cek keamanan klaim, lalu unggah laporan penjualan agar komisi bersih terhitung
                    otomatis.
                  </li>
                </ol>
              </div>
            </section>
          ) : (
            <>
              {activeTab === "overview" && state.activeCampaign && (
                <OverviewTab
                  summary={state.summary}
                  companion={state.companion}
                  campaign={state.activeCampaign}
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
                  selectedSubmissionId={selectedSubmissionId}
                  initialRun={state.latestRun}
                  onSelectSubmission={setSelectedSubmissionId}
                  onChangeRulebook={handleChangeRulebook}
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

              {activeTab === "team" && isOwner && (
                <TeamTab currentUserId={user.id} onDataMutated={handleDataMutated} />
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

          <div className="row-wrap" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn"
              onClick={() => setCampaignModalOpen(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-brand" disabled={isCreatingCamp}>
              {isCreatingCamp ? "Menyimpan..." : "Simpan Kampanye"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

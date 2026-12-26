"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { CampaignRecord } from "@/db/types";
import {
  ROLE_ORDER,
  ROLE_PROFILES,
  type AppRole,
  type WorkspaceSection,
} from "@/lib/roles";
import { ApprovalsTab } from "./ApprovalsTab";
import { ComplianceTab } from "./ComplianceTab";
import { CreatorWorkspace } from "./CreatorWorkspace";
import { DeveloperConsoleTab } from "./DeveloperConsoleTab";
import { ExecutiveOverview } from "./ExecutiveOverview";
import { PayoutsTab } from "./PayoutsTab";
import { PoliciesTab } from "./PoliciesTab";
import { QuickGuideDialog } from "./QuickGuideDialog";
import type { DashboardBootstrapState } from "./types";

const ROLE_QUICK_HINT: Readonly<Record<AppRole, string>> = {
  creator:
    "Portal Clipper & Afiliator: pantau status klip video, panduan revisi per detik, dan estimasi komisi bersih.",
  admin:
    "Portal Admin Operasional: jalankan pemeriksaan AI klip, proses persetujuan revisi (HITL), dan rekonsiliasi order CSV.",
  owner:
    "Portal Pemilik Brand: pantau dana terlindungi dari retur, setujui pencairan besar, dan atur batas otomatisasi.",
  developer:
    "Portal Developer & Teknis: pantau live tool calling SSE, sinkronisasi 9 tabel Supabase, dan koneksi BE-Local-Engine.",
};

interface AfiliOpsDashboardAppProps {
  readonly initialData: DashboardBootstrapState;
  readonly initialRole?: AppRole;
}

function SectionIcon({
  kind,
}: {
  readonly kind: "home" | "video" | "wallet" | "check" | "sliders" | "terminal";
}) {
  if (kind === "home") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="8" height="8" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
        <rect x="13" y="3" width="8" height="5" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <rect x="13" y="10" width="8" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
        <rect x="3" y="13" width="8" height="8" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  if (kind === "video") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="5" width="14" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
        <path d="M17 10L21 7.5V16.5L17 14" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "wallet") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <path d="M15 12H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="15" cy="12" r="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "check") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3L19 6V11.5C19 16.2 16 19.8 12 21C8 19.8 5 16.2 5 11.5V6L12 3Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M9.5 12L11.2 13.7L14.8 10.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "terminal") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <path d="M7.5 9.5L10.5 12L7.5 14.5M12.5 14.5H16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7H20M4 17H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="9" cy="7" r="2.5" fill="var(--bg-sidebar)" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="15" cy="17" r="2.5" fill="var(--bg-sidebar)" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function getSystemScheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredScheme(): "dark" | "light" | "system" {
  try {
    const val = localStorage.getItem("color-scheme");
    if (val === "dark") return "dark";
    if (val === "light dark") return "system";
    if (val === "light") return "light";
  } catch {
    // Ignore storage errors
  }
  return "light";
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

function applySchemeMeta(setting: "dark" | "light" | "system"): void {
  if (typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = setting === "system" ? "light dark" : setting;
  }
}

export function AfiliOpsDashboardApp({
  initialData,
  initialRole = "creator",
}: AfiliOpsDashboardAppProps) {
  const [role, setRole] = useState<AppRole>(initialRole);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(
    ROLE_PROFILES[initialRole].navItems[0]?.id ?? "overview",
  );
  const [activeCreatorHandle, setActiveCreatorHandle] = useState<string>("@nadia.glow");
  const [state, setState] = useState<DashboardBootstrapState>(initialData);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>(
    initialData.submissions[0]?.id ?? "",
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showOrientationBar, setShowOrientationBar] = useState(true);
  const [globalQuery, setGlobalQuery] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const profile = ROLE_PROFILES[role];

  const themeSetting = useSyncExternalStore<"dark" | "light" | "system">(
    subscribeThemeStorage,
    readStoredScheme,
    () => "light",
  );
  const systemScheme = useSyncExternalStore<"light" | "dark">(
    subscribeSystemScheme,
    getSystemScheme,
    () => "light",
  );

  useEffect(() => {
    applySchemeMeta(themeSetting);
  }, [themeSetting]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const effectiveScheme: "light" | "dark" =
    themeSetting === "system" ? systemScheme : themeSetting;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  function switchRole(nextRole: AppRole) {
    setRole(nextRole);
    const defaultSec = ROLE_PROFILES[nextRole].navItems[0]?.id ?? "overview";
    setActiveSection(defaultSec);
    setMobileMenuOpen(false);
    setGlobalQuery("");
    if (typeof window !== "undefined") {
      try {
        window.history.replaceState(null, "", ROLE_PROFILES[nextRole].routePath);
      } catch {
        // Ignore history restriction
      }
    }
  }

  function jumpToRoleAndSection(
    nextRole: AppRole,
    section: WorkspaceSection,
    submissionId?: string,
  ) {
    setRole(nextRole);
    setActiveSection(section);
    if (submissionId) setSelectedSubmissionId(submissionId);
    setMobileMenuOpen(false);
    setGlobalQuery("");
    if (typeof window !== "undefined") {
      try {
        window.history.replaceState(null, "", ROLE_PROFILES[nextRole].routePath);
      } catch {
        // Ignore history restriction
      }
    }
  }

  function navigateTo(section: WorkspaceSection, submissionId?: string) {
    if (submissionId) setSelectedSubmissionId(submissionId);
    // Ensure section is permitted or adapt cleanly
    const allowed = profile.navItems.some((i) => i.id === section);
    if (allowed) {
      setActiveSection(section);
    } else if (role === "owner" && section === "clips") {
      // Owners inspecting clips seamlessly enter Studio Review
      setActiveSection("clips");
    } else {
      setActiveSection(section);
    }
    setMobileMenuOpen(false);
    setGlobalQuery("");
  }

  const refreshOperationalData = useCallback(
    async (opts?: { includeLiveAi?: boolean }) => {
      try {
        const [campRes, subRes, payRes, appRes, excRes, logRes] = await Promise.all([
          fetch("/api/campaigns", { cache: "no-store" }),
          fetch("/api/submissions", { cache: "no-store" }),
          fetch("/api/payout-batches", { cache: "no-store" }),
          fetch("/api/approvals", { cache: "no-store" }),
          fetch("/api/exceptions", { cache: "no-store" }),
          fetch("/api/audit-logs", { cache: "no-store" }),
        ]);

        if (!campRes.ok || !subRes.ok || !payRes.ok || !appRes.ok) {
          throw new Error("Sebagian data gagal dimuat ulang.");
        }

        const [campJson, subJson, payJson, appJson, excJson, logJson] =
          await Promise.all([
            campRes.json(),
            subRes.json(),
            payRes.json(),
            appRes.json(),
            excRes.json(),
            logRes.json(),
          ]);

        const submissions = subJson.submissions ?? [];
        let latestRun = state.latestRun;
        if (submissions[0]?.id) {
          const detailRes = await fetch(`/api/submissions/${submissions[0].id}`, {
            cache: "no-store",
          });
          if (detailRes.ok) {
            const detailJson = await detailRes.json();
            latestRun = detailJson.latestRun ?? null;
          }
        }

        let summary = state.summary;
        let companion = state.companion;
        if (opts?.includeLiveAi) {
          const dashRes = await fetch("/api/dashboard/ai-summary", {
            method: "POST",
            cache: "no-store",
          });
          if (dashRes.ok) {
            const dashJson = await dashRes.json();
            summary = dashJson.summary ?? summary;
            companion = dashJson.companion ?? companion;
          }
        }

        setLoadError(null);
        setState((prev) => ({
          ...prev,
          campaign: campJson.campaigns?.[0] ?? prev.campaign,
          rulebooks: campJson.rulebooks ?? prev.rulebooks,
          summary,
          companion,
          submissions,
          batches: payJson.batches ?? prev.batches,
          payoutSummary: payJson.summary ?? prev.payoutSummary,
          approvals: appJson.approvals ?? prev.approvals,
          exceptions: excJson.exceptions ?? prev.exceptions,
          auditLogs: logJson.auditLogs ?? prev.auditLogs,
          latestRun,
        }));

        setSelectedSubmissionId((prev) =>
          prev && submissions.some((s: { id: string }) => s.id === prev)
            ? prev
            : submissions[0]?.id ?? "",
        );
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Gagal menyegarkan data.");
      }
    },
    [state.companion, state.latestRun, state.summary],
  );

  function handleToggleTheme() {
    const next: "dark" | "light" = effectiveScheme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("color-scheme", next);
    } catch {
      // Ignore
    }
    applySchemeMeta(next);
    notifyThemeListeners();
  }

  function handleSettingsThemeChange(next: "dark" | "light" | "system") {
    try {
      localStorage.setItem("color-scheme", next === "system" ? "light dark" : next);
    } catch {
      // Ignore
    }
    applySchemeMeta(next);
    notifyThemeListeners();
  }

  async function handleRefreshAi() {
    setIsAnalyzingAi(true);
    try {
      await refreshOperationalData({ includeLiveAi: true });
      showToast("Ringkasan analisis AI diperbarui dari data kampanye terbaru.");
    } finally {
      setIsAnalyzingAi(false);
    }
  }

  async function handleResetAndSeed() {
    setIsResetting(true);
    try {
      const res = await fetch("/api/sandbox/seed", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await refreshOperationalData({ includeLiveAi: false });
        if (data.summary) {
          setState((prev) => ({ ...prev, summary: data.summary }));
        }
        showToast(
          data.supabaseSynced
            ? `Data uji direset dan disinkronkan ke ${data.tablesSeeded} tabel Supabase PostgreSQL.`
            : "Data uji berhasil dikembalikan ke kondisi awal.",
        );
      }
    } finally {
      setIsResetting(false);
    }
  }

  async function handleChangeRulebook(presetId: CampaignRecord["rulebookPreset"]) {
    if (!state.campaign) return;
    const res = await fetch(`/api/campaigns/${state.campaign.id}/policy`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rulebookPreset: presetId }),
    });
    if (res.ok) {
      await refreshOperationalData();
      showToast("Standar panduan kampanye diperbarui.");
    }
  }

  async function handleDataMutated(message: string) {
    await refreshOperationalData({ includeLiveAi: false });
    showToast(message);
  }

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: Array<{
      readonly id: string;
      readonly label: string;
      readonly meta: string;
      readonly section: WorkspaceSection;
      readonly subId?: string;
    }> = [];

    for (const sub of state.submissions) {
      if (
        sub.creatorHandle.toLowerCase().includes(q) ||
        sub.caption.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `sub-${sub.id}`,
          label: `${sub.creatorHandle} (v${sub.version})`,
          meta: `Klip Video · Skor ${sub.complianceScore ?? "-"}`,
          section: "clips",
          subId: sub.id,
        });
      }
    }

    if (role !== "creator") {
      for (const app of state.approvals) {
        if (
          app.title.toLowerCase().includes(q) ||
          app.creatorHandle.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `app-${app.id}`,
            label: app.title,
            meta: "Pusat Persetujuan",
            section: "approvals",
          });
        }
      }
    }

    for (const b of state.batches) {
      if (b.creatorHandle.toLowerCase().includes(q)) {
        hits.push({
          id: `pay-${b.id}`,
          label: `Komisi ${b.creatorHandle}`,
          meta: "Keuangan & Komisi",
          section: "finance",
        });
      }
    }

    return hits.slice(0, 6);
  }, [globalQuery, role, state.approvals, state.batches, state.submissions]);

  const pendingApprovalsCount = state.approvals.filter(
    (a) => a.status === "WAITING_HUMAN_APPROVAL",
  ).length;

  return (
    <div className="app-shell">
      <div
        className={`mobile-drawer-backdrop ${mobileMenuOpen ? "is-open" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Left Clean Commercial Sidebar */}
      <aside
        id="app-sidebar"
        className={`sidebar ${mobileMenuOpen ? "is-open" : ""}`}
        aria-label="Navigasi workspace AfiliOps"
      >
        <div className="sidebar-top">
          <a
            href="#main-content"
            className="brand-lockup"
            onClick={(e) => {
              e.preventDefault();
              navigateTo(profile.navItems[0]?.id ?? "overview");
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 18L10 6L15 15L18 10L21 18H4Z"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="brand-meta">
              <span className="brand-name">AfiliOps</span>
              <span className="brand-sub">{profile.label}</span>
            </span>
          </a>

          <nav aria-label="Menu utama">
            <div className="sidebar-section-label">Menu {profile.shortLabel}</div>
            <ul className="sidebar-nav-list">
              {profile.navItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="sidebar-nav-btn"
                    aria-current={activeSection === item.id ? "page" : undefined}
                    onClick={() => navigateTo(item.id)}
                  >
                    <span className="sidebar-nav-left">
                      <SectionIcon kind={item.icon} />
                      <span>{item.label}</span>
                    </span>
                    {item.id === "approvals" && (
                      <span
                        className={`nav-count-badge ${pendingApprovalsCount === 0 ? "is-zero" : ""}`}
                        aria-live="polite"
                        aria-label={`${pendingApprovalsCount} persetujuan menunggu`}
                      >
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Profile & Multi-Role Workspace Switcher */}
        <div className="profile-card">
          <div className="row-wrap" style={{ gap: "0.65rem" }}>
            <span className="avatar-circle" aria-hidden="true">
              {profile.personaInitials}
            </span>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <strong className="text-sm" style={{ lineHeight: 1.15 }}>
                {profile.personaName}
              </strong>
              <span className="text-xs muted" style={{ lineHeight: 1.2 }}>
                {profile.personaTitle}
              </span>
            </div>
          </div>

          <div className="stack-xs">
            <span className="text-xs muted" style={{ fontWeight: 600 }}>
              Ganti Ruang Kerja Peran
            </span>
            <div className="role-grid" role="group" aria-label="Pilih peran workspace">
              {ROLE_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="role-switch-btn"
                  aria-pressed={role === r}
                  onClick={() => switchRole(r)}
                >
                  {ROLE_PROFILES[r].shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="shell-main-col">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-trigger"
              aria-expanded={mobileMenuOpen}
              aria-controls="app-sidebar"
              onClick={() => setMobileMenuOpen((v) => !v)}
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

            <div className="topbar-search-wrap">
              <label htmlFor="global-search" className="sr-only">
                Cari kreator, klip, atau pencairan
              </label>
              <svg
                className="topbar-search-icon"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
                <path d="M20 20L16.65 16.65" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input
                id="global-search"
                type="search"
                className="topbar-search"
                placeholder="Cari klip, @kreator, atau komisi..."
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
              />
              {searchResults.length > 0 && (
                <div className="search-popover" role="listbox" aria-label="Hasil pencarian cepat">
                  {searchResults.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      className="search-result-btn"
                      onClick={() => navigateTo(hit.section, hit.subId)}
                    >
                      <span style={{ fontWeight: 600 }}>{hit.label}</span>
                      <span className="text-xs muted">{hit.meta}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="topbar-right">
            {/* Floating Top Pill Role Bar */}
            <div className="role-pill-bar" role="group" aria-label="Beralih portal peran">
              {ROLE_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="role-pill-item"
                  aria-pressed={role === r}
                  title={ROLE_QUICK_HINT[r]}
                  onClick={() => switchRole(r)}
                >
                  {ROLE_PROFILES[r].shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setGuideOpen(true)}
              aria-label="Buka panduan cepat dan tur demo 3 menit"
            >
              <span>Panduan</span>
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={handleToggleTheme}
              aria-label={
                effectiveScheme === "dark" ? "Ubah ke tema putih" : "Ubah ke tema hitam"
              }
            >
              <span aria-hidden="true">{effectiveScheme === "dark" ? "☀" : "☾"}</span>
              <span className="hide-xs">{effectiveScheme === "dark" ? "Putih" : "Hitam"}</span>
            </button>
          </div>
          <div className="scroll-progress-bar" aria-hidden="true" />
        </header>

        <main id="main-content" className="app-main">
          {showOrientationBar && (
            <div className="orientation-bar" role="region" aria-label="Orientasi portal aktif">
              <div className="orientation-bar-copy">
                <span className="chip mono">{profile.routePath}</span>
                <span className="text-xs text-secondary">{ROLE_QUICK_HINT[role]}</span>
              </div>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setGuideOpen(true)}
                >
                  Tur Juri (3 Menit)
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-label="Sembunyikan bilah panduan singkat"
                  onClick={() => setShowOrientationBar(false)}
                >
                  Sembunyikan
                </button>
              </div>
            </div>
          )}

          {toast && (
            <div
              className="alert-box alert-safe"
              role="status"
              aria-live="polite"
              style={{ marginBottom: "1.1rem" }}
            >
              <span>{toast}</span>
              <button type="button" className="btn btn-sm" onClick={() => setToast(null)}>
                Tutup
              </button>
            </div>
          )}

          {loadError && (
            <div className="alert-box alert-error" role="alert" style={{ marginBottom: "1.1rem" }}>
              <span>{loadError}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void refreshOperationalData()}
              >
                Muat Ulang
              </button>
            </div>
          )}

          {/* CREATOR (CLIPPER & AFILIATOR) WORKSPACE */}
          {role === "creator" && (activeSection === "overview" || activeSection === "finance") && (
            <div key={`${role}-${activeSection}`} className="section-enter">
              <CreatorWorkspace
                section={activeSection}
                campaignName={state.campaign?.name ?? "GlowSerum Niacinamide 5% Q1"}
                submissions={state.submissions}
                batches={state.batches}
                approvals={state.approvals}
                companion={state.companion}
                activeCreatorHandle={activeCreatorHandle}
                onChangeCreatorHandle={setActiveCreatorHandle}
                onNavigate={navigateTo}
              />
            </div>
          )}

          {/* ADMIN / OWNER / DEV ANALYTICS OVERVIEW */}
          {role !== "creator" && activeSection === "overview" && state.summary && (
            <div key={`${role}-${activeSection}`} className="section-enter">
              <ExecutiveOverview
                role={role}
                summary={state.summary}
                companion={state.companion}
                campaignName={state.campaign?.name ?? "GlowSerum Niacinamide 5% Q1"}
                submissions={state.submissions}
                batches={state.batches}
                payoutSummary={state.payoutSummary}
                approvals={state.approvals}
                isAnalyzing={isAnalyzingAi}
                onRefreshAi={() => void handleRefreshAi()}
                onNavigate={navigateTo}
              />
            </div>
          )}

          {/* STUDIO KLIP (Role-aware: Creator vs Admin/Dev) */}
          {activeSection === "clips" && state.campaign && (
            <div key={`${role}-${activeSection}`} className="section-enter">
              <ComplianceTab
                role={role}
                campaign={state.campaign}
                rulebooks={state.rulebooks}
                submissions={state.submissions}
                companion={state.companion}
                selectedSubmissionId={selectedSubmissionId}
                initialRun={state.latestRun}
                activeCreatorHandle={role === "creator" ? activeCreatorHandle : undefined}
                onSelectSubmission={setSelectedSubmissionId}
                onChangeRulebook={handleChangeRulebook}
                onDataMutated={handleDataMutated}
                onNavigate={navigateTo}
              />
            </div>
          )}

          {/* FINANCE & PAYOUTS (Admin & Owner) */}
          {role !== "creator" && activeSection === "finance" && state.campaign && (
            <div key={`${role}-${activeSection}`} className="section-enter">
              <PayoutsTab
                campaignId={state.campaign.id}
                policy={state.campaign.autonomyPolicy}
                batches={state.batches}
                summary={state.payoutSummary}
                onDataMutated={handleDataMutated}
                onNavigate={navigateTo}
              />
            </div>
          )}

          {/* APPROVAL CENTER (Admin & Owner) */}
          {activeSection === "approvals" && (
            <div key={`${role}-${activeSection}`} className="section-enter">
              <ApprovalsTab approvals={state.approvals} onDataMutated={handleDataMutated} />
            </div>
          )}

          {/* GOVERNANCE & AUDIT (Owner & Developer) */}
          {activeSection === "governance" && state.campaign && (
            <div key={`${role}-${activeSection}`} className="section-enter">
              <PoliciesTab
                campaign={state.campaign}
                exceptions={state.exceptions}
                auditLogs={state.auditLogs}
                themeSetting={themeSetting}
                systemScheme={systemScheme}
                onChangeThemeSetting={handleSettingsThemeChange}
                onDataMutated={handleDataMutated}
              />
            </div>
          )}

          {/* DEVELOPER CONSOLE (Developer Only) */}
          {activeSection === "developer" && state.campaign && (
            <div key={`${role}-${activeSection}`} className="section-enter">
              <DeveloperConsoleTab
                systemStatus={state.systemStatus}
                companion={state.companion}
                submissions={state.submissions}
                latestRun={state.latestRun}
                campaignId={state.campaign.id}
                isResetting={isResetting}
                onResetAndSeedSupabase={() => void handleResetAndSeed()}
                onDataMutated={handleDataMutated}
              />
            </div>
          )}
        </main>

        <QuickGuideDialog
          open={guideOpen}
          currentRole={role}
          pendingApprovalsCount={pendingApprovalsCount}
          totalSubmissionsCount={state.submissions.length}
          companion={state.companion}
          defaultSubmissionId={state.submissions[0]?.id}
          isResetting={isResetting}
          onClose={() => setGuideOpen(false)}
          onJumpTo={jumpToRoleAndSection}
          onResetDemo={() => void handleResetAndSeed()}
        />

        <footer className="site-footer">
          <div className="footer-inner">
            <span>
              <strong>AfiliOps</strong> · Platform Manajemen Clipper, Afiliator &amp; Komisi Otomatis
            </span>
            <span className="text-xs muted">
              Portal aktif: {profile.label} ({profile.routePath})
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

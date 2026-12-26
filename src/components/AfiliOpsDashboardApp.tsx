"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { CampaignRecord } from "@/db/types";
import { ApprovalsTab } from "./ApprovalsTab";
import { ComplianceTab } from "./ComplianceTab";
import { OverviewTab } from "./OverviewTab";
import { PayoutsTab } from "./PayoutsTab";
import { PoliciesTab } from "./PoliciesTab";
import type { DashboardBootstrapState, WorkspaceTab } from "./types";

interface AfiliOpsDashboardAppProps {
  readonly initialData: DashboardBootstrapState;
}

const NAV_ITEMS: readonly {
  readonly id: WorkspaceTab;
  readonly label: string;
  readonly icon: "dashboard" | "video" | "ledger" | "shield" | "sliders";
}[] = [
  { id: "overview", label: "Dashboard AI", icon: "dashboard" },
  { id: "compliance", label: "Audit Video", icon: "video" },
  { id: "payouts", label: "Rekonsiliasi", icon: "ledger" },
  { id: "approvals", label: "Antrean HITL", icon: "shield" },
  { id: "policies", label: "Kebijakan & Audit", icon: "sliders" },
];

function NavIcon({ kind }: { readonly kind: (typeof NAV_ITEMS)[number]["icon"] }) {
  if (kind === "dashboard") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <rect x="13" y="3" width="8" height="5" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <rect x="13" y="10" width="8" height="11" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <rect x="3" y="13" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  if (kind === "video") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="5" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <path d="M17 10L21 7.5V16.5L17 14" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "ledger") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 6H20M4 12H20M4 18H14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="18" cy="18" r="2.5" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  if (kind === "shield") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3L19 6V11.5C19 16.2 16 19.8 12 21C8 19.8 5 16.2 5 11.5V6L12 3Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M9.5 12L11.2 13.7L14.8 10.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStoredScheme(): "dark" | "light" | "system" {
  try {
    const val = localStorage.getItem("color-scheme");
    if (val === "light") return "light";
    if (val === "light dark") return "system";
    if (val === "dark") return "dark";
  } catch {
    // Ignore storage errors
  }
  return "dark";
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

export function AfiliOpsDashboardApp({ initialData }: AfiliOpsDashboardAppProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [state, setState] = useState<DashboardBootstrapState>(initialData);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>(
    initialData.submissions[0]?.id ?? "",
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const themeSetting = useSyncExternalStore<"dark" | "light" | "system">(
    subscribeThemeStorage,
    readStoredScheme,
    () => "dark",
  );
  const systemScheme = useSyncExternalStore<"light" | "dark">(
    subscribeSystemScheme,
    getSystemScheme,
    () => "dark",
  );

  useEffect(() => {
    applySchemeMeta(themeSetting);
  }, [themeSetting]);

  // Close mobile drawer on Escape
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
          throw new Error("Sebagian endpoint API gagal dimuat.");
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
        setLoadError(
          err instanceof Error ? err.message : "Gagal menyegarkan data AfiliOps.",
        );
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

  function navigateTo(tab: WorkspaceTab, submissionId?: string) {
    if (submissionId) setSelectedSubmissionId(submissionId);
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setGlobalQuery("");
  }

  async function handleRefreshAi() {
    setIsAnalyzingAi(true);
    try {
      await refreshOperationalData({ includeLiveAi: true });
      showToast("Analisis AI live diperbarui dari data operasional terbaru.");
    } finally {
      setIsAnalyzingAi(false);
    }
  }

  async function handleResetSandbox() {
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
            ? `Data sandbox direset dan disinkronkan ke ${data.tablesSeeded} tabel Supabase PostgreSQL.`
            : "Data sandbox dikembalikan ke kondisi awal (GlowSerum Q1, 201 order, 3 antrean HITL).",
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
      showToast(`Preset Brand Rulebook diganti ke ${presetId}.`);
    }
  }

  async function handleDataMutated(message: string) {
    await refreshOperationalData({ includeLiveAi: false });
    showToast(message);
  }

  // Real interactive quick-search results across submissions, approvals, and payout batches
  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: Array<{
      readonly id: string;
      readonly label: string;
      readonly meta: string;
      readonly tab: WorkspaceTab;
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
          meta: `Audit Video · Skor ${sub.complianceScore ?? "-"}`,
          tab: "compliance",
          subId: sub.id,
        });
      }
    }

    for (const app of state.approvals) {
      if (
        app.title.toLowerCase().includes(q) ||
        app.creatorHandle.toLowerCase().includes(q) ||
        app.toolName.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `app-${app.id}`,
          label: app.title,
          meta: `Antrean HITL · ${app.status}`,
          tab: "approvals",
        });
      }
    }

    for (const b of state.batches) {
      if (
        b.creatorHandle.toLowerCase().includes(q) ||
        b.anomalies.some((a) => a.code.toLowerCase().includes(q))
      ) {
        hits.push({
          id: `pay-${b.id}`,
          label: `Payout ${b.creatorHandle}`,
          meta: `Rekonsiliasi · ${b.status}`,
          tab: "payouts",
        });
      }
    }

    return hits.slice(0, 6);
  }, [globalQuery, state.approvals, state.batches, state.submissions]);

  const pendingHitlCount = state.approvals.filter(
    (a) => a.status === "WAITING_HUMAN_APPROVAL",
  ).length;

  return (
    <div className="app-shell">
      {/* Mobile Drawer Backdrop */}
      <div
        className={`mobile-drawer-backdrop ${mobileMenuOpen ? "is-open" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Left Executive Sidebar */}
      <aside
        id="app-sidebar"
        className={`sidebar ${mobileMenuOpen ? "is-open" : ""}`}
        aria-label="Navigasi ruang kerja AfiliOps"
      >
        <div className="sidebar-top">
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
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="brand-meta">
              <span className="brand-name">AfiliOps</span>
              <span className="brand-sub">AI Finishing &amp; Escrow</span>
            </span>
          </a>

          <nav aria-label="Utama">
            <div className="sidebar-section-label">Ruang Kerja</div>
            <ul className="sidebar-nav-list">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="sidebar-nav-btn"
                    aria-current={activeTab === item.id ? "page" : undefined}
                    onClick={() => navigateTo(item.id)}
                  >
                    <span className="sidebar-nav-left">
                      <NavIcon kind={item.icon} />
                      <span>{item.label}</span>
                    </span>
                    {item.id === "approvals" && (
                      <span
                        className={`nav-count-badge ${pendingHitlCount === 0 ? "is-zero" : ""}`}
                        aria-live="polite"
                        aria-label={`${pendingHitlCount} antrean menunggu persetujuan`}
                      >
                        {pendingHitlCount}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Live System Telemetry Card */}
        <div className="sidebar-telemetry" aria-label="Status mesin dan database">
          <div className="sidebar-section-label" style={{ paddingInline: 0, marginBlockEnd: "0.2rem" }}>
            Status Engine
          </div>
          <div className="telemetry-row">
            <span className="muted">AI Agent</span>
            <span className="mono row-wrap" style={{ gap: "0.35rem" }}>
              <span
                className={`status-dot ${
                  state.systemStatus.aiProvider === "gemini" ? "is-live" : "is-warn"
                }`}
              />
              {state.systemStatus.aiProvider === "gemini" ? "Gemini Live" : "Sandbox"}
            </span>
          </div>
          <div className="telemetry-row">
            <span className="muted">Database</span>
            <span className="mono row-wrap" style={{ gap: "0.35rem" }}>
              <span
                className={`status-dot ${
                  state.systemStatus.databaseMode === "postgresql-drizzle" ? "is-live" : "is-warn"
                }`}
              />
              {state.systemStatus.databaseMode === "postgresql-drizzle"
                ? "Supabase PG"
                : "In-Memory"}
            </span>
          </div>
          <div className="telemetry-row">
            <span className="muted">Luna Studio</span>
            <span className="mono row-wrap" style={{ gap: "0.35rem" }}>
              <span
                className={`status-dot ${state.companion?.available ? "is-live" : ""}`}
              />
              {state.companion?.available ? "Lokal :8000" : "Cloud Mode"}
            </span>
          </div>
        </div>
      </aside>

      {/* Right Main Column */}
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
                Cari kreator, antrean HITL, atau anomali payout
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
                placeholder="Cari @kreator, anomali, atau antrean HITL..."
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
                      onClick={() => navigateTo(hit.tab, hit.subId)}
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
            <span className="campaign-pill">
              <span className="status-dot is-live" aria-hidden="true" />
              <span>{state.campaign?.name ?? "GlowSerum Q1"}</span>
            </span>

            <button
              type="button"
              className="btn btn-sm btn-brand hide-xs"
              onClick={() => void handleRefreshAi()}
              disabled={isAnalyzingAi}
            >
              {isAnalyzingAi ? "Menganalisis..." : "Analisis AI"}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={handleToggleTheme}
              aria-label={
                effectiveScheme === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap"
              }
            >
              <span aria-hidden="true">{effectiveScheme === "dark" ? "☀" : "☾"}</span>
              <span className="hide-xs">{effectiveScheme === "dark" ? "Terang" : "Gelap"}</span>
            </button>
          </div>
        </header>

        <main id="main-content" className="app-main">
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
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void refreshOperationalData()}
              >
                Muat Ulang
              </button>
            </div>
          )}

          {activeTab === "overview" && state.summary && (
            <OverviewTab
              summary={state.summary}
              companion={state.companion}
              campaignName={state.campaign?.name ?? "GlowSerum Niacinamide 5% Q1"}
              submissions={state.submissions}
              batches={state.batches}
              payoutSummary={state.payoutSummary}
              approvals={state.approvals}
              auditLogs={state.auditLogs}
              isAnalyzing={isAnalyzingAi}
              isResetting={isResetting}
              onRefreshAi={() => void handleRefreshAi()}
              onResetSandbox={() => void handleResetSandbox()}
              onNavigate={navigateTo}
            />
          )}

          {activeTab === "compliance" && state.campaign && (
            <ComplianceTab
              campaign={state.campaign}
              rulebooks={state.rulebooks}
              submissions={state.submissions}
              selectedSubmissionId={selectedSubmissionId}
              initialRun={state.latestRun}
              onSelectSubmission={setSelectedSubmissionId}
              onChangeRulebook={handleChangeRulebook}
              onDataMutated={handleDataMutated}
              onNavigate={navigateTo}
            />
          )}

          {activeTab === "payouts" && state.campaign && (
            <PayoutsTab
              campaignId={state.campaign.id}
              policy={state.campaign.autonomyPolicy}
              batches={state.batches}
              summary={state.payoutSummary}
              onDataMutated={handleDataMutated}
              onNavigate={navigateTo}
            />
          )}

          {activeTab === "approvals" && (
            <ApprovalsTab approvals={state.approvals} onDataMutated={handleDataMutated} />
          )}

          {activeTab === "policies" && state.campaign && (
            <PoliciesTab
              campaign={state.campaign}
              exceptions={state.exceptions}
              auditLogs={state.auditLogs}
              themeSetting={themeSetting}
              systemScheme={systemScheme}
              onChangeThemeSetting={handleSettingsThemeChange}
              onDataMutated={handleDataMutated}
            />
          )}
        </main>

        <footer className="site-footer">
          <div className="footer-inner">
            <span>
              <strong>AfiliOps</strong> · Engine 2: AI Finishing Trainer &amp; Main Operations Dashboard (Tech League GDGoC IPB 2026/2027)
            </span>
            <span className="mono">
              Pre-screening Copilot (Bukan Putusan Hukum Regulator) · Zero LLM Arithmetic
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

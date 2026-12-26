"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CampaignRecord } from "@/db/types";
import { ApprovalsTab } from "./ApprovalsTab";
import { ComplianceTab } from "./ComplianceTab";
import { OverviewTab } from "./OverviewTab";
import { PayoutsTab } from "./PayoutsTab";
import { PoliciesTab } from "./PoliciesTab";
import type { DashboardBootstrapState, WorkspaceTab } from "./types";

const NAV_ITEMS: readonly { readonly id: WorkspaceTab; readonly label: string }[] = [
  { id: "overview", label: "Dashboard AI" },
  { id: "compliance", label: "Audit Video" },
  { id: "payouts", label: "Rekonsiliasi" },
  { id: "approvals", label: "Antrean HITL" },
  { id: "policies", label: "Kebijakan" },
];

const EMPTY_STATE: DashboardBootstrapState = {
  campaign: null,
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

export function AfiliOpsDashboardApp() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [state, setState] = useState<DashboardBootstrapState>(EMPTY_STATE);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Responsive navbar refs (modern-web-guidance: navbar)
  const headerRef = useRef<HTMLElement | null>(null);
  const headerInnerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  const lastHeaderWidthRef = useRef<number>(0);

  // Dark mode state synced via useSyncExternalStore (React 19 idiomatic, zero hydration mismatch)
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

  const fetchAllData = useCallback(async (opts?: { forceAiPost?: boolean }) => {
    try {
      const [
        campRes,
        dashRes,
        subRes,
        payRes,
        appRes,
        excRes,
        logRes,
      ] = await Promise.all([
        fetch("/api/campaigns", { cache: "no-store" }),
        fetch("/api/dashboard/ai-summary", {
          method: opts?.forceAiPost ? "POST" : "GET",
          cache: "no-store",
        }),
        fetch("/api/submissions", { cache: "no-store" }),
        fetch("/api/payout-batches", { cache: "no-store" }),
        fetch("/api/approvals", { cache: "no-store" }),
        fetch("/api/exceptions", { cache: "no-store" }),
        fetch("/api/audit-logs", { cache: "no-store" }),
      ]);

      if (!campRes.ok || !dashRes.ok || !subRes.ok || !payRes.ok || !appRes.ok) {
        throw new Error("Sebagian endpoint API gagal dimuat. Periksa server lokal.");
      }

      const [campJson, dashJson, subJson, payJson, appJson, excJson, logJson] =
        await Promise.all([
          campRes.json(),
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
        campaign: campJson.campaigns?.[0] ?? null,
        rulebooks: campJson.rulebooks ?? [],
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
        err instanceof Error ? err.message : "Gagal memuat data operasional AfiliOps.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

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

  // Keep <meta name="color-scheme"> synchronized with current store setting
  useEffect(() => {
    applySchemeMeta(themeSetting);
  }, [themeSetting]);

  // Responsive navbar ResizeObserver (modern-web-guidance: navbar)
  useEffect(() => {
    const header = headerRef.current;
    const inner = headerInnerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    const syncNavLayout = (force = false) => {
      const width = header.getBoundingClientRect().width;
      const isWideNow = header.classList.contains("is-wide");
      if (!force && !isWideNow && width <= lastHeaderWidthRef.current) {
        lastHeaderWidthRef.current = width;
        return;
      }
      lastHeaderWidthRef.current = width;

      const wasOpen = menu.matches(":popover-open");
      header.classList.add("is-measuring");
      header.classList.add("is-wide");
      menu.removeAttribute("popover");

      const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

      if (fitsInline) {
        header.classList.add("is-wide");
        menu.removeAttribute("popover");
      } else {
        header.classList.remove("is-wide");
        menu.setAttribute("popover", "auto");
        if (wasOpen && typeof menu.showPopover === "function") {
          try {
            menu.showPopover();
          } catch {
            // Ignore if already open
          }
        }
      }

      window.requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    syncNavLayout(true);
    const ro = new ResizeObserver(() => syncNavLayout(false));
    ro.observe(header);
    ro.observe(menu);
    return () => ro.disconnect();
  }, [state.approvals.length]);

  const effectiveScheme: "light" | "dark" =
    themeSetting === "system" ? systemScheme : themeSetting;

  function handleHeaderThemeToggle() {
    const target: "light" | "dark" = effectiveScheme === "dark" ? "light" : "dark";
    const sys = getSystemScheme();
    if (target === sys) {
      try {
        localStorage.removeItem("color-scheme");
      } catch {
        // Ignore
      }
      applySchemeMeta("system");
    } else {
      try {
        localStorage.setItem("color-scheme", target);
      } catch {
        // Ignore
      }
      applySchemeMeta(target);
    }
    notifyThemeListeners();
  }

  function handleSettingsThemeChange(next: "system" | "light" | "dark") {
    try {
      if (next === "system") {
        localStorage.removeItem("color-scheme");
      } else {
        localStorage.setItem("color-scheme", next);
      }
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
    const menu = menuRef.current;
    if (menu && menu.hasAttribute("popover") && menu.matches(":popover-open")) {
      try {
        menu.hidePopover();
      } catch {
        // Ignore
      }
    }
  }

  async function handleRefreshAi() {
    setIsAnalyzingAi(true);
    await fetchAllData({ forceAiPost: true });
    setIsAnalyzingAi(false);
    showToast("Ringkasan AI Dashboard Utama berhasil diperbarui dari data operasional terbaru.");
  }

  async function handleResetSandbox() {
    setIsResetting(true);
    try {
      const res = await fetch("/api/sandbox/seed", { method: "POST" });
      if (res.ok) {
        await fetchAllData();
        showToast("Data sandbox dikembalikan ke kondisi awal (GlowSerum Q1, 201 order, 3 antrean HITL).");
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
      await fetchAllData();
      showToast(`Preset Brand Rulebook diganti ke ${presetId}. Jalankan Audit SSE untuk evaluasi ulang.`);
    }
  }

  async function handleDataMutated(message: string) {
    await fetchAllData();
    showToast(message);
  }

  const pendingHitlCount = state.approvals.filter(
    (a) => a.status === "WAITING_HUMAN_APPROVAL",
  ).length;

  return (
    <>
      <header ref={headerRef} className="site-header">
        <div ref={headerInnerRef} className="header-inner">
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
            <span className="brand-name">AfiliOps</span>
            <span className="brand-tag">AI Studio</span>
          </a>

          <nav className="site-nav" aria-label="Utama">
            <button
              type="button"
              className="menu-button"
              popoverTarget="site-menu"
              popoverTargetAction="toggle"
              aria-controls="site-menu"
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

            <ul ref={menuRef} id="site-menu" className="site-menu" popover="auto">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="nav-item-btn"
                    aria-current={activeTab === item.id ? "page" : undefined}
                    onClick={() => navigateTo(item.id)}
                  >
                    <span>{item.label}</span>
                    {item.id === "approvals" && (
                      <span
                        className={`nav-badge ${pendingHitlCount === 0 ? "is-zero" : ""}`}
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

          <div className="header-actions">
            <button
              type="button"
              className="theme-toggle"
              onClick={handleHeaderThemeToggle}
              aria-label={
                effectiveScheme === "dark"
                  ? "Ubah ke tema terang"
                  : "Ubah ke tema gelap"
              }
            >
              <span aria-hidden="true">{effectiveScheme === "dark" ? "☀" : "☾"}</span>
              <span className="theme-toggle-text">
                {effectiveScheme === "dark" ? "Terang" : "Gelap"}
              </span>
            </button>
          </div>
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
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setToast(null)}
            >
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
              onClick={() => void fetchAllData()}
            >
              Muat Ulang
            </button>
          </div>
        )}

        {isLoading ? (
          <section className="surface-card stack-md" aria-label="Memuat workspace AfiliOps">
            <div className="skeleton-line" style={{ maxWidth: "40%" }} />
            <div className="skeleton-line" />
            <div className="skeleton-line" style={{ maxWidth: "75%" }} />
          </section>
        ) : (
          <>
            {activeTab === "overview" && (
              <OverviewTab
                summary={state.summary}
                companion={state.companion}
                campaignName={state.campaign?.name ?? "GlowSerum Niacinamide 5% Q1"}
                submissions={state.submissions}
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
              <ApprovalsTab
                approvals={state.approvals}
                onDataMutated={handleDataMutated}
              />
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
          </>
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
    </>
  );
}

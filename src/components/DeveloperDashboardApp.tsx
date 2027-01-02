"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AgentRunRecord,
  ApprovalRequestRecord,
  AuditLogRecord,
  BrandRecord,
} from "@/db/types";
import { useSupabaseRealtime } from "@/hooks/useSupabaseRealtime";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { HelpGuideTrigger } from "./HelpGuideModal";
import type { AuthUserDto } from "./types";

const ProfileSettingsPanel = dynamic(
  () => import("./ProfileSettingsPanel").then((m) => m.ProfileSettingsPanel),
  {
    loading: () => (
      <div
        className="panel"
        aria-busy="true"
        style={{ minHeight: "14rem", display: "grid", placeItems: "center" }}
      >
        <span className="muted" style={{ fontSize: "0.875rem" }}>
          Memuat pengaturan profil...
        </span>
      </div>
    ),
  },
);

type DevTab = "health" | "agent_logs" | "database" | "users" | "profile";

interface DevUserDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: string;
  readonly isPlatformDeveloper: boolean;
  readonly creatorHandle: string | null;
  readonly createdAt: string;
}

interface DeveloperPayload {
  readonly brands: readonly BrandRecord[];
  readonly selectedBrandId: string | null;
  readonly health: {
    readonly databaseConfigured: boolean;
    readonly databaseConnected: boolean;
    readonly dbLatencyMs: number;
    readonly supabaseAuthConfigured: boolean;
    readonly realtimeEnabled: boolean;
    readonly aiProvider: string;
    readonly model: string;
    readonly liteModel: string;
    readonly companion: {
      readonly available: boolean;
      readonly mode: string;
      readonly studioUrl: string | null;
      readonly beEngineConnected: boolean;
    };
    readonly pythonEngine?: {
      readonly available: boolean;
      readonly url: string | null;
      readonly rttMs: number | null;
      readonly version: string | null;
      readonly pythonVersion: string | null;
      readonly capabilities: readonly string[];
      readonly fallbackActive: boolean;
      readonly message: string;
    };
    readonly plpgsqlCore?: {
      readonly enabled: boolean;
      readonly postgresVersion: string | null;
      readonly plpgsqlCoreVersion: string | null;
    };
    readonly timestamp: string;
  };
  readonly tableCounts: Readonly<Record<string, number>>;
  readonly recentRuns: readonly AgentRunRecord[];
  readonly recentAuditLogs: readonly AuditLogRecord[];
  readonly recentApprovals: readonly ApprovalRequestRecord[];
  readonly users: readonly DevUserDto[];
}

function DevNavIcon({ id }: { readonly id: DevTab | "portal" }) {
  switch (id) {
    case "health":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 12H7L10 5L14 19L17 12H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "agent_logs":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7 9L10 12L7 15M12 15H17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "database":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <ellipse cx="12" cy="6" rx="7" ry="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5 6V18C5 19.7 8.1 21 12 21C15.9 21 19 19.7 19 18V6" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5 12C5 13.7 8.1 15 12 15C15.9 15 19 13.7 19 12" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case "users":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="9" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 19C3 16 5.7 14 9 14C12.3 14 15 16 15 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="17" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M16 14.5C18.5 14.8 21 16.3 21 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "profile":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5 20C5 16.7 8.1 14.5 12 14.5C15.9 14.5 19 16.7 19 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "portal":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M14 4H20V10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 14L20 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M20 14V19C20 20.1 19.1 21 18 21H5C3.9 21 3 20.1 3 19V6C3 4.9 3.9 4 5 4H10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

export function DeveloperDashboardApp({
  initialUser,
}: {
  readonly initialUser: AuthUserDto;
}) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserDto>(initialUser);
  const [activeTab, setActiveTab] = useState<DevTab>("health");
  const [filterBrandId, setFilterBrandId] = useState<string>("");
  const [data, setData] = useState<DeveloperPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pingResult, setPingResult] = useState<{
    readonly endpoint: string;
    readonly ok: boolean;
    readonly httpStatus: number;
    readonly rttMs: number;
    readonly payload: string;
  } | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const [runPhaseFilter, setRunPhaseFilter] = useState<string>("ALL");
  const [auditSearch, setAuditSearch] = useState("");

  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);

  const loadData = useCallback(async () => {
    try {
      const qs = filterBrandId ? `?brandId=${encodeURIComponent(filterBrandId)}` : "";
      const res = await fetch(`/api/portal/developer${qs}`, { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Failed to load developer diagnostics.");
      setData(json);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Diagnostics request failed.");
    } finally {
      setIsLoading(false);
    }
  }, [router, filterBrandId]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadData();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadData]);

  useEffect(() => {
    const stored = (() => {
      try {
        return localStorage.getItem("color-scheme");
      } catch {
        return null;
      }
    })();
    const prefersDark =
      stored === "dark" ||
      (stored !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const timer = window.setTimeout(() => setIsDark(prefersDark), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const triggerEl = mobileTriggerRef.current;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const closeBtn = sidebarRef.current?.querySelector<HTMLButtonElement>(
      ".sidebar-close-mobile-btn",
    );
    closeBtn?.focus();

    const mq = window.matchMedia("(min-width: 1025px)");
    const onResize = (ev: MediaQueryListEvent) => {
      if (ev.matches) setMobileOpen(false);
    };
    mq.addEventListener("change", onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (e.key === "Tab" && sidebarRef.current) {
        const focusables = sidebarRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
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
      (triggerEl ?? prevFocus)?.focus?.();
    };
  }, [mobileOpen]);

  const { status: rtStatus, lastEventAt } = useSupabaseRealtime({
    enabled: true,
    brandId: filterBrandId || null,
    onDatabaseChange: () => void loadData(),
  });

  function handleToggleTheme() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    const val = nextDark ? "dark" : "light";
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) meta.content = val;
    try {
      localStorage.setItem("color-scheme", val);
    } catch {
      // Ignore storage access errors.
    }
  }

  async function runEndpointProbe(
    endpoint: "/api/health" | "/api/local-engine/status" | "/api/python-engine/eval",
    method: "GET" | "POST" = "GET",
  ) {
    setIsPinging(true);
    const t0 = performance.now();
    try {
      const res = await fetch(endpoint, { method, cache: "no-store" });
      const rttMs = Math.round(performance.now() - t0);
      const body = await res.json();
      setPingResult({
        endpoint: method === "POST" ? `POST ${endpoint}` : endpoint,
        ok: res.ok,
        httpStatus: res.status,
        rttMs,
        payload: JSON.stringify(body, null, 2),
      });
    } catch (err) {
      setPingResult({
        endpoint: method === "POST" ? `POST ${endpoint}` : endpoint,
        ok: false,
        httpStatus: 0,
        rttMs: Math.round(performance.now() - t0),
        payload: err instanceof Error ? err.message : "Network error",
      });
    } finally {
      setIsPinging(false);
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const totalRows = data
    ? Object.values(data.tableCounts).reduce((sum, n) => sum + n, 0)
    : 0;
  const maxTableRows = data ? Math.max(1, ...Object.values(data.tableCounts)) : 1;

  const filteredRuns = (data?.recentRuns ?? []).filter(
    (run) => runPhaseFilter === "ALL" || run.phase === runPhaseFilter,
  );
  const filteredAudits = (data?.recentAuditLogs ?? []).filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.eventType.toLowerCase().includes(q) ||
      log.actorId.toLowerCase().includes(q) ||
      log.summary.toLowerCase().includes(q) ||
      log.entityType.toLowerCase().includes(q)
    );
  });

  const devNav: readonly {
    readonly id: DevTab;
    readonly label: string;
    readonly shortLabel: string;
    readonly subtitle: string;
  }[] = [
    { id: "health", label: "System Health", shortLabel: "Health", subtitle: "PostgreSQL pooler, Gemini API, Supabase Realtime, and BE-Local-Engine bridge" },
    { id: "agent_logs", label: "Agent & Tool Logs", shortLabel: "Agent Logs", subtitle: "Phase A & Phase B orchestration traces and CutFixDirective JSON" },
    { id: "database", label: "Database & Audit", shortLabel: "Audit Logs", subtitle: "Append-only public.audit_logs stream scoped by tenant" },
    { id: "users", label: "Tenants & Users", shortLabel: "Tenants", subtitle: "Active multi-tenant brands and registered accounts" },
    { id: "profile", label: "Pengaturan Profil", shortLabel: "Profil", subtitle: "Identitas akun, foto profil, keamanan kata sandi, dan sesi aktif" },
  ];
  const activeDevMeta = devNav.find((d) => d.id === activeTab) ?? devNav[0]!;

  return (
    <div
      className={`dashboard-shell ${sidebarCollapsed ? "is-sidebar-collapsed" : ""} ${
        mobileOpen ? "is-drawer-open" : ""
      }`}
    >
      {mobileOpen && (
        <div className="drawer-backdrop" aria-hidden="true" onClick={() => setMobileOpen(false)} />
      )}

      <aside ref={sidebarRef} className="app-sidebar" aria-label="Developer Console Navigation">
        <div className="rail-surface">
          <div className="sidebar-brand-row">
            <div className="brand-lockup">
              <span className="brand-mark" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
                  <path d="M27.2 12.5H30.6V25.5L20.2 51H11.2L27.2 12.5Z" fill="currentColor" />
                  <path d="M33.4 12.5H36.8L52.8 51H43.8L33.4 25.5V12.5Z" fill="currentColor" />
                  <circle cx="32" cy="45.2" r="5" fill="currentColor" />
                </svg>
              </span>
              <span className="brand-name sidebar-label-text">AfiliOps</span>
            </div>
            <button
              type="button"
              className="sidebar-collapse-btn"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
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
              onClick={() => setMobileOpen(false)}
            >
              Tutup
            </button>
          </div>

          <div className="sidebar-campaign-box">
            <span className="status-chip status-hitl">Developer Console</span>
            <span className="text-xs mono muted">Multi-Tenant · 14 Tables</span>
          </div>

          <nav className="sidebar-nav" aria-label="Developer tabs">
            <div className="sidebar-nav-group">
              <div className="sidebar-group-title">Observability</div>
              <ul className="sidebar-nav-list">
                {devNav.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="sidebar-nav-btn"
                      title={item.label}
                      aria-current={activeTab === item.id ? "page" : undefined}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileOpen(false);
                      }}
                    >
                      <span className="sidebar-nav-icon">
                        <DevNavIcon id={item.id} />
                      </span>
                      <span className="sidebar-label-text">{item.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="sidebar-nav-group">
              <div className="sidebar-group-title">Uji Semua Portal</div>
              <ul className="sidebar-nav-list">
                {(
                  [
                    { href: "/dashboard/owner", label: "Owner Brand" },
                    { href: "/dashboard/admin", label: "Admin Operasional" },
                    { href: "/dashboard/kreator", label: "Kreator & Afiliator" },
                    { href: "/onboarding", label: "Onboarding Flow" },
                  ] as const
                ).map((portal) => (
                  <li key={portal.href}>
                    <Link
                      href={portal.href}
                      className="sidebar-nav-btn"
                      title={portal.label}
                      style={{ textDecoration: "none" }}
                      onClick={() => setMobileOpen(false)}
                    >
                      <span className="sidebar-nav-icon">
                        <DevNavIcon id="portal" />
                      </span>
                      <span className="sidebar-label-text">{portal.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>

          <div className="sidebar-user-footer">
            <button
              type="button"
              className="sidebar-user-meta-btn"
              onClick={() => {
                setActiveTab("profile");
                setMobileOpen(false);
              }}
              title="Buka Pengaturan Profil"
            >
              <span className="user-initials" aria-hidden="true" style={{ overflow: "hidden" }}>
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt="" width={36} height={36} className="profile-avatar-img" />
                ) : (
                  user.displayName.slice(0, 2).toUpperCase()
                )}
              </span>
              <div className="sidebar-user-text sidebar-label-text">
                <strong className="text-sm">{user.displayName}</strong>
                <span className="text-xs muted">{user.email}</span>
              </div>
            </button>
            <button
              type="button"
              className="btn btn-sm btn-block"
              onClick={() => void handleSignOut()}
            >
              <span className="sidebar-label-text">Sign Out</span>
              {sidebarCollapsed && <span aria-hidden="true">Out</span>}
            </button>
          </div>
        </div>
      </aside>

      <div className="app-workspace">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              ref={mobileTriggerRef}
              type="button"
              className="mobile-menu-trigger"
              aria-expanded={mobileOpen}
              aria-label="Buka menu navigasi"
              onClick={() => setMobileOpen(true)}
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
              <span className="text-xs mono muted workspace-switcher-label">
                Tenant:
              </span>
              <label htmlFor="dev-brand-filter" className="sr-only">
                Filter telemetry by brand tenant
              </label>
              <select
                id="dev-brand-filter"
                className="workspace-switcher-select"
                value={filterBrandId}
                onChange={(e) => setFilterBrandId(e.target.value)}
              >
                <option value="">All Tenants ({data?.brands.length ?? 0} brands)</option>
                {(data?.brands ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.niche})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <nav className="topbar-pill-nav" aria-label="Developer quick navigation">
            {devNav.map((item) => (
              <button
                key={item.id}
                type="button"
                className="topbar-pill-btn"
                aria-current={activeTab === item.id ? "page" : undefined}
                onClick={() => setActiveTab(item.id)}
              >
                {item.shortLabel}
              </button>
            ))}
          </nav>

          <div className="topbar-right">
            <span
              className={`status-chip mono ${rtStatus === "SUBSCRIBED" ? "status-safe" : "status-hitl"}`}
            >
              WS: {rtStatus}
            </span>
            <HelpGuideTrigger role="developer" featureId={activeTab} variant="topbar" />
            <button
              type="button"
              className="theme-toggle"
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              onClick={handleToggleTheme}
            >
              <span aria-hidden="true">{isDark ? "☀" : "☾"}</span>
              <span className="theme-toggle-text">{isDark ? "Terang" : "Gelap"}</span>
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void loadData()}>
              Refresh
            </button>
          </div>
        </header>

        <main id="main-content" className="app-canvas">
          <div className="page-header-strip">
            <div className="page-header-left">
              <h1 className="page-header-title">{activeDevMeta.label}</h1>
              <HelpGuideTrigger
                role="developer"
                featureId={activeTab}
                variant="inline"
                label={`Panduan penggunaan ${activeDevMeta.label}`}
              />
            </div>
            <span className="text-xs muted">{activeDevMeta.subtitle}</span>
          </div>

          {errorMsg && (
            <div className="alert-box alert-error" role="alert" style={{ marginBottom: "1rem" }}>
              <span>{errorMsg}</span>
            </div>
          )}

          {activeTab === "profile" ? (
            <ProfileSettingsPanel
              user={user}
              portalRole="developer"
              onProfileUpdated={(next) => setUser(next)}
            />
          ) : isLoading || !data ? (
            <section className="surface-card stack-md">
              <p className="text-sm mono muted">Loading live Supabase &amp; multi-tenant telemetry...</p>
              <div className="skeleton-line" style={{ maxWidth: "40%" }} />
              <div className="skeleton-line" />
            </section>
          ) : (
            <>
              {activeTab === "health" && (
                <section className="stack-lg">
                  <div className="kpi-grid-4">
                    <div className="kpi-card">
                      <span className="kpi-label">PostgreSQL Pooler</span>
                      <span className="kpi-value kpi-value-safe mono">
                        {data.health.databaseConnected ? `${data.health.dbLatencyMs} ms` : "DOWN"}
                      </span>
                      <span className="text-xs mono muted">
                        connected={String(data.health.databaseConnected)}
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Active Brands / Users</span>
                      <span className="kpi-value mono">
                        {data.brands.length} / {data.users.length}
                      </span>
                      <span className="text-xs mono muted">
                        multi-tenant RLS active (42 policies)
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Gemini Interactions API</span>
                      <span className="kpi-value">{data.health.aiProvider.toUpperCase()}</span>
                      <span className="text-xs mono muted">
                        {data.health.model} / {data.health.liteModel}
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Supabase Auth &amp; Realtime</span>
                      <span className="kpi-value">
                        {data.health.realtimeEnabled ? "ONLINE" : "DEGRADED"}
                      </span>
                      <span className="text-xs mono muted">
                        ws={rtStatus} · beEngine={String(data.health.companion.beEngineConnected)}
                      </span>
                    </div>
                  </div>

                  <div className="dashboard-split-wide">
                    <div className="surface-card stack-md">
                      <div className="row-between">
                        <h2>PostgreSQL Live Table Counts (14 Tables)</h2>
                        <span className="status-chip mono">Total: {totalRows} rows</span>
                      </div>
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Table Name (public)</th>
                              <th style={{ minWidth: "140px" }}>Distribution</th>
                              <th className="num">Rows</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(data.tableCounts).map(([tbl, cnt]) => (
                              <tr key={tbl}>
                                <td className="mono">{tbl}</td>
                                <td>
                                  <div className="hatch-bar-track" style={{ blockSize: "12px" }} aria-hidden="true">
                                    <div
                                      className="hatch-bar-fill is-mint"
                                      style={{
                                        inlineSize: `${cnt > 0 ? Math.max(8, Math.round((cnt / maxTableRows) * 100)) : 0}%`,
                                      }}
                                    />
                                  </div>
                                </td>
                                <td className="num mono" style={{ fontWeight: 700 }}>
                                  {cnt}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="stack-md sticky-side">
                      <div className="surface-card stack-md">
                        <div className="row-between">
                          <h2>Live Endpoint &amp; Bridge Probes</h2>
                          <div className="row-wrap">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={isPinging}
                              onClick={() => void runEndpointProbe("/api/health")}
                            >
                              {isPinging ? "Pinging..." : "Test /api/health"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={isPinging}
                              onClick={() => void runEndpointProbe("/api/python-engine/eval", "POST")}
                            >
                              Run Python 20-Case Eval
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={isPinging}
                              onClick={() => void runEndpointProbe("/api/local-engine/status")}
                            >
                              Test Local Engine
                            </button>
                          </div>
                        </div>

                        <div className="divider-list">
                          <div className="divider-item row-between text-xs mono">
                            <span className="muted">Python FastAPI Engine (:8001)</span>
                            <strong>
                              {data.health.pythonEngine?.available
                                ? `ONLINE (Py ${data.health.pythonEngine.pythonVersion ?? "3.12"} · ${data.health.pythonEngine.rttMs ?? 0} ms)`
                                : "standby (TypeScript fallback)"}
                            </strong>
                          </div>
                          <div className="divider-item row-between text-xs mono">
                            <span className="muted">Supabase PLpgSQL Core</span>
                            <strong>
                              {data.health.plpgsqlCore?.enabled
                                ? `ACTIVE (PG ${data.health.plpgsqlCore.postgresVersion ?? "17"} · v${data.health.plpgsqlCore.plpgsqlCoreVersion ?? "0.2.0"})`
                                : "checking"}
                            </strong>
                          </div>
                          <div className="divider-item row-between text-xs mono">
                            <span className="muted">Luna Local Companion (:8000)</span>
                            <strong>
                              {data.health.companion.available
                                ? data.health.companion.studioUrl ?? "CONNECTED"
                                : "cloud-sandbox (fallback)"}
                            </strong>
                          </div>
                          <div className="divider-item row-between text-xs mono">
                            <span className="muted">Last Telemetry Pull</span>
                            <strong>{new Date(data.health.timestamp).toLocaleTimeString("id-ID")}</strong>
                          </div>
                          <div className="divider-item row-between text-xs mono">
                            <span className="muted">Last Realtime Event</span>
                            <strong>
                              {lastEventAt
                                ? new Date(lastEventAt).toLocaleTimeString("id-ID")
                                : "Awaiting DB event"}
                            </strong>
                          </div>
                          <div className="divider-item row-between text-xs mono">
                            <span className="muted">Tenant Scope</span>
                            <strong>{filterBrandId || "ALL_TENANTS"}</strong>
                          </div>
                        </div>

                        {pingResult && (
                          <div className="stack-xs">
                            <span
                              className={`status-chip mono ${
                                pingResult.ok ? "status-safe" : "status-crit"
                              }`}
                            >
                              {pingResult.endpoint} · HTTP {pingResult.httpStatus} · {pingResult.rttMs} ms
                            </span>
                            <pre className="code-block mono">{pingResult.payload}</pre>
                          </div>
                        )}
                      </div>

                      <div className="surface-card stack-sm">
                        <h2>Quick Cross-Portal Verification</h2>
                        <p className="text-xs muted">
                          Akun Platform Developer dapat menguji seluruh portal dan membuat brand uji
                          kapan saja tanpa error 403.
                        </p>
                        <div className="row-wrap">
                          <Link href="/dashboard/owner" className="btn btn-sm">
                            Owner Brand
                          </Link>
                          <Link href="/dashboard/admin" className="btn btn-sm">
                            Admin Operasional
                          </Link>
                          <Link href="/dashboard/kreator" className="btn btn-sm">
                            Kreator &amp; Afiliator
                          </Link>
                          <Link href="/onboarding" className="btn btn-sm">
                            Onboarding
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "agent_logs" && (
                <section className="dashboard-split-studio">
                  <div className="surface-card stack-md">
                    <div className="row-between">
                      <h2>Recent Agent Runs ({filteredRuns.length})</h2>
                      <div className="filter-bar" role="group" aria-label="Filter agent phase">
                        {["ALL", "PHASE_A_COMPLIANCE", "PHASE_B_PAYOUT"].map((ph) => (
                          <button
                            key={ph}
                            type="button"
                            className="filter-pill"
                            aria-pressed={runPhaseFilter === ph}
                            onClick={() => setRunPhaseFilter(ph)}
                          >
                            {ph === "ALL" ? "ALL" : ph === "PHASE_A_COMPLIANCE" ? "FASE A" : "FASE B"}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredRuns.length === 0 ? (
                      <div className="empty-state">
                        <h3>No agent_runs recorded</h3>
                        <p className="text-xs mono muted">
                          Trigger a video audit or CSV reconciliation in Owner/Admin portal to
                          inspect tool call traces here.
                        </p>
                      </div>
                    ) : (
                      <div className="stack-md">
                        {filteredRuns.map((run) => (
                          <div key={run.id} className="surface-subtle stack-sm">
                            <div className="row-between">
                              <span className="mono text-sm" style={{ fontWeight: 700 }}>
                                {run.phase} · {run.modelId}
                              </span>
                              <span className="status-chip mono">{run.status}</span>
                            </div>
                            <span className="text-xs mono muted">
                              run_id={run.id} · interaction={run.geminiInteractionId ?? "none"}
                            </span>
                            {run.toolCalls.length > 0 && (
                              <div className="divider-list">
                                {run.toolCalls.map((tc) => (
                                  <div key={tc.id} className="divider-item stack-xs">
                                    <div className="row-between">
                                      <span className="mono text-xs" style={{ fontWeight: 600 }}>
                                        #{tc.sequenceNo} {tc.toolName} ({tc.tier})
                                      </span>
                                      <span className="status-chip mono">
                                        {tc.executionStatus} · {tc.latencyMs}ms
                                      </span>
                                    </div>
                                    <p className="text-xs muted">{tc.summary}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="surface-card stack-md sticky-side">
                    <h2>CutFixDirective JSON Inspector</h2>
                    {data.recentApprovals.some((a) => a.cutFixDirective) ? (
                      data.recentApprovals
                        .filter((a) => a.cutFixDirective)
                        .slice(0, 3)
                        .map((a) => (
                          <div key={a.id} className="stack-xs">
                            <span className="mono text-xs">
                              {a.creatorHandle} · {a.idempotencyKey}
                            </span>
                            <pre className="code-block mono">
                              {JSON.stringify(a.cutFixDirective, null, 2)}
                            </pre>
                          </div>
                        ))
                    ) : (
                      <p className="text-xs mono muted">
                        No CutFixDirective payloads generated yet.
                      </p>
                    )}
                  </div>
                </section>
              )}

              {activeTab === "database" && (
                <section className="surface-card stack-md">
                  <div className="row-between">
                    <div>
                      <h2>Raw Audit Log Stream ({filteredAudits.length})</h2>
                      <p className="text-xs mono muted">
                        Direct read from public.audit_logs (brand-scoped when tenant filter is set)
                      </p>
                    </div>
                    <label htmlFor="dev-audit-search" className="sr-only">
                      Filter raw audit logs
                    </label>
                    <input
                      id="dev-audit-search"
                      type="search"
                      className="input search-input-inline"
                      placeholder="Filter event, actor, entity..."
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                    />
                  </div>
                  {filteredAudits.length === 0 ? (
                    <div className="empty-state">
                      <h3>0 matching rows in public.audit_logs</h3>
                      <p className="text-xs mono muted">
                        Create a brand, campaign, or video draft to emit live audit logs.
                      </p>
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Timestamp</th>
                            <th>Actor</th>
                            <th>Event</th>
                            <th>Entity</th>
                            <th>Summary</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAudits.map((log) => (
                            <tr key={log.id}>
                              <td className="mono text-xs">{log.createdAt}</td>
                              <td className="mono text-xs">
                                {log.actorType} ({log.actorId})
                              </td>
                              <td className="mono text-xs">{log.eventType}</td>
                              <td className="mono text-xs">
                                {log.entityType}:{log.entityId.slice(0, 8)}
                              </td>
                              <td className="text-xs">{log.summary}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {activeTab === "users" && (
                <section className="dashboard-split-wide">
                  <div className="surface-card stack-md">
                    <h2>Registered Brands ({data.brands.length})</h2>
                    {data.brands.length === 0 ? (
                      <div className="empty-inline stack-sm">
                        <p className="text-sm muted">
                          Belum ada brand terdaftar di tabel public.brands (0% data dummy).
                        </p>
                        <div>
                          <Link href="/dashboard/owner" className="btn btn-primary btn-sm">
                            Buat Brand Uji di Portal Owner
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Brand</th>
                              <th>Slug</th>
                              <th>Niche</th>
                              <th>Created</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.brands.map((b) => (
                              <tr key={b.id}>
                                <td>
                                  <strong>{b.name}</strong>
                                </td>
                                <td className="mono text-xs">{b.slug}</td>
                                <td>{b.niche}</td>
                                <td className="mono text-xs">
                                  {new Date(b.createdAt).toLocaleDateString("id-ID")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="surface-card stack-md">
                    <h2>All Platform Accounts ({data.users.length})</h2>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Platform Dev</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.users.map((u) => (
                            <tr key={u.id}>
                              <td>
                                <strong>{u.fullName}</strong>
                                {u.creatorHandle && (
                                  <div className="text-xs mono muted">{u.creatorHandle}</div>
                                )}
                              </td>
                              <td className="text-xs">{u.email}</td>
                              <td>
                                <span className="status-chip">{u.role}</span>
                              </td>
                              <td>
                                <span
                                  className={`status-chip mono ${
                                    u.isPlatformDeveloper ? "status-safe" : ""
                                  }`}
                                >
                                  {String(u.isPlatformDeveloper)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

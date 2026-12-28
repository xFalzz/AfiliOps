"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentRunRecord, ApprovalRequestRecord, AuditLogRecord } from "@/db/types";
import { useSupabaseRealtime } from "@/hooks/useSupabaseRealtime";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { TeamTab } from "./TeamTab";
import type { AuthUserDto } from "./types";

type DevTab = "health" | "agent_logs" | "database" | "rbac";

interface DeveloperPayload {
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
    readonly timestamp: string;
  };
  readonly tableCounts: Readonly<Record<string, number>>;
  readonly recentRuns: readonly AgentRunRecord[];
  readonly recentAuditLogs: readonly AuditLogRecord[];
  readonly recentApprovals: readonly ApprovalRequestRecord[];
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
          <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.8" />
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
    case "rbac":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="9" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 19C3 16 5.7 14 9 14C12.3 14 15 16 15 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="17" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M16 14.5C18.5 14.8 21 16.3 21 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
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
  const [activeTab, setActiveTab] = useState<DevTab>("health");
  const [data, setData] = useState<DeveloperPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [pingResult, setPingResult] = useState<{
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
      const res = await fetch("/api/portal/developer", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login?role=developer");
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
  }, [router]);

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
    const closeBtn = sidebarRef.current?.querySelector<HTMLButtonElement>(
      ".sidebar-close-mobile-btn",
    );
    closeBtn?.focus();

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
      window.removeEventListener("keydown", onKeyDown);
      (triggerEl ?? prevFocus)?.focus?.();
    };
  }, [mobileOpen]);

  const { status: rtStatus, lastEventAt } = useSupabaseRealtime({
    enabled: true,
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
      // Ignore storage errors
    }
  }

  async function runHealthPing() {
    setIsPinging(true);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const rttMs = Math.round(performance.now() - t0);
      const body = await res.json();
      setPingResult({
        ok: res.ok,
        httpStatus: res.status,
        rttMs,
        payload: JSON.stringify(body, null, 2),
      });
    } catch (err) {
      setPingResult({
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
    router.push("/login?role=developer");
    router.refresh();
  }

  const totalRows = data
    ? Object.values(data.tableCounts).reduce((sum, n) => sum + n, 0)
    : 0;
  const maxTableRows = data
    ? Math.max(1, ...Object.values(data.tableCounts))
    : 1;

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

  return (
    <div
      className={`dashboard-shell ${sidebarCollapsed ? "is-sidebar-collapsed" : ""} ${
        mobileOpen ? "is-drawer-open" : ""
      }`}
    >
      {mobileOpen && (
        <div
          className="drawer-backdrop"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside ref={sidebarRef} className="app-sidebar" aria-label="Developer Console Navigation">
        <div className="sidebar-brand-row">
          <div className="brand-lockup">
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
          <span className="text-xs mono muted">PostgreSQL · Realtime · AI</span>
        </div>

        <nav className="sidebar-nav" aria-label="Developer tabs">
          <div className="sidebar-nav-group">
            <div className="sidebar-group-title">Observability</div>
            <ul className="sidebar-nav-list">
              {(
                [
                  { id: "health", label: "System Health" },
                  { id: "agent_logs", label: "Agent & Tool Logs" },
                  { id: "database", label: "Database & Audit" },
                  { id: "rbac", label: "Users & RBAC" },
                ] as const
              ).map((item) => (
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
          <div className="sidebar-user-meta">
            <span className="user-initials" aria-hidden="true">
              DV
            </span>
            <div className="sidebar-user-text sidebar-label-text">
              <strong className="text-sm">{initialUser.displayName}</strong>
              <span className="text-xs muted">{initialUser.email}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-block"
            onClick={() => void handleSignOut()}
          >
            <span className="sidebar-label-text">Sign Out</span>
            {sidebarCollapsed && <span aria-hidden="true">Out</span>}
          </button>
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
              onClick={() => setMobileOpen(true)}
            >
              Menu
            </button>
            <div className="topbar-title-group">
              <h1 className="topbar-title">Developer Console</h1>
              <span className="text-xs mono muted topbar-subtitle">
                Live telemetry, Drizzle PostgreSQL row counts, Gemini Interactions trace &amp; RBAC
              </span>
            </div>
          </div>
          <div className="topbar-right">
            <span
              className={`status-chip mono ${rtStatus === "SUBSCRIBED" ? "status-safe" : "status-hitl"}`}
            >
              WS: {rtStatus}
            </span>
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
              Refresh Telemetry
            </button>
          </div>
        </header>

        <main id="main-content" className="app-canvas">
          {toast && (
            <div className="alert-box alert-safe" role="status" style={{ marginBottom: "1rem" }}>
              <span>{toast}</span>
              <button type="button" className="btn btn-sm" onClick={() => setToast(null)}>
                Close
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="alert-box alert-error" role="alert" style={{ marginBottom: "1rem" }}>
              <span>{errorMsg}</span>
            </div>
          )}

          {isLoading || !data ? (
            <section className="surface-card stack-md">
              <p className="text-sm mono muted">Loading live Supabase &amp; agent telemetry...</p>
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
                      <span className="kpi-value kpi-value-safe tabular-nums">
                        {data.health.databaseConnected ? `${data.health.dbLatencyMs} ms` : "DOWN"}
                      </span>
                      <span className="text-xs mono muted">
                        connected={String(data.health.databaseConnected)}
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Supabase Auth &amp; Realtime</span>
                      <span className="kpi-value">
                        {data.health.realtimeEnabled ? "ONLINE" : "DEGRADED"}
                      </span>
                      <span className="text-xs mono muted">
                        auth={String(data.health.supabaseAuthConfigured)} · ws={rtStatus}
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
                      <span className="kpi-label">Luna / BE Companion</span>
                      <span className="kpi-value">
                        {data.health.companion.available ? "LOCAL" : "CLOUD"}
                      </span>
                      <span className="text-xs mono muted">
                        beEngine={String(data.health.companion.beEngineConnected)}
                      </span>
                    </div>
                  </div>

                  {/* Proportional 2-Column Telemetry Layout */}
                  <div className="dashboard-split-wide">
                    <div className="surface-card stack-md">
                      <div className="row-between">
                        <h2>PostgreSQL Live Table Counts (10 Tables)</h2>
                        <span className="status-chip mono">Total: {totalRows} rows</span>
                      </div>
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Table Name (public)</th>
                              <th style={{ minWidth: "120px" }}>Distribution</th>
                              <th className="num">Rows</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(data.tableCounts).map(([tbl, cnt]) => (
                              <tr key={tbl}>
                                <td className="mono">{tbl}</td>
                                <td>
                                  <div className="meter-track" aria-hidden="true">
                                    <div
                                      className="meter-fill is-safe"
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
                          <h2>Live Health Probe</h2>
                          <button
                            type="button"
                            className="btn btn-brand btn-sm"
                            disabled={isPinging}
                            onClick={() => void runHealthPing()}
                          >
                            {isPinging ? "Pinging..." : "Test /api/health"}
                          </button>
                        </div>

                        <div className="divider-list">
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
                            <span className="muted">Active Portals</span>
                            <strong>owner · admin · kreator · developer</strong>
                          </div>
                        </div>

                        {pingResult && (
                          <div className="stack-xs">
                            <div className="row-between">
                              <span
                                className={`status-chip mono ${
                                  pingResult.ok ? "status-safe" : "status-crit"
                                }`}
                              >
                                HTTP {pingResult.httpStatus} · {pingResult.rttMs} ms
                              </span>
                            </div>
                            <pre className="code-block mono">{pingResult.payload}</pre>
                          </div>
                        )}
                      </div>

                      <div className="surface-card stack-sm">
                        <h2>Quick Cross-Portal Verification</h2>
                        <p className="text-xs muted">
                          Akun Developer dapat menguji seluruh portal dan endpoint tanpa error 403.
                        </p>
                        <div className="row-wrap">
                          <Link href="/dashboard/owner" className="btn btn-sm">
                            Buka Owner
                          </Link>
                          <Link href="/dashboard/admin" className="btn btn-sm">
                            Buka Admin
                          </Link>
                          <Link href="/dashboard/kreator" className="btn btn-sm">
                            Buka Kreator &amp; Afiliator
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
                        {["ALL", "FASE_A", "FASE_B"].map((ph) => (
                          <button
                            key={ph}
                            type="button"
                            className="filter-pill"
                            aria-pressed={runPhaseFilter === ph}
                            onClick={() => setRunPhaseFilter(ph)}
                          >
                            {ph}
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
                              run_id={run.id} · interaction={run.geminiInteractionId ?? "none"} ·{" "}
                              {new Date(run.createdAt).toLocaleString("id-ID")}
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
                                    <span className="text-xs mono muted">
                                      sha256: {tc.argsSha256}
                                    </span>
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
                        No CutFixDirective payloads generated yet. When Fase A flags a risky video
                        claim, the structured JSON directive will appear here for inspection.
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
                        Direct read from public.audit_logs (ordered DESC by created_at)
                      </p>
                    </div>
                    <label htmlFor="dev-audit-search" className="sr-only">
                      Filter raw audit logs
                    </label>
                    <input
                      id="dev-audit-search"
                      type="search"
                      className="input"
                      style={{ maxWidth: "260px" }}
                      placeholder="Filter event, actor, entity..."
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                    />
                  </div>
                  {filteredAudits.length === 0 ? (
                    <div className="empty-state">
                      <h3>0 matching rows in public.audit_logs</h3>
                      <p className="text-xs mono muted">
                        Create a campaign, upload a video, or update RBAC roles to generate live
                        audit events.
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

              {activeTab === "rbac" && (
                <TeamTab
                  currentUserId={initialUser.id}
                  onDataMutated={async (msg) => {
                    setToast(msg);
                    await loadData();
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

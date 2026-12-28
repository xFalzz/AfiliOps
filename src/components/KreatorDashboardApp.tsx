"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CutFixDirective, RulebookPresetId, SubmissionRecord } from "@/db/types";
import { useSupabaseRealtime } from "@/hooks/useSupabaseRealtime";
import {
  labelAnomalyCode,
  labelEditOperation,
  labelPayoutStatus,
  labelPlatform,
  labelRuleCode,
  labelSeverity,
  labelSubmissionStatus,
} from "@/lib/labels";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getRulebookPreset } from "@/services/compliance/rulebooks";
import { formatRp, type AuthUserDto, type SerializedPayoutBatch } from "./types";

type KreatorTab = "home" | "upload" | "drafts" | "commissions" | "profile";

interface KreatorCampaignDto {
  readonly id: string;
  readonly name: string;
  readonly niche: string;
  readonly rulebookPreset: RulebookPresetId;
  readonly rulebookName: string;
  readonly briefSummary: string;
}

interface KreatorSubmissionDto extends SubmissionRecord {
  readonly brandRevisionNote: string | null;
  readonly approvedDirective: CutFixDirective | null;
}

interface PayoutSummaryDto {
  readonly totalNetPayoutIdr: string;
  readonly settledIdr: string;
  readonly pendingIdr: string;
  readonly totalValidOrders: number;
  readonly totalReturnedOrders: number;
  readonly returnRatePct: number;
}

interface CreatorProfileInfo {
  readonly handle: string;
  readonly platform: string;
  readonly tier: string;
  readonly defaultBaseFeeIdr: string;
  readonly defaultCommissionBps: number;
}

interface PreCheckFinding {
  readonly code: string;
  readonly severity: "CRITICAL" | "WARNING" | "INFO";
  readonly matched: string;
  readonly hint: string;
}

function formatRange(startSec: number, endSec: number): string {
  const fmt = (n: number) => {
    const s = Math.max(0, Math.floor(n));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };
  return `${fmt(startSec)} - ${fmt(endSec)}`;
}

function KreatorNavIcon({ id }: { readonly id: KreatorTab }) {
  switch (id) {
    case "home":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="3" width="8" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="10" width="8" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case "upload":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 16V4M12 4L7 9M12 4L17 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 17V19C4 20.1 4.9 21 6 21H18C19.1 21 20 20.1 20 19V17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "drafts":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M17 9L21 7V17L17 15" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case "commissions":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 10H21" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7 15H12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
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

export function KreatorDashboardApp({ initialUser }: { readonly initialUser: AuthUserDto }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserDto>(initialUser);
  const [activeTab, setActiveTab] = useState<KreatorTab>("home");
  const [campaigns, setCampaigns] = useState<KreatorCampaignDto[]>([]);
  const [submissions, setSubmissions] = useState<KreatorSubmissionDto[]>([]);
  const [batches, setBatches] = useState<SerializedPayoutBatch[]>([]);
  const [payoutSummary, setPayoutSummary] = useState<PayoutSummaryDto | null>(null);
  const [creatorProfile, setCreatorProfile] = useState<CreatorProfileInfo | null>(null);
  const [selectedSubId, setSelectedSubId] = useState<string>("");
  const [draftFilter, setDraftFilter] = useState<"ALL" | "REVISION" | "READY" | "PENDING">("ALL");
  const [draftSearch, setDraftSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);

  const [campaignId, setCampaignId] = useState("");
  const [parentSubmissionId, setParentSubmissionId] = useState<string>("");
  const [caption, setCaption] = useState("");
  const [transcript, setTranscript] = useState("");
  const [durationSec, setDurationSec] = useState("15");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [fullName, setFullName] = useState(initialUser.displayName);
  const [creatorHandle, setCreatorHandle] = useState(initialUser.creatorHandle ?? "");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Commission simulator inputs for transparent earnings estimation
  const [simOrders, setSimOrders] = useState("25");
  const [simAvgPrice, setSimAvgPrice] = useState("120000");
  const [simReturnPct, setSimReturnPct] = useState("8");

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/portal/kreator", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login?role=kreator");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal memuat data kreator & afiliator.");
      const camps: KreatorCampaignDto[] = data.campaigns ?? [];
      const subs: KreatorSubmissionDto[] = data.submissions ?? [];
      setCampaigns(camps);
      setSubmissions(subs);
      setBatches(data.batches ?? []);
      setPayoutSummary(data.payoutSummary ?? null);
      setCreatorProfile(data.creatorProfile ?? null);
      setCampaignId((prev) => prev || camps[0]?.id || "");
      setSelectedSubId((prev) =>
        prev && subs.some((s) => s.id === prev) ? prev : subs[0]?.id ?? "",
      );
      if (data.profile) {
        setUser(data.profile);
      }
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat ruang kerja Anda.");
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

  const videoPreviewUrl = useMemo(
    () => (videoFile ? URL.createObjectURL(videoFile) : null),
    [videoFile],
  );

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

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

  const { status: rtStatus } = useSupabaseRealtime({
    enabled: true,
    onDatabaseChange: () => void loadData(),
  });

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === campaignId) ?? campaigns[0] ?? null,
    [campaigns, campaignId],
  );

  const activeRulebook = useMemo(
    () => getRulebookPreset(selectedCampaign?.rulebookPreset ?? "skincare_anti_overclaim"),
    [selectedCampaign],
  );

  // Live deterministic script pre-check matching backend compliance rulebooks
  const livePreCheck = useMemo(() => {
    const combined = `${caption}\n${transcript}`.trim();
    const lower = combined.toLowerCase();
    const findings: PreCheckFinding[] = [];

    if (combined.length > 0) {
      for (const rule of activeRulebook.rules) {
        let hit: string | null = null;
        for (const p of rule.forbiddenPatterns) {
          if (lower.includes(p.toLowerCase())) {
            hit = p;
            break;
          }
        }
        if (!hit) {
          for (const rx of rule.semanticRegexes) {
            const m = combined.match(rx);
            if (m?.[0]) {
              hit = m[0];
              break;
            }
          }
        }
        if (hit) {
          findings.push({
            code: rule.code,
            severity: rule.severity,
            matched: hit,
            hint: rule.safeAlternativeHint,
          });
        }
      }
    }

    const mandatoryStatus = activeRulebook.mandatoryChecks.map((mc) => ({
      code: mc.code,
      label: mc.label,
      fixHint: mc.fixHint,
      passed:
        combined.length > 0 &&
        mc.requiredTokens.some((tok) => lower.includes(tok.toLowerCase())),
    }));

    let score = 100;
    for (const f of findings) {
      score -= f.severity === "CRITICAL" ? 35 : f.severity === "WARNING" ? 15 : 5;
    }
    for (const m of mandatoryStatus) {
      if (combined.length > 0 && !m.passed) score -= 8;
    }
    score = Math.max(0, Math.min(100, score));

    return {
      hasContent: combined.length > 0,
      score,
      findings,
      mandatoryStatus,
    };
  }, [caption, transcript, activeRulebook]);

  // Transparent earnings simulator using creator's real fee & commission %
  const commissionSim = useMemo(() => {
    const orders = Math.max(0, Number(simOrders) || 0);
    const avgPrice = Math.max(0, Number(simAvgPrice) || 0);
    const returnPct = Math.min(100, Math.max(0, Number(simReturnPct) || 0));
    const validOrders = Math.round(orders * (1 - returnPct / 100));
    const baseFee = Number(creatorProfile?.defaultBaseFeeIdr ?? 0);
    const bps = creatorProfile?.defaultCommissionBps ?? 1000;
    const validSales = validOrders * avgPrice;
    const validCommission = Math.round((validSales * bps) / 10000);
    const totalEstimated = baseFee + validCommission;
    return {
      validOrders,
      returnedOrders: Math.max(0, orders - validOrders),
      baseFee,
      commissionPct: (bps / 100).toFixed(1),
      validCommission,
      totalEstimated,
    };
  }, [simOrders, simAvgPrice, simReturnPct, creatorProfile]);

  function handleToggleTheme() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    const val = nextDark ? "dark" : "light";
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) meta.content = val;
    try {
      localStorage.setItem("color-scheme", val);
    } catch {
      // Ignore storage restrictions
    }
  }

  function handleFilePicked(file: File | null) {
    if (!file) {
      setVideoFile(null);
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setErrorMsg("Ukuran video melebihi batas maksimal 12 MB.");
      return;
    }
    if (!["video/mp4", "video/webm"].includes(file.type)) {
      setErrorMsg("Format video harus MP4 atau WebM.");
      return;
    }
    setErrorMsg(null);
    setVideoFile(file);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const activeHandle = user.creatorHandle || creatorHandle.trim();
    if (!activeHandle) {
      setErrorMsg("Atur akun media sosial (@handle) Anda terlebih dahulu di menu Profil & Handle.");
      setActiveTab("profile");
      return;
    }
    if (!campaignId) {
      setErrorMsg("Belum ada kampanye aktif yang tersedia untuk unggahan.");
      return;
    }

    setIsUploading(true);
    try {
      let res: Response;
      if (videoFile) {
        const fd = new FormData();
        fd.append("campaignId", campaignId);
        fd.append("creatorHandle", activeHandle);
        fd.append("caption", caption.trim());
        fd.append("transcript", transcript.trim() || caption.trim());
        fd.append("durationSec", String(Number(durationSec) || 15));
        if (parentSubmissionId) fd.append("parentSubmissionId", parentSubmissionId);
        fd.append("file", videoFile);
        res = await fetch("/api/submissions/upload", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/submissions/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            campaignId,
            creatorHandle: activeHandle,
            caption: caption.trim(),
            transcript: transcript.trim(),
            durationSec: Number(durationSec) || 15,
            parentSubmissionId: parentSubmissionId || null,
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal mengunggah draf video.");

      setCaption("");
      setTranscript("");
      setParentSubmissionId("");
      setVideoFile(null);
      setToast("Draf video berhasil dikirim. Tim brand dapat segera memeriksanya.");
      await loadData();
      if (data.submission?.id) setSelectedSubId(data.submission.id);
      setActiveTab("drafts");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunggah draf video.");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setIsSavingProfile(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          creatorHandle: creatorHandle.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal memperbarui profil.");
      setUser((prev) => ({
        ...prev,
        displayName: data.profile.fullName,
        creatorHandle: data.profile.creatorHandle,
      }));
      setToast("Profil dan akun media sosial (@handle) berhasil disimpan.");
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan profil.");
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login?role=kreator");
    router.refresh();
  }

  function startRevisionUpload(sub: KreatorSubmissionDto) {
    setCampaignId(sub.campaignId);
    setParentSubmissionId(sub.id);
    setCaption(sub.caption);
    setTranscript(sub.inspectionArtifact?.transcript ?? "");
    setDurationSec(String(sub.durationSec));
    setActiveTab("upload");
  }

  const readyCount = submissions.filter(
    (s) => s.status === "APPROVED_TO_PUBLISH" || s.status === "OVERRIDDEN_APPROVED",
  ).length;
  const revisionCount = submissions.filter((s) => s.status === "REVISION_REQUESTED").length;

  const filteredDrafts = submissions.filter((sub) => {
    const matchFilter =
      draftFilter === "ALL" ||
      (draftFilter === "REVISION" && sub.status === "REVISION_REQUESTED") ||
      (draftFilter === "READY" &&
        (sub.status === "APPROVED_TO_PUBLISH" || sub.status === "OVERRIDDEN_APPROVED")) ||
      (draftFilter === "PENDING" &&
        sub.status !== "REVISION_REQUESTED" &&
        sub.status !== "APPROVED_TO_PUBLISH" &&
        sub.status !== "OVERRIDDEN_APPROVED");
    const q = draftSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      sub.caption.toLowerCase().includes(q) ||
      `versi ${sub.version}`.includes(q);
    return matchFilter && matchSearch;
  });

  const activeSub =
    filteredDrafts.find((s) => s.id === selectedSubId) ?? filteredDrafts[0] ?? null;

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

      <aside
        ref={sidebarRef}
        className="app-sidebar"
        aria-label="Menu Portal Kreator & Afiliator"
      >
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
            aria-label={sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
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
          <span className="status-chip status-safe">Kreator &amp; Afiliator</span>
          <span className="text-xs muted">
            Akun: <strong>{user.creatorHandle || "Belum diatur"}</strong>
          </span>
        </div>

        <nav className="sidebar-nav" aria-label="Menu Kreator & Afiliator">
          <div className="sidebar-nav-group">
            <div className="sidebar-group-title">Konten &amp; Video</div>
            <ul className="sidebar-nav-list">
              {(
                [
                  { id: "home", label: "Beranda" },
                  { id: "upload", label: "Unggah Video Baru" },
                  { id: "drafts", label: "Draf & Revisi Saya" },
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
                      <KreatorNavIcon id={item.id} />
                    </span>
                    <span className="sidebar-label-text">{item.label}</span>
                    {item.id === "drafts" && revisionCount > 0 && (
                      <span className="nav-badge">{revisionCount}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="sidebar-nav-group">
            <div className="sidebar-group-title">Komisi &amp; Akun</div>
            <ul className="sidebar-nav-list">
              {(
                [
                  { id: "commissions", label: "Komisi & Slip" },
                  { id: "profile", label: "Profil & Handle" },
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
                      <KreatorNavIcon id={item.id} />
                    </span>
                    <span className="sidebar-label-text">{item.label}</span>
                    {item.id === "commissions" && batches.length > 0 && (
                      <span className="nav-badge is-zero">{batches.length}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="sidebar-user-footer">
          <div className="sidebar-user-meta">
            <span className="user-initials" aria-hidden="true">
              {user.displayName.slice(0, 2).toUpperCase()}
            </span>
            <div className="sidebar-user-text sidebar-label-text">
              <strong className="text-sm">{user.displayName}</strong>
              <span className="text-xs muted">{user.email}</span>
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
          >
            <span className="sidebar-label-text">Keluar</span>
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
              <h1 className="topbar-title">
                {activeTab === "home"
                  ? "Beranda Kreator & Afiliator"
                  : activeTab === "upload"
                    ? "Unggah Draf Video Promosi"
                    : activeTab === "drafts"
                      ? "Draf Video & Panduan Revisi"
                      : activeTab === "commissions"
                        ? "Komisi & Slip Pembayaran"
                        : "Profil & Akun Media Sosial"}
              </h1>
              <span className="text-xs muted topbar-subtitle">
                {activeTab === "upload"
                  ? "Cek kelayakan naskah secara langsung sebelum mengirim draf ke tim brand."
                  : "Kelola unggahan video, panduan revisi, pesanan valid, dan slip komisi Anda."}
              </span>
            </div>
          </div>
          <div className="topbar-right">
            <span className={`status-chip ${rtStatus === "SUBSCRIBED" ? "status-safe" : ""}`}>
              <span
                className={`state-dot ${rtStatus === "SUBSCRIBED" ? "is-live" : "is-warn"}`}
                aria-hidden="true"
              />
              {rtStatus === "SUBSCRIBED" ? "Sinkron Langsung" : "Menyambungkan..."}
            </span>
            <button
              type="button"
              className="theme-toggle"
              aria-label={isDark ? "Ubah ke tema terang" : "Ubah ke tema gelap"}
              onClick={handleToggleTheme}
            >
              <span aria-hidden="true">{isDark ? "☀" : "☾"}</span>
              <span className="theme-toggle-text">{isDark ? "Terang" : "Gelap"}</span>
            </button>
            {activeTab !== "upload" && (
              <button
                type="button"
                className="btn btn-brand btn-sm"
                onClick={() => setActiveTab("upload")}
              >
                + Unggah Video
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className="app-canvas">
          {toast && (
            <div className="alert-box alert-safe" role="status" style={{ marginBottom: "1rem" }}>
              <span>{toast}</span>
              <button type="button" className="btn btn-sm" onClick={() => setToast(null)}>
                Tutup
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="alert-box alert-error" role="alert" style={{ marginBottom: "1rem" }}>
              <span>{errorMsg}</span>
            </div>
          )}

          {isLoading ? (
            <section className="surface-card stack-md">
              <p className="text-sm muted">Memuat ruang kerja kreator &amp; afiliator...</p>
              <div className="skeleton-line" style={{ maxWidth: "40%" }} />
              <div className="skeleton-line" />
            </section>
          ) : (
            <>
              {activeTab === "home" && (
                <section className="stack-lg">
                  <div className="kpi-grid-4">
                    <div className="kpi-card">
                      <span className="kpi-label">Estimasi Komisi Bersih</span>
                      <span className="kpi-value kpi-value-safe tabular-nums">
                        {formatRp(payoutSummary?.totalNetPayoutIdr ?? "0")}
                      </span>
                      <span className="text-xs muted">
                        Cair: {formatRp(payoutSummary?.settledIdr ?? "0")}
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Video Siap Tayang</span>
                      <span className="kpi-value kpi-value-safe tabular-nums">{readyCount}</span>
                      <span className="text-xs muted">
                        Dari {submissions.length} draf yang dikirim
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Video Perlu Revisi</span>
                      <span className="kpi-value tabular-nums">{revisionCount}</span>
                      <span className="text-xs muted">Ada catatan perbaikan dari brand</span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Pesanan Valid</span>
                      <span className="kpi-value tabular-nums">
                        {payoutSummary?.totalValidOrders ?? 0}
                      </span>
                      <span className="text-xs muted">
                        Tingkat retur: {payoutSummary?.returnRatePct ?? 0}%
                      </span>
                    </div>
                  </div>

                  <div className="dashboard-split-wide">
                    <div className="surface-card stack-sm">
                      <h2>Kampanye Aktif &amp; Panduan Brief ({campaigns.length})</h2>
                      {campaigns.length === 0 ? (
                        <div className="empty-inline stack-sm">
                          <p className="text-sm muted">
                            Belum ada kampanye aktif yang dibuka oleh Owner Brand. Begitu kampanye
                            dibuat, brief dan panduan klaimnya akan muncul otomatis di sini.
                          </p>
                          {user.role === "developer" && (
                            <div>
                              <Link href="/dashboard/owner" className="btn btn-brand btn-sm">
                                Buat Kampanye di Portal Owner
                              </Link>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="divider-list">
                          {campaigns.map((c) => (
                            <div key={c.id} className="divider-item stack-xs">
                              <div className="row-between">
                                <strong>{c.name}</strong>
                                <span className="status-chip">{c.niche}</span>
                              </div>
                              <p className="text-xs muted">{c.rulebookName}</p>
                              <p className="text-sm">{c.briefSummary}</p>
                              <div>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => {
                                    setCampaignId(c.id);
                                    setParentSubmissionId("");
                                    setActiveTab("upload");
                                  }}
                                >
                                  Kirim Video ke Kampanye Ini
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="stack-md">
                      <div className="surface-card stack-sm">
                        <div className="row-between">
                          <h2>Status Draf Video Terbaru</h2>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setActiveTab("drafts")}
                          >
                            Lihat Semua
                          </button>
                        </div>
                        {submissions.length === 0 ? (
                          <div className="empty-inline stack-sm">
                            <p className="text-sm muted">
                              Anda belum mengunggah draf video. Kirim draf video atau naskah agar
                              tim brand dapat memeriksa keamanan klaim sebelum tayang.
                            </p>
                            <div>
                              <button
                                type="button"
                                className="btn btn-brand btn-sm"
                                onClick={() => setActiveTab("upload")}
                              >
                                Unggah Draf Pertama
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="divider-list">
                            {submissions.slice(0, 4).map((sub) => {
                              const st = labelSubmissionStatus(sub.status);
                              return (
                                <div key={sub.id} className="divider-item row-between">
                                  <div className="stack-xs">
                                    <strong>
                                      Versi {sub.version} · {sub.caption.slice(0, 52)}
                                    </strong>
                                    <div className="row-wrap">
                                      <span className={`status-chip ${st.cls}`}>{st.label}</span>
                                      {sub.complianceScore !== null && (
                                        <span className="text-xs muted tabular-nums">
                                          Skor {sub.complianceScore}/100
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={() => {
                                      setSelectedSubId(sub.id);
                                      setActiveTab("drafts");
                                    }}
                                  >
                                    Buka
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="surface-card stack-sm">
                        <div className="row-between">
                          <h2>Ringkasan Komisi Terbaru</h2>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setActiveTab("commissions")}
                          >
                            Lihat Komisi &amp; Slip
                          </button>
                        </div>
                        {batches.length === 0 ? (
                          <p className="text-sm muted">
                            Belum ada perhitungan komisi untuk akun{" "}
                            <strong>{user.creatorHandle || "Anda"}</strong>. Anda juga bisa mencoba
                            simulasi estimasi komisi di menu <strong>Komisi &amp; Slip</strong>.
                          </p>
                        ) : (
                          <div className="divider-list">
                            {batches.slice(0, 3).map((b) => {
                              const st = labelPayoutStatus(b.status);
                              return (
                                <div key={b.id} className="divider-item row-between">
                                  <div className="stack-xs">
                                    <strong>Periode {b.period}</strong>
                                    <span className="text-xs muted">
                                      {b.orderStats.validCompletedCount} pesanan valid ·{" "}
                                      {b.orderStats.returnedCount} retur
                                    </span>
                                  </div>
                                  <div className="row-wrap">
                                    <strong className="tabular-nums">
                                      {formatRp(b.netPayoutIdr)}
                                    </strong>
                                    <span className={`status-chip ${st.cls}`}>{st.label}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "upload" && (
                <section className="dashboard-split-studio" aria-label="Formulir unggah dan pemeriksa naskah">
                  <form className="surface-card stack-md" onSubmit={handleUpload}>
                    <div className="row-between">
                      <div>
                        <h2>Detail Video &amp; Naskah</h2>
                        <p className="text-sm muted">
                          Lampirkan file video MP4/WebM (maksimal 12 MB) atau tulis caption dan
                          ucapan video untuk pemeriksaan sebelum tayang.
                        </p>
                      </div>
                      {parentSubmissionId && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setParentSubmissionId("")}
                        >
                          Batalkan Mode Revisi
                        </button>
                      )}
                    </div>

                    {campaigns.length === 0 && (
                      <div className="alert-box">
                        <div className="stack-xs">
                          <strong>Belum ada kampanye aktif</strong>
                          <span className="text-xs muted">
                            Owner Brand perlu membuat minimal satu kampanye sebelum draf dapat
                            dikirim. Anda tetap bisa menguji naskah di pemeriksa instan sebelah
                            kanan.
                          </span>
                        </div>
                        {user.role === "developer" && (
                          <Link href="/dashboard/owner" className="btn btn-brand btn-sm">
                            Buat Kampanye
                          </Link>
                        )}
                      </div>
                    )}

                    <div className="form-grid-2">
                      <div className="field-group">
                        <label htmlFor="kr-campaign" className="field-label">
                          Pilih Kampanye Brand
                        </label>
                        <select
                          id="kr-campaign"
                          className="select"
                          value={campaignId}
                          onChange={(e) => setCampaignId(e.target.value)}
                          required
                        >
                          {campaigns.length === 0 ? (
                            <option value="">Belum ada kampanye aktif</option>
                          ) : (
                            campaigns.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.niche})
                              </option>
                            ))
                          )}
                        </select>
                      </div>

                      <div className="field-group">
                        <label htmlFor="kr-duration" className="field-label">
                          Durasi Video (detik)
                        </label>
                        <input
                          id="kr-duration"
                          type="number"
                          inputMode="numeric"
                          min={3}
                          max={600}
                          className="input tabular-nums"
                          value={durationSec}
                          onChange={(e) => setDurationSec(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    {submissions.length > 0 && (
                      <div className="field-group">
                        <label htmlFor="kr-parent" className="field-label">
                          Jenis Kiriman
                        </label>
                        <select
                          id="kr-parent"
                          className="select"
                          value={parentSubmissionId}
                          onChange={(e) => setParentSubmissionId(e.target.value)}
                        >
                          <option value="">Draf Video Baru</option>
                          {submissions.map((s) => (
                            <option key={s.id} value={s.id}>
                              Revisi dari Versi {s.version}: {s.caption.slice(0, 48)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="field-group">
                      <label htmlFor="kr-file" className="field-label">
                        File Video MP4 / WebM (opsional, maks. 12 MB)
                      </label>
                      <div
                        className={`upload-dropzone ${isDraggingFile ? "is-dragging" : ""}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragLeave={() => setIsDraggingFile(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(false);
                          const dropped = e.dataTransfer.files?.[0] ?? null;
                          handleFilePicked(dropped);
                        }}
                      >
                        <input
                          id="kr-file"
                          type="file"
                          accept="video/mp4,video/webm"
                          className="input"
                          onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
                        />
                        <span className="text-xs muted">
                          {videoFile
                            ? `Terpilih: ${videoFile.name} (${(videoFile.size / (1024 * 1024)).toFixed(2)} MB). Durasi otomatis terdeteksi dari video.`
                            : "Tarik dan lepaskan file video ke area ini, atau pilih langsung dari perangkat Anda."}
                        </span>
                      </div>
                    </div>

                    {videoPreviewUrl && (
                      <div className="video-player-wrap">
                        <video
                          src={videoPreviewUrl}
                          controls
                          width={760}
                          height={428}
                          className="real-video-player"
                          onLoadedMetadata={(e) => {
                            const d = Math.round(e.currentTarget.duration);
                            if (Number.isFinite(d) && d >= 3 && d <= 600) {
                              setDurationSec(String(d));
                            }
                          }}
                        />
                      </div>
                    )}

                    <div className="field-group">
                      <div className="row-between">
                        <label htmlFor="kr-caption" className="field-label">
                          Caption Postingan
                        </label>
                        <span className="text-xs muted tabular-nums">
                          {caption.length} / 1500 karakter
                        </span>
                      </div>
                      <textarea
                        id="kr-caption"
                        className="textarea"
                        rows={3}
                        maxLength={1500}
                        placeholder="Tulis caption lengkap beserta kode promo dan keterangan iklan (#ad)..."
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        required
                      />
                    </div>

                    <div className="field-group">
                      <div className="row-between">
                        <label htmlFor="kr-transcript" className="field-label">
                          Isi Ucapan &amp; Teks Layar Video
                        </label>
                        <span className="text-xs muted tabular-nums">
                          {transcript.length} / 4000 karakter
                        </span>
                      </div>
                      <textarea
                        id="kr-transcript"
                        className="textarea"
                        rows={4}
                        maxLength={4000}
                        placeholder="Tulis kalimat utama yang Anda ucapkan dan teks yang muncul di layar video..."
                        value={transcript}
                        onChange={(e) => setTranscript(e.target.value)}
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn btn-brand"
                      disabled={isUploading || campaigns.length === 0}
                    >
                      {isUploading
                        ? "Mengirim Draf..."
                        : parentSubmissionId
                          ? "Kirim Versi Perbaikan"
                          : "Kirim Draf Video"}
                    </button>
                  </form>

                  {/* Right Sticky Live Pre-Check & Campaign Brief Assistant */}
                  <div className="stack-md sticky-side">
                    <div className="surface-card stack-md">
                      <div className="row-between">
                        <div>
                          <h2>Pemeriksa Naskah Instan</h2>
                          <p className="text-xs muted">
                            Mengecek otomatis saat Anda mengetik caption atau naskah ucapan.
                          </p>
                        </div>
                        <span
                          className={`status-chip tabular-nums ${
                            !livePreCheck.hasContent
                              ? ""
                              : livePreCheck.score >= 85
                                ? "status-safe"
                                : livePreCheck.score >= 65
                                  ? "status-hitl"
                                  : "status-crit"
                          }`}
                        >
                          {livePreCheck.hasContent
                            ? `Estimasi ${livePreCheck.score}/100`
                            : "Menunggu Teks"}
                        </span>
                      </div>

                      <div className="meter-track" aria-hidden="true">
                        <div
                          className={`meter-fill ${
                            !livePreCheck.hasContent
                              ? ""
                              : livePreCheck.score >= 85
                                ? "is-safe"
                                : livePreCheck.score >= 65
                                  ? "is-hitl"
                                  : "is-crit"
                          }`}
                          style={{
                            inlineSize: `${livePreCheck.hasContent ? livePreCheck.score : 0}%`,
                          }}
                        />
                      </div>

                      <div className="stack-xs">
                        <h3>Kelengkapan Wajib Brief</h3>
                        <div className="checklist-grid">
                          {livePreCheck.mandatoryStatus.map((item) => (
                            <div key={item.code} className="checklist-row">
                              <div className="stack-xs">
                                <strong className="text-sm">{item.label}</strong>
                                <span className="text-xs muted">{item.fixHint}</span>
                              </div>
                              <span
                                className={`status-chip ${item.passed ? "status-safe" : ""}`}
                              >
                                {item.passed ? "Terpenuhi" : "Belum Ada"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="stack-xs">
                        <h3>
                          Deteksi Kalimat Berisiko ({livePreCheck.findings.length})
                        </h3>
                        {!livePreCheck.hasContent ? (
                          <p className="text-sm muted">
                            Mulai ketik caption atau ucapan video di formulir sebelah kiri untuk
                            melihat peringatan klaim sebelum dikirim.
                          </p>
                        ) : livePreCheck.findings.length === 0 ? (
                          <div className="alert-box alert-safe">
                            <span>
                              Tidak ditemukan kata klaim berisiko pada naskah sementara Anda.
                            </span>
                          </div>
                        ) : (
                          <div className="divider-list">
                            {livePreCheck.findings.map((f) => (
                              <div key={`${f.code}-${f.matched}`} className="divider-item stack-xs">
                                <div className="row-between">
                                  <span
                                    className={`status-chip ${
                                      f.severity === "CRITICAL" ? "status-crit" : "status-hitl"
                                    }`}
                                  >
                                    {labelSeverity(f.severity)}
                                  </span>
                                  <span className="text-xs muted">{labelRuleCode(f.code)}</span>
                                </div>
                                <p className="text-sm">
                                  Terdeteksi: <strong>&ldquo;{f.matched}&rdquo;</strong>
                                </p>
                                <p className="text-xs muted">
                                  <strong>Saran aman:</strong> {f.hint}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="surface-card stack-sm">
                      <div className="row-between">
                        <h2>Brief Kampanye Terpilih</h2>
                        <span className="status-chip">
                          {selectedCampaign?.niche ?? "Standar Umum"}
                        </span>
                      </div>
                      <strong className="text-sm">{activeRulebook.name}</strong>
                      <p className="text-sm muted">{activeRulebook.briefSummary}</p>
                      <div className="divider-list">
                        {activeRulebook.rules.map((r) => (
                          <div key={r.code} className="divider-item stack-xs">
                            <div className="row-between">
                              <strong className="text-xs">{labelRuleCode(r.code)}</strong>
                              <span
                                className={`status-chip ${
                                  r.severity === "CRITICAL" ? "status-crit" : "status-hitl"
                                }`}
                              >
                                {labelSeverity(r.severity)}
                              </span>
                            </div>
                            <p className="text-xs muted">
                              Hindari: {r.forbiddenPatterns.slice(0, 3).join(", ")}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "drafts" && (
                <section className="stack-md">
                  <div className="surface-card row-between">
                    <div className="filter-bar" role="group" aria-label="Filter status draf">
                      {(
                        [
                          { id: "ALL", label: `Semua (${submissions.length})` },
                          { id: "REVISION", label: `Perlu Revisi (${revisionCount})` },
                          { id: "READY", label: `Siap Tayang (${readyCount})` },
                          {
                            id: "PENDING",
                            label: `Menunggu (${Math.max(0, submissions.length - revisionCount - readyCount)})`,
                          },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className="filter-pill"
                          aria-pressed={draftFilter === f.id}
                          onClick={() => setDraftFilter(f.id)}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <label htmlFor="kr-draft-search" className="sr-only">
                      Cari draf video
                    </label>
                    <input
                      id="kr-draft-search"
                      type="search"
                      className="input"
                      style={{ maxWidth: "260px" }}
                      placeholder="Cari caption atau versi..."
                      value={draftSearch}
                      onChange={(e) => setDraftSearch(e.target.value)}
                    />
                  </div>

                  <div className="dashboard-split-studio">
                    <div className="surface-card stack-md">
                      <h2>Daftar Draf Saya ({filteredDrafts.length})</h2>
                      {filteredDrafts.length === 0 ? (
                        <div className="empty-state">
                          <h3>Belum ada draf yang cocok</h3>
                          <p className="text-sm muted">
                            {submissions.length === 0
                              ? "Unggah draf video pertama Anda agar status pemeriksaan dan catatan revisi muncul di sini."
                              : "Coba pilih filter status lain atau ubah kata kunci pencarian."}
                          </p>
                          <button
                            type="button"
                            className="btn btn-brand btn-sm"
                            onClick={() => setActiveTab("upload")}
                          >
                            + Unggah Draf Video
                          </button>
                        </div>
                      ) : (
                        <div className="divider-list">
                          {filteredDrafts.map((sub) => {
                            const st = labelSubmissionStatus(sub.status);
                            return (
                              <div key={sub.id} className="divider-item row-between">
                                <div className="stack-xs">
                                  <strong>Versi {sub.version}</strong>
                                  <p className="text-xs muted">{sub.caption.slice(0, 70)}</p>
                                  <div className="row-wrap">
                                    <span className={`status-chip ${st.cls}`}>{st.label}</span>
                                    {sub.complianceScore !== null && (
                                      <span className="text-xs muted tabular-nums">
                                        Skor {sub.complianceScore}/100
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className={`btn btn-sm ${activeSub?.id === sub.id ? "btn-brand" : ""}`}
                                  onClick={() => setSelectedSubId(sub.id)}
                                >
                                  Detail
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="surface-card stack-md sticky-side">
                      {!activeSub ? (
                        <div className="empty-state">
                          <h3>Pratinjau &amp; Catatan Revisi</h3>
                          <p className="text-sm muted">
                            Pilih salah satu draf di daftar sebelah kiri untuk memutar video,
                            melihat skor kepatuhan, dan membaca langkah perbaikan per detik.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="row-between">
                            <h2>Detail Draf Versi {activeSub.version}</h2>
                            <div className="row-wrap">
                              <span
                                className={`status-chip ${labelSubmissionStatus(activeSub.status).cls}`}
                              >
                                {labelSubmissionStatus(activeSub.status).label}
                              </span>
                              {activeSub.status === "REVISION_REQUESTED" && (
                                <button
                                  type="button"
                                  className="btn btn-brand btn-sm"
                                  onClick={() => startRevisionUpload(activeSub)}
                                >
                                  Kirim Versi Perbaikan
                                </button>
                              )}
                            </div>
                          </div>

                          {activeSub.videoSignedUrl && (
                            <div className="video-player-wrap">
                              <video
                                src={activeSub.videoSignedUrl}
                                controls
                                width={760}
                                height={428}
                                className="real-video-player"
                              />
                            </div>
                          )}

                          {activeSub.brandRevisionNote && (
                            <div className="alert-box">
                              <div className="stack-xs">
                                <strong>Pesan Resmi dari Tim Brand</strong>
                                <p className="text-sm">{activeSub.brandRevisionNote}</p>
                              </div>
                            </div>
                          )}

                          <div className="stack-sm">
                            <h3>Catatan Perbaikan ({activeSub.violations.length})</h3>
                            {activeSub.violations.length === 0 ? (
                              <p className="text-sm muted">
                                {activeSub.complianceScore === null
                                  ? "Draf Anda sedang menunggu pemeriksaan tim brand."
                                  : "Tidak ada catatan perbaikan. Video siap tayang."}
                              </p>
                            ) : (
                              <div className="divider-list">
                                {activeSub.violations.map((v) => (
                                  <div key={v.id} className="divider-item stack-xs">
                                    <div className="row-between">
                                      <span
                                        className={`status-chip ${
                                          v.severity === "CRITICAL" ? "status-crit" : "status-hitl"
                                        }`}
                                      >
                                        {labelSeverity(v.severity)}
                                      </span>
                                      <span className="text-xs muted tabular-nums">
                                        Detik {v.timestampLabel}
                                      </span>
                                    </div>
                                    <strong>{labelRuleCode(v.ruleCode)}</strong>
                                    <p className="text-sm muted">{v.reason}</p>
                                    <p className="text-sm">
                                      <strong>Ganti dengan:</strong> {v.safeSubtitleReplacement}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {activeSub.approvedDirective &&
                            activeSub.approvedDirective.operations.length > 0 && (
                              <div className="stack-sm">
                                <h3>Langkah Edit Cepat</h3>
                                <div className="divider-list">
                                  {activeSub.approvedDirective.operations.map((op, i) => (
                                    <div key={`${op.op}-${i}`} className="divider-item stack-xs">
                                      <div className="row-between">
                                        <span className="status-chip status-hitl">
                                          {labelEditOperation(op.op)}
                                        </span>
                                        <span className="text-xs muted tabular-nums">
                                          {formatRange(op.startSec, op.endSec)}
                                        </span>
                                      </div>
                                      <p className="text-sm">{op.reason}</p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                        </>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "commissions" && (
                <section className="stack-lg">
                  {payoutSummary && (
                    <div className="focal-banner">
                      <div className="stack-xs">
                        <span className="text-sm muted">Total Estimasi Komisi Bersih Anda</span>
                        <div className="focal-amount">
                          {formatRp(payoutSummary.totalNetPayoutIdr)}
                        </div>
                        <p className="text-sm muted">
                          Sudah cair: <strong>{formatRp(payoutSummary.settledIdr)}</strong> · Sedang
                          diproses / ditahan: <strong>{formatRp(payoutSummary.pendingIdr)}</strong>
                        </p>
                      </div>
                      <div className="stack-xs">
                        <span className="text-xs muted">
                          Pesanan valid: <strong>{payoutSummary.totalValidOrders}</strong> · Retur:{" "}
                          <strong>
                            {payoutSummary.totalReturnedOrders} ({payoutSummary.returnRatePct}%)
                          </strong>
                        </span>
                        {batches.length > 0 && (
                          <a
                            href="/api/payout-batches/all/slip"
                            className="btn btn-brand btn-sm"
                          >
                            Unduh Semua Slip Komisi (CSV)
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="dashboard-split-asymmetric">
                    <div className="surface-card stack-md">
                      <h2>Riwayat Pencairan &amp; Slip Komisi ({batches.length})</h2>
                      {batches.length === 0 ? (
                        <div className="empty-state">
                          <h3>Belum Ada Laporan Komisi</h3>
                          <p className="text-sm muted">
                            Pastikan akun media sosial (@handle) pada menu Profil &amp; Handle sama
                            dengan akun yang didaftarkan tim brand agar laporan komisi muncul
                            otomatis setelah laporan penjualan diunggah.
                          </p>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setActiveTab("profile")}
                          >
                            Periksa Akun @handle Saya
                          </button>
                        </div>
                      ) : (
                        <div className="table-wrap">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Periode</th>
                                <th className="num">Pesanan Valid</th>
                                <th className="num">Retur / Batal</th>
                                <th className="num">Fee Tetap</th>
                                <th className="num">Komisi &amp; Bonus</th>
                                <th className="num">Potongan Retur</th>
                                <th className="num">Total Bersih</th>
                                <th>Status</th>
                                <th>Slip</th>
                              </tr>
                            </thead>
                            <tbody>
                              {batches.map((b) => {
                                const st = labelPayoutStatus(b.status);
                                return (
                                  <tr key={b.id}>
                                    <td className="tabular-nums">{b.period}</td>
                                    <td className="num tabular-nums">
                                      {b.orderStats.validCompletedCount}
                                    </td>
                                    <td className="num tabular-nums">
                                      {b.orderStats.returnedCount + b.orderStats.cancelledCount}
                                    </td>
                                    <td className="num tabular-nums">{formatRp(b.baseFeeIdr)}</td>
                                    <td className="num tabular-nums">
                                      {formatRp(
                                        (
                                          BigInt(b.validCommissionIdr) + BigInt(b.bonusIdr)
                                        ).toString(),
                                      )}
                                    </td>
                                    <td className="num tabular-nums">
                                      {formatRp(b.returnDeductionIdr)}
                                    </td>
                                    <td className="num tabular-nums">
                                      <strong>{formatRp(b.netPayoutIdr)}</strong>
                                    </td>
                                    <td>
                                      <span className={`status-chip ${st.cls}`}>{st.label}</span>
                                      {b.anomalies.length > 0 && (
                                        <div
                                          className="text-xs muted"
                                          style={{ marginTop: "0.25rem" }}
                                        >
                                          {b.anomalies
                                            .map((a) => labelAnomalyCode(a.code))
                                            .join(", ")}
                                        </div>
                                      )}
                                    </td>
                                    <td>
                                      <a
                                        href={`/api/payout-batches/${b.id}/slip`}
                                        className="btn btn-sm"
                                      >
                                        Unduh Slip
                                      </a>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Right: Live Earnings Simulator based on Real Profile Commission Scheme */}
                    <div className="surface-card stack-md sticky-side">
                      <div className="stack-xs">
                        <h2>Kalkulator Estimasi Komisi</h2>
                        <p className="text-xs muted">
                          Menghitung perkiraan penghasilan memakai skema komisi akun Anda (
                          <strong>{commissionSim.commissionPct}%</strong> + fee tetap{" "}
                          <strong className="tabular-nums">
                            {formatRp(commissionSim.baseFee)}
                          </strong>
                          ).
                        </p>
                      </div>

                      <div className="field-group">
                        <label htmlFor="sim-orders" className="field-label">
                          Target Jumlah Pesanan
                        </label>
                        <input
                          id="sim-orders"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={100000}
                          className="input tabular-nums"
                          value={simOrders}
                          onChange={(e) => setSimOrders(e.target.value)}
                        />
                      </div>

                      <div className="form-grid-2">
                        <div className="field-group">
                          <label htmlFor="sim-price" className="field-label">
                            Rata-Rata Harga (Rp)
                          </label>
                          <input
                            id="sim-price"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={5000}
                            className="input tabular-nums"
                            value={simAvgPrice}
                            onChange={(e) => setSimAvgPrice(e.target.value)}
                          />
                        </div>
                        <div className="field-group">
                          <label htmlFor="sim-return" className="field-label">
                            Perkiraan Retur (%)
                          </label>
                          <input
                            id="sim-return"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={100}
                            className="input tabular-nums"
                            value={simReturnPct}
                            onChange={(e) => setSimReturnPct(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="surface-subtle stack-xs">
                        <div className="row-between text-sm">
                          <span className="muted">Pesanan Selesai (Valid)</span>
                          <strong className="tabular-nums">
                            {commissionSim.validOrders} ({commissionSim.returnedOrders} retur)
                          </strong>
                        </div>
                        <div className="row-between text-sm">
                          <span className="muted">Komisi Penjualan</span>
                          <strong className="tabular-nums">
                            {formatRp(commissionSim.validCommission)}
                          </strong>
                        </div>
                        <div className="row-between text-sm">
                          <span className="muted">Fee Tetap</span>
                          <strong className="tabular-nums">
                            {formatRp(commissionSim.baseFee)}
                          </strong>
                        </div>
                        <div
                          className="row-between"
                          style={{
                            paddingTop: "0.5rem",
                            borderTop: "1px solid var(--border-subtle)",
                          }}
                        >
                          <strong className="text-sm">Perkiraan Total Bersih</strong>
                          <strong className="kpi-value-safe tabular-nums">
                            {formatRp(commissionSim.totalEstimated)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "profile" && (
                <section className="dashboard-split-wide">
                  <form className="surface-card stack-md" onSubmit={handleSaveProfile}>
                    <h2>Profil &amp; Akun Media Sosial</h2>
                    <p className="text-sm muted">
                      Pastikan akun media sosial (@handle) sama dengan yang Anda gunakan di TikTok
                      Shop atau Shopee Video agar draf video dan perhitungan komisi Anda terhubung
                      otomatis.
                    </p>
                    <div className="field-group">
                      <label htmlFor="kr-prof-name" className="field-label">
                        Nama Lengkap
                      </label>
                      <input
                        id="kr-prof-name"
                        type="text"
                        className="input"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="kr-prof-handle" className="field-label">
                        Akun Media Sosial / Affiliate Handle (@handle)
                      </label>
                      <input
                        id="kr-prof-handle"
                        type="text"
                        className="input"
                        placeholder="@namakreator"
                        value={creatorHandle}
                        onChange={(e) => setCreatorHandle(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className="btn btn-brand" disabled={isSavingProfile}>
                      {isSavingProfile ? "Menyimpan..." : "Simpan Profil"}
                    </button>
                  </form>

                  <div className="surface-card stack-sm">
                    <h2>Pengaturan Komisi Terdaftar</h2>
                    {creatorProfile ? (
                      <div className="divider-list">
                        <div className="divider-item row-between">
                          <span className="text-sm muted">Akun Terhubung</span>
                          <strong>{creatorProfile.handle}</strong>
                        </div>
                        <div className="divider-item row-between">
                          <span className="text-sm muted">Platform Utama</span>
                          <strong>{labelPlatform(creatorProfile.platform)}</strong>
                        </div>
                        <div className="divider-item row-between">
                          <span className="text-sm muted">Kategori</span>
                          <strong>{creatorProfile.tier}</strong>
                        </div>
                        <div className="divider-item row-between">
                          <span className="text-sm muted">Fee Tetap</span>
                          <strong className="tabular-nums">
                            {formatRp(creatorProfile.defaultBaseFeeIdr)}
                          </strong>
                        </div>
                        <div className="divider-item row-between">
                          <span className="text-sm muted">Persentase Komisi</span>
                          <strong className="tabular-nums">
                            {(creatorProfile.defaultCommissionBps / 100).toFixed(1)}%
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm muted">
                        Simpan akun media sosial (@handle) Anda untuk menautkan profil kreator dan
                        skema komisi dengan brand.
                      </p>
                    )}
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

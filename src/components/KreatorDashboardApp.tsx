"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  BrandMembershipRecord,
  CampaignApplicationRecord,
  CutFixDirective,
  RulebookPresetId,
  SubmissionRecord,
} from "@/db/types";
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
import type { CompanionStatusResponse } from "@/services/be-bridge";
import { getRulebookPreset } from "@/services/compliance/rulebooks";
import {
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
  type SocialAccountDraft,
} from "@/lib/social-platforms";
import { HelpGuideTrigger } from "./HelpGuideModal";
import { SocialAccountsPicker, SocialLinksBadges } from "./SocialPlatformUi";
import { formatRp, type AuthUserDto, type SerializedPayoutBatch } from "./types";

type KreatorTab = "home" | "explore" | "upload" | "drafts" | "commissions" | "profile";

interface KreatorCampaignDto {
  readonly id: string;
  readonly brandId: string;
  readonly brandName: string;
  readonly name: string;
  readonly niche: string;
  readonly rulebookPreset: RulebookPresetId;
  readonly rulebookName: string;
  readonly briefSummary: string;
  readonly isPublic: boolean;
}

interface PublicCampaignDto {
  readonly id: string;
  readonly brandId: string;
  readonly brandName: string;
  readonly brandNiche: string;
  readonly name: string;
  readonly niche: string;
  readonly rulebookPreset: RulebookPresetId;
  readonly rulebookName: string;
  readonly briefSummary: string;
  readonly isAlreadyMember: boolean;
  readonly applicationStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
  readonly createdAt: string;
}

interface BrandRateDto {
  readonly brandId: string;
  readonly brandName: string;
  readonly brandNiche: string;
  readonly handle: string;
  readonly platform: string;
  readonly tier: string;
  readonly defaultBaseFeeIdr: string;
  readonly defaultCommissionBps: number;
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
          <rect x="3" y="3" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="3" width="8" height="5" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13" y="10" width="8" height="11" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3" y="13" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case "explore":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
          <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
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
          <rect x="3" y="5" width="14" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M17 9L21 7V17L17 15" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case "commissions":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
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
  const [filterBrandId, setFilterBrandId] = useState<string>("");
  const [memberships, setMemberships] = useState<BrandMembershipRecord[]>([]);
  const [brandRates, setBrandRates] = useState<BrandRateDto[]>([]);
  const [campaigns, setCampaigns] = useState<KreatorCampaignDto[]>([]);
  const [publicCampaigns, setPublicCampaigns] = useState<PublicCampaignDto[]>([]);
  const [applications, setApplications] = useState<CampaignApplicationRecord[]>([]);
  const [submissions, setSubmissions] = useState<KreatorSubmissionDto[]>([]);
  const [batches, setBatches] = useState<SerializedPayoutBatch[]>([]);
  const [payoutSummary, setPayoutSummary] = useState<PayoutSummaryDto | null>(null);
  const [creatorProfile, setCreatorProfile] = useState<CreatorProfileInfo | null>(null);
  const [companion, setCompanion] = useState<CompanionStatusResponse | null>(null);
  const [copiedRevGuide, setCopiedRevGuide] = useState(false);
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

  // Join by invite & apply to public campaign state
  const [joinCode, setJoinCode] = useState("");
  const [isJoiningCode, setIsJoiningCode] = useState(false);
  const [pitchByCampaign, setPitchByCampaign] = useState<Record<string, string>>({});
  const [applyingCampaignId, setApplyingCampaignId] = useState<string | null>(null);

  // Upload state
  const [campaignId, setCampaignId] = useState("");
  const [parentSubmissionId, setParentSubmissionId] = useState<string>("");
  const [caption, setCaption] = useState("");
  const [transcript, setTranscript] = useState("");
  const [durationSec, setDurationSec] = useState("15");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Profile state
  const [fullName, setFullName] = useState(initialUser.displayName);
  const [socialDrafts, setSocialDrafts] = useState<SocialAccountDraft[]>(() => {
    const resolved = resolveSocialAccountsWithFallback(
      initialUser.socialAccounts,
      "tiktok_shop",
      initialUser.creatorHandle,
    );
    return resolved.length > 0
      ? resolved.map((acc) => ({ platform: acc.platform, username: acc.username }))
      : [{ platform: "tiktok_shop", username: "" }];
  });
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Earnings simulator state
  const [simOrders, setSimOrders] = useState("25");
  const [simAvgPrice, setSimAvgPrice] = useState("120000");
  const [simReturnPct, setSimReturnPct] = useState("8");

  const loadData = useCallback(async () => {
    try {
      const qs = filterBrandId ? `?brandId=${encodeURIComponent(filterBrandId)}` : "";
      const [res, compRes] = await Promise.all([
        fetch(`/api/portal/kreator${qs}`, { cache: "no-store" }),
        fetch("/api/local-engine/status", { cache: "no-store" }).catch(() => null),
      ]);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal memuat data kreator & afiliator.");
      if (compRes && compRes.ok) {
        const compJson = (await compRes.json()) as CompanionStatusResponse;
        setCompanion(compJson);
      }
      const camps: KreatorCampaignDto[] = data.campaigns ?? [];
      const subs: KreatorSubmissionDto[] = data.submissions ?? [];
      setMemberships(data.memberships ?? []);
      setBrandRates(data.brandRates ?? []);
      setCampaigns(camps);
      setPublicCampaigns(data.publicCampaigns ?? []);
      setApplications(data.applications ?? []);
      setSubmissions(subs);
      setBatches(data.batches ?? []);
      setPayoutSummary(data.payoutSummary ?? null);
      setCreatorProfile(data.creatorProfile ?? null);
      setCampaignId((prev) => (prev && camps.some((c) => c.id === prev) ? prev : camps[0]?.id || ""));
      setSelectedSubId((prev) =>
        prev && subs.some((s) => s.id === prev) ? prev : subs[0]?.id ?? "",
      );
      if (data.profile) setUser(data.profile);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat ruang kerja Anda.");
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
    brandId: filterBrandId || null,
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

    return { hasContent: combined.length > 0, score, findings, mandatoryStatus };
  }, [caption, transcript, activeRulebook]);

  const commissionSim = useMemo(() => {
    const orders = Math.max(0, Number(simOrders) || 0);
    const avgPrice = Math.max(0, Number(simAvgPrice) || 0);
    const returnPct = Math.min(100, Math.max(0, Number(simReturnPct) || 0));
    const validOrders = Math.round(orders * (1 - returnPct / 100));
    const activeRate = brandRates[0] ?? creatorProfile;
    const baseFee = Number(activeRate?.defaultBaseFeeIdr ?? 0);
    const bps = activeRate?.defaultCommissionBps ?? 1000;
    const validSales = validOrders * avgPrice;
    const validCommission = Math.round((validSales * bps) / 10000);
    return {
      validOrders,
      returnedOrders: Math.max(0, orders - validOrders),
      baseFee,
      commissionPct: (bps / 100).toFixed(1),
      validCommission,
      totalEstimated: baseFee + validCommission,
    };
  }, [simOrders, simAvgPrice, simReturnPct, brandRates, creatorProfile]);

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

  const primaryHandleFromDrafts = sanitizeSocialAccounts(socialDrafts)[0]?.handle ?? "";

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setIsJoiningCode(true);
    try {
      const res = await fetch("/api/brands/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: joinCode.trim(),
          creatorHandle: user.creatorHandle || primaryHandleFromDrafts || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal bergabung dengan kode undangan.");
      setJoinCode("");
      setToast(`Berhasil bergabung ke brand ${json.brand.name}. Kampanye brand kini tersedia untuk Anda.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menukar kode undangan.");
    } finally {
      setIsJoiningCode(false);
    }
  }

  async function handleApplyPublicCampaign(targetCampaignId: string, campName: string) {
    setErrorMsg(null);
    const activeHandle = user.creatorHandle || primaryHandleFromDrafts;
    if (!activeHandle) {
      setErrorMsg("Simpan akun media sosial (@handle) Anda dulu di menu Profil sebelum melamar.");
      setActiveTab("profile");
      return;
    }
    setApplyingCampaignId(targetCampaignId);
    try {
      const res = await fetch("/api/campaigns/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: targetCampaignId,
          creatorHandle: activeHandle,
          pitchNote: pitchByCampaign[targetCampaignId] ?? "",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal mengirim lamaran kampanye.");
      setToast(`Lamaran ke kampanye '${campName}' berhasil dikirim. Menunggu persetujuan brand.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal melamar kampanye.");
    } finally {
      setApplyingCampaignId(null);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const activeHandle = user.creatorHandle || primaryHandleFromDrafts;
    if (!activeHandle) {
      setErrorMsg("Atur akun media sosial (@handle) Anda terlebih dahulu di menu Profil.");
      setActiveTab("profile");
      return;
    }
    if (!campaignId) {
      setErrorMsg("Gabung ke brand atau lamar kampanye publik terlebih dahulu sebelum mengirim draf.");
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
      setToast("Draf video berhasil dikirim ke tim brand.");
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
    setErrorMsg(null);
    const cleanSocials = sanitizeSocialAccounts(socialDrafts);
    if (cleanSocials.length === 0) {
      setErrorMsg("Pilih minimal satu platform sosial media dan isi username Anda (minimal 2 karakter).");
      return;
    }
    setIsSavingProfile(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          creatorHandle: cleanSocials[0]!.handle,
          socialAccounts: cleanSocials,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal memperbarui profil.");
      setUser((prev) => ({
        ...prev,
        displayName: data.profile.fullName,
        creatorHandle: data.profile.creatorHandle,
        socialAccounts: data.profile.socialAccounts,
      }));
      setToast("Profil dan semua tautan sosial media berhasil disimpan dan disinkronkan ke seluruh brand.");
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
    router.push("/login");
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
  const firstName = user.displayName.trim().split(/\s+/)[0] || "Kreator";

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
      (sub.brandName ?? "").toLowerCase().includes(q) ||
      `versi ${sub.version}`.includes(q);
    return matchFilter && matchSearch;
  });

  const activeSub =
    filteredDrafts.find((s) => s.id === selectedSubId) ?? filteredDrafts[0] ?? null;

  async function copyRevisionInstructions(sub: KreatorSubmissionDto) {
    const ops = sub.approvedDirective?.operations ?? [];
    const lines = [
      `Panduan Revisi Draf Versi ${sub.version} (${sub.brandName ?? "Brand"})`,
      sub.brandRevisionNote ? `Catatan Brand: ${sub.brandRevisionNote}` : "",
      ...ops.map(
        (op, i) =>
          `${i + 1}. [${formatRange(op.startSec, op.endSec)}] ${labelEditOperation(op.op)}: ${op.reason}${op.replacementText ? ` -> Ganti dengan: "${op.replacementText}"` : ""}`,
      ),
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedRevGuide(true);
      window.setTimeout(() => setCopiedRevGuide(false), 2200);
    } catch {
      setCopiedRevGuide(false);
    }
  }

  const navItems: readonly {
    readonly id: KreatorTab;
    readonly label: string;
    readonly shortLabel: string;
    readonly subtitle: string;
  }[] = [
    { id: "home", label: "Beranda", shortLabel: "Beranda", subtitle: "Ringkasan konten, status revisi, dan komisi lintas brand" },
    { id: "explore", label: "Jelajah & Gabung", shortLabel: "Jelajah", subtitle: "Gabung brand lewat kode undangan atau lamar kampanye publik" },
    { id: "upload", label: "Unggah Video", shortLabel: "Unggah", subtitle: "Kirim draf video baru dengan pemeriksa naskah otomatis" },
    { id: "drafts", label: "Draf & Revisi", shortLabel: "Draf", subtitle: "Pantau skor kepatuhan dan panduan edit per detik" },
    { id: "commissions", label: "Komisi & Slip", shortLabel: "Komisi", subtitle: "Rekap komisi bersih, retur, dan unduhan slip CSV" },
    { id: "profile", label: "Profil & Tarif", shortLabel: "Profil", subtitle: "Kelola akun @handle dan kesepakatan tarif per brand" },
  ];
  const activeNavMeta = navItems.find((n) => n.id === activeTab) ?? navItems[0]!;

  return (
    <div
      className={`dashboard-shell ${sidebarCollapsed ? "is-sidebar-collapsed" : ""} ${
        mobileOpen ? "is-drawer-open" : ""
      }`}
    >
      {mobileOpen && (
        <div className="drawer-backdrop" aria-hidden="true" onClick={() => setMobileOpen(false)} />
      )}

      <aside ref={sidebarRef} className="app-sidebar" aria-label="Menu Portal Kreator & Afiliator">
        <div className="rail-surface">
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
              Akun: <strong className="mono">{user.creatorHandle || "Belum diatur"}</strong>
            </span>
            <span className="text-xs muted">
              Brand aktif: <strong>{memberships.filter((m) => m.status === "active").length}</strong>
            </span>
          </div>

          <nav className="sidebar-nav" aria-label="Menu Kreator & Afiliator">
            <div className="sidebar-nav-group">
              <div className="sidebar-group-title">Ruang Kreator</div>
              <ul className="sidebar-nav-list">
                {navItems.map((item) => (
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
                      {item.id === "explore" && publicCampaigns.length > 0 && (
                        <span className="nav-badge is-zero">{publicCampaigns.length}</span>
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
            >
              <span className="sidebar-label-text">Keluar</span>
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
              onClick={() => setMobileOpen(true)}
            >
              Menu
            </button>

            <div className="workspace-switcher">
              <span className="text-xs muted" style={{ fontWeight: 600 }}>
                Brand:
              </span>
              <label htmlFor="kr-brand-filter" className="sr-only">
                Filter tampilan berdasarkan brand
              </label>
              <select
                id="kr-brand-filter"
                className="workspace-switcher-select"
                value={filterBrandId}
                onChange={(e) => setFilterBrandId(e.target.value)}
              >
                <option value="">Semua Brand ({memberships.length})</option>
                {memberships.map((m) => (
                  <option key={m.brandId} value={m.brandId}>
                    {m.brandName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <nav className="topbar-pill-nav" aria-label="Navigasi cepat kreator">
            {navItems.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                className="topbar-pill-btn"
                aria-current={activeTab === item.id ? "page" : undefined}
                onClick={() => setActiveTab(item.id)}
              >
                <span>{item.shortLabel}</span>
              </button>
            ))}
          </nav>

          <div className="topbar-right">
            <span className={`status-chip ${rtStatus === "SUBSCRIBED" ? "status-safe" : ""}`}>
              <span
                className={`state-dot ${rtStatus === "SUBSCRIBED" ? "is-live" : "is-warn"}`}
                aria-hidden="true"
              />
              {rtStatus === "SUBSCRIBED" ? "Sinkron Langsung" : "Menyambungkan..."}
            </span>
            <HelpGuideTrigger role="kreator" featureId={activeTab} variant="topbar" />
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
                className="btn btn-primary btn-sm"
                onClick={() => setActiveTab("upload")}
              >
                + Unggah Video
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className="app-canvas">
          <div className="page-header-strip">
            <div className="page-header-left">
              <h1 className="page-header-title">{activeNavMeta.label}</h1>
              <HelpGuideTrigger
                role="kreator"
                featureId={activeTab}
                variant="inline"
                label={`Cara menggunakan fitur ${activeNavMeta.label}`}
              />
            </div>
            <span className="text-xs muted">{activeNavMeta.subtitle}</span>
          </div>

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
                  <div className="bento-hero-grid">
                    <article className="surface-card stack-md" style={{ justifyContent: "space-between" }}>
                      <div className="stack-sm">
                        <div className="row-wrap">
                          <span className="status-chip status-safe">
                            {memberships.length} Brand Tergabung
                          </span>
                          <span className="status-chip">
                            {campaigns.length} Kampanye Tersedia
                          </span>
                        </div>
                        <h2 className="hero-editorial">
                          Halo {firstName}, ini ringkasan konten &amp; komisi Anda
                        </h2>
                        <p className="text-sm muted" style={{ maxWidth: "56ch" }}>
                          Kelola draf video lintas brand, lamar kampanye publik baru, dan pantau
                          pencairan komisi bersih secara transparan dari satu tempat.
                        </p>
                      </div>

                      <div className="form-grid-2">
                        <div className="surface-subtle stack-xs">
                          <span className="text-xs muted">Video Siap Tayang</span>
                          <strong className="kpi-value kpi-value-safe mono">{readyCount}</strong>
                          <span className="text-xs muted">Dari {submissions.length} draf terkirim</span>
                        </div>
                        <div className="surface-subtle stack-xs">
                          <span className="text-xs muted">Perlu Revisi Brand</span>
                          <strong className="kpi-value mono">{revisionCount}</strong>
                          <span className="text-xs muted">Ada panduan edit per detik</span>
                        </div>
                      </div>

                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setActiveTab("upload")}
                        >
                          + Unggah Draf Video
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setActiveTab("explore")}
                        >
                          Jelajah Kampanye &amp; Kode Undangan
                        </button>
                      </div>
                    </article>

                    {/* Interlocked Mint & Obsidian Commission Focal Pair */}
                    <div className="focal-pair-stack">
                      <div className="focal-mint-card">
                        <svg className="focal-rings" viewBox="0 0 160 160" fill="none" aria-hidden="true">
                          <circle cx="110" cy="50" r="34" stroke="currentColor" strokeWidth="1.2" />
                          <circle cx="110" cy="50" r="54" stroke="currentColor" strokeWidth="1.2" />
                        </svg>
                        <span className="text-sm" style={{ fontWeight: 700 }}>
                          Estimasi Komisi Bersih
                        </span>
                        <div className="stack-xs">
                          <span className="focal-big-figure">
                            {formatRp(payoutSummary?.totalNetPayoutIdr ?? "0")}
                          </span>
                          <p className="focal-subnote">
                            Sudah cair {formatRp(payoutSummary?.settledIdr ?? "0")} · Dalam proses{" "}
                            {formatRp(payoutSummary?.pendingIdr ?? "0")}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="focal-notch-btn"
                        aria-label="Buka halaman komisi dan slip"
                        onClick={() => setActiveTab("commissions")}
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
                          Pesanan Valid Tercatat
                        </span>
                        <div className="stack-xs">
                          <span className="focal-big-figure focal-obsidian-figure">
                            {payoutSummary?.totalValidOrders ?? 0} pesanan
                          </span>
                          <p className="focal-subnote">
                            Tingkat retur {payoutSummary?.returnRatePct ?? 0}% dari seluruh brand yang Anda ikuti.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="dashboard-split-wide">
                    <div className="surface-card stack-sm">
                      <div className="row-between">
                        <h2>Kampanye Brand Anda ({campaigns.length})</h2>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setActiveTab("explore")}
                        >
                          + Gabung Brand Lain
                        </button>
                      </div>
                      {campaigns.length === 0 ? (
                        <div className="empty-inline stack-sm">
                          <p className="text-sm muted">
                            Anda belum terhubung ke kampanye brand mana pun. Masukkan Kode Undangan
                            dari brand atau lamar kampanye publik di menu Jelajah &amp; Gabung.
                          </p>
                          <div className="row-wrap">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => setActiveTab("explore")}
                            >
                              Buka Jelajah &amp; Gabung
                            </button>
                            {(user.role === "developer" || user.isPlatformDeveloper) && (
                              <Link href="/dashboard/owner" className="btn btn-sm">
                                Buat Kampanye (Owner)
                              </Link>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="divider-list">
                          {campaigns.map((c) => (
                            <div key={c.id} className="divider-item stack-xs">
                              <div className="row-between">
                                <div className="row-wrap">
                                  <strong>{c.name}</strong>
                                  <span className="status-chip status-safe">{c.brandName}</span>
                                </div>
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
                          <h2>Status Draf Terbaru</h2>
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
                              Anda belum mengunggah draf video. Kirim draf pertama agar tim brand
                              dapat memeriksa keamanan klaim sebelum tayang.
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
                                    <div className="row-wrap">
                                      <strong>Versi {sub.version}</strong>
                                      {sub.brandName && (
                                        <span className="status-chip">{sub.brandName}</span>
                                      )}
                                    </div>
                                    <p className="text-xs muted">{sub.caption.slice(0, 56)}</p>
                                    <div className="row-wrap">
                                      <span className={`status-chip ${st.cls}`}>{st.label}</span>
                                      {sub.complianceScore !== null && (
                                        <span className="text-xs muted mono">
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
                          <h2>Komisi Terbaru per Brand</h2>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setActiveTab("commissions")}
                          >
                            Buka Slip
                          </button>
                        </div>
                        {batches.length === 0 ? (
                          <p className="text-sm muted">
                            Belum ada perhitungan komisi tercatat. Gunakan kalkulator di menu Komisi
                            &amp; Slip untuk menyimulasikan estimasi penghasilan Anda.
                          </p>
                        ) : (
                          <div className="divider-list">
                            {batches.slice(0, 3).map((b) => {
                              const st = labelPayoutStatus(b.status);
                              return (
                                <div key={b.id} className="divider-item row-between">
                                  <div className="stack-xs">
                                    <div className="row-wrap">
                                      <strong>Periode {b.period}</strong>
                                      {b.brandName && (
                                        <span className="status-chip">{b.brandName}</span>
                                      )}
                                    </div>
                                    <span className="text-xs muted">
                                      {b.orderStats.validCompletedCount} valid · {b.orderStats.returnedCount} retur
                                    </span>
                                  </div>
                                  <div className="row-wrap">
                                    <strong className="mono">{formatRp(b.netPayoutIdr)}</strong>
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

              {/* New Multi-Tenant Explore & Join Brand Tab */}
              {activeTab === "explore" && (
                <section className="stack-lg" aria-label="Gabung brand dan jelajah kampanye publik">
                  <div className="dashboard-split-wide">
                    <form className="surface-card stack-md" onSubmit={handleJoinByCode}>
                      <div className="stack-xs">
                        <h2>Gabung Brand dengan Kode Undangan</h2>
                        <p className="text-sm muted">
                          Punya kode undangan dari brand UMKM? Masukkan di sini untuk langsung
                          terhubung ke seluruh kampanye brand tersebut.
                        </p>
                      </div>
                      <div className="field-group">
                        <label htmlFor="kr-join-code" className="field-label">
                          Kode Undangan Brand
                        </label>
                        <input
                          id="kr-join-code"
                          type="text"
                          className="input mono"
                          placeholder="Contoh: GLOW-KRT-8A4C1F"
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                          required
                        />
                      </div>
                      <button type="submit" className="btn btn-primary" disabled={isJoiningCode}>
                        {isJoiningCode ? "Memverifikasi Kode..." : "Gabung ke Brand"}
                      </button>
                    </form>

                    <div className="surface-card stack-sm">
                      <h2>Status Lamaran Publik Saya ({applications.length})</h2>
                      {applications.length === 0 ? (
                        <p className="text-sm muted">
                          Belum ada lamaran yang dikirim. Pilih kampanye publik di bawah ini untuk
                          mengajukan kerja sama dengan brand.
                        </p>
                      ) : (
                        <div className="divider-list">
                          {applications.map((app) => (
                            <div key={app.id} className="divider-item row-between">
                              <div className="stack-xs">
                                <strong>{app.campaignName}</strong>
                                <span className="text-xs muted">
                                  {app.brandName} · {app.creatorHandle}
                                </span>
                              </div>
                              <span
                                className={`status-chip ${
                                  app.status === "APPROVED"
                                    ? "status-safe"
                                    : app.status === "REJECTED"
                                      ? "status-crit"
                                      : "status-hitl"
                                }`}
                              >
                                {app.status === "APPROVED"
                                  ? "Diterima"
                                  : app.status === "REJECTED"
                                    ? "Ditolak"
                                    : "Menunggu"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="surface-card stack-md">
                    <div className="row-between">
                      <div>
                        <h2>Kampanye Publik Terbuka ({publicCampaigns.length})</h2>
                        <p className="text-sm muted">
                          Kampanye brand yang terbuka untuk pendaftaran kreator baru. Kirim catatan
                          singkat agar Owner Brand dapat menyetujui Anda.
                        </p>
                      </div>
                    </div>

                    {publicCampaigns.length === 0 ? (
                      <div className="empty-state">
                        <h3>Belum Ada Kampanye Publik</h3>
                        <p className="text-sm muted">
                          Saat brand membuka kampanye berstatus publik, daftarnya akan muncul
                          otomatis di sini.
                        </p>
                      </div>
                    ) : (
                      <div className="dashboard-split-even">
                        {publicCampaigns.map((pc) => (
                          <article key={pc.id} className="surface-subtle stack-sm">
                            <div className="row-between">
                              <span className="status-chip status-safe">{pc.brandName}</span>
                              <span className="status-chip">{pc.niche}</span>
                            </div>
                            <h3>{pc.name}</h3>
                            <p className="text-xs muted">{pc.rulebookName}</p>
                            <p className="text-sm">{pc.briefSummary}</p>

                            {pc.isAlreadyMember ? (
                              <div className="row-between">
                                <span className="status-chip status-safe">Sudah Tergabung</span>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => {
                                    setCampaignId(pc.id);
                                    setActiveTab("upload");
                                  }}
                                >
                                  Unggah Video
                                </button>
                              </div>
                            ) : pc.applicationStatus ? (
                              <span
                                className={`status-chip ${
                                  pc.applicationStatus === "APPROVED"
                                    ? "status-safe"
                                    : pc.applicationStatus === "REJECTED"
                                      ? "status-crit"
                                      : "status-hitl"
                                }`}
                              >
                                Status Lamaran:{" "}
                                {pc.applicationStatus === "PENDING"
                                  ? "Menunggu Persetujuan Brand"
                                  : pc.applicationStatus === "APPROVED"
                                    ? "Diterima"
                                    : "Ditolak"}
                              </span>
                            ) : (
                              <div className="stack-xs">
                                <label htmlFor={`pitch-${pc.id}`} className="field-label">
                                  Catatan Perkenalan (opsional)
                                </label>
                                <input
                                  id={`pitch-${pc.id}`}
                                  type="text"
                                  className="input"
                                  placeholder="Contoh: Fokus review skincare harian, rata-rata 5rb views"
                                  value={pitchByCampaign[pc.id] ?? ""}
                                  onChange={(e) =>
                                    setPitchByCampaign((prev) => ({
                                      ...prev,
                                      [pc.id]: e.target.value,
                                    }))
                                  }
                                />
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={applyingCampaignId === pc.id}
                                  onClick={() => void handleApplyPublicCampaign(pc.id, pc.name)}
                                >
                                  {applyingCampaignId === pc.id
                                    ? "Mengirim Lamaran..."
                                    : "Lamar Kampanye Ini"}
                                </button>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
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
                          <strong>Belum ada kampanye brand aktif</strong>
                          <span className="text-xs muted">
                            Gabung dengan Kode Undangan Brand atau lamar Kampanye Publik terlebih
                            dahulu di menu Jelajah &amp; Gabung.
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setActiveTab("explore")}
                        >
                          Gabung Brand
                        </button>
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
                                [{c.brandName}] {c.name}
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
                          className="input mono"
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
                              Revisi Versi {s.version} ({s.brandName ?? "Brand"}): {s.caption.slice(0, 42)}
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
                          handleFilePicked(e.dataTransfer.files?.[0] ?? null);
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
                            ? `Terpilih: ${videoFile.name} (${(videoFile.size / (1024 * 1024)).toFixed(2)} MB). Durasi otomatis terdeteksi.`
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
                        <span className="text-xs muted mono">{caption.length} / 1500</span>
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
                        <span className="text-xs muted mono">{transcript.length} / 4000</span>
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
                      className="btn btn-primary"
                      disabled={isUploading || campaigns.length === 0}
                    >
                      {isUploading
                        ? "Mengirim Draf..."
                        : parentSubmissionId
                          ? "Kirim Versi Perbaikan"
                          : "Kirim Draf Video"}
                    </button>
                  </form>

                  <div className="stack-md sticky-side">
                    <div className="surface-card stack-md">
                      <div className="row-between">
                        <div>
                          <h2>Pemeriksa Naskah Instan</h2>
                          <p className="text-xs muted">
                            Mengecek kelayakan naskah secara langsung sebelum dikirim ke brand.
                          </p>
                        </div>
                        <span
                          className={`status-chip mono ${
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

                      <div className="hatch-bar-track" aria-hidden="true">
                        <div
                          className={`hatch-bar-fill ${
                            !livePreCheck.hasContent
                              ? ""
                              : livePreCheck.score >= 85
                                ? "is-mint"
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
                              <span className={`status-chip ${item.passed ? "status-safe" : ""}`}>
                                {item.passed ? "Terpenuhi" : "Belum Ada"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="stack-xs">
                        <h3>Deteksi Kalimat Berisiko ({livePreCheck.findings.length})</h3>
                        {!livePreCheck.hasContent ? (
                          <p className="text-sm muted">
                            Mulai ketik caption atau ucapan video untuk melihat peringatan klaim.
                          </p>
                        ) : livePreCheck.findings.length === 0 ? (
                          <div className="alert-box alert-safe">
                            <span>Tidak ditemukan kata klaim berisiko pada naskah sementara Anda.</span>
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
                          {selectedCampaign?.brandName ?? "Standar Umum"}
                        </span>
                      </div>
                      <strong className="text-sm">{activeRulebook.name}</strong>
                      <p className="text-sm muted">{activeRulebook.briefSummary}</p>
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
                      placeholder="Cari brand, caption, atau versi..."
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
                            Unggah draf video pertama Anda agar status pemeriksaan dan catatan revisi muncul di sini.
                          </p>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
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
                                  <div className="row-wrap">
                                    <strong>Versi {sub.version}</strong>
                                    {sub.brandName && (
                                      <span className="status-chip">{sub.brandName}</span>
                                    )}
                                  </div>
                                  <p className="text-xs muted">{sub.caption.slice(0, 70)}</p>
                                  <div className="row-wrap">
                                    <span className={`status-chip ${st.cls}`}>{st.label}</span>
                                    {sub.complianceScore !== null && (
                                      <span className="text-xs muted mono">
                                        Skor {sub.complianceScore}/100
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className={`btn btn-sm ${activeSub?.id === sub.id ? "btn-primary" : ""}`}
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
                            Pilih salah satu draf untuk memutar video dan membaca panduan perbaikan per detik.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="row-between">
                            <div className="stack-xs">
                              <h2>Detail Draf Versi {activeSub.version}</h2>
                              {activeSub.brandName && (
                                <span className="text-xs muted">Brand: {activeSub.brandName}</span>
                              )}
                            </div>
                            <div className="row-wrap">
                              <span
                                className={`status-chip ${labelSubmissionStatus(activeSub.status).cls}`}
                              >
                                {labelSubmissionStatus(activeSub.status).label}
                              </span>
                              {activeSub.status === "REVISION_REQUESTED" && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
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
                                      <span className="text-xs muted mono">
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
                                <div className="row-between">
                                  <h3>Langkah Edit Cepat</h3>
                                  <div className="row-wrap">
                                    <button
                                      type="button"
                                      className="btn btn-sm"
                                      onClick={() => void copyRevisionInstructions(activeSub)}
                                    >
                                      {copiedRevGuide ? "Tersalin" : "Salin Panduan"}
                                    </button>
                                    {companion?.available && companion.studioUrl && (
                                      <a
                                        href={companion.studioUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn btn-brand btn-sm"
                                      >
                                        Buka Luna Studio (Lokal)
                                      </a>
                                    )}
                                  </div>
                                </div>
                                <div className="divider-list">
                                  {activeSub.approvedDirective.operations.map((op, i) => (
                                    <div key={`${op.op}-${i}`} className="divider-item stack-xs">
                                      <div className="row-between">
                                        <span className="status-chip status-hitl">
                                          {labelEditOperation(op.op)}
                                        </span>
                                        <span className="text-xs muted mono">
                                          {formatRange(op.startSec, op.endSec)}
                                        </span>
                                      </div>
                                      <p className="text-sm">{op.reason}</p>
                                      {op.replacementText && (
                                        <p className="text-xs muted">
                                          <strong>Ganti dengan:</strong> &ldquo;{op.replacementText}&rdquo;
                                        </p>
                                      )}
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
                        <span className="text-sm" style={{ fontWeight: 700 }}>
                          Total Estimasi Komisi Bersih Anda
                        </span>
                        <div className="focal-amount">
                          {formatRp(payoutSummary.totalNetPayoutIdr)}
                        </div>
                        <p className="text-sm">
                          Sudah cair: <strong>{formatRp(payoutSummary.settledIdr)}</strong> · Sedang
                          diproses: <strong>{formatRp(payoutSummary.pendingIdr)}</strong>
                        </p>
                      </div>
                      <div className="stack-xs">
                        <span className="text-xs">
                          Pesanan valid: <strong>{payoutSummary.totalValidOrders}</strong> · Retur:{" "}
                          <strong>
                            {payoutSummary.totalReturnedOrders} ({payoutSummary.returnRatePct}%)
                          </strong>
                        </span>
                        {batches.length > 0 && (
                          <a
                            href="/api/payout-batches/all/slip?scope=kreator"
                            className="btn btn-primary btn-sm"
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
                            Begitu tim brand mengunggah laporan penjualan marketplace untuk periode
                            berjalan, rincian komisi per brand Anda akan muncul otomatis di sini.
                          </p>
                        </div>
                      ) : (
                        <div className="table-wrap">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Brand &amp; Periode</th>
                                <th className="num">Valid</th>
                                <th className="num">Retur</th>
                                <th className="num">Fee Tetap</th>
                                <th className="num">Komisi</th>
                                <th className="num">Potongan</th>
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
                                    <td>
                                      <strong>{b.brandName ?? "Brand"}</strong>
                                      <div className="text-xs muted mono">{b.period}</div>
                                    </td>
                                    <td className="num mono">{b.orderStats.validCompletedCount}</td>
                                    <td className="num mono">
                                      {b.orderStats.returnedCount + b.orderStats.cancelledCount}
                                    </td>
                                    <td className="num mono">{formatRp(b.baseFeeIdr)}</td>
                                    <td className="num mono">
                                      {formatRp(
                                        (
                                          BigInt(b.validCommissionIdr) + BigInt(b.bonusIdr)
                                        ).toString(),
                                      )}
                                    </td>
                                    <td className="num mono">{formatRp(b.returnDeductionIdr)}</td>
                                    <td className="num mono">
                                      <strong>{formatRp(b.netPayoutIdr)}</strong>
                                    </td>
                                    <td>
                                      <span className={`status-chip ${st.cls}`}>{st.label}</span>
                                      {b.anomalies.length > 0 && (
                                        <div className="text-xs muted" style={{ marginTop: "0.2rem" }}>
                                          {b.anomalies
                                            .map((a) => labelAnomalyCode(a.code))
                                            .join(", ")}
                                        </div>
                                      )}
                                    </td>
                                    <td>
                                      <a
                                        href={`/api/payout-batches/${b.id}/slip?scope=kreator`}
                                        className="btn btn-sm"
                                      >
                                        Slip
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

                    <div className="surface-card stack-md sticky-side">
                      <div className="stack-xs">
                        <h2>Kalkulator Estimasi Komisi</h2>
                        <p className="text-xs muted">
                          Skema acuan: <strong>{commissionSim.commissionPct}%</strong> + fee tetap{" "}
                          <strong className="mono">{formatRp(commissionSim.baseFee)}</strong>.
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
                          className="input mono"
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
                            className="input mono"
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
                            className="input mono"
                            value={simReturnPct}
                            onChange={(e) => setSimReturnPct(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="surface-subtle stack-xs">
                        <div className="row-between text-sm">
                          <span className="muted">Pesanan Selesai (Valid)</span>
                          <strong className="mono">
                            {commissionSim.validOrders} ({commissionSim.returnedOrders} retur)
                          </strong>
                        </div>
                        <div className="row-between text-sm">
                          <span className="muted">Komisi Penjualan</span>
                          <strong className="mono">{formatRp(commissionSim.validCommission)}</strong>
                        </div>
                        <div className="row-between text-sm">
                          <span className="muted">Fee Tetap</span>
                          <strong className="mono">{formatRp(commissionSim.baseFee)}</strong>
                        </div>
                        <div
                          className="row-between"
                          style={{
                            paddingTop: "0.5rem",
                            borderTop: "1px solid var(--border-subtle)",
                          }}
                        >
                          <strong className="text-sm">Perkiraan Total Bersih</strong>
                          <strong className="kpi-value-safe mono">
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
                      Tambahkan seluruh akun sosial media aktif Anda (TikTok, Instagram, Shopee,
                      YouTube, Facebook, X). Owner dan Admin brand bisa langsung mengunjungi profil
                      Anda melalui tautan terverifikasi.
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
                    <SocialAccountsPicker
                      idPrefix="kr-prof-social"
                      value={socialDrafts}
                      onChange={setSocialDrafts}
                    />
                    {user.socialAccounts && user.socialAccounts.length > 0 && (
                      <div className="surface-subtle stack-xs">
                        <span className="text-xs muted" style={{ fontWeight: 600 }}>
                          Tautan Tersimpan Saat Ini (Terlihat oleh Owner &amp; Admin)
                        </span>
                        <SocialLinksBadges accounts={user.socialAccounts} />
                      </div>
                    )}
                    <button type="submit" className="btn btn-primary" disabled={isSavingProfile}>
                      {isSavingProfile ? "Menyimpan..." : "Simpan Profil & Sosial Media"}
                    </button>
                  </form>

                  <div className="surface-card stack-md">
                    <h2>Tarif Fee &amp; Komisi per Brand ({brandRates.length})</h2>
                    <p className="text-xs muted">
                      Setiap brand dapat menetapkan fee tetap dan persentase komisi yang berbeda
                      untuk akun Anda.
                    </p>
                    {brandRates.length === 0 ? (
                      <p className="text-sm muted">
                        Anda belum tergabung ke brand mana pun. Gabung lewat menu Jelajah &amp; Gabung
                        agar skema komisi per brand muncul di sini.
                      </p>
                    ) : (
                      <div className="divider-list">
                        {brandRates.map((rate) => (
                          <div key={rate.brandId} className="divider-item stack-xs">
                            <div className="row-between">
                              <strong>{rate.brandName}</strong>
                              <span className="status-chip">{labelPlatform(rate.platform)}</span>
                            </div>
                            <div className="row-between text-sm">
                              <span className="muted">
                                {rate.handle} · {rate.tier}
                              </span>
                              <strong className="mono">
                                {formatRp(rate.defaultBaseFeeIdr)} +{" "}
                                {(rate.defaultCommissionBps / 100).toFixed(1)}%
                              </strong>
                            </div>
                          </div>
                        ))}
                      </div>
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

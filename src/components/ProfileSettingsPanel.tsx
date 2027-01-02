"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { labelPlatform } from "@/lib/labels";
import {
  buildWhatsAppUrl,
  computeProfileCompleteness,
  DEFAULT_NOTIFICATION_PREFERENCES,
  INDONESIA_BANK_PROVIDERS,
  INDONESIA_EWALLET_PROVIDERS,
  TIMEZONE_OPTIONS,
  type NotificationPreferences,
  type PayoutMethod,
} from "@/lib/profile-settings";
import { getDashboardPathForRole, ROLE_META, type AppRole } from "@/lib/roles";
import {
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
  type SocialAccountDraft,
} from "@/lib/social-platforms";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { SocialAccountsPicker, SocialLinksBadges } from "./SocialPlatformUi";
import { formatRp, type AuthUserDto } from "./types";

export interface ProfileBrandRateRow {
  readonly brandId: string;
  readonly brandName: string;
  readonly brandNiche: string;
  readonly handle: string;
  readonly platform: string;
  readonly tier: string;
  readonly defaultBaseFeeIdr: string;
  readonly defaultCommissionBps: number;
}

interface ProfileSettingsPanelProps {
  readonly user: AuthUserDto;
  readonly portalRole: AppRole;
  readonly brandRates?: readonly ProfileBrandRateRow[];
  readonly onProfileUpdated?: (nextUser: AuthUserDto, toastMessage: string) => void;
  readonly onSwitchBrand?: (brandId: string) => Promise<void>;
}

type ProfileSection = "identity" | "socials" | "preferences" | "security";

function readStoredThemePref(): "system" | "light" | "dark" {
  if (typeof window === "undefined") return "system";
  try {
    const saved = localStorage.getItem("color-scheme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage read errors in restricted environments.
  }
  return "system";
}

const profileThemeListeners = new Set<() => void>();

function subscribeProfileTheme(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  profileThemeListeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === "color-scheme") onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    profileThemeListeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function evaluatePasswordStrength(pw: string): {
  readonly score: number;
  readonly label: string;
  readonly cls: string;
} {
  if (!pw) return { score: 0, label: "Belum diisi", cls: "" };
  let score = 0;
  if (pw.length >= 8) score += 25;
  if (pw.length >= 12) score += 20;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 20;
  if (/[0-9]/.test(pw)) score += 20;
  if (/[^A-Za-z0-9]/.test(pw)) score += 15;
  if (score >= 80) return { score, label: "Sangat Kuat", cls: "is-mint" };
  if (score >= 55) return { score, label: "Cukup Kuat", cls: "is-hitl" };
  return { score: Math.max(20, score), label: "Perlu Diperkuat", cls: "is-crit" };
}

export function ProfileSettingsPanel({
  user,
  portalRole,
  brandRates = [],
  onProfileUpdated,
  onSwitchBrand,
}: ProfileSettingsPanelProps) {
  const router = useRouter();
  const [section, setSection] = useState<ProfileSection>("identity");
  const [liveUser, setLiveUser] = useState<AuthUserDto>(user);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Identity state
  const [fullName, setFullName] = useState(user.displayName);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [timezone, setTimezone] = useState(user.timezone ?? "Asia/Jakarta");
  const [isSavingIdentity, setIsSavingIdentity] = useState(false);

  // Avatar state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Socials & Payout state
  const [socialDrafts, setSocialDrafts] = useState<SocialAccountDraft[]>(() => {
    const resolved = resolveSocialAccountsWithFallback(
      user.socialAccounts,
      "tiktok_shop",
      user.creatorHandle,
    );
    return resolved.length > 0
      ? resolved.map((acc) => ({ platform: acc.platform, username: acc.username }))
      : [{ platform: "tiktok_shop", username: "" }];
  });
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>(
    user.payoutAccount?.method ?? "bank",
  );
  const [payoutProvider, setPayoutProvider] = useState(
    user.payoutAccount?.provider ?? INDONESIA_BANK_PROVIDERS[0],
  );
  const [payoutNumber, setPayoutNumber] = useState(user.payoutAccount?.accountNumber ?? "");
  const [payoutHolder, setPayoutHolder] = useState(
    user.payoutAccount?.accountHolderName ?? user.displayName,
  );
  const [isSavingSocials, setIsSavingSocials] = useState(false);
  const [isSavingPayout, setIsSavingPayout] = useState(false);

  // Preferences state
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    user.notificationPreferences ?? DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const themePref = useSyncExternalStore(
    subscribeProfileTheme,
    readStoredThemePref,
    () => "system" as const,
  );
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  // Security & Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isSigningOutAll, setIsSigningOutAll] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState(false);

  // Pull fresh full profile snapshot from /api/auth/profile on mount
  useEffect(() => {
    let active = true;
    fetch("/api/auth/profile", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { profile?: AuthUserDto } | null) => {
        if (!active || !json?.profile) return;
        const p = json.profile;
        setLiveUser(p);
        setFullName(p.displayName);
        setPhone(p.phone ?? "");
        setBio(p.bio ?? "");
        setTimezone(p.timezone ?? "Asia/Jakarta");
        if (p.notificationPreferences) setNotifPrefs(p.notificationPreferences);
        if (p.payoutAccount) {
          setPayoutMethod(p.payoutAccount.method);
          setPayoutProvider(p.payoutAccount.provider);
          setPayoutNumber(p.payoutAccount.accountNumber);
          setPayoutHolder(p.payoutAccount.accountHolderName);
        }
        const resolved = resolveSocialAccountsWithFallback(
          p.socialAccounts,
          "tiktok_shop",
          p.creatorHandle,
        );
        if (resolved.length > 0) {
          setSocialDrafts(resolved.map((acc) => ({ platform: acc.platform, username: acc.username })));
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  function applyThemeSetting(next: "system" | "light" | "dark") {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = next === "system" ? "light dark" : next;
    }
    try {
      if (next === "system") localStorage.removeItem("color-scheme");
      else localStorage.setItem("color-scheme", next);
    } catch {
      // Ignore storage access errors.
    }
    for (const fn of profileThemeListeners) fn();
    window.dispatchEvent(new StorageEvent("storage", { key: "color-scheme" }));
  }

  function applySavedProfile(
    profileData: Record<string, unknown>,
    message: string,
  ) {
    const merged: AuthUserDto = {
      ...liveUser,
      displayName: (profileData.fullName as string) ?? liveUser.displayName,
      creatorHandle:
        (profileData.creatorHandle as string | null | undefined) !== undefined
          ? (profileData.creatorHandle as string | null)
          : liveUser.creatorHandle,
      socialAccounts:
        (profileData.socialAccounts as AuthUserDto["socialAccounts"]) ?? liveUser.socialAccounts,
      phone:
        (profileData.phone as string | null | undefined) !== undefined
          ? (profileData.phone as string | null)
          : liveUser.phone,
      bio: (profileData.bio as string | undefined) ?? liveUser.bio,
      avatarUrl:
        (profileData.avatarUrl as string | null | undefined) !== undefined
          ? (profileData.avatarUrl as string | null)
          : liveUser.avatarUrl,
      payoutAccount:
        (profileData.payoutAccount as AuthUserDto["payoutAccount"]) !== undefined
          ? (profileData.payoutAccount as AuthUserDto["payoutAccount"])
          : liveUser.payoutAccount,
      notificationPreferences:
        (profileData.notificationPreferences as NotificationPreferences | undefined) ??
        liveUser.notificationPreferences,
      timezone: (profileData.timezone as string | undefined) ?? liveUser.timezone,
    };
    setLiveUser(merged);
    setStatusMsg(message);
    setErrorMsg(null);
    onProfileUpdated?.(merged, message);
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setIsUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/auth/profile/avatar", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal mengunggah foto profil.");
      applySavedProfile(data.profile, "Foto profil berhasil diperbarui.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunggah foto profil.");
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  }

  async function handleAvatarDelete() {
    setErrorMsg(null);
    setStatusMsg(null);
    setIsUploadingAvatar(true);
    try {
      const res = await fetch("/api/auth/profile/avatar", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal menghapus foto profil.");
      applySavedProfile(data.profile, "Foto profil dihapus dan dikembalikan ke inisial.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus foto profil.");
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function handleSaveIdentity(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setIsSavingIdentity(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          bio: bio.trim(),
          timezone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal menyimpan identitas profil.");
      setPhone(data.profile.phone ?? "");
      applySavedProfile(data.profile, "Identitas profil dan kontak WhatsApp berhasil disimpan.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan identitas profil.");
    } finally {
      setIsSavingIdentity(false);
    }
  }

  async function handleSaveSocials(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const cleanSocials = sanitizeSocialAccounts(socialDrafts);
    if (cleanSocials.length === 0) {
      setErrorMsg("Pilih minimal satu platform sosial media dan isi username Anda (min. 2 karakter).");
      return;
    }
    setIsSavingSocials(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorHandle: cleanSocials[0]!.handle,
          socialAccounts: cleanSocials,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal menyimpan tautan sosial media.");
      applySavedProfile(
        data.profile,
        "Semua tautan sosial media berhasil disimpan dan disinkronkan ke seluruh brand.",
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan tautan sosial media.");
    } finally {
      setIsSavingSocials(false);
    }
  }

  async function handleSavePayoutAccount(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setIsSavingPayout(true);
    try {
      const payload =
        payoutNumber.trim().length === 0
          ? null
          : {
              method: payoutMethod,
              provider: payoutProvider,
              accountNumber: payoutNumber.trim(),
              accountHolderName: payoutHolder.trim(),
            };
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payoutAccount: payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal menyimpan rekening pencairan.");
      applySavedProfile(
        data.profile,
        payload
          ? "Rekening pencairan komisi berhasil disimpan."
          : "Informasi rekening pencairan telah dikosongkan.",
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan rekening pencairan.");
    } finally {
      setIsSavingPayout(false);
    }
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setIsSavingPrefs(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notificationPreferences: notifPrefs,
          timezone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal menyimpan preferensi notifikasi.");
      applySavedProfile(data.profile, "Preferensi notifikasi dan zona waktu berhasil diperbarui.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan preferensi.");
    } finally {
      setIsSavingPrefs(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (newPassword.length < 8) {
      setErrorMsg("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Konfirmasi kata sandi baru belum cocok.");
      return;
    }
    setIsChangingPassword(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal mengubah kata sandi.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setStatusMsg("Kata sandi akun berhasil diperbarui.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengubah kata sandi.");
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleSignOutAllDevices() {
    setIsSigningOutAll(true);
    setErrorMsg(null);
    try {
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        await supabase.auth.signOut({ scope: "global" });
      }
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "global" }),
      });
      router.push("/login");
      router.refresh();
    } catch {
      setErrorMsg("Gagal mengeluarkan sesi semua perangkat. Coba lagi.");
      setIsSigningOutAll(false);
    }
  }

  async function copyAccountId() {
    try {
      await navigator.clipboard.writeText(liveUser.id);
      setCopiedUserId(true);
      window.setTimeout(() => setCopiedUserId(false), 2000);
    } catch {
      setCopiedUserId(false);
    }
  }

  const isCreatorLike =
    portalRole === "kreator" ||
    (liveUser.memberships ?? []).some((m) => m.role === "kreator");

  const completeness = computeProfileCompleteness({
    fullName: liveUser.displayName,
    phone: liveUser.phone ?? null,
    bio: liveUser.bio ?? "",
    avatarUrl: liveUser.avatarUrl ?? null,
    isCreatorLike,
    socialCount: liveUser.socialAccounts?.length ?? 0,
    hasPayoutAccount: Boolean(liveUser.payoutAccount),
  });

  const waUrl = buildWhatsAppUrl(liveUser.phone);
  const pwStrength = evaluatePasswordStrength(newPassword);
  const initials =
    liveUser.displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "AF";

  const providerOptions =
    payoutMethod === "bank" ? INDONESIA_BANK_PROVIDERS : INDONESIA_EWALLET_PROVIDERS;

  const subTabs: readonly { readonly id: ProfileSection; readonly label: string }[] = [
    { id: "identity", label: "Identitas & Kontak" },
    {
      id: "socials",
      label: isCreatorLike ? "Sosial Media & Pencairan" : "Sosial Media & Rekening",
    },
    { id: "preferences", label: "Preferensi & Notifikasi" },
    { id: "security", label: "Keamanan & Sesi" },
  ];

  return (
    <section className="stack-lg" aria-label="Pengaturan profil dan keamanan akun">
      {/* Top Executive Profile Hero Card */}
      <div className="surface-card profile-hero-card">
        <div className="profile-hero-left">
          <div className="profile-avatar-frame">
            {liveUser.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={liveUser.avatarUrl}
                alt={`Foto profil ${liveUser.displayName}`}
                width={76}
                height={76}
                className="profile-avatar-img"
              />
            ) : (
              <span className="profile-avatar-fallback mono" aria-hidden="true">
                {initials}
              </span>
            )}
          </div>

          <div className="stack-xs" style={{ minInlineSize: 0 }}>
            <div className="row-wrap">
              <h2 style={{ fontSize: "1.2rem" }}>{liveUser.displayName}</h2>
              <span className="status-chip status-safe">{ROLE_META[portalRole].label}</span>
              {liveUser.isPlatformDeveloper && (
                <span className="status-chip status-hitl">Platform Developer</span>
              )}
              {liveUser.emailConfirmedAt && (
                <span className="status-chip">Email Terverifikasi</span>
              )}
            </div>
            <p className="text-sm muted">
              {liveUser.email}
              {liveUser.bio ? ` · ${liveUser.bio}` : ""}
            </p>
            <div className="row-wrap">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Unggah foto profil"
                onChange={handleAvatarUpload}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
              >
                {isUploadingAvatar ? "Mengunggah..." : "Unggah Foto (maks. 2 MB)"}
              </button>
              {liveUser.avatarUrl && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={isUploadingAvatar}
                  onClick={() => void handleAvatarDelete()}
                >
                  Hapus Foto
                </button>
              )}
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  WhatsApp: {liveUser.phone} ↗
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="profile-completeness-box stack-xs">
          <div className="row-between">
            <span className="text-xs muted" style={{ fontWeight: 700 }}>
              Kelengkapan Profil ({completeness.completedCount}/{completeness.totalCount})
            </span>
            <strong className="mono text-sm">{completeness.percentage}%</strong>
          </div>
          <div
            className="hatch-bar-track"
            role="progressbar"
            aria-valuenow={completeness.percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Persentase kelengkapan profil"
          >
            <div
              className={`hatch-bar-fill ${completeness.percentage >= 80 ? "is-mint" : "is-hitl"}`}
              style={{ inlineSize: `${completeness.percentage}%` }}
            />
          </div>
          <p className="text-xs muted">
            {completeness.missingLabels.length === 0
              ? "Profil Anda sudah lengkap dan siap dipakai di semua ruang kerja."
              : `Belum dilengkapi: ${completeness.missingLabels.join(", ")}.`}
          </p>
        </div>
      </div>

      {/* Category Sub-Navigation */}
      <div className="row-between">
        <div className="tab-segmented" role="tablist" aria-label="Kategori pengaturan profil">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={section === t.id}
              className="tab-segmented-btn"
              onClick={() => {
                setSection(t.id);
                setErrorMsg(null);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <a
          href="/api/auth/account-export"
          className="btn btn-sm"
          download="afiliops-data-akun.json"
        >
          Unduh Arsip Data Akun
        </a>
      </div>

      {statusMsg && (
        <div className="alert-box alert-safe" role="status">
          <span>{statusMsg}</span>
          <button type="button" className="btn btn-sm" onClick={() => setStatusMsg(null)}>
            Tutup
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="alert-box alert-error" role="alert">
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: Identity, WhatsApp, Bio & Multi-Brand Access */}
      {section === "identity" && (
        <div className="dashboard-split-wide">
          <form className="surface-card stack-md" onSubmit={handleSaveIdentity}>
            <div className="stack-xs">
              <h2>Identitas &amp; Kontak Utama</h2>
              <p className="text-sm muted">
                Informasi ini membantu anggota tim brand dan kreator mengenali serta menghubungi Anda
                dengan mudah.
              </p>
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label htmlFor="prof-fullname" className="field-label">
                  Nama Lengkap
                </label>
                <input
                  id="prof-fullname"
                  type="text"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                />
              </div>

              <div className="field-group">
                <label htmlFor="prof-phone" className="field-label">
                  Nomor WhatsApp / Telepon
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  inputMode="tel"
                  className="input mono"
                  placeholder="Contoh: 081234567890"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="field-group">
              <div className="row-between">
                <label htmlFor="prof-bio" className="field-label">
                  Jabatan / Bio Singkat
                </label>
                <span className="text-xs muted mono">{bio.length} / 320</span>
              </div>
              <textarea
                id="prof-bio"
                className="textarea"
                rows={3}
                maxLength={320}
                placeholder={
                  portalRole === "kreator"
                    ? "Contoh: Kreator Skincare & Lifestyle TikTok Shop, fokus review jujur dan demo produk."
                    : "Contoh: Owner Brand GlowSkin Nusantara · Pengelola kampanye afiliasi Q1."
                }
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label htmlFor="prof-email-ro" className="field-label">
                  Alamat Email Akun
                </label>
                <input
                  id="prof-email-ro"
                  type="email"
                  className="input"
                  value={liveUser.email}
                  disabled
                />
              </div>

              <div className="field-group">
                <label htmlFor="prof-tz" className="field-label">
                  Zona Waktu Tampilan
                </label>
                <select
                  id="prof-tz"
                  className="select"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="row-wrap">
              <button type="submit" className="btn btn-primary" disabled={isSavingIdentity}>
                {isSavingIdentity ? "Menyimpan..." : "Simpan Identitas"}
              </button>
            </div>
          </form>

          <div className="surface-card stack-md">
            <div className="row-between">
              <div>
                <h2>Keanggotaan Ruang Kerja ({liveUser.memberships?.length ?? 0})</h2>
                <p className="text-xs muted">
                  Seluruh brand yang terhubung dengan akun Anda beserta peran masing-masing.
                </p>
              </div>
              <Link href="/onboarding" className="btn btn-sm">
                + Tambah / Gabung Brand
              </Link>
            </div>

            {!liveUser.memberships || liveUser.memberships.length === 0 ? (
              <div className="empty-inline stack-xs">
                <p className="text-sm muted">
                  Akun ini belum terikat ke ruang kerja brand tertentu.
                </p>
                <Link href="/onboarding" className="btn btn-brand btn-sm" style={{ alignSelf: "flex-start" }}>
                  Siapkan atau Gabung Brand
                </Link>
              </div>
            ) : (
              <div className="divider-list">
                {liveUser.memberships.map((m) => (
                  <div key={m.id} className="divider-item row-between">
                    <div className="stack-xs">
                      <div className="row-wrap">
                        <strong>{m.brandName}</strong>
                        <span className="status-chip">{ROLE_META[m.role].label}</span>
                        {liveUser.activeBrand?.id === m.brandId && (
                          <span className="status-chip status-safe">Aktif</span>
                        )}
                      </div>
                      <span className="text-xs muted">
                        Kategori: {m.brandNiche} · Bergabung{" "}
                        {new Date(m.createdAt).toLocaleDateString("id-ID")}
                      </span>
                    </div>
                    <div className="row-wrap">
                      {onSwitchBrand && liveUser.activeBrand?.id !== m.brandId ? (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void onSwitchBrand(m.brandId)}
                        >
                          Buka Brand
                        </button>
                      ) : (
                        <Link href={getDashboardPathForRole(m.role)} className="btn btn-sm">
                          Portal {ROLE_META[m.role].shortLabel}
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="surface-subtle row-between">
              <div className="stack-xs" style={{ minInlineSize: 0 }}>
                <span className="text-xs muted">ID Akun Unik</span>
                <span className="text-xs mono" style={{ overflowWrap: "anywhere" }}>{liveUser.id}</span>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => void copyAccountId()}>
                {copiedUserId ? "Tersalin" : "Salin ID"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Social Media Multi-Platform & Payout Destination + Brand Rates */}
      {section === "socials" && (
        <div className="stack-lg">
          <div className="dashboard-split-wide">
            <form className="surface-card stack-md" onSubmit={handleSaveSocials}>
              <div className="stack-xs">
                <h2>Akun Sosial Media Terhubung</h2>
                <p className="text-sm muted">
                  Pilih satu atau lebih platform aktif Anda. Tautan profil dapat dikunjungi langsung
                  oleh Owner &amp; Admin brand.
                </p>
              </div>

              <SocialAccountsPicker
                idPrefix="settings-social"
                value={socialDrafts}
                onChange={setSocialDrafts}
              />

              {liveUser.socialAccounts && liveUser.socialAccounts.length > 0 && (
                <div className="surface-subtle stack-xs">
                  <span className="text-xs muted" style={{ fontWeight: 600 }}>
                    Tautan Tersimpan Saat Ini
                  </span>
                  <SocialLinksBadges accounts={liveUser.socialAccounts} />
                </div>
              )}

              <div className="row-wrap">
                <button type="submit" className="btn btn-primary" disabled={isSavingSocials}>
                  {isSavingSocials ? "Menyimpan..." : "Simpan Akun Sosial Media"}
                </button>
              </div>
            </form>

            <form className="surface-card stack-md" onSubmit={handleSavePayoutAccount}>
              <div className="stack-xs">
                <h2>Rekening Pencairan Komisi</h2>
                <p className="text-sm muted">
                  Simpan rekening bank atau e-wallet tujuan pencairan agar tim keuangan brand dapat
                  memproses transfer komisi dengan tepat.
                </p>
              </div>

              <div className="tab-segmented tab-segmented-full" role="group" aria-label="Pilih metode pencairan">
                <button
                  type="button"
                  className="tab-segmented-btn"
                  aria-pressed={payoutMethod === "bank"}
                  onClick={() => {
                    setPayoutMethod("bank");
                    if (!(INDONESIA_BANK_PROVIDERS as readonly string[]).includes(payoutProvider)) {
                      setPayoutProvider(INDONESIA_BANK_PROVIDERS[0]);
                    }
                  }}
                >
                  Transfer Bank
                </button>
                <button
                  type="button"
                  className="tab-segmented-btn"
                  aria-pressed={payoutMethod === "ewallet"}
                  onClick={() => {
                    setPayoutMethod("ewallet");
                    if (
                      !(INDONESIA_EWALLET_PROVIDERS as readonly string[]).includes(payoutProvider)
                    ) {
                      setPayoutProvider(INDONESIA_EWALLET_PROVIDERS[0]);
                    }
                  }}
                >
                  E-Wallet
                </button>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="payout-provider" className="field-label">
                    {payoutMethod === "bank" ? "Nama Bank" : "Layanan E-Wallet"}
                  </label>
                  <select
                    id="payout-provider"
                    className="select"
                    value={payoutProvider}
                    onChange={(e) => setPayoutProvider(e.target.value)}
                  >
                    {providerOptions.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="payout-number" className="field-label">
                    {payoutMethod === "bank" ? "Nomor Rekening" : "Nomor HP E-Wallet"}
                  </label>
                  <input
                    id="payout-number"
                    type="text"
                    inputMode="numeric"
                    className="input mono"
                    placeholder={payoutMethod === "bank" ? "Contoh: 1234567890" : "Contoh: 081234567890"}
                    value={payoutNumber}
                    onChange={(e) => setPayoutNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="payout-holder" className="field-label">
                  Nama Pemilik Rekening / Akun
                </label>
                <input
                  id="payout-holder"
                  type="text"
                  className="input"
                  placeholder="Sesuai buku tabungan atau akun e-wallet"
                  value={payoutHolder}
                  onChange={(e) => setPayoutHolder(e.target.value)}
                />
              </div>

              <div className="row-wrap">
                <button type="submit" className="btn btn-brand" disabled={isSavingPayout}>
                  {isSavingPayout ? "Menyimpan..." : "Simpan Rekening Pencairan"}
                </button>
                {liveUser.payoutAccount && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setPayoutNumber("");
                      setPayoutHolder(liveUser.displayName);
                    }}
                  >
                    Kosongkan Input
                  </button>
                )}
              </div>
            </form>
          </div>

          {brandRates.length > 0 && (
            <div className="surface-card stack-md">
              <div>
                <h2>Tarif Fee &amp; Komisi per Brand ({brandRates.length})</h2>
                <p className="text-xs muted">
                  Kesepakatan tarif yang ditetapkan masing-masing brand untuk akun Anda.
                </p>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Brand</th>
                      <th>Handle &amp; Platform</th>
                      <th>Kategori</th>
                      <th className="num">Fee Tetap</th>
                      <th className="num">Komisi Penjualan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {brandRates.map((rate) => (
                      <tr key={rate.brandId}>
                        <td>
                          <strong>{rate.brandName}</strong>
                          <div className="text-xs muted">{rate.brandNiche}</div>
                        </td>
                        <td>
                          <span className="mono">{rate.handle}</span>{" "}
                          <span className="status-chip">{labelPlatform(rate.platform)}</span>
                        </td>
                        <td>{rate.tier}</td>
                        <td className="num mono">{formatRp(rate.defaultBaseFeeIdr)}</td>
                        <td className="num mono">
                          <strong>{(rate.defaultCommissionBps / 100).toFixed(1)}%</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Appearance & Notification Preferences */}
      {section === "preferences" && (
        <div className="dashboard-split-even">
          <div className="surface-card stack-md">
            <div className="stack-xs">
              <h2>Tampilan &amp; Zona Waktu</h2>
              <p className="text-sm muted">
                Atur kenyamanan tema layar serta zona waktu lokal yang digunakan di dashboard.
              </p>
            </div>

            <div className="field-group">
              <span className="field-label">Tema Warna Dashboard</span>
              <div className="filter-bar" role="radiogroup" aria-label="Pilih tema warna">
                {(
                  [
                    { id: "system", label: "Ikuti Perangkat" },
                    { id: "light", label: "Terang" },
                    { id: "dark", label: "Gelap" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={themePref === opt.id}
                    className="filter-pill"
                    onClick={() => applyThemeSetting(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="pref-tz" className="field-label">
                Zona Waktu Laporan &amp; Aktivitas
              </label>
              <select
                id="pref-tz"
                className="select"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <form className="surface-card stack-md" onSubmit={handleSavePreferences}>
            <div className="stack-xs">
              <h2>Preferensi Notifikasi Operasional</h2>
              <p className="text-sm muted">
                Pilih jenis pemberitahuan penting yang relevan dengan peran Anda.
              </p>
            </div>

            <div className="stack-xs">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={notifPrefs.revisionAlerts}
                  onChange={(e) =>
                    setNotifPrefs((p) => ({ ...p, revisionAlerts: e.target.checked }))
                  }
                />
                <span className="text-sm">
                  <strong>Notifikasi Revisi &amp; Audit Video</strong> (status pemeriksaan dan
                  catatan perbaikan per detik)
                </span>
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={notifPrefs.payoutAlerts}
                  onChange={(e) =>
                    setNotifPrefs((p) => ({ ...p, payoutAlerts: e.target.checked }))
                  }
                />
                <span className="text-sm">
                  <strong>Notifikasi Komisi &amp; Pencairan</strong> (rekonsiliasi CSV baru,
                  anomali retur, dan slip komisi cair)
                </span>
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={notifPrefs.applicationAlerts}
                  onChange={(e) =>
                    setNotifPrefs((p) => ({ ...p, applicationAlerts: e.target.checked }))
                  }
                />
                <span className="text-sm">
                  <strong>Notifikasi Undangan &amp; Lamaran Brand</strong> (lamaran kampanye
                  publik baru atau persetujuan bergabung)
                </span>
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={notifPrefs.weeklyDigest}
                  onChange={(e) =>
                    setNotifPrefs((p) => ({ ...p, weeklyDigest: e.target.checked }))
                  }
                />
                <span className="text-sm">
                  <strong>Ringkasan Mingguan</strong> (rekap skor kepatuhan dan penghematan dana)
                </span>
              </label>
            </div>

            <div className="row-wrap">
              <button type="submit" className="btn btn-primary" disabled={isSavingPrefs}>
                {isSavingPrefs ? "Menyimpan..." : "Simpan Preferensi"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: Account Security, Password Change & Session Control */}
      {section === "security" && (
        <div className="dashboard-split-wide">
          <form className="surface-card stack-md" onSubmit={handleChangePassword}>
            <div className="stack-xs">
              <h2>Ubah Kata Sandi Akun</h2>
              <p className="text-sm muted">
                Verifikasi kata sandi saat ini wajib dilakukan sebelum memperbarui kata sandi baru.
              </p>
            </div>

            <div className="field-group">
              <label htmlFor="sec-current-pw" className="field-label">
                Kata Sandi Saat Ini
              </label>
              <div className="password-field-wrap">
                <input
                  id="sec-current-pw"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="current-password"
                  className="input"
                  placeholder="Masukkan kata sandi lama"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPasswords((v) => !v)}
                  aria-label={showPasswords ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPasswords ? "Tutup" : "Lihat"}
                </button>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label htmlFor="sec-new-pw" className="field-label">
                  Kata Sandi Baru (min. 8 karakter)
                </label>
                <input
                  id="sec-new-pw"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  className="input"
                  placeholder="Kombinasi huruf & angka"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sec-confirm-pw" className="field-label">
                  Ulangi Kata Sandi Baru
                </label>
                <input
                  id="sec-confirm-pw"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  className="input"
                  placeholder="Ketik ulang kata sandi baru"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                />
              </div>
            </div>

            {newPassword.length > 0 && (
              <div className="stack-xs">
                <div className="row-between text-xs">
                  <span className="muted">Kekuatan Kata Sandi</span>
                  <strong>{pwStrength.label}</strong>
                </div>
                <div className="hatch-bar-track" aria-hidden="true">
                  <div
                    className={`hatch-bar-fill ${pwStrength.cls}`}
                    style={{ inlineSize: `${pwStrength.score}%` }}
                  />
                </div>
              </div>
            )}

            <div className="row-wrap">
              <button type="submit" className="btn btn-primary" disabled={isChangingPassword}>
                {isChangingPassword ? "Memperbarui..." : "Perbarui Kata Sandi"}
              </button>
            </div>
          </form>

          <div className="stack-md">
            <div className="surface-card stack-sm">
              <h2>Status Keamanan &amp; Sesi</h2>
              <div className="divider-list">
                <div className="divider-item row-between text-sm">
                  <span className="muted">Status Email</span>
                  <span className="status-chip status-safe">
                    {liveUser.emailConfirmedAt ? "Terverifikasi" : "Menunggu Konfirmasi"}
                  </span>
                </div>
                <div className="divider-item row-between text-sm">
                  <span className="muted">Terdaftar Sejak</span>
                  <strong className="mono text-xs">
                    {liveUser.createdAt
                      ? new Date(liveUser.createdAt).toLocaleDateString("id-ID")
                      : "-"}
                  </strong>
                </div>
                <div className="divider-item row-between text-sm">
                  <span className="muted">Login Terakhir</span>
                  <strong className="mono text-xs">
                    {liveUser.lastSignInAt
                      ? new Date(liveUser.lastSignInAt).toLocaleString("id-ID")
                      : "Sesi aktif saat ini"}
                  </strong>
                </div>
                <div className="divider-item row-between text-sm">
                  <span className="muted">Peran Portal Aktif</span>
                  <strong>{ROLE_META[portalRole].label}</strong>
                </div>
              </div>
            </div>

            <div className="surface-card stack-sm">
              <h2>Privasi Data &amp; Kelola Sesi</h2>
              <p className="text-xs muted">
                Sesuai prinsip keterbukaan data (UU PDP), Anda dapat mengunduh salinan lengkap data
                akun atau mengeluarkan semua sesi aktif dari perangkat lain sekaligus.
              </p>
              <div className="row-wrap">
                <a
                  href="/api/auth/account-export"
                  className="btn btn-sm"
                  download="afiliops-data-akun.json"
                >
                  Unduh Salinan Data
                </a>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={isSigningOutAll}
                  onClick={() => void handleSignOutAllDevices()}
                >
                  {isSigningOutAll ? "Mengeluarkan..." : "Keluar Semua Perangkat"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

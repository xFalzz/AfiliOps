"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient, getPublicSupabaseConfig } from "@/lib/supabase/client";
import {
  sanitizeSocialAccounts,
  type SocialAccountDraft,
} from "@/lib/social-platforms";
import { HelpGuideTrigger } from "./HelpGuideModal";
import { SocialAccountsPicker } from "./SocialPlatformUi";

interface AuthPageViewProps {
  readonly mode: "login" | "register";
  readonly initialError?: string | null;
  readonly initialIntent?: "business" | "creator";
}

type RegisterIntent = "business" | "creator";
type BusinessFlow = "create_brand" | "join_invite";

const NICHE_OPTIONS = [
  { value: "skincare", label: "Skincare & Kecantikan" },
  { value: "fnb", label: "Makanan & Minuman Sehat" },
  { value: "fashion", label: "Fashion & Aksesoris Lokal" },
  { value: "kesehatan", label: "Kesehatan & Herbal" },
  { value: "lainnya", label: "Produk UMKM Lainnya" },
] as const;

export function AuthPageView({ mode, initialError, initialIntent }: AuthPageViewProps) {
  const router = useRouter();
  const supaCfg = getPublicSupabaseConfig();

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [registerIntent, setRegisterIntent] = useState<RegisterIntent>(
    initialIntent === "creator" ? "creator" : "business"
  );
  const [businessFlow, setBusinessFlow] = useState<BusinessFlow>("create_brand");
  const [fullName, setFullName] = useState("");
  const [brandName, setBrandName] = useState("");
  const [brandNiche, setBrandNiche] = useState("skincare");
  const [inviteCode, setInviteCode] = useState("");
  const [socialDrafts, setSocialDrafts] = useState<SocialAccountDraft[]>([
    { platform: "tiktok_shop", username: "" },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError ?? null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("color-scheme");
      if (saved === "dark" || saved === "light") {
        const t = window.setTimeout(() => setTheme(saved), 0);
        return () => window.clearTimeout(t);
      }
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const t = window.setTimeout(() => setTheme(prefersDark ? "dark" : "light"), 0);
      return () => window.clearTimeout(t);
    } catch {
      return undefined;
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("color-scheme", next);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", next);
    } catch {
      // Ignore storage access errors in private browsing.
    }
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!supaCfg.isConfigured) {
      setErrorMsg("Layanan autentikasi belum terhubung. Hubungi administrator sistem Anda.");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Koneksi autentikasi belum siap. Muat ulang halaman lalu coba lagi.");
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg("Masukkan alamat email dan kata sandi Anda terlebih dahulu.");
      return;
    }

    if (mode === "register") {
      if (fullName.trim().length < 2) {
        setErrorMsg("Isi nama lengkap Anda minimal 2 karakter.");
        return;
      }
      if (password.length < 6) {
        setErrorMsg("Kata sandi minimal 6 karakter.");
        return;
      }
      if (registerIntent === "business" && businessFlow === "create_brand" && brandName.trim().length < 2) {
        setErrorMsg("Masukkan nama brand UMKM Anda minimal 2 karakter.");
        return;
      }
      if (registerIntent === "business" && businessFlow === "join_invite" && inviteCode.trim().length < 4) {
        setErrorMsg("Masukkan kode undangan brand yang Anda terima dari Owner Brand.");
        return;
      }
      if (registerIntent === "creator") {
        const validSocials = sanitizeSocialAccounts(socialDrafts);
        if (validSocials.length === 0) {
          setErrorMsg("Pilih minimal satu platform sosial media dan isi username kreator Anda (minimal 2 karakter).");
          return;
        }
        const hasBlankSelected = socialDrafts.some(
          (d) => d.username.trim().replace(/^@+/, "").length < 2,
        );
        if (hasBlankSelected) {
          setErrorMsg("Lengkapi username untuk setiap sosial media yang dipilih, atau hapus platform yang belum digunakan.");
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(
            error.message.includes("Invalid login credentials")
              ? "Email atau kata sandi belum cocok. Periksa kembali lalu coba masuk lagi."
              : error.message,
          );
          return;
        }

        const smartRes = await fetch("/api/auth/smart-login", { method: "POST" });
        const smartJson = await smartRes.json();
        if (!smartRes.ok) {
          setErrorMsg(smartJson.message || "Gagal mengenali ruang kerja akun Anda.");
          return;
        }

        router.push(smartJson.redirectTo || "/dashboard");
        router.refresh();
        return;
      }

      const verifiedSocials =
        registerIntent === "creator" ? sanitizeSocialAccounts(socialDrafts) : [];
      const normalizedHandle = verifiedSocials[0]?.handle ?? null;

      const initialProfileRole =
        registerIntent === "business" && businessFlow === "create_brand" ? "owner" : "kreator";

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: fullName.trim(),
            role: initialProfileRole,
            creator_handle: normalizedHandle,
            social_accounts: verifiedSocials,
          },
        },
      });

      if (error) {
        setErrorMsg(
          error.message.toLowerCase().includes("already registered")
            ? "Email ini sudah terdaftar. Silakan masuk melalui tab Masuk."
            : error.message,
        );
        return;
      }

      if (!data.session) {
        setInfoMsg(
          "Akun berhasil dibuat. Periksa kotak masuk email Anda untuk konfirmasi, lalu masuk kembali agar kami arahkan langsung ke ruang kerja Anda.",
        );
        return;
      }

      const onboardingPayload =
        registerIntent === "business" && businessFlow === "create_brand"
          ? {
              mode: "create_brand",
              fullName: fullName.trim(),
              brandName: brandName.trim(),
              niche: brandNiche,
            }
          : registerIntent === "business" && businessFlow === "join_invite"
            ? {
                mode: "join_with_invite",
                fullName: fullName.trim(),
                inviteCode: inviteCode.trim(),
                creatorHandle: normalizedHandle,
              }
            : {
                mode: "register_kreator",
                fullName: fullName.trim(),
                creatorHandle: normalizedHandle ?? `@${cleanEmail.split("@")[0]}`,
                socialAccounts: verifiedSocials,
                inviteCode: inviteCode.trim() || null,
              };

      const onboardRes = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(onboardingPayload),
      });
      const onboardJson = await onboardRes.json();

      if (!onboardRes.ok) {
        setErrorMsg(
          onboardJson.message ||
            "Akun sudah dibuat, tetapi penyiapan ruang kerja gagal. Anda bisa melanjutkannya setelah masuk.",
        );
        return;
      }

      router.push(onboardJson.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const mainSiteUrl = process.env.NEXT_PUBLIC_MAIN_SITE_URL?.trim() || "/";

  return (
    <div className="auth-shell">
      <aside className="auth-aside" aria-label="Ringkasan alur kerja AfiliOps">
        <div className="auth-aside-topbar">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 64 64" fill="none">
                <path d="M27.2 12.5H30.6V25.5L20.2 51H11.2L27.2 12.5Z" fill="currentColor" />
                <path d="M33.4 12.5H36.8L52.8 51H43.8L33.4 25.5V12.5Z" fill="currentColor" />
                <circle cx="32" cy="45.2" r="5" fill="currentColor" />
              </svg>
            </span>
            <span className="brand-name">AfiliOps</span>
            <span className="brand-tag">Multi-Brand</span>
          </div>
          <div className="row-wrap">
            {mainSiteUrl && (
              <a href={mainSiteUrl} className="btn btn-sm">
                Beranda Utama
              </a>
            )}
            <HelpGuideTrigger
              role="auth"
              featureId={mode}
              variant="topbar"
              label={mode === "login" ? "Panduan cara masuk AfiliOps" : "Panduan cara daftar AfiliOps"}
            />
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ubah ke tema terang" : "Ubah ke tema gelap"}
            >
              <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
              <span className="theme-toggle-text">{theme === "dark" ? "Terang" : "Gelap"}</span>
            </button>
          </div>
        </div>

        <div className="stack-lg">
          <div className="stack-sm">
            <h1 className="hero-editorial">
              Kelola afiliasi brand Anda tanpa salah bayar dan tanpa klaim berisiko.
            </h1>
            <p className="text-sm muted" style={{ maxWidth: "48ch" }}>
              Satu akun untuk seluruh alur kerja. Sistem mengenali brand, peran tim, dan ruang kerja
              Anda secara otomatis begitu Anda masuk.
            </p>
          </div>

          <div className="auth-showcase-grid">
            <article className="auth-bento-tile is-mint">
              <span className="auth-bento-kicker">Pemeriksaan Pra-Tayang</span>
              <strong>Audit Draf Video &amp; Naskah</strong>
              <p className="text-sm">
                Deteksi klaim berlebihan dan kelengkapan brief per detik sebelum video dipublikasikan,
                siap dilanjutkan ke Editor Video Luna.
              </p>
            </article>

            <article className="auth-bento-tile">
              <span className="auth-bento-kicker">Isolasi Multi-Brand</span>
              <strong>Ruang Kerja Terpisah per Brand</strong>
              <p className="text-sm muted">
                Data tiap brand terisolasi penuh. Kreator bisa bergabung ke banyak brand lewat kode
                undangan atau kampanye publik.
              </p>
            </article>

            <article className="auth-bento-tile is-obsidian">
              <span className="auth-bento-kicker">Kendali Manusia &amp; Komisi Bersih</span>
              <strong>Keputusan Akhir Tetap di Tangan Owner &amp; Admin</strong>
              <p className="text-sm" style={{ opacity: 0.88 }}>
                Revisi kreator dan pencairan komisi melewati antrean persetujuan resmi, lengkap
                dengan pemisahan otomatis untuk pesanan batal atau retur.
              </p>
            </article>
          </div>
        </div>

        <p className="text-xs muted">
          AfiliOps untuk operasional afiliasi UMKM Indonesia: transparan untuk brand, jelas untuk kreator.
        </p>
      </aside>

      <main id="main-content" className="auth-main">
        <div className={`auth-mobile-header ${mode === "register" ? "is-wide" : ""}`}>
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 64 64" fill="none">
                <path d="M27.2 12.5H30.6V25.5L20.2 51H11.2L27.2 12.5Z" fill="currentColor" />
                <path d="M33.4 12.5H36.8L52.8 51H43.8L33.4 25.5V12.5Z" fill="currentColor" />
                <circle cx="32" cy="45.2" r="5" fill="currentColor" />
              </svg>
            </span>
            <span className="brand-name">AfiliOps</span>
            <span className="brand-tag">Multi-Brand</span>
          </div>
          <div className="auth-mobile-actions">
            {mainSiteUrl && (
              <a href={mainSiteUrl} className="btn btn-sm auth-home-link">
                Beranda Utama
              </a>
            )}
            <HelpGuideTrigger
              role="auth"
              featureId={mode}
              variant="topbar"
              label={mode === "login" ? "Panduan cara masuk AfiliOps" : "Panduan cara daftar AfiliOps"}
            />
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ubah ke tema terang" : "Ubah ke tema gelap"}
            >
              <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
              <span className="theme-toggle-text">{theme === "dark" ? "Terang" : "Gelap"}</span>
            </button>
          </div>
        </div>

        <div className={`auth-card stack-md ${mode === "register" ? "auth-card-wide" : ""}`}>
          <nav className="auth-mode-tabs" aria-label="Pilih mode masuk atau daftar">
            <Link
              href="/login"
              className={`auth-mode-tab ${mode === "login" ? "is-active" : ""}`}
              aria-current={mode === "login" ? "page" : undefined}
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className={`auth-mode-tab ${mode === "register" ? "is-active" : ""}`}
              aria-current={mode === "register" ? "page" : undefined}
            >
              Daftar Baru
            </Link>
          </nav>

          <div className="stack-xs">
            <h2>{mode === "login" ? "Selamat datang kembali" : "Mulai ruang kerja Anda"}</h2>
            <p className="text-sm muted">
              {mode === "login"
                ? "Masukkan email dan kata sandi. Kami arahkan langsung ke dashboard peran & brand Anda."
                : "Pilih tujuan penggunaan Anda. Peran akun akan diatur otomatis sesuai brand atau undangan."}
            </p>
          </div>

          {errorMsg && (
            <div className="alert-box alert-error" role="alert">
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="alert-box alert-safe" role="status">
              <span>{infoMsg}</span>
            </div>
          )}

          <form className={mode === "register" ? "stack-sm" : "stack-md"} onSubmit={handleSubmit} noValidate>
            {mode === "register" && (
              <>
                <div className="stack-xs">
                  <span className="field-label">Anda mendaftar sebagai</span>
                  <div className="intent-card-grid" role="radiogroup" aria-label="Pilih tujuan pendaftaran">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={registerIntent === "business"}
                      className={`intent-card ${registerIntent === "business" ? "is-selected" : ""}`}
                      onClick={() => setRegisterIntent("business")}
                    >
                      <span className="intent-card-title">Kelola Brand / Tim Bisnis</span>
                      <span className="intent-card-desc">
                        Buat brand baru atau gabung sebagai Admin tim.
                      </span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={registerIntent === "creator"}
                      className={`intent-card ${registerIntent === "creator" ? "is-selected" : ""}`}
                      onClick={() => setRegisterIntent("creator")}
                    >
                      <span className="intent-card-title">Kreator &amp; Afiliator</span>
                      <span className="intent-card-desc">
                        Unggah video, lamar kampanye, dan pantau komisi.
                      </span>
                    </button>
                  </div>
                </div>

                {registerIntent === "business" && (
                  <div className="stack-sm">
                    <div className="tab-segmented tab-segmented-full" role="group" aria-label="Cara bergabung tim brand">
                      <button
                        type="button"
                        className="tab-segmented-btn"
                        aria-pressed={businessFlow === "create_brand"}
                        onClick={() => setBusinessFlow("create_brand")}
                      >
                        Buat Brand Baru
                      </button>
                      <button
                        type="button"
                        className="tab-segmented-btn"
                        aria-pressed={businessFlow === "join_invite"}
                        onClick={() => setBusinessFlow("join_invite")}
                      >
                        Pakai Kode Undangan
                      </button>
                    </div>

                    {businessFlow === "create_brand" ? (
                      <div className="form-grid-2">
                        <div className="field-group">
                          <label htmlFor="auth-brand-name" className="field-label">
                            Nama Brand Anda
                          </label>
                          <input
                            id="auth-brand-name"
                            type="text"
                            className="input"
                            placeholder="Contoh: GlowSkin"
                            value={brandName}
                            onChange={(e) => setBrandName(e.target.value)}
                            required
                          />
                        </div>
                        <div className="field-group">
                          <label htmlFor="auth-brand-niche" className="field-label">
                            Kategori Produk
                          </label>
                          <select
                            id="auth-brand-niche"
                            className="select"
                            value={brandNiche}
                            onChange={(e) => setBrandNiche(e.target.value)}
                          >
                            {NICHE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div className="field-group">
                        <label htmlFor="auth-team-code" className="field-label">
                          Kode Undangan Brand
                        </label>
                        <input
                          id="auth-team-code"
                          type="text"
                          className="input mono"
                          placeholder="Contoh: GLOW-ADM-9F2A1B"
                          value={inviteCode}
                          onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                          required
                        />
                        <span className="text-xs muted">
                          Peran Admin atau Kreator ditentukan otomatis dari kode undangan yang dikirim Owner Brand.
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {registerIntent === "creator" && (
                  <div className="stack-sm">
                    <SocialAccountsPicker
                      idPrefix="auth-social"
                      value={socialDrafts}
                      onChange={setSocialDrafts}
                      compact
                    />
                    <div className="field-group">
                      <label htmlFor="auth-creator-invite" className="field-label">
                        Kode Undangan Brand (opsional)
                      </label>
                      <input
                        id="auth-creator-invite"
                        type="text"
                        className="input mono"
                        placeholder="Kosongkan jika belum ada (bisa melamar kampanye publik)"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {mode === "register" ? (
              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="auth-full-name" className="field-label">
                    Nama Lengkap
                  </label>
                  <input
                    id="auth-full-name"
                    type="text"
                    autoComplete="name"
                    className="input"
                    placeholder="Nama lengkap Anda"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="auth-email" className="field-label">
                    Alamat Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    className="input"
                    placeholder="email@perusahaan.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="field-group">
                <label htmlFor="auth-email" className="field-label">
                  Alamat Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="input"
                  placeholder="email@perusahaan.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="field-group">
              <label htmlFor="auth-password" className="field-label">
                Kata Sandi
              </label>
              <div className="password-field-wrap">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  className="input"
                  placeholder={mode === "login" ? "Kata sandi Anda" : "Minimal 6 karakter"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPassword ? "Tutup" : "Lihat"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting}
            >
              {submitting
                ? mode === "login"
                  ? "Mengenali ruang kerja Anda..."
                  : "Menyiapkan akun & ruang kerja..."
                : mode === "login"
                  ? "Masuk ke Ruang Kerja"
                  : registerIntent === "business" && businessFlow === "create_brand"
                    ? "Buat Brand & Mulai"
                    : "Daftar & Masuk Sekarang"}
            </button>
          </form>

          <div className="auth-switch text-sm muted">
            {mode === "login" ? (
              <span>
                Belum punya akun?{" "}
                <Link href="/register">Daftar brand atau kreator baru</Link>
              </span>
            ) : (
              <span>
                Sudah punya akun? <Link href="/login">Masuk di sini</Link>
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { APP_ROLES, ROLE_META, type AppRole } from "@/lib/roles";
import { createSupabaseBrowserClient, getPublicSupabaseConfig } from "@/lib/supabase/client";

interface AuthPageViewProps {
  readonly mode: "login" | "register";
  readonly initialRole?: AppRole;
  readonly initialError?: string | null;
}

const ROLE_HIGHLIGHTS: Record<AppRole, readonly { readonly title: string; readonly desc: string }[]> = {
  owner: [
    {
      title: "Ringkasan Bisnis & Penghematan",
      desc: "Pantau kesehatan kampanye, skor kepatuhan video, dan total komisi yang diselamatkan dari salah bayar.",
    },
    {
      title: "Persetujuan Pencairan & Aturan Brand",
      desc: "Setujui pencairan komisi besar, atur batas otomatis, dan kelola daftar pengecualian kalimat brand.",
    },
    {
      title: "Manajemen Peran Tim",
      desc: "Kelola akses akun Admin, Kreator & Afiliator, dan Developer serta batalkan aksi kapan saja.",
    },
  ],
  admin: [
    {
      title: "Pemeriksaan Video Harian",
      desc: "Periksa draf video kreator terhadap aturan produk dan siapkan panduan revisi per detik.",
    },
    {
      title: "Kelola Daftar Kreator",
      desc: "Daftarkan kreator baru, atur platform utama, fee tetap, dan persentase komisi mereka.",
    },
    {
      title: "Unggah Laporan Penjualan",
      desc: "Proses laporan pesanan marketplace untuk memisahkan pesanan selesai, batal, dan retur.",
    },
  ],
  kreator: [
    {
      title: "Unggah Video & Terima Revisi",
      desc: "Kirim draf video sebelum tayang, lihat skor kepatuhan, dan terima panduan perbaikan per detik.",
    },
    {
      title: "Pantau Komisi Bersih Anda",
      desc: "Cek pesanan selesai, tingkat pengembalian, serta estimasi komisi bersih pribadi Anda secara langsung.",
    },
    {
      title: "Unduh Slip Komisi & Brief Promo",
      desc: "Akses brief kampanye aktif dan unduh rekap slip perhitungan komisi resmi tiap periode.",
    },
  ],
  developer: [
    {
      title: "System & Database Health",
      desc: "Pantau koneksi PostgreSQL, latensi query, status autentikasi, dan saluran Realtime WebSocket.",
    },
    {
      title: "Agent Runs & Tool Call Trace",
      desc: "Inspeksi log eksekusi agen AI, urutan pemanggilan tool, durasi eksekusi, dan payload JSON.",
    },
    {
      title: "Table Metrics & Role Audit",
      desc: "Cek jumlah baris seluruh tabel database, daftar pengguna per role, dan log aktivitas sistem.",
    },
  ],
};

export function AuthPageView({ mode, initialRole, initialError }: AuthPageViewProps) {
  const router = useRouter();
  const supaCfg = getPublicSupabaseConfig();

  const [selectedRole, setSelectedRole] = useState<AppRole>(
    initialRole ?? (mode === "register" ? "kreator" : "owner"),
  );
  const [fullName, setFullName] = useState("");
  const [creatorHandle, setCreatorHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError ?? null);
  const [suggestedRole, setSuggestedRole] = useState<AppRole | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const roleMeta = ROLE_META[selectedRole];
  const highlights = ROLE_HIGHLIGHTS[selectedRole];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuggestedRole(null);
    setInfoMsg(null);

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Layanan masuk sedang tidak tersedia sementara. Silakan coba lagi sebentar.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "register") {
        if (password.length < 8) {
          setErrorMsg("Kata sandi minimal 8 karakter.");
          return;
        }
        if (roleMeta.needsCreatorHandle && creatorHandle.trim().length < 2) {
          setErrorMsg("Masukkan nama akun media sosial Anda (contoh: @namaakun).");
          return;
        }

        const normalizedHandle = creatorHandle.trim()
          ? creatorHandle.trim().startsWith("@")
            ? creatorHandle.trim().toLowerCase()
            : `@${creatorHandle.trim().toLowerCase()}`
          : null;

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim() || email.trim().split("@")[0],
              role: selectedRole,
              creator_handle: normalizedHandle,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          const verifyRes = await fetch("/api/auth/verify-role", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ expectedRole: selectedRole }),
          });
          const verifyJson = await verifyRes.json();
          if (verifyRes.ok && verifyJson.redirectTo) {
            router.push(verifyJson.redirectTo);
            router.refresh();
            return;
          }
        }
        setInfoMsg(
          `Akun ${roleMeta.label} berhasil dibuat. Periksa kotak masuk email Anda untuk tautan konfirmasi, lalu masuk melalui portal ${roleMeta.label}.`,
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMsg(
            error.message === "Invalid login credentials"
              ? "Email atau kata sandi belum cocok. Periksa kembali atau daftar akun terlebih dahulu."
              : error.message,
          );
          return;
        }

        // Strict server-side role session check
        const verifyRes = await fetch("/api/auth/verify-role", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedRole: selectedRole }),
        });
        const verifyJson = await verifyRes.json();

        if (!verifyRes.ok) {
          await supabase.auth.signOut();
          setErrorMsg(verifyJson.message || "Peran akun tidak cocok dengan portal masuk ini.");
          if (verifyJson.actualRole && APP_ROLES.includes(verifyJson.actualRole)) {
            setSuggestedRole(verifyJson.actualRole as AppRole);
          }
          return;
        }

        router.push(verifyJson.redirectTo || roleMeta.dashboardPath);
        router.refresh();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal terhubung ke server. Periksa koneksi internet Anda.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-aside" aria-label={`Informasi ${roleMeta.loginTitle}`}>
        <div className="stack-lg">
          <div className="row-between">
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
              <span className="brand-name">AfiliOps</span>
            </div>
            <span className="status-chip status-safe">{roleMeta.label}</span>
          </div>

          <div className="stack-sm">
            <h1>{roleMeta.loginTitle}</h1>
            <p className="muted">{roleMeta.loginDescription}</p>
          </div>

          <dl className="auth-pillars">
            {highlights.map((item) => (
              <div key={item.title} className="auth-pillar">
                <dt>{item.title}</dt>
                <dd>{item.desc}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="text-xs muted">
          Setiap peran memiliki sesi masuk dan ruang kerja terpisah sesuai kewenangannya.
        </p>
      </aside>

      <main id="main-content" className="auth-main">
        <div className="auth-card auth-card-wide stack-md">
          <div className="stack-sm">
            <h2>
              {mode === "login"
                ? `Masuk sebagai ${roleMeta.label}`
                : `Daftar Akun ${roleMeta.label}`}
            </h2>
            <p className="text-sm muted">
              Pilih peran Anda terlebih dahulu. Sesi masuk hanya berlaku untuk portal peran yang
              sesuai dengan akun Anda.
            </p>
          </div>

          {/* 5-Role Selector Tabs */}
          <div className="role-selector-grid" role="radiogroup" aria-label="Pilih peran akun">
            {APP_ROLES.map((roleId) => {
              const meta = ROLE_META[roleId];
              const isSelected = selectedRole === roleId;
              return (
                <button
                  key={roleId}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`role-pill ${isSelected ? "is-selected" : ""}`}
                  onClick={() => {
                    setSelectedRole(roleId);
                    setErrorMsg(null);
                    setSuggestedRole(null);
                  }}
                >
                  <span className="role-pill-name">{meta.shortLabel}</span>
                  <span className="role-pill-hint">{meta.accentHint}</span>
                </button>
              );
            })}
          </div>

          {!supaCfg.isConfigured && (
            <div className="alert-box alert-error" role="alert">
              <span>
                Layanan masuk sedang dalam penyiapan. Muat ulang halaman ini setelah pengaturan
                selesai.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="alert-box alert-error" role="alert">
              <div className="stack-xs">
                <span>{errorMsg}</span>
                {suggestedRole && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setSelectedRole(suggestedRole);
                      setErrorMsg(null);
                      setSuggestedRole(null);
                    }}
                  >
                    Pindah ke Portal {ROLE_META[suggestedRole].label}
                  </button>
                )}
              </div>
            </div>
          )}

          {infoMsg && (
            <div className="alert-box alert-safe" role="status">
              <span>{infoMsg}</span>
            </div>
          )}

          <form className="stack-md" onSubmit={handleSubmit}>
            {mode === "register" && (
              <div className="field-group">
                <label htmlFor="auth-fullname" className="field-label">
                  Nama Lengkap {selectedRole === "owner" ? "atau Nama Brand" : ""}
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  className="input"
                  autoComplete="name"
                  placeholder="Nama lengkap Anda"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            )}

            {mode === "register" && roleMeta.needsCreatorHandle && (
              <div className="field-group">
                <label htmlFor="auth-handle" className="field-label">
                  Akun Media Sosial / Affiliate Handle
                </label>
                <input
                  id="auth-handle"
                  type="text"
                  className="input"
                  placeholder="@namaakun"
                  value={creatorHandle}
                  onChange={(e) => setCreatorHandle(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="field-group">
              <label htmlFor="auth-email" className="field-label">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                className="input"
                autoComplete="email"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <div className="row-between">
                <label htmlFor="auth-password" className="field-label">
                  Kata Sandi
                </label>
                <button
                  type="button"
                  className="btn-link text-xs"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? "Sembunyikan" : "Tampilkan"}
                </button>
              </div>
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                className="input"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "register" ? "Minimal 8 karakter" : "Masukkan kata sandi"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={mode === "register" ? 8 : 1}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-brand btn-block"
              disabled={isSubmitting || !supaCfg.isConfigured}
            >
              {isSubmitting
                ? mode === "login"
                  ? `Memverifikasi sesi ${roleMeta.shortLabel}...`
                  : `Mendaftarkan akun ${roleMeta.shortLabel}...`
                : mode === "login"
                  ? `Masuk sebagai ${roleMeta.label}`
                  : `Buat Akun ${roleMeta.label}`}
            </button>
          </form>

          <div className="auth-switch text-sm muted">
            {mode === "login" ? (
              <>
                Belum punya akun {roleMeta.label}?{" "}
                <Link href={`/register?role=${selectedRole}`}>Daftar di sini</Link>
              </>
            ) : (
              <>
                Sudah punya akun?{" "}
                <Link href={`/login?role=${selectedRole}`}>Masuk di sini</Link>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

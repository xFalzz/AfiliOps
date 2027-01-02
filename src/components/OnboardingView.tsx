"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AuthenticatedActor } from "@/lib/supabase/server";
import {
  sanitizeSocialAccounts,
  type SocialAccountDraft,
} from "@/lib/social-platforms";
import { HelpGuideTrigger } from "./HelpGuideModal";
import { SocialAccountsPicker } from "./SocialPlatformUi";

interface OnboardingViewProps {
  readonly user: AuthenticatedActor;
}

type OnboardingChoice = "create_brand" | "join_with_invite" | "register_kreator";

export function OnboardingView({ user }: OnboardingViewProps) {
  const router = useRouter();
  const [choice, setChoice] = useState<OnboardingChoice>("create_brand");
  const [brandName, setBrandName] = useState("");
  const [niche, setNiche] = useState("skincare");
  const [inviteCode, setInviteCode] = useState("");
  const [socialDrafts, setSocialDrafts] = useState<SocialAccountDraft[]>(() => {
    if (user.socialAccounts && user.socialAccounts.length > 0) {
      return user.socialAccounts.map((s) => ({ platform: s.platform, username: s.username }));
    }
    return [
      {
        platform: "tiktok_shop",
        username: user.creatorHandle ? user.creatorHandle.replace(/^@+/, "") : "",
      },
    ];
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");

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

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("color-scheme", next);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", next);
    } catch {
      // Ignore storage access errors in private browsing.
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const cleanSocials = sanitizeSocialAccounts(socialDrafts);
      if (choice === "register_kreator" && cleanSocials.length === 0) {
        setErrorMsg("Pilih minimal satu platform sosial media dan isi username Anda.");
        setSubmitting(false);
        return;
      }

      const payload =
        choice === "create_brand"
          ? { mode: "create_brand", brandName: brandName.trim(), niche }
          : choice === "join_with_invite"
            ? {
                mode: "join_with_invite",
                inviteCode: inviteCode.trim(),
                creatorHandle: cleanSocials[0]?.handle ?? null,
                socialAccounts: cleanSocials,
              }
            : {
                mode: "register_kreator",
                creatorHandle: cleanSocials[0]?.handle ?? "",
                socialAccounts: cleanSocials,
                inviteCode: inviteCode.trim() || null,
              };

      const res = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.message || "Gagal menyelesaikan penyiapan ruang kerja.");
        return;
      }

      router.push(json.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Gagal menghubungi server. Coba lagi beberapa saat.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <main id="main-content" className="auth-main onboarding-main" style={{ minBlockSize: "100dvh", border: 0 }}>
      <div className="auth-card auth-card-wide stack-md">
        <div className="row-between">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
                <path d="M27.2 12.5H30.6V25.5L20.2 51H11.2L27.2 12.5Z" fill="currentColor" />
                <path d="M33.4 12.5H36.8L52.8 51H43.8L33.4 25.5V12.5Z" fill="currentColor" />
                <circle cx="32" cy="45.2" r="5" fill="currentColor" />
              </svg>
            </span>
            <span className="brand-name">AfiliOps</span>
          </div>
          <div className="row-wrap">
            <HelpGuideTrigger
              role="onboarding"
              featureId="setup"
              variant="topbar"
              label="Panduan cara memilih jalur ruang kerja"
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
            <button type="button" className="btn btn-sm" onClick={handleLogout}>
              Keluar
            </button>
          </div>
        </div>

        <div className="stack-xs">
          <h1 className="hero-editorial" style={{ fontSize: "clamp(1.35rem, 1.15rem + 0.7vw, 1.75rem)" }}>
            Halo {user.displayName}, siapkan ruang kerja Anda
          </h1>
          <p className="text-sm muted">
            Akun Anda ({user.email}) belum terhubung dengan brand mana pun. Pilih langkah awal di bawah ini.
          </p>
        </div>

        {errorMsg && (
          <div className="alert-box alert-error" role="alert">
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="tab-segmented tab-segmented-3" role="group" aria-label="Pilih cara memulai">
          <button
            type="button"
            className="tab-segmented-btn"
            aria-pressed={choice === "create_brand"}
            onClick={() => setChoice("create_brand")}
          >
            Buat Brand Baru
          </button>
          <button
            type="button"
            className="tab-segmented-btn"
            aria-pressed={choice === "join_with_invite"}
            onClick={() => setChoice("join_with_invite")}
          >
            Pakai Kode Undangan
          </button>
          <button
            type="button"
            className="tab-segmented-btn"
            aria-pressed={choice === "register_kreator"}
            onClick={() => setChoice("register_kreator")}
          >
            Masuk sebagai Kreator
          </button>
        </div>

        <form className="stack-md" onSubmit={handleSubmit}>
          {choice === "create_brand" && (
            <div className="form-grid-2">
              <div className="field-group">
                <label htmlFor="onb-brand-name" className="field-label">
                  Nama Brand UMKM
                </label>
                <input
                  id="onb-brand-name"
                  type="text"
                  className="input"
                  placeholder="Contoh: GlowSkin Indonesia"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label htmlFor="onb-niche" className="field-label">
                  Kategori Utama
                </label>
                <select
                  id="onb-niche"
                  className="select"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                >
                  <option value="skincare">Skincare & Kecantikan</option>
                  <option value="fnb">Makanan & Minuman Sehat</option>
                  <option value="fashion">Fashion & Aksesoris Lokal</option>
                  <option value="kesehatan">Kesehatan & Herbal</option>
                  <option value="lainnya">Produk UMKM Lainnya</option>
                </select>
              </div>
            </div>
          )}

          {choice === "join_with_invite" && (
            <div className="stack-sm">
              <div className="field-group">
                <label htmlFor="onb-invite" className="field-label">
                  Kode Undangan Brand
                </label>
                <input
                  id="onb-invite"
                  type="text"
                  className="input mono"
                  placeholder="Contoh: GLOW-ADM-9F2A1B"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
              <SocialAccountsPicker
                idPrefix="onb-invite-social"
                value={socialDrafts}
                onChange={setSocialDrafts}
                compact
                label="Sosial Media (isi jika diundang sebagai Kreator)"
              />
            </div>
          )}

          {choice === "register_kreator" && (
            <div className="stack-sm">
              <SocialAccountsPicker
                idPrefix="onb-kreator-social"
                value={socialDrafts}
                onChange={setSocialDrafts}
                compact
              />
              <div className="field-group">
                <label htmlFor="onb-kreator-invite" className="field-label">
                  Kode Undangan Brand (opsional)
                </label>
                <input
                  id="onb-kreator-invite"
                  type="text"
                  className="input mono"
                  placeholder="Kosongkan untuk jelajah kampanye publik"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                />
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? "Menyimpan..." : "Lanjutkan ke Dashboard"}
          </button>
        </form>
      </div>
    </main>
  );
}

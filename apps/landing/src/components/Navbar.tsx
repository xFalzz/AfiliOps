"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { DASHBOARD_LOGIN_URL, DASHBOARD_REGISTER_URL } from "@/lib/config";

const NAV_ITEMS = [
  { href: "#perbandingan", label: "Perbandingan" },
  { href: "#simulator", label: "Simulator" },
  { href: "#alur-kerja", label: "Alur Kerja" },
  { href: "#portal", label: "Portal" },
  { href: "#keamanan", label: "Keamanan" },
  { href: "#faq", label: "FAQ" },
] as const;

type ThemeMode = "light" | "dark";

const themeListeners = new Set<() => void>();

function readCurrentTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const attr = document.documentElement.dataset.theme;
  if (attr === "dark" || attr === "light") return attr;
  try {
    const saved = localStorage.getItem("color-scheme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Ignore storage access errors.
  }
  const metaContent = document
    .querySelector('meta[name="color-scheme"]')
    ?.getAttribute("content");
  if (metaContent === "dark" || metaContent === "light") return metaContent;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeTheme(callback: () => void): () => void {
  themeListeners.add(callback);
  const media =
    typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const handleChange = () => callback();
  media?.addEventListener("change", handleChange);
  window.addEventListener("storage", handleChange);
  return () => {
    themeListeners.delete(callback);
    media?.removeEventListener("change", handleChange);
    window.removeEventListener("storage", handleChange);
  };
}

function applyTheme(next: ThemeMode) {
  try {
    localStorage.setItem("color-scheme", next);
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", next);
  document.documentElement.dataset.theme = next;
  for (const listener of themeListeners) {
    listener();
  }
}

export function BrandMarkIcon() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 17L10 7l4 6 3-4 3 8H4z" />
      </svg>
    </span>
  );
}

export function Navbar() {
  const theme = useSyncExternalStore<ThemeMode>(
    subscribeTheme,
    readCurrentTheme,
    () => "light"
  );
  const [menuOpen, setMenuOpen] = useState(false);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    applyTheme(next);
  }, [theme]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <header className="site-header">
      <nav className="nav-shell" aria-label="Navigasi utama AfiliOps">
        <a href="#top" className="brand-lockup">
          <BrandMarkIcon />
          <span className="brand-name">AfiliOps</span>
          <span className="brand-tag">Multi-Brand</span>
        </a>

        <ul className="nav-links">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <a href={item.href}>{item.label}</a>
            </li>
          ))}
        </ul>

        <div className="nav-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Ubah ke tema terang" : "Ubah ke tema gelap"}
          >
            <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
            <span className="theme-toggle-text">
              {theme === "dark" ? "Terang" : "Gelap"}
            </span>
          </button>

          <a
            href={DASHBOARD_LOGIN_URL}
            className="btn btn-sm btn-desktop-only"
            data-cta="nav-login"
          >
            Masuk
          </a>
          <a
            href={DASHBOARD_REGISTER_URL}
            className="btn btn-sm btn-obsidian btn-desktop-only"
            data-cta="nav-register"
          >
            Daftar Akun
          </a>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              {menuOpen ? (
                <>
                  <path d="M6 6l12 12" />
                  <path d="M18 6L6 18" />
                </>
              ) : (
                <>
                  <path d="M4 7h16" />
                  <path d="M4 12h16" />
                  <path d="M4 17h16" />
                </>
              )}
            </svg>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div id="mobile-nav-drawer" className="mobile-drawer" role="region" aria-label="Menu navigasi mobile">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <div className="mobile-drawer-actions">
            <a
              href={DASHBOARD_LOGIN_URL}
              className="btn"
              data-cta="nav-mobile-login"
              onClick={() => setMenuOpen(false)}
            >
              Masuk ke Dashboard
            </a>
            <a
              href={DASHBOARD_REGISTER_URL}
              className="btn btn-obsidian"
              data-cta="nav-mobile-register"
              onClick={() => setMenuOpen(false)}
            >
              Daftar Brand / Kreator
            </a>
          </div>
        </div>
      )}
    </header>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DASHBOARD_LOGIN_URL, DASHBOARD_REGISTER_URL } from "@/lib/config";
import { AfiliOpsMark, ElasticButton, KineticLink } from "./PremotioPrimitives";

interface NavbarProps {
  readonly currentPath?: "/" | "/arsitektur" | "/privasi";
}

interface NavItem {
  readonly label: string;
  readonly href: string;
  /** Exact normalized scroll target inside `.story` (0..1) when navigating on `/` */
  readonly storyProgress?: number;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: "Fitur", href: "/#library", storyProgress: 0.145 },
  { label: "Cara Kerja", href: "/#how-it-works", storyProgress: 0.51 },
  { label: "Asisten AI", href: "/#mcp", storyProgress: 0.76 },
  { label: "Untuk Siapa", href: "/#pricing" },
  { label: "Keamanan", href: "/arsitektur" },
];

export function scrollToStoryTarget(href: string, storyProgress?: number) {
  if (typeof storyProgress === "number") {
    const story = document.querySelector<HTMLElement>(".story");
    if (story) {
      const top = story.offsetTop;
      const scrollable = Math.max(1, story.offsetHeight - window.innerHeight);
      const targetY = top + scrollable * storyProgress;
      window.scrollTo({ top: targetY, behavior: "smooth" });
      return true;
    }
  }
  const hashIdx = href.indexOf("#");
  if (hashIdx >= 0) {
    const id = href.slice(hashIdx + 1);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      return true;
    }
  }
  return false;
}

export function Navbar({ currentPath = "/" }: NavbarProps) {
  const [visible, setVisible] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastYRef = useRef(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (currentPath !== "/") {
      return;
    }

    let footerTop = Number.POSITIVE_INFINITY;
    const syncFooterTop = () => {
      const footer = document.querySelector<HTMLElement>(".app-footer");
      footerTop = footer ? footer.offsetTop - 160 : Number.POSITIVE_INFINITY;
    };
    syncFooterTop();

    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const delta = y - lastYRef.current;
      const inFooterOrHandoff = y >= footerTop;

      if (y < 140 || menuOpen) {
        setVisible((v) => (v ? v : true));
      } else if (inFooterOrHandoff) {
        if (delta < -14) setVisible((v) => (v ? v : true));
        else if (delta > 4) setVisible((v) => (v ? false : v));
      } else if (delta > 6) {
        setVisible((v) => (v ? false : v));
      } else if (delta < -6) {
        setVisible((v) => (v ? v : true));
      }
      lastYRef.current = y;
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", syncFooterTop, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", syncFooterTop);
    };
  }, [currentPath, menuOpen]);

  const navVisible = currentPath !== "/" || visible || menuOpen;

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const handleNavClick = (item: NavItem, e: React.MouseEvent<HTMLElement>) => {
    if (currentPath === "/" && item.href.startsWith("/#")) {
      const handled = scrollToStoryTarget(item.href, item.storyProgress);
      if (handled) {
        e.preventDefault();
        setMenuOpen(false);
      }
    } else {
      setMenuOpen(false);
    }
  };

  return (
    <header className={`app-nav ${navVisible ? "app-nav--active" : ""}`}>
      {menuOpen ? (
        <div
          className="app-menu__scrim"
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <div className="app-nav__bar">
        <Link
          href="/"
          className="app-nav__logo"
          aria-label="AfiliOps, beranda"
          onClick={(e) => {
            if (currentPath === "/") {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
              setMenuOpen(false);
            }
          }}
        >
          <span className="app-nav__lockup">
            <AfiliOpsMark size={22} />
            <span>afiliops</span>
          </span>
          <span className="app-nav__mark-only">
            <AfiliOpsMark size={30} />
          </span>
        </Link>

        <nav className="app-nav__links" aria-label="Navigasi bagian">
          {NAV_ITEMS.map((item) => (
            <KineticLink
              key={item.label}
              label={item.label}
              href={item.href}
              className="app-nav__link"
              onClick={(e) => handleNavClick(item, e)}
            />
          ))}
        </nav>

        <div className="app-nav__right">
          <KineticLink
            label="Masuk"
            href={DASHBOARD_LOGIN_URL}
            className="app-nav__sign-in"
          />
          <ElasticButton
            label="Buka AfiliOps"
            href={currentPath === "/" ? "#simulator" : DASHBOARD_REGISTER_URL}
            variant="primary"
            size="m"
            dataCta="nav-open-afiliops"
            onClick={(e) => {
              if (currentPath === "/") {
                const el = document.getElementById("simulator");
                if (el && el.offsetParent !== null) {
                  e.preventDefault();
                  el.scrollIntoView({ behavior: "smooth", block: "start" });
                } else {
                  e.preventDefault();
                  window.location.href = DASHBOARD_REGISTER_URL;
                }
              }
            }}
          />
          <button
            ref={triggerRef}
            type="button"
            className={`app-nav__menu-button ${menuOpen ? "is-open" : ""}`}
            aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-panel"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="app-menu-button__bars" aria-hidden="true">
              <span className="app-menu-button__bar" />
              <span className="app-menu-button__bar" />
            </span>
            <span className="app-menu-button__label">{menuOpen ? "Tutup" : "Menu"}</span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div id="mobile-nav-panel" className="app-menu__panel" role="dialog" aria-label="Menu navigasi">
          <nav className="app-menu__links" aria-label="Navigasi mobile">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="app-menu__link"
                onClick={(e) => handleNavClick(item, e)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <hr className="app-menu__rule" />
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
            <ElasticButton label="Masuk Dashboard" href={DASHBOARD_LOGIN_URL} variant="secondary" size="m" />
            <ElasticButton label="Daftar Gratis" href={DASHBOARD_REGISTER_URL} variant="primary" size="m" />
          </div>
        </div>
      ) : null}
    </header>
  );
}

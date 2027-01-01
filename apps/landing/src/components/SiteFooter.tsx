"use client";

import { buildDashboardRegisterUrl, DASHBOARD_LOGIN_URL } from "@/lib/config";
import { CONTACT_HREF, CONTACT_LABEL } from "@/lib/site-metadata";
import { scrollToStoryTarget } from "./Navbar";
import { KineticLink, LogoCarouselCanvas } from "./PremotioPrimitives";

interface SiteFooterProps {
  readonly showScrollHint?: boolean;
}

export function SiteFooter({ showScrollHint = false }: SiteFooterProps) {
  const handleStoryNav = (href: string, progress?: number) => (e: React.MouseEvent<HTMLElement>) => {
    if (window.location.pathname === "/") {
      const handled = scrollToStoryTarget(href, progress);
      if (handled) e.preventDefault();
    }
  };

  return (
    <footer className="app-footer">
      <div className="app-footer__top">
        <div className="app-footer__brand">
          <p className="app-footer__line">
            Audit siap
            <br />
            sebelum tayang
          </p>
          <KineticLink
            label={CONTACT_LABEL}
            href={CONTACT_HREF}
            variant="line"
            external={CONTACT_HREF.startsWith("http")}
            className="app-footer__mail"
          />
        </div>

        <nav className="app-footer__links" aria-label="Tautan footer">
          <div className="app-footer__column">
            <span className="app-footer__title">Produk</span>
            <KineticLink
              label="Fitur"
              href="/#library"
              className="app-footer__link"
              onClick={handleStoryNav("/#library", 0.145)}
            />
            <KineticLink
              label="Cara Kerja"
              href="/#how-it-works"
              className="app-footer__link"
              onClick={handleStoryNav("/#how-it-works", 0.51)}
            />
            <KineticLink
              label="Asisten AI"
              href="/#mcp"
              className="app-footer__link"
              onClick={handleStoryNav("/#mcp", 0.76)}
            />
            <KineticLink
              label="Untuk Siapa"
              href="/#pricing"
              className="app-footer__link"
              onClick={handleStoryNav("/#pricing")}
            />
            <KineticLink label="Keamanan Data" href="/arsitektur" className="app-footer__link" />
          </div>

          <div className="app-footer__column">
            <span className="app-footer__title">Akses</span>
            <KineticLink label="Masuk Dasbor" href={DASHBOARD_LOGIN_URL} external className="app-footer__link" />
            <KineticLink
              label="Daftar Brand"
              href={buildDashboardRegisterUrl("business")}
              external
              className="app-footer__link"
            />
            <KineticLink
              label="Daftar Kreator"
              href={buildDashboardRegisterUrl("creator")}
              external
              className="app-footer__link"
            />
            <KineticLink
              label="Coba Simulator"
              href="/simulator"
              className="app-footer__link"
            />
          </div>

          <div className="app-footer__column">
            <span className="app-footer__title">Privasi</span>
            <KineticLink label="Kebijakan Privasi" href="/privasi" className="app-footer__link" />
            <KineticLink label="Jaminan Keamanan" href="/arsitektur" className="app-footer__link" />
            <KineticLink
              label="Pengaturan Tampilan"
              className="app-footer__link"
              onClick={() => {
                window.dispatchEvent(new Event("afiliops:open-preferences"));
              }}
            />
          </div>
        </nav>
      </div>

      <div className="app-footer__sign">
        <div className="app-footer__lockup">
          <div className="app-footer__mark" aria-hidden="true">
            <LogoCarouselCanvas />
          </div>

          {/* Crisp Monumental Full-Width Vector Wordmark (exact 72.55% Premotio ratio, zero descender clip) */}
          <svg
            className="app-footer__wordmark"
            viewBox="0 0 540 198"
            fill="none"
            preserveAspectRatio="xMidYMid meet"
            aria-label="AfiliOps"
          >
            <text
              x="2"
              y="154"
              textLength="536"
              lengthAdjust="spacingAndGlyphs"
              fill="#ffffff"
              fontFamily="var(--font-sans)"
              fontWeight="600"
              fontSize="158"
              letterSpacing="-4"
            >
              AfiliOps
            </text>
          </svg>
        </div>

        <div className="app-footer__bottom">
          <span className="app-footer__small">&copy; 2026 AfiliOps</span>
          {showScrollHint ? (
            <span className="app-footer__hint">Terus gulir untuk membuka AfiliOps &darr;</span>
          ) : null}
          <span className="app-footer__credit">Untuk Brand &amp; Kreator UMKM Indonesia</span>
        </div>
      </div>
    </footer>
  );
}

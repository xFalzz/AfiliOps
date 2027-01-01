import type { Metadata } from "next";
import Link from "next/link";
import { BrandMarkIcon } from "@/components/Navbar";
import { DASHBOARD_LOGIN_URL } from "@/lib/config";
import { CONTACT_HREF, CONTACT_LABEL, OG_IMAGE_ALT, SITE_NAME } from "@/lib/site-metadata";

const PAGE_TITLE = "Kebijakan Privasi | AfiliOps";
const PAGE_DESCRIPTION =
  "Data apa yang disimpan halaman AfiliOps, bagaimana simulator berjalan di browser Anda, dan batas tanggung jawab hasil audit.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: "/privasi",
  },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: "/privasi",
    siteName: SITE_NAME,
    type: "website",
    locale: "id_ID",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: OG_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

export default function PrivasiPage() {
  return (
    <>
      <header className="site-header">
        <nav className="nav-shell" aria-label="Navigasi kebijakan privasi AfiliOps">
          <Link href="/" className="brand-lockup">
            <BrandMarkIcon />
            <span className="brand-name">AfiliOps</span>
            <span className="brand-tag">Multi-Brand</span>
          </Link>

          <div className="nav-actions">
            <Link href="/" className="btn btn-sm">
              Kembali ke Beranda
            </Link>
            <a
              href={DASHBOARD_LOGIN_URL}
              className="btn btn-sm btn-obsidian"
              data-cta="privasi-login"
            >
              Masuk ke Dashboard
            </a>
          </div>
        </nav>
      </header>

      <main id="main-content">
        <section className="section">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">Privasi &amp; Transparansi</span>
              <h1 className="section-title">Kebijakan Privasi</h1>
              <p className="section-lead">
                Ringkasan jujur mengenai batas pemrosesan data pada landing page publik
                AfiliOps, penyimpanan lokal browser, isolasi data aplikasi dashboard, serta
                penafian kepatuhan.
              </p>
            </div>

            <div className="surface-panel privasi-panel">
              <ol className="privasi-list">
                <li>
                  <strong>Ruang lingkup landing page publik:</strong> Seluruh simulator
                  interaktif Fase A (audit draf video) dan Fase B (kalkulator komisi) pada
                  situs ini berjalan sepenuhnya di browser Anda menggunakan skenario contoh. Halaman ini tidak
                  mengunggah file video, CSV, maupun data pribadi Anda ke server mana pun.
                </li>
                <li>
                  <strong>Penyimpanan lokal browser:</strong> Landing page ini hanya
                  menyimpan preferensi tema tampilan terang atau gelap pada kunci{" "}
                  <code className="mono">localStorage</code> bernama{" "}
                  <code className="mono">color-scheme</code>. Tidak ada cookie pelacakan
                  pihak ketiga maupun skrip analitik eksternal yang dipasang pada halaman
                  publik ini.
                </li>
                <li>
                  <strong>Aplikasi Dashboard terpisah &amp; tata kelola data:</strong> Pada
                  aplikasi dashboard operasional AfiliOps yang terpisah di balik autentikasi,
                  isolasi data antar-brand diterapkan pada lapisan basis data dengan
                  PostgreSQL Row-Level Security (RLS) dan dukungan ekspor data akun dalam
                  format JSON sesuai prinsip perlindungan data pribadi (UU PDP).
                </li>
                <li>
                  <strong>Penafian Kepatuhan &amp; Local Media Companion:</strong> AfiliOps
                  berperan sebagai pre-screening compliance copilot berbasis Brand Rulebook
                  internal dan memori pengecualian brand, bukan putusan hukum regulator.
                  Keputusan akhir penayangan konten dan pencairan dana komisi tetap berada
                  di tangan Owner atau Admin Brand. Fitur pemotongan video (AI Clipper) dan
                  penyuntingan lokal (Video Studio) pada mode lokal terintegrasi dengan{" "}
                  <a
                    href="https://github.com/miqdadbadjuber/luna"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Luna
                  </a>{" "}
                  (berlisensi AGPL-3.0-or-later) sebagai companion engine terpisah yang
                  berjalan di komputer pengguna.
                </li>
                <li>
                  <strong>Kontak:</strong> Untuk pertanyaan mengenai privasi, pengelolaan
                  data, atau evaluasi proyek AfiliOps, silakan hubungi{" "}
                  <a href={CONTACT_HREF}>{CONTACT_LABEL}</a>.
                </li>
              </ol>

              <div className="action-stack">
                <Link href="/" className="btn btn-obsidian">
                  Kembali ke Beranda
                </Link>
                <a
                  href={DASHBOARD_LOGIN_URL}
                  className="btn"
                  data-cta="privasi-login"
                >
                  Masuk ke Dashboard
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-meta">
            <Link href="/" className="brand-lockup" style={{ alignSelf: "flex-start" }}>
              <BrandMarkIcon />
              <span className="brand-name">AfiliOps</span>
            </Link>
            <p className="muted">
              Dikembangkan untuk Tech League 2026/2027, GDGoC IPB University.
            </p>
          </div>

          <div className="footer-links-col">
            <h3>Navigasi &amp; Portal</h3>
            <Link href="/">Beranda</Link>
            <Link href="/#perbandingan">Perbandingan Alur Kerja</Link>
            <Link href="/#simulator">Simulator Interaktif</Link>
            <Link href="/privasi">Kebijakan Privasi</Link>
            <a href={CONTACT_HREF}>Kontak</a>
            <a href={DASHBOARD_LOGIN_URL} data-cta="privasi-login">
              Masuk ke Dashboard
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}

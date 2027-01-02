import type { Metadata } from "next";
import { ConsentPill } from "@/components/ConsentPill";
import { Navbar } from "@/components/Navbar";
import { ElasticButton } from "@/components/PremotioPrimitives";
import { ScrollTickRuler } from "@/components/ScrollTickRuler";
import { SiteFooter } from "@/components/SiteFooter";
import { DASHBOARD_LOGIN_URL, DASHBOARD_REGISTER_URL } from "@/lib/config";
import { PHASE_A_SCENARIO, SECURITY_INVARIANTS } from "@/lib/landing-data";
import { OG_IMAGE_ALT, SITE_NAME } from "@/lib/site-metadata";

const PAGE_TITLE = "Keamanan Data & Cara Kerja | AfiliOps";
const PAGE_DESCRIPTION =
  "Bagaimana AfiliOps menjaga data setiap brand UMKM tetap terpisah, memastikan komisi dihitung tanpa selisih, dan menahan setiap keputusan penting sampai Anda setujui.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: "/arsitektur",
  },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: "/arsitektur",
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

const SYSTEM_PILLARS = [
  {
    layer: "1 · Dasbor Kerja Per Peran",
    focus: "Owner, Admin, dan Kreator",
    responsibility:
      "Setiap orang langsung masuk ke tampilan yang sesuai perannya. Data diperbarui otomatis tanpa perlu muat ulang halaman.",
  },
  {
    layer: "2 · Pemeriksa Video & Komisi",
    focus: "Cek Detik Video & Hitung Rupiah",
    responsibility:
      "Memeriksa klaim ucapan dan teks layar sesuai aturan brand, menyusun panduan edit ringan, lalu menghitung komisi bersih dari laporan penjualan toko.",
  },
  {
    layer: "3 · Penyimpanan Terpisah per Brand",
    focus: "Kunci Akses Multi-Brand",
    responsibility:
      "Video kreator, aturan produk, daftar tarif, dan slip komisi milik satu brand terkunci penuh sehingga tidak pernah terlihat oleh brand lain.",
  },
  {
    layer: "4 · Editor Video Pendamping",
    focus: "Opsional untuk Potong Video Cepat",
    responsibility:
      "Bisa disambungkan ke aplikasi editor video di komputer untuk langsung membisukan bagian berisiko atau memasang subtitle aman, namun dasbor tetap jalan penuh tanpa aplikasi tambahan.",
  },
] as const;

export default function ArsitekturPage() {
  const sampleFinding = PHASE_A_SCENARIO.findings[0];

  return (
    <>
      <ScrollTickRuler />
      <Navbar currentPath="/arsitektur" />

      <main id="main-content" className="pm-subpage-main">
        <section className="pm-section-tight">
          <div className="pm-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <span className="status-chip status-neutral" style={{ alignSelf: "flex-start" }}>
              Keamanan &amp; Transparansi AfiliOps
            </span>
            <h1 className="pm-portal-headline" style={{ maxWidth: "18ch" }}>
              Data brand aman, hitungan komisi selalu pasti
            </h1>
            <p className="muted" style={{ maxWidth: "60ch", fontSize: "1.02rem", lineHeight: 1.5 }}>
              Setiap fitur AfiliOps dirancang agar pemilik brand UMKM, admin operasional, dan
              kreator bisa bekerja tenang tanpa takut data bocor, salah bayar retur, atau konten
              terkirim tanpa izin.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", paddingTop: 6 }}>
              <ElasticButton
                label="Daftar Gratis Sekarang"
                href={DASHBOARD_REGISTER_URL}
                variant="primary"
                size="m"
                dataCta="arch-register"
              />
              <ElasticButton
                label="Coba Simulator Dulu"
                href="/simulator"
                variant="secondary"
                size="m"
              />
            </div>
          </div>
        </section>

        <section className="pm-section-tight">
          <div className="pm-container">
            <h2 className="pm-section-display" style={{ marginBottom: 28, maxWidth: "22ch" }}>
              Enam jaminan utama untuk bisnis dan kreator Anda
            </h2>
            <div className="pm-arch-grid">
              {SECURITY_INVARIANTS.map((item) => (
                <article key={item.title} className="pm-arch-card">
                  <div className="pm-arch-metric mono">{item.metric}</div>
                  <h3 style={{ fontSize: "1.16rem", lineHeight: 1.2 }}>{item.title}</h3>
                  <p className="muted" style={{ fontSize: "0.92rem", lineHeight: 1.5 }}>
                    {item.detail}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="pm-section-tight">
          <div className="pm-container">
            <h2 className="pm-section-display" style={{ marginBottom: 24, maxWidth: "22ch" }}>
              Bagaimana seluruh bagian AfiliOps bekerja sama
            </h2>
            <div className="pm-ledger-wrap">
              <div className="table-scroll">
                <table className="pm-ledger-table">
                  <thead>
                    <tr>
                      <th scope="col">Bagian</th>
                      <th scope="col">Fokus Utama</th>
                      <th scope="col">Manfaat untuk Tim Anda</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SYSTEM_PILLARS.map((row) => (
                      <tr key={row.layer}>
                        <td data-label="Bagian" className="pm-ledger-layer">{row.layer}</td>
                        <td data-label="Fokus Utama" style={{ fontWeight: 500 }}>{row.focus}</td>
                        <td data-label="Manfaat untuk Tim Anda" className="muted">{row.responsibility}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <section id="kontrak-luna" className="pm-section">
          <div className="pm-container pm-agent-grid">
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <h2 className="pm-section-display" style={{ maxWidth: "16ch" }}>
                Contoh panduan revisi tanpa rekam ulang
              </h2>
              <p className="muted" style={{ maxWidth: "54ch", lineHeight: 1.5 }}>
                Begitu Owner atau Admin menyetujui catatan perbaikan, kreator menerima langkah
                edit yang jelas per detik sehingga video bisa langsung diperbaiki dalam hitungan
                menit.
              </p>

              <div className="pm-float-card" style={{ gap: "0.9rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                  <strong>{PHASE_A_SCENARIO.fileName}</strong>
                  <span className="status-chip status-safe">Disetujui Owner</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem", fontSize: "0.9rem" }}>
                  <div>
                    <strong>1. Bisukan suara ({sampleFinding.suggestedCutRange}):</strong>{" "}
                    <span className="muted">
                      Hilangkan ucapan &ldquo;{sampleFinding.violationQuote}&rdquo; agar aman dari
                      sanksi toko.
                    </span>
                  </div>
                  <div>
                    <strong>2. Pasang teks layar pengganti ({sampleFinding.suggestedCutRange}):</strong>{" "}
                    <span className="muted">
                      &ldquo;{sampleFinding.safeSubtitleReplacement}&rdquo;
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <aside className="pm-float-card">
              <span className="status-chip status-neutral" style={{ alignSelf: "flex-start" }}>
                Kendali Penuh di Tangan Anda
              </span>
              <h3 style={{ fontSize: "1.75rem", lineHeight: 1.15 }}>
                Siap kelola afiliasi lebih tenang?
              </h3>
              <p className="muted" style={{ fontSize: "0.94rem", lineHeight: 1.55 }}>
                Buat ruang kerja brand pertama Anda secara gratis, undang admin dan kreator dengan
                satu kode, lalu pantau seluruh draf video serta komisi dari satu layar.
              </p>
              <ul className="pm-portal-list">
                <li>
                  <span aria-hidden="true">&bull;</span>
                  <span>Satu akun pintar langsung membuka dasbor sesuai peran Anda</span>
                </li>
                <li>
                  <span aria-hidden="true">&bull;</span>
                  <span>Data antar brand terpisah penuh dan bisa diunduh kapan saja</span>
                </li>
                <li>
                  <span aria-hidden="true">&bull;</span>
                  <span>Tidak wajib memasang aplikasi tambahan di komputer</span>
                </li>
              </ul>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingTop: 8 }}>
                <ElasticButton
                  label="Masuk ke Dasbor"
                  href={DASHBOARD_LOGIN_URL}
                  variant="primary"
                  size="s"
                />
                <ElasticButton label="Kembali ke Beranda" href="/" variant="secondary" size="s" plain />
              </div>
            </aside>
          </div>
        </section>
      </main>

      <SiteFooter />
      <ConsentPill />
    </>
  );
}

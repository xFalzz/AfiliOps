import type { Metadata } from "next";
import { ConsentPill } from "@/components/ConsentPill";
import { Navbar } from "@/components/Navbar";
import { ElasticButton } from "@/components/PremotioPrimitives";
import { ScrollTickRuler } from "@/components/ScrollTickRuler";
import { SiteFooter } from "@/components/SiteFooter";
import { DASHBOARD_LOGIN_URL } from "@/lib/config";
import { CONTACT_HREF, CONTACT_LABEL, OG_IMAGE_ALT, SITE_NAME } from "@/lib/site-metadata";

const PAGE_TITLE = "Kebijakan Privasi | AfiliOps";
const PAGE_DESCRIPTION =
  "Penjelasan singkat tentang data apa yang disimpan di halaman AfiliOps, bagaimana simulator bekerja di perangkat Anda, dan batas tanggung jawab pemeriksaan konten.";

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
      <ScrollTickRuler />
      <Navbar currentPath="/privasi" />

      <main id="main-content" className="pm-subpage-main">
        <section className="pm-section-tight">
          <div className="pm-container" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <span className="status-chip status-neutral" style={{ alignSelf: "flex-start" }}>
                Privasi &amp; Transparansi
              </span>
              <h1 className="pm-portal-headline">Kebijakan Privasi</h1>
              <p className="muted" style={{ maxWidth: "60ch", fontSize: "1.02rem", lineHeight: 1.5 }}>
                Penjelasan jelas mengenai data yang digunakan di halaman publik AfiliOps,
                perlindungan data tiap brand di dalam dasbor, serta batas tanggung jawab hasil
                pemeriksaan konten.
              </p>
            </div>

            <div className="pm-privasi-box">
              <ol className="pm-privasi-list">
                <li>
                  <strong>Simulator berjalan langsung di perangkat Anda:</strong> Seluruh uji coba
                  cek video, pemeriksa naskah, dan kalkulator komisi di halaman ini menggunakan
                  contoh bawaan dan berjalan langsung di browser Anda. Tidak ada berkas video,
                  laporan penjualan, atau data pribadi yang diunggah saat mencoba simulator.
                </li>
                <li>
                  <strong>Tanpa pelacak iklan pihak ketiga:</strong> Halaman ini hanya mengingat
                  pengaturan tampilan pilihan Anda di perangkat sendiri. Kami tidak memasang
                  pelacak iklan maupun berbagi data kunjungan Anda ke pihak luar.
                </li>
                <li>
                  <strong>Pemisahan data antar brand di Dasbor:</strong> Saat Anda masuk ke dasbor
                  AfiliOps, seluruh draf video, aturan produk, daftar kreator, dan laporan komisi
                  dikunci khusus untuk ruang kerja brand Anda. Anda juga dapat mengunduh salinan
                  data akun pribadi kapan saja sesuai prinsip perlindungan data pribadi (UU PDP).
                </li>
                <li>
                  <strong>Batas tanggung jawab pemeriksaan konten:</strong> Pemeriksaan klaim
                  produk di AfiliOps berperan sebagai asisten awal berbasis aturan internal brand
                  Anda, bukan putusan resmi regulator seperti BPOM. Keputusan akhir untuk
                  menayangkan konten dan mencairkan komisi tetap berada sepenuhnya di tangan Owner
                  atau Admin Brand.
                </li>
                <li>
                  <strong>Kontak:</strong> Jika ada pertanyaan mengenai privasi atau pengelolaan
                  data akun, silakan hubungi kami melalui{" "}
                  <a href={CONTACT_HREF} style={{ textDecoration: "underline", overflowWrap: "anywhere" }}>
                    {CONTACT_LABEL}
                  </a>
                  .
                </li>
              </ol>

              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", paddingTop: 8 }}>
                <ElasticButton label="Kembali ke Beranda" href="/" variant="primary" size="m" />
                <ElasticButton
                  label="Masuk ke Dasbor"
                  href={DASHBOARD_LOGIN_URL}
                  variant="secondary"
                  size="m"
                  dataCta="privasi-login"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <ConsentPill />
    </>
  );
}

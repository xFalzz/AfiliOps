import { FaqAccordion } from "@/components/FaqAccordion";
import { InteractiveSandbox } from "@/components/InteractiveSandbox";
import { BrandMarkIcon, Navbar } from "@/components/Navbar";
import { PortalShowcase, RulebookInspector } from "@/components/PortalAndRulebookTabs";
import { DASHBOARD_LOGIN_URL, DASHBOARD_REGISTER_URL, DASHBOARD_URL } from "@/lib/config";
import {
  COMPARISON_ROWS,
  SECURITY_INVARIANTS,
  WORKFLOW_STEPS,
} from "@/lib/landing-data";

export default function LandingPage() {
  return (
    <>
      <Navbar />

      <main id="main-content">
        {/* 1. Hero: Asymmetric Editorial Pine Bento */}
        <section id="top" className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <h1 className="hero-title">
                Audit video kreator &amp; escrow komisi afiliasi UMKM tanpa salah bayar.
              </h1>

              <p className="hero-subtitle">
                AfiliOps memeriksa klaim berisiko pada draf video per detik sebelum tayang,
                membersihkan order retur dari CSV Seller Center dengan matematika deterministik,
                dan menahan setiap aksi krusial di antrean persetujuan manusia (HITL).
              </p>

              <div className="hero-ctas">
                <a href={DASHBOARD_REGISTER_URL} className="btn btn-obsidian">
                  Daftar Brand atau Kreator
                </a>
                <a href="#simulator" className="btn">
                  Uji Simulator Interaktif
                </a>
              </div>

              <div className="hero-facts" aria-label="Fakta arsitektur AfiliOps">
                <div>
                  <div className="hero-fact-value">11 Tools</div>
                  <div className="hero-fact-label">Alur otonom 3 tier otonomi</div>
                </div>
                <div>
                  <div className="hero-fact-value">4 Portal</div>
                  <div className="hero-fact-label">Owner, Admin, Kreator, Dev</div>
                </div>
                <div>
                  <div className="hero-fact-value">14 / 39 RLS</div>
                  <div className="hero-fact-label">Isolasi multi-brand PG 17</div>
                </div>
              </div>
            </div>

            {/* Interlocked Mint + Obsidian Focal Card Pair */}
            <div className="focal-pair" aria-label="Cuplikan cara kerja Fase A dan Fase B">
              <article className="focal-card focal-mint">
                <div className="focal-row">
                  <span className="focal-kicker">Fase A · Pemeriksaan Pra-Tayang</span>
                  <span className="status-chip status-crit">00:04 · CRITICAL</span>
                </div>
                <div className="focal-title">
                  Temuan klaim berisiko siap ditindak tanpa reshoot total
                </div>
                <div className="focal-quote-box">
                  <div className="focal-quote-meta">
                    <span className="mono" style={{ fontWeight: 700, fontSize: "0.78rem" }}>
                      BPOM_OVERCLAIM_PERMANENT
                    </span>
                    <span className="status-chip status-neutral">Potong 00:03 - 00:06</span>
                  </div>
                  &ldquo;Serum ini bikin putih permanen dalam 3 hari!&rdquo; diganti subtitle
                  aman bertahap dengan format <code className="mono">CutFixDirective</code>.
                </div>
                <div className="focal-row" style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                  <span>Siap disambungkan ke Luna Local Studio</span>
                  <span className="mono">Batas 12 MB .mp4</span>
                </div>
              </article>

              <article className="focal-card focal-obsidian">
                <div className="focal-row">
                  <span className="focal-kicker">
                    Skenario Simulasi Sandbox Proposal (201 order, 4 kreator)
                  </span>
                  <span className="status-chip status-hitl">Zero LLM Arithmetic</span>
                </div>
                <div className="focal-obsidian-value">Rp 2.450.000</div>
                <p className="focal-obsidian-note">
                  Potensi kebocoran komisi yang dicegah pada simulasi proposal setelah order
                  batal, retur, dan duplikat dipisahkan oleh fungsi deterministik integer eksak.
                </p>
                <div className="hatch-bar" aria-hidden="true">
                  <div className="hatch-bar-fill" style={{ width: "78%" }} />
                </div>
                <div className="focal-pair-footer">
                  <div>
                    <div className="focal-mini-label">Ambang Auto-Queue Default</div>
                    <div className="focal-mini-value">Rp 500.000</div>
                  </div>
                  <div>
                    <div className="focal-mini-label">Evaluasi Keamanan Python</div>
                    <div className="focal-mini-value">20/20 Kasus Lulus</div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 2. Comparison Ledger Table */}
        <section id="perbandingan" className="section">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">Mengapa Bukan Sekadar Chatbot?</span>
              <h2 className="section-title">
                Dirancang khusus untuk tim kecil UMKM yang mengelola 15 sampai 100 kreator
              </h2>
              <p className="section-lead">
                Perbandingan alur kerja nyata antara cara manual, chatbot teks umum, dan agen
                operasional AfiliOps berbasis tool calling dengan kendali manusia.
              </p>
            </div>

            <div className="surface-panel">
              <div className="table-scroll-hint">
                Geser tabel ke samping untuk melihat seluruh kolom perbandingan.
              </div>
              <div className="table-scroll">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th scope="col">Dimensi Evaluasi</th>
                      <th scope="col">Manual (WA + Excel)</th>
                      <th scope="col">Chatbot AI Biasa</th>
                      <th scope="col" className="col-afiliops">
                        AfiliOps (Agent + HITL)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.dimension}>
                        <td className="col-dim">{row.dimension}</td>
                        <td className="muted">{row.manual}</td>
                        <td className="muted">{row.chatbot}</td>
                        <td className="col-afiliops">{row.afiliops}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive Dual-Phase Sandbox */}
        <section id="simulator" className="section">
          <div className="container">
            <div className="section-head-split">
              <div className="section-head" style={{ marginBottom: 0 }}>
                <span className="section-kicker">Sandbox Interaktif</span>
                <h2 className="section-title">
                  Coba audit per detik &amp; kalkulator escrow sebelum masuk dashboard
                </h2>
                <p className="section-lead">
                  Database produksi dashboard menerapkan kebijakan zero dummy data di balik sesi
                  login. Simulator ini memungkinkan peninjauan langsung alur Fase A dan Fase B
                  tanpa hambatan login.
                </p>
              </div>
              <a href={DASHBOARD_LOGIN_URL} className="btn btn-pine">
                Buka Dashboard Operasional
              </a>
            </div>

            <InteractiveSandbox />
          </div>
        </section>

        {/* 4. Asymmetric Workflow Timeline */}
        <section id="alur-kerja" className="section">
          <div className="container workflow-layout">
            <aside className="workflow-sticky">
              <span className="section-kicker">Arsitektur 2 Fase + Companion Mode</span>
              <h2 className="section-title">
                Satu status kelulusan konten terhubung langsung ke pencairan komisi
              </h2>
              <p className="section-lead">
                Draf video yang belum lolos audit Fase A otomatis ditandai saat rekonsiliasi
                CSV Fase B sehingga pembayaran selalu mengikuti kepatuhan brief.
              </p>

              <div className="workflow-note-box">
                <strong style={{ fontSize: "0.94rem" }}>
                  Alokasi Runtime Polyglot 3 Lapis
                </strong>
                <p className="muted" style={{ fontSize: "0.86rem" }}>
                  Web &amp; Gateway Next.js (<code className="mono">:3000</code>), Python
                  FastAPI AI/Finance Engine (<code className="mono">:8001</code>), Supabase
                  PostgreSQL 17 dengan PLpgSQL, dan Luna Local Studio (
                  <code className="mono">:8000</code>) opsional dengan fallback Cloud Sandbox.
                </p>
              </div>
            </aside>

            <ol className="workflow-list">
              {WORKFLOW_STEPS.map((step) => (
                <li key={step.code} className="workflow-item">
                  <div className="workflow-num">{step.code}</div>
                  <div className="workflow-body">
                    <span className="workflow-phase">{step.phase}</span>
                    <h3 className="workflow-title">{step.title}</h3>
                    <p className="muted">{step.description}</p>
                    <p className="mono" style={{ fontSize: "0.8rem", color: "var(--brand-pine)" }}>
                      {step.technicalNote}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 5. 4-Role Portal Switcher */}
        <section id="portal" className="section">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">4 Portal Terpadu</span>
              <h2 className="section-title">
                Satu akun, otomatis diarahkan sesuai kepemilikan brand atau kode undangan
              </h2>
              <p className="section-lead">
                Keempat portal di bawah ini sudah aktif dan terhubung realtime di aplikasi
                dashboard AfiliOps.
              </p>
            </div>

            <PortalShowcase />
          </div>
        </section>

        {/* 6. Obsidian Security & Rulebook Band */}
        <section id="keamanan" className="obsidian-band">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">Keamanan &amp; Tata Kelola AI</span>
              <h2 className="section-title">
                Aturan ditegakkan di kode backend &amp; basis data, bukan sekadar prompt
              </h2>
              <p className="section-lead">
                Seluruh angka di bawah mencerminkan implementasi aktual pada repositori
                AfiliOps dan skema PostgreSQL 17 aktif.
              </p>
            </div>

            <div className="security-grid">
              {SECURITY_INVARIANTS.map((item) => (
                <article key={item.title} className="security-cell">
                  <div className="security-metric">{item.metric}</div>
                  <h3 style={{ fontSize: "1.06rem" }}>{item.title}</h3>
                  <p>{item.detail}</p>
                </article>
              ))}
            </div>

            <RulebookInspector />
          </div>
        </section>

        {/* 7. FAQ & Closing CTA */}
        <section id="faq" className="section">
          <div className="container">
            <div className="faq-layout">
              <div className="section-head" style={{ marginBottom: 0 }}>
                <span className="section-kicker">Pertanyaan Umum</span>
                <h2 className="section-title">
                  Detail teknis &amp; operasional sebelum tim Anda memulai
                </h2>
                <p className="section-lead">
                  Jawaban ringkas seputar akses CSV marketplace, penggunaan Luna lokal, privasi
                  multi-brand, dan batas tanggung jawab audit.
                </p>
              </div>

              <FaqAccordion />
            </div>

            <div className="closing-band" style={{ marginTop: 64 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <h2>Siap menertibkan revisi video &amp; pembayaran kreator brand Anda?</h2>
                <p>
                  Masuk ke ruang kerja operasional atau daftarkan akun baru untuk membuat brand
                  UMKM pertama Anda maupun bergabung sebagai kreator.
                </p>
              </div>
              <div className="action-stack">
                <a href={DASHBOARD_REGISTER_URL} className="btn btn-obsidian">
                  Daftar Brand atau Kreator
                </a>
                <a href={DASHBOARD_LOGIN_URL} className="btn">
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
            <a href="#top" className="brand-lockup" style={{ alignSelf: "flex-start" }}>
              <BrandMarkIcon />
              <span className="brand-name">AfiliOps</span>
            </a>
            <p>
              <strong>Penafian Kepatuhan:</strong> AfiliOps berperan sebagai pre-screening
              compliance copilot berbasis Brand Rulebook internal dan memori pengecualian brand,
              bukan putusan hukum regulator. Keputusan akhir penayangan konten dan pencairan
              dana komisi tetap berada di tangan Owner atau Admin Brand.
            </p>
            <p>
              <strong>Local Media Companion:</strong> Fitur pemotongan video (AI Clipper) dan
              penyuntingan lokal (Video Studio) pada mode lokal terintegrasi dengan{" "}
              <a
                href="https://github.com/miqdadbadjuber/luna"
                target="_blank"
                rel="noopener noreferrer"
              >
                Luna
              </a>{" "}
              (berlisensi AGPL-3.0-or-later) sebagai companion engine terpisah yang berjalan
              di mesin pengguna (<code className="mono">localhost:8000</code>).
            </p>
            <p>
              Dikembangkan untuk Tech League 2026/2027, GDGoC IPB University. Branch frontend:{" "}
              <code className="mono">FE-WebPage</code> (<code className="mono">apps/landing</code>).
            </p>
          </div>

          <div className="footer-links-col">
            <h3>Navigasi &amp; Portal</h3>
            <a href="#perbandingan">Perbandingan Alur Kerja</a>
            <a href="#simulator">Simulator Interaktif</a>
            <a href="#alur-kerja">Arsitektur 2 Fase</a>
            <a href="#keamanan">Keamanan &amp; Rulebook</a>
            <a href={DASHBOARD_LOGIN_URL}>Masuk ke Dashboard ({DASHBOARD_URL})</a>
            <a href={DASHBOARD_REGISTER_URL}>Daftar Akun Baru</a>
          </div>
        </div>
      </footer>
    </>
  );
}

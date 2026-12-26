# Audit Teknis Lengkap & Panduan Operasional Dashboard AfiliOps

**Produk:** AfiliOps Engine 2 (AI Finishing Trainer & Operations Dashboard)
**Branch Git:** `AI-Training-Finishing` (Terisolasi penuh dari `BE-Local-Engine`, `FE-WebPage`, dan `main`)
**Kompetisi:** Tech League 2026/2027 - GDGoC IPB University (*Agentic Era: Human-AI Collaboration in the Digital Economy*)
**Tanggal Audit:** 26 Desember 2026

---

## 1. Ringkasan Eksekutif (BLUF)

**AfiliOps Dashboard** adalah aplikasi web full-stack berbasis **Agen AI Otonom (Tool Calling)** dengan **Kendali Manusia di Lapisan Kode (Code-Enforced Human-in-the-Loop / HITL)** untuk membantu UMKM lokal dan jaringan clipper/afiliator menyelesaikan dua masalah operasional utama:
1. **Fase A (Pre-Publish Video Compliance):** Memeriksa draf klip pendek secara otomatis per detik (klaim overclaim BPOM, kelengkapan kode promo & label `#ad`), lalu menyusun panduan edit ringan (`CutFixDirective`) agar kreator cukup memangkas atau mengganti teks layar tanpa reshoot total.
2. **Fase B (Post-Campaign CSV Reconciliation & Escrow):** Membersihkan order batal, retur, dan duplikat dari laporan Seller Center secara **100% deterministik (Zero LLM Arithmetic)** menggunakan `BigInt` Rupiah agar brand terhindar dari kebocoran dana komisi dan pembayaran ganda.

### Ringkasan Skor Audit (Berbasis Bukti Kode & Pengujian)

| Dimensi Audit | Status | Bukti Terverifikasi |
| :--- | :--- | :--- |
| **Fungsionalitas & Alur Agentic (HITL)** | **Lulus (100%)** | 11 typed tools (Tier 1/2/3), Code-Enforced Policy Gate (`hitl-interceptor.ts`), Memori Brand (`BrandException`), Re-Plan multi-iterasi, & Rollback Audit Log. |
| **Akurasi Kalkulasi Finansial** | **Lulus (100%)** | 100% `BigInt` IDR (Zero LLM Arithmetic), 5/5 test `finance-engine.test.ts` lulus, constraint unik anti-double payout aktif. |
| **Evaluasi Agen & Kualitas Kode** | **Lulus (100%)** | `tsc --noEmit` (0 error), `eslint .` (0 warning), **37/37 Vitest tests lulus** (termasuk 20/20 Agent Eval Suite), `next build` produksi sukses. |
| **Keamanan & Privasi (OWASP / UU PDP)** | **Kuat (Sandbox)** | Validasi MP4/WebM magic bytes, sanitasi CSV Formula Injection, redaksi PII (Email/HP/NIK), SSRF loopback guard, rate limiter, HTTP security headers. |
| **UI/UX, Aksesibilitas & Kemudahan Demo** | **Sangat Baik** | Tema Putih & Hitam Netral (Light/Dark), 4 portal peran terpisah, Tur Juri 3 Menit interaktif, bilah orientasi, native `<dialog>`, 0 em-dash. |
| **Kesiapan Integrasi 3-Engine (FE & BE)** | **Siap Integrasi** | 4 rute SSR untuk `FE-WebPage` (`/creator`, `/admin`, `/owner`, `/developer`) + 4 endpoint bridge `BE-Local-Engine` & Luna Studio. |

---

## 2. Arsitektur End-to-End & Peta 4 Portal Peran

Dashboard ini sengaja dipisahkan menjadi **4 ruang kerja peran yang jelas** agar pengguna awam (clipper/afiliator), tim operasional (admin), pengambil keputusan (owner), dan tim teknis/juri (developer) tidak saling bingung oleh menu yang bukan tugasnya.

```mermaid
flowchart LR
  A["Tahap 01: Pengajuan Klip<br/>Portal Kreator (/creator)"] --> B["Tahap 02: Review Otomatis AI<br/>Gemini API + 11 Typed Tools"]
  B --> C{"Tahap 03: Policy Gate (HITL)<br/>Portal Admin (/admin)"}
  C -->|Lolos Ambang| D["Siap Tayang"]
  C -->|Risiko / Revisi| E["Persetujuan Manusia<br/>Approve / Override / Re-Plan"]
  E --> F["Bridge BE Local & Luna<br/>CutFixDirective JSON"]
  D --> G["Tahap 04: Rekonsiliasi CSV<br/>Portal Owner (/owner)"]
  G --> H["Kalkulasi BigInt Deterministik<br/>Escrow & Slip Komisi CSV"]
```

### Peta 4 Portal Terpisah

| Portal & URL | Pengguna Utama | Fungsi Utama yang Ditampilkan |
| :--- | :--- | :--- |
| **Kreator (`/creator` & `/`)** | Clipper & Afiliator | Melihat grafik pelacak penghasilan, daftar klip pribadi, saran perbaikan per detik, formulir pengajuan klip baru/revisi, serta dompet & unduh slip penghasilan. |
| **Admin (`/admin`)** | Admin Operasional Kampanye | Menjalankan **Pemeriksaan AI (SSE)** di Studio Review Klip, mengubah standar panduan kampanye (Skincare/F&B/Fashion), menangani **Pusat Persetujuan (HITL)**, dan rekonsiliasi laporan order CSV. |
| **Owner (`/owner`)** | Pemilik Brand UMKM | Melihat ringkasan eksekutif AI, metrik **Total Dana Terlindungi**, kurva performa kas vs komisi, menyetujui pencairan nominal besar, mengatur **Slider Batas Otomatisasi**, **Memori Pengecualian Brand**, serta **Batalkan (Rollback)** keputusan di Riwayat Audit. |
| **Developer (`/developer`)** | Tim Teknis & Juri Teknis | Memantau status **Gemini Interactions API**, sinkronisasi **9 tabel Supabase PostgreSQL**, **Live SSE Tool Trace** lengkap dengan hash SHA-256 argumen & latensi ms, payload JSON `CutFixDirective`, tombol **Cek & Sinkron BE Local**, serta uji otomatis penolakan file palsu (HTTP 422). |

### Fitur Anti-Bingung yang Tertanam di Dashboard
1. **Bilah Orientasi Singkat (Top of Page):** Selalu menjelaskan dalam 1 kalimat portal apa yang sedang dibuka dan apa yang dapat dilakukan, dilengkapi tombol **Tur Juri (3 Menit)** dan **Sembunyikan**.
2. **Modal "Panduan" di Topbar (1 Klik dari Mana Saja):** Berisi 3 tab interaktif:
   - **Tur Juri (3 Menit):** 4 langkah uji klik-langsung yang otomatis memindahkan juri ke portal dan layar target setiap langkah, lengkap dengan tombol **Reset Data Uji**.
   - **Peta 4 Portal:** Ringkasan peran dan tombol lompat instan ke `/creator`, `/admin`, `/owner`, `/developer`.
   - **Panduan Tim (FE & BE):** Daftar kontrak rute dan API bagi rekan tim `FE-WebPage` dan `BE-Local-Engine`.
3. **Strip Pipeline 4 Tahap Interaktif:** Di bagian atas Beranda Kreator dan Ringkasan Admin/Owner, menampilkan alur nyata `Tahap 01` sampai `Tahap 04` yang bisa langsung diklik.

---

## 3. Panduan Demo 3 Menit untuk Juri GDGoC IPB

Juri tidak perlu mencari menu secara manual. Cukup klik tombol **Panduan** (atau **Tur Juri (3 Menit)**) di bagian atas, lalu jalankan 4 langkah berikut:

1. **Menit 0:00 - 0:45 | Fase A: Audit Video AI & Live Tool Calling (Klik "Uji Langkah 1")**
   - Anda otomatis masuk ke **Portal Admin -> Studio Review Klip** dengan klip `@nadia.glow` terpilih.
   - Klik **Jalankan Pemeriksaan AI**. Amati deteksi pelanggaran klaim permanen di detik `00:08`, klik tombol **Detik 00:08** pada catatan review untuk melompat di storyboard, dan lihat saran kalimat aman + panduan edit `CutFixDirective`.
2. **Menit 0:45 - 1:45 | Kendali Manusia HITL, Memori Brand & Re-Plan (Klik "Uji Langkah 2")**
   - Anda otomatis masuk ke **Pusat Persetujuan** (`3` kartu menunggu keputusan).
   - Uji **Minta AI Susun Ulang** pada kartu `@nadia.glow` untuk melihat agen menyusun **Draf #2** (edit ringan tanpa reshoot sesuai arahan manusia).
   - Atau uji **Izinkan & Simpan Pengecualian** agar pengecualian kalimat tersimpan ke Memori Brand dan tidak memicu false positive pada audit berikutnya.
3. **Menit 1:45 - 2:30 | Fase B: Rekonsiliasi CSV Deterministik & Escrow (Klik "Uji Langkah 3")**
   - Anda otomatis masuk ke **Portal Owner -> Keuangan & Proteksi Kas**.
   - Klik **Hitung Ulang Laporan Order** (atau unggah file CSV laporan Seller Center sendiri). Amati angka **Total Kebocoran Kas Dicegah** yang dihitung 100% deterministik (tanpa LLM arithmetic), pemotongan retur otomatis, penahanan anomali *return spike*, dan unduh **Slip CSV** yang sudah terlindung dari CSV Formula Injection.
4. **Menit 2:30 - 3:00 | Batas Otomatisasi, Rollback & Bridge BE Local (Klik "Uji Langkah 4")**
   - Buka **Kebijakan & Audit** untuk menggeser batas nominal pencairan otomatis atau menekan **Batalkan** (Rollback) pada Riwayat Audit.
   - Buka **Portal Developer** untuk melihat **Glass-Box SSE Trace**, **Kontrak CutFixDirective**, tombol **Cek & Sinkron BE Local**, serta tombol **Uji Validasi MP4 (422)** untuk membuktikan pertahanan keamanan file upload secara langsung.

---

## 4. Panduan Integrasi untuk Rekan Tim (3 Engine Jadi 1)

### A. Untuk Tim Frontend (`FE-WebPage` - Ijal)
Halaman landing informasi cukup menautkan tombol masuk / CTA ke 4 rute SSR berikut sesuai kebutuhan audiens:
- `/creator` -> Masuk sebagai Clipper / Afiliator
- `/admin` -> Masuk sebagai Admin Operasional
- `/owner` -> Masuk sebagai Pemilik Brand UMKM
- `/developer` -> Masuk sebagai Developer / Inspektor Teknis
- `/api/health` -> Endpoint health check status sistem & AI provider

Seluruh rute melakukan **SSR Bootstrap 0ms** langsung dari server sehingga tidak ada layar kosong saat dibuka pertama kali, mendukung toggle tema **Putih / Hitam Netral**, dan responsif dari `375px` (HP) hingga `1440px+` (desktop).

### B. Untuk Tim Backend (`BE-Local-Engine` & Luna Studio - Daffa)
Dashboard ini memakai 9 tabel PostgreSQL (Drizzle ORM) yang sejajar dengan desain `BE-Local-Engine` dan berkomunikasi aman lewat loopback lokal tanpa memodifikasi branch `BE-Local-Engine`:

| Endpoint di Dashboard | Metode | Fungsi Integrasi |
| :--- | :--- | :--- |
| `/api/local-engine/status` | `GET` | Mendeteksi otomatis `BE-Local-Engine` (`http://127.0.0.1:3001/api/health`) dan `Luna Local Studio` (`http://127.0.0.1:8000`). Jika tidak aktif, otomatis berjalan dalam Mode Mandiri (`cloud-sandbox`). |
| `/api/local-engine/sync` | `GET` | Sinkronisasi read-only jumlah kampanye (`/api/campaigns`) dan pengajuan (`/api/submissions`) dari `BE-Local-Engine` lokal. |
| `/api/local-engine/dispatch` | `POST` | Mengirim payload `CutFixDirective` (`submissionId`) ke `POST /api/submissions/:id/revision-guide` milik `BE-Local-Engine` (atau `/api/directives` milik Luna) dan mencatatnya di `audit_logs`. Jika engine lokal mati, otomatis menghasilkan `queued_handoff`. |
| `/api/submissions/[id]/revision-guide` | `GET` | Menyediakan kontrak JSON `CutFixDirective` (operasi `MUTE_AUDIO_RANGE`, `TRIM_CLIP_RANGE`, `ADD_OVERLAY_CAPTION`, `UPDATE_CAPTION`) yang dapat disalin atau ditarik langsung oleh Luna Canvas Editor. |

**Cara menyambungkan secara lokal:** Jalankan server `BE-Local-Engine` pada port `3001` (atau atur `BE_ENGINE_URL=http://127.0.0.1:3001` dan `LUNA_LOCAL_URL=http://127.0.0.1:8000` di `.env.local`), lalu klik **Cek & Sinkron BE Local** di `/developer`.

---

## 5. Hasil Audit Teknis Detail (6 Dimensi)

### 5.1 Audit AI Agent, Tool Calling & Code-Enforced HITL
- **SDK & Model Modern:** Menggunakan `@google/genai` (`>= 3.12.0`) Interactions API dengan model `gemini-4-hydrogen` dan `gemini-3.5-flash-lite`. Penjaga konfigurasi di `src/lib/env.ts` secara otomatis menolak dan meng-upgrade model lawas (`gemini-2.5` / `2.0` / `1.5`).
- **Budget Latensi Aman:** `src/services/agent/gemini-agent.ts` menerapkan `withHardTimeout` (6 detik per giliran, batas total 11 detik) agar streaming SSE tidak pernah macet saat demo berlangsung.
- **Matriks 11 Typed Tools (3 Tier Otonomi):**
  - **Tier 1 (7 Tool - Auto-Execute):** `inspect_creator_submission`, `get_campaign_rulebook_and_exceptions`, `evaluate_compliance_rules`, `get_creator_performance_history`, `parse_and_clean_affiliate_csv`, `detect_payout_anomalies`, `calculate_deterministic_payouts`.
  - **Tier 2 (1 Tool - Auto-Draft):** `draft_timestamped_revision`.
  - **Tier 3 (3 Tool - Hard HITL Gate):** `dispatch_revision_or_rejection`, `flag_creator_high_risk`, `release_payout_settlement`.
- **Jaminan Lapisan Kode (`src/services/agent/hitl-interceptor.ts`):** Pencegatan Tier 3 ditegakkan secara deterministik di kode TypeScript backend (bukan hanya instruksi prompt), dilengkapi `idempotencyKey`, `proposedArgsSha256`, serta `assertHumanApprovalGranted` sebelum side-effect dijalankan.

### 5.2 Audit Database & Kalkulasi Finansial
- **Zero LLM Arithmetic (`src/services/finance/reconciler.ts`):** Seluruh perhitungan fee tetap, komisi (`commissionBps`), bonus, potongan retur, carry-forward debt, dan nominal bersih memakai `BigInt` Rupiah. Tidak ada aritmetika floating-point dan tidak ada angka uang yang dihitung oleh LLM.
- **9 Tabel PostgreSQL (Drizzle ORM - `src/db/schema.ts`):** `campaigns`, `creators`, `submissions`, `agent_runs`, `tool_call_logs`, `approval_requests`, `brand_exceptions`, `payout_batches`, `audit_logs`.
- **Proteksi Integritas:** Constraint `UNIQUE` pada `payout_batches (campaign_id, creator_id, period)` dan `idempotency_key` mencegah transfer ganda secara permanen di tingkat database. Seluruh 9 tabel telah di-push dan tersinkron ke Supabase PostgreSQL via `src/db/pg-sync.ts`.

### 5.3 Audit Keamanan & Privasi (`src/lib/security.ts` & `next.config.ts`)
- **Validasi File Media:** Memeriksa magic bytes asli MP4 (`ftyp` di offset 4..7) dan WebM (`1A 45 DF A3`) dengan batas 12 MB, bukan hanya ekstensi nama file. File palsu ditolak dengan HTTP `422`.
- **Sanitasi Ekspor CSV:** `escapeCsvField` menetralkan karakter pemicu CSV Formula Injection (`=`, `+`, `-`, `@`, `TAB`, `CR`).
- **Privasi Data (UU PDP):** `redactPiiText` menyamarkan alamat email, nomor telepon Indonesia, dan 16-digit NIK sebelum data dikirim ke model AI atau dicatat ke log.
- **Pertahanan SSRF:** `parseSafeLoopbackHttpUrl` membatasi seluruh panggilan bridge lokal hanya ke host loopback (`127.0.0.1`, `localhost`, `::1`), memblokir host eksternal maupun cloud metadata (`169.254.169.254`).
- **HTTP Defense Headers (`next.config.ts`):** `poweredByHeader: false`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, dan `Permissions-Policy`.

### 5.4 Audit UI/UX, Desain & Aksesibilitas
- **Identitas Visual Editorial Monochrome:** Palet Putih & Hitam Netral (`#FFFFFF`, `#F6F6F7`, `#09090B` pada mode terang; `#09090B`, `#131316`, `#FAFAFA` pada mode gelap) dengan tipografi `tabular-nums` untuk seluruh nominal Rupiah, skor, dan timestamp.
- **Animasi Terukur:** Garis progres scroll (`animation-timeline: scroll(root block)`), kemunculan kartu berbasis `animation-timeline: view(block)` khusus properti compositor (`transform` & `opacity`), transisi tab `.section-enter`, dan respons tekan tombol `:active { transform: scale(0.97) }`. Semua animasi dinonaktifkan otomatis pada `prefers-reduced-motion: reduce`.
- **Aksesibilitas & Kualitas Teks:** Semua 5 state UI (`default`, `loading`, `empty`, `error`, `success`) tersedia; dialog memakai elemen native `<dialog>` dengan penutupan `Escape`; tabel komisi responsif memakai `@container`; fokus keyboard `:focus-visible` terjaga; 0 karakter em-dash (`U+2014`) di seluruh kode sumber dan HTML SSR.

### 5.5 Inventaris Lengkap 6 Rute Halaman & 22 Endpoint API

- **6 Halaman SSR:** `/`, `/creator`, `/admin`, `/owner`, `/developer`, `/dashboard`.
- **22 Endpoint API:**
  - Sistem & Sandbox: `GET /api/health`, `POST /api/sandbox/seed`, `POST /api/dashboard/ai-summary`
  - Kampanye & Kebijakan: `GET /api/campaigns`, `PATCH /api/campaigns/[id]/policy`, `POST /api/campaigns/[id]/reconcile`
  - Kreator & Pengajuan Klip: `GET /api/creators`, `GET /api/submissions`, `POST /api/submissions/upload`, `GET /api/submissions/[id]`, `POST /api/submissions/[id]/audit`, `GET /api/submissions/[id]/revision-guide`
  - Persetujuan HITL & Audit: `GET /api/approvals`, `POST /api/approvals/[id]/decision`, `POST /api/approvals/[id]/rollback`, `GET/POST/DELETE /api/exceptions`, `GET /api/audit-logs`
  - Komisi & Slip: `GET /api/payout-batches`, `GET /api/payout-batches/[id]/slip`
  - Bridge BE-Local-Engine & Luna: `GET /api/local-engine/status`, `GET /api/local-engine/sync`, `POST /api/local-engine/dispatch`

---

## 6. Temuan Jujur, Keterbatasan & Rekomendasi Sebelum Final

Agar laporan audit ini objektif dan siap menghadapi pertanyaan teknis juri:

1. **Autentikasi & Otorisasi Multi-Tenant (Status: Mode Demo Tanpa Login Wall)**
   - *Temuan:* Saat ini 4 portal dapat diganti langsung lewat switcher tanpa login agar juri dapat menguji seluruh alur dalam 1 klik.
   - *Rekomendasi Produksi:* Sebelum peluncuran komersial publik, wajib menambahkan autentikasi sesi (Supabase Auth / Better Auth) beserta PostgreSQL Row Level Security (RLS) berbasis `org_id` dan `role`.
2. **Rate Limiter In-Memory**
   - *Temuan:* `enforceRateLimit` di `src/lib/security.ts` memakai `Map` in-memory. Sangat memadai untuk server lokal/single-instance demo, tetapi tidak terbagi antar instance di lingkungan serverless multi-node.
   - *Rekomendasi Produksi:* Pindahkan counter rate-limit ke Upstash Redis / Vercel Firewall saat deploy skala besar.
3. **Penyimpanan Media Video & Bukti Validasi Lapangan**
   - *Temuan:* Upload video divalidasi magic bytes & ukurannya secara nyata, lalu disimpan sebagai metadata uji pada mode sandbox.
   - *Rekomendasi Sebelum Submit Final:* Hubungkan ke Supabase Storage bucket privat (signed URL) jika memerlukan playback video mentah jangka panjang, dan lengkapi hasil validasi mini ke 2 pelaku UMKM / kreator (sesuai Bab 4.2 Proposal).
4. **Pengukuran Browser Otomatis (Belum Diukur di Host)**
   - *Temuan:* Verifikasi `typecheck`, `lint`, 37/37 Vitest, `next build`, dan uji HTTP SSR/API sudah terverifikasi lulus 100%, namun pengukuran skor Lighthouse / Core Web Vitals dan uji klik Chrome DevTools otomatis belum diukur pada mesin host karena port remote debugging Chrome tidak aktif.
   - *Rekomendasi:* Jalankan sekali Lighthouse audit di Chrome Incognito pada URL produksi (Vercel / LAN) sebelum merekam video demo final.

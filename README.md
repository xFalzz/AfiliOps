# AfiliOps

Platform operasional afiliasi untuk UMKM Indonesia yang memeriksa draf video kreator per detik sebelum tayang, memisahkan pesanan batal dan retur dari laporan penjualan marketplace, dan menahan setiap revisi maupun pencairan komisi sampai disetujui oleh pemilik brand.

Aplikasi produksi: https://afiliops.netlify.app

Proyek ini dibangun untuk Tech League 2026/2027 GDGoC IPB University.

## Arsitektur

Repositori `main` menyatukan halaman publik, simulator interaktif, dasbor multi-brand, mesin Python opsional, dan modul SQL Supabase dalam satu codebase.

| Lapisan | Teknologi | Lokasi & Port | Tanggung Jawab |
| :--- | :--- | :--- | :--- |
| Web & API Gateway | Next.js 16.5.3 (App Router, Turbopack), React 19.3.1, TypeScript 5.9.3 | `src/` (`:3000`) | Halaman landing (`/`, `/simulator`, `/arsitektur`, `/privasi`), autentikasi Supabase, 4 portal peran, Realtime client, dan rute `/api/*` dengan fallback TypeScript. |
| AI & Finance Engine | Python 3.12, FastAPI, Pydantic v2, httpx, pytest, ruff | `engines/afiliops-py/` (`:8001`) | Pemeriksa kepatuhan hibrida (Skincare BPOM, F&B, Fashion), penyusun `CutFixDirective` + FFmpeg/SRT, adapter CSV marketplace (TikTok Shop, Shopee, Tokopedia, Lazada), hitung komisi Rupiah berbasis `Decimal`, dan 20-case eval harness. |
| Database Core | Supabase PostgreSQL 17, PLpgSQL, Auth, Storage, Realtime | `supabase/sql/`, `src/db/migrations/` | 14 tabel multi-tenant dengan 39 kebijakan RLS, views analitik, fungsi hitung Rupiah dalam integer `bigint`, prosedur persetujuan atomik, dan trigger append-only pada `audit_logs`. |
| Companion Lokal | Luna Local Studio (`BE-Local-Engine`) | Branch terpisah (`:8000`) | Editor video lokal opsional yang menerima `CutFixDirective` saat dijalankan di komputer pengguna. |

Halaman landing dan dasbor memakai dua root layout Next.js terpisah (`src/app/(landing)` dan `src/app/(dashboard)`) sehingga gaya visual landing tidak bocor ke ruang kerja dasbor meski berjalan pada satu domain yang sama.

## Ringkasan Fitur

Satu akun login di `/login` atau `/register` otomatis diarahkan ke portal yang sesuai dengan kepemilikan brand atau kode undangan:

- Owner Brand (`/dashboard/owner`) mengelola banyak brand dalam ruang kerja terpisah, meninjau ringkasan kampanye, menyetujui revisi video dan pencairan komisi, mengatur aturan serta catatan pengecualian brand, membuat kode undangan tim, dan membatalkan keputusan lewat riwayat audit.
- Admin Operasional (`/dashboard/admin`) menangani pekerjaan harian seperti pemeriksaan draf video, antrean revisi, daftar kreator dan tarif, unggah laporan penjualan CSV, serta seleksi lamaran kampanye publik.
- Kreator dan Afiliator (`/dashboard/kreator`) bergabung ke banyak brand lewat kode undangan atau kampanye terbuka, memeriksa naskah promosi sebelum rekam, melihat catatan revisi per detik beserta tautan Luna Studio, mengelola banyak tautan sosial media (TikTok, Instagram, Shopee, YouTube, Facebook, X), dan mengunduh slip komisi CSV.
- Pusat Pemantauan (`/dashboard/developer`) memantau status Next.js, Python FastAPI (`:8001`), Supabase PostgreSQL 17, dan Luna (`:8000`), menjalankan eval 20 skenario, serta memeriksa trace agen dan payload `CutFixDirective`.

Setiap perhitungan komisi Rupiah dijalankan dengan aritmetika integer (`BigInt` di TypeScript, `Decimal` `ROUND_HALF_UP` di Python, `bigint` di PLpgSQL) sehingga model AI tidak pernah melakukan penjumlahan uang. Pengiriman revisi konten, penandaan anomali, dan pencairan komisi melewati gerbang persetujuan manusia (`WAITING_HUMAN_APPROVAL`) di sisi server.

## Struktur Direktori

```text
.
├── src/
│   ├── app/
│   │   ├── (landing)/       # Halaman publik: /, /simulator, /arsitektur, /privasi
│   │   ├── (dashboard)/     # Auth (/login, /register, /onboarding) dan /dashboard/*
│   │   └── api/             # Endpoint REST & realtime gateway
│   ├── components/          # Komponen landing, 4 portal dasbor, profil, dan panduan
│   ├── db/                  # Drizzle schema, repository, bridge PLpgSQL, migrasi 0001..0010
│   ├── lib/                 # Validasi env, keamanan, peran, sosial media, uang, panduan
│   ├── services/            # Bridge Python & Luna, evaluator kepatuhan, mesin komisi, agen
│   └── proxy.ts             # Middleware autentikasi Next.js 16
├── engines/afiliops-py/     # Microservice FastAPI Python 3.12 dan suite eval
├── supabase/sql/            # Modul sumber PLpgSQL 01..08
├── docs/                    # Dokumentasi identitas visual dan aset logo (SVG & PNG)
├── scripts/                 # Skrip launcher lokal (dev-polyglot.ps1 & dev-polyglot.sh)
├── tests/                   # 11 file tes Vitest (70 kasus)
├── design.md                # Ringkasan sistem desain visual
├── INTEGRATION_GUIDE.md     # Panduan integrasi Luna Studio (:8000) dan Python (:8001)
└── netlify.toml             # Konfigurasi build Netlify Next.js
```

## Konfigurasi Lingkungan

Salin `.env.example` menjadi `.env.local` dan isi kredensial Anda tanpa meng-commit `.env.local` ke Git.

| Variabel | Status | Keterangan |
| :--- | :---: | :--- |
| `DATABASE_URL` | Wajib | Connection string Supabase PostgreSQL Transaction Pooler (port `6543`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Wajib | URL proyek Supabase (`https://<project_ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Wajib | Publishable / Anon Key Supabase |
| `GEMINI_API_KEY` | Wajib (AI live) | Kunci API Google Gemini (`gemini-4-hydrogen` dan `gemini-3.5-flash-lite`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Opsional | Kunci server-only untuk operasi Storage privat |
| `AFILIOPS_PY_ENGINE_URL` | Opsional | Default lokal `http://127.0.0.1:8001` (otomatis fallback ke TypeScript jika tidak aktif) |
| `LUNA_LOCAL_URL` | Opsional | Default lokal `http://127.0.0.1:8000` untuk `BE-Local-Engine` |
| `NEXT_PUBLIC_SITE_URL` | Opsional | URL produksi untuk canonical dan sitemap (diisi otomatis pada Netlify) |
| `RATE_LIMIT_PER_MIN` | Opsional | Batas permintaan per IP per menit (default `45`) |

## Menjalankan di Lokal

Untuk menjalankan aplikasi web saja tanpa Python (fallback TypeScript aktif otomatis):

```bash
npm ci
npm run dev
```

Untuk menyalakan Next.js (`:3000`) sekaligus Python FastAPI (`:8001`), sambil menjaga port `8000` tetap kosong bagi Luna Studio:

```powershell
# Windows (PowerShell)
npm run dev:all
```

```bash
# macOS / Linux
bash scripts/dev-polyglot.sh
```

Buka `http://localhost:3000` di browser atau periksa status ketiga lapisan di `http://localhost:3000/api/health`.

## Verifikasi dan Pengujian

```bash
# TypeScript dan Next.js
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm test            # vitest run (11 file, 70 tes)
npm run build       # next build (45 rute)

# Python FastAPI dan AI Eval
npm run lint:py     # ruff check
npm run test:py     # pytest (24 tes)
npm run eval:py     # evaluasi 20 skenario kepatuhan & keamanan (20/20 lulus)
```

Dokumentasi asal usul logo dan salinan aset SVG/PNG tersedia di `docs/BRAND_STORY.md` dan `docs/brand-assets/`. Panduan penyambungan ke companion lokal Luna Studio ada di `INTEGRATION_GUIDE.md`.

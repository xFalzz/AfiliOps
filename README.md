# AfiliOps (Branch: `AI-Training-Finishing`)

**Engine 2: AI Finishing Trainer & Multi-Brand Affiliate Operations Dashboard** untuk **AfiliOps** (*Autonomous Micro-Influencer Compliance & Commission Escrow Agent* bagi Brand UMKM Indonesia) pada **Tech League 2026/2027 GDGoC IPB University**.

> **Untuk Rekan Tim (`FE-WebPage`, `BE-Local-Engine`) & AI Coding Agents:**
> - Panduan lengkap penggabungan ke website utama, kontrak `CutFixDirective` Luna Studio, dan merge aman ke `main`: baca **[INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md)**.
> - Instruksi dan guardrails khusus AI Coding Agents: baca **[AGENTS.md](./AGENTS.md)**.

---

## 1. Arsitektur Polyglot 3-Lapis (100% Realtime, Zero Dummy Data)

Branch ini dibangun dengan pembagian 3 lapis teknologi agar setiap bahasa mengerjakan domain yang paling tepat, tetap mudah dijalankan secara lokal, dan bebas bentrok port dengan engine rekan tim:

| Lapis | Stack & Versi | Direktori & Port | Tanggung Jawab Inti |
| :--- | :--- | :--- | :--- |
| **1. Web & API Gateway** | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5.9.3` | `src/` (`:3000`) | 4 Portal Role, Smart Auth (`@supabase/ssr`), Supabase Realtime client, dan gerbang tunggal `/api/*` dengan *graceful fallback* otomatis. |
| **2. AI & Finance Engine** | Python `3.12`, FastAPI, Pydantic v2, httpx, pytest, ruff | `engines/afiliops-py/` (`:8001`) | Hybrid Compliance Evaluator (BPOM/F&B/Fashion), Luna `CutFixDirective` & FFmpeg/SRT/WebVTT Compiler, MP4/WebM header inspector, Multi-Marketplace CSV Adapters (TikTok/Shopee/Tokopedia/Lazada), Deterministic IDR Finance (`Decimal` `ROUND_HALF_UP`), Policy Advisor, Autonomous HITL Agent, dan 20-Case AI Training Eval Harness. |
| **3. Database Core** | Supabase PostgreSQL `17` + PLpgSQL + Auth + Storage + Realtime | `supabase/sql/` & `src/db/migrations/` (`0001`-`0010`) | 14 tabel multi-tenant dengan 39 kebijakan RLS aktif, views analitik (`v_brand_campaign_health`, `v_creator_risk_matrix`), exact SQL BPS math, atomic HITL & ledger RPC, RLS self-audit RPC, dan trigger append-only `audit_logs`. |
| **Engine Rekan BE** | `BE-Local-Engine` / Luna Local Studio | Branch `BE-Local-Engine` (`:8000`) | Port `8000` dikhususkan penuh untuk Luna Companion lokal (`LUNA_LOCAL_URL`). |

---

## 2. Fitur Utama yang Sudah Tersedia

### Smart Auth & 4 Portal Berbasis Peran
- **Masuk & Daftar Pintar (`/login`, `/register`, `/onboarding`):** Satu akun otomatis dikenali perannya sesuai kepemilikan brand atau kode undangan tanpa perlu memilih portal secara manual.
- **4 Portal Terpisah:**
  - **Owner Brand (`/dashboard/owner`):** Kendali penuh multi-brand, ringkasan eksekutif AI, persetujuan HITL konten & komisi, laporan komisi CSV, pemeriksaan video per detik, daftar kreator, aturan brand & memori pengecualian, kode undangan tim, dan riwayat aktivitas dengan rollback transaksional.
  - **Admin Operasional (`/dashboard/admin`):** Fokus operasional harian (pemeriksaan video, antrean revisi konten, daftar kreator & tarif, unggah laporan CSV, lamaran kampanye publik, dan riwayat brand).
  - **Kreator & Afiliator (`/dashboard/kreator`):** Satu portal terpadu untuk bergabung ke banyak brand lewat kode undangan atau kampanye publik, mengunggah video dengan Pemeriksa Naskah Instan, membaca catatan revisi per detik + tombol Luna Studio, memantau komisi bersih + kalkulator simulasi, dan mengunduh slip CSV.
  - **Developer Console (`/dashboard/developer`):** Telemetri live 3 lapis stack (`Next.js`, `Python FastAPI :8001`, `Supabase PLpgSQL PG 17`, `Luna :8000`), live endpoint probes (termasuk tombol *Run Python 20-Case Eval*), trace `agent_runs`, inspektor JSON `CutFixDirective`, dan audit stream lintas tenant.

### Keamanan, FinTech Deterministik & UX Siap Produksi
- **Isolasi Multi-Brand Total (`brand_id` + RLS):** Setiap brand terpisah penuh di level PostgreSQL (14/14 tabel dilindungi RLS) dengan 0% tabrakan data antar merek.
- **Zero LLM Arithmetic:** Seluruh perhitungan Rupiah memakai integer eksak (`BigInt` di TS, `int`/`Decimal` half-up di Python, `bigint` di PLpgSQL) lengkap dengan anti CSV formula injection, deteksi `RETURN_SPIKE`, dan `POSTAL_BURST`.
- **Code-Enforced HITL Tier 3 Gate:** Pengiriman revisi konten, penahanan anomali, dan pencairan komisi besar dicegat secara deterministik di kode backend dan kebal *prompt injection*.
- **Multi-Platform Sosial Media Terverifikasi:** Mendukung banyak platform sekaligus (`TikTok`, `Instagram`, `Shopee`, `YouTube`, `Facebook`, `X`) dengan tautan langsung akurat bagi Owner/Admin.
- **Pengaturan Profil Universal:** Tersedia di seluruh 4 portal (upload foto profil ke Supabase Storage `profile-avatars` dengan cek magic bytes, WhatsApp `+62`, bio, zona waktu, multi-sosmed, rekening bank/e-wallet Indonesia, preferensi tema & notifikasi, ganti kata sandi terverifikasi, ekspor data UU PDP JSON, dan keluar semua perangkat).
- **Panduan Kontekstual (`?`) per Peran & Fitur:** Popup panduan 2-panel responsif dengan kunci scroll latar belakang untuk setiap menu di seluruh portal.

---

## 3. Struktur Direktori Utama

```text
.
├── src/
│   ├── app/                  # App Router pages (/login, /register, /onboarding, /dashboard/*) & /api/*
│   ├── components/           # 4-portal UI, ProfileSettingsPanel, HelpGuideModal, SocialPlatformUi
│   ├── db/                   # Drizzle schema, repositories, plpgsql-engine.ts, migrations 0001..0010
│   ├── hooks/                # useSupabaseRealtime.ts
│   ├── lib/                  # env, security, roles, social-platforms, profile-settings, guides, money
│   ├── services/             # python-engine-client, be-bridge, agent/, compliance/, payout/
│   └── proxy.ts              # Next.js 16 Auth Middleware (pengganti middleware.ts)
├── engines/afiliops-py/      # Python 3.12 FastAPI AI, Compliance, Finance, Luna Compiler & Eval Harness
├── supabase/sql/             # Modul sumber PLpgSQL 01..08 (Views, RPC, Triggers, Indexes)
├── scripts/                  # Launcher polyglot (dev-polyglot.ps1 & dev-polyglot.sh)
├── tests/                    # Vitest suites (10 file, 62 tests)
├── INTEGRATION_GUIDE.md      # Panduan merge FE-WebPage, BE-Local-Engine, & main
├── AGENTS.md                 # Instruksi & guardrails untuk AI Coding Agents
└── vercel.services.example.json
```

---

## 4. Konfigurasi Lingkungan (`.env.local`)

Salin `.env.example` menjadi `.env.local` lalu isi variabel berikut (jangan pernah meng-commit `.env.local`):

| Variabel | Wajib | Keterangan |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Connection string Supabase PostgreSQL Transaction Pooler (port `6543`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL project Supabase (`https://<project_ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Publishable / Anon Key Supabase |
| `GEMINI_API_KEY` | Ya (AI Live) | Kunci API Google Gemini (`gemini-4-hydrogen` / `gemini-3.5-flash-lite`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Opsional | Server-only key untuk operasi Storage privat tertentu |
| `AFILIOPS_PY_ENGINE_URL` | Opsional | Default lokal `http://127.0.0.1:8001` (otomatis fallback TS jika tidak menyala) |
| `LUNA_LOCAL_URL` | Opsional | Default lokal `http://127.0.0.1:8000` (khusus `BE-Local-Engine` rekan BE) |
| `NEXT_PUBLIC_MAIN_SITE_URL` | Opsional | URL website utama bila `FE-WebPage` di-host terpisah |
| `RATE_LIMIT_PER_MIN` | Opsional | Default `45` permintaan per menit per IP |

---

## 5. Cara Menjalankan Secara Lokal

### Opsi 1: Mode Standalone Next.js (Paling Cepat untuk Rekan FE)
Tidak memerlukan Python; seluruh fitur dashboard berjalan penuh dengan fallback otomatis:
```bash
npm ci
npm run dev
```

### Opsi 2: Mode Polyglot Penuh (Next.js `:3000` + Python FastAPI `:8001`)
Menyalakan gateway Next.js dan Python AI/Finance Engine secara bersamaan (port `8000` tetap kosong untuk Luna Studio):
- **Windows (PowerShell):**
  ```powershell
  npm run dev:all
  ```
- **macOS / Linux:**
  ```bash
  bash scripts/dev-polyglot.sh
  ```

Buka `http://localhost:3000` (atau cek status seluruh 3 lapis stack di `http://localhost:3000/api/health`).

---

## 6. Verifikasi & Pengujian

### TypeScript & Next.js Gate
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint . (0 error, 0 warning)
npm test            # vitest run (10 files, 62 tests)
npm run build       # next build (37 routes)
```

### Python FastAPI & AI Training Eval Gate
```bash
npm run lint:py     # ruff check
npm run test:py     # pytest (24 tests)
npm run eval:py     # 20-Case AI Training & Safety Evaluation CLI (20/20 pass)
```

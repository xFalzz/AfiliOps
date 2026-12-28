# Panduan Integrasi AfiliOps (`AI-Training-Finishing` -> `FE-WebPage`, `BE-Local-Engine`, & `main`)

Dokumen ini disusun khusus untuk rekan tim **Frontend (`FE-WebPage`)**, **Backend / Local Engine (`BE-Local-Engine`)**, serta **AI Coding Agents** saat menggabungkan branch `AI-Training-Finishing` ke website utama dan branch `main` tanpa konflik, tanpa merusak keamanan database, dan tanpa mengganggu alur dashboard.

---

## 1. Gambaran Cepat Arsitektur (Polyglot 3-Lapis)

Branch `AI-Training-Finishing` adalah **Engine 2 (AI Finishing Trainer & Main Operations Dashboard)** dengan 3 lapis runtime yang saling melengkapi:

| Lapis | Teknologi | Folder | Port Lokal | Peran Utama |
| :--- | :--- | :--- | :---: | :--- |
| **Lapis 1 (Web & Gateway)** | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5.9.3` | `src/` | `3000` | 4 Portal Dashboard (`Owner`, `Admin`, `Kreator & Afiliator`, `Developer`), Auth Supabase, Realtime client, dan gerbang tunggal `/api/*`. |
| **Lapis 2 (AI & Finance Engine)** | Python `3.12`, FastAPI, Pydantic v2, httpx, pytest, ruff | `engines/afiliops-py/` | `8001` | Hybrid Compliance Evaluator, Luna `CutFixDirective` & FFmpeg/SRT Compiler, Multi-Marketplace CSV Adapters, Deterministic IDR Finance, Policy Advisor, dan 20-Case AI Training Eval Harness. |
| **Lapis 3 (Database Core)** | Supabase PostgreSQL `17` + PLpgSQL + Auth + Storage + Realtime | `supabase/sql/` & `src/db/migrations/` | Cloud (`6543` pooler) | Isolasi multi-brand (14 tabel, 39 kebijakan RLS), stored procedures finansial/HITL, views analitik, dan trigger append-only `audit_logs`. |
| **Engine 3 (Rekan BE)** | `BE-Local-Engine` / Luna Local Studio | Branch `BE-Local-Engine` | **`8000` (Disediakan khusus)** | Penyuntingan video lokal (AI Clipper, Subtitle Editor, Trimmer) yang menerima `CutFixDirective`. |

> **Prinsip Anti-Friksi (*Graceful Fallback*):** Jika rekan FE hanya menjalankan `npm run dev` tanpa memasang Python atau menyalakan `engines/afiliops-py` (`:8001`), Next.js otomatis beralih ke fallback TypeScript sehingga seluruh dashboard tetap berjalan normal tanpa error.

---

## 2. Quick Start Lokal & Matriks Port

### Alokasi Port (Jangan Saling Timpa)
- `http://localhost:3000`: Next.js Dashboard & `/api/*` Gateway.
- `http://127.0.0.1:8001`: Python FastAPI AI & Finance Engine (opsional saat dev biasa, wajib jika ingin menguji mode polyglot penuh).
- `http://127.0.0.1:8000`: **Dikhususkan penuh untuk `BE-Local-Engine` / Luna Studio rekan BE** (tidak pernah dipakai oleh branch ini).

### Cara Menjalankan
1. Salin `.env.example` menjadi `.env.local` dan isi variabel wajib (lihat Bagian 3).
2. Install dependensi Node:
   ```bash
   npm ci
   ```
3. Pilih mode jalankan:
   - **Mode Ringkas (khusus rekan FE tanpa Python):**
     ```bash
     npm run dev
     ```
   - **Mode Polyglot Penuh (Next.js `:3000` + Python FastAPI `:8001` sekaligus):**
     - Windows PowerShell:
       ```powershell
       npm run dev:all
       ```
     - macOS / Linux:
       ```bash
       bash scripts/dev-polyglot.sh
       ```
4. Verifikasi cepat di browser atau terminal: buka `GET http://localhost:3000/api/health` dan pastikan `"status": "ok"` serta `"databaseConnected": true`.

---

## 3. Variabel Lingkungan (`.env.local`)

Referensi lengkap ada di `.env.example`. **Jangan pernah meng-commit `.env.local` ke Git.**

| Kategori | Variabel | Keterangan |
| :--- | :--- | :--- |
| **Wajib** | `DATABASE_URL` | Connection string Supabase PostgreSQL Transaction Pooler (port `6543`). |
| **Wajib** | `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase aktif. |
| **Wajib** | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable / Anon Key Supabase (aman untuk browser). |
| **Wajib (AI Live)** | `GEMINI_API_KEY` | Kunci Google Gemini API (`GEMINI_MODEL=gemini-4-hydrogen`, `GEMINI_LITE_MODEL=gemini-3.5-flash-lite`). Jika kosong, otomatis fallback deterministik. |
| **Opsional (Storage Server)** | `SUPABASE_SERVICE_ROLE_KEY` | Hanya di server (jangan pernah diberi prefix `NEXT_PUBLIC_`). |
| **Opsional (Integrasi FE)** | `NEXT_PUBLIC_MAIN_SITE_URL` | URL halaman utama / landing page jika FE di-host pada domain atau subdomain terpisah. |
| **Opsional (Python Engine)** | `AFILIOPS_PY_ENGINE_URL`, `AFILIOPS_PY_TIMEOUT_MS`, `AFILIOPS_PY_ENGINE_KEY` | Default lokal `http://127.0.0.1:8001`. Di produksi/Vercel Services gunakan HTTPS atau Vercel Service Binding. |
| **Opsional (Rekan BE Luna)** | `LUNA_LOCAL_URL`, `LUNA_HEALTH_TIMEOUT_MS`, `LUNA_ALLOW_PROD_COMPANION`, `BE_ENGINE_URL` | Default `LUNA_LOCAL_URL=http://127.0.0.1:8000`. Diblokir otomatis di cloud Vercel (`VERCEL=1`) demi mencegah SSRF. |

---

## 4. Panduan Integrasi untuk Rekan Frontend (`FE-WebPage`)

Seluruh halaman dashboard terisolasi di rute berikut:
- **Publik (Auth):** `/login`, `/register`, `/auth/callback`
- **Terproteksi Sesi:** `/onboarding`, `/dashboard` (auto-redirect sesuai role), `/dashboard/owner`, `/dashboard/admin`, `/dashboard/kreator`, `/dashboard/developer`
- **API Backend:** `/api/*`

Terdapat **2 opsi resmi** untuk menggabungkan `FE-WebPage` dengan dashboard ini:

### Opsi A: Struktur Monorepo / Multi-App di `main` (PALING AMAN, NOL KONFLIK)
Gunakan pola ini jika `FE-WebPage` memakai framework berbeda (Vite, Astro, HTML, atau Next.js terpisah) atau tim ingin deploy landing page dan app dashboard secara terpisah:
```text
AfiliOps/ (branch main)
├── apps/
│   ├── landing/        <-- dari branch FE-WebPage (mis. afiliops.id)
│   └── dashboard/      <-- dari branch AI-Training-Finishing (mis. app.afiliops.id)
└── engines/
    └── luna-local/     <-- dari branch BE-Local-Engine (lokal port 8000)
```
- Di `apps/landing`, arahkan tombol **"Masuk"** ke `${DASHBOARD_URL}/login` dan **"Daftar / Mulai Sekarang"** ke `${DASHBOARD_URL}/register`.
- Di `apps/dashboard/.env.local`, isi `NEXT_PUBLIC_MAIN_SITE_URL` dengan URL landing page.
- Keunggulan: **0% konflik** pada `package.json`, `tsconfig.json`, `globals.css`, dan `next.config.ts`.

### Opsi B: Satu Aplikasi Next.js Gabungan (Jika `FE-WebPage` Juga Memakai Next.js App Router)
Gunakan pola ini jika ingin landing page dan dashboard berjalan pada 1 domain yang sama:
1. Tempatkan halaman landing page di `src/app/page.tsx` (dan route marketing seperti `/fitur`, `/harga`, `/tentang`).
2. Arahkan tombol CTA landing page ke `/login` dan `/register`.
3. **WAJIB PERHATIKAN `src/proxy.ts` (Next.js 16 Middleware):**
   - Saat ini `src/proxy.ts` melindungi seluruh rute kecuali `PUBLIC_PAGE_PATHS = ["/login", "/register", "/auth/callback"]`.
   - Jika menambahkan landing page di `/`, ubah fungsi `isPublicPage(pathname)` agar mengizinkan `pathname === "/"` secara eksak (serta rute marketing lain seperti `/harga`), **bukan** `pathname.startsWith("/")` agar `/dashboard/*` tetap 100% terkunci oleh sesi Supabase Auth.
4. **Isolasi Styling:** Bungkus style khusus landing page dalam class/scope tersendiri (mis. `.landing-page`) atau CSS Module (`landing.module.css`) agar tidak menimpa token desain Arah C+ di `src/app/globals.css`.

---

## 5. Panduan Integrasi untuk Rekan Backend (`BE-Local-Engine` / Luna Studio)

Dashboard ini sudah siap berkomunikasi dengan `BE-Local-Engine` di `http://127.0.0.1:8000` (konfigurasi via `LUNA_LOCAL_URL` dan `BE_ENGINE_URL`).

### A. Endpoint Deteksi Kesehatan (`src/services/be-bridge.ts`)
- Dashboard memanggil `GET /api/local-engine/status` yang melakukan probe HTTP `GET` non-redirect (anti-SSRF loopback-only) ke:
  1. `LUNA_LOCAL_URL` (mis. `http://127.0.0.1:8000`) -> wajib mengembalikan HTTP `2xx` agar status berubah dari `"cloud-sandbox"` menjadi `"local-companion"`.
  2. `${BE_ENGINE_URL}/api/health` (opsional, jika `BE_ENGINE_URL` diisi) -> mengatur flag `beEngineConnected: true`.

### B. Kontrak JSON `CutFixDirective` (Siap Konsumsi Luna Studio)
Disediakan oleh Next.js di `GET /api/submissions/[id]/revision-guide` (Owner/Admin terautentikasi) maupun oleh Python Engine di `POST http://127.0.0.1:8001/v1/compliance/revision-guide`:

```json
{
  "submissionId": "uuid-submission",
  "creatorHandle": "@nadia.glow",
  "version": 1,
  "complianceScore": 55,
  "companionMode": "local-companion",
  "lunaStudioUrl": "http://127.0.0.1:8000",
  "summary": "Ditemukan 1 temuan kepatuhan. Lakukan edit ringan di Luna Studio sesuai rentang waktu tanpa perlu reshoot total.",
  "actionItems": [
    {
      "timestamp": "00:04",
      "suggestedCutRange": "00:03 - 00:06",
      "severity": "CRITICAL",
      "violationQuote": "Serum ini bikin putih permanen!",
      "lunaToolRecommendation": "Full Video Studio / Manual Video Trimmer",
      "safeSubtitleReplacement": "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin."
    }
  ],
  "cutFixDirective": {
    "directiveId": "fix_run12345",
    "sourceRunId": "run-uuid",
    "approvedByHuman": true,
    "lunaStudioUrl": "http://127.0.0.1:8000",
    "operations": [
      {
        "op": "MUTE_AUDIO_RANGE",
        "startSec": 3,
        "endSec": 6,
        "reason": "Hapus/bisukan klaim berisiko (BPOM_OVERCLAIM_PERMANENT) pada 00:04"
      },
      {
        "op": "ADD_OVERLAY_CAPTION",
        "startSec": 3,
        "endSec": 7,
        "reason": "Tambahkan subtitle pengganti aman sesuai panduan",
        "replacementText": "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin."
      }
    ]
  }
}
```

Jenis operasi (`op`) yang valid pada `CutFixDirective`:
- `MUTE_AUDIO_RANGE`: bisukan audio di rentang `[startSec, endSec]`.
- `ADD_OVERLAY_CAPTION`: tampilkan subtitle aman `replacementText` di rentang `[startSec, endSec]`.
- `TRIM_SEGMENT`: potong segmen `[startSec, endSec]`.
- `UPDATE_CAPTION`: sarankan pembaruan teks caption postingan marketplace.

### C. Bonus Utilitas Python untuk `BE-Local-Engine`
Jika rekan BE ingin memakai rencana render FFmpeg atau subtitle `.srt`/`.vtt` siap pakai, Python Engine (`:8001`) sudah menyediakan:
- `POST /v1/video/compile-luna-plan`: mengubah `CutFixDirective` menjadi `lunaJobSteps` dan `ffmpegArgv` tervalidasi.
- `POST /v1/video/parse-subtitles`: parse & ekspor `.srt` / `.vtt`.
- `POST /v1/agent/phase-a/run`: jalankan audit penuh + tambalan subtitle aman + rencana render Luna dalam 1 panggilan.

---

## 6. Aturan Kritis Database & Keamanan Saat Merge ke `main`

1. **Jangan Jalankan `drizzle-kit push` Destruktif ke Supabase Live:** Seluruh skema sudah dikelola oleh 10 migrasi berurutan di `src/db/migrations/0001_*.sql` sampai `0010_*.sql` dan sumber modular di `supabase/sql/01..08`. Perubahan skema baru wajib memakai migrasi *additive* baru (`0011_*.sql`).
2. **Jangan Matikan RLS atau Menghapus Trigger `audit_logs`:** Semua 14 tabel publik memiliki Row-Level Security aktif (39 policy) dan trigger `trg_audit_logs_immutability` yang mencegah penghapusan atau pemalsuan jejak audit. Verifikasi keamanan dapat dicek kapan saja lewat `GET /api/health` (`polyglotStack.plpgsqlCore.rlsSelfCheckPassed: true`).
3. **Pertahankan Kebijakan Zero Dummy Data:** Jangan meng-commit atau men-seed data fiktif ke database produksi. Endpoint `/api/sandbox/seed` hanya untuk kebutuhan pengujian sandbox terisolasi.
4. **Pertahankan Isolasi Multi-Brand:** Semua query operasional wajib terikat pada `brand_id` milik sesi pengguna aktif yang diverifikasi server (`requireBrandAccess`).

---

## 7. Checklist Verifikasi & Troubleshooting Cepat

### Checklist Sebelum Merge ke `main`
Jalankan seluruh perintah berikut dan pastikan semuanya keluar dengan status `0`:
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
Jika lingkungan Python terpasang, jalankan juga:
```bash
npm run lint:py
npm run test:py
npm run eval:py
```

### Troubleshooting Cepat
- **`GET /api/health` menampilkan `pythonEngine.available: false`:** Normal jika Anda menjalankan `npm run dev` saja. Dashboard otomatis memakai fallback TypeScript. Jalankan `npm run dev:all` jika ingin menyalakan Python Engine `:8001`.
- **Halaman landing baru di `/` selalu terpental ke `/login`:** Pastikan `pathname === "/"` sudah ditambahkan pada `isPublicPage()` di `src/proxy.ts`.
- **Error `EADDRINUSE` pada port `3000` atau `8001`:** Pastikan tidak ada instance `next dev` atau `uvicorn` lama yang masih aktif di terminal lain. Port `8000` tidak pernah dipakai oleh dashboard agar bebas bagi Luna Studio.
- **Error hidrasi React di browser yang memakai ekstensi (mis. Grammarly):** Pastikan `suppressHydrationWarning` tetap ada di tag `<html>` dan `<body>` pada `src/app/layout.tsx`.

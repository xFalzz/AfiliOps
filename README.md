# AfiliOps (Branch: `AI-Training-Finishing`)

**Engine 2: AI Finishing Trainer & Main Operations Dashboard** untuk **AfiliOps** (*Autonomous Micro-Influencer Compliance & Commission Escrow Agent* bagi Brand UMKM Lokal) pada **Tech League 2026/2027 GDGoC IPB University**.

## Ruang Lingkup Branch Ini

Sesuai pembagian 3-Engine-in-1 tim AfiliOps:
- **`FE-WebPage` (Ijal):** Landing page informasi produk (`/`) yang mengarahkan pengguna ke Dashboard Utama (`/dashboard`).
- **`BE-Local-Engine` (Daffa):** Backend lokal + Luna Studio AI Canvas Video Editor (`localhost:8000`).
- **`AI-Training-Finishing` (Branch ini, Nawfal):**
  1. **Dashboard Utama AI (`/` & `/dashboard`):** Menganalisis seluruh hasil operasional pengguna (kepatuhan video, skor rata-rata, kebocoran komisi yang dicegah, anomali retur, dan antrean HITL) menjadi ringkasan eksekutif, daftar risiko utama, dan aksi prioritas.
  2. **Autonomous AI Finishing Engine (`src/services/agent/*`):**
     - Multi-turn Tool Calling otonom dengan `@google/genai` (`>= 3.5.0`, Interactions API, `gemini-4-hydrogen` / `gemini-3.5-flash-lite`, zero deprecated `gemini-2.5-*`).
     - Evaluasi Kepatuhan Hibrida (Rulebook BPOM deterministik + semantik parafrase/bahasa gaul + cek brief wajib `GLOW15`/`#ad` + Adaptive Brand Exception Memory).
     - Code-Enforced HITL Policy Interceptor (100% aksi Tier 3 dicegat di kode backend, kebal prompt injection).
     - Real AI Reject-with-Feedback Re-Planning (menyusun ulang draf pesan kreator dan JSON `CutFixDirective` untuk Luna Studio).
     - SSE Live Glass-Box Trace (`/api/submissions/[id]/audit?stream=1`).
  3. **Kompatibilitas Penuh 100% dengan Kontrak `/api/*` milik `BE-Local-Engine`:** Siap berjalan standalone sekarang (Opsi B) sekaligus dapat dihubungkan langsung ke `BE_ENGINE_URL` dan `LUNA_LOCAL_URL`.

## Arsitektur Database (Drizzle ORM + Supabase Free Tier + In-Memory Sandbox)

Repositori ini menggunakan **Drizzle ORM** (`src/db/schema.ts`, 9 tabel relasional PostgreSQL yang 100% sejajar dengan `BE-Local-Engine`) ditambah fallback otomatis **In-Memory `SandboxStore`** (`src/db/store.ts`) saat `DATABASE_URL` belum diisi:
- **Produksi / Staging (Full Free, tanpa kartu kredit):** [Supabase Free Tier](https://supabase.com) (500 MB PostgreSQL + 1 GB Object Storage untuk video uji `<= 12 MB`) atau [Neon Free Tier](https://neon.tech). Cukup isi `DATABASE_URL` di `.env.local` lalu jalankan `npm run db:push`.
- **Demo Juri & Dev Lokal Instan:** Biarkan `DATABASE_URL` kosong; aplikasi otomatis berjalan penuh dengan data simulasi realistis (`GlowSerum Niacinamide 5% Q1`, 5 kreator, 201 order, Rp 2.450.000 kebocoran dicegah, 3 antrean HITL).

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env.local
npm run dev
```

Buka `http://localhost:3000` (atau `http://localhost:3000/dashboard`).

## Daftar Variabel Lingkungan (`.env.example`)

| Variabel | Wajib | Keterangan |
| :--- | :--- | :--- |
| `AI_PROVIDER` | Opsional | `auto` (default), `gemini`, atau `sandbox` |
| `GEMINI_API_KEY` | Opsional | Kunci API Google AI Studio untuk eksekusi live Interactions API |
| `GEMINI_MODEL` | Opsional | Default `gemini-4-hydrogen` (mendukung `gemini-helium`) |
| `GEMINI_LITE_MODEL` | Opsional | Default `gemini-3.5-flash-lite` |
| `DATABASE_URL` | Opsional | Connection string PostgreSQL (Supabase/Neon Free Tier) |
| `LUNA_LOCAL_URL` | Opsional | Default `http://127.0.0.1:8000` (Companion Mode lokal, nonaktif otomatis di Vercel) |
| `BE_ENGINE_URL` | Opsional | URL lokal opsional menuju `BE-Local-Engine` |
| `RATE_LIMIT_PER_MIN` | Opsional | Default `45` permintaan per menit per IP |

## Kontrak API Utama (`/api/*`)

- `GET /api/health` dan `GET /api/local-engine/status`
- `POST /api/sandbox/seed` (reset data simulasi)
- `GET` / `POST /api/dashboard/ai-summary` (Analisis Eksekutif AI atas seluruh hasil user)
- `GET` / `POST /api/campaigns`, `GET` / `PATCH /api/campaigns/[id]/policy`, `POST /api/campaigns/[id]/reconcile`
- `GET /api/creators`, `GET` / `POST` / `DELETE /api/exceptions`
- `GET /api/submissions`, `POST /api/submissions/upload` (validasi magic bytes MP4/WebM & maks 12 MB), `GET /api/submissions/[id]`
- `POST /api/submissions/[id]/audit` (JSON & SSE `?stream=1`), `GET /api/submissions/[id]/revision-guide` (`CutFixDirective`)
- `GET /api/approvals`, `POST /api/approvals/[id]/decision`, `POST /api/approvals/[id]/rollback`
- `GET /api/payout-batches`, `GET /api/payout-batches/[id]/slip` (CSV aman formula injection), `GET /api/audit-logs`

## Pengujian & Verifikasi

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

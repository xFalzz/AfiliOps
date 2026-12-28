# AfiliOps (Branch: `AI-Training-Finishing`)

**Engine 2: AI Finishing Trainer & Main Operations Dashboard** untuk **AfiliOps** (*Autonomous Micro-Influencer Compliance & Commission Escrow Agent* bagi Brand UMKM Lokal) pada **Tech League 2026/2027 GDGoC IPB University**.

## Arsitektur Realtime (Zero Dummy Data)

Branch ini berjalan **100% realtime di atas Supabase**:
- **Autentikasi Nyata (`@supabase/ssr`):** Halaman `/login`, `/register`, dan `/auth/callback` memakai **Supabase Auth** dengan refresh sesi pada `src/proxy.ts` (Next.js 16) dan verifikasi sesi server di setiap endpoint `/api/*`.
- **Database PostgreSQL + Drizzle ORM (`src/db/schema.ts`, `src/db/repository.ts`):** 9 tabel relasional (`campaigns`, `creators`, `submissions`, `agent_runs`, `tool_call_logs`, `approval_requests`, `brand_exceptions`, `payout_batches`, `audit_logs`) dengan isolasi `owner_id`, **Row-Level Security (RLS)**, dan **Transactional Rollback** berbasis `audit_logs.payload_before`.
- **Supabase Realtime (`postgres_changes`):** Seluruh 9 tabel diaktifkan pada publikasi `supabase_realtime` (`REPLICA IDENTITY FULL`) dan dipantau oleh `src/hooks/useSupabaseRealtime.ts`.
- **Supabase Storage Privat (`creator-videos`):** Upload video MP4/WebM (`<= 12 MB`, verifikasi magic bytes) tersimpan di bucket privat per akun dan diputar lewat Signed URL.
- **Full-Width Operations Dashboard Shell:** Layout sidebar kiri permanen (collapsible di desktop, off-canvas drawer di mobile) + topbar status realtime + canvas penuh untuk `Dashboard AI`, `Audit Video`, `Direktori Kreator`, `Rekonsiliasi Komisi`, `Antrean HITL`, `Kebijakan & Memori`, dan `Audit Log`.

## Konfigurasi Lingkungan (`.env.local`)

Salin `.env.example` ke `.env.local` dan lengkapi kunci berikut:

| Variabel | Wajib | Keterangan |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Connection string Supabase PostgreSQL (Transaction Pooler port `6543`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL project Supabase (`https://<project_ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Publishable / Anon Key dari *Supabase Dashboard -> Project Settings -> API* |
| `GEMINI_API_KEY` | Ya (AI Live) | Kunci API Google AI Studio (`@google/genai` Interactions API) |
| `GEMINI_MODEL` | Opsional | Default `gemini-4-hydrogen` |
| `GEMINI_LITE_MODEL` | Opsional | Default `gemini-3.5-flash-lite` |
| `LUNA_LOCAL_URL` | Opsional | Default `http://127.0.0.1:8000` (Companion Mode lokal) |
| `RATE_LIMIT_PER_MIN` | Opsional | Default `45` permintaan per menit per IP |

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000` (otomatis diarahkan ke `/login` bila belum masuk, lalu ke `/dashboard` setelah login).

## Verifikasi & Pengujian

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

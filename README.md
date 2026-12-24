# AfiliOps

**Autonomous Micro-Influencer Compliance & Commission Escrow Agent** untuk Brand UMKM Lokal (Next.js App Router + TypeScript strict + Drizzle ORM/PostgreSQL + Zod + `@google/genai`).

## Arsitektur Backend (`BE-Local-Engine`)

Branch ini menyediakan fondasi backend API, skema database PostgreSQL (9 tabel inti + *append-only* `audit_logs`), integrasi **Luna Companion Mode** (Engine 3), mesin **Fase A** (*Pre-Publish Multimodal Video Compliance*), mesin **Fase B** (*Post-Campaign CSV Reconciliation & Deterministic Payout Escrow — Zero LLM Arithmetic*), dan **Code-Enforced HITL Policy Gate**.

### Endpoint API Utama
- `GET /api/health` — Liveness check backend.
- `GET /api/local-engine/status` — Deteksi status Luna Local Studio dengan *graceful fallback* otomatis ke `cloud-sandbox` pada Vercel.
- `POST /api/submissions/upload` — Upload draf video `.mp4` (validasi ketat MIME + *magic bytes* ISO BMFF `ftyp` + batas 12 MB) dengan auto-increment `version` untuk revisi (`parentSubmissionId`).
- `GET /api/submissions/[id]/revision-guide` — Pemetaan temuan pelanggaran *timestamp* Fase A menjadi panduan edit (`actionItems`) untuk Luna Studio.
- `POST /api/submissions/[id]/audit` — Eksekusi Fase A (*compliance evaluation* + *Brand Exception Memory* + *Code-Enforced HITL*).
- `POST /api/campaigns/[id]/reconcile` — Eksekusi Fase B (*CSV parsing*, deteksi anomali, kalkulasi komisi `bigint` IDR deterministik, kunci idempotensi).
- `GET /api/campaigns/[id]/policy` & `PATCH /api/campaigns/[id]/policy` — Baca/ubah *Autonomy Policy Sliders*.
- `GET /api/approvals`, `POST /api/approvals/[id]/decision`, `POST /api/approvals/[id]/rollback` — Antrean HITL (*Approve*, *Override + Brand Exception Memory*, *Reject-with-Feedback Re-plan*, dan *Safe Rollback*).
- `GET /api/payout-batches` & `GET /api/payout-batches/[id]/slip` — Rekap batch & ekspor CSV Slip Komisi tahan *formula-injection*.
- `GET /api/audit-logs` — Pembacaan log audit *append-only*.

## Setup Lokal

1. Salin `.env.example` menjadi `.env.local` lalu sesuaikan variabel environment.
2. Instal dependensi:
   ```bash
   npm install
   ```
3. Jalankan verifikasi dan pengujian:
   ```bash
   npm run typecheck
   npm run lint
   npm run test:coverage
   npm run build
   ```
4. *(Opsional)* Jalankan migrasi Drizzle setelah `DATABASE_URL` Supabase tersedia:
   ```bash
   npm run db:migrate
   ```

## Lisensi & Atribusi

> **Local Media Companion:** Fitur pemotongan video (*AI Clipper*) dan penyuntingan lokal (*Video Studio*) pada mode lokal terintegrasi dengan [Luna](https://github.com/miqdadbadjuber/luna) (berlisensi AGPL-3.0-or-later) sebagai *companion engine* terpisah yang berjalan di mesin pengguna (`localhost:8000`).

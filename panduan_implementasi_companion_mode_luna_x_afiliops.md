# AfiliOps — Spesifikasi Backend & Local Engine 3 (Luna Companion Mode)

> **Target Pengguna Dokumen:** Backend & Local Engine Lead (serta AI Coding Agent / Antigravity).  
> **Ruang Lingkup (Scope):** Hanya mencakup setup **Engine 3 (Luna Local)** dan **Backend API AfiliOps (Next.js App Router / TypeScript)** yang menghubungkan alur video dengan Fase A (*Pre-Publish Multimodal Video Compliance*).  
> **Di Luar Ruang Lingkup (Out of Scope):** Landing Page (Engine 1), desain UI/UX, dan komponen React Frontend (cukup sediakan kontrak API di bawah untuk tim Frontend).

---

## 1. Konsep Arsitektur: Opsi 1 (Companion Mode)

Pada mode ini, **Luna** berjalan secara mandiri di mesin lokal (`http://127.0.0.1:8000`) **tanpa memodifikasi kode inti Luna**. Pendekatan ini dipilih untuk:
1. Mempercepat waktu pengerjaan menuju batas submit.
2. Menghindari isu CORS/CSRF bawaan Luna.
3. Menjaga kepatuhan lisensi **AGPL-3.0** dan kejelasan **Lembar Orisinalitas** (Luna diposisikan secara transparan sebagai *open-source local media companion*).

### Alur Data (Backend Perspective)
```text
[Luna Local :8000] ──(Export MP4 <= 12MB, 10-20s)──> [POST /api/submissions/upload]
                                                               │
                                                               ▼
                                                   [Fase A: Gemini Audit]
                                                               │
                                            ┌──────────────────┴──────────────────┐
                                            ▼                                     ▼
                                   [APPROVED / LOLOS]                   [VIOLATION / HITL]
                                                                                  │
                                                                                  ▼
                                                      [GET /api/submissions/:id/revision-guide]
                                                                                  │
                                                               (Instruksi potong/subtitle untuk Luna)
                                                                                  │
                                                                                  ▼
                                                   [User Edit di Luna -> Upload Revisi v2]
```

---

## 2. Setup & Konfigurasi Engine 3 (Luna Local)

### 2.1 Instalasi Cepat (Tanpa Ubah Kode Inti)
Jalankan salah satu perintah berikut di mesin lokal untuk demo:

* **Windows (PowerShell):**
  ```powershell
  irm https://raw.githubusercontent.com/miqdadbadjuber/luna/main/install.ps1 | iex
  ```
* **macOS / Linux:**
  ```bash
  curl -fsSL https://raw.githubusercontent.com/miqdadbadjuber/luna/main/install.sh | sh
  ```

### 2.2 Konfigurasi `.env` Luna
Pastikan pengaturan berikut aktif di folder instalasi Luna (`%USERPROFILE%\Luna\.env` atau `~/Luna/.env`):
```env
LUNA_PORT=8000
# Gunakan mode lokal tanpa API key untuk AI Clipper (YouTube Captions + Local Scorer)
# Pastikan folder output mudah diakses saat demo
MEDIA_STORAGE_DIR=media-vault
```

### 2.3 Aturan Output Video untuk AfiliOps
Agar kompatibel dengan batas Fase A AfiliOps:
* **Format:** `.mp4` (H.264 / AAC)
* **Durasi ideal:** `10 – 20 detik`
* **Ukuran maksimal:** `<= 12 MB`

---

## 3. Environment Variables (Backend AfiliOps)

Tambahkan variabel berikut ke `.env.local` (lokal) dan Environment Variables di Vercel (produksi):

```env
# URL Luna saat berjalan di localhost (kosongkan di Vercel)
LUNA_LOCAL_URL=http://127.0.0.1:8000

# Timeout pengecekan health-check Luna dalam milidetik (jaga agar cepat)
LUNA_HEALTH_TIMEOUT_MS=800
```

---

## 4. Kontrak API Backend (Untuk Tim Frontend)

Berikut 3 endpoint/penyesuaian backend yang perlu dibangun di Next.js App Router (`src/app/api/...`).

### 4.1 Cek Status Local Engine (Graceful Fallback untuk Vercel)
Digunakan Frontend untuk menentukan apakah tombol **"Buka Luna Studio (Local)"** aktif atau menampilkan status *"Mode Cloud Sandbox"*.

* **Endpoint:** `GET /api/local-engine/status`
* **Logika Backend:**
  1. Jika `process.env.VERCEL === "1"` atau `LUNA_LOCAL_URL` tidak diset, langsung kembalikan `available: false` (jangan lakukan `fetch` ke `127.0.0.1` dari server Vercel).
  2. Jika berjalan di lokal, lakukan `fetch(LUNA_LOCAL_URL)` dengan `AbortSignal.timeout(800)`.
  3. Kembalikan JSON berikut:

```json
// Response 200 OK (Saat Luna menyala di lokal)
{
  "available": true,
  "mode": "local-companion",
  "engineName": "Luna Local Studio",
  "studioUrl": "http://127.0.0.1:8000",
  "capabilities": ["ai-clipper", "video-studio", "subtitle-editor", "manual-trimmer"]
}
```

```json
// Response 200 OK (Saat di Vercel / Luna mati)
{
  "available": false,
  "mode": "cloud-sandbox",
  "engineName": "Luna Local Studio",
  "studioUrl": null,
  "message": "Local Engine tidak terdeteksi. Gunakan upload langsung atau 3 sampel video bawaan."
}
```

---

### 4.2 Upload Video & Tracking Revisi (Fase A)
Menangani upload MP4 dari kreator atau hasil export Luna, termasuk mendukung **Revisi v2** setelah diedit ulang di Luna.

* **Endpoint:** `POST /api/submissions/upload` (`multipart/form-data`)
* **Payload Form-Data:**
  * `file`: File `.mp4` (Wajib, validasi ketat: `mimeType === "video/mp4"`, `size <= 12 * 1024 * 1024`).
  * `campaignId`: `string` (UUID kampanye).
  * `creatorId`: `string` (UUID kreator).
  * `caption`: `string` (Caption video).
  * `sourceEngine`: `"direct_upload" | "luna_companion"` (Opsional, default `"direct_upload"`).
  * `parentSubmissionId`: `string | null` (Opsional, diisi jika ini adalah upload **Revisi v2** hasil edit dari Luna).
* **Validasi Backend (Zod):**
  * Tolak dengan `400 Bad Request` jika ukuran > 12 MB atau bukan `.mp4`.
  * Simpan file ke Supabase Storage, catat metadata ke tabel `submissions` (termasuk `version` yang otomatis naik jika `parentSubmissionId` ada).

---

### 4.3 Generator Panduan Revisi untuk Luna Studio
Setelah Fase A (`inspect_creator_submission` & `evaluate_compliance_rules`) mendeteksi pelanggaran (misalnya *overclaim* di detik `00:08`), endpoint ini mengubah hasil audit menjadi instruksi praktis untuk dieksekusi user di Luna Studio.

* **Endpoint:** `GET /api/submissions/[id]/revision-guide`
* **Response 200 OK:**

```json
{
  "submissionId": "sub_12345",
  "status": "NEEDS_REVISION",
  "lunaStudioUrl": "http://127.0.0.1:8000",
  "summary": "Ditemukan 1 pelanggaran overclaim. Lakukan edit ringan di Luna Studio tanpa perlu reshoot.",
  "actionItems": [
    {
      "timestamp": "00:08",
      "suggestedCutRange": "00:07 - 00:10",
      "severity": "CRITICAL",
      "violationQuote": "Putih permanen dalam 3 hari!",
      "lunaToolRecommendation": "Full Video Studio / Manual Video Trimmer",
      "safeSubtitleReplacement": "Membantu mencerahkan kulit secara bertahap dengan pemakaian rutin."
    }
  ]
}
```

---

## 5. Penyesuaian Skema Database (Drizzle / PostgreSQL)

Tambahkan 2 kolom opsional pada tabel `submissions` yang sudah ada agar alur Companion Mode tercatat rapi di Audit Log:

```sql
ALTER TABLE submissions
ADD COLUMN IF NOT EXISTS source_engine VARCHAR(32) DEFAULT 'direct_upload',
ADD COLUMN IF NOT EXISTS parent_submission_id UUID REFERENCES submissions(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;
```

---

## 6. Task Checklist untuk Antigravity

Gunakan daftar tugas ini secara berurutan saat mengeksekusi di Antigravity:

- [ ] **Task 1:** Buat route `src/app/api/local-engine/status/route.ts` dengan deteksi environment Vercel (`process.env.VERCEL`) dan `AbortSignal.timeout(800)` untuk pengecekan lokal.
- [ ] **Task 2:** Tambahkan kolom `source_engine`, `parent_submission_id`, dan `version` pada skema Drizzle (`submissions`) lalu jalankan migrasi.
- [ ] **Task 3:** Perbarui endpoint `POST /api/submissions/upload` dengan validasi Zod ketat (`video/mp4`, maks `12 MB`) serta logika auto-increment `version` saat `parentSubmissionId` dikirim.
- [ ] **Task 4:** Buat route `src/app/api/submissions/[id]/revision-guide/route.ts` yang memetakan hasil pelanggaran timestamp dari Fase A menjadi format `actionItems` untuk Luna Studio.
- [ ] **Task 5:** Tambahkan unit test (Vitest) untuk:
  - Validasi penolakan file > 12 MB / non-MP4.
  - Fallback `GET /api/local-engine/status` saat `VERCEL=1`.
  - Mapping `revision-guide` dari data pelanggaran dummy.

---

## 7. Catatan Kepatuhan Lisensi & Orisinalitas

Cantumkan baris berikut di `README.md` repositori utama AfiliOps:
> **Local Media Companion:** Fitur pemotongan video (*AI Clipper*) dan penyuntingan lokal (*Video Studio*) pada mode lokal terintegrasi dengan [Luna](https://github.com/miqdadbadjuber/luna) (berlisensi AGPL-3.0-or-later) sebagai *companion engine* terpisah yang berjalan di mesin pengguna (`localhost:8000`).
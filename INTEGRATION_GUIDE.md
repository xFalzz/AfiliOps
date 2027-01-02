# Panduan Integrasi Runtime AfiliOps

Dokumen ini menjelaskan cara menyambungkan aplikasi utama di branch `main` dengan dua mesin pendukung opsional: Python FastAPI Engine (`engines/afiliops-py/`, port `8001`) dan companion lokal Luna Studio (`BE-Local-Engine`, port `8000`).

## Pembagian Port Lokal

Agar tidak saling menimpa saat dijalankan bersamaan di satu komputer:

- `http://localhost:3000` menjalankan aplikasi Next.js (landing page, dasbor, dan API gateway `/api/*`).
- `http://127.0.0.1:8001` menjalankan Python FastAPI Engine (`engines/afiliops-py/`).
- `http://127.0.0.1:8000` disisakan khusus untuk `BE-Local-Engine` / Luna Studio.

Jika Python Engine (`:8001`) tidak dinyalakan, Next.js otomatis memakai implementasi TypeScript di `src/services/` sehingga seluruh alur aplikasi tetap berjalan normal.

## Kontrak Integrasi Luna Studio (`:8000`)

Aplikasi web berkomunikasi dengan Luna Studio lokal melalui dua endpoint berikut:

- `GET /api/local-engine/status` memeriksa ketersediaan `LUNA_LOCAL_URL` (hanya mengizinkan alamat loopback `127.0.0.1` atau `localhost` untuk mencegah SSRF). Di lingkungan cloud (`VERCEL=1`, `NETLIFY=true`, atau `DEPLOY_ID`), pemeriksaan loopback diblokir otomatis kecuali `LUNA_ALLOW_PROD_COMPANION=1` dipasang secara sengaja di mesin demo lokal.
- `GET /api/submissions/[id]/revision-guide` menghasilkan panduan revisi dan payload JSON `CutFixDirective` yang berisi daftar operasi edit video per detik:
  - `MUTE_AUDIO_RANGE` untuk membisukan klaim berisiko pada rentang detik tertentu.
  - `ADD_OVERLAY_CAPTION` untuk menempelkan teks layar pengganti yang aman.
  - `TRIM_SEGMENT` untuk memotong segmen video.
  - `UPDATE_CAPTION` untuk memperbarui deskripsi postingan.

Saat Luna berjalan di port `8000`, dasbor Owner, Admin, dan Kreator menampilkan tombol pintas untuk membuka Luna Studio secara langsung beserta arahan perbaikan per detik.

## Menjalankan Mode Polyglot Penuh

1. Pastikan `.env.local` sudah diisi (minimal `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
2. Pasang dependensi Node dengan `npm ci`.
3. Jalankan `npm run dev:all` di Windows PowerShell atau `bash scripts/dev-polyglot.sh` di macOS/Linux.
4. Periksa `GET http://localhost:3000/api/health` dan pastikan `databaseConnected: true`, `plpgsqlCore.rlsSelfCheckPassed: true`, serta `pythonEngine.available: true`.

## Menjalankan Python Engine di Cloud (Opsional)

Pada deploy Netlify (`https://afiliops.netlify.app`), aplikasi berjalan menggunakan fallback TypeScript bawaan. Bila ingin mengaktifkan Python FastAPI Engine di cloud, deploy folder `engines/afiliops-py/` ke layanan hosting Python ber-HTTPS (misalnya Railway, Render, atau Cloud Run), lalu isi `AFILIOPS_PY_ENGINE_URL=https://<host-anda>` dan `AFILIOPS_PY_ENGINE_KEY=<shared-secret>` pada environment variables Netlify. Alamat remote wajib menggunakan `https://`; alamat IP privat dan metadata cloud ditolak otomatis oleh guard di `src/services/python-engine-client.ts`.

## Aturan Database dan Keamanan

- Jangan jalankan `drizzle-kit push` yang bersifat destruktif pada database Supabase produksi; tambahkan perubahan skema baru lewat file migrasi SQL aditif berikutnya (`0011_*.sql` dan seterusnya).
- Jangan matikan Row Level Security pada 14 tabel publik maupun trigger `trg_audit_logs_immutability` pada `audit_logs`.
- Setiap fungsi SQL dengan `SECURITY DEFINER` harus tetap mengunci `SET search_path = public, pg_temp`.
- Semua perhitungan uang Rupiah harus tetap memakai integer exact (`BigInt` / `Decimal` / `bigint`), tidak boleh diubah menjadi floating point atau didelegasikan ke output teks model AI.

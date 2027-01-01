# AfiliOps Landing Page & Interactive Showcase (`apps/landing`)

Frontend publik (Engine 1) untuk **AfiliOps** pada branch `FE-WebPage`. Proyek ini ditempatkan di dalam `apps/landing/` sesuai **Opsi A** pada `INTEGRATION_GUIDE.md` agar 0% konflik saat digabungkan ke branch `main` bersama branch `AI-Training-Finishing` (Dashboard & Gateway) dan `BE-Local-Engine` (Luna Companion).

## Menjalankan Secara Lokal

Port default diatur ke **`3001`** agar tidak bentrok dengan:
- Dashboard Next.js (`AI-Training-Finishing`): `:3000`
- Python FastAPI Engine: `:8001`
- Luna Local Studio (`BE-Local-Engine`): `:8000`

```bash
cd apps/landing
cp .env.example .env.local
npm ci
npm run dev
```

Buka `http://localhost:3001`.

## Variabel Lingkungan

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_DASHBOARD_URL` | `http://localhost:3000` | URL dasar aplikasi dashboard (`AI-Training-Finishing`). Seluruh CTA **Masuk** dan **Daftar** mengarah ke `/login` dan `/register` pada URL ini. |
| `NEXT_PUBLIC_SITE_URL` | domain produksi Vercel, lalu `http://localhost:3001` | URL publik landing page untuk canonical, sitemap, dan Open Graph. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | kosong | Email kontak publik. Jika kosong, tautan Kontak mengarah ke GitHub Issues. |

Untuk tombol balik **"Beranda Utama"** di halaman `/login` dan `/register` pada dashboard, isi `NEXT_PUBLIC_MAIN_SITE_URL` di sisi dashboard dengan URL landing page ini.

## Verifikasi Kualitas

```bash
cd apps/landing
npm run typecheck
npm run lint
npm test
npm run build
```

`npm test` memakai test runner bawaan Node dan membutuhkan Node 22.18 atau lebih baru.

## Deploy ke Vercel

1. Hubungkan repositori `xFalzz/AfiliOps` (branch `FE-WebPage` atau `main`).
2. Atur **Root Directory** proyek Vercel menjadi `apps/landing`.
3. Tambahkan Environment Variable `NEXT_PUBLIC_DASHBOARD_URL` dengan URL produksi dashboard (contoh: `https://dashboard-anda.vercel.app`). Build produksi sengaja gagal jika variabel ini kosong.
4. Isi `NEXT_PUBLIC_SITE_URL` setelah domain landing page terdaftar.

## Atribusi & Penafian

> **Local Media Companion:** Fitur pemotongan video (AI Clipper) dan penyuntingan lokal (Video Studio) pada mode lokal terintegrasi dengan [Luna](https://github.com/miqdadbadjuber/luna) (berlisensi AGPL-3.0-or-later) sebagai companion engine terpisah yang berjalan di mesin pengguna (`localhost:8000`).

> **Penafian:** AfiliOps berperan sebagai pre-screening compliance copilot berbasis Brand Rulebook internal dan bukan putusan hukum regulator.

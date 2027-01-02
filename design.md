# AfiliOps Design System

Arah visual AfiliOps menggabungkan halaman publik bergaya editorial kinetik dengan ruang kerja dasbor multi-brand yang ringkas dalam mode terang dan gelap. Kedua area berbagi satu palet merek dan satu pasangan font, tetapi dimuat melalui dua root layout terpisah (`src/app/(landing)/landing.css` dan `src/app/(dashboard)/dashboard.css`) agar skala tipografi landing tidak mengganggu kepadatan dasbor.

Dial tampilan:
- Halaman publik (`/` dan `/simulator`): `ENERGY 2 / RHYTHM 3 / MOTION 2`
- Auth dan dasbor (`/login`, `/register`, `/dashboard/*`): `ENERGY 1 / RHYTHM 2 / MOTION 1`

## Palet Warna

Palet dibatasi pada biru utama, putih, hitam, dan abu netral agar sorotan hanya muncul pada tindakan utama dan status penting. Warna merah dihindari pada komponen UI operasional (ikon asli platform media sosial tetap memakai warna resminya).

```css
:root {
  --brand-primary: #2373f4;
  --brand-primary-hover: #1a5fd0;
  --surface-canvas-light: #f5f5f7;
  --surface-card-light: #ffffff;
  --ink-primary-light: #1d1d1f;
  --surface-canvas-dark: #0a0a0c;
  --surface-card-dark: #141418;
  --ink-primary-dark: #f4f5f7;
}
```

Biru gelap `#1A5FD0` dipakai untuk teks tautan kecil dan state hover di atas putih agar kontras tetap berada di atas ambang WCAG 2.1 AA (`>= 4.5:1`).

## Tipografi

- Judul dan teks antarmuka menggunakan `Inter Tight` (400, 500, 600, 700) dengan tracking rapat pada heading besar (`-0.025em` sampai `-0.03em`).
- Nilai komisi Rupiah, skor kepatuhan, penanda detik video, dan kode undangan menggunakan `IBM Plex Mono` dengan `font-variant-numeric: tabular-nums` agar deret angka rata vertikal.
- Penulisan merek selalu menggunakan kapitalisasi `AfiliOps`.

## Tata Letak dan Responsivitas

Seluruh halaman mengikuti tiga rentang tata letak terpisah: ponsel (`360px` sampai `640px`), tablet dan laptop kecil (`641px` sampai `1024px`), serta desktop (`>= 1025px`), termasuk penyesuaian tinggi layar laptop Windows (`600px` sampai `740px`).

- Navigasi publik memakai bar melayang bergaya kaca buram (dengan `-webkit-backdrop-filter` ditulis sebelum `backdrop-filter` untuk kompiler Turbopack/LightningCSS) dan menu mobile berlabel `Menu`.
- Sidebar dasbor menyusut menjadi drawer geser pada lebar `<= 1024px` dengan penguncian scroll latar belakang, penutupan via `Escape`, serta scroll internal `.rail-surface` pada layar pendek.
- Seluruh target sentuh interaktif pada ponsel memenuhi minimal `44 x 44 px`, dan seluruh tabel data berada dalam pembungkus scroll horizontal lokal agar halaman tidak pernah bergeser menyamping.
- Gerbang transisi pasca-footer pada halaman utama hanya tampil pada desktop (`>= 1025px`) dan langsung mengarahkan ke `/login` dalam tab yang sama.

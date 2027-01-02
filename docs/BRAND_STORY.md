# Asal Usul Logo dan Panduan Identitas Merek AfiliOps

Dokumen ini mencatat alasan perancangan, geometri vektor, pilihan warna, dan aturan penggunaan identitas visual AfiliOps. Penulisan resmi merek selalu memakai kapitalisasi tepat `AfiliOps` (bukan `afiliops`, `Afiliops`, atau `AFILIOPS`).

Catatan: isi dokumen ini menjelaskan konsep desain identitas visual AfiliOps, bukan riwayat pendirian badan usaha.

## 1. Latar Belakang Desain

Pemilik brand UMKM di Indonesia sehari-hari bekerja dengan banyak kreator dan afiliator di TikTok, Instagram, dan marketplace. Ada dua sumber masalah yang terus muncul di lapangan.

Pertama, risiko klaim berlebihan sebelum video tayang. Satu kalimat pendek seperti "putih permanen dalam 3 hari" tanpa penafian bisa memicu penghapusan konten, pengurangan poin toko, hingga pembekuan akun jualan. Kedua, sengketa hitungan komisi. Ketika pesanan batal dan retur tidak dipisahkan dari laporan penjualan, brand menanggung selisih bayar sementara kreator meragukan transparansi hitungannya.

Logo AfiliOps dirancang dari pertemuan dua kepentingan tersebut: pihak brand dan pihak kreator bertemu pada satu titik pemeriksaan aturan yang jelas serta keputusan akhir manusia. Karena itu bentuknya menghindari ikon AI generik seperti bintang kilau, robot, atau gradien pelangi, dan memilih tanda geometris sederhana yang tahan dipakai di antarmuka kerja sehari-hari.

## 2. Arti Bentuk (Geometri Split-A dan Precision-O)

Monogram AfiliOps disusun di atas grid `64 x 64` unit dengan sudut wadah `rx = 16` (rasio 25%, bentuk squircle). Empat unsur utamanya memiliki fungsi visual berikut:

### Bilah Kiri Miring: Sisi Brand dan Aturan
Koordinat vektor `M27.2 12.5 H30.6 V25.5 L20.2 51 H11.2 L27.2 12.5 Z` mewakili pemilik brand UMKM, panduan klaim produk (BPOM, penafian jenis kulit, bahan produk), serta pencatatan komisi. Dasarnya selebar `9.0` unit pada `y = 51` dan menanjak lurus menuju puncak.

### Bilah Kanan Miring: Sisi Kreator dan Afiliator
Koordinat vektor `M33.4 12.5 H36.8 L52.8 51 H43.8 L33.4 25.5 V12.5 Z` adalah cerminan simetris dari bilah kiri pada sumbu `x = 32`. Bentuk ini mewakili kerja kreator dan afiliator yang bergerak menuju tujuan yang sama: konten yang kuat menjual sekaligus aman tayang. Proporsi simetris 1:1 menegaskan posisi kemitraan yang setara.

### Celah Vertikal di Puncak (Split-A)
Puncak huruf A sengaja tidak ditutup menjadi segitiga padat, melainkan diberi celah selebar `2.8` unit di pusat (`x = 30.6` sampai `x = 33.4`). Celah ini melambangkan jendela pemeriksaan draf video sebelum tayang sekaligus pemisahan data antar brand agar ruang kerja satu merek tidak bercampur dengan merek lain.

### Lingkaran di Bawah Tengah (Precision-O)
Elemen `<circle cx="32" cy="45.2" r="5" />` membentuk huruf O (Ops) sekaligus menggantikan garis palang huruf A (Afili), sehingga inisial A dan O terbaca dalam satu tanda ringkas. Lingkaran ini melambangkan tiga hal dalam alur kerja AfiliOps: titik persetujuan manusia sebelum revisi atau pencairan berjalan, penahanan komisi sampai status pesanan bersih dari batal dan retur, serta pin penanda detik pada linimasa pemeriksaan video.

### Bingkai Squircle (`rx = 16`)
Rasio sudut `25%` memberi kesan instrumen kerja yang rapi tanpa terlalu kaku (`0px`) atau terlalu bulat seperti kapsul penuh. Pada varian terbalik untuk latar gelap, ditambahkan garis dalam tipis `1px` (`stroke-opacity: 0.12`, `rx = 12.5`) agar kontur ikon tetap terbaca jelas tanpa efek glow.

## 3. Pilihan Warna

Palet dibatasi pada tiga warna inti (biru, putih, hitam) dan satu turunan biru gelap khusus untuk teks tautan kecil serta keadaan hover.

| Peran | Nama Warna | HEX | RGB | Fungsi Penggunaan |
| :--- | :--- | :--- | :--- | :--- |
| Primary | AfiliOps Trust Blue | `#2373F4` | `35, 115, 244` | Wadah ikon utama, tombol aksi utama, indikator kemajuan, dan sorotan aktif. |
| Hover / teks kecil | Deep Ops Blue | `#1A5FD0` | `26, 95, 208` | Menjaga kontras WCAG AA (`>= 5.7:1` di atas putih) untuk tautan kecil, badge penting, dan hover. |
| Permukaan terang | Pure White | `#FFFFFF` | `255, 255, 255` | Kartu informasi, tabel komisi, dan kanvas baca bersih (didampingi `#F5F5F7` sebagai latar halaman). |
| Kontras utama | Obsidian Black | `#000000` | `0, 0, 0` | Tipografi utama (`#1D1D1F`), panggung pemeriksa video gelap (`#0C0D10`), footer, dan cetakan monokrom. |

AfiliOps sengaja tidak memakai aksen merah tajam atau gradien ungu-neon. Peringatan konten di dasbor dirancang untuk memberi arahan perbaikan (bagian detik mana yang dibisukan atau diberi teks pengganti), sementara warna datar yang terbatas menjaga antarmuka tetap fokus pada angka dan keputusan.

## 4. Prinsip Penggunaan

1. Keterbacaan lintas ukuran: monogram hanya memakai 3 bidang datar (2 poligon dan 1 lingkaran) sehingga tetap terbaca jelas mulai dari favicon `16 x 16 px` hingga spanduk layar penuh.
2. Ruang kosong minimum: sisakan ruang kosong di keempat sisi ikon minimal `0.5x` lebar ikon (`32` unit pada grid `64 x 64`). Pada logo horizontal, jarak tepi kanan ikon ke huruf `A` adalah sekitar `0.25x` tinggi ikon.
3. Tipografi pendamping: wordmark memakai Inter Tight SemiBold (`600`) dengan tracking rapat (`-0.025em` sampai `-0.03em`) dan ejaan tepat `AfiliOps`. Angka komisi, detik video, dan kode kampanye memakai IBM Plex Mono dengan `tabular-nums`.
4. Ukuran minimum: ikon mandiri minimal `16 px` (digital) atau `6 mm` (cetak); logo horizontal minimal lebar `110 px` (digital) atau `28 mm` (cetak).
5. Aturan pemakaian: gunakan `afiliops-icon-primary` atau `afiliops-logo-horizontal-light` di latar terang (`#FFFFFF`, `#F5F5F7`), dan gunakan `afiliops-icon-inverted` atau `afiliops-logo-horizontal-dark` di latar gelap (`#000000`, `#0C0D10`). Jangan mengubah proporsi ikon, memutar simbol, menambahkan efek glow warna-warni, menutup celah tengah Split-A, atau menulis merek sebagai `afiliops` huruf kecil semua.

## 5. Salinan Aset Logo dan Ikon

Seluruh salinan vektor (`.svg`) dan gambar transparan resolusi tinggi (`.png`) tersimpan di `docs/brand-assets/`.

### File Vektor (`docs/brand-assets/svg/`)

| Nama File | Varian | Kegunaan Utama |
| :--- | :--- | :--- |
| `afiliops-icon-primary.svg` | Tile biru `#2373F4` + monogram putih | Favicon, ikon aplikasi, navbar, profil media sosial |
| `afiliops-icon-inverted.svg` | Tile putih `#FFFFFF` + monogram biru `#2373F4` | Footer hitam, slide gelap, dark mode |
| `afiliops-icon-monochrome-black.svg` | Tile hitam `#000000` + monogram putih | Invoice, dokumen cetak hitam-putih |
| `afiliops-icon-glyph-blue.svg` | Monogram biru tanpa tile | Watermark terang, ikon minimalis slide |
| `afiliops-icon-glyph-white.svg` | Monogram putih tanpa tile | Overlay di atas foto atau video gelap |
| `afiliops-logo-horizontal-light.svg` | Tile biru + wordmark `AfiliOps` gelap | Kop surat, pitch deck terang, header web |
| `afiliops-logo-horizontal-dark.svg` | Tile putih + wordmark `AfiliOps` putih | Pitch deck gelap, spanduk panggung |
| `afiliops-logo-horizontal-mono-black.svg` | Tile hitam + wordmark `AfiliOps` hitam | Dokumen cetak dan proposal monokrom |

### File Raster Transparan (`docs/brand-assets/png/`)

Setiap varian ikon tersedia dalam ukuran `1024 x 1024 px` (transparan RGBA), ditambah ukuran siap web `512 x 512 px` dan `180 x 180 px` untuk ikon utama. Ketiga varian logo horizontal tersedia pada resolusi `2240 x 640 px` (rasio 3.5:1) dengan font resmi Inter Tight SemiBold.

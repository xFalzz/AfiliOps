# Asal Usul Logo & Panduan Identitas Merek AfiliOps

Dokumen ini menjelaskan latar belakang perancangan, makna geometri, filosofi warna, dan prinsip penggunaan identitas visual **AfiliOps**. Penulisan resmi merek selalu menggunakan kapitalisasi tepat **`AfiliOps`** (bukan `afiliops`, `Afiliops`, atau `AFILIOPS`).

> Catatan: dokumen ini menjelaskan alasan dan filosofi perancangan identitas visual AfiliOps, bukan catatan sejarah pendirian perusahaan.

---

## 1. Ceritanya (Asal Usul)

Setiap hari, pemilik brand UMKM di Indonesia bekerja bersama puluhan hingga ratusan kreator dan afiliator di TikTok, Instagram, dan marketplace. Di balik pertumbuhan penjualan yang cepat, ada dua masalah nyata yang terus berulang di lapangan:

1. **Risiko konten sebelum tayang:** satu kalimat klaim berlebihan di detik keempat sebuah video promosi ("putih permanen dalam 3 hari" tanpa penafian) bisa memicu penghapusan konten, penalti poin toko, hingga pembekuan akun jualan.
2. **Kebocoran dan sengketa komisi:** ketika pesanan batal dan pesanan retur tidak dipisahkan secara teliti dari laporan penjualan, brand merugi karena salah bayar sementara kreator kehilangan rasa percaya karena perhitungan terasa tidak transparan.

Dari dua titik gesek itu lahir satu gagasan utama yang merangkum seluruh kerja AfiliOps:

> **Dua pihak yang berbeda kepentingan bertemu di satu titik kendali yang adil, terukur, dan bisa dipercaya.**

Logo AfiliOps tidak dirancang sebagai hiasan teknologi generik (seperti bintang kilau AI, robot, atau gelombang gradien). Ia dirancang sebagai **tanda operasional**: simbol pertemuan antara **Brand** dan **Kreator** yang disatukan oleh pemeriksaan aturan yang objektif dan keputusan akhir manusia (Owner/Admin).

---

## 2. Arti Bentuk (Geometri Split-A & Precision-O)

Monogram AfiliOps dibangun di atas grid presisi `64 x 64` unit dengan sudut tile `rx = 16` (rasio 25%, bentuk *squircle* yang seimbang). Di dalamnya terdapat empat unsur geometris yang masing-masing membawa makna fungsional:

### a. Bilah Kiri Miring: Sisi Brand & Aturan Operasional
- **Koordinat vektor:** `M27.2 12.5 H30.6 V25.5 L20.2 51 H11.2 L27.2 12.5 Z`
- **Makna:** Merepresentasikan pemilik brand UMKM, pedoman produk (aturan BPOM, penafian jenis kulit, larangan overclaim), serta ketertiban pencatatan keuangan. Dasarnya kokoh (`9.0` unit di `y = 51`) dan menanjak lurus menuju puncak bersama.

### b. Bilah Kanan Miring: Sisi Kreator & Afiliator
- **Koordinat vektor:** `M33.4 12.5 H36.8 L52.8 51 H43.8 L33.4 25.5 V12.5 Z`
- **Makna:** Cerminan simetris sempurna dari bilah kiri pada sumbu tengah `x = 32`. Melambangkan kebebasan kreatif kreator dan afiliator yang bergerak naik ke tujuan yang sama: konten yang kuat menjual sekaligus aman tayang. Simetri 1:1 menegaskan hubungan kemitraan yang setara, bukan sepihak.

### c. Celah Vertikal di Puncak (*Split-A*): Ruang Pemeriksaan & Isolasi Data
- **Koordinat vektor:** celah bersih selebar `2.8` unit tepat di sumbu pusat (`x = 30.6` hingga `x = 33.4`).
- **Makna:** Alih-alih menutup puncak huruf **A** menjadi segitiga padat biasa, puncak sengaja dibelah dengan jarak presisi. Celah ini membawa dua arti sekaligus:
  1. **Jendela pemeriksaan pra-tayang:** ruang tempat setiap draf video diperiksa per detik sebelum dirilis ke publik.
  2. **Batas pemisah multi-brand:** pemisahan tegas antar ruang kerja brand sehingga aturan, kreator, dan data komisi satu brand tidak pernah bercampur dengan brand lain.

### d. Lingkaran Presisi di Bawah Tengah (*Precision-O*): Titik Persetujuan & Escrow
- **Koordinat vektor:** `<circle cx="32" cy="45.2" r="5" />` (diameter `10` unit, berpusat tepat di sumbu `x = 32`).
- **Makna:** Membentuk huruf **O** (*Ops*) sekaligus menggantikan garis palang huruf **A** (*Afili*) sehingga inisial **A + O (AfiliOps)** terbaca dalam satu simbol tunggal tanpa huruf bertumpuk. Secara operasional, titik bundar ini melambangkan tiga hal:
  1. **Gerbang Persetujuan Manusia (*Human-in-the-Loop*):** revisi konten dan pencairan komisi selalu berhenti pada satu titik keputusan pemilik brand sebelum dieksekusi.
  2. **Titik Simpan Escrow:** dana komisi ditahan dengan hitungan pasti (tanpa pembulatan tebakan) sampai status pesanan bersih dari batal dan retur.
  3. **Penanda Detik Video (*Playhead Pin*):** mengingatkan pada pin penanda detik pelanggaran pada linimasa editor video AfiliOps.

### e. Wadah Squircle (`rx = 16` pada `64 x 64`): Ruang Kerja yang Terjaga
- Rasio lengkung `25%` menghasilkan bingkai yang tegas seperti instrumen kerja (tidak lembek seperti kapsul penuh, namun tidak kaku seperti sudut tajam `0px`).
- Pada varian latar gelap (*inverted* di footer dan slide gelap), terdapat garis dalam tipis `1px` (`stroke-opacity: 0.12`, `rx = 12.5`) terinspirasi dari *hairline* piringan jam Swiss untuk menonjolkan ketelitian kerja tanpa efek kilau berlebihan.

---

## 3. Arti Warna

Palet identitas AfiliOps sengaja dibatasi ketat pada **tiga warna inti** (Biru, Putih, Hitam) ditambah satu turunan Biru gelap khusus untuk keterbacaan teks kecil dan interaksi *hover*. Pembatasan ini menjaga wajah produk tetap konsisten dan bebas kesan ramai.

| Peran | Nama Warna | Kode HEX | RGB | Makna & Fungsi Penggunaan |
| :--- | :--- | :--- | :--- | :--- |
| **Warna Utama (Primary)** | **AfiliOps Trust Blue** | `#2373F4` | `35, 115, 244` | Melambangkan kepercayaan operasional, kepastian aturan, dan status persetujuan aktif. Digunakan pada tile logo utama, tombol aksi utama, indikator kemajuan, dan sorotan penting. |
| **Turunan Aksesibel (Hover / Small Text)** | **Deep Ops Blue** | `#1A5FD0` | `26, 95, 208` | Menjaga rasio kontras WCAG AA (`>= 5.7:1` di atas putih) untuk teks tautan berukuran kecil, lencana status penting, dan keadaan *hover* tombol utama. |
| **Permukaan & Kejelasan** | **Pure White** | `#FFFFFF` | `255, 255, 255` | Melambangkan transparansi dan kejelasan informasi. Setiap angka komisi, aturan brand, dan potongan retur ditampilkan bersih agar langsung dipahami pemilik UMKM. (Didampingi abu lembut `#F5F5F7` sebagai kanvas latar.) |
| **Ketegasan & Keputusan** | **Obsidian Black** | `#000000` | `0, 0, 0` | Melambangkan ketegasan keputusan akhir dan keandalan sistem. Dipakai pada tipografi utama (`#1D1D1F`), panggung pemeriksaan video gelap (`#0C0D10`), footer tirai monumental, serta versi cetak monokrom. |

**Kenapa tanpa warna merah dan tanpa gradien ungu-neon?**
- **Tanpa aksen merah agresif:** Peringatan konten di AfiliOps dirancang bersifat membimbing dan solutif (mengarahkan bagian mana yang perlu dipotong atau diberi teks pengganti), bukan menghakimi atau membuat kreator panik.
- **Tanpa gradien ungu/biru-pink generik:** Gradien pelangi dan cahaya neon membuat aplikasi terlihat seperti templat AI standar. Warna datar yang presisi menegaskan bahwa AfiliOps adalah alat kerja serius untuk keuangan dan operasional UMKM.

---

## 4. Prinsip Desain & Aturan Penggunaan

Identitas visual AfiliOps mengikuti prinsip **ketepatan fungsional (Swiss Precision, Anti-Slop)**:

1. **Tahan di Segala Ukuran (*Scalability*):**
   - Bentuk hanya terdiri dari 3 bidang geometris dasar (2 poligon + 1 lingkaran) tanpa garis tipis rumit.
   - Tetap terbaca tajam dari ukuran **16 x 16 px** (tab browser / favicon) hingga **footer layar penuh** atau spanduk panggung.
2. **Ruang Kosong Minimum (*Clearspace*):**
   - Jaga jarak kosong di keempat sisi ikon minimal **0.5x lebar ikon** (setara `32` unit pada grid `64 x 64`).
   - Pada *horizontal lockup* (`Ikon + AfiliOps`), jarak antara sisi kanan tile ikon dengan huruf `A` adalah sekitar **0.25x tinggi tile** agar terasa menyatu sebagai satu kesatuan.
3. **Tipografi Pendamping (*Wordmark*):**
   - Menggunakan **Inter Tight SemiBold (`600`)** dengan *tracking* rapat (`-0.025em` hingga `-0.03em`) dan penulisan tepat **`AfiliOps`** (huruf `A` dan `O` kapital).
   - Angka komisi, durasi detik video, dan kode kampanye selalu memakai **IBM Plex Mono** dengan `tabular-nums` agar kolom angka rata lurus.
4. **Ukuran Minimum Cetak & Digital:**
   - Ikon mandiri: minimal **16 px** (digital) / **6 mm** (cetak).
   - Logo horizontal (`Ikon + AfiliOps`): minimal lebar **110 px** (digital) / **28 mm** (cetak).
5. **Hal yang Diperbolehkan (*Do*) & Dilarang (*Don't*):**
   - **Lakukan:** Gunakan `afiliops-icon-primary` / `afiliops-logo-horizontal-light` di atas latar putih atau terang (`#FFFFFF`, `#F5F5F7`); gunakan `afiliops-icon-inverted` / `afiliops-logo-horizontal-dark` di atas latar hitam atau gelap (`#000000`, `#0C0D10`).
   - **Jangan:** Mengubah proporsi (menarik lebar/tinggi secara tidak sejajar), memutar ikon, menambahkan bayangan neon/glow warna-warni, mengubah warna utama `#2373F4` menjadi warna acak, menghilangkan celah tengah *Split-A*, atau menulis merek sebagai `afiliops` huruf kecil semua.

---

## 5. Daftar Salinan File Logo & Ikon Siap Pakai

Seluruh salinan file vektor (`.svg`) dan gambar resolusi tinggi transparan (`.png`) tersimpan di folder `docs/brand-assets/`:

### A. Vektor (`.svg`) di `docs/brand-assets/svg/`
| Nama File | Varian | Kegunaan Utama |
| :--- | :--- | :--- |
| `afiliops-icon-primary.svg` | Tile Biru `#2373F4` + Monogram Putih | Favicon, App Icon, Navbar, profil media sosial |
| `afiliops-icon-inverted.svg` | Tile Putih `#FFFFFF` + Monogram Biru `#2373F4` | Footer hitam, slide presentasi gelap, dark mode |
| `afiliops-icon-monochrome-black.svg` | Tile Hitam `#000000` + Monogram Putih | Invoice, cetak hitam-putih, dokumen resmi |
| `afiliops-icon-glyph-blue.svg` | Monogram Biru murni (tanpa kotak tile) | Watermark terang, ikon minimalis di slide |
| `afiliops-icon-glyph-white.svg` | Monogram Putih murni (tanpa kotak tile) | Overlay di atas foto/video gelap |
| `afiliops-logo-horizontal-light.svg` | Tile Biru + Wordmark `AfiliOps` Gelap | Kop surat, pitch deck terang, header web |
| `afiliops-logo-horizontal-dark.svg` | Tile Putih + Wordmark `AfiliOps` Putih | Pitch deck gelap, banner panggung, thumbnail gelap |
| `afiliops-logo-horizontal-mono-black.svg` | Tile Hitam + Wordmark `AfiliOps` Hitam | Dokumen cetak monokrom, proposal hitam-putih |

### B. Raster Resolusi Tinggi Transparan (`.png`) di `docs/brand-assets/png/`
- Setiap varian ikon tersedia dalam ukuran **`1024 x 1024 px`** (transparan) plus ukuran siap web **`512 x 512 px`** dan **`180 x 180 px`** untuk ikon utama.
- Setiap varian logo horizontal tersedia dalam ukuran **`2240 x 640 px`** (transparan, proporsi 3.5:1 simetris kiri-kanan, dirender langsung menggunakan font resmi **Inter Tight SemiBold**).

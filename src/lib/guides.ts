export type GuideRoleKey =
  | "owner"
  | "admin"
  | "kreator"
  | "developer"
  | "auth"
  | "onboarding";

export interface GuideStepItem {
  readonly title: string;
  readonly detail: string;
}

export interface FeatureGuideItem {
  readonly id: string;
  readonly shortLabel: string;
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly GuideStepItem[];
  readonly tips: readonly string[];
  readonly roleScopeNote: string;
}

export interface RoleGuideCatalog {
  readonly roleLabel: string;
  readonly roleBadgeClass: string;
  readonly overviewNote: string;
  readonly items: readonly FeatureGuideItem[];
}

export const ROLE_GUIDES: Readonly<Record<GuideRoleKey, RoleGuideCatalog>> = {
  owner: {
    roleLabel: "Owner Brand",
    roleBadgeClass: "status-safe",
    overviewNote:
      "Sebagai Owner Brand, Anda memegang kendali penuh atas ruang kerja brand, kampanye, aturan kepatuhan, persetujuan pencairan komisi, serta pengelolaan peran tim.",
    items: [
      {
        id: "setup_brand",
        shortLabel: "Mulai Brand",
        title: "Cara Menyiapkan Brand & Kampanye Pertama",
        summary:
          "Setiap brand memiliki ruang kerja dan database terpisah agar data antar merek tidak pernah bercampur.",
        steps: [
          {
            title: "Buat Ruang Kerja Brand",
            detail:
              "Isi Nama Brand dan pilih Kategori Produk utama, lalu klik tombol 'Buat Brand & Mulai'. Kode undangan untuk Admin dan Kreator langsung dibuat otomatis.",
          },
          {
            title: "Buat Kampanye Afiliasi Pertama",
            detail:
              "Masukkan Nama Kampanye, kategori produk, dan pilih Standar Pemeriksaan Produk (Skincare, F&B Kesehatan, atau Fashion Lokal).",
          },
          {
            title: "Atur Akses Kampanye (Privat atau Publik)",
            detail:
              "Centang 'Kampanye Publik' jika ingin kreator baru bisa melihat dan melamar langsung, atau biarkan tidak dicentang untuk akses khusus Kode Undangan Brand.",
          },
          {
            title: "Pindah atau Tambah Brand Kapan Saja",
            detail:
              "Gunakan pemilih 'Brand' di bilah atas atau klik '+ Brand' jika Anda mengelola lebih dari satu merek UMKM.",
          },
        ],
        tips: [
          "Data setiap brand terisolasi penuh: kreator, video, dan laporan CSV tidak akan saling bertabrakan.",
          "Anda dapat mengubah status Kampanye Publik atau Privat kapan saja lewat menu Aturan Brand.",
        ],
        roleScopeNote:
          "Hanya Owner Brand (dan Platform Developer saat pengujian) yang dapat membuat ruang kerja brand baru.",
      },
      {
        id: "overview",
        shortLabel: "Ringkasan",
        title: "Cara Membaca Ringkasan Bisnis & Grafik Kepatuhan",
        summary:
          "Memantau kesehatan kampanye, skor kepatuhan draf video, dana yang terselamatkan, dan komisi bersih dalam satu layar.",
        steps: [
          {
            title: "Periksa Sorotan Finansial (Kartu Sorotan & Obsidian)",
            detail:
              "Kartu putih bergaris tegas menampilkan total dana yang terselamatkan dari pesanan batal/retur dan penahanan dana; kartu hitam menampilkan total komisi bersih dari pesanan valid. Klik tombol panah di tengah untuk langsung ke Laporan Komisi.",
          },
          {
            title: "Pantau Grafik Batang & Tren Skor Video",
            detail:
              "Grafik menampilkan skor kepatuhan asli dari video yang sudah diaudit. Klik titik pada grafik tren untuk melihat detail versi video tertentu.",
          },
          {
            title: "Tindak Lanjuti Daftar Perhatian & Langkah Disarankan",
            detail:
              "Gunakan tombol 'Lihat Detail' atau 'Buka' pada tiap temuan untuk langsung melompat ke halaman pemeriksaan video, persetujuan, atau laporan komisi.",
          },
          {
            title: "Segarkan Ringkasan Secara Langsung",
            detail:
              "Klik 'Perbarui Ringkasan' setiap kali selesai mengaudit video baru atau mengunggah laporan penjualan CSV terbaru.",
          },
        ],
        tips: [
          "Semua angka pada Ringkasan berasal langsung dari database realtime tanpa data tiruan.",
          "Gunakan pemilih kampanye di sidebar kiri untuk berpindah antar kampanye dalam brand yang sama.",
        ],
        roleScopeNote:
          "Owner dapat melihat seluruh metrik bisnis, membuat kampanye baru, dan membuka semua panel tindak lanjut.",
      },
      {
        id: "approvals",
        shortLabel: "Persetujuan",
        title: "Cara Memproses Antrean Persetujuan (Kendali Manusia)",
        summary:
          "Revisi ke kreator dan pencairan komisi di atas batas otomatis ditahan di sini sampai Anda memberikan keputusan resmi.",
        steps: [
          {
            title: "Filter Jenis Antrean",
            detail:
              "Pilih 'Semua', 'Video', atau 'Komisi' untuk memfokuskan peninjauan sesuai prioritas Anda.",
          },
          {
            title: "Periksa Bukti & Ubah Draf Pesan",
            detail:
              "Baca ringkasan risiko, perbandingan Kondisi Saat Ini vs Hasil Setelah Disetujui, lalu sunting isi Pesan Revisi jika ingin menyesuaikan gaya bahasa brand.",
          },
          {
            title: "Pilih Salah Satu dari 3 Keputusan",
            detail:
              "Klik 'Setujui & Lanjutkan' untuk mengirim resmi, 'Izinkan & Catat Pengecualian' agar kalimat tersebut tidak ditandai lagi di masa depan, atau 'Ubah Saran Pesan' untuk memberi arahan revisi teks.",
          },
          {
            title: "Batalkan Keputusan Jika Diperlukan",
            detail:
              "Setiap keputusan yang disetujui dicatat otomatis dan dapat dibatalkan kapan saja melalui menu Riwayat Aktivitas.",
          },
        ],
        tips: [
          "Pesan revisi baru muncul di portal Kreator setelah Anda menekan 'Setujui & Lanjutkan'.",
          "Pencairan komisi besar atau yang memiliki lonjakan retur selalu menunggu konfirmasi akhir Owner.",
        ],
        roleScopeNote:
          "Owner dapat memutuskan baik antrean Revisi Video maupun antrean Pencairan Komisi.",
      },
      {
        id: "payouts",
        shortLabel: "Komisi",
        title: "Cara Menghitung Komisi Bersih dari CSV Marketplace",
        summary:
          "Memisahkan pesanan batal/retur secara otomatis dan menerbitkan slip komisi presisi tanpa salah hitung.",
        steps: [
          {
            title: "Siapkan Laporan Penjualan CSV",
            detail:
              "Unduh laporan pesanan dari TikTok Shop Seller Center atau Shopee Affiliate, atau klik 'Unduh Template CSV' untuk melihat 6 kolom standar yang dibutuhkan.",
          },
          {
            title: "Unggah File atau Tempel Data CSV",
            detail:
              "Pilih Bulan Laporan, lalu unggah file CSV (maks. 2 MB) atau pilih tab 'Tempel Data CSV Langsung' dan klik 'Hitung Komisi dari CSV'.",
          },
          {
            title: "Tinjau Status & Anomali per Kreator",
            detail:
              "Pesanan batal/retur otomatis dipotong dan duplikat order_id diabaikan. Kreator dengan retur melewati batas akan ditandai dan ditahan untuk ditinjau di menu Persetujuan.",
          },
          {
            title: "Unduh Slip Komisi",
            detail:
              "Klik 'Unduh Slip' per kreator atau 'Unduh Rekap Komisi' untuk mengunduh file CSV siap arsip keuangan.",
          },
        ],
        tips: [
          "Fee tetap dan persentase komisi otomatis diambil dari profil masing-masing kreator di menu Daftar Kreator.",
          "Angka Rupiah dihitung deterministik di server (tanpa estimasi AI) sehingga akurat hingga satuan Rupiah.",
        ],
        roleScopeNote:
          "Owner dapat mengunggah laporan CSV, mengunduh seluruh slip, serta menyetujui pencairan yang ditahan.",
      },
      {
        id: "compliance",
        shortLabel: "Video",
        title: "Cara Memeriksa Keamanan Video & Pakai Luna Local Studio",
        summary:
          "Mendeteksi kalimat klaim berlebihan dan kelengkapan brief per detik sebelum video kreator tayang.",
        steps: [
          {
            title: "Pilih atau Unggah Draf Video",
            detail:
              "Pilih draf video yang sudah dikirim kreator pada dropdown atas, atau unggah langsung file MP4/WebM (maks. 12 MB) beserta caption dan transkrip ucapannya.",
          },
          {
            title: "Sesuaikan Standar Pemeriksaan Produk",
            detail:
              "Pastikan Standar Pemeriksaan Produk sesuai kategori kampanye (misalnya Skincare BPOM Anti-Overclaim, F&B Kesehatan, atau Fashion Lokal).",
          },
          {
            title: "Jalankan Pemeriksaan Video",
            detail:
              "Klik 'Periksa Video Sekarang' dan pantau tahapan pemeriksaan langsung di panel kanan. Klik tombol detik (misalnya 'Lihat Detik 00:08') untuk melompat ke bagian video yang bermasalah.",
          },
          {
            title: "Kirim atau Unduh Panduan Perbaikan",
            detail:
              "Klik 'Salin Panduan' untuk dikirim lewat chat ke kreator, 'Unduh Panduan Edit' untuk menyimpan catatan potongan, atau klik 'Buka Luna Studio (Lokal)' jika aplikasi editor berjalan di komputer Anda.",
          },
        ],
        tips: [
          "Jika Editor Video Luna tidak menyala, seluruh pemeriksaan tetap berjalan penuh langsung dari browser.",
          "Pelanggaran kritis otomatis mengirim draf ke antrean Persetujuan agar tidak langsung memblokir kreator tanpa izin Anda.",
        ],
        roleScopeNote:
          "Owner dan Admin Operasional dapat mengunggah draf, mengganti standar produk, serta menjalankan pemeriksaan video.",
      },
      {
        id: "creators",
        shortLabel: "Kreator",
        title: "Cara Mengelola Daftar Kreator & Kesepakatan Tarif",
        summary:
          "Mencatat akun kreator, platform utama, fee tetap, dan persentase komisi khusus di dalam brand ini.",
        steps: [
          {
            title: "Tambah Kreator Baru",
            detail:
              "Isi akun media sosial (@handle), Nama Lengkap, Platform Utama, Kategori Kreator, Fee Tetap (Rupiah), dan Komisi Penjualan (%) di formulir kanan, lalu klik 'Simpan Kreator'.",
          },
          {
            title: "Ubah Tarif Tanpa Menghapus Riwayat",
            detail:
              "Klik tombol 'Ubah Tarif' pada baris kreator mana saja untuk memperbarui fee tetap, komisi %, platform, atau kategori kreator.",
          },
          {
            title: "Cari Kreator dengan Cepat",
            detail:
              "Gunakan kotak pencarian di kanan atas tabel untuk menyaring berdasarkan @handle, nama, platform, atau kategori.",
          },
        ],
        tips: [
          "Kreator yang sama bisa memiliki tarif berbeda di tiap brand tanpa saling memengaruhi.",
          "Kreator yang masuk melalui Kode Undangan atau lamaran yang disetujui otomatis tercatat di ruang kerja brand ini.",
        ],
        roleScopeNote:
          "Owner dan Admin Operasional dapat menambah, mengubah tarif, serta menghapus daftar kreator pada brand aktif.",
      },
      {
        id: "policies",
        shortLabel: "Aturan Brand",
        title: "Cara Mengatur Batas Otomatis & Pengecualian Kalimat",
        summary:
          "Menentukan seberapa ketat pemeriksaan otomatis berjalan serta kalimat khas brand yang diizinkan.",
        steps: [
          {
            title: "Geser Batas Persetujuan Otomatis",
            detail:
              "Atur Skor Minimum Video Lolos Otomatis (70-100), Batas Maksimal Pembayaran Otomatis (Rupiah), dan Batas Maksimal Tingkat Retur (%).",
          },
          {
            title: "Aktifkan Pengaman & Akses Publik",
            detail:
              "Centang kewajiban lolos video sebelum komisi cair dan atur apakah kampanye dibuka untuk lamaran kreator publik, lalu klik 'Simpan Pengaturan'.",
          },
          {
            title: "Kelola Pengecualian Kalimat Brand",
            detail:
              "Tambahkan kalimat tertentu (minimal 6 huruf) beserta alasannya di panel kanan agar tidak lagi dianggap pelanggaran pada audit berikutnya.",
          },
          {
            title: "Pilih Tema Tampilan",
            detail:
              "Sesuaikan mode Terang, Gelap, atau Ikuti Perangkat sesuai kenyamanan kerja Anda.",
          },
        ],
        tips: [
          "Menyimpan perubahan batas pembayaran otomatis langsung menyesuaikan status komisi yang sedang menunggu.",
          "Pengecualian kalimat yang sudah tidak relevan bisa dicabut kapan saja dengan tombol 'Hapus'.",
        ],
        roleScopeNote:
          "Menu Aturan Brand bersifat eksklusif untuk Owner Brand agar batas keuangan dan kebijakan tidak diubah sembarangan.",
      },
      {
        id: "team",
        shortLabel: "Tim & Undangan",
        title: "Cara Mengundang Tim, Kreator & Meninjau Lamaran Publik",
        summary:
          "Mengelola kode undangan terpisah untuk Admin dan Kreator serta menyetujui lamaran kreator dari kampanye publik.",
        steps: [
          {
            title: "Salin Kode Undangan Sesuai Peran",
            detail:
              "Gunakan 'Kode Undangan Admin Operasional' khusus staf internal Anda, dan 'Kode Undangan Kreator & Afiliator' untuk mitra kreator.",
          },
          {
            title: "Buat Ulang Kode Jika Perlu",
            detail:
              "Klik 'Buat Ulang' kapan saja untuk mengganti kode lama dengan kode baru demi keamanan akses brand.",
          },
          {
            title: "Tinjau Lamaran Kampanye Publik",
            detail:
              "Pada tabel Lamaran Kreator, baca catatan perkenalan pelamar lalu klik 'Setujui' (otomatis tergabung ke brand) atau 'Tolak'.",
          },
          {
            title: "Ubah Peran Anggota Brand",
            detail:
              "Pada tabel Anggota Brand Aktif, pilih peran baru di kolom 'Ubah Peran' jika ingin mempromosikan atau menyesuaikan akses staf.",
          },
        ],
        tips: [
          "Kode undangan menentukan peran secara otomatis saat penerima mendaftar atau bergabung.",
          "Perubahan peran hanya berlaku di brand yang sedang aktif dan tidak memengaruhi brand lain.",
        ],
        roleScopeNote:
          "Hanya Owner Brand yang dapat membuat ulang kode undangan dan mengubah peran anggota; Admin tetap dapat menyalin kode dan meninjau lamaran.",
      },
      {
        id: "audit",
        shortLabel: "Riwayat",
        title: "Cara Melacak Riwayat Aktivitas & Membatalkan Aksi",
        summary:
          "Mencatat semua perubahan pengaturan, hasil audit video, dan keputusan penting secara permanen.",
        steps: [
          {
            title: "Saring Sumber Aktivitas",
            detail:
              "Gunakan filter 'Semua', 'Keputusan Anda', 'Pengaman Otomatis', 'Pemeriksaan Sistem', atau 'Pembatalan' serta kotak pencarian kata kunci.",
          },
          {
            title: "Batalkan Keputusan yang Salah",
            detail:
              "Klik tombol 'Batalkan Aksi' pada baris yang mendukung pembatalan untuk mengembalikan status persetujuan ke kondisi sebelumnya.",
          },
          {
            title: "Ekspor Riwayat ke CSV",
            detail:
              "Klik 'Ekspor Riwayat (CSV)' untuk menyimpan salinan jejak audit guna laporan internal brand.",
          },
        ],
        tips: [
          "Setiap pembatalan aksi juga dicatat sebagai entri baru sehingga kronologi tetap transparan.",
        ],
        roleScopeNote:
          "Owner dapat melihat seluruh riwayat, mengekspor CSV, dan menjalankan 'Batalkan Aksi'.",
      },
      {
        id: "profile",
        shortLabel: "Profil",
        title: "Cara Mengelola Profil, Keamanan Akun & Preferensi Owner",
        summary:
          "Mengatur foto profil, nomor WhatsApp bisnis, bio jabatan, akun sosial media, preferensi notifikasi, kata sandi, ekspor data UU PDP, dan sesi perangkat.",
        steps: [
          {
            title: "Lengkapi Identitas, Foto Profil & Nomor WhatsApp",
            detail:
              "Unggah foto JPG/PNG/WebP (maks. 2 MB), isi nama lengkap, nomor WhatsApp aktif, bio singkat, dan zona waktu WIB/WITA/WIT pada tab 'Identitas & Kontak'.",
          },
          {
            title: "Hubungkan Akun Sosial Media & Rekening (Opsional)",
            detail:
              "Pada tab 'Sosial Media & Pencairan', tambahkan akun resmi Anda atau simpan data rekening jika dibutuhkan untuk koordinasi bisnis.",
          },
          {
            title: "Atur Tema Tampilan & Preferensi Notifikasi",
            detail:
              "Pilih tema Ikuti Perangkat, Terang, atau Gelap serta aktifkan pengingat antrean persetujuan, lamaran kreator baru, dan ringkasan mingguan.",
          },
          {
            title: "Jaga Keamanan Kata Sandi & Sesi Aktif",
            detail:
              "Buka tab 'Keamanan & Sesi' untuk mengganti kata sandi (wajib verifikasi kata sandi lama), mengunduh salinan data akun (JSON), atau keluar dari semua perangkat sekaligus.",
          },
        ],
        tips: [
          "Klik foto atau nama Anda di bagian bawah sidebar kiri kapan saja sebagai pintasan cepat menuju Pengaturan Profil.",
          "Indikator kelengkapan profil di kartu atas membantu memastikan kontak Anda mudah dihubungi tim dan kreator.",
        ],
        roleScopeNote:
          "Pengaturan Profil berlaku untuk akun pribadi Anda lintas seluruh brand yang Anda miliki atau kelola.",
      },
    ],
  },

  admin: {
    roleLabel: "Admin Operasional",
    roleBadgeClass: "status-hitl",
    overviewNote:
      "Sebagai Admin Operasional, fokus utama Anda adalah operasional harian: memeriksa video kreator, memproses antrean revisi konten, meninjau lamaran publik, mengelola daftar kreator, dan mengunggah laporan CSV.",
    items: [
      {
        id: "compliance",
        shortLabel: "Video",
        title: "Cara Memeriksa Draf Video Harian",
        summary:
          "Memastikan draf video kreator bebas klaim berlebihan sebelum dipublikasikan.",
        steps: [
          {
            title: "Pilih Draf Video yang Masuk",
            detail:
              "Buka dropdown 'Pilih Draf Video' di bagian atas untuk memilih kiriman kreator, atau unggah draf baru mewakili kreator.",
          },
          {
            title: "Jalankan Pemeriksaan Video",
            detail:
              "Klik 'Periksa Video Sekarang' untuk melihat skor kepatuhan, tanda detik bermasalah, dan saran kalimat aman.",
          },
          {
            title: "Siapkan Panduan Revisi atau Edit Lokal",
            detail:
              "Salin panduan per detik untuk kreator, unduh Panduan Edit, atau buka Editor Video Luna jika terpasang di komputer Anda.",
          },
        ],
        tips: [
          "Gunakan tombol detik (misalnya 00:08) untuk langsung mengecek ucapan pada bagian video yang ditandai.",
        ],
        roleScopeNote:
          "Admin Operasional memiliki akses penuh untuk memeriksa video dan menyiapkan revisi harian.",
      },
      {
        id: "approvals",
        shortLabel: "Persetujuan",
        title: "Cara Menyetujui Antrean Revisi Video",
        summary:
          "Meninjau pesan revisi video sebelum dikirim ke portal Kreator.",
        steps: [
          {
            title: "Fokus pada Filter 'Video'",
            detail:
              "Pilih filter 'Video' untuk melihat semua draf yang membutuhkan pengiriman panduan revisi ke kreator.",
          },
          {
            title: "Sesuaikan Pesan Revisi",
            detail:
              "Periksa bukti pelanggaran dan edit teks pesan agar jelas serta ramah untuk kreator.",
          },
          {
            title: "Setujui atau Susun Ulang Saran",
            detail:
              "Klik 'Setujui & Lanjutkan' agar revisi tampil di portal kreator, atau gunakan 'Ubah Saran Pesan' untuk menulis arahan tambahan.",
          },
        ],
        tips: [
          "Antrean bertipe 'Komisi' ditampilkan untuk pemantauan, namun persetujuan akhir pencairan dana hanya bisa diputuskan oleh Owner Brand.",
        ],
        roleScopeNote:
          "Admin dapat memutuskan revisi konten; keputusan pencairan komisi tetap dipegang Owner Brand.",
      },
      {
        id: "creators",
        shortLabel: "Kreator",
        title: "Cara Mengelola Data & Tarif Kreator",
        summary:
          "Menambah kreator baru dan memperbarui kesepakatan fee tetap maupun komisi penjualan.",
        steps: [
          {
            title: "Daftarkan Kreator di Formulir Kanan",
            detail:
              "Masukkan @handle, nama lengkap, platform, kategori, fee tetap, dan persentase komisi lalu klik 'Simpan Kreator'.",
          },
          {
            title: "Perbarui Tarif via Tombol 'Ubah Tarif'",
            detail:
              "Klik 'Ubah Tarif' pada tabel kreator untuk mengubah nominal fee atau persentase komisi tanpa menghapus data sebelumnya.",
          },
        ],
        tips: [
          "Pastikan @handle kreator sama persis dengan yang tercatat pada laporan CSV marketplace agar perhitungan cocok otomatis.",
        ],
        roleScopeNote:
          "Admin Operasional dapat menambah, mencari, mengubah tarif, dan menghapus kreator di brand ini.",
      },
      {
        id: "payouts",
        shortLabel: "Komisi",
        title: "Cara Mengunggah Laporan Penjualan CSV",
        summary:
          "Memproses laporan pesanan marketplace agar komisi bersih dan potongan retur terhitung otomatis.",
        steps: [
          {
            title: "Pilih Bulan & Masukkan Data CSV",
            detail:
              "Unggah file CSV laporan penjualan marketplace atau tempel datanya langsung pada tab 'Tempel Data CSV Langsung'.",
          },
          {
            title: "Verifikasi Hasil & Unduh Slip",
            detail:
              "Periksa jumlah pesanan valid vs batal/retur, lalu unduh rekap CSV untuk diserahkan kepada Owner Brand.",
          },
        ],
        tips: [
          "Jika ada lonjakan retur atau nilai di atas batas otomatis, item otomatis dikirim ke Owner Brand untuk persetujuan pencairan.",
        ],
        roleScopeNote:
          "Admin dapat menjalankan rekonsiliasi CSV dan mengunduh slip; batas otomatis diatur oleh Owner.",
      },
      {
        id: "overview",
        shortLabel: "Ringkasan",
        title: "Cara Memantau Ringkasan Kampanye",
        summary:
          "Melihat kondisi seluruh kreator, skor rata-rata video, dan antrean tertunda secara real-time.",
        steps: [
          {
            title: "Pantau Kondisi Kreator di Tabel Kanan",
            detail:
              "Klik tombol 'Periksa' pada baris kreator mana saja untuk langsung membuka draf videonya.",
          },
          {
            title: "Klik 'Perbarui Ringkasan'",
            detail:
              "Gunakan tombol ini untuk menyegarkan analisis kampanye setelah ada unggahan atau rekonsiliasi baru.",
          },
        ],
        tips: [
          "Seluruh angka disinkronkan langsung saat kreator mengirim draf baru.",
        ],
        roleScopeNote:
          "Admin dapat memantau seluruh indikator operasional dan membuat kampanye baru untuk brand aktif.",
      },
      {
        id: "team",
        shortLabel: "Lamaran",
        title: "Cara Meninjau Lamaran Kreator & Membagikan Kode Undangan",
        summary:
          "Menyaring kreator baru yang melamar dari Kampanye Publik serta membagikan kode undangan brand.",
        steps: [
          {
            title: "Salin Kode Undangan Kreator",
            detail:
              "Klik 'Salin Kode' pada kartu Kode Undangan Kreator & Afiliator untuk dikirim ke calon mitra.",
          },
          {
            title: "Setujui atau Tolak Lamaran Publik",
            detail:
              "Periksa catatan perkenalan kreator pada tabel Lamaran Kreator lalu pilih 'Setujui' atau 'Tolak'.",
          },
        ],
        tips: [
          "Kreator yang Anda setujui otomatis tergabung ke brand dan bisa langsung mengunggah draf video.",
        ],
        roleScopeNote:
          "Admin dapat menyalin kode undangan dan memutuskan lamaran publik; ubah peran tim dan buat ulang kode khusus Owner.",
      },
      {
        id: "audit",
        shortLabel: "Riwayat",
        title: "Cara Memeriksa Riwayat Aktivitas Brand",
        summary:
          "Melihat catatan kronologis seluruh pemeriksaan video, unggahan CSV, dan keputusan tim.",
        steps: [
          {
            title: "Filter & Cari Aktivitas",
            detail:
              "Saring berdasarkan sumber aktivitas atau ketik kata kunci untuk melacak perubahan tertentu.",
          },
          {
            title: "Ekspor Laporan Riwayat",
            detail:
              "Gunakan tombol 'Ekspor Riwayat (CSV)' untuk mengunduh log aktivitas yang sedang tampil.",
          },
        ],
        tips: [
          "Tindakan pembatalan aksi ('Batalkan Aksi') hanya tersedia untuk Owner Brand.",
        ],
        roleScopeNote:
          "Admin memiliki akses baca penuh dan ekspor CSV pada Riwayat Aktivitas brand aktif.",
      },
      {
        id: "profile",
        shortLabel: "Profil",
        title: "Cara Mengatur Profil, Kontak Operasional & Keamanan Admin",
        summary:
          "Memperbarui foto profil, nomor WhatsApp operasional, zona waktu, preferensi notifikasi, kata sandi, serta kontrol sesi perangkat.",
        steps: [
          {
            title: "Perbarui Foto Profil & Kontak WhatsApp",
            detail:
              "Buka tab 'Identitas & Kontak' untuk mengganti foto profil, nama tampilan, jabatan singkat, dan nomor WhatsApp aktif agar mudah dihubungi Owner dan Kreator.",
          },
          {
            title: "Cek Daftar Brand yang Anda Kelola",
            detail:
              "Di bagian bawah tab Identitas, lihat seluruh brand tempat Anda tergabung dan berpindah ruang kerja langsung dari satu klik.",
          },
          {
            title: "Sesuaikan Notifikasi & Tema Kerja",
            detail:
              "Atur mode Terang/Gelap dan aktifkan peringatan revisi video maupun lamaran kreator baru pada tab 'Preferensi & Notifikasi'.",
          },
          {
            title: "Ubah Kata Sandi atau Keluar Semua Perangkat",
            detail:
              "Buka tab 'Keamanan & Sesi' untuk memperbarui kata sandi akun, mengunduh salinan arsip data pribadi, atau memutus sesi masuk di perangkat lain.",
          },
        ],
        tips: [
          "Jika Anda menggunakan komputer bersama di kantor, gunakan tombol 'Keluar Semua Perangkat' saat selesai bertugas.",
        ],
        roleScopeNote:
          "Perubahan profil dan kata sandi hanya berlaku untuk akun pribadi Anda dan tidak mengubah aturan brand.",
      },
    ],
  },

  kreator: {
    roleLabel: "Kreator & Afiliator",
    roleBadgeClass: "status-safe",
    overviewNote:
      "Satu portal terpadu untuk bergabung ke berbagai brand, mengunggah video dengan pemeriksa naskah otomatis, membaca panduan revisi per detik, dan memantau komisi bersih Anda.",
    items: [
      {
        id: "home",
        shortLabel: "Beranda",
        title: "Cara Memantau Konten & Komisi Lintas Brand",
        summary:
          "Melihat jumlah brand tergabung, video siap tayang, draf perlu revisi, dan estimasi komisi bersih Anda.",
        steps: [
          {
            title: "Gunakan Filter Brand di Bilah Atas",
            detail:
              "Pilih 'Semua Brand' untuk melihat rekap gabungan, atau pilih satu brand tertentu agar seluruh angka dan draf fokus pada brand tersebut.",
          },
          {
            title: "Cek Status Video & Komisi",
            detail:
              "Kartu putih bergaris tegas menampilkan total estimasi komisi bersih Anda; kartu hitam menampilkan jumlah pesanan valid beserta tingkat retur.",
          },
          {
            title: "Mulai Aksi Cepat",
            detail:
              "Klik '+ Unggah Draf Video' untuk langsung mengirim video, atau 'Jelajah Kampanye & Kode Undangan' untuk bergabung ke brand baru.",
          },
        ],
        tips: [
          "Anda dapat bergabung ke banyak brand sekaligus menggunakan satu akun yang sama.",
        ],
        roleScopeNote:
          "Data draf dan komisi Anda bersifat pribadi dan hanya dibagikan ke masing-masing brand terkait.",
      },
      {
        id: "explore",
        shortLabel: "Jelajah",
        title: "Cara Gabung Brand via Kode Undangan atau Lamar Kampanye Publik",
        summary:
          "Dua cara resmi agar akun Anda terhubung ke kampanye brand dan dapat mulai mengunggah video.",
        steps: [
          {
            title: "Masuk Cepat dengan Kode Undangan Brand",
            detail:
              "Jika brand sudah memberi kode (misalnya GLOW-KRT-XXXXXX), ketik di kotak Kode Undangan lalu klik 'Gabung Brand Sekarang'. Anda langsung aktif tanpa menunggu.",
          },
          {
            title: "Atau Lamar Kampanye Publik Terbuka",
            detail:
              "Telusuri daftar Kampanye Publik, tulis catatan perkenalan singkat Anda (gaya konten atau rata-rata penonton), lalu klik 'Kirim Lamaran'.",
          },
          {
            title: "Pantau Status Lamaran",
            detail:
              "Begitu Owner atau Admin menyetujui lamaran Anda, kampanye langsung muncul di menu Unggah Video.",
          },
        ],
        tips: [
          "Pastikan @handle media sosial Anda sudah terisi benar di menu Profil & Tarif agar tim brand mudah mengenali akun Anda.",
        ],
        roleScopeNote:
          "Anda dapat melamar ke berbagai kampanye publik sekaligus dan statusnya diperbarui secara realtime.",
      },
      {
        id: "upload",
        shortLabel: "Unggah",
        title: "Cara Mengunggah Draf Video & Pakai Pemeriksa Naskah Instan",
        summary:
          "Mengecek keamanan caption dan ucapan Anda secara otomatis sebelum dikirim ke tim brand.",
        steps: [
          {
            title: "Pilih Kampanye Brand & Lampirkan Video",
            detail:
              "Pilih kampanye tujuan, lalu tarik file MP4/WebM (maks. 12 MB) ke area unggah atau cukup tulis caption dan isi ucapan untuk pemeriksaan naskah.",
          },
          {
            title: "Perhatikan Pemeriksa Naskah Instan di Kanan",
            detail:
              "Saat Anda mengetik caption dan ucapan, sistem otomatis memberi estimasi skor, memeriksa kelengkapan brief wajib (seperti #ad atau kode promo), dan menandai kata klaim berisiko.",
          },
          {
            title: "Perbaiki Kalimat Berisiko Lalu Kirim",
            detail:
              "Ikuti saran kalimat aman sampai estimasi skor hijau, lalu klik 'Kirim Draf Video' (atau pilih versi lama pada Jenis Kiriman saat mengirim perbaikan).",
          },
        ],
        tips: [
          "Durasi video akan terdeteksi otomatis begitu file MP4/WebM Anda dipilih.",
          "Menulis ucapan video secara lengkap membantu pemeriksaan brand selesai jauh lebih cepat.",
        ],
        roleScopeNote:
          "Draf video hanya dapat dikirim ke kampanye dari brand yang sudah Anda ikuti.",
      },
      {
        id: "drafts",
        shortLabel: "Draf",
        title: "Cara Membaca Catatan Revisi & Mengirim Versi Perbaikan",
        summary:
          "Mengetahui bagian detik mana yang perlu diedit sehingga Anda tidak perlu merekam ulang seluruh video.",
        steps: [
          {
            title: "Filter Draf yang Perlu Revisi",
            detail:
              "Klik filter 'Perlu Revisi' lalu tekan tombol 'Detail' pada draf yang ingin Anda periksa.",
          },
          {
            title: "Baca Pesan Brand & Langkah Edit Cepat",
            detail:
              "Lihat waktu detik yang ditandai, saran teks pengganti, dan pesan resmi dari tim brand. Gunakan tombol 'Salin Panduan' atau 'Buka Luna Studio (Lokal)' jika terpasang di komputer Anda.",
          },
          {
            title: "Kirim Versi Perbaikan (v2)",
            detail:
              "Klik tombol 'Kirim Versi Perbaikan' di pojok kanan detail draf agar formulir Unggah langsung terhubung sebagai revisi versi berikutnya.",
          },
        ],
        tips: [
          "Setelah berstatus 'Siap Tayang', Anda dapat langsung memublikasikan video sesuai jadwal kampanye.",
        ],
        roleScopeNote:
          "Anda hanya melihat draf milik akun Anda sendiri beserta catatan resmi yang telah disetujui tim brand.",
      },
      {
        id: "commissions",
        shortLabel: "Komisi",
        title: "Cara Memantau Komisi Bersih, Simulasi & Slip CSV",
        summary:
          "Melihat rincian pesanan valid, potongan retur, status pembayaran, dan mengunduh slip komisi resmi.",
        steps: [
          {
            title: "Cek Ringkasan Komisi Bersih",
            detail:
              "Lihat nominal yang sudah cair, sedang diproses, serta total pesanan valid dan tingkat retur pada banner atas.",
          },
          {
            title: "Unduh Slip Komisi Resmi",
            detail:
              "Klik 'Unduh Slip' per periode atau 'Unduh Semua Slip Komisi (CSV)' untuk arsip pribadi Anda.",
          },
          {
            title: "Gunakan Simulasi Estimasi Penghasilan",
            detail:
              "Masukkan perkiraan jumlah pesanan, harga rata-rata produk, dan persentase retur di panel kanan untuk menghitung potensi komisi sesuai tarif aktif Anda.",
          },
        ],
        tips: [
          "Pesanan yang dibatalkan atau diretur pembeli otomatis tidak dihitung dalam komisi bersih agar transparan bagi kedua pihak.",
        ],
        roleScopeNote:
          "Slip komisi yang tampil hanya memuat transaksi yang tercatat untuk akun @handle Anda.",
      },
      {
        id: "profile",
        shortLabel: "Profil",
        title: "Cara Mengatur Profil, Multi-Sosmed, Rekening Komisi & Keamanan",
        summary:
          "Satu pusat pengaturan lengkap: foto profil, WhatsApp, multi-platform sosial media, rekening bank/e-wallet pencairan komisi, tarif per brand, notifikasi, dan keamanan kata sandi.",
        steps: [
          {
            title: "Lengkapi Foto Profil, Nama & WhatsApp",
            detail:
              "Unggah foto profil (maks. 2 MB) dan isi nomor WhatsApp aktif pada tab 'Identitas & Kontak' agar tim brand mudah menghubungi Anda saat video siap tayang.",
          },
          {
            title: "Tambahkan Semua Akun Sosial Media & Rekening Pencairan",
            detail:
              "Di tab 'Sosial Media & Pencairan', pilih banyak platform (TikTok, Instagram, Shopee, YouTube, Facebook, X) dengan username akurat, lalu simpan rekening bank/e-wallet tujuan transfer komisi Anda.",
          },
          {
            title: "Pantau Kesepakatan Tarif per Brand & Notifikasi",
            detail:
              "Periksa tabel Fee Tetap dan Persentase Komisi dari setiap brand serta aktifkan pengingat revisi video dan pencairan komisi pada tab 'Preferensi & Notifikasi'.",
          },
          {
            title: "Perbarui Kata Sandi & Unduh Salinan Data Akun",
            detail:
              "Pada tab 'Keamanan & Sesi', ganti kata sandi secara berkala, unduh salinan arsip data pribadi, atau keluar dari semua perangkat jika perangkat Anda hilang.",
          },
        ],
        tips: [
          "Semua tautan sosial media yang Anda simpan langsung dapat dikunjungi Owner dan Admin brand dengan satu klik.",
          "Pastikan nama pemilik rekening pencairan sesuai dengan identitas resmi Anda agar proses transfer komisi berjalan lancar.",
        ],
        roleScopeNote:
          "Anda memiliki kendali penuh atas profil, sosial media, rekening tujuan, dan keamanan akun; tarif komisi ditetapkan oleh masing-masing brand.",
      },
    ],
  },

  developer: {
    roleLabel: "Developer Console",
    roleBadgeClass: "status-hitl",
    overviewNote:
      "Konsol teknis khusus Platform Developer untuk memantau kesehatan database multi-tenant, menguji bridge BE-Local-Engine / Luna Companion, membaca trace agent, dan menguji lintas portal.",
    items: [
      {
        id: "health",
        shortLabel: "Health",
        title: "System Health, DB Pooler & Local Engine Bridge",
        summary:
          "Memverifikasi latensi PostgreSQL Supabase, Realtime WebSocket, Gemini API, dan koneksi Luna / BE-Local-Engine.",
        steps: [
          {
            title: "Filter Scope Tenant di Bilah Atas",
            detail:
              "Pilih 'All Tenants' untuk agregat platform atau pilih satu brand tertentu untuk memverifikasi isolasi data.",
          },
          {
            title: "Jalankan Live Endpoint Probes",
            detail:
              "Klik 'Test /api/health' untuk cek koneksi pooler & auth, atau 'Test Local Engine' untuk menginspeksi payload /api/local-engine/status (mode, studioUrl, beEngineConnected).",
          },
          {
            title: "Gunakan Pintasan Uji Semua Portal",
            detail:
              "Buka portal Owner, Admin, Kreator, atau Onboarding dari sidebar kiri maupun kartu Quick Cross-Portal Verification.",
          },
        ],
        tips: [
          "LUNA_LOCAL_URL hanya diprobe di loopback lokal (127.0.0.1/localhost) dan otomatis fallback ke cloud-sandbox di Vercel.",
        ],
        roleScopeNote:
          "Hanya akun dengan flag is_platform_developer = true yang dapat membuka konsol ini.",
      },
      {
        id: "agent_logs",
        shortLabel: "Agent Logs",
        title: "Agent Runs, Tool Call Traces & CutFixDirective Inspector",
        summary:
          "Menginspeksi urutan eksekusi Phase A Compliance, Phase B Payout, latensi tiap tool call, dan payload JSON CutFixDirective.",
        steps: [
          {
            title: "Filter Berdasarkan Fase",
            detail:
              "Gunakan tombol 'ALL', 'FASE A', atau 'FASE B' untuk menyaring riwayat agent_runs terbaru.",
          },
          {
            title: "Inspeksi Payload CutFixDirective",
            detail:
              "Panel kanan menampilkan JSON CutFixDirective yang siap dikirim ke Luna Local Studio / BE-Local-Engine.",
          },
        ],
        tips: [
          "Semua angka finansial Phase B diverifikasi deterministik (0 LLM arithmetic).",
        ],
        roleScopeNote:
          "Read-only telemetry langsung dari tabel agent_runs, tool_call_logs, dan approval_requests.",
      },
      {
        id: "database",
        shortLabel: "Audit Logs",
        title: "Raw Multi-Tenant Audit Stream (public.audit_logs)",
        summary:
          "Menelusuri seluruh jejak append-only untuk perubahan kebijakan, keputusan HITL, dan rollback lintas tenant.",
        steps: [
          {
            title: "Saring Menggunakan Pencarian atau Tenant",
            detail:
              "Gunakan kotak pencarian untuk mencocokkan eventType, actorId, entityType, atau ringkasan kejadian.",
          },
        ],
        tips: [
          "Tabel audit_logs bersifat append-only dengan proteksi RLS per brand_id.",
        ],
        roleScopeNote:
          "Platform Developer dapat mengaudit lintas brand tanpa mengubah data operasional.",
      },
      {
        id: "users",
        shortLabel: "Tenants",
        title: "Multi-Tenant Brands & Registered Accounts",
        summary:
          "Memeriksa daftar seluruh brand aktif dan akun terdaftar beserta status is_platform_developer.",
        steps: [
          {
            title: "Verifikasi Isolasi Brand & Role",
            detail:
              "Pastikan pendaftaran publik tidak pernah menghasilkan flag platform developer dan setiap brand memiliki slug unik.",
          },
        ],
        tips: [
          "Pendaftaran peran Developer ditutup dari endpoint publik dan hanya diatur di database.",
        ],
        roleScopeNote:
          "Akses terbatas khusus Platform Developer terverifikasi.",
      },
      {
        id: "profile",
        shortLabel: "Profil",
        title: "Pengaturan Profil, UUID Akun & Keamanan Developer",
        summary:
          "Mengelola identitas akun Developer, menyalin Account UUID untuk debugging, mengatur preferensi tema/notifikasi, mengganti kata sandi, mengekspor snapshot data akun, dan mereset sesi global.",
        steps: [
          {
            title: "Kelola Avatar, Kontak & Salin Account UUID",
            detail:
              "Pada tab 'Identitas & Kontak', unggah avatar (bucket Supabase Storage profile-avatars), perbarui kontak/bio, dan gunakan tombol 'Salin ID Akun' untuk keperluan audit database.",
          },
          {
            title: "Konfigurasi Multi-Sosmed & Rekening Uji",
            detail:
              "Tab 'Sosial Media & Pencairan' memungkinkan Anda mengisi akun sosial media dan rekening uji saat berpindah pengujian ke Portal Kreator.",
          },
          {
            title: "Verifikasi Preferensi & Notifikasi JSONB",
            detail:
              "Ubah tema dan toggle notifikasi pada tab 'Preferensi & Notifikasi' untuk memastikan persistensi ke kolom notification_preferences.",
          },
          {
            title: "Uji Ganti Kata Sandi, Ekspor JSON & Global Sign-Out",
            detail:
              "Tab 'Keamanan & Sesi' menguji POST /api/auth/password, GET /api/auth/account-export (UU PDP), dan POST /api/auth/logout dengan scope global.",
          },
        ],
        tips: [
          "Avatar disimpan pada bucket publik profile-avatars dengan validasi magic bytes JPEG/PNG/WebP dan kebijakan RLS per folder auth.uid().",
        ],
        roleScopeNote:
          "Tersedia seragam di seluruh portal sehingga perilaku profil identik saat menguji Owner, Admin, Kreator, maupun Developer Console.",
      },
    ],
  },

  auth: {
    roleLabel: "Masuk & Daftar",
    roleBadgeClass: "status-safe",
    overviewNote:
      "AfiliOps menggunakan sistem Masuk & Daftar Pintar: Anda cukup memakai satu akun, dan sistem akan langsung mengarahkan Anda ke portal peran dan brand yang tepat.",
    items: [
      {
        id: "login",
        shortLabel: "Cara Masuk",
        title: "Cara Masuk ke Ruang Kerja Anda",
        summary:
          "Tidak perlu memilih portal secara manual. Begitu Anda masuk, sistem mengenali peran dan brand Anda secara otomatis.",
        steps: [
          {
            title: "Masukkan Email & Kata Sandi Terdaftar",
            detail:
              "Ketik alamat email dan kata sandi Anda. Klik tombol 'Lihat' di kanan kotak kata sandi jika ingin mengecek ejaan.",
          },
          {
            title: "Pengarahan Otomatis Sesuai Peran",
            detail:
              "Owner Brand langsung masuk ke Dashboard Owner, Admin ke Dashboard Admin, dan Kreator & Afiliator ke Portal Kreator.",
          },
          {
            title: "Gunakan Tab 'Daftar Baru' Jika Belum Punya Akun",
            detail:
              "Jika Anda pemilik brand baru, staf yang menerima kode undangan, atau kreator afiliasi, klik tab 'Daftar Baru' di bagian atas kartu.",
          },
        ],
        tips: [
          "Jika akun Anda belum terhubung ke brand mana pun, Anda akan diarahkan ke halaman penyiapan ruang kerja singkat.",
        ],
        roleScopeNote:
          "Satu email dapat bergabung ke banyak brand berbeda tanpa perlu membuat akun terpisah.",
      },
      {
        id: "register",
        shortLabel: "Cara Daftar",
        title: "Cara Mendaftar Brand Baru, Tim Admin, atau Kreator",
        summary:
          "Pilih tujuan penggunaan Anda saat mendaftar agar peran akun dan ruang kerja langsung disiapkan otomatis.",
        steps: [
          {
            title: "Untuk Pemilik Brand Baru",
            detail:
              "Pilih 'Kelola Brand / Tim Bisnis' -> 'Buat Brand Baru', isi Nama Brand, Kategori Produk, Nama Lengkap, Email, dan Kata Sandi. Anda otomatis menjadi Owner Brand.",
          },
          {
            title: "Untuk Admin yang Diundang Owner Brand",
            detail:
              "Pilih 'Kelola Brand / Tim Bisnis' -> 'Pakai Kode Undangan', lalu masukkan kode dari Owner Brand (misalnya GLOW-ADM-XXXXXX).",
          },
          {
            title: "Untuk Kreator & Afiliator",
            detail:
              "Pilih 'Kreator & Afiliator', isi akun @handle media sosial Anda. Kode undangan bersifat opsional karena Anda juga bisa melamar Kampanye Publik setelah masuk.",
          },
        ],
        tips: [
          "Kata sandi minimal 6 karakter. Pastikan alamat email aktif agar proses masuk dan notifikasi berjalan lancar.",
        ],
        roleScopeNote:
          "Peran ditentukan otomatis dari pilihan pendaftaran atau kode undangan resmi brand.",
      },
    ],
  },

  onboarding: {
    roleLabel: "Penyiapan Ruang Kerja",
    roleBadgeClass: "status-safe",
    overviewNote:
      "Halaman ini muncul jika akun Anda sudah aktif namun belum terhubung dengan brand mana pun.",
    items: [
      {
        id: "setup",
        shortLabel: "Pilih Jalur",
        title: "Cara Memilih Jalur Ruang Kerja Awal",
        summary:
          "Pilih satu dari tiga jalur sesuai posisi Anda: pemilik brand baru, anggota undangan, atau kreator afiliasi.",
        steps: [
          {
            title: "Buat Brand Baru",
            detail:
              "Isi Nama Brand UMKM dan Kategori Utama untuk langsung mendapatkan ruang kerja Owner lengkap dengan kode undangan otomatis.",
          },
          {
            title: "Pakai Kode Undangan",
            detail:
              "Masukkan kode undangan yang dikirim Owner Brand. Jika diundang sebagai kreator, isi juga akun @handle Anda.",
          },
          {
            title: "Masuk sebagai Kreator",
            detail:
              "Masukkan @handle media sosial Anda untuk langsung masuk ke Portal Kreator & Afiliator dan menjelajahi kampanye publik.",
          },
        ],
        tips: [
          "Setelah selesai, Anda tidak perlu mengisi halaman ini lagi pada sesi masuk berikutnya.",
        ],
        roleScopeNote:
          "Anda tetap bisa bergabung ke brand lain di kemudian hari dari dalam dashboard.",
      },
    ],
  },
};

export function getGuideCatalog(role: GuideRoleKey): RoleGuideCatalog {
  return ROLE_GUIDES[role];
}

export function resolveFeatureGuide(
  role: GuideRoleKey,
  featureId?: string | null,
): FeatureGuideItem {
  const catalog = ROLE_GUIDES[role];
  if (featureId) {
    const found = catalog.items.find((item) => item.id === featureId);
    if (found) return found;
  }
  return catalog.items[0]!;
}

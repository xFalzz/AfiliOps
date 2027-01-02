import type { EscrowInput } from "./escrow.ts";

export type SeverityLevel = "CRITICAL" | "WARNING" | "INFO";
export type EditOperationType =
  | "MUTE_AUDIO_RANGE"
  | "ADD_OVERLAY_CAPTION"
  | "TRIM_SEGMENT"
  | "UPDATE_CAPTION";

export interface CutFixOperation {
  readonly op: EditOperationType;
  readonly startSec: number;
  readonly endSec: number;
  readonly reason: string;
  readonly replacementText?: string;
}

export interface CutFixDirectivePreview {
  readonly directiveId: string;
  readonly sourceRunId: string;
  readonly approvedByHuman: boolean;
  readonly lunaStudioUrl: string;
  readonly operations: readonly CutFixOperation[];
}

export interface PhaseAFinding {
  readonly id: string;
  readonly timestampSec: number;
  readonly timestampLabel: string;
  readonly suggestedCutRange: string;
  readonly severity: SeverityLevel;
  readonly ruleCode: string;
  readonly title: string;
  readonly violationQuote: string;
  readonly riskExplanation: string;
  readonly lunaToolRecommendation: string;
  readonly safeSubtitleReplacement: string;
  readonly replanNote: string;
  readonly operations: readonly CutFixOperation[];
}

export interface PhaseAScenario {
  readonly submissionId: string;
  readonly creatorHandle: string;
  readonly campaignName: string;
  readonly fileName: string;
  readonly fileSizeLabel: string;
  readonly durationSec: number;
  readonly baseScore: number;
  readonly caption: string;
  readonly findings: readonly PhaseAFinding[];
}

export interface ComparisonRow {
  readonly dimension: string;
  readonly manual: string;
  readonly chatbot: string;
  readonly afiliops: string;
}

export const COMPARISON_ROWS: readonly ComparisonRow[] = [
  {
    dimension: "Audit Video Pra-Tayang",
    manual: "Tonton satu per satu lewat WhatsApp atau Google Drive; klaim singkat mudah terlewat.",
    chatbot: "Tanya-jawab teks biasa; tidak menandai detik pelanggaran pada video dan subtitle.",
    afiliops: "Memeriksa visual, suara, teks layar, dan caption sekaligus dengan penanda klik per detik.",
  },
  {
    dimension: "Tindakan Sistem Otomatis",
    manual: "Pengecekan aturan, penyaringan laporan CSV, dan penulisan revisi dikerjakan manual.",
    chatbot: "Hanya memberi saran teks tanpa memperbarui status draf atau rekap komisi.",
    afiliops: "Menjalankan 11 pemeriksaan terstruktur untuk video, aturan brand, CSV, dan anomali; 3 tindakan penting wajib persetujuan Anda.",
  },
  {
    dimension: "Akurasi Hitungan Rupiah",
    manual: "Rawan salah rumus spreadsheet, lupa memotong retur, serta risiko pembayaran ganda.",
    chatbot: "Model bahasa rawan meleset saat menjumlahkan persentase komisi dan transaksi Rupiah.",
    afiliops: "Dihitung rumus pasti, bukan tebakan AI: pembulatan akurat dan pencairan ganda dicegah.",
  },
  {
    dimension: "Kendali Manusia",
    manual: "Penuh kendali tetapi lambat dan melelahkan saat jumlah kreator bertambah.",
    chatbot: "Tidak menyediakan alur persetujuan maupun riwayat keputusan resmi.",
    afiliops: "Pemeriksaan awal jalan otomatis, tetapi kirim revisi dan pencairan dana selalu menunggu persetujuan Anda.",
  },
  {
    dimension: "Adaptasi Aturan Brand",
    manual: "Bergantung pada ingatan admin yang bertugas hari itu.",
    chatbot: "Harus menulis ulang instruksi setiap kali ada pengecualian kampanye.",
    afiliops: "Menyimpan catatan pengecualian yang disetujui Owner dan bisa menyusun ulang saran dari masukan Anda.",
  },
];

export const PHASE_A_SCENARIO: PhaseAScenario = {
  submissionId: "sub_skincare_nadia_v1",
  creatorHandle: "@nadia.glow",
  campaignName: "Kampanye Serum Niacinamide Lokal Q1",
  fileName: "nadia-serum-draft-v1.mp4",
  fileSizeLabel: "8,4 MB",
  durationSec: 15,
  baseScore: 55,
  caption: "Wajib coba! Serum ini bikin putih permanen dalam 3 hari untuk semua masalah kulit.",
  findings: [
    {
      id: "finding-0004",
      timestampSec: 4,
      timestampLabel: "00:04",
      suggestedCutRange: "00:03 - 00:06",
      severity: "CRITICAL",
      ruleCode: "BPOM_OVERCLAIM_PERMANENT",
      title: "Klaim hasil permanen & instan berisiko penalti toko",
      violationQuote: "Serum ini bikin putih permanen dalam 3 hari!",
      riskExplanation:
        "Klaim 'putih permanen' dengan batas hari singkat melanggar preset Skincare Anti-Overclaim BPOM dan berisiko memicu penghapusan konten atau pengurangan poin toko.",
      lunaToolRecommendation: "Full Video Studio / Manual Video Trimmer",
      safeSubtitleReplacement:
        "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin.",
      replanNote:
        "Batas waktu tayang dekat: lakukan bisukan audio pada 00:03-00:06 lalu pasang subtitle aman tanpa perlu reshoot ulang seluruh video.",
      operations: [
        {
          op: "MUTE_AUDIO_RANGE",
          startSec: 3,
          endSec: 6,
          reason: "Hapus atau bisukan klaim berisiko (BPOM_OVERCLAIM_PERMANENT) pada 00:04",
        },
        {
          op: "ADD_OVERLAY_CAPTION",
          startSec: 3,
          endSec: 7,
          reason: "Tambahkan subtitle pengganti aman sesuai preset brand",
          replacementText:
            "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin.",
        },
      ],
    },
    {
      id: "finding-0011",
      timestampSec: 11,
      timestampLabel: "00:11",
      suggestedCutRange: "00:10 - 00:13",
      severity: "WARNING",
      ruleCode: "BPOM_SKIN_DISCLAIMER_REQUIRED",
      title: "Generalisasi kecocokan kulit tanpa penafian hasil",
      violationQuote: "Cocok untuk semua masalah kulit tanpa efek samping.",
      riskExplanation:
        "Pernyataan absolut 'semua masalah kulit tanpa efek samping' perlu dilengkapi kalimat penafian ringan agar akurat terhadap variasi tipe kulit pengguna.",
      lunaToolRecommendation: "Subtitle Editor",
      safeSubtitleReplacement:
        "Hasil dapat berbeda pada tiap jenis kulit. Lakukan tes di area kecil sebelum pemakaian.",
      replanNote:
        "Tambahkan teks layar ringan di 00:10-00:13 serta perbarui caption postingan marketplace agar selaras dengan audio.",
      operations: [
        {
          op: "ADD_OVERLAY_CAPTION",
          startSec: 10,
          endSec: 13,
          reason:
            "Ganti klaim kecocokan untuk semua kulit dengan penafian hasil pada 00:11",
          replacementText:
            "Hasil dapat berbeda pada tiap jenis kulit. Lakukan tes di area kecil sebelum pemakaian.",
        },
        {
          op: "UPDATE_CAPTION",
          startSec: 0,
          endSec: 15,
          reason: "Selaraskan teks caption postingan agar bebas klaim absolut",
          replacementText:
            "Perawatan harian untuk membantu mencerahkan kulit secara bertahap. Hasil dapat berbeda pada tiap jenis kulit. Lakukan tes di area kecil sebelum pemakaian.",
        },
      ],
    },
  ],
};

export function buildCutFixDirective(
  finding: PhaseAFinding,
  approvedByHuman: boolean
): CutFixDirectivePreview {
  return {
    directiveId: `fix_${finding.ruleCode.toLowerCase().slice(0, 12)}`,
    sourceRunId: "run_sandbox_phase_a_01",
    approvedByHuman,
    lunaStudioUrl: "http://127.0.0.1:8000",
    operations: finding.operations,
  };
}

export interface PhaseBPreset {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly values: Omit<EscrowInput, "avgDroppedOrderValueIdr"> & {
    readonly avgDroppedOrderValueIdr?: number;
  };
}

export const PHASE_B_PRESETS: readonly PhaseBPreset[] = [
  {
    id: "normal",
    label: "Kondisi Normal (Siap Cair)",
    summary: "Pesanan berjalan lancar, retur aman di bawah batas, dan komisi siap dibayarkan.",
    values: {
      completedOrders: 32,
      cancelledOrders: 1,
      returnedOrders: 3,
      avgDroppedOrderValueIdr: 85_000,
      avgOrderValueIdr: 85_000,
      commissionBps: 1000,
      baseFeeIdr: 150_000,
      hitlThresholdIdr: 500_000,
    },
  },
  {
    id: "proposal",
    label: "Contoh 201 Pesanan (Cegah Rp 2,45 Jt)",
    summary:
      "Simulasi 201 pesanan (152 selesai, 25 batal, 24 retur) dari 4 kreator. Selisih komisi Rp 2.450.000 berhasil dicegah sebelum pencairan.",
    values: {
      completedOrders: 152,
      cancelledOrders: 25,
      returnedOrders: 24,
      avgOrderValueIdr: 150_000,
      avgDroppedOrderValueIdr: 500_000,
      commissionBps: 1000,
      baseFeeIdr: 950_000,
      hitlThresholdIdr: 500_000,
    },
  },
  {
    id: "spike",
    label: "Peringatan Lonjakan Retur (31%)",
    summary: "Tingkat retur 31% melewati batas aman 25% sehingga pencairan ditahan untuk diperiksa Owner.",
    values: {
      completedOrders: 40,
      cancelledOrders: 0,
      returnedOrders: 18,
      avgDroppedOrderValueIdr: 100_000,
      avgOrderValueIdr: 100_000,
      commissionBps: 1200,
      baseFeeIdr: 200_000,
      hitlThresholdIdr: 500_000,
    },
  },
];

export interface WorkflowStep {
  readonly code: string;
  readonly phase: string;
  readonly title: string;
  readonly description: string;
  readonly technicalNote: string;
}

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    code: "01",
    phase: "Langkah 1 · Sebelum Tayang",
    title: "Unggah draf video & pilih aturan brand",
    description:
      "Kreator atau admin mengunggah draf video pendek (10 sampai 20 detik, maksimal 12 MB, format MP4) beserta caption. Sistem langsung mengecek keaslian berkas sebelum diperiksa.",
    technicalNote: "Pilihan aturan siap pakai: Skincare BPOM, F&B Kesehatan, atau Fashion Lokal.",
  },
  {
    code: "02",
    phase: "Langkah 2 · Persetujuan Anda",
    title: "Tandai detik berisiko & tunggu izin Owner",
    description:
      "Sistem menilai kesesuaian isi video dengan aturan brand dan memberi skor 0 sampai 100. Catatan revisi penting selalu menunggu sampai Anda setujui, izinkan, atau minta saran ulang.",
    technicalNote: "Kirim revisi, tandai kreator berisiko, dan cairkan komisi selalu menunggu izin Anda.",
  },
  {
    code: "03",
    phase: "Langkah 3 · Revisi Ringan",
    title: "Panduan potong cepat tanpa rekam ulang",
    description:
      "Temuan di tiap detik langsung disusun jadi daftar perbaikan: bisukan suara, ganti teks layar, potong bagian tertentu, atau perbaiki caption. Semua bisa dikerjakan langsung dari browser.",
    technicalNote: "Panduan perbaikan siap dibagikan ke kreator atau dibuka di editor video.",
  },
  {
    code: "04",
    phase: "Langkah 4 · Hitung Komisi Bersih",
    title: "Hitung komisi dari laporan toko tanpa salah bayar",
    description:
      "Pesanan batal, retur, dan ganda dipisahkan otomatis dari laporan penjualan. Lonjakan retur langsung ditahan, lalu slip komisi bersih dihitung pasti sebelum dibayarkan.",
    technicalNote: "Mendukung laporan penjualan dari TikTok Shop, Shopee, Tokopedia, dan Lazada.",
  },
];

export interface RolePortalInfo {
  readonly id: "owner" | "admin" | "kreator" | "developer";
  readonly title: string;
  readonly route: string;
  readonly audience: string;
  readonly summary: string;
  readonly capabilities: readonly string[];
  readonly ctaLabel: string;
  readonly ctaTarget: "login" | "register";
}

export const ROLE_PORTALS: readonly RolePortalInfo[] = [
  {
    id: "owner",
    title: "Owner Brand",
    route: "/dashboard/owner",
    audience: "Pemilik Bisnis & Pengambil Keputusan",
    summary:
      "Kelola satu atau banyak brand dengan ruang kerja terpisah, setujui revisi konten dan pencairan komisi besar, serta atur batas keamanan tim.",
    capabilities: [
      "Ringkasan performa kampanye harian dan pindah antar brand dengan satu klik",
      "Persetujuan revisi video, penahanan lonjakan retur, dan pencairan komisi besar",
      "Atur batas keamanan dan simpan catatan pengecualian khusus untuk brand Anda",
      "Kode undangan tim dan riwayat keputusan lengkap yang bisa dibatalkan jika keliru",
    ],
    ctaLabel: "Daftarkan Brand UMKM",
    ctaTarget: "register",
  },
  {
    id: "admin",
    title: "Admin Operasional",
    route: "/dashboard/admin",
    audience: "Tim Pengelola Afiliasi Harian",
    summary:
      "Satukan pekerjaan rutin pengecekan video kreator, seleksi lamaran kampanye, dan unggah laporan penjualan toko dalam satu dasbor rapi.",
    capabilities: [
      "Periksa draf video sebelum tayang lengkap dengan tanda detik yang perlu dibenahi",
      "Kelola antrean revisi konten dan kirim panduan perbaikan ke kreator",
      "Daftar kreator afiliasi lengkap dengan tarif komisi dan tautan media sosial",
      "Unggah laporan penjualan toko dan seleksi lamaran kreator baru",
    ],
    ctaLabel: "Masuk sebagai Admin Tim",
    ctaTarget: "login",
  },
  {
    id: "kreator",
    title: "Kreator & Afiliator",
    route: "/dashboard/kreator",
    audience: "Konten Kreator & Afiliator",
    summary:
      "Satu akun untuk bergabung ke banyak brand lewat kode undangan atau kampanye terbuka, cek naskah sebelum rekam, dan pantau slip komisi secara terbuka.",
    capabilities: [
      "Gabung banyak brand sekaligus dan pasang tautan TikTok, Instagram, Shopee, YouTube",
      "Cek keamanan naskah promosi terlebih dahulu sebelum mulai merekam video",
      "Baca catatan revisi per detik yang jelas agar tidak perlu rekam ulang dari awal",
      "Simulasi estimasi penghasilan dan unduh rekap slip komisi secara transparan",
    ],
    ctaLabel: "Daftar sebagai Kreator",
    ctaTarget: "register",
  },
  {
    id: "developer",
    title: "Pusat Pemantauan",
    route: "/dashboard/developer",
    audience: "Tim Pengelola Sistem",
    summary:
      "Memastikan seluruh layanan pemeriksaan video, perhitungan komisi, dan pemisahan data antar brand selalu sehat serta dapat diaudit kapan saja.",
    capabilities: [
      "Pantau status layanan pemeriksaan video dan penyimpanan data secara langsung",
      "Verifikasi berkala agar aturan keamanan dan hitungan komisi tetap akurat",
      "Tinjau daftar langkah perbaikan video dan alur pemeriksaan",
      "Catatan riwayat aktivitas yang terkunci demi transparansi semua pihak",
    ],
    ctaLabel: "Masuk ke Dasbor",
    ctaTarget: "login",
  },
];

export interface RulebookPresetInfo {
  readonly id: "skincare" | "fnb" | "fashion";
  readonly label: string;
  readonly focus: string;
  readonly ruleCode: string;
  readonly blockedPhrase: string;
  readonly reason: string;
  readonly safeReplacement: string;
}

export const UMKM_RULEBOOKS: readonly RulebookPresetInfo[] = [
  {
    id: "skincare",
    label: "Skincare & Kosmetik",
    focus: "BPOM Anti-Overclaim",
    ruleCode: "BPOM_OVERCLAIM_PERMANENT",
    blockedPhrase: "Bikin putih permanen dan sembuhkan jerawat dalam 3 hari.",
    reason: "Menjanjikan perubahan permanen atau hasil medis instan yang melampaui fungsi kosmetik.",
    safeReplacement: "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin.",
  },
  {
    id: "fnb",
    label: "F&B Kesehatan",
    focus: "Klaim Nutrisi & Minuman",
    ruleCode: "FNB_DISEASE_CURE_CLAIM",
    blockedPhrase: "Minuman ini pasti menyembuhkan diabetes tanpa perlu obat.",
    reason: "Produk pangan dan minuman tidak boleh diposisikan sebagai pengganti obat atau terapi medis.",
    safeReplacement: "Terbuat dari bahan rendah gula sebagai pelengkap pola makan seimbang harian.",
  },
  {
    id: "fashion",
    label: "Fashion Lokal",
    focus: "Keakuratan Material & Harga",
    ruleCode: "FASHION_MISLEADING_MATERIAL",
    blockedPhrase: "Anti sobek selamanya, tahan api 100%.",
    reason: "Klaim komposisi kain atau ketahanan absolut yang tidak sesuai spesifikasi produk memicu retur tinggi.",
    safeReplacement: "Bahan katun lokal adem dengan jahitan rapi untuk pemakaian harian.",
  },
];

export interface SecurityInvariant {
  readonly metric: string;
  readonly title: string;
  readonly detail: string;
}

export const SECURITY_INVARIANTS: readonly SecurityInvariant[] = [
  {
    metric: "100% Terpisah",
    title: "Data Tiap Brand Tidak Pernah Tercampur",
    detail: "Setiap brand memiliki ruang kerja dan daftar data yang terkunci penuh sehingga brand lain tidak dapat melihat video, kreator, maupun laporan Anda.",
  },
  {
    metric: "3 Gerbang Izin",
    title: "Keputusan Penting Selalu di Tangan Anda",
    detail: "Mengirim revisi ke kreator, menandai akun berisiko, dan mencairkan komisi selalu menunggu persetujuan langsung dari Owner atau Admin.",
  },
  {
    metric: "100% Teruji",
    title: "Pemeriksaan Aturan & Komisi Akurat",
    detail: "Seluruh skenario klaim produk, pemotongan retur, dan pembatasan akses diuji berkala agar hasilnya konsisten di setiap kampanye.",
  },
  {
    metric: "Tercatat Utuh",
    title: "Riwayat Keputusan Tidak Bisa Diubah Sepihak",
    detail: "Setiap persetujuan revisi dan pencairan komisi tersimpan rapi sebagai bukti kerja yang transparan bagi brand dan kreator.",
  },
  {
    metric: "Hitung Pasti",
    title: "Nominal Rupiah Dihitung Rumus, Bukan Tebakan AI",
    detail: "Biaya tetap, komisi pesanan selesai, dan potongan retur dihitung rumus matematika pasti hingga ke rupiah terakhir tanpa risiko salah hitung.",
  },
  {
    metric: "Maks. 12 MB",
    title: "Pemeriksaan Keamanan Berkas Otomatis",
    detail: "Setiap video dan laporan penjualan diperiksa keaslian formatnya sebelum diproses agar akun dan ruang kerja Anda tetap aman.",
  },
];

export interface FaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export const PRODUCT_FAQS: readonly FaqItem[] = [
  {
    id: "faq-api-tertutup",
    question: "Apakah AfiliOps membutuhkan akses API tertutup TikTok Shop atau Shopee?",
    answer:
      "Tidak. Alur pra-tayang memakai unggahan draf video MP4 nyata (10 sampai 20 detik, maks 12 MB) dan rekonsiliasi memakai ekspor CSV resmi dari Seller Center. Lapisan adapter disiapkan agar mudah tersambung ke API resmi ketika brand sudah memiliki izin.",
  },
  {
    id: "faq-luna-wajib",
    question: "Apakah pengguna wajib memasang Luna Local Studio di komputer?",
    answer:
      "Tidak wajib. Saat Luna berjalan di komputer Anda, dashboard menampilkan tombol pintas ke Luna Studio. Tanpa Luna pun dashboard tetap berjalan normal.",
  },
  {
    id: "faq-llm-math",
    question: "Bagaimana AfiliOps mencegah AI salah menghitung komisi Rupiah?",
    answer:
      "Model AI tidak pernah menjumlahkan angka. Base fee, komisi order selesai, potongan retur, dan batas persetujuan dihitung fungsi rumus dengan pembulatan pasti, lengkap dengan penanda unik agar satu periode tidak dibayar dua kali.",
  },
  {
    id: "faq-privasi-brand",
    question: "Apakah data satu brand UMKM bisa terlihat oleh brand lain?",
    answer:
      "Tidak. Seluruh 14 tabel utama di PostgreSQL memakai aturan akses per baris berdasarkan brand, dan server memeriksa ulang keanggotaan brand setiap kali ada permintaan. Tersedia juga ekspor data akun dalam format JSON.",
  },
  {
    id: "faq-kreator-portal",
    question: "Apakah kreator perlu membuat akun berbeda untuk tiap brand?",
    answer:
      "Cukup satu akun pada portal Kreator & Afiliator. Kreator dapat bergabung ke banyak brand lewat kode undangan maupun melamar kampanye publik, lalu mengelola semua tautan media sosial dan slip komisi dari satu tempat.",
  },
  {
    id: "faq-status-hukum",
    question: "Apakah hasil pemeriksaan AfiliOps merupakan putusan hukum BPOM?",
    answer:
      "Bukan. AfiliOps membantu pemeriksaan awal berdasarkan panduan aturan brand dan catatan pengecualian internal agar tim lebih cepat menyaring klaim berisiko. Keputusan tayang dan pencairan tetap berada di tangan Owner atau Admin.",
  },
];

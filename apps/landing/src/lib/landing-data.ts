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
    chatbot: "Tanya-jawab teks biasa; tidak memetakan detik pelanggaran pada video dan subtitle.",
    afiliops: "Analisis multimodal (visual, audio, teks layar, caption) dengan penanda klik per detik.",
  },
  {
    dimension: "Eksekusi Tool Calling",
    manual: "Seluruh pengecekan aturan, filter CSV, dan penulisan revisi dikerjakan manual.",
    chatbot: "Hanya memberi saran teks pasif tanpa mengubah state sistem atau basis data.",
    afiliops: "11 alat terstruktur untuk media, aturan brand, CSV, anomali, dan draf; 3 di antaranya wajib persetujuan Anda.",
  },
  {
    dimension: "Akurasi Hitungan Rupiah",
    manual: "Rawan salah rumus spreadsheet, lupa memotong retur, serta risiko pembayaran ganda.",
    chatbot: "LLM rentan halusinasi saat menjumlahkan persentase komisi dan transaksi Rupiah.",
    afiliops: "Dihitung rumus, bukan AI: angka dibulatkan pasti dan pencairan ganda dicegah.",
  },
  {
    dimension: "Kendali Manusia",
    manual: "Penuh kendali tetapi sangat lambat dan melelahkan saat volume kreator naik.",
    chatbot: "Tidak memiliki gerbang persetujuan terstruktur maupun catatan audit resmi.",
    afiliops: "Pemeriksaan ringan jalan otomatis, tetapi kirim revisi dan cairkan dana selalu menunggu persetujuan Anda.",
  },
  {
    dimension: "Adaptasi Kebijakan Brand",
    manual: "Bergantung pada ingatan admin yang bertugas hari itu.",
    chatbot: "Harus menulis ulang prompt manual setiap kali ada pengecualian kampanye.",
    afiliops: "Brand Exception Memory menyimpan override manusia dan mendukung Re-Plan dari feedback.",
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
      ruleCode: "BPOM_OVERCLAIM_PERMANENT",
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
    label: "Normal Auto-Queue",
    summary: "Volume ringan dengan rasio retur aman dan nilai pencairan di bawah batas Rp 500.000.",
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
    label: "Simulasi Proposal (201 Order)",
    summary:
      "Data uji Fase B yang sama dengan backend: 201 order (152 selesai, 25 batal, 24 retur) dari 4 kreator. Kebocoran komisi Rp 2.450.000 dan pencairan semuanya mencapai batas Rp 500.000.",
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
    label: "Anomali Return Spike",
    summary: "Tingkat retur 31% melewati batas 25% sehingga komisi ditahan untuk Anda periksa.",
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
    phase: "Fase A · Pra-Tayang",
    title: "Unggah draf video & pilih preset aturan brand",
    description:
      "Kreator atau admin mengunggah draf video pendek (10 sampai 20 detik, maksimal 12 MB, format MP4) beserta caption. Sistem memeriksa magic bytes file sebelum masuk ke jalur evaluasi.",
    technicalNote: "Preset aktif: Skincare Anti-Overclaim, F&B Kesehatan, atau Fashion Lokal.",
  },
  {
    code: "02",
    phase: "Fase A · Persetujuan Anda",
    title: "Evaluasi per detik & penahanan revisi kritis",
    description:
      "Agen membaca aturan brand dan catatan pengecualian, lalu memberi skor kepatuhan 0 sampai 100. Permintaan revisi kritis menunggu sampai Anda setujui, izinkan, atau minta rencana ulang.",
    technicalNote: "Wajib persetujuan: kirim revisi juga penolakan, tandai kreator berisiko, cairkan komisi.",
  },
  {
    code: "03",
    phase: "Fase A · Companion Mode",
    title: "Panduan potong ringan untuk Luna Local Studio",
    description:
      "Temuan per detik diubah menjadi panduan edit: bisukan audio, ganti subtitle, potong segmen, atau perbarui caption. Jika Luna tidak menyala di komputer Anda, dashboard tetap bisa dipakai tanpa Luna.",
    technicalNote: "Panduan edit berformat JSON yang bisa dibaca Luna Local Studio.",
  },
  {
    code: "04",
    phase: "Fase B · Escrow Deterministik",
    title: "Hitung komisi dari CSV Seller Center tanpa salah bayar",
    description:
      "Order batal, retur, dan ganda dipisahkan dari laporan. Lonjakan retur dan alamat pengiriman mencurigakan ditandai, lalu komisi bersih dihitung pasti sebelum slip CSV diterbitkan.",
    technicalNote: "Mendukung format CSV TikTok Shop, Shopee, Tokopedia, dan Lazada.",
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
    audience: "Pemilik UMKM & Pengambil Keputusan",
    summary:
      "Mengelola banyak brand dalam ruang kerja terisolasi, menyetujui revisi konten dan pencairan komisi besar, serta mengatur ambang kebijakan otonomi.",
    capabilities: [
      "Ringkasan eksekutif AI dan perpindahan antar brand terisolasi penuh",
      "Persetujuan revisi konten, penahanan anomali, dan pencairan komisi besar",
      "Atur batas otonomi dan simpan pengecualian aturan per brand",
      "Kode undangan tim dan riwayat aktivitas dengan rollback transaksional",
    ],
    ctaLabel: "Daftarkan Brand UMKM",
    ctaTarget: "register",
  },
  {
    id: "admin",
    title: "Admin Operasional",
    route: "/dashboard/admin",
    audience: "Affiliate Ops Manager Harian",
    summary:
      "Memusatkan pekerjaan rutin pemeriksaan video kreator, kurasi lamaran kampanye publik, dan unggah laporan CSV penjualan pada satu ruang kerja.",
    capabilities: [
      "Pemeriksaan video pra-tayang beserta penanda detik pelanggaran",
      "Pengelolaan antrean revisi konten dan komunikasi panduan ke kreator",
      "Daftar kreator afiliasi lengkap dengan tarif komisi dan tautan sosmed",
      "Unggah CSV rekonsiliasi serta verifikasi lamaran kampanye publik",
    ],
    ctaLabel: "Masuk sebagai Admin Tim",
    ctaTarget: "login",
  },
  {
    id: "kreator",
    title: "Kreator & Afiliator",
    route: "/dashboard/kreator",
    audience: "Micro-Influencer Lintas Platform",
    summary:
      "Satu portal terpadu untuk bergabung ke banyak brand lewat kode undangan atau kampanye publik, mengecek naskah sebelum rekam, dan memantau komisi bersih.",
    capabilities: [
      "Gabung beberapa brand sekaligus dan kelola tautan TikTok, IG, Shopee, YouTube",
      "Unggah draf video dengan Pemeriksa Naskah Instan sebelum produksi",
      "Catatan revisi per detik lengkap dengan integrasi Luna Studio",
      "Kalkulator simulasi komisi bersih dan unduh slip rekap CSV transparan",
    ],
    ctaLabel: "Daftar sebagai Kreator",
    ctaTarget: "register",
  },
  {
    id: "developer",
    title: "Developer Console",
    route: "/dashboard/developer",
    audience: "Tim Teknis, QA & Juri Kompetisi",
    summary:
      "Memantau langsung status tiga lapis sistem, meninjau jejak kerja agen, memeriksa panduan edit video, dan menjalankan 20 uji sudut pandang teknis.",
    capabilities: [
      "Status langsung dashboard, mesin AI Python, database, dan Luna",
      "Tombol uji langsung termasuk 20 uji AI dan keamanan",
      "Pratinjau panduan edit video dan urutan pemanggilan alat",
      "Aliran log audit untuk memeriksa pemisahan data antar brand",
    ],
    ctaLabel: "Masuk ke Console Teknis",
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
    metric: "14 Tabel",
    title: "Data Tiap Brand Terpisah",
    detail: "14 tabel utama punya aturan akses rows di PostgreSQL sehingga brand lain tidak bisa membaca datanya.",
  },
  {
    metric: "3 Aksi",
    title: "Persetujuan di Kode, Bukan Sekadar Instruksi AI",
    detail: "Kirim revisi, tandai kreator berisiko, dan cairkan komisi selalu menunggu persetujuan manusia.",
  },
  {
    metric: "20 / 20",
    title: "Uji Keamanan & Hitungan Komisi",
    detail: "20 kasus uji Python lulus pada validasi kepatuhan, keamanan, dan perhitungan finansial.",
  },
  {
    metric: "Append-Only",
    title: "Catatan Audit Tidak Bisa Diubah",
    detail: "Database menolak pengubahan maupun penghapusan catatan audit sehingga riwayat keputusan tetap utuh.",
  },
  {
    metric: "Tanpa AI",
    title: "AI Tidak Ikut Menghitung Rupiah",
    detail: "Semua nominal dihitung fungsi rumus dengan angka bulat dan pembulatan yang pasti, bukan tebakan model AI.",
  },
  {
    metric: "12 MB Max",
    title: "Validasi Magic Bytes & SSRF Guard",
    detail: "File video divalidasi isinya, dan alamat komputer lokal hanya dihubungi dari dashboard produksi.",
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
    question: "Apakah hasil audit kepatuhan AfiliOps merupakan putusan hukum BPOM?",
    answer:
      "Bukan. AfiliOps berfungsi sebagai pre-screening compliance copilot berbasis Brand Rulebook dan memori pengecualian internal brand untuk mempercepat pemeriksaan awal. Keputusan akhir penayangan dan pencairan tetap berada di tangan Owner atau Admin.",
  },
];

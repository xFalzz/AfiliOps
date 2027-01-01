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

export const DEFAULT_PAYOUT_HITL_THRESHOLD_IDR = 500_000n;
export const DEFAULT_RETURN_SPIKE_PCT = 20;

export function mulBpsRoundHalfUp(amountIdr: bigint, bps: number): bigint {
  const safeBps = BigInt(Math.max(0, Math.round(bps)));
  const product = amountIdr * safeBps;
  return (product + 5000n) / 10_000n;
}

export function formatIdr(amount: bigint): string {
  const isNegative = amount < 0n;
  const abs = isNegative ? -amount : amount;
  const digits = abs.toString();
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${isNegative ? "-Rp " : "Rp "}${formatted}`;
}

export interface EscrowInput {
  readonly completedOrders: number;
  readonly returnedOrders: number;
  readonly avgOrderValueIdr: number;
  readonly commissionBps: number;
  readonly baseFeeIdr: number;
  readonly hitlThresholdIdr: number;
  readonly returnSpikePct?: number;
}

export interface EscrowResult {
  readonly totalOrders: number;
  readonly grossGmvIdr: bigint;
  readonly returnedValueIdr: bigint;
  readonly netValidGmvIdr: bigint;
  readonly commissionOnValidIdr: bigint;
  readonly avoidedReturnLeakIdr: bigint;
  readonly baseFeeBigInt: bigint;
  readonly netPayoutIdr: bigint;
  readonly returnRatePct: number;
  readonly returnRateBps: number;
  readonly isReturnSpike: boolean;
  readonly exceedsPayoutThreshold: boolean;
  readonly gateStatus: "AUTO_QUEUE" | "WAITING_HUMAN_APPROVAL";
  readonly gateReasons: readonly string[];
  readonly idempotencyKey: string;
}

export function calculateDeterministicEscrow(input: EscrowInput): EscrowResult {
  const completed = Math.max(0, Math.trunc(input.completedOrders));
  const returned = Math.max(0, Math.trunc(input.returnedOrders));
  const avgValue = BigInt(Math.max(0, Math.trunc(input.avgOrderValueIdr)));
  const baseFee = BigInt(Math.max(0, Math.trunc(input.baseFeeIdr)));
  const threshold = BigInt(Math.max(0, Math.trunc(input.hitlThresholdIdr)));
  const spikeLimitPct = input.returnSpikePct ?? DEFAULT_RETURN_SPIKE_PCT;

  const totalOrders = completed + returned;
  const netValidGmvIdr = BigInt(completed) * avgValue;
  const returnedValueIdr = BigInt(returned) * avgValue;
  const grossGmvIdr = netValidGmvIdr + returnedValueIdr;

  const commissionOnValidIdr = mulBpsRoundHalfUp(netValidGmvIdr, input.commissionBps);
  const avoidedReturnLeakIdr = mulBpsRoundHalfUp(returnedValueIdr, input.commissionBps);
  const netPayoutIdr = totalOrders === 0 ? 0n : baseFee + commissionOnValidIdr;

  const returnRateBps =
    totalOrders === 0
      ? 0
      : Number((BigInt(returned) * 10_000n + BigInt(totalOrders) / 2n) / BigInt(totalOrders));
  const returnRatePct = returnRateBps / 100;

  const isReturnSpike = totalOrders > 0 && returnRatePct > spikeLimitPct;
  const exceedsPayoutThreshold = totalOrders > 0 && netPayoutIdr > threshold;

  const gateReasons: string[] = [];
  if (isReturnSpike) {
    gateReasons.push(
      `RETURN_SPIKE: Rasio retur ${returnRatePct.toFixed(1)}% melampaui ambang kebijakan ${spikeLimitPct}%.`
    );
  }
  if (exceedsPayoutThreshold) {
    gateReasons.push(
      `PAYOUT_THRESHOLD: Nilai pencairan bersih ${formatIdr(netPayoutIdr)} melebihi batas auto-queue ${formatIdr(threshold)}.`
    );
  }

  const gateStatus: "AUTO_QUEUE" | "WAITING_HUMAN_APPROVAL" =
    gateReasons.length > 0 ? "WAITING_HUMAN_APPROVAL" : "AUTO_QUEUE";

  const keySuffix = `${totalOrders}-${completed}-${returned}-${input.commissionBps}-${baseFee.toString()}`;
  const idempotencyKey = `escrow_2027_01_${keySuffix}`;

  return {
    totalOrders,
    grossGmvIdr,
    returnedValueIdr,
    netValidGmvIdr,
    commissionOnValidIdr,
    avoidedReturnLeakIdr,
    baseFeeBigInt: totalOrders === 0 ? 0n : baseFee,
    netPayoutIdr,
    returnRatePct,
    returnRateBps,
    isReturnSpike,
    exceedsPayoutThreshold,
    gateStatus,
    gateReasons,
    idempotencyKey,
  };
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
    afiliops: "11 typed tools berantai secara otonom untuk media, rulebook, CSV, anomali, dan draf.",
  },
  {
    dimension: "Akurasi Hitungan Rupiah",
    manual: "Rawan salah rumus spreadsheet, lupa memotong retur, serta risiko pembayaran ganda.",
    chatbot: "LLM rentan halusinasi saat menjumlahkan persentase komisi dan transaksi Rupiah.",
    afiliops: "Zero LLM Arithmetic: integer eksak (BigInt, Decimal, bigint SQL) plus kunci idempotensi.",
  },
  {
    dimension: "Kendali Manusia (HITL)",
    manual: "Penuh kendali tetapi sangat lambat dan melelahkan saat volume kreator naik.",
    chatbot: "Tidak memiliki gerbang persetujuan terstruktur maupun catatan audit resmi.",
    afiliops: "Code-Enforced Policy Gate: Tier 1 jalan otomatis, Tier 3 berhenti wajib persetujuan manusia.",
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
      ruleCode: "MISSING_BPOM_DISCLAIMER",
      title: "Generalisasi kecocokan kulit tanpa penafian hasil",
      violationQuote: "Cocok untuk semua masalah kulit tanpa efek samping.",
      riskExplanation:
        "Pernyataan absolut 'semua masalah kulit tanpa efek samping' perlu dilengkapi kalimat penafian ringan agar akurat terhadap variasi tipe kulit pengguna.",
      lunaToolRecommendation: "Subtitle Editor",
      safeSubtitleReplacement:
        "Formula lembut teruji dermatologis, hasil dapat berbeda pada tiap jenis kulit.",
      replanNote:
        "Tambahkan teks layar ringan di 00:10-00:13 serta perbarui caption postingan marketplace agar selaras dengan audio.",
      operations: [
        {
          op: "ADD_OVERLAY_CAPTION",
          startSec: 10,
          endSec: 13,
          reason: "Sisipkan penafian kecocokan kulit (MISSING_BPOM_DISCLAIMER) pada 00:11",
          replacementText:
            "Formula lembut teruji dermatologis, hasil dapat berbeda pada tiap jenis kulit.",
        },
        {
          op: "UPDATE_CAPTION",
          startSec: 0,
          endSec: 15,
          reason: "Selaraskan teks caption postingan agar bebas klaim absolut",
          replacementText:
            "Perawatan harian untuk membantu mencerahkan kulit secara bertahap. Hasil dapat berbeda pada tiap jenis kulit.",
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
  readonly values: EscrowInput;
}

export const PHASE_B_PRESETS: readonly PhaseBPreset[] = [
  {
    id: "normal",
    label: "Normal Auto-Queue",
    summary: "Volume ringan dengan rasio retur aman dan nilai pencairan di bawah batas Rp 500.000.",
    values: {
      completedOrders: 32,
      returnedOrders: 3,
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
      "Data simulasi sandbox pada proposal (201 total order, 4 kreator digabung) untuk menguji deteksi ambang pencairan dan pemotongan order retur.",
    values: {
      completedOrders: 162,
      returnedOrders: 39,
      avgOrderValueIdr: 120_000,
      commissionBps: 1000,
      baseFeeIdr: 600_000,
      hitlThresholdIdr: 500_000,
    },
  },
  {
    id: "spike",
    label: "Anomali Return Spike",
    summary: "Rasio retur melewati 20% sehingga gerbang HITL wajib menahan pembayaran untuk pemeriksaan manusia.",
    values: {
      completedOrders: 40,
      returnedOrders: 18,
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
    phase: "Fase A · Gerbang HITL",
    title: "Evaluasi per detik & pencegatan aksi Tier 3",
    description:
      "Agen memanggil tool pembacaan rulebook, Brand Exception Memory, dan skoring kepatuhan 0 sampai 100. Permintaan revisi kritis ditahan di antrean HITL sampai disetujui, di-override, atau diarahkan ulang.",
    technicalNote: "Kode backend mencegat tool Tier 3 sehingga aman dari prompt injection.",
  },
  {
    code: "03",
    phase: "Engine 3 · Companion Mode",
    title: "Panduan potong ringan untuk Luna Local Studio",
    description:
      "Temuan timestamp diubah menjadi JSON CutFixDirective berisi operasi bisukan audio, tambah subtitle aman, atau potong segmen. Jika Luna lokal tidak menyala di cloud, dashboard otomatis beralih ke Cloud Sandbox.",
    technicalNote: "Kontrak operasi: MUTE_AUDIO_RANGE, ADD_OVERLAY_CAPTION, TRIM_SEGMENT, UPDATE_CAPTION.",
  },
  {
    code: "04",
    phase: "Fase B · Escrow Deterministik",
    title: "Rekonsiliasi CSV Seller Center & kunci idempotensi",
    description:
      "Ekspor CSV marketplace dibersihkan dari order batal, retur, dan duplikat. Indikator RETURN_SPIKE serta POSTAL_BURST diperiksa, lalu komisi bersih dihitung dengan matematika integer eksak sebelum terbit slip CSV.",
    technicalNote: "Kompatibel dengan format CSV TikTok Shop, Shopee, Tokopedia, dan Lazada.",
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
      "Persetujuan HITL untuk revisi konten, penahanan anomali, dan payout",
      "Pengaturan autonomy policy sliders dan Brand Exception Memory",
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
      "Memantau kesehatan runtime 3 lapis stack secara langsung, meninjau trace agent_runs, memeriksa JSON CutFixDirective, dan menjalankan eval harness 20 kasus.",
    capabilities: [
      "Telemetri live Next.js (:3000), Python FastAPI (:8001), PG 17, dan Luna (:8000)",
      "Probe endpoint langsung termasuk eksekusi Python 20-Case Eval Harness",
      "Inspektor JSON CutFixDirective dan jejak pemanggilan tool terstruktur",
      "Stream log audit lintas tenant untuk validasi keamanan RLS",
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
    ruleCode: "FNB_MEDICAL_CURE_CLAIM",
    blockedPhrase: "Minuman ini pasti menyembuhkan diabetes tanpa perlu obat.",
    reason: "Produk pangan dan minuman tidak boleh diposisikan sebagai pengganti obat atau terapi medis.",
    safeReplacement: "Terbuat dari bahan rendah gula sebagai pelengkap pola makan seimbang harian.",
  },
  {
    id: "fashion",
    label: "Fashion Lokal",
    focus: "Keakuratan Material & Harga",
    ruleCode: "FASHION_MATERIAL_MISLEADING",
    blockedPhrase: "100% sutra asli impor, anti sobek seumur hidup.",
    reason: "Klaim komposisi kain atau ketahanan absolut yang tidak sesuai spesifikasi produk memicu retur tinggi.",
    safeReplacement: "Bahan satin lembut dengan jahitan rapi untuk pemakaian harian maupun acara formal.",
  },
];

export interface SecurityInvariant {
  readonly metric: string;
  readonly title: string;
  readonly detail: string;
}

export const SECURITY_INVARIANTS: readonly SecurityInvariant[] = [
  {
    metric: "14 / 39",
    title: "Isolasi Multi-Brand PostgreSQL RLS",
    detail: "14 tabel publik dilindungi 39 kebijakan Row-Level Security dengan verifikasi brand_id di server.",
  },
  {
    metric: "11 Tools",
    title: "Code-Enforced HITL Policy Gate",
    detail: "Tool Tier 3 dicegat di lapisan kode backend sebelum menyentuh revisi kreator atau dana komisi.",
  },
  {
    metric: "20 / 20",
    title: "AI Training & Safety Eval Harness",
    detail: "20 kasus uji deterministik Python lulus pada validasi kepatuhan, keamanan, dan perhitungan finansial.",
  },
  {
    metric: "Append-Only",
    title: "Trigger Immutability Audit Log",
    detail: "Trigger database trg_audit_logs_immutability mencegah pengubahan maupun penghapusan jejak audit.",
  },
  {
    metric: "0 Float",
    title: "Zero LLM Arithmetic",
    detail: "Perhitungan Rupiah memakai integer eksak (BigInt di TS, int/Decimal half-up di Python, bigint di SQL).",
  },
  {
    metric: "12 MB Max",
    title: "Validasi Magic Bytes & SSRF Guard",
    detail: "File video diperiksa header ISO BMFF ftyp serta probe loopback lokal diblokir di cloud produksi.",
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
      "Tidak wajib. Saat Luna lokal berjalan di port 8000, dashboard aktif dalam mode local-companion dan menyediakan tombol pintas ke Luna Studio. Saat dibuka dari web cloud tanpa Luna lokal, sistem otomatis beralih ke mode cloud-sandbox tanpa error.",
  },
  {
    id: "faq-llm-math",
    question: "Bagaimana AfiliOps mencegah AI salah menghitung komisi Rupiah?",
    answer:
      "Prinsip Zero LLM Arithmetic memastikan model AI tidak pernah melakukan penjumlahan finansial. Seluruh hitungan Base Fee, komisi valid, potongan retur, dan pemeriksaan ambang HITL dijalankan fungsi deterministik berbasis integer eksak serta kunci idempotensi unik.",
  },
  {
    id: "faq-privasi-brand",
    question: "Apakah data satu brand UMKM bisa terlihat oleh brand lain?",
    answer:
      "Tidak. Seluruh 14 tabel operasional di Supabase PostgreSQL menerapkan Row-Level Security (39 kebijakan aktif) dengan isolasi brand_id yang diverifikasi ulang pada server. Tersedia juga fitur ekspor data akun dalam format JSON sesuai UU PDP.",
  },
  {
    id: "faq-kreator-portal",
    question: "Apakah kreator perlu membuat akun berbeda untuk tiap brand?",
    answer:
      "Cukup satu akun pada portal Kreator & Afiliator. Kreator dapat bergabung ke banyak brand lewat kode undangan maupun melamar kampanye publik, lalu mengelola semua tautan platform sosial media dan slip komisi dari satu tempat.",
  },
  {
    id: "faq-status-hukum",
    question: "Apakah hasil audit kepatuhan AfiliOps merupakan putusan hukum BPOM?",
    answer:
      "Bukan. AfiliOps berfungsi sebagai pre-screening compliance copilot berbasis Brand Rulebook dan memori pengecualian internal brand untuk mempercepat pemeriksaan awal. Keputusan akhir penayangan dan pencairan tetap berada di tangan Owner atau Admin.",
  },
];

import type { RulebookPresetId, ViolationSeverity } from "@/db/types";

export interface ComplianceRule {
  readonly code: string;
  readonly label: string;
  readonly category: string;
  readonly severity: ViolationSeverity;
  readonly forbiddenPatterns: readonly string[];
  readonly semanticRegexes: readonly RegExp[];
  readonly safeAlternativeHint: string;
}

export interface MandatoryCheck {
  readonly code: string;
  readonly label: string;
  readonly requiredTokens: readonly string[];
  readonly severity: ViolationSeverity;
  readonly fixHint: string;
}

export interface RulebookConfig {
  readonly presetId: RulebookPresetId;
  readonly name: string;
  readonly briefSummary: string;
  readonly rules: readonly ComplianceRule[];
  readonly mandatoryChecks: readonly MandatoryCheck[];
}

export const SKINCARE_ANTI_OVERCLAIM_RULEBOOK: RulebookConfig = {
  presetId: "skincare_anti_overclaim",
  name: "Skincare & Kosmetik (Anti-Overclaim BPOM)",
  briefSummary:
    "Wajib sebut Niacinamide 5%, kode promo GLOW15, dan tanda #ad. Dilarang klaim putih permanen, hasil instan 3 hari, atau menyembuhkan total.",
  rules: [
    {
      code: "BPOM_OVERCLAIM_PERMANENT",
      label: "Klaim pemutihan permanen atau hasil instan tidak terverifikasi",
      category: "overclaim",
      severity: "CRITICAL",
      forbiddenPatterns: [
        "putih permanen",
        "putih dalam 3 hari",
        "putih instan",
        "sembuh total",
        "tanpa efek samping",
        "100% pasti hilang",
      ],
      semanticRegexes: [
        /(?:putih|cerah|kinclong|glowing)\s+(?:permanen|selamanya|seumur hidup)/i,
        /(?:putih|kinclong|cerah|hilang|musnah)\s+(?:dalam|cuma|hanya)?\s*(?:1|2|3|tiga|72)\s*(?:hari|jam)/i,
        /(?:jerawat|flek|bekas)(?:\s+\w+){0,2}\s+(?:musnah|lenyap|sembuh|hilang)\s+(?:total|selamanya|permanen|seketika)/i,
        /(?:dijamin|pasti)\s+(?:putih|sembuh|hilang|berhasil)\s*100/i,
      ],
      safeAlternativeHint:
        "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin.",
    },
    {
      code: "BPOM_MEDICAL_CLAIM",
      label: "Klaim medis atau menyembuhkan penyakit kulit pada produk kosmetik",
      category: "prohibited_claim",
      severity: "CRITICAL",
      forbiddenPatterns: [
        "mengobati eksim",
        "menyembuhkan infeksi",
        "pengganti obat dokter",
        "bebas bahan kimia",
      ],
      semanticRegexes: [
        /(?:mengobati|menyembuhkan|terapi)\s+(?:eksim|psoriasis|dermatitis|infeksi|penyakit)/i,
        /(?:lebih\s+ampuh\s+dari|menggantikan)\s+(?:obat\s+)?dokter/i,
      ],
      safeAlternativeHint:
        "Membantu menenangkan dan merawat kelembapan kulit sehari-hari.",
    },
    {
      code: "SEMANTIC_HYPERBOLE_FILTER",
      label: "Hiperbola efek visual instan / bahasa gaul (perlu tinjauan Brand Manager)",
      category: "unverified_effect",
      severity: "WARNING",
      forbiddenPatterns: ["kayak pakai filter", "seperti filter kamera", "auto kinclong"],
      semanticRegexes: [
        /(?:auto|langsung)\s+(?:glowing|kinclong|mulus)\s+(?:parah|banget|kayak|seperti)/i,
        /(?:kayak|seperti)\s+(?:pakai\s+)?filter/i,
      ],
      safeAlternativeHint:
        "Tampilan kulit terlihat lebih segar dan lembap setelah pemakaian rutin.",
    },
  ],
  mandatoryChecks: [
    {
      code: "MANDATORY_PROMO_AND_AD",
      label: "Kode promo GLOW15 belum tercantum",
      requiredTokens: ["glow15"],
      severity: "WARNING",
      fixHint: "Tambahkan kode voucher GLOW15 di teks layar akhir atau baris pertama caption.",
    },
    {
      code: "MANDATORY_DISCLOSURE_AD",
      label: "Tanda keterbukaan iklan (#ad atau #sponsored) belum tercantum",
      requiredTokens: ["#ad", "#sponsored", "iklan berbayar", "kerjasama berbayar"],
      severity: "INFO",
      fixHint: "Cantumkan #ad pada akhir caption untuk kepatuhan transparansi affiliate.",
    },
  ],
};

export const FNB_HEALTH_RULEBOOK: RulebookConfig = {
  presetId: "fnb_health",
  name: "F&B Kesehatan (Anti-Klaim Penyakit & Alergen)",
  briefSummary:
    "Wajib sebut saran penyajian dan info alergen bila relevan. Dilarang klaim menyembuhkan penyakit kronis (diabetes, hipertensi, kanker).",
  rules: [
    {
      code: "FNB_DISEASE_CURE_CLAIM",
      label: "Klaim menyembuhkan penyakit kronis pada produk pangan",
      category: "prohibited_claim",
      severity: "CRITICAL",
      forbiddenPatterns: [
        "menyembuhkan diabetes",
        "menyembuhkan kanker",
        "sembuh dari darah tinggi",
        "menghilangkan kolesterol total",
      ],
      semanticRegexes: [
        /(?:sembuh|menyembuhkan|mengobati|basmi)\s+(?:total\s+)?(?:diabetes|kanker|hipertensi|stroke|asam urat|kolesterol)/i,
      ],
      safeAlternativeHint:
        "Minuman rendah gula yang cocok menemani pola makan seimbang harian.",
    },
    {
      code: "FNB_EXTREME_SLIMMING",
      label: "Klaim penurunan berat badan ekstrem tanpa bukti klinis",
      category: "overclaim",
      severity: "CRITICAL",
      forbiddenPatterns: ["turun 10 kg seminggu", "kurus instan tanpa olahraga"],
      semanticRegexes: [/(?:turun|susut)\s+\d+\s*kg\s+(?:dalam\s+)?(?:seminggu|3 hari|sehari)/i],
      safeAlternativeHint:
        "Mendukung asupan serat harian sebagai bagian dari gaya hidup aktif.",
    },
  ],
  mandatoryChecks: [
    {
      code: "MANDATORY_DISCLOSURE_AD",
      label: "Tanda #ad belum tercantum",
      requiredTokens: ["#ad", "#sponsored"],
      severity: "INFO",
      fixHint: "Tambahkan #ad di akhir caption.",
    },
  ],
};

export const FASHION_LOCAL_RULEBOOK: RulebookConfig = {
  presetId: "fashion_local",
  name: "Fashion Lokal (Hook 3 Detik, Bahan & Kode Promo)",
  briefSummary:
    "Wajib tampilkan detail bahan di 3 detik pertama, hindari klaim bahan palsu, dan cantumkan kode promo + #ad.",
  rules: [
    {
      code: "FASHION_MISLEADING_MATERIAL",
      label: "Klaim bahan atau ketahanan yang menyesatkan",
      category: "overclaim",
      severity: "CRITICAL",
      forbiddenPatterns: ["anti sobek selamanya", "tahan api 100%", "sutra asli murni"],
      semanticRegexes: [/(?:tidak\s+akan|anti)\s+(?:rusak|sobek|luntur)\s+(?:selamanya|seumur hidup)/i],
      safeAlternativeHint: "Bahan katun lokal adem dengan jahitan rapi untuk pemakaian harian.",
    },
  ],
  mandatoryChecks: [
    {
      code: "MANDATORY_DISCLOSURE_AD",
      label: "Tanda #ad belum tercantum",
      requiredTokens: ["#ad", "#sponsored"],
      severity: "INFO",
      fixHint: "Tambahkan #ad di caption.",
    },
  ],
};

export const RULEBOOK_PRESETS: Readonly<Record<RulebookPresetId, RulebookConfig>> = {
  skincare_anti_overclaim: SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
  fnb_health: FNB_HEALTH_RULEBOOK,
  fashion_local: FASHION_LOCAL_RULEBOOK,
};

export function getRulebookPreset(presetId: RulebookPresetId): RulebookConfig {
  return RULEBOOK_PRESETS[presetId] ?? SKINCARE_ANTI_OVERCLAIM_RULEBOOK;
}

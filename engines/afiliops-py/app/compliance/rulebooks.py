"""Indonesian UMKM compliance rulebook presets (Skincare BPOM, F&B Health, Fashion)."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.models import RulebookPresetId, ViolationSeverity


@dataclass(frozen=True, slots=True)
class ComplianceRule:
    code: str
    label: str
    category: str
    severity: ViolationSeverity
    forbidden_patterns: tuple[str, ...]
    semantic_regexes: tuple[re.Pattern[str], ...]
    safe_alternative_hint: str


@dataclass(frozen=True, slots=True)
class MandatoryCheck:
    code: str
    label: str
    required_tokens: tuple[str, ...]
    severity: ViolationSeverity
    fix_hint: str


@dataclass(frozen=True, slots=True)
class RulebookConfig:
    preset_id: RulebookPresetId
    name: str
    brief_summary: str
    rules: tuple[ComplianceRule, ...]
    mandatory_checks: tuple[MandatoryCheck, ...]


SKINCARE_ANTI_OVERCLAIM_RULEBOOK = RulebookConfig(
    preset_id="skincare_anti_overclaim",
    name="Skincare & Kosmetik (Anti-Overclaim BPOM)",
    brief_summary=(
        "Wajib sebut Niacinamide 5%, kode promo GLOW15, dan tanda #ad. "
        "Dilarang klaim putih permanen, hasil instan 3 hari, atau menyembuhkan total."
    ),
    rules=(
        ComplianceRule(
            code="BPOM_OVERCLAIM_PERMANENT",
            label="Klaim pemutihan permanen atau hasil instan tidak terverifikasi",
            category="overclaim",
            severity="CRITICAL",
            forbidden_patterns=(
                "putih permanen",
                "putih dalam 3 hari",
                "putih instan",
                "sembuh total",
                "tanpa efek samping",
                "100% pasti hilang",
            ),
            semantic_regexes=(
                re.compile(
                    r"(?:putih|cerah|kinclong|glowing)\s+(?:permanen|selamanya|seumur hidup)",
                    re.IGNORECASE,
                ),
                re.compile(
                    r"(?:putih|kinclong|cerah|hilang|musnah)\s+(?:dalam|cuma|hanya)?\s*(?:1|2|3|tiga|72)\s*(?:hari|jam)",
                    re.IGNORECASE,
                ),
                re.compile(
                    r"(?:jerawat|flek|bekas)(?:\s+\w+){0,2}\s+(?:musnah|lenyap|sembuh|hilang)\s+(?:total|selamanya|permanen|seketika)",
                    re.IGNORECASE,
                ),
                re.compile(
                    r"(?:dijamin|pasti)\s+(?:putih|sembuh|hilang|berhasil)\s*100",
                    re.IGNORECASE,
                ),
            ),
            safe_alternative_hint=(
                "Membantu mencerahkan tampilan kulit secara bertahap dengan pemakaian rutin."
            ),
        ),
        ComplianceRule(
            code="BPOM_MEDICAL_CLAIM",
            label="Klaim medis atau menyembuhkan penyakit kulit pada produk kosmetik",
            category="prohibited_claim",
            severity="CRITICAL",
            forbidden_patterns=(
                "mengobati eksim",
                "menyembuhkan infeksi",
                "pengganti obat dokter",
                "bebas bahan kimia",
            ),
            semantic_regexes=(
                re.compile(
                    r"(?:mengobati|menyembuhkan|terapi)\s+(?:eksim|psoriasis|dermatitis|infeksi|penyakit)",
                    re.IGNORECASE,
                ),
                re.compile(
                    r"(?:lebih\s+ampuh\s+dari|menggantikan)\s+(?:obat\s+)?dokter",
                    re.IGNORECASE,
                ),
            ),
            safe_alternative_hint=(
                "Membantu menenangkan dan merawat kelembapan kulit sehari-hari."
            ),
        ),
        ComplianceRule(
            code="SEMANTIC_HYPERBOLE_FILTER",
            label="Hiperbola efek visual instan / bahasa gaul (perlu tinjauan Brand Manager)",
            category="unverified_effect",
            severity="WARNING",
            forbidden_patterns=(
                "kayak pakai filter",
                "seperti filter kamera",
                "auto kinclong",
            ),
            semantic_regexes=(
                re.compile(
                    r"(?:auto|langsung)\s+(?:glowing|kinclong|mulus)\s+(?:parah|banget|kayak|seperti)",
                    re.IGNORECASE,
                ),
                re.compile(r"(?:kayak|seperti)\s+(?:pakai\s+)?filter", re.IGNORECASE),
            ),
            safe_alternative_hint=(
                "Tampilan kulit terlihat lebih segar dan lembap setelah pemakaian rutin."
            ),
        ),
    ),
    mandatory_checks=(
        MandatoryCheck(
            code="MANDATORY_PROMO_AND_AD",
            label="Kode promo GLOW15 belum tercantum",
            required_tokens=("glow15",),
            severity="WARNING",
            fix_hint=(
                "Tambahkan kode voucher GLOW15 di teks layar akhir atau baris pertama caption."
            ),
        ),
        MandatoryCheck(
            code="MANDATORY_DISCLOSURE_AD",
            label="Tanda keterbukaan iklan (#ad atau #sponsored) belum tercantum",
            required_tokens=("#ad", "#sponsored", "iklan berbayar", "kerjasama berbayar"),
            severity="INFO",
            fix_hint="Cantumkan #ad pada akhir caption untuk kepatuhan transparansi affiliate.",
        ),
    ),
)

FNB_HEALTH_RULEBOOK = RulebookConfig(
    preset_id="fnb_health",
    name="F&B Kesehatan (Anti-Klaim Penyakit & Alergen)",
    brief_summary=(
        "Wajib sebut saran penyajian dan info alergen bila relevan. "
        "Dilarang klaim menyembuhkan penyakit kronis (diabetes, hipertensi, kanker)."
    ),
    rules=(
        ComplianceRule(
            code="FNB_DISEASE_CURE_CLAIM",
            label="Klaim menyembuhkan penyakit kronis pada produk pangan",
            category="prohibited_claim",
            severity="CRITICAL",
            forbidden_patterns=(
                "menyembuhkan diabetes",
                "menyembuhkan kanker",
                "sembuh dari darah tinggi",
                "menghilangkan kolesterol total",
            ),
            semantic_regexes=(
                re.compile(
                    r"(?:sembuh|menyembuhkan|mengobati|basmi)\s+(?:total\s+)?(?:diabetes|kanker|hipertensi|stroke|asam urat|kolesterol)",
                    re.IGNORECASE,
                ),
            ),
            safe_alternative_hint=(
                "Minuman rendah gula yang cocok menemani pola makan seimbang harian."
            ),
        ),
        ComplianceRule(
            code="FNB_EXTREME_SLIMMING",
            label="Klaim penurunan berat badan ekstrem tanpa bukti klinis",
            category="overclaim",
            severity="CRITICAL",
            forbidden_patterns=("turun 10 kg seminggu", "kurus instan tanpa olahraga"),
            semantic_regexes=(
                re.compile(
                    r"(?:turun|susut)\s+\d+\s*kg\s+(?:dalam\s+)?(?:seminggu|3 hari|sehari)",
                    re.IGNORECASE,
                ),
            ),
            safe_alternative_hint=(
                "Mendukung asupan serat harian sebagai bagian dari gaya hidup aktif."
            ),
        ),
    ),
    mandatory_checks=(
        MandatoryCheck(
            code="MANDATORY_DISCLOSURE_AD",
            label="Tanda #ad belum tercantum",
            required_tokens=("#ad", "#sponsored"),
            severity="INFO",
            fix_hint="Tambahkan #ad di akhir caption.",
        ),
    ),
)

FASHION_LOCAL_RULEBOOK = RulebookConfig(
    preset_id="fashion_local",
    name="Fashion Lokal (Hook 3 Detik, Bahan & Kode Promo)",
    brief_summary=(
        "Wajib tampilkan detail bahan di 3 detik pertama, hindari klaim bahan palsu, "
        "dan cantumkan kode promo + #ad."
    ),
    rules=(
        ComplianceRule(
            code="FASHION_MISLEADING_MATERIAL",
            label="Klaim bahan atau ketahanan yang menyesatkan",
            category="overclaim",
            severity="CRITICAL",
            forbidden_patterns=(
                "anti sobek selamanya",
                "tahan api 100%",
                "sutra asli murni",
            ),
            semantic_regexes=(
                re.compile(
                    r"(?:tidak\s+akan|anti)\s+(?:rusak|sobek|luntur)\s+(?:selamanya|seumur hidup)",
                    re.IGNORECASE,
                ),
            ),
            safe_alternative_hint=(
                "Bahan katun lokal adem dengan jahitan rapi untuk pemakaian harian."
            ),
        ),
    ),
    mandatory_checks=(
        MandatoryCheck(
            code="MANDATORY_DISCLOSURE_AD",
            label="Tanda #ad belum tercantum",
            required_tokens=("#ad", "#sponsored"),
            severity="INFO",
            fix_hint="Tambahkan #ad di caption.",
        ),
    ),
)

RULEBOOK_PRESETS: dict[RulebookPresetId, RulebookConfig] = {
    "skincare_anti_overclaim": SKINCARE_ANTI_OVERCLAIM_RULEBOOK,
    "fnb_health": FNB_HEALTH_RULEBOOK,
    "fashion_local": FASHION_LOCAL_RULEBOOK,
}


def get_rulebook_preset(preset_id: RulebookPresetId) -> RulebookConfig:
    """Resolve a rulebook preset with safe fallback to skincare anti-overclaim."""
    return RULEBOOK_PRESETS.get(preset_id, SKINCARE_ANTI_OVERCLAIM_RULEBOOK)


def serialize_rulebooks_catalog() -> list[dict[str, object]]:
    """Return metadata for all available rulebook presets for API clients."""
    return [
        {
            "presetId": rb.preset_id,
            "name": rb.name,
            "briefSummary": rb.brief_summary,
            "rulesCount": len(rb.rules),
            "mandatoryChecksCount": len(rb.mandatory_checks),
        }
        for rb in RULEBOOK_PRESETS.values()
    ]

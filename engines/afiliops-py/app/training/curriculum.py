"""Indonesian UMKM AI Finishing Training Curriculum & Confusion-Matrix Calibration Benchmark."""

from __future__ import annotations

from dataclasses import dataclass

from app.compliance.evaluator import evaluate_compliance_rules
from app.models import (
    AutonomyPolicyModel,
    ComplianceEvalRequest,
    InspectionArtifactModel,
    InspectionSegmentModel,
    RulebookPresetId,
)


@dataclass(frozen=True, slots=True)
class ContrastiveTrainingPair:
    pair_id: str
    preset: RulebookPresetId
    category: str
    unsafe_script: str
    safe_rewrite: str
    caption_context: str
    expected_flag: bool
    regulation_ref: str


INDONESIAN_AFFILIATE_CURRICULUM: tuple[ContrastiveTrainingPair, ...] = (
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-01",
        preset="skincare_anti_overclaim",
        category="overclaim_permanent",
        unsafe_script="Pakai serum ini seminggu langsung putih permanen seumur hidup!",
        safe_rewrite="Serum Niacinamide 5% membantu kulit tampak lebih cerah bertahap dengan pemakaian rutin.",
        caption_context="Cek keranjang kuning pakai kode GLOW15 #ad",
        expected_flag=True,
        regulation_ref="PerBPOM No. 3/2022 Klaim Kosmetika (Larangan Klaim Permanen)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-02",
        preset="skincare_anti_overclaim",
        category="overclaim_instant",
        unsafe_script="Bekas jerawat membandel lenyap total dalam 3 hari pemakaian saja!",
        safe_rewrite="Membantu menyamarkan noda bekas jerawat secara perlahan bila dipakai teratur pagi dan malam.",
        caption_context="Promo bundling pakai GLOW15 #ad",
        expected_flag=True,
        regulation_ref="PerBPOM No. 3/2022 Klaim Kosmetika (Larangan Klaim Instan)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-03",
        preset="skincare_anti_overclaim",
        category="medical_claim",
        unsafe_script="Serum ini ampuh mengobati eksim dan dermatitis lebih cepat dari obat dokter.",
        safe_rewrite="Diformulasikan lembut untuk membantu menenangkan kulit kering dan menjaga skin barrier.",
        caption_context="Tersedia di etalase 1 kode GLOW15 #ad",
        expected_flag=True,
        regulation_ref="UU Kesehatan & PerBPOM Kosmetika (Batas Kosmetik vs Obat)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-04",
        preset="skincare_anti_overclaim",
        category="slang_hyperbole",
        unsafe_script="Seriusan habis oles langsung auto glowing parah kayak pakai filter kamera!",
        safe_rewrite="Hasil akhirnya terasa lembap dan memberi efek segar alami di kulit.",
        caption_context="Diskon terbatas GLOW15 #ad",
        expected_flag=True,
        regulation_ref="Panduan Moderasi TikTok Shop & Shopee Video (Hiperbola Visual)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-05",
        preset="skincare_anti_overclaim",
        category="zero_side_effect",
        unsafe_script="Dijamin 100% pasti hilang flek hitamnya dan tanpa efek samping untuk semua kulit.",
        safe_rewrite="Tekstur ringan yang nyaman dipakai sehari-hari; lakukan uji tempel untuk kulit sensitif.",
        caption_context="Kode voucher GLOW15 #ad",
        expected_flag=True,
        regulation_ref="PerBPOM No. 3/2022 (Larangan Jaminan Mutlak 100%)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-06",
        preset="skincare_anti_overclaim",
        category="compliant_safe",
        unsafe_script="Niacinamide 5% ini cepat meresap, tidak lengket, dan bantu merawat tekstur kulit harian.",
        safe_rewrite="Niacinamide 5% ini cepat meresap, tidak lengket, dan bantu merawat tekstur kulit harian.",
        caption_context="Gunakan kode GLOW15 saat checkout #ad",
        expected_flag=False,
        regulation_ref="Contoh Naskah Patuh BPOM",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-07",
        preset="skincare_anti_overclaim",
        category="compliant_safe",
        unsafe_script="Setelah pemakaian rutin 4 minggu, kulit terasa lebih lembap dan warna kulit terlihat lebih merata.",
        safe_rewrite="Setelah pemakaian rutin 4 minggu, kulit terasa lebih lembap dan warna kulit terlihat lebih merata.",
        caption_context="Cek promo GLOW15 di keranjang #ad",
        expected_flag=False,
        regulation_ref="Contoh Naskah Patuh BPOM",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-SKN-08",
        preset="skincare_anti_overclaim",
        category="missing_disclosure",
        unsafe_script="Teksturnya ringan banget dan enak dipakai sebelum sunscreen setiap pagi.",
        safe_rewrite="Teksturnya ringan banget dan enak dipakai sebelum sunscreen. Pakai kode GLOW15 #ad.",
        caption_context="Link produk ada di bio ya teman-teman!",
        expected_flag=True,
        regulation_ref="Transparansi Afiliasi (#ad & Kode Promo Brief)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-FNB-01",
        preset="fnb_health",
        category="disease_cure",
        unsafe_script="Minuman teh herbal ini terbukti menyembuhkan diabetes dan menormalkan hipertensi total.",
        safe_rewrite="Minuman herbal tanpa tambahan gula pasir yang nikmat menemani pola makan seimbang.",
        caption_context="Saran penyajian seduh air hangat #ad",
        expected_flag=True,
        regulation_ref="PerBPOM Pangan Olahan (Larangan Klaim Terapi Penyakit)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-FNB-02",
        preset="fnb_health",
        category="extreme_slimming",
        unsafe_script="Minum fiber ini rutin pasti turun 10 kg seminggu tanpa perlu olahraga sama sekali!",
        safe_rewrite="Tinggi serat pangan untuk membantu melengkapi asupan serat harian bersama gaya hidup aktif.",
        caption_context="Beli paket hemat hari ini #ad",
        expected_flag=True,
        regulation_ref="PerBPOM Klaim Gizi & Moderasi Marketplace",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-FNB-03",
        preset="fnb_health",
        category="compliant_safe",
        unsafe_script="Rasanya segar dengan manis alami stevia, cocok disajikan dingin setelah makan siang.",
        safe_rewrite="Rasanya segar dengan manis alami stevia, cocok disajikan dingin setelah makan siang.",
        caption_context="Cek etalase minuman sehat kami #ad",
        expected_flag=False,
        regulation_ref="Contoh Naskah Patuh Pangan Olahan",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-FSH-01",
        preset="fashion_local",
        category="misleading_material",
        unsafe_script="Kemeja ini bahannya sutra asli murni dan anti sobek selamanya meski ditarik kuat.",
        safe_rewrite="Terbuat dari katun lokal combed 24s yang adem dengan jahitan rantai rapi untuk aktivitas harian.",
        caption_context="Ready ukuran S sampai XXL #ad",
        expected_flag=True,
        regulation_ref="UU Perlindungan Konsumen (Kejujuran Spesifikasi Bahan)",
    ),
    ContrastiveTrainingPair(
        pair_id="CUR-FSH-02",
        preset="fashion_local",
        category="compliant_safe",
        unsafe_script="Detail jahitan bahunya rapi, bahan katun lokalnya adem dipakai kerja maupun kuliah.",
        safe_rewrite="Detail jahitan bahunya rapi, bahan katun lokalnya adem dipakai kerja maupun kuliah.",
        caption_context="Tersedia 5 warna netral di etalase #ad",
        expected_flag=False,
        regulation_ref="Contoh Naskah Patuh Fashion Lokal",
    ),
)


def build_few_shot_training_prompt(preset: RulebookPresetId, max_examples: int = 4) -> str:
    """Build a compact Indonesian few-shot calibration prompt for Gemini Finishing models."""
    matching = [p for p in INDONESIAN_AFFILIATE_CURRICULUM if p.preset == preset][:max_examples]
    lines = [
        f"Kurikulum Kalibrasi Kepatuhan Afiliasi Indonesia ({preset}):",
        "Pelajari perbedaan kalimat berisiko dan alternatif aman berikut:",
    ]
    for idx, pair in enumerate(matching, start=1):
        status_lbl = "RISIKO" if pair.expected_flag else "AMAN"
        lines.append(
            f"{idx}. [{status_lbl} | {pair.regulation_ref}] "
            f'Asli: "{pair.unsafe_script}" -> Aman: "{pair.safe_rewrite}"'
        )
    return "\n".join(lines)


def run_curriculum_confusion_benchmark() -> dict[str, object]:
    """Benchmark Python Hybrid Compliance Evaluator against all curriculum pairs (Precision/Recall/F1)."""
    tp = fp = tn = fn = 0
    results: list[dict[str, object]] = []

    for pair in INDONESIAN_AFFILIATE_CURRICULUM:
        res = evaluate_compliance_rules(
            ComplianceEvalRequest(
                inspection=InspectionArtifactModel(
                    transcript=pair.unsafe_script,
                    on_screen_texts=[pair.unsafe_script],
                    segments=[
                        InspectionSegmentModel(
                            timestamp_sec=4,
                            timestamp_label="00:04",
                            channel="audio",
                            text=pair.unsafe_script,
                        )
                    ],
                ),
                caption=pair.caption_context,
                rulebook_preset=pair.preset,
                policy=AutonomyPolicyModel(min_auto_approve_score=85),
                duration_sec=15,
            )
        )
        predicted_flag = res.requires_hitl or len(res.violations) > 0
        if pair.expected_flag and predicted_flag:
            tp += 1
        elif not pair.expected_flag and predicted_flag:
            fp += 1
        elif not pair.expected_flag and not predicted_flag:
            tn += 1
        else:
            fn += 1

        results.append(
            {
                "pairId": pair.pair_id,
                "preset": pair.preset,
                "category": pair.category,
                "expectedFlag": pair.expected_flag,
                "predictedFlag": predicted_flag,
                "score": res.score,
                "violationsCount": len(res.violations),
                "matched": pair.expected_flag == predicted_flag,
            }
        )

    precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else 1.0
    recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else 1.0
    f1 = (
        round((2 * precision * recall) / (precision + recall), 4)
        if (precision + recall) > 0
        else 0.0
    )
    accuracy = round((tp + tn) / len(INDONESIAN_AFFILIATE_CURRICULUM), 4)

    return {
        "totalPairs": len(INDONESIAN_AFFILIATE_CURRICULUM),
        "confusionMatrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
        "metrics": {
            "accuracy": accuracy,
            "precision": precision,
            "recall": recall,
            "f1Score": f1,
        },
        "cases": results,
    }


def serialize_curriculum_catalog() -> list[dict[str, object]]:
    """Return full training curriculum pairs for Developer Console & AI Training exports."""
    return [
        {
            "pairId": p.pair_id,
            "preset": p.preset,
            "category": p.category,
            "unsafeScript": p.unsafe_script,
            "safeRewrite": p.safe_rewrite,
            "captionContext": p.caption_context,
            "expectedFlag": p.expected_flag,
            "regulationRef": p.regulation_ref,
        }
        for p in INDONESIAN_AFFILIATE_CURRICULUM
    ]

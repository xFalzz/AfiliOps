"""Policy Threshold Advisor & A/B Rulebook Calibration Comparator for Brand Owners."""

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
from app.training.curriculum import INDONESIAN_AFFILIATE_CURRICULUM


@dataclass(frozen=True, slots=True)
class PolicyRecommendation:
    recommended_min_score: int
    recommended_max_return_pct: int
    recommended_max_auto_payout_idr: int
    projected_hitl_load_pct: int
    rationale: tuple[str, ...]


def recommend_autonomy_policy(
    *,
    historical_scores: list[int],
    historical_return_rates_pct: list[int],
    historical_payouts_idr: list[int],
    risk_posture: str = "balanced",
) -> PolicyRecommendation:
    """Recommend practical Owner autonomy thresholds from observed campaign distributions."""
    posture = risk_posture.strip().lower()
    if posture not in ("conservative", "balanced", "growth"):
        posture = "balanced"

    rationale: list[str] = []

    if posture == "conservative":
        min_score = 92
        max_return = 15
        max_payout = 300_000
    elif posture == "growth":
        min_score = 80
        max_return = 30
        max_payout = 1_000_000
    else:
        min_score = 85
        max_return = 25
        max_payout = 500_000

    if historical_scores:
        avg_score = sum(historical_scores) / len(historical_scores)
        if avg_score < 75 and posture != "conservative":
            min_score = max(min_score, 88)
            rationale.append(
                f"Rata-rata skor historis rendah ({avg_score:.1f}/100); ambang auto-approve dinaikkan ke {min_score}."
            )
        else:
            rationale.append(
                f"Rata-rata skor historis {avg_score:.1f}/100 sesuai dengan ambang lulus otomatis {min_score}."
            )

    if historical_return_rates_pct:
        sorted_ret = sorted(historical_return_rates_pct)
        p75_ret = sorted_ret[int((len(sorted_ret) - 1) * 0.75)]
        if p75_ret > max_return:
            rationale.append(
                f"Persentil-75 tingkat retur ({p75_ret}%) tinggi; pertahankan batas ketat {max_return}%."
            )
        else:
            rationale.append(
                f"Tingkat retur terpantau terkendali (P75={p75_ret}%, batas aman={max_return}%)."
            )

    if historical_payouts_idr:
        sorted_pay = sorted(p for p in historical_payouts_idr if p >= 0)
        if sorted_pay:
            median_pay = sorted_pay[len(sorted_pay) // 2]
            if posture == "balanced" and median_pay > 0:
                max_payout = max(250_000, min(2_000_000, int(median_pay * 1.5)))
            rationale.append(
                f"Median pencairan Rp {median_pay:,} -> batas cair otomatis disarankan Rp {max_payout:,}.".replace(
                    ",", "."
                )
            )

    if historical_scores:
        hitl_items = sum(1 for s in historical_scores if s < min_score)
        projected_load = round((hitl_items / len(historical_scores)) * 100)
    else:
        projected_load = 25 if posture == "conservative" else (15 if posture == "balanced" else 10)

    return PolicyRecommendation(
        recommended_min_score=min_score,
        recommended_max_return_pct=max_return,
        recommended_max_auto_payout_idr=max_payout,
        projected_hitl_load_pct=projected_load,
        rationale=tuple(rationale) or ("Menggunakan standar keamanan UMKM default.",),
    )


def compare_policy_thresholds_ab(
    *,
    preset: RulebookPresetId,
    baseline_min_score: int,
    candidate_min_score: int,
) -> dict[str, object]:
    """Compare baseline vs candidate minAutoApproveScore across curriculum pairs."""
    pairs = [p for p in INDONESIAN_AFFILIATE_CURRICULUM if p.preset == preset]
    base_hitl = 0
    cand_hitl = 0
    deltas: list[dict[str, object]] = []

    for pair in pairs:
        base_res = evaluate_compliance_rules(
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
                rulebook_preset=preset,
                policy=AutonomyPolicyModel(min_auto_approve_score=baseline_min_score),
                duration_sec=15,
            )
        )
        cand_res = evaluate_compliance_rules(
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
                rulebook_preset=preset,
                policy=AutonomyPolicyModel(min_auto_approve_score=candidate_min_score),
                duration_sec=15,
            )
        )
        if base_res.requires_hitl:
            base_hitl += 1
        if cand_res.requires_hitl:
            cand_hitl += 1
        if base_res.requires_hitl != cand_res.requires_hitl:
            deltas.append(
                {
                    "pairId": pair.pair_id,
                    "score": base_res.score,
                    "baselineRequiresHitl": base_res.requires_hitl,
                    "candidateRequiresHitl": cand_res.requires_hitl,
                }
            )

    return {
        "preset": preset,
        "evaluatedPairs": len(pairs),
        "baselineMinScore": baseline_min_score,
        "candidateMinScore": candidate_min_score,
        "baselineHitlCount": base_hitl,
        "candidateHitlCount": cand_hitl,
        "decisionDeltas": deltas,
    }

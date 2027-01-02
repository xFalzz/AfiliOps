"""Unit tests for Policy Threshold Advisor & A/B Calibration Comparator."""

from __future__ import annotations

from app.compliance.policy_advisor import compare_policy_thresholds_ab, recommend_autonomy_policy


def test_policy_advisor_adjusts_thresholds_from_history() -> None:
    rec = recommend_autonomy_policy(
        historical_scores=[55, 62, 70, 88],
        historical_return_rates_pct=[10, 18, 32, 40],
        historical_payouts_idr=[200_000, 400_000, 600_000],
        risk_posture="balanced",
    )
    assert rec.recommended_min_score == 88
    assert rec.recommended_max_return_pct == 25
    assert rec.recommended_max_auto_payout_idr == 600_000
    assert rec.projected_hitl_load_pct == 75
    assert len(rec.rationale) == 3


def test_ab_policy_threshold_comparator_reports_deltas() -> None:
    diff = compare_policy_thresholds_ab(
        preset="skincare_anti_overclaim",
        baseline_min_score=70,
        candidate_min_score=90,
    )
    assert diff["evaluatedPairs"] >= 8
    assert diff["candidateHitlCount"] >= diff["baselineHitlCount"]
    assert len(diff["decisionDeltas"]) >= 1

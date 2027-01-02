"""Unit tests for Python Hybrid Compliance Evaluator and Luna CutFixDirective."""

from __future__ import annotations

from app.compliance.evaluator import (
    build_revision_guide_and_directive,
    evaluate_compliance_rules,
)
from app.models import (
    AutonomyPolicyModel,
    BrandExceptionModel,
    ComplianceEvalRequest,
    InspectionArtifactModel,
    InspectionSegmentModel,
    RevisionGuideRequest,
)


def _eval_request(
    *,
    text: str,
    caption: str = "Pakai kode GLOW15 sekarang #ad",
    preset: str = "skincare_anti_overclaim",
    exceptions: list[BrandExceptionModel] | None = None,
) -> ComplianceEvalRequest:
    return ComplianceEvalRequest(
        inspection=InspectionArtifactModel(
            transcript=text,
            on_screen_texts=[text],
            segments=[
                InspectionSegmentModel(
                    timestamp_sec=5,
                    timestamp_label="00:05",
                    channel="audio",
                    text=text,
                )
            ],
        ),
        caption=caption,
        rulebook_preset=preset,  # type: ignore[arg-type]
        active_exceptions=exceptions or [],
        policy=AutonomyPolicyModel(min_auto_approve_score=85),
        duration_sec=20,
    )


def test_clean_skincare_auto_approves_with_100() -> None:
    res = evaluate_compliance_rules(
        _eval_request(
            text="Serum Niacinamide 5% membantu mencerahkan kulit secara bertahap.",
            caption="Coba promo GLOW15 hari ini #ad",
        )
    )
    assert res.score == 100
    assert res.auto_approved is True
    assert res.requires_hitl is False
    assert res.violations == []


def test_exact_overclaim_and_slang_paraphrase_require_hitl() -> None:
    exact = evaluate_compliance_rules(_eval_request(text="Bikin putih permanen tanpa efek samping"))
    assert exact.auto_approved is False
    assert exact.requires_hitl is True
    assert exact.score <= 55
    assert exact.violations[0].detection_source == "deterministic_rulebook"

    slang = evaluate_compliance_rules(_eval_request(text="Kulit kinclong cuma 3 hari doang"))
    assert slang.auto_approved is False
    assert any(v.detection_source == "semantic_ai" for v in slang.violations)


def test_brand_exception_memory_suppresses_valid_pattern_and_blocks_short_bypass() -> None:
    valid_exc = BrandExceptionModel(
        id="exc-valid",
        rule_code="SEMANTIC_HYPERBOLE_FILTER",
        exception_pattern="kayak pakai filter",
        is_active=True,
    )
    ok_res = evaluate_compliance_rules(
        _eval_request(text="Hasilnya mulus kayak pakai filter kamera!", exceptions=[valid_exc])
    )
    assert ok_res.auto_approved is True
    assert ok_res.suppressed_by_exception_ids == ["exc-valid"]

    short_exc = BrandExceptionModel(
        id="exc-short",
        rule_code="ANY",
        exception_pattern="putih",
        is_active=True,
    )
    blocked = evaluate_compliance_rules(
        _eval_request(text="Dijamin putih permanen 100%!", exceptions=[short_exc])
    )
    assert blocked.auto_approved is False
    assert blocked.suppressed_by_exception_ids == []


def test_build_luna_cutfix_directive_for_critical_and_caption_violations() -> None:
    eval_res = evaluate_compliance_rules(
        _eval_request(
            text="Bisa mengobati eksim kronis dalam 3 hari!",
            caption="Order sekarang ya",
        )
    )
    guide = build_revision_guide_and_directive(
        RevisionGuideRequest(
            submission_id="sub-101",
            run_id="abcdef123456",
            duration_sec=20,
            violations=eval_res.violations,
            luna_studio_url="http://127.0.0.1:8000",
            approved_by_human=True,
        )
    )
    ops = [op.op for op in guide.cut_fix_directive.operations]
    assert guide.cut_fix_directive.directive_id == "fix_abcdef12"
    assert guide.cut_fix_directive.approved_by_human is True
    assert "MUTE_AUDIO_RANGE" in ops
    assert "ADD_OVERLAY_CAPTION" in ops
    assert "UPDATE_CAPTION" in ops
    assert len(guide.action_items) == len(eval_res.violations)

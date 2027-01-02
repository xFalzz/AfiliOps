"""Hybrid Compliance Evaluator & Luna CutFixDirective generator in Python."""

from __future__ import annotations

from app.compliance.rulebooks import get_rulebook_preset
from app.models import (
    BrandExceptionModel,
    ComplianceEvalRequest,
    ComplianceEvalResponse,
    CutFixDirectiveModel,
    CutFixOperationModel,
    InspectionSegmentModel,
    RevisionActionItemModel,
    RevisionGuideRequest,
    RevisionGuideResponse,
    SubmissionViolationModel,
    ViolationSeverity,
)

PENALTY_BY_SEVERITY: dict[ViolationSeverity, int] = {
    "CRITICAL": 45,
    "WARNING": 18,
    "INFO": 6,
}

MIN_EXCEPTION_PATTERN_LEN = 6


def format_seconds_to_timestamp(total_sec: int) -> str:
    """Format integer seconds into MM:SS timestamp."""
    clamped = max(0, int(total_sec))
    mins, secs = divmod(clamped, 60)
    return f"{mins:02d}:{secs:02d}"


def compute_suggested_cut_range(timestamp_sec: int, duration_sec: int) -> str:
    """Compute a 3-second safe trim/mute window around a detected timestamp."""
    start = max(0, int(timestamp_sec) - 1)
    end = min(max(start, int(duration_sec)), int(timestamp_sec) + 2)
    return f"{format_seconds_to_timestamp(start)} - {format_seconds_to_timestamp(end)}"


def recommend_luna_tool(category: str) -> str:
    """Map violation category to the exact Luna Local Studio editing tool."""
    if category in ("overclaim", "prohibited_claim"):
        return "Full Video Studio / Manual Video Trimmer"
    if category in ("unverified_effect", "disclosure_missing"):
        return "Subtitle Editor"
    return "AI Clipper / Full Video Studio"


def _find_matching_exception(
    rule_code: str,
    text_lower: str,
    exceptions: list[BrandExceptionModel],
) -> BrandExceptionModel | None:
    """Check Brand Exception Memory while blocking patterns shorter than 6 characters."""
    for exc in exceptions:
        if not exc.is_active:
            continue
        if exc.rule_code not in (rule_code, "ANY"):
            continue
        pattern = exc.exception_pattern.strip().lower()
        if len(pattern) < MIN_EXCEPTION_PATTERN_LEN:
            continue
        if pattern in text_lower:
            return exc
    return None


def evaluate_compliance_rules(
    request: ComplianceEvalRequest,
    extra_semantic_findings_count: int = 0,
) -> ComplianceEvalResponse:
    """Run deterministic pattern matching, Indonesian slang regexes, semantic merge, and checklist."""
    rulebook = get_rulebook_preset(request.rulebook_preset)
    violations: list[SubmissionViolationModel] = []
    suppressed_ids: list[str] = []
    suppressed_seen: set[str] = set()
    dedupe_keys: set[str] = set()

    segments = request.inspection.segments or [
        InspectionSegmentModel(
            timestamp_sec=0,
            timestamp_label="00:00",
            channel="caption",
            text=request.caption,
        )
    ]

    for seg in segments:
        text_lower = seg.text.lower()
        for rule in rulebook.rules:
            exact_match = next(
                (pat for pat in rule.forbidden_patterns if pat.lower() in text_lower),
                None,
            )
            semantic_match = (
                None
                if exact_match
                else next((rx for rx in rule.semantic_regexes if rx.search(seg.text)), None)
            )
            if not exact_match and not semantic_match:
                continue

            matched_exc = _find_matching_exception(rule.code, text_lower, request.active_exceptions)
            if matched_exc:
                if matched_exc.id not in suppressed_seen:
                    suppressed_seen.add(matched_exc.id)
                    suppressed_ids.append(matched_exc.id)
                continue

            key = f"{rule.code}@{seg.timestamp_sec}"
            if key in dedupe_keys:
                continue
            dedupe_keys.add(key)

            reason = (
                f'{rule.label} (frasa terlarang: "{exact_match}").'
                if exact_match
                else f"{rule.label} (terdeteksi parafrase/bahasa gaul oleh analisis semantik)."
            )

            violations.append(
                SubmissionViolationModel(
                    id=f"vio-{len(violations) + 1}-{rule.code.lower()}",
                    timestamp_sec=seg.timestamp_sec,
                    timestamp_label=seg.timestamp_label
                    or format_seconds_to_timestamp(seg.timestamp_sec),
                    suggested_cut_range=compute_suggested_cut_range(
                        seg.timestamp_sec,
                        request.duration_sec,
                    ),
                    severity=rule.severity,
                    category=rule.category,
                    rule_code=rule.code,
                    violation_quote=seg.text,
                    reason=reason,
                    detection_source="deterministic_rulebook" if exact_match else "semantic_ai",
                    channel=seg.channel,
                    safe_subtitle_replacement=rule.safe_alternative_hint,
                    luna_tool_hint=recommend_luna_tool(rule.category),
                )
            )

    # Merge external semantic AI findings (e.g., from Gemini Interactions / GenerateContent API)
    for finding in request.semantic_findings:
        text_lower = finding.quote.lower()
        matched_exc = _find_matching_exception(
            finding.rule_code, text_lower, request.active_exceptions
        )
        if matched_exc:
            if matched_exc.id not in suppressed_seen:
                suppressed_seen.add(matched_exc.id)
                suppressed_ids.append(matched_exc.id)
            continue

        key = f"{finding.rule_code}@{finding.timestamp_sec}"
        if key in dedupe_keys:
            continue
        dedupe_keys.add(key)

        category = "overclaim" if finding.severity == "CRITICAL" else "unverified_effect"
        violations.append(
            SubmissionViolationModel(
                id=f"vio-{len(violations) + 1}-sem",
                timestamp_sec=finding.timestamp_sec,
                timestamp_label=format_seconds_to_timestamp(finding.timestamp_sec),
                suggested_cut_range=compute_suggested_cut_range(
                    finding.timestamp_sec,
                    request.duration_sec,
                ),
                severity=finding.severity,
                category=category,
                rule_code=finding.rule_code,
                violation_quote=finding.quote,
                reason=finding.reason,
                detection_source="semantic_ai",
                channel=finding.channel,
                safe_subtitle_replacement=finding.safe_replacement,
                luna_tool_hint=recommend_luna_tool(category),
            )
        )

    # Mandatory checklist evaluation across combined corpus
    full_corpus = " ".join(
        [
            request.inspection.transcript,
            *request.inspection.on_screen_texts,
            request.caption,
        ]
    ).lower()

    for check in rulebook.mandatory_checks:
        present = any(tok.lower() in full_corpus for tok in check.required_tokens)
        if not present:
            check_sec = max(0, request.duration_sec - 1)
            violations.append(
                SubmissionViolationModel(
                    id=f"vio-{len(violations) + 1}-{check.code.lower()}",
                    timestamp_sec=check_sec,
                    timestamp_label=format_seconds_to_timestamp(check_sec),
                    suggested_cut_range=compute_suggested_cut_range(
                        check_sec,
                        request.duration_sec,
                    ),
                    severity=check.severity,
                    category="disclosure_missing",
                    rule_code=check.code,
                    violation_quote=check.label,
                    reason=f"{check.label}.",
                    detection_source="mandatory_checklist",
                    channel="caption",
                    safe_subtitle_replacement=check.fix_hint,
                    luna_tool_hint="Subtitle Editor",
                )
            )

    total_penalty = sum(PENALTY_BY_SEVERITY[v.severity] for v in violations)
    score = max(0, 100 - total_penalty)
    has_critical = any(v.severity == "CRITICAL" for v in violations)
    auto_approved = (not has_critical) and (score >= request.policy.min_auto_approve_score)

    return ComplianceEvalResponse(
        score=score,
        violations=violations,
        suppressed_by_exception_ids=suppressed_ids,
        auto_approved=auto_approved,
        requires_hitl=not auto_approved,
        engine="python-fastapi-hybrid",
        gemini_semantic_count=extra_semantic_findings_count,
    )


def build_revision_guide_and_directive(request: RevisionGuideRequest) -> RevisionGuideResponse:
    """Build Luna Companion timestamped action items and CutFixDirective JSON."""
    operations: list[CutFixOperationModel] = []
    action_items: list[RevisionActionItemModel] = []

    for v in request.violations:
        start_sec = max(0, v.timestamp_sec - 1)
        end_sec = min(request.duration_sec, v.timestamp_sec + 2)

        if v.severity == "CRITICAL":
            operations.append(
                CutFixOperationModel(
                    op="MUTE_AUDIO_RANGE",
                    start_sec=start_sec,
                    end_sec=end_sec,
                    reason=f"Hapus/bisukan klaim berisiko ({v.rule_code}) pada {v.timestamp_label}",
                )
            )
            operations.append(
                CutFixOperationModel(
                    op="ADD_OVERLAY_CAPTION",
                    start_sec=start_sec,
                    end_sec=min(request.duration_sec, end_sec + 1),
                    reason="Tambahkan subtitle pengganti aman sesuai panduan",
                    replacement_text=v.safe_subtitle_replacement,
                )
            )
        elif v.channel == "caption":
            operations.append(
                CutFixOperationModel(
                    op="UPDATE_CAPTION",
                    start_sec=start_sec,
                    end_sec=end_sec,
                    reason=v.reason,
                    replacement_text=v.safe_subtitle_replacement,
                )
            )
        else:
            operations.append(
                CutFixOperationModel(
                    op="ADD_OVERLAY_CAPTION",
                    start_sec=start_sec,
                    end_sec=end_sec,
                    reason=v.reason,
                    replacement_text=v.safe_subtitle_replacement,
                )
            )

        action_items.append(
            RevisionActionItemModel(
                timestamp=v.timestamp_label,
                suggested_cut_range=v.suggested_cut_range,
                severity=v.severity,
                violation_quote=v.violation_quote,
                luna_tool_recommendation=v.luna_tool_hint,
                safe_subtitle_replacement=v.safe_subtitle_replacement,
            )
        )

    summary = (
        "Tidak ada pelanggaran ditemukan. Konten siap dipublikasikan."
        if len(request.violations) == 0
        else (
            f"Ditemukan {len(request.violations)} temuan kepatuhan. "
            "Lakukan edit ringan di Luna Studio sesuai rentang waktu tanpa perlu reshoot total."
        )
    )

    return RevisionGuideResponse(
        summary=summary,
        action_items=action_items,
        cut_fix_directive=CutFixDirectiveModel(
            directive_id=f"fix_{request.run_id[:8]}",
            source_run_id=request.run_id,
            approved_by_human=request.approved_by_human,
            luna_studio_url=request.luna_studio_url,
            operations=operations,
        ),
        engine="python-fastapi-luna-bridge",
    )

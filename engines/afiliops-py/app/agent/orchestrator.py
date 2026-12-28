"""End-to-end Python Phase A Finishing Agent combining SRT parsing, compliance, Luna plan, and HITL gate."""

from __future__ import annotations

import time
import uuid

from app.agent.hitl_gate import canonical_args_sha256, evaluate_hitl_policy_gate
from app.compliance.evaluator import (
    build_revision_guide_and_directive,
    evaluate_compliance_rules,
)
from app.compliance.subtitle_timeline import (
    cues_to_inspection_segments,
    export_cues_to_srt,
    export_cues_to_vtt,
    parse_subtitle_timeline,
    patch_cues_with_violations,
    synthesize_cues_from_transcript,
)
from app.compliance.video_inspector import compile_luna_render_plan
from app.models import (
    AutonomyPolicyModel,
    BrandExceptionModel,
    ComplianceEvalRequest,
    InspectionArtifactModel,
    RevisionGuideRequest,
    RulebookPresetId,
)


def run_phase_a_finishing_agent(
    *,
    submission_id: str,
    creator_handle: str,
    caption: str,
    transcript: str,
    subtitle_text: str | None = None,
    rulebook_preset: RulebookPresetId = "skincare_anti_overclaim",
    duration_sec: int = 15,
    active_exceptions: list[BrandExceptionModel] | None = None,
    policy: AutonomyPolicyModel | None = None,
    luna_studio_url: str | None = None,
) -> dict[str, object]:
    """Execute full deterministic Phase A Python agent pipeline with auditable tool trace."""
    run_id = str(uuid.uuid4())
    active_policy = policy or AutonomyPolicyModel()
    trace: list[dict[str, object]] = []

    def log_step(
        tool_name: str,
        status: str,
        args: dict[str, object],
        summary: str,
        started: float,
    ) -> None:
        gate = evaluate_hitl_policy_gate(tool_name=tool_name, proposed_args=args)
        trace.append(
            {
                "sequenceNo": len(trace) + 1,
                "toolName": tool_name,
                "tier": gate.tier,
                "executionStatus": status,
                "argsSha256": canonical_args_sha256(args),
                "summary": summary,
                "latencyMs": max(1, int((time.perf_counter() - started) * 1000)),
            }
        )

    # Step 1: Parse SRT/VTT or synthesize subtitle cues
    t0 = time.perf_counter()
    cues = (
        parse_subtitle_timeline(subtitle_text)
        if subtitle_text and subtitle_text.strip()
        else synthesize_cues_from_transcript(transcript, duration_sec)
    )
    segments = cues_to_inspection_segments(cues)
    inspection = InspectionArtifactModel(
        transcript=transcript or " ".join(c.text for c in cues),
        on_screen_texts=[c.text for c in cues[:8]],
        segments=segments,
    )
    log_step(
        "inspect_video_and_subtitles",
        "AUTO_EXECUTED",
        {"submissionId": submission_id, "cuesCount": len(cues), "durationSec": duration_sec},
        f"Mengekstrak {len(cues)} segmen subtitle presisi untuk durasi {duration_sec} detik.",
        t0,
    )

    # Step 2: Run Hybrid Compliance Evaluator
    t1 = time.perf_counter()
    eval_res = evaluate_compliance_rules(
        ComplianceEvalRequest(
            inspection=inspection,
            caption=caption,
            rulebook_preset=rulebook_preset,
            active_exceptions=active_exceptions or [],
            policy=active_policy,
            duration_sec=duration_sec,
        )
    )
    log_step(
        "evaluate_compliance_rules",
        "AUTO_EXECUTED",
        {"submissionId": submission_id, "preset": rulebook_preset},
        f"Skor {eval_res.score}/100 ({len(eval_res.violations)} temuan, autoApproved={eval_res.auto_approved}).",
        t1,
    )

    # Step 3: Build Revision Guide, Patched SRT/VTT, and Luna FFmpeg Render Plan
    t2 = time.perf_counter()
    guide = build_revision_guide_and_directive(
        RevisionGuideRequest(
            submission_id=submission_id,
            run_id=run_id,
            duration_sec=duration_sec,
            violations=eval_res.violations,
            luna_studio_url=luna_studio_url,
            approved_by_human=False,
        )
    )
    patched_cues, patched_count = patch_cues_with_violations(cues, eval_res.violations)
    luna_render_plan = compile_luna_render_plan(guide.cut_fix_directive)
    log_step(
        "compile_luna_render_plan",
        "AUTO_DRAFTED",
        {
            "directiveId": guide.cut_fix_directive.directive_id,
            "operationsCount": len(guide.cut_fix_directive.operations),
        },
        (
            f"Menyusun {len(guide.cut_fix_directive.operations)} instruksi Luna Studio "
            f"dan menambal {patched_count} baris subtitle aman."
        ),
        t2,
    )

    # Step 4: Enforce Tier 3 HITL Policy Gate when content fails auto-approve
    hitl_gate_outcome = None
    final_status = "APPROVED_TO_PUBLISH"
    if eval_res.requires_hitl:
        t3 = time.perf_counter()
        proposed = {
            "submissionId": submission_id,
            "creatorHandle": creator_handle,
            "score": eval_res.score,
            "directiveId": guide.cut_fix_directive.directive_id,
        }
        decision = evaluate_hitl_policy_gate(
            tool_name="dispatch_revision_or_rejection",
            proposed_args=proposed,
        )
        hitl_gate_outcome = {
            "intercepted": decision.intercepted,
            "tier": decision.tier,
            "argsSha256": decision.args_sha256,
            "reason": decision.reason,
        }
        final_status = "WAITING_HUMAN_APPROVAL"
        log_step(
            "dispatch_revision_or_rejection",
            "INTERCEPTED_HITL",
            proposed,
            decision.reason,
            t3,
        )

    return {
        "runId": run_id,
        "engine": "python-fastapi-autonomous-agent",
        "submissionId": submission_id,
        "creatorHandle": creator_handle,
        "status": final_status,
        "compliance": eval_res.model_dump(by_alias=True),
        "revisionGuide": guide.model_dump(by_alias=True),
        "lunaRenderPlan": luna_render_plan,
        "patchedSubtitles": {
            "replacedCuesCount": patched_count,
            "srt": export_cues_to_srt(patched_cues),
            "vtt": export_cues_to_vtt(patched_cues),
        },
        "hitlGate": hitl_gate_outcome,
        "toolTrace": trace,
    }

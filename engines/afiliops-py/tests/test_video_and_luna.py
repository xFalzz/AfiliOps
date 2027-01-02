"""Tests for SRT/WebVTT subtitle parser, MP4/WebM binary header inspector, and Luna compiler."""

from __future__ import annotations

import struct

from app.compliance.subtitle_timeline import (
    cues_to_inspection_segments,
    export_cues_to_srt,
    export_cues_to_vtt,
    parse_subtitle_timeline,
    patch_cues_with_violations,
    synthesize_cues_from_transcript,
)
from app.compliance.video_inspector import compile_luna_render_plan, inspect_video_binary_header
from app.models import (
    CutFixDirectiveModel,
    CutFixOperationModel,
    SubmissionViolationModel,
)


def test_parse_patch_and_export_srt_and_vtt() -> None:
    sample_srt = """1
00:00:00,000 --> 00:00:03,000
Halo semuanya, kenalin serum favorit aku!

2
00:00:03,500 --> 00:00:07,000
<i>Dijamin putih permanen dalam 3 hari!</i>
"""
    cues = parse_subtitle_timeline(sample_srt)
    assert len(cues) == 2
    assert cues[1].text == "Dijamin putih permanen dalam 3 hari!"
    assert cues[1].start_sec == 3

    segs = cues_to_inspection_segments(cues)
    assert segs[1].timestamp_label == "00:03"

    vio = SubmissionViolationModel(
        id="v-1",
        timestamp_sec=4,
        timestamp_label="00:04",
        suggested_cut_range="00:03 - 00:06",
        severity="CRITICAL",
        category="overclaim",
        rule_code="BPOM_OVERCLAIM_PERMANENT",
        violation_quote=cues[1].text,
        reason="Overclaim",
        detection_source="deterministic_rulebook",
        channel="audio",
        safe_subtitle_replacement="Membantu mencerahkan kulit secara bertahap.",
        luna_tool_hint="Full Video Studio / Manual Video Trimmer",
    )
    patched, count = patch_cues_with_violations(cues, [vio])
    assert count == 1
    assert patched[1].text == "Membantu mencerahkan kulit secara bertahap."

    srt_out = export_cues_to_srt(patched)
    vtt_out = export_cues_to_vtt(patched)
    assert "00:00:03,500 --> 00:00:07,000" in srt_out
    assert vtt_out.startswith("WEBVTT")
    assert "00:00:03.500 --> 00:00:07.000" in vtt_out


def test_synthesize_cues_and_binary_mp4_mvhd_inspection() -> None:
    cues = synthesize_cues_from_transcript(
        "Halo teman-teman! Serum ini ringan sekali. Gunakan kode GLOW15 sekarang.",
        duration_sec=15,
    )
    assert len(cues) == 3
    assert cues[-1].end_ms == 15_000

    # Construct minimal valid MP4 ftyp + moov/mvhd (version 0, timescale=1000, duration=15000 -> 15.0s)
    ftyp = struct.pack(">I4s4sI", 16, b"ftyp", b"isom", 512)
    mvhd_body = struct.pack(">BBBBIIII", 0, 0, 0, 0, 0, 0, 1000, 15000) + b"\x00" * 8
    mvhd = struct.pack(">I4s", 8 + len(mvhd_body), b"mvhd") + mvhd_body
    moov = struct.pack(">I4s", 8 + len(mvhd), b"moov") + mvhd
    mp4_bytes = ftyp + moov

    info = inspect_video_binary_header(mp4_bytes)
    assert info.valid is True
    assert info.container == "mp4"
    assert info.major_brand == "isom"
    assert info.duration_sec == 15.0

    bad = inspect_video_binary_header(b"NOT_A_VIDEO_FILE_AT_ALL")
    assert bad.valid is False
    assert bad.container == "unsupported"


def test_compile_luna_render_plan_generates_ffmpeg_and_steps() -> None:
    directive = CutFixDirectiveModel(
        directive_id="fix_99998888",
        source_run_id="99998888-1111",
        approved_by_human=True,
        luna_studio_url="http://127.0.0.1:8000",
        operations=[
            CutFixOperationModel(
                op="MUTE_AUDIO_RANGE",
                start_sec=3,
                end_sec=6,
                reason="Mute overclaim",
            ),
            CutFixOperationModel(
                op="ADD_OVERLAY_CAPTION",
                start_sec=3,
                end_sec=7,
                reason="Safe caption",
                replacement_text="Membantu mencerahkan kulit secara bertahap.",
            ),
        ],
    )
    plan = compile_luna_render_plan(directive)
    assert plan["estimatedEditMode"] == "targeted_finishing"
    assert len(plan["lunaJobSteps"]) == 2
    argv = plan["ffmpegArgv"]
    assert isinstance(argv, list)
    assert "-af" in argv
    assert "-vf" in argv

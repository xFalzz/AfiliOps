"""Pure-Python MP4/WebM binary container inspector and Luna Studio / FFmpeg render compiler."""

from __future__ import annotations

import struct
from dataclasses import dataclass

from app.models import CutFixDirectiveModel

MAX_VIDEO_BYTES = 12 * 1024 * 1024
_WEBM_EBML_MAGIC = b"\x1a\x45\xdf\xa3"


@dataclass(frozen=True, slots=True)
class VideoContainerInspection:
    valid: bool
    container: str
    mime_type: str | None
    size_bytes: int
    duration_sec: float | None
    major_brand: str | None
    warnings: tuple[str, ...]


def _parse_mp4_mvhd_duration(data: bytes) -> float | None:
    """Scan top-level MP4 boxes for moov -> mvhd atom to extract exact duration in seconds."""
    offset = 0
    total = len(data)

    while offset + 8 <= total:
        size, box_type = struct.unpack_from(">I4s", data, offset)
        header_len = 8
        if size == 1 and offset + 16 <= total:
            size = struct.unpack_from(">Q", data, offset + 8)[0]
            header_len = 16
        elif size == 0:
            size = total - offset
        if size < header_len or offset + size > total:
            break

        if box_type == b"moov":
            inner = offset + header_len
            moov_end = offset + size
            while inner + 8 <= moov_end:
                sub_size, sub_type = struct.unpack_from(">I4s", data, inner)
                if sub_size < 8 or inner + sub_size > moov_end:
                    break
                if sub_type == b"mvhd" and inner + 28 <= moov_end:
                    version = data[inner + 8]
                    if version == 0 and inner + 28 <= moov_end:
                        timescale, duration = struct.unpack_from(">II", data, inner + 20)
                        if timescale > 0:
                            return round(duration / timescale, 2)
                    elif version == 1 and inner + 40 <= moov_end:
                        timescale, duration = struct.unpack_from(">IQ", data, inner + 28)
                        if timescale > 0:
                            return round(duration / timescale, 2)
                inner += sub_size
        offset += size

    return None


def inspect_video_binary_header(data: bytes) -> VideoContainerInspection:
    """Validate MP4/WebM magic bytes and extract container metadata without external binaries."""
    size_bytes = len(data)
    warnings: list[str] = []

    if size_bytes == 0:
        return VideoContainerInspection(
            valid=False,
            container="unknown",
            mime_type=None,
            size_bytes=0,
            duration_sec=None,
            major_brand=None,
            warnings=("File video kosong (0 byte).",),
        )

    if size_bytes > MAX_VIDEO_BYTES:
        warnings.append(
            f"Ukuran file ({size_bytes} byte) melebihi batas maksimal {MAX_VIDEO_BYTES} byte (12 MB)."
        )

    if size_bytes >= 12 and data[4:8] == b"ftyp":
        major_brand = data[8:12].decode("ascii", errors="replace").strip()
        duration = _parse_mp4_mvhd_duration(data)
        if duration is None:
            warnings.append("Atom mvhd tidak berada di awal header (moov mungkin di akhir file).")
        return VideoContainerInspection(
            valid=len(warnings) == 0 or size_bytes <= MAX_VIDEO_BYTES,
            container="mp4",
            mime_type="video/mp4",
            size_bytes=size_bytes,
            duration_sec=duration,
            major_brand=major_brand,
            warnings=tuple(warnings),
        )

    if size_bytes >= 4 and data[:4] == _WEBM_EBML_MAGIC:
        return VideoContainerInspection(
            valid=size_bytes <= MAX_VIDEO_BYTES,
            container="webm",
            mime_type="video/webm",
            size_bytes=size_bytes,
            duration_sec=None,
            major_brand="webm-ebml",
            warnings=tuple(warnings),
        )

    return VideoContainerInspection(
        valid=False,
        container="unsupported",
        mime_type=None,
        size_bytes=size_bytes,
        duration_sec=None,
        major_brand=None,
        warnings=("Signature biner tidak cocok dengan format MP4 (ftyp) atau WebM (EBML).",),
    )


def _escape_ffmpeg_drawtext(text: str) -> str:
    cleaned = (text or "").replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    return cleaned.replace("\n", " ").strip()[:160]


def compile_luna_render_plan(
    directive: CutFixDirectiveModel,
    input_filename: str = "input_draft.mp4",
    output_filename: str = "finishing_compliant.mp4",
) -> dict[str, object]:
    """Compile a CutFixDirective into Luna Studio job steps + safe FFmpeg filtergraph arguments."""
    audio_filters: list[str] = []
    video_filters: list[str] = []
    caption_updates: list[str] = []
    luna_steps: list[dict[str, object]] = []

    for idx, op in enumerate(directive.operations, start=1):
        start_s = max(0, int(op.start_sec))
        end_s = max(start_s + 1, int(op.end_sec))

        if op.op == "MUTE_AUDIO_RANGE":
            audio_filters.append(f"volume=enable='between(t,{start_s},{end_s})':volume=0")
            luna_steps.append(
                {
                    "step": idx,
                    "tool": "audio_duck_mute",
                    "startSec": start_s,
                    "endSec": end_s,
                    "reason": op.reason,
                }
            )
        elif op.op == "ADD_OVERLAY_CAPTION":
            safe_txt = _escape_ffmpeg_drawtext(op.replacement_text or op.reason)
            video_filters.append(
                "drawtext="
                f"text='{safe_txt}':"
                f"enable='between(t,{start_s},{end_s})':"
                "fontcolor=white:fontsize=28:box=1:boxcolor=black@0.65:boxborderw=10:"
                "x=(w-text_w)/2:y=h-th-64"
            )
            luna_steps.append(
                {
                    "step": idx,
                    "tool": "subtitle_overlay",
                    "startSec": start_s,
                    "endSec": end_s,
                    "text": op.replacement_text or op.reason,
                }
            )
        elif op.op == "TRIM_SEGMENT":
            luna_steps.append(
                {
                    "step": idx,
                    "tool": "timeline_trim",
                    "startSec": start_s,
                    "endSec": end_s,
                    "reason": op.reason,
                }
            )
        elif op.op == "UPDATE_CAPTION":
            caption_updates.append(op.replacement_text or op.reason)
            luna_steps.append(
                {
                    "step": idx,
                    "tool": "caption_patch",
                    "replacementText": op.replacement_text or op.reason,
                }
            )

    ffmpeg_args: list[str] = ["ffmpeg", "-y", "-i", input_filename]
    if video_filters:
        ffmpeg_args.extend(["-vf", ",".join(video_filters)])
    if audio_filters:
        ffmpeg_args.extend(["-af", ",".join(audio_filters)])
    ffmpeg_args.extend(["-c:v", "libx264", "-c:a", "aac", "-movflags", "+faststart", output_filename])

    return {
        "directiveId": directive.directive_id,
        "sourceRunId": directive.source_run_id,
        "approvedByHuman": directive.approved_by_human,
        "targetStudioUrl": directive.luna_studio_url or "http://127.0.0.1:8000",
        "lunaJobSteps": luna_steps,
        "captionUpdates": caption_updates,
        "ffmpegArgv": ffmpeg_args,
        "estimatedEditMode": (
            "no_edit_needed"
            if len(luna_steps) == 0
            else ("caption_only" if not audio_filters and not video_filters else "targeted_finishing")
        ),
    }

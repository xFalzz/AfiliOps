"""SRT & WebVTT subtitle timeline parser, violation mapper, and compliant caption patcher."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.compliance.evaluator import format_seconds_to_timestamp
from app.models import InspectionSegmentModel, SubmissionViolationModel

_SRT_TIME_RE = re.compile(
    r"(?P<sh>\d{1,2}):(?P<sm>\d{2}):(?P<ss>\d{2})[,.](?P<sms>\d{3})\s*-->\s*"
    r"(?P<eh>\d{1,2}):(?P<em>\d{2}):(?P<es>\d{2})[,.](?P<ems>\d{3})"
)
_VTT_SHORT_TIME_RE = re.compile(
    r"(?P<sm>\d{2}):(?P<ss>\d{2})\.(?P<sms>\d{3})\s*-->\s*"
    r"(?P<em>\d{2}):(?P<es>\d{2})\.(?P<ems>\d{3})"
)
_HTML_TAG_RE = re.compile(r"<[^>]+>")


@dataclass(frozen=True, slots=True)
class SubtitleCue:
    index: int
    start_ms: int
    end_ms: int
    text: str

    @property
    def start_sec(self) -> int:
        return self.start_ms // 1000

    @property
    def end_sec(self) -> int:
        return max(self.start_sec, (self.end_ms + 999) // 1000)


def _hms_to_ms(hours: int, minutes: int, seconds: int, millis: int) -> int:
    return ((hours * 3600) + (minutes * 60) + seconds) * 1000 + millis


def format_ms_to_srt(ms: int) -> str:
    clamped = max(0, int(ms))
    hours, rem = divmod(clamped, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


def format_ms_to_vtt(ms: int) -> str:
    return format_ms_to_srt(ms).replace(",", ".")


def parse_subtitle_timeline(raw_text: str) -> list[SubtitleCue]:
    """Parse either SRT or WebVTT subtitle content into normalized millisecond cues."""
    cleaned = (raw_text or "").lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not cleaned:
        return []

    blocks = re.split(r"\n{2,}", cleaned)
    cues: list[SubtitleCue] = []

    for block in blocks:
        lines = [line.strip() for line in block.split("\n") if line.strip()]
        if not lines:
            continue
        if lines[0].upper().startswith("WEBVTT") or lines[0].upper().startswith("NOTE"):
            continue

        time_line_idx = -1
        start_ms = 0
        end_ms = 0

        for idx, line in enumerate(lines):
            m_full = _SRT_TIME_RE.search(line)
            if m_full:
                start_ms = _hms_to_ms(
                    int(m_full.group("sh")),
                    int(m_full.group("sm")),
                    int(m_full.group("ss")),
                    int(m_full.group("sms")),
                )
                end_ms = _hms_to_ms(
                    int(m_full.group("eh")),
                    int(m_full.group("em")),
                    int(m_full.group("es")),
                    int(m_full.group("ems")),
                )
                time_line_idx = idx
                break

            m_short = _VTT_SHORT_TIME_RE.search(line)
            if m_short:
                start_ms = _hms_to_ms(
                    0,
                    int(m_short.group("sm")),
                    int(m_short.group("ss")),
                    int(m_short.group("sms")),
                )
                end_ms = _hms_to_ms(
                    0,
                    int(m_short.group("em")),
                    int(m_short.group("es")),
                    int(m_short.group("ems")),
                )
                time_line_idx = idx
                break

        if time_line_idx == -1 or time_line_idx + 1 >= len(lines):
            continue

        payload_text = " ".join(lines[time_line_idx + 1 :])
        plain_text = _HTML_TAG_RE.sub("", payload_text).strip()
        if not plain_text:
            continue

        cues.append(
            SubtitleCue(
                index=len(cues) + 1,
                start_ms=start_ms,
                end_ms=max(start_ms + 500, end_ms),
                text=plain_text,
            )
        )

    return cues


def cues_to_inspection_segments(cues: list[SubtitleCue]) -> list[InspectionSegmentModel]:
    """Convert parsed subtitle cues into AfiliOps compliance InspectionSegmentModel list."""
    return [
        InspectionSegmentModel(
            timestamp_sec=cue.start_sec,
            timestamp_label=format_seconds_to_timestamp(cue.start_sec),
            channel="audio",
            text=cue.text,
        )
        for cue in cues
    ]


def patch_cues_with_violations(
    cues: list[SubtitleCue],
    violations: list[SubmissionViolationModel],
) -> tuple[list[SubtitleCue], int]:
    """Replace risky subtitle cues with BPOM-safe alternative text from compliance findings."""
    patched: list[SubtitleCue] = []
    replaced_count = 0

    for cue in cues:
        matching_vio = next(
            (
                v
                for v in violations
                if v.channel != "caption"
                and (
                    (cue.start_sec <= v.timestamp_sec <= cue.end_sec)
                    or (abs(cue.start_sec - v.timestamp_sec) <= 1)
                )
            ),
            None,
        )
        if matching_vio:
            replaced_count += 1
            patched.append(
                SubtitleCue(
                    index=cue.index,
                    start_ms=cue.start_ms,
                    end_ms=cue.end_ms,
                    text=matching_vio.safe_subtitle_replacement,
                )
            )
        else:
            patched.append(cue)

    return patched, replaced_count


def export_cues_to_srt(cues: list[SubtitleCue]) -> str:
    """Serialize cues to standard SubRip (.srt) format for Luna Studio / CapCut."""
    blocks: list[str] = []
    for idx, cue in enumerate(cues, start=1):
        blocks.append(
            f"{idx}\n{format_ms_to_srt(cue.start_ms)} --> {format_ms_to_srt(cue.end_ms)}\n{cue.text}"
        )
    return "\n\n".join(blocks) + ("\n" if blocks else "")


def export_cues_to_vtt(cues: list[SubtitleCue]) -> str:
    """Serialize cues to WebVTT (.vtt) format for browser <track> playback."""
    blocks = ["WEBVTT"]
    for cue in cues:
        blocks.append(
            f"{format_ms_to_vtt(cue.start_ms)} --> {format_ms_to_vtt(cue.end_ms)}\n{cue.text}"
        )
    return "\n\n".join(blocks) + "\n"


def synthesize_cues_from_transcript(
    transcript: str,
    duration_sec: int,
) -> list[SubtitleCue]:
    """Deterministically slice a plain transcript into evenly paced subtitle cues."""
    sentences = [
        part.strip()
        for part in re.split(r"(?<=[.!?])\s+|\n+", (transcript or "").strip())
        if part.strip()
    ]
    if not sentences:
        return []

    total_ms = max(3000, int(duration_sec) * 1000)
    total_chars = sum(max(1, len(s)) for s in sentences)
    cursor_ms = 0
    cues: list[SubtitleCue] = []

    for idx, sentence in enumerate(sentences, start=1):
        share_ms = max(1200, int((len(sentence) / total_chars) * total_ms))
        end_ms = total_ms if idx == len(sentences) else min(total_ms, cursor_ms + share_ms)
        cues.append(
            SubtitleCue(
                index=idx,
                start_ms=cursor_ms,
                end_ms=max(cursor_ms + 800, end_ms),
                text=sentence,
            )
        )
        cursor_ms = end_ms

    return cues

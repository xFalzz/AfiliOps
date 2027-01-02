"""Anonymized JSONL dataset exporter for AfiliOps AI Finishing model calibration."""

from __future__ import annotations

import json

from app.models import TrainingExportRequest, TrainingExportResponse
from app.security import redact_pii_text


def export_hitl_training_jsonl(request: TrainingExportRequest) -> TrainingExportResponse:
    """Convert human-reviewed HITL compliance decisions into PII-safe JSONL training rows."""
    lines: list[str] = []
    for item in request.examples:
        record = {
            "submission_id": item.submission_id,
            "rulebook_preset": item.rulebook_preset,
            "input": {
                "caption": redact_pii_text(item.caption),
                "transcript": redact_pii_text(item.transcript),
            },
            "automated_audit": {
                "score": item.score,
                "violations": [
                    {
                        "rule_code": v.rule_code,
                        "severity": v.severity,
                        "timestamp_sec": v.timestamp_sec,
                        "quote": redact_pii_text(v.violation_quote),
                    }
                    for v in item.violations
                ],
            },
            "human_label": {
                "decision": item.human_decision,
                "note": redact_pii_text(item.human_note),
            },
        }
        lines.append(json.dumps(record, ensure_ascii=False))

    return TrainingExportResponse(
        record_count=len(lines),
        jsonl="\n".join(lines) + ("\n" if lines else ""),
    )

"""Deterministic fraud & risk anomaly detector for Phase B affiliate payouts."""

from __future__ import annotations

from collections import Counter

from app.finance.money import round_half_up_pct
from app.models import AutonomyPolicyModel, CsvParseResponse, PayoutAnomalyModel

POSTAL_BURST_THRESHOLD = 5


def detect_payout_anomalies(
    *,
    creator_handle: str,
    cleaned: CsvParseResponse,
    policy: AutonomyPolicyModel,
    phase_a_cleared: bool,
) -> list[PayoutAnomalyModel]:
    """Detect Phase A gate blocks, return spikes, and postal-code self-buying clusters."""
    handle = creator_handle.strip().lower()
    completed = [o for o in cleaned.completed_orders if o.creator_handle == handle]
    returned = [o for o in cleaned.returned_orders if o.creator_handle == handle]
    combined = [*completed, *returned]

    anomalies: list[PayoutAnomalyModel] = []

    if policy.require_approved_phase_a_for_payout and not phase_a_cleared:
        anomalies.append(
            PayoutAnomalyModel(
                code="UNAPPROVED_PHASE_A",
                severity="CRITICAL",
                message="Konten Fase A belum berstatus disetujui (APPROVED_TO_PUBLISH).",
            )
        )

    denom = len(completed) + len(returned)
    if denom > 0:
        return_rate_pct = round_half_up_pct(len(returned), denom)
        if return_rate_pct > policy.max_return_rate_pct:
            anomalies.append(
                PayoutAnomalyModel(
                    code="RETURN_SPIKE",
                    severity="CRITICAL",
                    message=(
                        f"Tingkat retur {return_rate_pct}% ({len(returned)}/{denom}) "
                        f"melampaui ambang kebijakan {policy.max_return_rate_pct}%."
                    ),
                )
            )

    postal_counts = Counter(o.postal_code for o in combined if o.postal_code)
    for postal, count in postal_counts.items():
        if count >= POSTAL_BURST_THRESHOLD:
            anomalies.append(
                PayoutAnomalyModel(
                    code="POSTAL_BURST",
                    severity="CRITICAL",
                    message=(
                        f"Terdeteksi {count} pesanan dari kode pos identik ({postal}); "
                        "indikasi self-buying perlu verifikasi HITL."
                    ),
                )
            )
            break

    return anomalies

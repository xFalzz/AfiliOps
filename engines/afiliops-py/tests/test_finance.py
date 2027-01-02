"""Unit tests for Python Deterministic Finance, CSV Parser, and Anomaly Detector."""

from __future__ import annotations

import pytest

from app.finance.calculator import generate_payout_slip_csv, reconcile_campaign_csv
from app.finance.csv_parser import parse_and_clean_affiliate_csv
from app.finance.money import (
    clamp_non_negative_payout,
    format_idr,
    generate_idempotency_key,
    mul_bps_round_half_up,
    parse_idr_int,
    round_half_up_pct,
)
from app.models import (
    AutonomyPolicyModel,
    CreatorReconcileConfigModel,
    ReconcileCampaignRequest,
    SlipCsvRowModel,
)


def test_exact_idr_bps_rounding_and_debt_clamping() -> None:
    assert mul_bps_round_half_up(100_000, 1000) == 10_000
    assert mul_bps_round_half_up(10_005, 1000) == 1_001
    assert mul_bps_round_half_up(125_555, 1250) == 15_694
    assert mul_bps_round_half_up(0, 1000) == 0
    assert round_half_up_pct(1, 2) == 50
    assert round_half_up_pct(3, 8) == 38  # 37.5% -> 38 half-up
    assert parse_idr_int("Rp 1.250.000") == 1_250_000
    assert format_idr(1_250_000) == "Rp 1.250.000"

    net, debt = clamp_non_negative_payout(-45_000)
    assert net == 0
    assert debt == 45_000


def test_csv_parser_deduplicates_orders_and_strips_pii() -> None:
    raw_csv = "\n".join(
        [
            "order_id,creator_handle,order_status,order_amount_idr,postal_code,buyer_phone",
            "O1,nadia.glow,COMPLETED,150000,16110,081234567890",
            "O1,@nadia.glow,COMPLETED,150000,16110,081234567890",
            "O2,nadia.glow,BATAL,100000,16111,081299998888",
            "O3,nadia.glow,RETUR,50000,16112,081277776666",
            ",broken_row,UNKNOWN,-10,16113,",
        ]
    )
    cleaned = parse_and_clean_affiliate_csv(raw_csv)
    assert len(cleaned.completed_orders) == 1
    assert len(cleaned.cancelled_orders) == 1
    assert len(cleaned.returned_orders) == 1
    assert cleaned.duplicate_order_ids == ["O1"]
    assert cleaned.rejected_rows_count == 1
    assert cleaned.unique_creators == ["@nadia.glow"]


def test_csv_parser_rejects_missing_required_headers() -> None:
    with pytest.raises(ValueError, match="Header CSV wajib mengandung"):
        parse_and_clean_affiliate_csv("foo,bar\n1,2\n")


def test_reconcile_detects_return_spike_and_postal_burst() -> None:
    csv_text = "\n".join(
        [
            "order_id,creator_handle,order_status,order_amount_idr,postal_code",
            "A1,@burst.creator,COMPLETED,100000,40111",
            "A2,@burst.creator,COMPLETED,100000,40111",
            "A3,@burst.creator,COMPLETED,100000,40111",
            "A4,@burst.creator,RETURNED,100000,40111",
            "A5,@burst.creator,RETURNED,100000,40111",
        ]
    )
    res = reconcile_campaign_csv(
        ReconcileCampaignRequest(
            campaign_id="camp-99",
            period="2026-12",
            csv_text=csv_text,
            policy=AutonomyPolicyModel(max_return_rate_pct=25),
            creators=[
                CreatorReconcileConfigModel(
                    creator_id="cr-99",
                    creator_handle="@burst.creator",
                    base_fee_idr="200000",
                    commission_bps=1000,
                    phase_a_cleared=False,
                )
            ],
        )
    )
    batch = res.batches[0]
    codes = {a.code for a in batch.anomalies}
    assert batch.status == "HELD_ANOMALY"
    assert batch.requires_hitl is True
    assert codes == {"UNAPPROVED_PHASE_A", "RETURN_SPIKE", "POSTAL_BURST"}
    assert batch.net_payout_idr == "210000"  # 200k + 30k valid - 20k return
    assert batch.idempotency_key == generate_idempotency_key("camp-99", "cr-99", "2026-12")


def test_slip_csv_neutralizes_formula_injection() -> None:
    csv_out = generate_payout_slip_csv(
        [
            SlipCsvRowModel(
                batch_id="b-1",
                period="2026-12",
                creator_handle="=SUM(A1:A5)",
                base_fee_idr="100000",
                valid_commission_idr="25000",
                bonus_idr="0",
                return_deduction_idr="0",
                net_payout_idr="125000",
                status="AUTO_QUEUE_READY",
                idempotency_key="deadbeef",
            )
        ]
    )
    assert "'=SUM(A1:A5)" in csv_out

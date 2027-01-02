"""Tests for Multi-Marketplace CSV adapters, Cohort Risk Grading, and Cashflow Forecasting."""

from __future__ import annotations

from app.finance.calculator import reconcile_campaign_csv
from app.finance.forecasting import build_cashflow_forecast, summarize_campaign_cohort
from app.finance.marketplace_adapters import adapt_marketplace_csv
from app.models import AutonomyPolicyModel, ReconcileCampaignRequest


def test_shopee_semicolon_csv_adapter_strips_pii_and_normalizes_idr() -> None:
    shopee_raw = "\n".join(
        [
            "No. Pesanan;Username Kreator;Status Pesanan;Total Pembayaran;Kode Pos;Nama Pembeli;No. Telepon",
            "SHP-001;nadia.glow;Selesai;Rp 150.000,00;16110;Budi Rahasia;081234567890",
            "SHP-002;nadia.glow;Pengembalian;Rp 75.000,00;16111;Siti Rahasia;081299998888",
            "SHP-003;nadia.glow;Dibatalkan;Rp 50.000,00;16112;Andi Rahasia;081277776666",
        ]
    )
    adapted = adapt_marketplace_csv(shopee_raw)
    assert adapted.marketplace == "shopee_affiliate"
    assert adapted.delimiter == ";"
    assert adapted.row_count == 3
    assert "Nama Pembeli" in adapted.dropped_pii_columns
    assert "No. Telepon" in adapted.dropped_pii_columns
    assert "Budi Rahasia" not in adapted.normalized_csv
    assert "081234567890" not in adapted.normalized_csv

    rec = reconcile_campaign_csv(
        ReconcileCampaignRequest(
            campaign_id="camp-shopee",
            period="2026-12",
            csv_text=adapted.normalized_csv,
            policy=AutonomyPolicyModel(max_return_rate_pct=60),
        )
    )
    assert rec.total_valid_orders == 1
    assert rec.batches[0].valid_commission_idr == "15000"
    assert rec.batches[0].return_deduction_idr == "7500"
    assert rec.batches[0].net_payout_idr == "7500"


def test_cohort_analytics_and_three_scenario_forecast() -> None:
    csv_text = "\n".join(
        [
            "order_id,creator_handle,order_status,order_amount_idr,postal_code",
            "O1,@safe.creator,COMPLETED,100000,12110",
            "O2,@safe.creator,COMPLETED,100000,12111",
            "O3,@risky.creator,COMPLETED,100000,40123",
            "O4,@risky.creator,RETURNED,100000,40123",
            "O5,@risky.creator,RETURNED,100000,40123",
            "O6,@risky.creator,RETURNED,100000,40123",
            "O7,@risky.creator,RETURNED,100000,40123",
        ]
    )
    rec = reconcile_campaign_csv(
        ReconcileCampaignRequest(
            campaign_id="camp-cohort",
            period="2026-12",
            csv_text=csv_text,
        )
    )
    cohort = summarize_campaign_cohort(rec.batches)
    assert cohort["creatorCount"] == 2
    assert cohort["riskDistribution"]["CRITICAL_HOLD"] == 1
    assert cohort["riskDistribution"]["LOW"] == 1

    forecast = build_cashflow_forecast(
        projected_orders=100,
        avg_order_value_idr=100_000,
        base_fee_idr=250_000,
        commission_bps=1000,
        expected_return_rate_pct=10,
    )
    baseline = forecast["scenarios"]["baseline"]
    assert baseline["validOrders"] == 90
    assert baseline["commissionIdr"] == "900000"
    assert baseline["estimatedNetPayoutIdr"] == "1150000"

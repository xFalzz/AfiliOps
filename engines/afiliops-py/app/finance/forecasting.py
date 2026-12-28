"""Creator cohort risk grading, cashflow forecasting, and reconciliation diff engine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from app.finance.money import mul_bps_round_half_up, parse_idr_int, round_half_up_pct
from app.models import ReconcileBatchOutcomeModel

RiskGrade = Literal["LOW", "WATCH", "HIGH_RISK", "CRITICAL_HOLD"]


@dataclass(frozen=True, slots=True)
class CreatorCohortMetrics:
    creator_handle: str
    risk_score: int
    risk_grade: RiskGrade
    net_payout_idr: int
    gross_sales_idr: int
    effective_commission_pct: float
    return_rate_pct: int
    leakage_prevented_idr: int


def grade_creator_risk(batch: ReconcileBatchOutcomeModel) -> CreatorCohortMetrics:
    """Compute deterministic 0-100 risk score and cohort grade for a reconciled batch."""
    risk = 0
    ret_pct = batch.order_stats.return_rate_pct
    if ret_pct >= 40:
        risk += 45
    elif ret_pct >= 25:
        risk += 28
    elif ret_pct >= 15:
        risk += 12

    for anomaly in batch.anomalies:
        if anomaly.code == "POSTAL_BURST":
            risk += 40
        elif anomaly.code == "RETURN_SPIKE":
            risk += 25
        elif anomaly.code == "UNAPPROVED_PHASE_A":
            risk += 20
        else:
            risk += 15

    if batch.status == "HELD_ANOMALY":
        risk = max(risk, 70)

    risk = min(100, max(0, risk))
    grade: RiskGrade = (
        "CRITICAL_HOLD"
        if risk >= 70
        else ("HIGH_RISK" if risk >= 45 else ("WATCH" if risk >= 20 else "LOW"))
    )

    gross = parse_idr_int(batch.gross_sales_idr)
    net = parse_idr_int(batch.net_payout_idr)
    prevented = parse_idr_int(batch.prevented_leakage_idr)
    eff_pct = round((net / gross) * 100, 2) if gross > 0 else 0.0

    return CreatorCohortMetrics(
        creator_handle=batch.creator_handle,
        risk_score=risk,
        risk_grade=grade,
        net_payout_idr=net,
        gross_sales_idr=gross,
        effective_commission_pct=eff_pct,
        return_rate_pct=ret_pct,
        leakage_prevented_idr=prevented,
    )


def build_cashflow_forecast(
    *,
    projected_orders: int,
    avg_order_value_idr: int,
    base_fee_idr: int,
    commission_bps: int,
    expected_return_rate_pct: int,
) -> dict[str, object]:
    """Compute exact 3-scenario IDR payout forecast (optimistic, baseline, stress)."""
    orders = max(0, int(projected_orders))
    aov = max(0, int(avg_order_value_idr))
    base_fee = max(0, int(base_fee_idr))
    bps = max(0, min(10000, int(commission_bps)))
    base_ret = max(0, min(100, int(expected_return_rate_pct)))

    scenarios: dict[str, dict[str, object]] = {}
    for name, ret_pct in (
        ("optimistic", max(0, base_ret - 5)),
        ("baseline", base_ret),
        ("stress", min(95, base_ret + 15)),
    ):
        returned_orders = round_half_up_pct(orders * ret_pct, 10000) if orders else 0
        returned_orders = (orders * ret_pct + 50) // 100
        valid_orders = max(0, orders - returned_orders)
        valid_gmv = valid_orders * aov
        commission = mul_bps_round_half_up(valid_gmv, bps)
        total_payout = base_fee + commission
        leakage_saved = mul_bps_round_half_up(returned_orders * aov, bps)
        scenarios[name] = {
            "returnRatePct": ret_pct,
            "validOrders": valid_orders,
            "returnedOrders": returned_orders,
            "validSalesIdr": str(valid_gmv),
            "commissionIdr": str(commission),
            "baseFeeIdr": str(base_fee),
            "estimatedNetPayoutIdr": str(total_payout),
            "leakagePreventedIdr": str(leakage_saved),
        }

    return {
        "inputs": {
            "projectedOrders": orders,
            "avgOrderValueIdr": str(aov),
            "baseFeeIdr": str(base_fee),
            "commissionBps": bps,
            "expectedReturnRatePct": base_ret,
        },
        "scenarios": scenarios,
    }


def summarize_campaign_cohort(batches: list[ReconcileBatchOutcomeModel]) -> dict[str, object]:
    """Aggregate cohort risk distribution and total IDR exposure across all batches."""
    graded = [grade_creator_risk(b) for b in batches]
    grade_counts: dict[str, int] = {
        "LOW": 0,
        "WATCH": 0,
        "HIGH_RISK": 0,
        "CRITICAL_HOLD": 0,
    }
    for item in graded:
        grade_counts[item.risk_grade] += 1

    total_net = sum(g.net_payout_idr for g in graded)
    total_gross = sum(g.gross_sales_idr for g in graded)
    total_prevented = sum(g.leakage_prevented_idr for g in graded)
    avg_return = (
        round_half_up_pct(sum(g.return_rate_pct for g in graded), len(graded) * 100)
        if graded
        else 0
    )

    return {
        "creatorCount": len(graded),
        "totalGrossSalesIdr": str(total_gross),
        "totalNetPayoutIdr": str(total_net),
        "totalLeakagePreventedIdr": str(total_prevented),
        "avgReturnRatePct": avg_return,
        "riskDistribution": grade_counts,
        "creators": [
            {
                "creatorHandle": g.creator_handle,
                "riskScore": g.risk_score,
                "riskGrade": g.risk_grade,
                "netPayoutIdr": str(g.net_payout_idr),
                "grossSalesIdr": str(g.gross_sales_idr),
                "effectiveCommissionPct": g.effective_commission_pct,
                "returnRatePct": g.return_rate_pct,
                "leakagePreventedIdr": str(g.leakage_prevented_idr),
            }
            for g in sorted(graded, key=lambda x: x.risk_score, reverse=True)
        ],
    }

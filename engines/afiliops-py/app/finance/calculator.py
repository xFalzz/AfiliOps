"""Deterministic multi-creator payout calculator and formula-safe CSV slip exporter."""

from __future__ import annotations

from app.finance.anomaly_detector import detect_payout_anomalies
from app.finance.csv_parser import parse_and_clean_affiliate_csv
from app.finance.money import (
    clamp_non_negative_payout,
    generate_idempotency_key,
    mul_bps_round_half_up,
    parse_idr_int,
    round_half_up_pct,
)
from app.models import (
    AutonomyPolicyModel,
    CreatorReconcileConfigModel,
    CsvParseResponse,
    PayoutOrderStatsModel,
    PayoutStatus,
    ReconcileBatchOutcomeModel,
    ReconcileCampaignRequest,
    ReconcileCampaignResponse,
    SlipCsvRowModel,
)
from app.security import escape_csv_field


def calculate_creator_payout(
    *,
    campaign_id: str,
    period: str,
    creator: CreatorReconcileConfigModel,
    cleaned: CsvParseResponse,
    policy: AutonomyPolicyModel,
) -> ReconcileBatchOutcomeModel:
    """Compute exact IDR payout, prevented leakage, anomalies, and HITL gate for one creator."""
    handle = creator.creator_handle.strip().lower()
    if handle and not handle.startswith("@"):
        handle = f"@{handle}"

    completed = [o for o in cleaned.completed_orders if o.creator_handle == handle]
    cancelled = [o for o in cleaned.cancelled_orders if o.creator_handle == handle]
    returned = [o for o in cleaned.returned_orders if o.creator_handle == handle]

    gross_sales_idr = 0
    valid_commission_idr = 0
    for order in completed:
        amt = parse_idr_int(order.order_amount_idr)
        gross_sales_idr += amt
        valid_commission_idr += mul_bps_round_half_up(amt, creator.commission_bps)

    return_deduction_idr = sum(
        mul_bps_round_half_up(parse_idr_int(o.order_amount_idr), creator.commission_bps)
        for o in returned
    )
    cancelled_leakage_idr = sum(
        mul_bps_round_half_up(parse_idr_int(o.order_amount_idr), creator.commission_bps)
        for o in cancelled
    )

    prevented_leakage_idr = return_deduction_idr + cancelled_leakage_idr
    base_fee_idr = parse_idr_int(creator.base_fee_idr)
    bonus_idr = parse_idr_int(creator.bonus_idr)

    raw_net = base_fee_idr + valid_commission_idr + bonus_idr - return_deduction_idr
    net_payout_idr, carry_forward_debt_idr = clamp_non_negative_payout(raw_net)

    denom = len(completed) + len(returned)
    return_rate_pct = round_half_up_pct(len(returned), denom)

    anomalies = detect_payout_anomalies(
        creator_handle=handle,
        cleaned=cleaned,
        policy=policy,
        phase_a_cleared=creator.phase_a_cleared,
    )

    exceeds_threshold = net_payout_idr > policy.max_auto_queue_payout_idr
    has_anomalies = len(anomalies) > 0
    phase_a_blocked = policy.require_approved_phase_a_for_payout and not creator.phase_a_cleared
    requires_hitl = exceeds_threshold or has_anomalies or phase_a_blocked

    status: PayoutStatus = (
        "HELD_ANOMALY"
        if (requires_hitl and has_anomalies)
        else ("WAITING_HUMAN_APPROVAL" if requires_hitl else "AUTO_QUEUE_READY")
    )

    return ReconcileBatchOutcomeModel(
        creator_id=creator.creator_id,
        creator_handle=handle,
        idempotency_key=generate_idempotency_key(campaign_id, creator.creator_id, period),
        base_fee_idr=str(base_fee_idr),
        gross_sales_idr=str(gross_sales_idr),
        valid_commission_idr=str(valid_commission_idr),
        bonus_idr=str(bonus_idr),
        return_deduction_idr=str(return_deduction_idr),
        carry_forward_debt_idr=str(carry_forward_debt_idr),
        net_payout_idr=str(net_payout_idr),
        prevented_leakage_idr=str(prevented_leakage_idr),
        commission_bps_applied=creator.commission_bps,
        order_stats=PayoutOrderStatsModel(
            total_raw_rows=len(completed) + len(cancelled) + len(returned),
            valid_completed_count=len(completed),
            cancelled_count=len(cancelled),
            returned_count=len(returned),
            duplicate_count=len(cleaned.duplicate_order_ids),
            return_rate_pct=return_rate_pct,
        ),
        anomalies=anomalies,
        status=status,
        requires_hitl=requires_hitl,
    )


def reconcile_campaign_csv(request: ReconcileCampaignRequest) -> ReconcileCampaignResponse:
    """Parse CSV and reconcile every participating creator deterministically."""
    cleaned = parse_and_clean_affiliate_csv(request.csv_text)

    creator_map: dict[str, CreatorReconcileConfigModel] = {}
    for c in request.creators:
        h = c.creator_handle.strip().lower()
        h = h if h.startswith("@") else f"@{h}"
        creator_map[h] = c

    batches: list[ReconcileBatchOutcomeModel] = []
    total_prevented = 0

    for handle in cleaned.unique_creators:
        cfg = creator_map.get(
            handle,
            CreatorReconcileConfigModel(
                creator_id=f"auto:{handle}",
                creator_handle=handle,
                base_fee_idr="0",
                bonus_idr="0",
                commission_bps=1000,
                phase_a_cleared=True,
            ),
        )
        outcome = calculate_creator_payout(
            campaign_id=request.campaign_id,
            period=request.period,
            creator=cfg,
            cleaned=cleaned,
            policy=request.policy,
        )
        total_prevented += int(outcome.prevented_leakage_idr)
        batches.append(outcome)

    return ReconcileCampaignResponse(
        cleaned_summary=cleaned,
        batches=batches,
        total_valid_orders=len(cleaned.completed_orders),
        total_dropped_orders=len(cleaned.cancelled_orders) + len(cleaned.returned_orders),
        duplicate_count=len(cleaned.duplicate_order_ids),
        total_prevented_leakage_idr=str(total_prevented),
        engine="python-decimal-deterministic",
    )


def generate_payout_slip_csv(rows: list[SlipCsvRowModel]) -> str:
    """Generate a spreadsheet-safe payout slip CSV neutralizing formula injection."""
    headers = [
        "batch_id",
        "period",
        "creator_handle",
        "base_fee_idr",
        "valid_commission_idr",
        "bonus_idr",
        "return_deduction_idr",
        "net_payout_idr",
        "status",
        "idempotency_key",
    ]
    lines = [",".join(headers)]
    for row in rows:
        fields = [
            row.batch_id,
            row.period,
            row.creator_handle,
            row.base_fee_idr,
            row.valid_commission_idr,
            row.bonus_idr,
            row.return_deduction_idr,
            row.net_payout_idr,
            row.status,
            row.idempotency_key,
        ]
        lines.append(",".join(escape_csv_field(val) for val in fields))
    return "\n".join(lines) + "\n"

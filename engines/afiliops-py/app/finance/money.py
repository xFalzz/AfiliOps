"""Exact integer & Decimal IDR financial arithmetic (zero floating-point drift, zero LLM math)."""

from __future__ import annotations

import hashlib
import re
from decimal import ROUND_HALF_UP, Decimal

_NON_NUMERIC_RE = re.compile(r"[^0-9-]")


def mul_bps_round_half_up(amount_idr: int, bps: int) -> int:
    """Multiply IDR minor-unit integer by basis points using exact half-up rounding."""
    if amount_idr <= 0 or bps <= 0:
        return 0
    numerator = int(amount_idr) * int(bps)
    return (numerator + 5000) // 10000


def round_half_up_pct(numerator: int, denominator: int) -> int:
    """Compute integer percentage with half-up rounding matching JavaScript Math.round."""
    if denominator <= 0 or numerator <= 0:
        return 0
    pct = (Decimal(numerator) * Decimal(100)) / Decimal(denominator)
    return int(pct.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def clamp_non_negative_payout(raw_net_idr: int) -> tuple[int, int]:
    """Clamp negative net payout to 0 and carry forward remaining debt as positive integer."""
    if raw_net_idr < 0:
        return 0, -raw_net_idr
    return raw_net_idr, 0


def parse_idr_int(raw: str | int | float | Decimal | None) -> int:
    """Parse IDR string or number cleanly into exact integer Rupiah."""
    if raw is None:
        return 0
    if isinstance(raw, bool):
        return 0
    if isinstance(raw, int):
        return raw
    if isinstance(raw, Decimal):
        return int(raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    if isinstance(raw, float):
        if raw != raw or raw in (float("inf"), float("-inf")):
            return 0
        return int(Decimal(str(raw)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    cleaned = _NON_NUMERIC_RE.sub("", str(raw)).strip()
    if not cleaned or cleaned == "-":
        return 0
    # Guard against stray interior minus signs like "12-34"
    if cleaned.count("-") > 1 or ("-" in cleaned and not cleaned.startswith("-")):
        return 0
    return int(cleaned)


def format_idr(amount_idr: int) -> str:
    """Format integer Rupiah in Indonesian locale grouping (e.g. Rp 1.250.000)."""
    sign = "-" if amount_idr < 0 else ""
    grouped = f"{abs(int(amount_idr)):,}".replace(",", ".")
    return f"{sign}Rp {grouped}"


def generate_idempotency_key(campaign_id: str, creator_id: str, period: str) -> str:
    """Deterministic SHA-256 idempotency key per (campaign, creator, billing period)."""
    raw = f"{campaign_id.strip()}:{creator_id.strip()}:{period.strip()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

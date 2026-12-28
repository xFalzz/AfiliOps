"""Deterministic Seller Center CSV parser with PII minimization and order deduplication."""

from __future__ import annotations

import csv
import io

from app.finance.money import parse_idr_int
from app.models import CleanedAffiliateOrderModel, CsvParseResponse, OrderStatus


def _normalize_status(raw: str) -> OrderStatus | None:
    s = raw.strip().upper()
    if s in ("COMPLETED", "SELESAI", "SETTLED"):
        return "COMPLETED"
    if s in ("CANCELLED", "CANCELED", "BATAL"):
        return "CANCELLED"
    if s in ("RETURNED", "REFUNDED", "RETUR"):
        return "RETURNED"
    return None


def parse_and_clean_affiliate_csv(csv_text: str) -> CsvParseResponse:
    """Parse marketplace Seller Center CSV while explicitly discarding buyer PII columns."""
    stripped = (csv_text or "").strip()
    if not stripped:
        raise ValueError("Konten CSV kosong.")

    reader = csv.DictReader(io.StringIO(stripped))
    if not reader.fieldnames:
        raise ValueError("Header CSV tidak ditemukan.")

    normalized_fields = [f.strip().lower() for f in reader.fieldnames if f is not None]
    has_order_col = "order_id" in normalized_fields
    has_creator_col = "creator_handle" in normalized_fields
    has_status_col = "order_status" in normalized_fields or "status" in normalized_fields

    if not (has_order_col and has_creator_col and has_status_col):
        raise ValueError(
            "Header CSV wajib mengandung kolom 'order_id', 'creator_handle', "
            "dan 'order_status' (atau 'status')."
        )

    seen_order_ids: set[str] = set()
    duplicate_order_ids: list[str] = []
    completed_orders: list[CleanedAffiliateOrderModel] = []
    cancelled_orders: list[CleanedAffiliateOrderModel] = []
    returned_orders: list[CleanedAffiliateOrderModel] = []
    unique_creators: list[str] = []
    seen_creators: set[str] = set()
    rejected_rows_count = 0

    for raw_row in reader:
        # Skip fully blank rows
        if not any((v or "").strip() for v in raw_row.values()):
            continue

        row = {
            (k.strip().lower() if k is not None else ""): (v or "").strip()
            for k, v in raw_row.items()
        }

        order_id = row.get("order_id", "")
        raw_creator = row.get("creator_handle", "").lower()
        status = _normalize_status(row.get("order_status") or row.get("status", ""))
        raw_amount = row.get("order_amount_idr") or row.get("order_value_idr") or "0"
        amount_idr = parse_idr_int(raw_amount)
        postal_code = row.get("postal_code") or row.get("buyer_postal_code") or ""
        order_timestamp = row.get("order_date") or row.get("created_at") or ""

        if not order_id or not raw_creator or status is None or amount_idr < 0:
            rejected_rows_count += 1
            continue

        creator_handle = raw_creator if raw_creator.startswith("@") else f"@{raw_creator}"

        if order_id in seen_order_ids:
            duplicate_order_ids.append(order_id)
            continue
        seen_order_ids.add(order_id)

        if creator_handle not in seen_creators:
            seen_creators.add(creator_handle)
            unique_creators.append(creator_handle)

        order_item = CleanedAffiliateOrderModel(
            order_id=order_id,
            creator_handle=creator_handle,
            status=status,
            order_amount_idr=str(amount_idr),
            postal_code=postal_code,
            order_timestamp=order_timestamp,
        )

        if status == "COMPLETED":
            completed_orders.append(order_item)
        elif status == "CANCELLED":
            cancelled_orders.append(order_item)
        else:
            returned_orders.append(order_item)

    return CsvParseResponse(
        completed_orders=completed_orders,
        cancelled_orders=cancelled_orders,
        returned_orders=returned_orders,
        duplicate_order_ids=duplicate_order_ids,
        rejected_rows_count=rejected_rows_count,
        unique_creators=unique_creators,
    )

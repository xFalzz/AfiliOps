"""Multi-marketplace Seller Center CSV adapters (TikTok Shop, Shopee, Tokopedia, Lazada)."""

from __future__ import annotations

import csv
import io
from dataclasses import dataclass
from typing import Literal

from app.finance.money import parse_idr_int

MarketplaceId = Literal["tiktok_shop", "shopee_affiliate", "tokopedia_affiliate", "lazada_affiliate", "canonical"]


@dataclass(frozen=True, slots=True)
class MarketplaceDetectionResult:
    marketplace: MarketplaceId
    delimiter: str
    detected_columns: tuple[str, ...]
    dropped_pii_columns: tuple[str, ...]
    normalized_csv: str
    row_count: int


_ORDER_ID_ALIASES = (
    "order_id",
    "no_pesanan",
    "no. pesanan",
    "nomor pesanan",
    "order sn",
    "order_sn",
    "id pesanan",
    "invoice",
    "order number",
)
_CREATOR_ALIASES = (
    "creator_handle",
    "creator username",
    "username kreator",
    "affiliate username",
    "nama afiliator",
    "influencer",
    "creator",
    "sub_id",
    "handle",
)
_STATUS_ALIASES = (
    "order_status",
    "status",
    "status pesanan",
    "order settlement status",
    "settlement_status",
    "status komisi",
)
_AMOUNT_ALIASES = (
    "order_amount_idr",
    "order_value_idr",
    "total pembayaran",
    "total penjualan",
    "order amount",
    "gmv",
    "harga produk",
    "nilai pesanan",
    "net_sales",
)
_POSTAL_ALIASES = (
    "postal_code",
    "buyer_postal_code",
    "kode pos",
    "zip code",
    "kode_pos",
)
_DATE_ALIASES = (
    "order_date",
    "created_at",
    "waktu pesanan dibuat",
    "tanggal pesanan",
    "order created time",
    "created time",
)

_PII_COLUMN_KEYWORDS = (
    "buyer_name",
    "nama pembeli",
    "penerima",
    "recipient",
    "phone",
    "no. telepon",
    "telepon",
    "hp",
    "whatsapp",
    "address",
    "alamat",
    "email",
    "nik",
)


def _detect_delimiter(first_line: str) -> str:
    semicolons = first_line.count(";")
    commas = first_line.count(",")
    tabs = first_line.count("\t")
    if tabs > max(semicolons, commas):
        return "\t"
    if semicolons > commas:
        return ";"
    return ","


def _detect_marketplace(headers_lower: set[str]) -> MarketplaceId:
    if {"order_id", "creator_handle", "order_status"}.issubset(headers_lower):
        return "canonical"
    if any(k in headers_lower for k in ("order sn", "no. pesanan", "waktu pesanan dibuat")):
        return "shopee_affiliate"
    if any(k in headers_lower for k in ("creator username", "order settlement status", "order created time")):
        return "tiktok_shop"
    if any(k in headers_lower for k in ("invoice", "nama afiliator")):
        return "tokopedia_affiliate"
    if any(k in headers_lower for k in ("order number", "sub_id")):
        return "lazada_affiliate"
    return "canonical"


def _find_matching_header(headers: list[str], aliases: tuple[str, ...]) -> str | None:
    lower_map = {h.strip().lower(): h for h in headers}
    for alias in aliases:
        if alias in lower_map:
            return lower_map[alias]
    return None


def _normalize_idr_decimal_string(raw: str) -> int:
    """Handle Indonesian & international price strings (Rp 125.000,00 or 125000.00)."""
    cleaned = (raw or "").strip()
    if not cleaned:
        return 0
    # Strip trailing ",00" or ".00" fractional cents before integer parsing
    if cleaned.endswith(",00") or cleaned.endswith(".00"):
        cleaned = cleaned[:-3]
    return max(0, parse_idr_int(cleaned))


def _normalize_marketplace_status(raw: str) -> str:
    s = (raw or "").strip().upper()
    if any(tok in s for tok in ("SELESAI", "COMPLET", "SETTLED", "DELIVERED", "PAID", "VALID")):
        return "COMPLETED"
    if any(tok in s for tok in ("RETUR", "REFUND", "PENGEMBALIAN", "RETURN")):
        return "RETURNED"
    if any(tok in s for tok in ("BATAL", "CANCEL", "VOID", "FAILED")):
        return "CANCELLED"
    return s


def adapt_marketplace_csv(raw_csv: str) -> MarketplaceDetectionResult:
    """Auto-detect marketplace Seller Center export, strip PII columns, and emit canonical CSV."""
    stripped = (raw_csv or "").lstrip("\ufeff").strip()
    if not stripped:
        raise ValueError("Konten CSV marketplace kosong.")

    first_line = stripped.splitlines()[0]
    delimiter = _detect_delimiter(first_line)

    reader = csv.DictReader(io.StringIO(stripped), delimiter=delimiter)
    raw_headers = [h for h in (reader.fieldnames or []) if h is not None]
    if not raw_headers:
        raise ValueError("Header CSV tidak ditemukan.")

    headers_lower = {h.strip().lower() for h in raw_headers}
    marketplace = _detect_marketplace(headers_lower)

    col_order = _find_matching_header(raw_headers, _ORDER_ID_ALIASES)
    col_creator = _find_matching_header(raw_headers, _CREATOR_ALIASES)
    col_status = _find_matching_header(raw_headers, _STATUS_ALIASES)
    col_amount = _find_matching_header(raw_headers, _AMOUNT_ALIASES)
    col_postal = _find_matching_header(raw_headers, _POSTAL_ALIASES)
    col_date = _find_matching_header(raw_headers, _DATE_ALIASES)

    if not (col_order and col_creator and col_status):
        raise ValueError(
            "Kolom wajib tidak dikenali. Pastikan file memiliki kolom Order ID, "
            "Creator/Affiliate Handle, dan Status Pesanan."
        )

    dropped_pii = tuple(
        h
        for h in raw_headers
        if any(kw in h.strip().lower() for kw in _PII_COLUMN_KEYWORDS)
    )

    out_buf = io.StringIO()
    writer = csv.writer(out_buf, lineterminator="\n")
    writer.writerow(
        [
            "order_id",
            "creator_handle",
            "order_status",
            "order_amount_idr",
            "postal_code",
            "order_date",
        ]
    )

    row_count = 0
    for row in reader:
        order_id = (row.get(col_order) or "").strip()
        creator = (row.get(col_creator) or "").strip()
        status = _normalize_marketplace_status(row.get(col_status) or "")
        amount_idr = _normalize_idr_decimal_string(row.get(col_amount) or "0") if col_amount else 0
        postal = (row.get(col_postal) or "").strip() if col_postal else ""
        order_date = (row.get(col_date) or "").strip() if col_date else ""

        if not order_id and not creator:
            continue

        writer.writerow([order_id, creator, status, str(amount_idr), postal, order_date])
        row_count += 1

    return MarketplaceDetectionResult(
        marketplace=marketplace,
        delimiter=delimiter,
        detected_columns=tuple(raw_headers),
        dropped_pii_columns=dropped_pii,
        normalized_csv=out_buf.getvalue(),
        row_count=row_count,
    )

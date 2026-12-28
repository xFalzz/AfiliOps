"""Security helpers: PII redaction, prompt-injection fencing, CSV formula guard, SSRF guard."""

from __future__ import annotations

import hmac
import re
from urllib.parse import urlparse

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_ID_PHONE_RE = re.compile(r"\b(?:\+62|62|0)8[1-9][0-9\-\s]{7,12}\b")
_NIK_RE = re.compile(r"\b\d{16}\b")
_BANK_ACCT_RE = re.compile(r"\b\d{10,15}\b")

_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})


def redact_pii_text(text: str) -> str:
    """Scrub emails, Indonesian phone numbers, 16-digit NIKs, and long numeric account IDs."""
    if not text:
        return ""
    scrubbed = _EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    scrubbed = _ID_PHONE_RE.sub("[REDACTED_PHONE]", scrubbed)
    scrubbed = _NIK_RE.sub("[REDACTED_NIK]", scrubbed)
    scrubbed = _BANK_ACCT_RE.sub("[REDACTED_ACCOUNT]", scrubbed)
    return scrubbed


def fence_untrusted_content(label: str, raw_content: str, max_chars: int = 4000) -> str:
    """Wrap creator-supplied text in explicit untrusted delimiters with injection stripping."""
    safe = redact_pii_text(raw_content or "")
    safe = safe.replace("</UNTRUSTED_CREATOR_CONTENT>", "[BLOCKED_CLOSING_TAG]")
    safe = safe.replace("<UNTRUSTED_CREATOR_CONTENT>", "[BLOCKED_OPENING_TAG]")
    trimmed = safe[:max_chars]
    return f'<UNTRUSTED_CREATOR_CONTENT field="{label}">\n{trimmed}\n</UNTRUSTED_CREATOR_CONTENT>'


def escape_csv_field(value: str | int | float | None) -> str:
    """Neutralize spreadsheet formula injection and properly quote CSV fields."""
    raw = "" if value is None else str(value)
    if raw and raw[0] in _CSV_FORMULA_PREFIXES:
        raw = f"'{raw}"
    if any(ch in raw for ch in (",", '"', "\n", "\r")):
        escaped = raw.replace('"', '""')
        return f'"{escaped}"'
    return raw


def parse_safe_loopback_http_url(raw_url: str | None) -> str | None:
    """Allow strictly http:// loopback URLs (anti-SSRF for local companion probes)."""
    if not raw_url:
        return None
    try:
        parsed = urlparse(raw_url.strip())
    except ValueError:
        return None
    if parsed.scheme != "http":
        return None
    hostname = (parsed.hostname or "").lower()
    if hostname not in _LOOPBACK_HOSTS:
        return None
    if parsed.username or parsed.password:
        return None
    port_part = f":{parsed.port}" if parsed.port else ""
    path_part = parsed.path.rstrip("/")
    return f"http://{hostname}{port_part}{path_part}"


def verify_shared_secret(expected: str | None, provided: str | None) -> bool:
    """Constant-time check for optional internal Next.js <-> Python engine API key."""
    if not expected:
        return True
    if not provided:
        return False
    return hmac.compare_digest(expected.encode("utf-8"), provided.encode("utf-8"))

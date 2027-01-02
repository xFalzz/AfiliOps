"""Environment configuration and model guardrails for AfiliOps Python Engine."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

DEPRECATED_MODEL_PREFIXES: tuple[str, ...] = (
    "gemini-2.5",
    "gemini-2.0",
    "gemini-1.5",
    "gemini-1.0",
)

DEFAULT_MODEL = "gemini-4-hydrogen"
DEFAULT_LITE_MODEL = "gemini-3.5-flash-lite"


def _load_workspace_env() -> None:
    """Load root .env.local if present so local dev shares config with Next.js."""
    repo_root = Path(__file__).resolve().parents[3]
    for candidate in (repo_root / ".env.local", repo_root / ".env"):
        if candidate.is_file():
            load_dotenv(candidate, override=False)


def sanitize_model_name(raw: str | None, fallback: str) -> str:
    """Reject deprecated Gemini model names and fall back to approved models."""
    val = (raw or "").strip()
    if not val:
        return fallback
    lower = val.lower()
    if any(lower.startswith(prefix) for prefix in DEPRECATED_MODEL_PREFIXES):
        return fallback
    return val


def parse_positive_int(raw: str | None, fallback: int, minimum: int, maximum: int) -> int:
    """Parse a bounded positive integer from environment strings."""
    if not raw:
        return fallback
    cleaned = raw.strip()
    if not cleaned.isdigit():
        return fallback
    value = int(cleaned)
    return min(maximum, max(minimum, value))


@dataclass(frozen=True, slots=True)
class EngineSettings:
    host: str
    port: int
    ai_provider: str
    gemini_api_key: str | None
    gemini_model: str
    gemini_lite_model: str
    luna_local_url: str | None
    shared_api_key: str | None
    cors_origins: tuple[str, ...]
    request_timeout_sec: float


def load_settings(env: dict[str, str] | None = None) -> EngineSettings:
    """Build immutable settings from environment variables."""
    if env is None:
        _load_workspace_env()
        source: dict[str, str] = dict(os.environ)
    else:
        source = env

    api_key = (source.get("GEMINI_API_KEY") or "").strip() or None
    requested_provider = (source.get("AI_PROVIDER") or "auto").strip().lower()
    provider = "sandbox" if requested_provider == "sandbox" else ("gemini" if api_key else "sandbox")

    raw_origins = (
        source.get("AFILIOPS_PY_CORS_ORIGINS")
        or "http://localhost:3000,http://127.0.0.1:3000"
    )
    origins = tuple(origin.strip() for origin in raw_origins.split(",") if origin.strip())

    timeout_ms = parse_positive_int(source.get("AFILIOPS_PY_TIMEOUT_MS"), 8000, 1000, 30000)

    return EngineSettings(
        host=(source.get("AFILIOPS_PY_HOST") or "127.0.0.1").strip(),
        port=parse_positive_int(source.get("AFILIOPS_PY_PORT"), 8001, 1024, 65535),
        ai_provider=provider,
        gemini_api_key=api_key,
        gemini_model=sanitize_model_name(source.get("GEMINI_MODEL"), DEFAULT_MODEL),
        gemini_lite_model=sanitize_model_name(source.get("GEMINI_LITE_MODEL"), DEFAULT_LITE_MODEL),
        luna_local_url=(source.get("LUNA_LOCAL_URL") or "http://127.0.0.1:8000").strip() or None,
        shared_api_key=(source.get("AFILIOPS_PY_ENGINE_KEY") or "").strip() or None,
        cors_origins=origins,
        request_timeout_sec=timeout_ms / 1000.0,
    )

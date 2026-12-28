"""FastAPI HTTP integration tests and 20-case AI Training Evaluation Suite."""

from __future__ import annotations

import json

from fastapi.testclient import TestClient

from app.config import EngineSettings
from app.main import create_app


def _test_settings(shared_key: str | None = None) -> EngineSettings:
    return EngineSettings(
        host="127.0.0.1",
        port=8001,
        ai_provider="sandbox",
        gemini_api_key=None,
        gemini_model="gemini-4-hydrogen",
        gemini_lite_model="gemini-3.5-flash-lite",
        luna_local_url=None,
        shared_api_key=shared_key,
        cors_origins=("http://localhost:3000",),
        request_timeout_sec=2.0,
    )


def test_health_and_rulebooks_endpoints() -> None:
    client = TestClient(create_app(_test_settings()))
    h = client.get("/health")
    assert h.status_code == 200
    body = h.json()
    assert body["status"] == "ok"
    assert body["service"] == "afiliops-py-engine"
    assert "hybrid-compliance-evaluator" in body["capabilities"]
    assert h.headers.get("X-AfiliOps-Engine") == "python-fastapi"

    rb = client.get("/v1/compliance/rulebooks")
    assert rb.status_code == 200
    assert len(rb.json()["rulebooks"]) == 3


def test_shared_engine_key_guard_enforces_401() -> None:
    client = TestClient(create_app(_test_settings(shared_key="secret-token-123")))
    unauth = client.post("/v1/training/eval-run")
    assert unauth.status_code == 401

    auth = client.post(
        "/v1/training/eval-run",
        headers={"X-AfiliOps-Engine-Key": "secret-token-123"},
    )
    assert auth.status_code == 200
    assert auth.json()["passedCases"] == 20
    assert auth.json()["failedCases"] == 0


def test_compliance_and_finance_http_roundtrip_camelcase() -> None:
    client = TestClient(create_app(_test_settings()))

    comp = client.post(
        "/v1/compliance/evaluate",
        json={
            "inspection": {
                "transcript": "Serum bikin putih permanen!",
                "onScreenTexts": ["Putih permanen"],
                "segments": [
                    {
                        "timestampSec": 3,
                        "timestampLabel": "00:03",
                        "channel": "audio",
                        "text": "Serum bikin putih permanen!",
                    }
                ],
            },
            "caption": "Gunakan kode GLOW15 #ad",
            "rulebookPreset": "skincare_anti_overclaim",
            "durationSec": 15,
        },
    )
    assert comp.status_code == 200
    cj = comp.json()
    assert cj["autoApproved"] is False
    assert cj["requiresHitl"] is True
    assert cj["violations"][0]["ruleCode"] == "BPOM_OVERCLAIM_PERMANENT"

    rec = client.post(
        "/v1/finance/reconcile",
        json={
            "campaignId": "camp-1",
            "period": "2026-12",
            "csvText": (
                "order_id,creator_handle,order_status,order_amount_idr,postal_code\n"
                "ORD-1,@salsa.fit,COMPLETED,200000,16110\n"
            ),
            "creators": [
                {
                    "creatorId": "cr-1",
                    "creatorHandle": "@salsa.fit",
                    "baseFeeIdr": "50000",
                    "commissionBps": 1000,
                    "phaseACleared": True,
                }
            ],
        },
    )
    assert rec.status_code == 200
    rj = rec.json()
    assert rj["totalValidOrders"] == 1
    assert rj["batches"][0]["netPayoutIdr"] == "70000"
    assert rj["batches"][0]["status"] == "AUTO_QUEUE_READY"


def test_training_jsonl_export_redacts_pii() -> None:
    client = TestClient(create_app(_test_settings()))
    res = client.post(
        "/v1/training/export-jsonl",
        json={
            "examples": [
                {
                    "submissionId": "sub-1",
                    "rulebookPreset": "skincare_anti_overclaim",
                    "caption": "DM admin@brand.id atau WA 081234567890 #ad",
                    "transcript": "Review jujur pemakaian 2 minggu.",
                    "score": 95,
                    "humanDecision": "APPROVE",
                    "humanNote": "Lolos verifikasi",
                    "violations": [],
                }
            ]
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["recordCount"] == 1
    row = json.loads(data["jsonl"].strip())
    assert "[REDACTED_EMAIL]" in row["input"]["caption"]
    assert "[REDACTED_PHONE]" in row["input"]["caption"]

"""Tests for Indonesian AI Training Curriculum F1 Benchmark & Python Autonomous HITL Agent."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.agent.hitl_gate import evaluate_hitl_policy_gate
from app.agent.orchestrator import run_phase_a_finishing_agent
from app.config import EngineSettings
from app.main import create_app
from app.training.curriculum import (
    build_few_shot_training_prompt,
    run_curriculum_confusion_benchmark,
)


def test_curriculum_confusion_matrix_achieves_perfect_f1() -> None:
    bench = run_curriculum_confusion_benchmark()
    assert bench["totalPairs"] >= 13
    assert bench["metrics"]["precision"] == 1.0
    assert bench["metrics"]["recall"] == 1.0
    assert bench["metrics"]["f1Score"] == 1.0
    assert bench["metrics"]["accuracy"] == 1.0

    prompt = build_few_shot_training_prompt("skincare_anti_overclaim")
    assert "Kurikulum Kalibrasi Kepatuhan" in prompt
    assert "RISIKO" in prompt


def test_python_hitl_gate_always_intercepts_tier_3() -> None:
    tier1 = evaluate_hitl_policy_gate(
        tool_name="evaluate_compliance_rules",
        proposed_args={"submissionId": "sub-1"},
    )
    assert tier1.intercepted is False

    tier3 = evaluate_hitl_policy_gate(
        tool_name="release_payout_settlement",
        proposed_args={"batchId": "b-1", "netPayoutIdr": "999999"},
    )
    assert tier3.intercepted is True
    assert tier3.tier == "TIER_3"
    assert len(tier3.args_sha256) == 64


def test_python_autonomous_phase_a_agent_end_to_end() -> None:
    srt_input = """1
00:00:00,000 --> 00:00:04,000
Serum ini bikin kulit putih permanen dalam 3 hari!
"""
    result = run_phase_a_finishing_agent(
        submission_id="sub-agent-1",
        creator_handle="@nadia.glow",
        caption="Beli pakai kode GLOW15 #ad",
        transcript="Serum ini bikin kulit putih permanen dalam 3 hari!",
        subtitle_text=srt_input,
        duration_sec=15,
    )
    assert result["status"] == "WAITING_HUMAN_APPROVAL"
    assert result["hitlGate"]["intercepted"] is True
    assert result["patchedSubtitles"]["replacedCuesCount"] == 1
    assert "bertahap" in result["patchedSubtitles"]["srt"]
    assert len(result["toolTrace"]) == 4


def test_new_fastapi_endpoints_return_200() -> None:
    settings = EngineSettings(
        host="127.0.0.1",
        port=8001,
        ai_provider="sandbox",
        gemini_api_key=None,
        gemini_model="gemini-4-hydrogen",
        gemini_lite_model="gemini-3.5-flash-lite",
        luna_local_url=None,
        shared_api_key=None,
        cors_origins=("http://localhost:3000",),
        request_timeout_sec=2.0,
    )
    client = TestClient(create_app(settings))

    r_bench = client.post("/v1/training/benchmark")
    assert r_bench.status_code == 200
    assert r_bench.json()["metrics"]["f1Score"] == 1.0

    r_curr = client.get("/v1/training/curriculum?preset=fnb_health")
    assert r_curr.status_code == 200
    assert len(r_curr.json()["catalog"]) >= 13

    r_agent = client.post(
        "/v1/agent/phase-a/run",
        json={
            "submissionId": "sub-http-1",
            "creatorHandle": "@salsa.fit",
            "caption": "Gunakan GLOW15 #ad",
            "transcript": "Niacinamide 5% bantu merawat kulit harian.",
            "durationSec": 15,
        },
    )
    assert r_agent.status_code == 200
    assert r_agent.json()["status"] == "APPROVED_TO_PUBLISH"

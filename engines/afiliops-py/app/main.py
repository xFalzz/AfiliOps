"""AfiliOps Python FastAPI Engine (Port 8001).

Owns Hybrid Compliance Evaluation, Luna CutFixDirective Bridge, Deterministic Finance
& CSV Reconciliation, Gemini Semantic/Narrative Client, and AI Training Evaluation.
"""

from __future__ import annotations

import asyncio
import platform
import select
import socket
import time
from datetime import UTC, datetime
from urllib.parse import urlparse

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.agent.orchestrator import run_phase_a_finishing_agent
from app.compliance.evaluator import (
    build_revision_guide_and_directive,
    evaluate_compliance_rules,
)
from app.compliance.gemini_client import (
    extract_semantic_findings_with_gemini,
    generate_dashboard_narrative,
)
from app.compliance.policy_advisor import compare_policy_thresholds_ab, recommend_autonomy_policy
from app.compliance.rulebooks import get_rulebook_preset, serialize_rulebooks_catalog
from app.compliance.subtitle_timeline import (
    cues_to_inspection_segments,
    export_cues_to_srt,
    export_cues_to_vtt,
    parse_subtitle_timeline,
)
from app.compliance.video_inspector import compile_luna_render_plan
from app.config import EngineSettings, load_settings
from app.finance.calculator import generate_payout_slip_csv, reconcile_campaign_csv
from app.finance.csv_parser import parse_and_clean_affiliate_csv
from app.finance.forecasting import build_cashflow_forecast, summarize_campaign_cohort
from app.finance.marketplace_adapters import adapt_marketplace_csv
from app.models import (
    AutonomyPolicyModel,
    BrandExceptionModel,
    CamelModel,
    ComplianceEvalRequest,
    ComplianceEvalResponse,
    CsvParseRequest,
    CsvParseResponse,
    CutFixDirectiveModel,
    DashboardNarrativeRequest,
    DashboardNarrativeResponse,
    EngineHealthResponse,
    EvalSuiteResponse,
    ReconcileCampaignRequest,
    ReconcileCampaignResponse,
    RevisionGuideRequest,
    RevisionGuideResponse,
    RulebookPresetId,
    SlipCsvRequest,
    SlipCsvResponse,
    TrainingExportRequest,
    TrainingExportResponse,
)
from app.security import parse_safe_loopback_http_url, verify_shared_secret
from app.training.curriculum import (
    build_few_shot_training_prompt,
    run_curriculum_confusion_benchmark,
    serialize_curriculum_catalog,
)
from app.training.dataset_exporter import export_hitl_training_jsonl
from app.training.eval_suite import run_afiliops_eval_suite


class SubtitleParseRequest(CamelModel):
    subtitle_text: str


class LunaRenderPlanRequest(CamelModel):
    cut_fix_directive: CutFixDirectiveModel
    input_filename: str = "input_draft.mp4"
    output_filename: str = "finishing_compliant.mp4"


class MarketplaceAdaptRequest(CamelModel):
    raw_csv: str


class CashflowForecastRequest(CamelModel):
    projected_orders: int
    avg_order_value_idr: int
    base_fee_idr: int = 0
    commission_bps: int = 1000
    expected_return_rate_pct: int = 10


class PolicyAdvisorRequest(CamelModel):
    historical_scores: list[int] = []
    historical_return_rates_pct: list[int] = []
    historical_payouts_idr: list[int] = []
    risk_posture: str = "balanced"


class PolicyAbCompareRequest(CamelModel):
    preset: RulebookPresetId = "skincare_anti_overclaim"
    baseline_min_score: int = 85
    candidate_min_score: int = 90


class PythonAgentPhaseARequest(CamelModel):
    submission_id: str
    creator_handle: str
    caption: str = ""
    transcript: str = ""
    subtitle_text: str | None = None
    rulebook_preset: RulebookPresetId = "skincare_anti_overclaim"
    duration_sec: int = 15
    active_exceptions: list[BrandExceptionModel] = []
    policy: AutonomyPolicyModel | None = None
    luna_studio_url: str | None = None


def create_app(custom_settings: EngineSettings | None = None) -> FastAPI:
    settings = custom_settings or load_settings()

    application = FastAPI(
        title="AfiliOps Python AI & Finance Engine",
        version=__version__,
        description=(
            "FastAPI microservice powering AfiliOps Hybrid Compliance, Luna CutFixDirective "
            "generation, Deterministic IDR Reconciliation, and AI Finishing Evaluation."
        ),
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-AfiliOps-Engine-Key"],
    )

    @application.middleware("http")
    async def attach_timing_header(request: Request, call_next) -> Response:  # type: ignore[no-untyped-def]
        t0 = time.perf_counter()
        response: Response = await call_next(request)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
        response.headers["X-AfiliOps-Engine"] = "python-fastapi"
        return response

    def require_engine_key(
        x_afiliops_engine_key: str | None = Header(default=None),
    ) -> None:
        if not verify_shared_secret(settings.shared_api_key, x_afiliops_engine_key):
            raise HTTPException(
                status_code=401,
                detail={"code": "INVALID_ENGINE_KEY", "message": "Engine key tidak valid."},
            )

    def _is_loopback_port_open(url: str, timeout_sec: float = 0.12) -> bool:
        parsed = urlparse(url)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.setblocking(False)
        try:
            err = sock.connect_ex((host, port))
            if err == 0:
                return True
            _, writable, errored = select.select([], [sock], [sock], timeout_sec)
            if not writable or errored:
                return False
            return sock.getsockopt(socket.SOL_SOCKET, socket.SO_ERROR) == 0
        except OSError:
            return False
        finally:
            sock.close()

    async def probe_luna_companion() -> tuple[bool, str | None]:
        safe_url = parse_safe_loopback_http_url(settings.luna_local_url)
        if not safe_url:
            return False, None
        port_open = await asyncio.to_thread(_is_loopback_port_open, safe_url, 0.12)
        if not port_open:
            return False, safe_url
        try:
            timeout = httpx.Timeout(connect=0.2, read=0.25, write=0.2, pool=0.2)
            async with httpx.AsyncClient(timeout=timeout) as client:
                res = await asyncio.wait_for(
                    client.get(safe_url, follow_redirects=False),
                    timeout=0.35,
                )
                return res.is_success, safe_url
        except Exception:
            return False, safe_url

    @application.get("/health", response_model=EngineHealthResponse)
    async def health() -> EngineHealthResponse:
        luna_ok, safe_luna = await probe_luna_companion()
        return EngineHealthResponse(
            status="ok",
            service="afiliops-py-engine",
            version=__version__,
            python_version=platform.python_version(),
            ai_provider=settings.ai_provider,
            model=settings.gemini_model,
            lite_model=settings.gemini_lite_model,
            capabilities=[
                "hybrid-compliance-evaluator",
                "luna-cutfix-directive-bridge",
                "srt-vtt-subtitle-patcher",
                "ffmpeg-luna-render-compiler",
                "multi-marketplace-csv-adapters",
                "deterministic-decimal-finance",
                "cohort-risk-forecasting",
                "ai-training-curriculum-f1-benchmark",
                "python-autonomous-hitl-agent",
            ],
            luna_companion_reachable=luna_ok,
            luna_studio_url=safe_luna if luna_ok else None,
            timestamp=datetime.now(UTC).isoformat(),
        )

    @application.get("/v1/compliance/rulebooks")
    async def list_rulebooks() -> dict[str, object]:
        return {
            "engine": "python-fastapi-hybrid",
            "rulebooks": serialize_rulebooks_catalog(),
        }

    @application.post(
        "/v1/compliance/evaluate",
        response_model=ComplianceEvalResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def evaluate_compliance(req: ComplianceEvalRequest) -> ComplianceEvalResponse:
        extra_findings = []
        if req.run_gemini_semantic:
            rulebook = get_rulebook_preset(req.rulebook_preset)
            extra_findings = await extract_semantic_findings_with_gemini(
                transcript=req.inspection.transcript,
                caption=req.caption,
                rulebook_summary=rulebook.brief_summary,
                settings=settings,
            )
            if extra_findings:
                req = req.model_copy(
                    update={"semantic_findings": [*req.semantic_findings, *extra_findings]}
                )
        return evaluate_compliance_rules(req, extra_semantic_findings_count=len(extra_findings))

    @application.post(
        "/v1/compliance/revision-guide",
        response_model=RevisionGuideResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def revision_guide(req: RevisionGuideRequest) -> RevisionGuideResponse:
        return build_revision_guide_and_directive(req)

    @application.post(
        "/v1/finance/parse-csv",
        response_model=CsvParseResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def parse_csv(req: CsvParseRequest) -> CsvParseResponse:
        try:
            return parse_and_clean_affiliate_csv(req.csv_text)
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail={"code": "INVALID_CSV_FORMAT", "message": str(exc)},
            ) from exc

    @application.post(
        "/v1/finance/reconcile",
        response_model=ReconcileCampaignResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def reconcile_finance(req: ReconcileCampaignRequest) -> ReconcileCampaignResponse:
        try:
            return reconcile_campaign_csv(req)
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail={"code": "INVALID_CSV_FORMAT", "message": str(exc)},
            ) from exc

    @application.post(
        "/v1/finance/payout-slip",
        response_model=SlipCsvResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def export_slip(req: SlipCsvRequest) -> SlipCsvResponse:
        csv_text = generate_payout_slip_csv(req.rows)
        return SlipCsvResponse(csv_text=csv_text, row_count=len(req.rows))

    @application.post(
        "/v1/ai/dashboard-summary",
        response_model=DashboardNarrativeResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def dashboard_summary(req: DashboardNarrativeRequest) -> DashboardNarrativeResponse:
        return await generate_dashboard_narrative(req, settings)

    @application.post(
        "/v1/training/eval-run",
        response_model=EvalSuiteResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def run_training_eval() -> EvalSuiteResponse:
        return run_afiliops_eval_suite()

    @application.post(
        "/v1/training/export-jsonl",
        response_model=TrainingExportResponse,
        dependencies=[Depends(require_engine_key)],
    )
    async def export_training_dataset(req: TrainingExportRequest) -> TrainingExportResponse:
        return export_hitl_training_jsonl(req)

    @application.get("/v1/training/curriculum")
    async def get_training_curriculum(
        preset: RulebookPresetId = "skincare_anti_overclaim",
    ) -> dict[str, object]:
        return {
            "preset": preset,
            "fewShotPrompt": build_few_shot_training_prompt(preset),
            "catalog": serialize_curriculum_catalog(),
        }

    @application.post(
        "/v1/training/benchmark",
        dependencies=[Depends(require_engine_key)],
    )
    async def run_training_benchmark() -> dict[str, object]:
        return run_curriculum_confusion_benchmark()

    @application.post(
        "/v1/video/parse-subtitles",
        dependencies=[Depends(require_engine_key)],
    )
    async def parse_subtitles(req: SubtitleParseRequest) -> dict[str, object]:
        cues = parse_subtitle_timeline(req.subtitle_text)
        return {
            "cueCount": len(cues),
            "segments": [s.model_dump(by_alias=True) for s in cues_to_inspection_segments(cues)],
            "srt": export_cues_to_srt(cues),
            "vtt": export_cues_to_vtt(cues),
        }

    @application.post(
        "/v1/video/compile-luna-plan",
        dependencies=[Depends(require_engine_key)],
    )
    async def compile_luna_plan(req: LunaRenderPlanRequest) -> dict[str, object]:
        return compile_luna_render_plan(
            req.cut_fix_directive,
            input_filename=req.input_filename,
            output_filename=req.output_filename,
        )

    @application.post(
        "/v1/finance/adapt-marketplace-csv",
        dependencies=[Depends(require_engine_key)],
    )
    async def adapt_marketplace(req: MarketplaceAdaptRequest) -> dict[str, object]:
        try:
            adapted = adapt_marketplace_csv(req.raw_csv)
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail={"code": "UNSUPPORTED_CSV_LAYOUT", "message": str(exc)},
            ) from exc
        return {
            "marketplace": adapted.marketplace,
            "delimiter": adapted.delimiter,
            "rowCount": adapted.row_count,
            "droppedPiiColumns": list(adapted.dropped_pii_columns),
            "normalizedCsv": adapted.normalized_csv,
        }

    @application.post(
        "/v1/finance/cohort-analytics",
        dependencies=[Depends(require_engine_key)],
    )
    async def finance_cohort_analytics(req: ReconcileCampaignRequest) -> dict[str, object]:
        try:
            rec = reconcile_campaign_csv(req)
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail={"code": "INVALID_CSV_FORMAT", "message": str(exc)},
            ) from exc
        return {
            "reconciliation": rec.model_dump(by_alias=True),
            "cohort": summarize_campaign_cohort(rec.batches),
        }

    @application.post(
        "/v1/finance/forecast",
        dependencies=[Depends(require_engine_key)],
    )
    async def finance_forecast(req: CashflowForecastRequest) -> dict[str, object]:
        return build_cashflow_forecast(
            projected_orders=req.projected_orders,
            avg_order_value_idr=req.avg_order_value_idr,
            base_fee_idr=req.base_fee_idr,
            commission_bps=req.commission_bps,
            expected_return_rate_pct=req.expected_return_rate_pct,
        )

    @application.post(
        "/v1/compliance/policy-advisor",
        dependencies=[Depends(require_engine_key)],
    )
    async def policy_advisor(req: PolicyAdvisorRequest) -> dict[str, object]:
        rec = recommend_autonomy_policy(
            historical_scores=req.historical_scores,
            historical_return_rates_pct=req.historical_return_rates_pct,
            historical_payouts_idr=req.historical_payouts_idr,
            risk_posture=req.risk_posture,
        )
        return {
            "recommendedMinScore": rec.recommended_min_score,
            "recommendedMaxReturnPct": rec.recommended_max_return_pct,
            "recommendedMaxAutoPayoutIdr": rec.recommended_max_auto_payout_idr,
            "projectedHitlLoadPct": rec.projected_hitl_load_pct,
            "rationale": list(rec.rationale),
        }

    @application.post(
        "/v1/training/ab-compare",
        dependencies=[Depends(require_engine_key)],
    )
    async def ab_compare_policy(req: PolicyAbCompareRequest) -> dict[str, object]:
        return compare_policy_thresholds_ab(
            preset=req.preset,
            baseline_min_score=req.baseline_min_score,
            candidate_min_score=req.candidate_min_score,
        )

    @application.post(
        "/v1/agent/phase-a/run",
        dependencies=[Depends(require_engine_key)],
    )
    async def run_python_agent_phase_a(req: PythonAgentPhaseARequest) -> dict[str, object]:
        return run_phase_a_finishing_agent(
            submission_id=req.submission_id,
            creator_handle=req.creator_handle,
            caption=req.caption,
            transcript=req.transcript,
            subtitle_text=req.subtitle_text,
            rulebook_preset=req.rulebook_preset,
            duration_sec=req.duration_sec,
            active_exceptions=req.active_exceptions,
            policy=req.policy,
            luna_studio_url=req.luna_studio_url,
        )

    return application


app = create_app()

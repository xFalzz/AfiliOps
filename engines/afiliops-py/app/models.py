"""Pydantic v2 contracts with automatic camelCase JSON serialization matching Next.js & Luna."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

RulebookPresetId = Literal[
    "skincare_anti_overclaim",
    "fnb_health",
    "fashion_local",
]

ViolationSeverity = Literal["CRITICAL", "WARNING", "INFO"]
DetectionSource = Literal["deterministic_rulebook", "semantic_ai", "mandatory_checklist"]
ContentChannel = Literal["audio", "visual", "on_screen_text", "caption"]
CutFixOpType = Literal[
    "TRIM_SEGMENT",
    "MUTE_AUDIO_RANGE",
    "ADD_OVERLAY_CAPTION",
    "UPDATE_CAPTION",
]
OrderStatus = Literal["COMPLETED", "CANCELLED", "RETURNED"]
PayoutStatus = Literal[
    "AUTO_QUEUE_READY",
    "WAITING_HUMAN_APPROVAL",
    "HELD_ANOMALY",
    "APPROVED_FOR_SETTLEMENT",
    "SETTLED",
    "REJECTED",
]
AnomalyCode = Literal[
    "RETURN_SPIKE",
    "POSTAL_BURST",
    "UNAPPROVED_PHASE_A",
    "HIGH_PAYOUT_THRESHOLD",
]


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="ignore",
    )


class AutonomyPolicyModel(CamelModel):
    min_auto_approve_score: int = Field(default=85, ge=50, le=100)
    max_auto_queue_payout_idr: int = Field(default=500_000, ge=0)
    max_return_rate_pct: int = Field(default=25, ge=0, le=100)
    require_approved_phase_a_for_payout: bool = True


class InspectionSegmentModel(CamelModel):
    timestamp_sec: int = Field(ge=0)
    timestamp_label: str = "00:00"
    channel: ContentChannel = "audio"
    text: str = ""


class InspectionArtifactModel(CamelModel):
    transcript: str = ""
    on_screen_texts: list[str] = Field(default_factory=list)
    segments: list[InspectionSegmentModel] = Field(default_factory=list)


class BrandExceptionModel(CamelModel):
    id: str
    rule_code: str
    exception_pattern: str
    reason: str = ""
    is_active: bool = True


class SemanticFindingModel(CamelModel):
    timestamp_sec: int = Field(ge=0)
    rule_code: str
    severity: ViolationSeverity
    quote: str
    reason: str
    safe_replacement: str
    channel: ContentChannel = "audio"


class SubmissionViolationModel(CamelModel):
    id: str
    timestamp_sec: int
    timestamp_label: str
    suggested_cut_range: str
    severity: ViolationSeverity
    category: str
    rule_code: str
    violation_quote: str
    reason: str
    detection_source: DetectionSource
    channel: ContentChannel
    safe_subtitle_replacement: str
    luna_tool_hint: str


class ComplianceEvalRequest(CamelModel):
    inspection: InspectionArtifactModel
    caption: str = ""
    rulebook_preset: RulebookPresetId = "skincare_anti_overclaim"
    active_exceptions: list[BrandExceptionModel] = Field(default_factory=list)
    policy: AutonomyPolicyModel = Field(default_factory=AutonomyPolicyModel)
    duration_sec: int = Field(default=15, ge=1, le=600)
    semantic_findings: list[SemanticFindingModel] = Field(default_factory=list)
    run_gemini_semantic: bool = False


class ComplianceEvalResponse(CamelModel):
    score: int
    violations: list[SubmissionViolationModel]
    suppressed_by_exception_ids: list[str]
    auto_approved: bool
    requires_hitl: bool
    engine: str = "python-fastapi-hybrid"
    gemini_semantic_count: int = 0


class CutFixOperationModel(CamelModel):
    op: CutFixOpType
    start_sec: int
    end_sec: int
    reason: str
    replacement_text: str | None = None


class CutFixDirectiveModel(CamelModel):
    directive_id: str
    source_run_id: str
    approved_by_human: bool = False
    luna_studio_url: str | None = None
    operations: list[CutFixOperationModel] = Field(default_factory=list)


class RevisionActionItemModel(CamelModel):
    timestamp: str
    suggested_cut_range: str
    severity: ViolationSeverity
    violation_quote: str
    luna_tool_recommendation: str
    safe_subtitle_replacement: str


class RevisionGuideRequest(CamelModel):
    submission_id: str
    run_id: str
    duration_sec: int = Field(default=15, ge=1, le=600)
    violations: list[SubmissionViolationModel] = Field(default_factory=list)
    luna_studio_url: str | None = None
    approved_by_human: bool = False


class RevisionGuideResponse(CamelModel):
    summary: str
    action_items: list[RevisionActionItemModel]
    cut_fix_directive: CutFixDirectiveModel
    engine: str = "python-fastapi-luna-bridge"


class CleanedAffiliateOrderModel(CamelModel):
    order_id: str
    creator_handle: str
    status: OrderStatus
    order_amount_idr: str
    postal_code: str = ""
    order_timestamp: str = ""


class CsvParseRequest(CamelModel):
    csv_text: str = Field(min_length=1)


class CsvParseResponse(CamelModel):
    completed_orders: list[CleanedAffiliateOrderModel]
    cancelled_orders: list[CleanedAffiliateOrderModel]
    returned_orders: list[CleanedAffiliateOrderModel]
    duplicate_order_ids: list[str]
    rejected_rows_count: int
    unique_creators: list[str]


class PayoutAnomalyModel(CamelModel):
    code: AnomalyCode
    severity: ViolationSeverity
    message: str


class PayoutOrderStatsModel(CamelModel):
    total_raw_rows: int
    valid_completed_count: int
    cancelled_count: int
    returned_count: int
    duplicate_count: int
    return_rate_pct: int


class CreatorReconcileConfigModel(CamelModel):
    creator_id: str
    creator_handle: str
    base_fee_idr: str = "0"
    bonus_idr: str = "0"
    commission_bps: int = Field(default=1000, ge=0, le=10000)
    phase_a_cleared: bool = True


class ReconcileCampaignRequest(CamelModel):
    campaign_id: str
    period: str
    csv_text: str = Field(min_length=1)
    policy: AutonomyPolicyModel = Field(default_factory=AutonomyPolicyModel)
    creators: list[CreatorReconcileConfigModel] = Field(default_factory=list)


class ReconcileBatchOutcomeModel(CamelModel):
    creator_id: str
    creator_handle: str
    idempotency_key: str
    base_fee_idr: str
    gross_sales_idr: str
    valid_commission_idr: str
    bonus_idr: str
    return_deduction_idr: str
    carry_forward_debt_idr: str
    net_payout_idr: str
    prevented_leakage_idr: str
    commission_bps_applied: int
    order_stats: PayoutOrderStatsModel
    anomalies: list[PayoutAnomalyModel]
    status: PayoutStatus
    requires_hitl: bool


class ReconcileCampaignResponse(CamelModel):
    cleaned_summary: CsvParseResponse
    batches: list[ReconcileBatchOutcomeModel]
    total_valid_orders: int
    total_dropped_orders: int
    duplicate_count: int
    total_prevented_leakage_idr: str
    engine: str = "python-decimal-deterministic"


class SlipCsvRowModel(CamelModel):
    batch_id: str
    period: str
    creator_handle: str
    base_fee_idr: str
    valid_commission_idr: str
    bonus_idr: str
    return_deduction_idr: str
    net_payout_idr: str
    status: PayoutStatus
    idempotency_key: str


class SlipCsvRequest(CamelModel):
    rows: list[SlipCsvRowModel] = Field(default_factory=list)


class SlipCsvResponse(CamelModel):
    csv_text: str
    row_count: int


class DashboardNarrativeRequest(CamelModel):
    campaign_name: str
    brand_name: str
    avg_compliance_score: int
    pending_hitl_count: int
    total_submissions: int
    total_valid_orders: int
    total_returned_orders: int
    prevented_leakage_idr: str
    total_net_payout_idr: str


class DashboardNarrativeResponse(CamelModel):
    headline: str
    highlights: list[str]
    recommended_action: str
    source: Literal["gemini-python", "deterministic-python"]
    model_used: str


class EvalCaseResultModel(CamelModel):
    case_id: str
    category: str
    passed: bool
    detail: str


class EvalSuiteResponse(CamelModel):
    total_cases: int
    passed_cases: int
    failed_cases: int
    pass_rate_pct: float
    cases: list[EvalCaseResultModel]


class TrainingExampleInputModel(CamelModel):
    submission_id: str
    rulebook_preset: RulebookPresetId
    caption: str
    transcript: str
    score: int
    human_decision: Literal["APPROVE", "OVERRIDE", "REPLAN", "REJECT"]
    human_note: str = ""
    violations: list[SubmissionViolationModel] = Field(default_factory=list)


class TrainingExportRequest(CamelModel):
    examples: list[TrainingExampleInputModel] = Field(default_factory=list)


class TrainingExportResponse(CamelModel):
    record_count: int
    jsonl: str


class EngineHealthResponse(CamelModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    python_version: str
    ai_provider: str
    model: str
    lite_model: str
    capabilities: list[str]
    luna_companion_reachable: bool
    luna_studio_url: str | None
    timestamp: str

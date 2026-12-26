"use client";

import type {
  AiDashboardSummary,
  ApprovalRequestRecord,
  AuditLogRecord,
  SubmissionRecord,
} from "@/db/types";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import {
  CommissionAnalyticsChart,
  ComplianceGaugeAndMatrix,
} from "./AnalyticsCharts";
import {
  formatRp,
  type PayoutSummaryDto,
  type SerializedPayoutBatch,
  type WorkspaceTab,
} from "./types";

interface OverviewTabProps {
  readonly summary: AiDashboardSummary;
  readonly companion: CompanionStatusResponse | null;
  readonly campaignName: string;
  readonly submissions: readonly SubmissionRecord[];
  readonly batches: readonly SerializedPayoutBatch[];
  readonly payoutSummary: PayoutSummaryDto | null;
  readonly approvals: readonly ApprovalRequestRecord[];
  readonly auditLogs: readonly AuditLogRecord[];
  readonly isAnalyzing: boolean;
  readonly isResetting: boolean;
  readonly onRefreshAi: () => void;
  readonly onResetSandbox: () => void;
  readonly onNavigate: (tab: WorkspaceTab, submissionId?: string) => void;
}

function healthChip(status: AiDashboardSummary["overallHealthStatus"]): {
  text: string;
  cls: string;
} {
  if (status === "HEALTHY") return { text: "Operasional Sehat", cls: "chip-safe" };
  if (status === "HIGH_RISK") return { text: "Risiko Tinggi", cls: "chip-crit" };
  return { text: "Perlu Perhatian HITL", cls: "chip-hitl" };
}

export function OverviewTab({
  summary,
  companion,
  campaignName,
  submissions,
  batches,
  payoutSummary,
  approvals,
  auditLogs,
  isAnalyzing,
  isResetting,
  onRefreshAi,
  onResetSandbox,
  onNavigate,
}: OverviewTabProps) {
  const health = healthChip(summary.overallHealthStatus);
  const pendingApprovals = approvals.filter((a) => a.status === "WAITING_HUMAN_APPROVAL");

  const totalOrders =
    summary.metrics.totalValidOrders + summary.metrics.totalDroppedOrders;
  const validPct =
    totalOrders > 0 ? Math.round((summary.metrics.totalValidOrders / totalOrders) * 100) : 100;

  const directRetur = Number(payoutSummary?.directReturnDeductionsIdr ?? "0");
  const heldEscrow = Number(payoutSummary?.heldEscrowIdr ?? "0");
  const totalProtected = Math.max(1, directRetur + heldEscrow);
  const directPct = Math.round((directRetur / totalProtected) * 100);
  const escrowPct = 100 - directPct;

  function jumpToCreator(handle: string) {
    const matched = submissions.find(
      (s) => s.creatorHandle.toLowerCase() === handle.toLowerCase(),
    );
    onNavigate("compliance", matched?.id);
  }

  return (
    <section className="stack-lg" aria-labelledby="overview-heading">
      {/* Row 1: Executive Hero Split (Greeting & Live AI Brief + Focal Financial Protection Card) */}
      <div className="hero-split">
        <div className="card stack-md" style={{ justifyContent: "space-between" }}>
          <div className="row-between">
            <div className="stack-xs">
              <h1 id="overview-heading">Dashboard Eksekutif AI AfiliOps</h1>
              <p className="text-sm muted">
                Kampanye aktif: <strong className="text-secondary">{campaignName}</strong> · Ringkasan otonom hasil audit video pra-tayang, rekonsiliasi komisi, dan gerbang HITL.
              </p>
            </div>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-brand"
                onClick={onRefreshAi}
                disabled={isAnalyzing}
              >
                {isAnalyzing ? "Menganalisis Gemini..." : "Analisis Ulang AI"}
              </button>
              <button
                type="button"
                className="btn"
                onClick={onResetSandbox}
                disabled={isResetting}
              >
                {isResetting ? "Menyinkronkan..." : "Reset & Seed DB"}
              </button>
            </div>
          </div>

          <div className="card-elevated stack-sm" aria-live="polite">
            <div className="row-between">
              <div className="row-wrap">
                <span className={`chip ${health.cls}`}>{health.text}</span>
                <span className="chip mono">Model: {summary.modelId}</span>
                {companion && (
                  <span className={`chip ${companion.available ? "chip-safe" : ""}`}>
                    {companion.available ? "Luna Local :8000" : "Cloud Sandbox"}
                  </span>
                )}
              </div>
              <span className="mono text-xs muted">
                {new Date(summary.generatedAt).toLocaleTimeString("id-ID")}
              </span>
            </div>
            <p className="text-sm" style={{ fontWeight: 600, color: "var(--ink-primary)" }}>
              {summary.executiveHeadline}
            </p>
          </div>
        </div>

        {/* Focal Financial Protection Card (Muzli-inspired bold focal figure + segmented bar) */}
        <div className="card stack-md" style={{ justifyContent: "space-between" }}>
          <div className="row-between">
            <span className="text-sm muted" style={{ fontWeight: 600 }}>
              Total Kebocoran Dana Dicegah
            </span>
            <span className="chip chip-safe mono">Zero LLM Math</span>
          </div>

          <div className="stack-xs">
            <div className="focal-money">
              {formatRp(summary.metrics.totalPreventedLeakageIdr)}
            </div>
            <span className="text-xs muted">
              Terverifikasi BigInt dari {totalOrders} order afiliasi periode 2026-12
            </span>
          </div>

          <div className="stack-xs">
            <div className="progress-track" aria-hidden="true">
              <div className="progress-fill-hitl" style={{ width: `${directPct}%` }} />
              <div className="progress-fill-crit" style={{ width: `${escrowPct}%` }} />
            </div>
            <div className="row-between text-xs muted mono">
              <span>Retur/Batal: {formatRp(directRetur)} ({directPct}%)</span>
              <span>Escrow: {formatRp(heldEscrow)} ({escrowPct}%)</span>
            </div>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigate("payouts")}
            >
              Buka Rekonsiliasi
            </button>
            <a
              href="/api/payout-batches/all/slip"
              className="btn btn-sm"
              download="afiliops-slip-komisi-all.csv"
            >
              Unduh Slip CSV
            </a>
          </div>
        </div>
      </div>

      {/* Row 2: 4 High-Signal KPI Metric Cards */}
      <div className="kpi-grid" role="region" aria-label="Metrik operasional utama">
        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted" style={{ fontWeight: 600 }}>
              Rata-Rata Skor Kepatuhan
            </span>
            <span className="chip mono">{summary.metrics.totalSubmissions} draf</span>
          </div>
          <div className="kpi-value">{summary.metrics.avgComplianceScore} / 100</div>
          <div className="progress-track" aria-hidden="true">
            <div
              className={
                summary.metrics.avgComplianceScore >= 85
                  ? "progress-fill-safe"
                  : "progress-fill-hitl"
              }
              style={{ width: `${summary.metrics.avgComplianceScore}%` }}
            />
          </div>
        </div>

        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted" style={{ fontWeight: 600 }}>
              Total Net Payout Bersih
            </span>
            <span className="chip mono">{batches.length} kreator</span>
          </div>
          <div className="kpi-value">{formatRp(summary.metrics.totalNetPayoutIdr)}</div>
          <span className="text-xs muted">Siap transfer bertahap setelah gerbang HITL</span>
        </div>

        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted" style={{ fontWeight: 600 }}>
              Antrean HITL Aktif
            </span>
            <span
              className={`chip ${
                summary.metrics.pendingHitlCount > 0 ? "chip-hitl" : "chip-safe"
              }`}
            >
              Tier 3 Gate
            </span>
          </div>
          <div className="row-between">
            <div className="kpi-value">{summary.metrics.pendingHitlCount} aksi</div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigate("approvals")}
            >
              Tinjau
            </button>
          </div>
          <span className="text-xs muted">Wajib persetujuan manusia sebelum eksekusi</span>
        </div>

        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted" style={{ fontWeight: 600 }}>
              Order Valid vs Retur/Batal
            </span>
            <span className="chip mono">{validPct}% valid</span>
          </div>
          <div className="kpi-value">
            {summary.metrics.totalValidOrders} / {summary.metrics.totalDroppedOrders}
          </div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill-safe" style={{ width: `${validPct}%` }} />
            <div className="progress-fill-crit" style={{ width: `${100 - validPct}%` }} />
          </div>
        </div>
      </div>

      {/* Row 3: Interactive SVG Charts & Creator Compliance Heatmap Matrix */}
      <div className="analytics-grid">
        <CommissionAnalyticsChart
          batches={batches}
          submissions={submissions}
          onSelectCreator={jumpToCreator}
        />
        <ComplianceGaugeAndMatrix
          submissions={submissions}
          avgScore={summary.metrics.avgComplianceScore}
          onSelectSubmission={(id) => onNavigate("compliance", id)}
        />
      </div>

      {/* Row 4: Operational Feeds (AI Risks & Priority Actions + Live Audit & HITL Stream) */}
      <div className="split-even">
        {/* AI Top Risks & Priority Recommendations */}
        <div className="card stack-md">
          <div className="row-between">
            <h2>Risiko Utama &amp; Aksi Prioritas AI</h2>
            <span className="chip mono">{summary.topRisks.length} sorotan</span>
          </div>

          <div className="stack-sm">
            {summary.topRisks.map((risk, idx) => (
              <div key={`${risk.title}-${idx}`} className="card-elevated stack-xs">
                <div className="row-between">
                  <span
                    className={`chip ${
                      risk.severity === "CRITICAL"
                        ? "chip-crit"
                        : risk.severity === "WARNING"
                          ? "chip-hitl"
                          : "chip-safe"
                    }`}
                  >
                    {risk.severity}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onNavigate(risk.targetRoute)}
                  >
                    Buka Panel
                  </button>
                </div>
                <h3>{risk.title}</h3>
                <p className="text-xs muted">{risk.detail}</p>
              </div>
            ))}
          </div>

          <div className="stack-sm">
            <span className="text-xs muted" style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
              LANGKAH REKOMENDASI AI
            </span>
            {summary.priorityActions.map((act, idx) => (
              <div key={`${act.actionTitle}-${idx}`} className="card-elevated row-between">
                <div className="stack-xs" style={{ flex: "1 1 200px" }}>
                  <div className="row-wrap">
                    <strong className="text-sm">{act.actionTitle}</strong>
                    <span className="chip mono">{act.impactLabel}</span>
                  </div>
                  <p className="text-xs muted">{act.rationale}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-brand btn-sm"
                  onClick={() => onNavigate(act.targetRoute)}
                >
                  Proses
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Live Pending HITL Cards & Immutable Agent Activity Feed */}
        <div className="card stack-md">
          <div className="row-between">
            <h2>Antrean HITL &amp; Log Agen Terbaru</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigate("policies")}
            >
              Semua Audit Log
            </button>
          </div>

          {pendingApprovals.length > 0 && (
            <div className="stack-sm">
              <span className="text-xs muted" style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
                MENUNGGU KEPUTUSAN MANUSIA ({pendingApprovals.length})
              </span>
              {pendingApprovals.slice(0, 3).map((item) => (
                <div key={item.id} className="card-elevated row-between">
                  <div className="stack-xs" style={{ flex: "1 1 200px" }}>
                    <div className="row-wrap">
                      <span className="chip chip-hitl">{item.type}</span>
                      <span className="mono text-xs muted">Iterasi #{item.iteration}</span>
                    </div>
                    <strong className="text-sm">{item.title}</strong>
                    <span className="text-xs muted">{item.afterLabel}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onNavigate("approvals")}
                  >
                    Putuskan
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="stack-sm">
            <span className="text-xs muted" style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
              AKTIVITAS AUDIT LOG TERBARU
            </span>
            {auditLogs.slice(0, 4).map((log) => (
              <div key={log.id} className="card-elevated stack-xs">
                <div className="row-between">
                  <span className="chip mono">{log.actorType}</span>
                  <span className="mono text-xs muted">
                    {new Date(log.createdAt).toLocaleTimeString("id-ID")}
                  </span>
                </div>
                <p className="text-xs text-secondary">{log.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

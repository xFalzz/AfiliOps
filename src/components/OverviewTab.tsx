"use client";

import type { AiDashboardSummary, SubmissionRecord } from "@/db/types";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import { formatRp, type WorkspaceTab } from "./types";

interface OverviewTabProps {
  readonly summary: AiDashboardSummary | null;
  readonly companion: CompanionStatusResponse | null;
  readonly campaignName: string;
  readonly submissions: readonly SubmissionRecord[];
  readonly isAnalyzing: boolean;
  readonly isResetting: boolean;
  readonly onRefreshAi: () => void;
  readonly onResetSandbox: () => void;
  readonly onNavigate: (tab: WorkspaceTab, submissionId?: string) => void;
}

function healthLabel(status: AiDashboardSummary["overallHealthStatus"]): {
  text: string;
  cls: string;
} {
  if (status === "HEALTHY") return { text: "Operasional Sehat", cls: "status-safe" };
  if (status === "HIGH_RISK") return { text: "Risiko Tinggi", cls: "status-crit" };
  return { text: "Perlu Perhatian HITL", cls: "status-hitl" };
}

function contentStatusBadge(status: string): { label: string; cls: string } {
  if (status === "APPROVED_TO_PUBLISH") return { label: "Lolos Otomatis", cls: "status-safe" };
  if (status === "OVERRIDDEN_APPROVED") return { label: "Override Aman", cls: "status-safe" };
  if (status === "REVISION_REQUESTED") return { label: "Revisi Dikirim", cls: "status-hitl" };
  if (status === "WAITING_HUMAN_APPROVAL") return { label: "Menunggu HITL", cls: "status-crit" };
  return { label: "Belum Diaudit", cls: "" };
}

function payoutStatusBadge(status: string): { label: string; cls: string } {
  if (status === "AUTO_QUEUE_READY") return { label: "Siap Auto-Queue", cls: "status-safe" };
  if (status === "SETTLED") return { label: "Dicairkan", cls: "status-safe" };
  if (status === "WAITING_HUMAN_APPROVAL") return { label: "Menunggu HITL", cls: "status-hitl" };
  if (status === "HELD_ANOMALY") return { label: "Ditahan Escrow", cls: "status-crit" };
  return { label: "Belum Ada Batch", cls: "" };
}

export function OverviewTab({
  summary,
  companion,
  campaignName,
  submissions,
  isAnalyzing,
  isResetting,
  onRefreshAi,
  onResetSandbox,
  onNavigate,
}: OverviewTabProps) {
  if (!summary) {
    return (
      <section className="stack-md" aria-label="Memuat ringkasan AI">
        <div className="surface-card stack-md">
          <div className="skeleton-line" style={{ maxWidth: "45%" }} />
          <div className="skeleton-line" style={{ maxWidth: "85%" }} />
          <div className="skeleton-line" style={{ maxWidth: "65%" }} />
        </div>
      </section>
    );
  }

  const health = healthLabel(summary.overallHealthStatus);

  return (
    <section className="stack-lg" aria-labelledby="overview-heading">
      {/* Executive AI Hero Panel */}
      <div className="surface-card stack-md">
        <div className="row-between">
          <div className="stack-sm">
            <h1 id="overview-heading">Dashboard Utama AI AfiliOps</h1>
            <p className="muted">
              Kampanye aktif: <strong>{campaignName}</strong>. Analisis terpadu atas seluruh draf konten kreator, kepatuhan BPOM, rekonsiliasi komisi, dan antrean Human-in-the-Loop.
            </p>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-brand"
              onClick={onRefreshAi}
              disabled={isAnalyzing}
            >
              {isAnalyzing ? "Menganalisis Hasil..." : "Analisis Ulang AI"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={onResetSandbox}
              disabled={isResetting}
            >
              {isResetting ? "Mereset..." : "Reset Data Sandbox"}
            </button>
          </div>
        </div>

        <div className="surface-subtle stack-sm" aria-live="polite">
          <div className="row-between">
            <div className="row-wrap">
              <span className={`status-chip ${health.cls}`}>{health.text}</span>
              <span className="status-chip mono">
                Mesin: {summary.modelId}
              </span>
              {companion && (
                <span className={`status-chip ${companion.available ? "status-safe" : ""}`}>
                  {companion.available
                    ? "Luna Local Studio Aktif"
                    : "Mode Cloud Sandbox (Luna Opsional)"}
                </span>
              )}
            </div>
            <span className="mono text-xs muted">
              Diperbarui: {new Date(summary.generatedAt).toLocaleTimeString("id-ID")}
            </span>
          </div>
          <p style={{ fontWeight: 600 }}>{summary.executiveHeadline}</p>
        </div>
      </div>

      {/* Verified KPI Strip */}
      <div className="kpi-strip" role="region" aria-label="Ringkasan metrik terverifikasi">
        <div className="kpi-card">
          <span className="kpi-label">Rata-Rata Skor Kepatuhan</span>
          <span className="kpi-value">{summary.metrics.avgComplianceScore} / 100</span>
          <span className="text-xs muted">
            Dari {summary.metrics.totalSubmissions} draf video kreator tercatat
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Kebocoran Dana Dicegah</span>
          <span className="kpi-value kpi-value-safe">
            {formatRp(summary.metrics.totalPreventedLeakageIdr)}
          </span>
          <span className="text-xs muted">
            Potongan retur + escrow anomali (0 aritmetika LLM)
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Antrean Persetujuan HITL</span>
          <span className="kpi-value">{summary.metrics.pendingHitlCount}</span>
          <span className="text-xs muted">
            Seluruh aksi Tier 3 dicegat deterministik oleh Policy Gate
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Order Valid vs Retur/Batal</span>
          <span className="kpi-value">
            {summary.metrics.totalValidOrders} / {summary.metrics.totalDroppedOrders}
          </span>
          <span className="text-xs muted">
            Total {summary.metrics.totalValidOrders + summary.metrics.totalDroppedOrders} order teraudit
          </span>
        </div>
      </div>

      {/* Asymmetric Split: AI Findings & Priority Actions vs Creator Health Matrix */}
      <div className="split-asymmetric">
        <div className="stack-md">
          <div className="surface-card stack-md">
            <div className="row-between">
              <h2>Risiko Utama Terdeteksi AI</h2>
              <span className="text-xs mono muted">{summary.topRisks.length} temuan aktif</span>
            </div>
            <div className="stack-sm">
              {summary.topRisks.map((risk, idx) => (
                <div key={`${risk.title}-${idx}`} className="surface-subtle stack-sm">
                  <div className="row-between">
                    <span
                      className={`status-chip ${
                        risk.severity === "CRITICAL"
                          ? "status-crit"
                          : risk.severity === "WARNING"
                            ? "status-hitl"
                            : "status-safe"
                      }`}
                    >
                      {risk.severity}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onNavigate(risk.targetRoute)}
                    >
                      Buka Panel Terkait
                    </button>
                  </div>
                  <h3>{risk.title}</h3>
                  <p className="text-sm muted">{risk.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card stack-md">
            <h2>Aksi Prioritas Rekomendasi AI</h2>
            <div className="stack-sm">
              {summary.priorityActions.map((act, idx) => (
                <div key={`${act.actionTitle}-${idx}`} className="surface-subtle row-between">
                  <div className="stack-sm" style={{ flex: "1 1 240px" }}>
                    <div className="row-wrap">
                      <h3>{act.actionTitle}</h3>
                      <span className="status-chip mono">{act.impactLabel}</span>
                    </div>
                    <p className="text-sm muted">{act.rationale}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onNavigate(act.targetRoute)}
                  >
                    Tindak Lanjuti
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Creator Health Matrix */}
        <div className="surface-card stack-md">
          <div className="row-between">
            <h2>Matriks Kesehatan Kreator</h2>
            <span className="text-xs mono muted">Fase A x Fase B</span>
          </div>
          <p className="text-sm muted">
            Status konten pra-tayang terhubung langsung ke gerbang pencairan komisi. Pilih kreator untuk membuka audit detiknya.
          </p>
          <div className="stack-sm">
            {summary.creatorBreakdown.map((creator) => {
              const cBadge = contentStatusBadge(creator.contentStatus);
              const pBadge = payoutStatusBadge(creator.payoutStatus);
              const matchingSub = submissions.find(
                (s) => s.creatorHandle.toLowerCase() === creator.handle.toLowerCase(),
              );
              return (
                <div key={creator.handle} className="surface-subtle stack-sm">
                  <div className="row-between">
                    <div>
                      <strong className="mono">{creator.handle}</strong>
                      <span className="text-xs muted" style={{ marginInlineStart: "0.5rem" }}>
                        Skor: {creator.complianceScore !== null ? `${creator.complianceScore}/100` : "Belum"}
                      </span>
                    </div>
                    <span className="mono text-sm" style={{ fontWeight: 600 }}>
                      {formatRp(creator.netPayoutIdr)}
                    </span>
                  </div>
                  <div className="row-between">
                    <div className="row-wrap">
                      <span className={`status-chip ${cBadge.cls}`}>{cBadge.label}</span>
                      <span className={`status-chip ${pBadge.cls}`}>{pBadge.label}</span>
                      {creator.returnRatePct > 0 && (
                        <span className="status-chip mono">Retur {creator.returnRatePct}%</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onNavigate("compliance", matchingSub?.id)}
                    >
                      Inspeksi Draf
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 1-Click Scenario Shortcuts */}
      <div className="surface-card stack-sm">
        <h2>Alur Uji Cepat (1-Click Sandbox)</h2>
        <p className="text-sm muted">
          Loncat langsung ke 4 skenario inti kompetisi untuk mendemonstrasikan tool calling agen, SSE live trace, dan kendali HITL.
        </p>
        <div className="row-wrap">
          <button
            type="button"
            className="btn"
            onClick={() => onNavigate("compliance", submissions[0]?.id)}
          >
            1. Audit Overclaim @nadia.glow (SSE)
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onNavigate("approvals")}
          >
            2. Re-Plan & Override di Antrean HITL
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onNavigate("payouts")}
          >
            3. Rekonsiliasi 201 Order & Slip CSV
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onNavigate("policies")}
          >
            4. Uji Slider Kebijakan & Rollback
          </button>
        </div>
      </div>
    </section>
  );
}

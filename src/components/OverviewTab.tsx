"use client";

import type { AiDashboardSummary, CampaignRecord, SubmissionRecord } from "@/db/types";
import { labelPayoutStatus, labelSeverity, labelSubmissionStatus } from "@/lib/labels";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import { formatRp, type WorkspaceTab } from "./types";

interface OverviewTabProps {
  readonly summary: AiDashboardSummary | null;
  readonly companion: CompanionStatusResponse | null;
  readonly campaign: CampaignRecord;
  readonly submissions: readonly SubmissionRecord[];
  readonly isAnalyzing: boolean;
  readonly onRefreshAi: () => void;
  readonly onOpenNewCampaign: () => void;
  readonly onNavigate: (tab: WorkspaceTab, submissionId?: string) => void;
}

function healthLabel(status: AiDashboardSummary["overallHealthStatus"]): {
  text: string;
  cls: string;
} {
  if (status === "HEALTHY") return { text: "Kondisi Baik", cls: "status-safe" };
  if (status === "HIGH_RISK") return { text: "Butuh Tindakan Segera", cls: "status-crit" };
  return { text: "Perlu Ditinjau", cls: "status-hitl" };
}

export function OverviewTab({
  summary,
  companion,
  campaign,
  submissions,
  isAnalyzing,
  onRefreshAi,
  onOpenNewCampaign,
  onNavigate,
}: OverviewTabProps) {
  if (!summary) {
    return (
      <section className="surface-card stack-md" aria-label="Memuat ringkasan kampanye">
        <p className="text-sm muted">Menyiapkan ringkasan kampanye Anda...</p>
        <div className="skeleton-line" style={{ maxWidth: "40%" }} />
        <div className="skeleton-line" />
      </section>
    );
  }

  const health = healthLabel(summary.overallHealthStatus);

  return (
    <section className="stack-lg" aria-label="Ringkasan kampanye">
      {/* Executive Briefing Banner */}
      <div className="surface-card stack-md">
        <div className="row-between">
          <div className="stack-sm">
            <div className="row-wrap">
              <span className={`status-chip ${health.cls}`}>{health.text}</span>
              {companion?.available && (
                <span className="status-chip status-safe">Editor Video Terhubung</span>
              )}
              <span className="text-xs muted tabular-nums">
                Diperbarui pukul {new Date(summary.generatedAt).toLocaleTimeString("id-ID")}
              </span>
            </div>
            <p className="executive-headline">{summary.executiveHeadline}</p>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-brand"
              onClick={onRefreshAi}
              disabled={isAnalyzing}
            >
              {isAnalyzing ? "Memperbarui..." : "Perbarui Ringkasan"}
            </button>
            <button type="button" className="btn" onClick={onOpenNewCampaign}>
              + Buat Kampanye
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Metric Row */}
      <div className="kpi-grid-4" role="region" aria-label="Angka utama kampanye">
        <div className="kpi-card">
          <span className="kpi-label">Skor Kepatuhan Rata-Rata</span>
          <span className="kpi-value">
            {summary.metrics.totalSubmissions > 0
              ? `${summary.metrics.avgComplianceScore} / 100`
              : "Belum ada"}
          </span>
          <span className="text-xs muted">
            Dari {summary.metrics.totalSubmissions} draf video pada {campaign.name}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Dana Terselamatkan</span>
          <span className="kpi-value kpi-value-safe">
            {formatRp(summary.metrics.totalPreventedLeakageIdr)}
          </span>
          <span className="text-xs muted">
            Dari pesanan batal, retur, dan pencairan bermasalah yang ditahan
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Menunggu Persetujuan</span>
          <span className="kpi-value">{summary.metrics.pendingHitlCount}</span>
          <span className="text-xs muted">
            Revisi kreator dan pencairan besar menunggu konfirmasi Anda
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Pesanan Valid / Batal &amp; Retur</span>
          <span className="kpi-value">
            {summary.metrics.totalValidOrders} / {summary.metrics.totalDroppedOrders}
          </span>
          <span className="text-xs muted">
            Total komisi bersih: {formatRp(summary.metrics.totalNetPayoutIdr)}
          </span>
        </div>
      </div>

      {/* 2-Column Operational Deck */}
      <div className="dashboard-split-wide">
        {/* Left: Risks & Next Steps */}
        <div className="stack-md">
          <div className="surface-card stack-sm">
            <div className="row-between">
              <h2>Hal yang Perlu Perhatian</h2>
              <span className="text-xs muted tabular-nums">{summary.topRisks.length} catatan</span>
            </div>

            {summary.topRisks.length === 0 ? (
              <p className="text-sm muted" style={{ paddingBlock: "0.5rem" }}>
                Belum ada kendala yang terdeteksi. Unggah draf video kreator atau laporan penjualan
                untuk mulai memantau kampanye Anda.
              </p>
            ) : (
              <div className="divider-list">
                {summary.topRisks.map((risk, idx) => (
                  <div key={`${risk.title}-${idx}`} className="divider-item stack-xs">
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
                        {labelSeverity(risk.severity)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onNavigate(risk.targetRoute)}
                      >
                        Lihat Detail
                      </button>
                    </div>
                    <h3>{risk.title}</h3>
                    <p className="text-sm muted">{risk.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card stack-sm">
            <h2>Langkah yang Disarankan</h2>
            <div className="divider-list">
              {summary.priorityActions.map((act, idx) => (
                <div key={`${act.actionTitle}-${idx}`} className="divider-item row-between">
                  <div className="stack-xs" style={{ flex: "1 1 240px" }}>
                    <div className="row-wrap">
                      <h3>{act.actionTitle}</h3>
                      <span className="status-chip">{act.impactLabel}</span>
                    </div>
                    <p className="text-sm muted">{act.rationale}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onNavigate(act.targetRoute)}
                  >
                    Buka
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Creator Condition Matrix */}
        <div className="surface-card stack-md">
          <div className="row-between">
            <div>
              <h2>Kondisi Kreator</h2>
              <p className="text-xs muted">
                Pantau kelayakan video dan status komisi setiap kreator dalam satu daftar.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigate("creators")}
            >
              Kelola Kreator
            </button>
          </div>

          {summary.creatorBreakdown.length === 0 ? (
            <div className="empty-inline stack-sm">
              <p className="text-sm muted">
                Belum ada kreator yang terdaftar. Tambahkan kreator atau unggah draf video pertama
                untuk mulai memantau performanya di sini.
              </p>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-brand btn-sm"
                  onClick={() => onNavigate("creators")}
                >
                  Tambah Kreator
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigate("compliance")}
                >
                  Unggah Video
                </button>
              </div>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Kreator</th>
                    <th>Skor Video</th>
                    <th>Status Video</th>
                    <th>Status Komisi</th>
                    <th className="num">Komisi Bersih</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.creatorBreakdown.map((creator) => {
                    const cBadge = labelSubmissionStatus(creator.contentStatus);
                    const pBadge = labelPayoutStatus(creator.payoutStatus);
                    const matchingSub = submissions.find(
                      (s) => s.creatorHandle.toLowerCase() === creator.handle.toLowerCase(),
                    );
                    return (
                      <tr key={creator.handle}>
                        <td style={{ fontWeight: 600 }}>{creator.handle}</td>
                        <td className="tabular-nums">
                          {creator.complianceScore !== null
                            ? `${creator.complianceScore}/100`
                            : "Belum"}
                        </td>
                        <td>
                          <span className={`status-chip ${cBadge.cls}`}>{cBadge.label}</span>
                        </td>
                        <td>
                          <span className={`status-chip ${pBadge.cls}`}>{pBadge.label}</span>
                          {creator.returnRatePct > 0 && (
                            <span
                              className="text-xs muted tabular-nums"
                              style={{ marginInlineStart: "0.4rem" }}
                            >
                              (Retur {creator.returnRatePct}%)
                            </span>
                          )}
                        </td>
                        <td className="num tabular-nums" style={{ fontWeight: 600 }}>
                          {formatRp(creator.netPayoutIdr)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onNavigate("compliance", matchingSub?.id)}
                          >
                            Periksa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

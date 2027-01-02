"use client";

import { useState } from "react";
import type { AiDashboardSummary, CampaignRecord, SubmissionRecord } from "@/db/types";
import { labelPayoutStatus, labelSeverity, labelSubmissionStatus } from "@/lib/labels";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import { SocialLinksBadges } from "./SocialPlatformUi";
import { formatRp, type SerializedCreatorDto, type WorkspaceTab } from "./types";

interface OverviewTabProps {
  readonly actorName: string;
  readonly brandName: string;
  readonly summary: AiDashboardSummary | null;
  readonly companion: CompanionStatusResponse | null;
  readonly campaign: CampaignRecord;
  readonly creators?: readonly SerializedCreatorDto[];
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
  actorName,
  brandName,
  summary,
  companion,
  campaign,
  creators = [],
  submissions,
  isAnalyzing,
  onRefreshAi,
  onOpenNewCampaign,
  onNavigate,
}: OverviewTabProps) {
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);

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
  const firstName = actorName.trim().split(/\s+/)[0] || "Pengguna";

  const scoredSubmissions = [...submissions]
    .filter((s) => typeof s.complianceScore === "number")
    .reverse();

  const capsuleItems = scoredSubmissions.slice(-6);
  const maxCapsuleScore = capsuleItems.reduce(
    (max, item) => Math.max(max, item.complianceScore ?? 0),
    0,
  );

  const targetScore = campaign.autonomyPolicy.minAutoApproveScore;
  const avgScore = summary.metrics.totalSubmissions > 0 ? summary.metrics.avgComplianceScore : 0;
  const progressPct = Math.min(100, Math.max(0, avgScore));

  // Real SVG trend coordinates computed strictly from recorded submissions
  const trendPoints = scoredSubmissions.slice(-8);
  const svgW = 540;
  const svgH = 156;
  const padX = 28;
  const padY = 20;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padY * 2;

  const coords = trendPoints.map((sub, idx) => {
    const x =
      trendPoints.length > 1
        ? padX + (idx / (trendPoints.length - 1)) * plotW
        : svgW / 2;
    const score = sub.complianceScore ?? 0;
    const y = padY + (1 - score / 100) * plotH;
    return { x, y, sub, score };
  });

  const polylinePath = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
  const activePoint =
    selectedPointIdx !== null && coords[selectedPointIdx]
      ? coords[selectedPointIdx]
      : coords[coords.length - 1] ?? null;

  return (
    <section className="stack-lg" aria-label="Ringkasan kampanye">
      {/* Row 1: Editorial Hero Bento + Interlocked Focal Pair */}
      <div className="bento-hero-grid">
        <article className="surface-card stack-md" style={{ justifyContent: "space-between" }}>
          <div className="stack-sm">
            <div className="row-between">
              <div className="row-wrap">
                <span className={`status-chip ${health.cls}`}>{health.text}</span>
                <span className="status-chip">
                  {campaign.isPublic ? "Terbuka Publik" : "Undangan Brand"}
                </span>
                {companion?.available && (
                  <span className="status-chip status-safe">Luna Studio Lokal Aktif</span>
                )}
              </div>
              <span className="text-xs muted tabular-nums">
                {brandName} · {new Date(summary.generatedAt).toLocaleTimeString("id-ID")}
              </span>
            </div>

            <h2 className="hero-editorial">
              Halo {firstName}, ini ringkasan kampanye {campaign.name}
            </h2>

            <p className="executive-headline muted">{summary.executiveHeadline}</p>
          </div>

          {/* Capsule Compliance Distribution Chart (Real Data Only) */}
          <div className="stack-xs">
            <div className="row-between">
              <span className="text-xs muted" style={{ fontWeight: 700 }}>
                Skor Kepatuhan per Draf Video ({scoredSubmissions.length} teraudit)
              </span>
              <button
                type="button"
                className="btn-link text-xs"
                onClick={() => onNavigate("compliance")}
              >
                Buka Pemeriksaan Video
              </button>
            </div>

            {capsuleItems.length === 0 ? (
              <div className="empty-inline row-between">
                <span className="text-sm muted">
                  Belum ada skor draf video pada kampanye {campaign.name}. Unggah video pertama untuk mulai memantau grafik skor di sini.
                </span>
                <button
                  type="button"
                  className="btn btn-brand btn-sm"
                  onClick={() => onNavigate("compliance")}
                >
                  Unggah Video
                </button>
              </div>
            ) : (
              <div className="capsule-chart" role="img" aria-label="Grafik batang skor kepatuhan per draf video">
                {capsuleItems.map((sub) => {
                  const score = sub.complianceScore ?? 0;
                  const isTop = score === maxCapsuleScore && score >= targetScore;
                  const fillCls = isTop
                    ? "is-top"
                    : score < 60
                      ? "is-crit"
                      : score < targetScore
                        ? "is-warn"
                        : "";
                  return (
                    <div key={sub.id} className="capsule-col">
                      <span className="text-xs mono" style={{ fontWeight: 700 }}>
                        {score}
                      </span>
                      <div className="capsule-shell" title={`${sub.creatorHandle} v${sub.version}: ${score}/100`}>
                        <div
                          className={`capsule-fill ${fillCls}`}
                          style={{ blockSize: `${Math.max(14, score)}%` }}
                        />
                      </div>
                      <span className="capsule-label">
                        {sub.creatorHandle.replace(/^@/, "")}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onRefreshAi}
              disabled={isAnalyzing}
            >
              {isAnalyzing ? "Memperbarui..." : "Perbarui Ringkasan"}
            </button>
            <button type="button" className="btn" onClick={onOpenNewCampaign}>
              + Buat Kampanye
            </button>
          </div>
        </article>

        {/* Interlocked Mint & Obsidian Focal Card Pair */}
        <div className="focal-pair-stack" aria-label="Sorotan finansial kampanye">
          <div className="focal-mint-card">
            <svg className="focal-rings" viewBox="0 0 160 160" fill="none" aria-hidden="true">
              <circle cx="110" cy="50" r="34" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="110" cy="50" r="52" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="110" cy="50" r="70" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span className="text-sm" style={{ fontWeight: 700 }}>
              Dana Terselamatkan
            </span>
            <div className="stack-xs">
              <span className="focal-big-figure">
                {formatRp(summary.metrics.totalPreventedLeakageIdr)}
              </span>
              <p className="focal-subnote">
                Dari {summary.metrics.totalDroppedOrders} pesanan batal atau retur serta pencairan bermasalah yang ditahan.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="focal-notch-btn"
            aria-label="Buka laporan komisi lengkap"
            title="Buka Laporan Komisi"
            onClick={() => onNavigate("payouts")}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M7 17L17 7M17 7H9M17 7V15"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <div className="focal-obsidian-card">
            <svg className="focal-rings" viewBox="0 0 160 160" fill="none" aria-hidden="true">
              <circle cx="110" cy="110" r="34" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="110" cy="110" r="54" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="110" cy="110" r="74" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span className="text-sm" style={{ fontWeight: 700, opacity: 0.9 }}>
              Total Komisi Bersih
            </span>
            <div className="stack-xs">
              <span className="focal-big-figure focal-obsidian-figure">
                {formatRp(summary.metrics.totalNetPayoutIdr)}
              </span>
              <p className="focal-subnote">
                Dari {summary.metrics.totalValidOrders} pesanan valid selesai pada kampanye {campaign.name}.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Hatched Compliance Target Bar + Operational Pulse Counters */}
      <div className="bento-mid-grid">
        <div className="surface-card stack-md">
          <div className="row-between">
            <div className="stack-xs">
              <h2>Target Kepatuhan Kampanye</h2>
              <p className="text-xs muted">
                Batas lulus otomatis saat ini: skor minimal {targetScore}/100 dengan 0 pelanggaran kritis.
              </p>
            </div>
            <span className="kpi-value mono">
              {summary.metrics.totalSubmissions > 0 ? `${avgScore}%` : "0%"}
            </span>
          </div>

          <div
            className="hatch-bar-track"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Rata-rata skor kepatuhan kampanye"
          >
            <div
              className={`hatch-bar-fill ${
                avgScore >= targetScore ? "is-mint" : avgScore >= 65 ? "is-hitl" : "is-crit"
              }`}
              style={{ inlineSize: `${progressPct}%` }}
            />
          </div>

          <div className="row-between text-xs muted">
            <span>
              Total draf diperiksa: <strong>{summary.metrics.totalSubmissions}</strong> video
            </span>
            <span>
              Pengecualian kalimat aktif: <strong>{summary.metrics.activeExceptionsCount}</strong> aturan
            </span>
          </div>
        </div>

        <div className="form-grid-2">
          <div className="kpi-card">
            <span className="kpi-label">Menunggu Persetujuan</span>
            <span className="kpi-value mono">{summary.metrics.pendingHitlCount}</span>
            <span className="text-xs muted">Revisi kreator &amp; pencairan besar</span>
            <div style={{ marginTop: "0.35rem" }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate("approvals")}
              >
                Tinjau Antrean
              </button>
            </div>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Total Aktivitas Tercatat</span>
            <span className="kpi-value mono">{summary.metrics.auditLogEntriesCount}</span>
            <span className="text-xs muted">Seluruh keputusan dapat dilacak ulang</span>
            <div style={{ marginTop: "0.35rem" }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate("audit")}
              >
                Buka Riwayat
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Real Score Trend Chart + Risks & Creator Condition Table */}
      <div className="dashboard-split-wide">
        <div className="stack-md">
          {/* Real SVG Trend Chart */}
          <div className="surface-card stack-sm">
            <div className="row-between">
              <div>
                <h2>Tren Skor Kepatuhan Video</h2>
                <p className="text-xs muted">
                  Menampilkan perkembangan skor dari setiap draf video yang sudah diaudit.
                </p>
              </div>
              {activePoint && (
                <span className="status-chip" style={{ background: "var(--pill-obsidian)", color: "var(--on-pill-obsidian)", borderColor: "var(--pill-obsidian)" }}>
                  {activePoint.sub.creatorHandle} · {activePoint.score}/100
                </span>
              )}
            </div>

            {coords.length < 2 ? (
              <div className="empty-inline">
                <p className="text-sm muted">
                  Grafik tren akan muncul otomatis setelah minimal 2 draf video selesai diperiksa pada kampanye ini.
                </p>
              </div>
            ) : (
              <div className="trend-svg-wrap">
                <svg
                  className="trend-svg"
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  role="img"
                  aria-label="Grafik garis tren skor kepatuhan video"
                >
                  <line
                    x1={padX}
                    y1={padY + (1 - targetScore / 100) * plotH}
                    x2={svgW - padX}
                    y2={padY + (1 - targetScore / 100) * plotH}
                    stroke="var(--border-control)"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <polyline
                    fill="none"
                    stroke="var(--brand-pine)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePath}
                  />
                  {coords.map((pt, idx) => {
                    const isActive = activePoint?.sub.id === pt.sub.id;
                    return (
                      <g
                        key={pt.sub.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => setSelectedPointIdx(idx)}
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isActive ? 6.5 : 4.5}
                          fill={isActive ? "var(--pill-obsidian)" : "var(--bg-surface)"}
                          stroke="var(--brand-pine)"
                          strokeWidth="2.5"
                        />
                        <text
                          x={pt.x}
                          y={svgH - 4}
                          textAnchor="middle"
                          fontSize="10"
                          fill="var(--ink-muted)"
                        >
                          v{pt.sub.version}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          <div className="surface-card stack-sm">
            <div className="row-between">
              <h2>Hal yang Perlu Perhatian</h2>
              <span className="text-xs muted tabular-nums">{summary.topRisks.length} catatan</span>
            </div>

            {summary.topRisks.length === 0 ? (
              <p className="text-sm muted" style={{ paddingBlock: "0.35rem" }}>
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
                  <div className="stack-xs" style={{ flex: "1 1 220px" }}>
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
              <h2>Kondisi Kreator ({summary.creatorBreakdown.length})</h2>
              <p className="text-xs muted">
                Kelayakan video dan status komisi seluruh kreator di brand {brandName}.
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
                Belum ada kreator yang terdaftar pada brand ini. Bagikan Kode Undangan Kreator di
                menu Tim &amp; Undangan, atau tambahkan kreator langsung.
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
                    <th>Skor</th>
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
                    const matchedCreator = creators.find(
                      (c) => c.handle.toLowerCase() === creator.handle.toLowerCase(),
                    );
                    return (
                      <tr key={creator.handle}>
                        <td>
                          <div className="stack-xs">
                            <strong className="mono">{creator.handle}</strong>
                            {matchedCreator && matchedCreator.socialAccounts.length > 0 && (
                              <SocialLinksBadges accounts={matchedCreator.socialAccounts} />
                            )}
                          </div>
                        </td>
                        <td className="mono">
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
                              style={{ marginInlineStart: "0.35rem" }}
                            >
                              (Retur {creator.returnRatePct}%)
                            </span>
                          )}
                        </td>
                        <td className="num mono" style={{ fontWeight: 700 }}>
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

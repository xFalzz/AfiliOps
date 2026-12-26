"use client";

import type {
  AiDashboardSummary,
  ApprovalRequestRecord,
  SubmissionRecord,
} from "@/db/types";
import type { AppRole, WorkspaceSection } from "@/lib/roles";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import {
  CampaignCalendarCard,
  ClipProgressTickCard,
  RevenueWaveChart,
  TripleRingSnapshot,
} from "./AnalyticsCharts";
import { PipelineBanner } from "./PipelineBanner";
import {
  formatRp,
  type PayoutSummaryDto,
  type SerializedPayoutBatch,
} from "./types";

interface ExecutiveOverviewProps {
  readonly role: Extract<AppRole, "admin" | "owner" | "developer">;
  readonly summary: AiDashboardSummary;
  readonly companion: CompanionStatusResponse | null;
  readonly campaignName: string;
  readonly submissions: readonly SubmissionRecord[];
  readonly batches: readonly SerializedPayoutBatch[];
  readonly payoutSummary: PayoutSummaryDto | null;
  readonly approvals: readonly ApprovalRequestRecord[];
  readonly isAnalyzing: boolean;
  readonly onRefreshAi: () => void;
  readonly onNavigate: (section: WorkspaceSection, submissionId?: string) => void;
}

function statusPillLabel(status: AiDashboardSummary["overallHealthStatus"]): {
  text: string;
  cls: string;
} {
  if (status === "HEALTHY") return { text: "Kondisi Optimal", cls: "chip-safe" };
  if (status === "HIGH_RISK") return { text: "Perlu Tindakan Segera", cls: "chip-crit" };
  return { text: "Perlu Tinjauan", cls: "chip-warn" };
}

export function ExecutiveOverview({
  role,
  summary,
  companion,
  campaignName,
  submissions,
  batches,
  payoutSummary,
  approvals,
  isAnalyzing,
  onRefreshAi,
  onNavigate,
}: ExecutiveOverviewProps) {
  const health = statusPillLabel(summary.overallHealthStatus);
  const pendingApprovals = approvals.filter((a) => a.status === "WAITING_HUMAN_APPROVAL");

  const totalOrders =
    summary.metrics.totalValidOrders + summary.metrics.totalDroppedOrders;
  const validOrderPct =
    totalOrders > 0 ? Math.round((summary.metrics.totalValidOrders / totalOrders) * 100) : 100;
  const passedClips = submissions.filter(
    (s) => s.status === "APPROVED_TO_PUBLISH" || s.status === "OVERRIDDEN_APPROVED",
  ).length;
  const clipPassPct =
    submissions.length > 0 ? Math.round((passedClips / submissions.length) * 100) : 100;

  const totalProtected = Number(summary.metrics.totalPreventedLeakageIdr);
  const totalNet = Number(summary.metrics.totalNetPayoutIdr);
  const cashProtectionPct =
    totalNet + totalProtected > 0
      ? Math.round((totalProtected / (totalNet + totalProtected)) * 100)
      : 0;

  function jumpToCreator(handle: string) {
    const matched = submissions.find(
      (s) => s.creatorHandle.toLowerCase() === handle.toLowerCase(),
    );
    onNavigate("clips", matched?.id);
  }

  const headingTitle =
    role === "admin"
      ? "Ringkasan Operasional Kampanye"
      : role === "owner"
        ? "Ringkasan Eksekutif Bisnis"
        : "Pratinjau Analitik Kampanye";

  return (
    <section className="stack-lg" aria-labelledby="exec-overview-heading">
      {/* Executive Header + Live AI Brief */}
      <div className="row-between">
        <div className="stack-xs">
          <h1 id="exec-overview-heading">{headingTitle}</h1>
          <p className="text-sm muted">
            Kampanye aktif: <strong className="text-secondary">{campaignName}</strong> · Pemantauan terpadu kinerja clipper, afiliator, dan perlindungan kas komisi.
          </p>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-emerald"
            onClick={onRefreshAi}
            disabled={isAnalyzing}
          >
            {isAnalyzing ? "Menyusun Analisis AI..." : "Perbarui Analisis AI"}
          </button>
          <a
            href="/api/payout-batches/all/slip"
            className="btn"
            download="afiliops-rekap-komisi.csv"
          >
            Ekspor Laporan CSV
          </a>
        </div>
      </div>

      {/* Calm Executive AI Insight Banner */}
      <div className="card scroll-reveal stack-sm" aria-live="polite">
        <div className="row-between">
          <div className="row-wrap">
            <span className={`chip ${health.cls}`}>{health.text}</span>
            <span className="text-xs muted">
              Ringkasan Otomatis AI · Diperbarui{" "}
              {new Date(summary.generatedAt).toLocaleTimeString("id-ID")}
            </span>
          </div>
          {pendingApprovals.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onNavigate("approvals")}
            >
              Tinjau {pendingApprovals.length} Persetujuan
            </button>
          )}
        </div>
        <p style={{ fontWeight: 600, fontSize: "0.96875rem", color: "var(--ink-primary)" }}>
          {summary.executiveHeadline}
        </p>
      </div>

      {/* End-to-End 4-Stage Pipeline */}
      <PipelineBanner
        totalSubmissions={submissions.length}
        passedSubmissions={passedClips}
        pendingApprovals={pendingApprovals.length}
        totalNetPayoutIdr={summary.metrics.totalNetPayoutIdr}
        totalProtectedIdr={summary.metrics.totalPreventedLeakageIdr}
        companion={companion}
        allowApprovalsJump={true}
        onNavigate={onNavigate}
      />

      {/* 4 Crisp Commercial KPI Cards */}
      <div className="grid-4" role="region" aria-label="Indikator kinerja utama">
        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted">Dana Terlindungi</span>
            <span className="chip chip-safe">Retur &amp; Escrow</span>
          </div>
          <div className="kpi-value" style={{ color: "var(--safe-fg)" }}>
            {formatRp(summary.metrics.totalPreventedLeakageIdr)}
          </div>
          <span className="text-xs muted">
            Retur {formatRp(payoutSummary?.directReturnDeductionsIdr ?? "0")} · Escrow{" "}
            {formatRp(payoutSummary?.heldEscrowIdr ?? "0")}
          </span>
        </div>

        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted">Total Komisi Bersih</span>
            <span className="chip mono">{batches.length} kreator</span>
          </div>
          <div className="kpi-value">{formatRp(summary.metrics.totalNetPayoutIdr)}</div>
          <span className="text-xs muted">Dari {summary.metrics.totalValidOrders} transaksi valid</span>
        </div>

        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted">Skor Kepatuhan Rata-Rata</span>
            <span className="chip mono">{summary.metrics.totalSubmissions} klip</span>
          </div>
          <div className="kpi-value">{summary.metrics.avgComplianceScore} / 100</div>
          <div className="progress-track" aria-hidden="true">
            <div
              className={
                summary.metrics.avgComplianceScore >= 85
                  ? "progress-fill-safe"
                  : "progress-fill-warn"
              }
              style={{ width: `${summary.metrics.avgComplianceScore}%` }}
            />
          </div>
        </div>

        <div className="kpi-card">
          <div className="row-between">
            <span className="text-xs muted">Menunggu Persetujuan</span>
            <span className={`chip ${pendingApprovals.length > 0 ? "chip-warn" : "chip-safe"}`}>
              {pendingApprovals.length > 0 ? "Perlu Aksi" : "Selesai"}
            </span>
          </div>
          <div className="row-between">
            <div className="kpi-value">{pendingApprovals.length} item</div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigate("approvals")}
            >
              Buka
            </button>
          </div>
          <span className="text-xs muted">Revisi klip &amp; pencairan komisi besar</span>
        </div>
      </div>

      {/* Fitonist-inspired Analytical Row: Smooth Dual-Curve Wave Chart + Campaign Cut-Off Calendar */}
      <div className="grid-analytics">
        <RevenueWaveChart
          batches={batches}
          totalNetIdr={summary.metrics.totalNetPayoutIdr}
          totalProtectedIdr={summary.metrics.totalPreventedLeakageIdr}
          onSelectCreator={jumpToCreator}
        />
        <CampaignCalendarCard totalEscrowIdr={summary.metrics.totalPreventedLeakageIdr} />
      </div>

      {/* Fintech-Light & Twisty Inspired Row: Triple Rings + Submission Progress + Top Affiliators */}
      <div className="split-even">
        <div className="stack-md">
          <TripleRingSnapshot
            clipPassPct={clipPassPct}
            validOrderPct={validOrderPct}
            cashProtectionPct={cashProtectionPct}
          />
          <ClipProgressTickCard submissions={submissions} title="Status Kurasi Klip" />
        </div>

        {/* Top Clippers & Affiliators List (Image 3 "Top Contacts" layout) */}
        <div className="card stack-md">
          <div className="row-between">
            <h2>Daftar Clipper &amp; Afiliator Aktif</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigate("finance")}
            >
              Lihat Semua
            </button>
          </div>

          <div className="stack-sm">
            {summary.creatorBreakdown.map((creator) => {
              const initials = creator.handle.replace("@", "").slice(0, 2).toUpperCase();
              const isClean =
                creator.contentStatus === "APPROVED_TO_PUBLISH" ||
                creator.contentStatus === "OVERRIDDEN_APPROVED";
              return (
                <div key={creator.handle} className="card-elevated row-between">
                  <div className="row-wrap" style={{ gap: "0.75rem" }}>
                    <span className="avatar-circle" aria-hidden="true">
                      {initials}
                    </span>
                    <div className="stack-xs">
                      <strong className="text-sm">{creator.handle}</strong>
                      <span className="text-xs muted">
                        Skor {creator.complianceScore ?? "-"}/100 · Retur {creator.returnRatePct}%
                      </span>
                    </div>
                  </div>
                  <div className="row-wrap">
                    <div className="stack-xs" style={{ textAlign: "end" }}>
                      <strong className="mono text-sm">{formatRp(creator.netPayoutIdr)}</strong>
                      <span className={`chip ${isClean ? "chip-safe" : "chip-warn"}`}>
                        {isClean ? "Lolos Klip" : "Perlu Revisi"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => jumpToCreator(creator.handle)}
                    >
                      Tinjau
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Priority AI Risks & Action Recommendations */}
      <div className="card scroll-reveal stack-md">
        <div className="row-between">
          <h2>Sorotan Risiko &amp; Rekomendasi Prioritas</h2>
          <span className="chip mono">{summary.topRisks.length} temuan</span>
        </div>
        <div className="grid-3">
          {summary.topRisks.slice(0, 3).map((risk, idx) => {
            const targetSection: WorkspaceSection =
              risk.targetRoute === "compliance"
                ? "clips"
                : risk.targetRoute === "payouts"
                  ? "finance"
                  : risk.targetRoute === "approvals"
                    ? "approvals"
                    : "governance";
            return (
              <div key={`${risk.title}-${idx}`} className="card-elevated stack-sm" style={{ justifyContent: "space-between" }}>
                <div className="stack-xs">
                  <span
                    className={`chip ${
                      risk.severity === "CRITICAL"
                        ? "chip-crit"
                        : risk.severity === "WARNING"
                          ? "chip-warn"
                          : "chip-safe"
                    }`}
                  >
                    {risk.severity === "CRITICAL"
                      ? "Prioritas Tinggi"
                      : risk.severity === "WARNING"
                        ? "Perlu Perhatian"
                        : "Informasi"}
                  </span>
                  <h3>{risk.title}</h3>
                  <p className="text-xs muted">{risk.detail}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigate(targetSection)}
                >
                  Tindak Lanjuti
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

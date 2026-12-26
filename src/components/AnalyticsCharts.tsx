"use client";

import { useState } from "react";
import type { SubmissionRecord } from "@/db/types";
import { formatRp, formatRpCompact, type SerializedPayoutBatch } from "./types";

interface CommissionChartProps {
  readonly batches: readonly SerializedPayoutBatch[];
  readonly submissions: readonly SubmissionRecord[];
  readonly onSelectCreator: (handle: string) => void;
}

export function CommissionAnalyticsChart({
  batches,
  submissions,
  onSelectCreator,
}: CommissionChartProps) {
  const [mode, setMode] = useState<"finance" | "compliance">("finance");
  const [activeIndex, setActiveIndex] = useState(0);

  if (mode === "compliance") {
    const items = submissions.slice(0, 5);
    const active = items[activeIndex] ?? items[0];
    return (
      <div className="card stack-md" style={{ height: "100%" }}>
        <div className="row-between">
          <div className="stack-xs">
            <h2>Analitik Skor Kepatuhan Kreator</h2>
            <span className="text-xs muted">
              Perbandingan skor audit pra-tayang terhadap ambang lulus otomatis (90/100)
            </span>
          </div>
          <div className="segmented-group" role="group" aria-label="Pilih mode grafik">
            <button
              type="button"
              className="filter-pill"
              aria-pressed={false}
              onClick={() => {
                setMode("finance");
                setActiveIndex(0);
              }}
            >
              Komisi vs Retur
            </button>
            <button
              type="button"
              className="filter-pill"
              aria-pressed={true}
              onClick={() => setMode("compliance")}
            >
              Skor Kepatuhan
            </button>
          </div>
        </div>

        <svg
          viewBox="0 0 560 215"
          className="chart-svg"
          role="img"
          aria-label="Grafik batang skor kepatuhan per kreator"
        >
          {/* Horizontal grid lines */}
          {[0, 25, 50, 75, 100].map((v) => {
            const y = 175 - (v / 100) * 145;
            return (
              <g key={v}>
                <line x1="42" y1={y} x2="544" y2={y} stroke="var(--chart-grid)" strokeWidth="1" />
                <text x="34" y={y + 4} textAnchor="end" fill="var(--ink-muted)" fontSize="11">
                  {v}
                </text>
              </g>
            );
          })}
          {/* Threshold dashed line at 90 */}
          <line
            x1="42"
            y1={175 - 0.9 * 145}
            x2="544"
            y2={175 - 0.9 * 145}
            stroke="var(--chart-emerald)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {items.map((sub, i) => {
            const score = sub.complianceScore ?? 0;
            const barW = 46;
            const step = 490 / Math.max(1, items.length);
            const x = 56 + i * step + (step - barW) / 2;
            const barH = Math.max(6, (score / 100) * 145);
            const y = 175 - barH;
            const fill =
              score >= 90
                ? "var(--chart-emerald)"
                : score >= 70
                  ? "var(--chart-amber)"
                  : "var(--chart-coral)";

            return (
              <g
                key={sub.id}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => onSelectCreator(sub.creatorHandle)}
                style={{ cursor: "pointer" }}
              >
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="6"
                  fill={fill}
                  opacity={activeIndex === i ? 1 : 0.78}
                />
                <text
                  x={x + barW / 2}
                  y={y - 6}
                  textAnchor="middle"
                  fill="var(--ink-primary)"
                  fontSize="11"
                  fontWeight="600"
                >
                  {score}
                </text>
                <text
                  x={x + barW / 2}
                  y="198"
                  textAnchor="middle"
                  fill="var(--ink-muted)"
                  fontSize="11"
                >
                  {sub.creatorHandle.replace("@", "")}
                </text>
              </g>
            );
          })}
        </svg>

        {active && (
          <div className="card-elevated row-between">
            <div className="stack-xs">
              <span className="text-xs muted">Fokus Kreator Terpilih</span>
              <strong className="mono text-sm">
                {active.creatorHandle} · Skor {active.complianceScore ?? 0}/100 · {active.violations.length} temuan
              </strong>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSelectCreator(active.creatorHandle)}
            >
              Buka Audit Video
            </button>
          </div>
        )}
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...batches.map((b) =>
      Math.max(
        Number(b.netPayoutIdr),
        Number(b.preventedLeakageIdr) + (b.status === "HELD_ANOMALY" ? Number(b.netPayoutIdr) : 0),
      ),
    ),
  );
  const activeBatch = batches[activeIndex] ?? batches[0];

  // Smooth trend polyline points across net payouts
  const step = 480 / Math.max(1, batches.length);
  const trendPoints = batches
    .map((b, i) => {
      const cx = 60 + i * step + step / 2;
      const cy = 175 - (Number(b.netPayoutIdr) / maxVal) * 135;
      return `${cx},${cy}`;
    })
    .join(" ");

  return (
    <div className="card stack-md" style={{ height: "100%" }}>
      <div className="row-between">
        <div className="stack-xs">
          <h2>Analitik Komisi Bersih vs Proteksi Kebocoran</h2>
          <span className="text-xs muted">
            Data deterministik BigInt per kreator (klik batang untuk membuka detail kreator)
          </span>
        </div>
        <div className="segmented-group" role="group" aria-label="Pilih mode grafik">
          <button
            type="button"
            className="filter-pill"
            aria-pressed={true}
            onClick={() => setMode("finance")}
          >
            Komisi vs Retur
          </button>
          <button
            type="button"
            className="filter-pill"
            aria-pressed={false}
            onClick={() => {
              setMode("compliance");
              setActiveIndex(0);
            }}
          >
            Skor Kepatuhan
          </button>
        </div>
      </div>

      <div className="row-wrap text-xs muted">
        <span className="row-wrap" style={{ gap: "0.35rem" }}>
          <span className="status-dot is-live" /> Net Payout Bersih
        </span>
        <span className="row-wrap" style={{ gap: "0.35rem" }}>
          <span className="status-dot is-warn" /> Potongan Retur &amp; Escrow Ditahan
        </span>
      </div>

      <svg
        viewBox="0 0 560 218"
        className="chart-svg"
        role="img"
        aria-label="Grafik perbandingan net payout dan kebocoran dana dicegah per kreator"
      >
        {[0, 0.33, 0.66, 1].map((ratio) => {
          const y = 175 - ratio * 135;
          const label = formatRpCompact(Math.round(maxVal * ratio));
          return (
            <g key={ratio}>
              <line x1="58" y1={y} x2="544" y2={y} stroke="var(--chart-grid)" strokeWidth="1" />
              <text x="52" y={y + 4} textAnchor="end" fill="var(--ink-muted)" fontSize="10">
                {label}
              </text>
            </g>
          );
        })}

        {batches.map((b, i) => {
          const net = Number(b.netPayoutIdr);
          const protectedAmt =
            Number(b.preventedLeakageIdr) + (b.status === "HELD_ANOMALY" ? net : 0);
          const groupCenter = 60 + i * step + step / 2;
          const netH = Math.max(6, (net / maxVal) * 135);
          const protH = Math.max(6, (protectedAmt / maxVal) * 135);

          return (
            <g
              key={b.id}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => onSelectCreator(b.creatorHandle)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x={groupCenter - 28}
                y={175 - netH}
                width="24"
                height={netH}
                rx="5"
                fill="var(--chart-emerald)"
                opacity={activeIndex === i ? 1 : 0.78}
              />
              <rect
                x={groupCenter + 2}
                y={175 - protH}
                width="24"
                height={protH}
                rx="5"
                fill={b.status === "HELD_ANOMALY" ? "var(--chart-coral)" : "var(--chart-amber)"}
                opacity={activeIndex === i ? 1 : 0.8}
              />
              <text
                x={groupCenter}
                y="198"
                textAnchor="middle"
                fill="var(--ink-muted)"
                fontSize="11"
              >
                {b.creatorHandle.replace("@", "")}
              </text>
            </g>
          );
        })}

        {batches.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--chart-emerald)"
            strokeWidth="2"
            strokeDasharray="3 3"
            points={trendPoints}
            opacity="0.7"
          />
        )}
      </svg>

      {activeBatch && (
        <div className="card-elevated row-between">
          <div className="stack-xs">
            <span className="text-xs muted">Sorotan Kreator ({activeBatch.creatorTier})</span>
            <strong className="mono text-sm">
              {activeBatch.creatorHandle}: Net {formatRp(activeBatch.netPayoutIdr)} · Retur{" "}
              {activeBatch.orderStats.returnRatePct}% ({activeBatch.orderStats.returnedCount} order)
            </strong>
          </div>
          <span
            className={`chip ${
              activeBatch.status === "AUTO_QUEUE_READY" || activeBatch.status === "SETTLED"
                ? "chip-safe"
                : activeBatch.status === "HELD_ANOMALY"
                  ? "chip-crit"
                  : "chip-hitl"
            }`}
          >
            {activeBatch.status}
          </span>
        </div>
      )}
    </div>
  );
}

interface ComplianceMatrixCardProps {
  readonly submissions: readonly SubmissionRecord[];
  readonly avgScore: number;
  readonly onSelectSubmission: (submissionId: string) => void;
}

export function ComplianceGaugeAndMatrix({
  submissions,
  avgScore,
  onSelectSubmission,
}: ComplianceMatrixCardProps) {
  const passed = submissions.filter(
    (s) => s.status === "APPROVED_TO_PUBLISH" || s.status === "OVERRIDDEN_APPROVED",
  ).length;
  const total = Math.max(1, submissions.length);
  const passPct = Math.round((passed / total) * 100);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (passPct / 100) * circumference;

  return (
    <div className="card stack-md" style={{ height: "100%" }}>
      <div className="row-between">
        <div className="stack-xs">
          <h2>Matriks Kepatuhan Kreator</h2>
          <span className="text-xs muted">Status pra-tayang Fase A &amp; intensitas risiko</span>
        </div>
        <span className="chip mono">{passed}/{submissions.length} Lulus</span>
      </div>

      {/* Radial Compliance Gauge */}
      <div className="card-elevated row-between" style={{ gap: "1rem" }}>
        <svg
          width="112"
          height="112"
          viewBox="0 0 112 112"
          role="img"
          aria-label={`Tingkat kelulusan konten ${passPct} persen`}
        >
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="var(--chart-grid)"
            strokeWidth="10"
          />
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="var(--chart-emerald)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 56 56)"
          />
          <text
            x="56"
            y="53"
            textAnchor="middle"
            fill="var(--ink-primary)"
            fontSize="20"
            fontWeight="700"
          >
            {passPct}%
          </text>
          <text x="56" y="70" textAnchor="middle" fill="var(--ink-muted)" fontSize="10">
            Lolos Fase A
          </text>
        </svg>

        <div className="stack-sm" style={{ flex: "1 1 140px" }}>
          <div className="row-between text-sm">
            <span className="muted">Rata-Rata Skor</span>
            <strong className="mono">{avgScore} / 100</strong>
          </div>
          <div className="row-between text-sm">
            <span className="muted">Lolos Otomatis</span>
            <strong className="mono" style={{ color: "var(--safe-fg)" }}>
              {passed} draf
            </strong>
          </div>
          <div className="row-between text-sm">
            <span className="muted">Butuh Tinjauan HITL</span>
            <strong className="mono" style={{ color: "var(--hitl-fg)" }}>
              {submissions.length - passed} draf
            </strong>
          </div>
        </div>
      </div>

      {/* Activity Intensity Heatmap Grid (Muzli-inspired, 100% real creator data) */}
      <div className="stack-xs">
        <span className="text-xs muted">Klik kartu kreator untuk inspeksi detik pelanggaran</span>
        <div className="heatmap-grid">
          {submissions.slice(0, 5).map((sub) => {
            const score = sub.complianceScore ?? 0;
            const levelClass =
              score >= 90 ? "level-safe" : score >= 70 ? "level-hitl" : "level-crit";
            return (
              <button
                key={sub.id}
                type="button"
                className={`heatmap-cell ${levelClass}`}
                onClick={() => onSelectSubmission(sub.id)}
              >
                <span className="mono text-xs" style={{ fontWeight: 700 }}>
                  {score}
                </span>
                <span
                  className="text-xs"
                  style={{
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "100%",
                  }}
                >
                  {sub.creatorHandle.replace("@", "")}
                </span>
                <span className="text-xs muted">v{sub.version}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

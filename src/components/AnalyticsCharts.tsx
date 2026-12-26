"use client";

import { useState } from "react";
import type { SubmissionRecord } from "@/db/types";
import { formatRp, formatRpCompact, type SerializedPayoutBatch } from "./types";

/**
 * Twisty-inspired Dot-on-Stem Tracker for Clipper & Creator Income / Commission Overview
 */
export function IncomeStemChart({
  batches,
  title = "Pelacak Komisi Kreator",
  subtitle = "Pantau perbandingan komisi bersih setiap kreator aktif pada periode berjalan",
  highlightHandle,
  onSelectCreator,
}: {
  readonly batches: readonly SerializedPayoutBatch[];
  readonly title?: string;
  readonly subtitle?: string;
  readonly highlightHandle?: string;
  readonly onSelectCreator?: (handle: string) => void;
}) {
  const defaultIdx = highlightHandle
    ? Math.max(
        0,
        batches.findIndex(
          (b) => b.creatorHandle.toLowerCase() === highlightHandle.toLowerCase(),
        ),
      )
    : 0;
  const [selectedIdx, setSelectedIdx] = useState(defaultIdx);

  const items = batches.slice(0, 5);
  const maxNet = Math.max(1, ...items.map((b) => Number(b.netPayoutIdr)));
  const active = items[selectedIdx] ?? items[0];

  return (
    <div className="card card-interactive scroll-reveal stack-md" style={{ justifyContent: "space-between" }}>
      <div className="row-between">
        <div className="stack-xs">
          <h2>{title}</h2>
          <p className="text-xs muted">{subtitle}</p>
        </div>
        <span className="chip mono">Periode 2026-12</span>
      </div>

      <svg
        viewBox="0 0 540 210"
        className="chart-svg"
        role="img"
        aria-label="Grafik titik dan batang komisi per kreator"
      >
        {items.map((item, idx) => {
          const val = Number(item.netPayoutIdr);
          const step = 460 / Math.max(1, items.length);
          const cx = 40 + idx * step + step / 2;
          const stemH = Math.max(24, (val / maxNet) * 112);
          const dotY = 158 - stemH;
          const isSelected = idx === selectedIdx;

          return (
            <g
              key={item.id}
              onClick={() => {
                setSelectedIdx(idx);
                onSelectCreator?.(item.creatorHandle);
              }}
              onMouseEnter={() => setSelectedIdx(idx)}
              style={{ cursor: "pointer" }}
            >
              {isSelected && (
                <rect
                  x={cx - 28}
                  y={dotY - 12}
                  width="56"
                  height={176 - (dotY - 12)}
                  rx="28"
                  fill="var(--bg-elevated)"
                  stroke="var(--border-subtle)"
                />
              )}

              <line
                x1={cx}
                y1={dotY + 6}
                x2={cx}
                y2="160"
                stroke={isSelected ? "var(--chart-primary)" : "var(--border-control)"}
                strokeWidth={isSelected ? "2.4" : "1.5"}
                strokeLinecap="round"
              />

              <circle
                cx={cx}
                cy={dotY}
                r={isSelected ? "6.5" : "5"}
                fill={isSelected ? "var(--chart-primary)" : "var(--chart-secondary)"}
              />

              {isSelected && (
                <g>
                  <rect
                    x={Math.min(416, Math.max(8, cx - 58))}
                    y={Math.max(4, dotY - 36)}
                    width="116"
                    height="24"
                    rx="12"
                    fill="var(--brand-fill)"
                  />
                  <text
                    x={Math.min(474, Math.max(66, cx))}
                    y={Math.max(20, dotY - 20)}
                    textAnchor="middle"
                    fill="var(--on-brand-fill)"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {formatRpCompact(val)}
                  </text>
                </g>
              )}

              <circle
                cx={cx}
                cy="182"
                r="15"
                fill={isSelected ? "var(--brand-fill)" : "var(--bg-elevated)"}
                stroke="var(--border-subtle)"
              />
              <text
                x={cx}
                y="186"
                textAnchor="middle"
                fill={isSelected ? "var(--on-brand-fill)" : "var(--ink-secondary)"}
                fontSize="10"
                fontWeight="700"
              >
                {item.creatorInitials}
              </text>
            </g>
          );
        })}
      </svg>

      {active && (
        <div className="row-between">
          <div className="stack-xs">
            <span className="kpi-value">{formatRp(active.netPayoutIdr)}</span>
            <span className="text-xs muted">
              {active.creatorHandle} · {active.orderStats.validCompletedCount} order valid (
              {active.orderStats.returnRatePct}% retur)
            </span>
          </div>
          <span
            className={`chip ${
              active.status === "AUTO_QUEUE_READY" || active.status === "SETTLED"
                ? "chip-safe"
                : active.status === "HELD_ANOMALY"
                  ? "chip-crit"
                  : "chip-warn"
            }`}
          >
            {active.status === "AUTO_QUEUE_READY"
              ? "Siap Dicairkan"
              : active.status === "SETTLED"
                ? "Sudah Dibayar"
                : active.status === "HELD_ANOMALY"
                  ? "Perlu Verifikasi"
                  : "Menunggu Persetujuan"}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Fitonist-inspired Smooth Dual-Curve SVG Wave Chart (Revenue / Net Commission vs Protected Leakage)
 */
export function RevenueWaveChart({
  batches,
  totalNetIdr,
  totalProtectedIdr,
  onSelectCreator,
}: {
  readonly batches: readonly SerializedPayoutBatch[];
  readonly totalNetIdr: string;
  readonly totalProtectedIdr: string;
  readonly onSelectCreator?: (handle: string) => void;
}) {
  const [focusIdx, setFocusIdx] = useState(1);
  const items = batches.slice(0, 4);
  const safeFocus = Math.min(focusIdx, Math.max(0, items.length - 1));
  const maxVal = Math.max(
    1,
    ...items.map((b) =>
      Math.max(
        Number(b.netPayoutIdr),
        Number(b.preventedLeakageIdr) + (b.status === "HELD_ANOMALY" ? Number(b.netPayoutIdr) : 0),
      ),
    ),
  );

  const coordsNet = items.map((b, i) => {
    const x = 58 + (i * 450) / Math.max(1, items.length - 1);
    const y = 162 - (Number(b.netPayoutIdr) / maxVal) * 110;
    return { x, y, val: Number(b.netPayoutIdr), handle: b.creatorHandle };
  });

  const coordsProt = items.map((b, i) => {
    const prot =
      Number(b.preventedLeakageIdr) + (b.status === "HELD_ANOMALY" ? Number(b.netPayoutIdr) : 0);
    const x = 58 + (i * 450) / Math.max(1, items.length - 1);
    const y = 162 - (prot / maxVal) * 110;
    return { x, y, val: prot };
  });

  function buildSmoothPath(pts: readonly { x: number; y: number }[]): string {
    if (pts.length === 0) return "";
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  }

  const netLine = buildSmoothPath(coordsNet);
  const protLine = buildSmoothPath(coordsProt);
  const areaFill =
    coordsNet.length > 1
      ? `${netLine} L ${coordsNet[coordsNet.length - 1].x} 170 L ${coordsNet[0].x} 170 Z`
      : "";

  const activeNet = coordsNet[safeFocus];
  const activeProt = coordsProt[safeFocus];

  return (
    <div className="card card-interactive scroll-reveal stack-md" style={{ justifyContent: "space-between" }}>
      <div className="row-between">
        <div className="stack-xs">
          <h2>Arus Komisi &amp; Perlindungan Kas</h2>
          <p className="text-xs muted">
            Perbandingan komisi bersih terverifikasi terhadap potensi kebocoran yang ditahan
          </p>
        </div>
        <div className="row-wrap text-xs muted">
          <span className="row-wrap" style={{ gap: "0.35rem" }}>
            <span className="status-dot is-live" /> Komisi Bersih
          </span>
          <span className="row-wrap" style={{ gap: "0.35rem" }}>
            <span className="status-dot is-warn" /> Kas Terlindungi
          </span>
        </div>
      </div>

      <div className="row-wrap" style={{ gap: "1.75rem" }}>
        <div className="stack-xs">
          <span className="kpi-value">{formatRp(totalNetIdr)}</span>
          <span className="text-xs muted">Total komisi bersih periode ini</span>
        </div>
        <div className="stack-xs">
          <span className="kpi-value" style={{ color: "var(--safe-fg)" }}>
            {formatRp(totalProtectedIdr)}
          </span>
          <span className="text-xs muted">Potensi kebocoran dana dicegah</span>
        </div>
      </div>

      <svg
        viewBox="0 0 540 205"
        className="chart-svg"
        role="img"
        aria-label="Grafik gelombang komisi bersih dan dana terlindungi per kreator"
      >
        <defs>
          <linearGradient id="afiliopsNetGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((r) => {
          const y = 162 - r * 110;
          return (
            <g key={r}>
              <line x1="50" y1={y} x2="520" y2={y} stroke="var(--chart-grid)" strokeWidth="1" />
              <text x="44" y={y + 4} textAnchor="end" fill="var(--ink-muted)" fontSize="10">
                {formatRpCompact(Math.round(maxVal * r))}
              </text>
            </g>
          );
        })}

        {areaFill && <path d={areaFill} fill="url(#afiliopsNetGrad)" />}
        {protLine && (
          <path
            d={protLine}
            fill="none"
            stroke="var(--chart-amber)"
            strokeWidth="2.2"
            strokeDasharray="5 4"
          />
        )}
        {netLine && (
          <path d={netLine} fill="none" stroke="var(--chart-primary)" strokeWidth="2.8" />
        )}

        {activeNet && (
          <g>
            <line
              x1={activeNet.x}
              y1="30"
              x2={activeNet.x}
              y2="170"
              stroke="var(--border-control)"
              strokeDasharray="3 3"
            />
            <rect
              x={Math.min(390, Math.max(52, activeNet.x - 66))}
              y="8"
              width="132"
              height="24"
              rx="12"
              fill="var(--brand-fill)"
            />
            <text
              x={Math.min(456, Math.max(118, activeNet.x))}
              y="24"
              textAnchor="middle"
              fill="var(--on-brand-fill)"
              fontSize="10.5"
              fontWeight="700"
            >
              {activeNet.handle}: {formatRpCompact(activeNet.val)}
            </text>
          </g>
        )}

        {coordsNet.map((pt, i) => (
          <g
            key={pt.handle}
            onMouseEnter={() => setFocusIdx(i)}
            onClick={() => {
              setFocusIdx(i);
              onSelectCreator?.(pt.handle);
            }}
            style={{ cursor: "pointer" }}
          >
            <circle
              cx={pt.x}
              cy={pt.y}
              r={i === safeFocus ? "6" : "4"}
              fill="var(--bg-surface)"
              stroke="var(--chart-primary)"
              strokeWidth="2.5"
            />
            {coordsProt[i] && (
              <circle
                cx={coordsProt[i].x}
                cy={coordsProt[i].y}
                r={i === safeFocus ? "5" : "3.5"}
                fill="var(--chart-amber)"
              />
            )}
            <text x={pt.x} y="192" textAnchor="middle" fill="var(--ink-muted)" fontSize="11">
              {pt.handle.replace("@", "")}
            </text>
          </g>
        ))}
      </svg>

      {activeNet && activeProt && (
        <div className="row-between text-xs muted">
          <span>
            Sorotan: <strong className="text-secondary mono">{activeNet.handle}</strong>
          </span>
          <span className="mono">
            Komisi {formatRp(activeNet.val)} · Terlindungi {formatRp(activeProt.val)}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Twisty-inspired Proposal / Clip Submission Progress Tick-Bar Widget
 */
export function ClipProgressTickCard({
  submissions,
  title = "Progres Review Klip",
}: {
  readonly submissions: readonly SubmissionRecord[];
  readonly title?: string;
}) {
  const total = submissions.length;
  const approved = submissions.filter(
    (s) => s.status === "APPROVED_TO_PUBLISH" || s.status === "OVERRIDDEN_APPROVED",
  ).length;
  const needsAction = total - approved;

  const renderTicks = (filledRatio: number, tone: "ink" | "safe" | "warn") => {
    const count = 14;
    const filled = Math.round(filledRatio * count);
    return (
      <div className="tick-bars" aria-hidden="true">
        {Array.from({ length: count }).map((_, idx) => (
          <span
            key={idx}
            className={`tick-bar ${idx < filled ? `is-filled-${tone}` : ""}`}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="card card-interactive scroll-reveal stack-md">
      <div className="row-between">
        <h2>{title}</h2>
        <span className="chip mono">Desember 2026</span>
      </div>
      <div className="tick-meter-grid">
        <div className="tick-col">
          <span className="text-xs muted">Klip Masuk</span>
          <span className="kpi-value">{total}</span>
          {renderTicks(1, "ink")}
        </div>
        <div className="tick-col">
          <span className="text-xs muted">Lolos Tayang</span>
          <span className="kpi-value" style={{ color: "var(--safe-fg)" }}>
            {approved}
          </span>
          {renderTicks(total > 0 ? approved / total : 0, "safe")}
        </div>
        <div className="tick-col">
          <span className="text-xs muted">Perlu Revisi</span>
          <span className="kpi-value" style={{ color: "var(--warn-fg)" }}>
            {needsAction}
          </span>
          {renderTicks(total > 0 ? needsAction / total : 0, "warn")}
        </div>
      </div>
    </div>
  );
}

/**
 * Fintech-Light inspired Triple Circular KPI Ring Snapshot
 */
export function TripleRingSnapshot({
  clipPassPct,
  validOrderPct,
  cashProtectionPct,
}: {
  readonly clipPassPct: number;
  readonly validOrderPct: number;
  readonly cashProtectionPct: number;
}) {
  const rings = [
    { label: "Kelulusan Klip", pct: clipPassPct, color: "var(--chart-primary)" },
    { label: "Order Valid", pct: validOrderPct, color: "var(--chart-secondary)" },
    { label: "Proteksi Kas", pct: cashProtectionPct, color: "var(--chart-amber)" },
  ];

  const r = 24;
  const c = 2 * Math.PI * r;

  return (
    <div className="card card-interactive scroll-reveal stack-md">
      <div className="row-between">
        <h2>Ringkasan Kesehatan Kampanye</h2>
        <span className="chip mono">Terverifikasi</span>
      </div>
      <div className="triple-ring-grid">
        {rings.map((item) => {
          const offset = c - (Math.min(100, Math.max(0, item.pct)) / 100) * c;
          return (
            <div key={item.label} className="ring-mini-card">
              <svg width="62" height="62" viewBox="0 0 62 62" role="img" aria-label={`${item.label} ${item.pct}%`}>
                <circle cx="31" cy="31" r={r} fill="none" stroke="var(--chart-grid)" strokeWidth="6" />
                <circle
                  cx="31"
                  cy="31"
                  r={r}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={offset}
                  transform="rotate(-90 31 31)"
                />
                <text
                  x="31"
                  y="35"
                  textAnchor="middle"
                  fill="var(--ink-primary)"
                  fontSize="12"
                  fontWeight="700"
                >
                  {item.pct}%
                </text>
              </svg>
              <span className="text-xs" style={{ fontWeight: 600 }}>
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Fitonist / DAO1 inspired Compact Campaign Schedule & Payout Cut-Off Calendar
 */
export function CampaignCalendarCard({
  totalEscrowIdr,
}: {
  readonly totalEscrowIdr: string;
}) {
  const days = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
  const cells = [
    { d: 14, kind: "normal" },
    { d: 15, kind: "normal" },
    { d: 16, kind: "active" },
    { d: 17, kind: "active" },
    { d: 18, kind: "active" },
    { d: 19, kind: "normal" },
    { d: 20, kind: "milestone" },
    { d: 21, kind: "normal" },
    { d: 22, kind: "normal" },
    { d: 23, kind: "normal" },
    { d: 24, kind: "normal" },
    { d: 25, kind: "normal" },
    { d: 26, kind: "active" },
    { d: 27, kind: "normal" },
    { d: 28, kind: "normal" },
    { d: 29, kind: "normal" },
    { d: 30, kind: "milestone" },
    { d: 31, kind: "milestone" },
    { d: 1, kind: "muted" },
    { d: 2, kind: "muted" },
    { d: 3, kind: "muted" },
  ];

  return (
    <div className="card card-interactive scroll-reveal stack-md" style={{ justifyContent: "space-between" }}>
      <div className="row-between">
        <h2>Jadwal Pencairan</h2>
        <span className="chip mono">Des 2026</span>
      </div>

      <div className="calendar-grid" role="grid" aria-label="Jadwal cut-off dan pencairan kampanye">
        {days.map((day) => (
          <div key={day} className="cal-day-head">
            {day}
          </div>
        ))}
        {cells.map((c, idx) => (
          <div
            key={`${c.d}-${idx}`}
            className={`cal-cell ${
              c.kind === "active"
                ? "is-active"
                : c.kind === "milestone"
                  ? "is-milestone"
                  : c.kind === "muted"
                    ? "is-muted"
                    : ""
            }`}
          >
            {c.d}
          </div>
        ))}
      </div>

      <div className="card-elevated row-between">
        <div className="stack-xs">
          <span className="text-xs muted">Dana Terproteksi Periode Ini</span>
          <strong className="mono" style={{ fontSize: "1.1rem", color: "var(--safe-fg)" }}>
            {formatRp(totalEscrowIdr)}
          </strong>
        </div>
        <span className="chip chip-warn">Cut-off 30 Des</span>
      </div>
    </div>
  );
}

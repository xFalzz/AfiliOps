"use client";

import type { CompanionStatusResponse } from "@/services/be-bridge";
import type { WorkspaceSection } from "@/lib/roles";
import { formatRpCompact } from "./types";

interface PipelineBannerProps {
  readonly totalSubmissions: number;
  readonly passedSubmissions: number;
  readonly pendingApprovals: number;
  readonly totalNetPayoutIdr: string;
  readonly totalProtectedIdr: string;
  readonly companion: CompanionStatusResponse | null;
  readonly allowApprovalsJump: boolean;
  readonly onNavigate: (section: WorkspaceSection) => void;
}

/**
 * 4-Stage End-to-End Campaign Pipeline Strip connecting Clipper Upload -> AI Review ->
 * Brand Approval & BE Local / Luna Studio -> Commission Settlement.
 */
export function PipelineBanner({
  totalSubmissions,
  passedSubmissions,
  pendingApprovals,
  totalNetPayoutIdr,
  totalProtectedIdr,
  companion,
  allowApprovalsJump,
  onNavigate,
}: PipelineBannerProps) {
  const beStatusText = companion?.available
    ? `${companion.engineName} Aktif`
    : "Handoff JSON Siap";

  const steps: readonly {
    readonly num: string;
    readonly title: string;
    readonly metric: string;
    readonly note: string;
    readonly target: WorkspaceSection;
  }[] = [
    {
      num: "01",
      title: "Pengajuan Klip",
      metric: `${totalSubmissions} draf masuk`,
      note: "Clipper & afiliator unggah video pendek",
      target: "clips",
    },
    {
      num: "02",
      title: "Review Otomatis AI",
      metric: `${passedSubmissions}/${totalSubmissions} lolos`,
      note: "Cek klaim produk, brief wajib & detik revisi",
      target: "clips",
    },
    {
      num: "03",
      title: "Persetujuan & BE Local",
      metric: `${pendingApprovals} tinjauan · ${beStatusText}`,
      note: "Keputusan brand & panduan edit Luna Studio",
      target: allowApprovalsJump ? "approvals" : "clips",
    },
    {
      num: "04",
      title: "Komisi & Proteksi Kas",
      metric: `${formatRpCompact(totalNetPayoutIdr)} bersih`,
      note: `${formatRpCompact(totalProtectedIdr)} dicegah dari retur`,
      target: "finance",
    },
  ];

  return (
    <div className="pipeline-grid scroll-reveal" role="region" aria-label="Alur end-to-end kampanye">
      {steps.map((s) => (
        <button
          key={s.num}
          type="button"
          className="pipeline-step"
          onClick={() => onNavigate(s.target)}
        >
          <div className="row-between" style={{ width: "100%" }}>
            <span className="pipeline-num">TAHAP {s.num}</span>
            <span className="text-xs muted">{s.title}</span>
          </div>
          <strong className="mono text-sm" style={{ fontSize: "0.95rem" }}>
            {s.metric}
          </strong>
          <span className="text-xs muted">{s.note}</span>
        </button>
      ))}
    </div>
  );
}

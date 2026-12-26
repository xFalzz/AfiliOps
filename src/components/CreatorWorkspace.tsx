"use client";

import { useState } from "react";
import type { ApprovalRequestRecord, SubmissionRecord } from "@/db/types";
import type { WorkspaceSection } from "@/lib/roles";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import { ClipProgressTickCard, IncomeStemChart } from "./AnalyticsCharts";
import { PipelineBanner } from "./PipelineBanner";
import { formatRp, type SerializedPayoutBatch } from "./types";

interface CreatorWorkspaceProps {
  readonly section: "overview" | "finance";
  readonly campaignName: string;
  readonly submissions: readonly SubmissionRecord[];
  readonly batches: readonly SerializedPayoutBatch[];
  readonly approvals: readonly ApprovalRequestRecord[];
  readonly companion: CompanionStatusResponse | null;
  readonly activeCreatorHandle: string;
  readonly onChangeCreatorHandle: (handle: string) => void;
  readonly onNavigate: (section: WorkspaceSection, submissionId?: string) => void;
}

function friendlySubmissionStatus(status: SubmissionRecord["status"]): {
  label: string;
  cls: string;
} {
  if (status === "APPROVED_TO_PUBLISH" || status === "OVERRIDDEN_APPROVED") {
    return { label: "Lolos Tayang", cls: "chip-safe" };
  }
  if (status === "REVISION_REQUESTED" || status === "WAITING_HUMAN_APPROVAL") {
    return { label: "Perlu Revisi Ringan", cls: "chip-warn" };
  }
  return { label: "Sedang Ditinjau", cls: "" };
}

function friendlyPayoutStatus(status: SerializedPayoutBatch["status"]): {
  label: string;
  cls: string;
} {
  if (status === "SETTLED") return { label: "Sudah Dicairkan", cls: "chip-safe" };
  if (status === "AUTO_QUEUE_READY") return { label: "Siap Dicairkan", cls: "chip-safe" };
  if (status === "WAITING_HUMAN_APPROVAL") return { label: "Diproses Brand", cls: "chip-warn" };
  return { label: "Menunggu Verifikasi", cls: "chip-crit" };
}

export function CreatorWorkspace({
  section,
  campaignName,
  submissions,
  batches,
  approvals,
  companion,
  activeCreatorHandle,
  onChangeCreatorHandle,
  onNavigate,
}: CreatorWorkspaceProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const uniqueHandles = Array.from(
    new Set([
      ...submissions.map((s) => s.creatorHandle),
      ...batches.map((b) => b.creatorHandle),
    ]),
  );

  const mySubmissions = submissions.filter(
    (s) => s.creatorHandle.toLowerCase() === activeCreatorHandle.toLowerCase(),
  );
  const myBatch = batches.find(
    (b) => b.creatorHandle.toLowerCase() === activeCreatorHandle.toLowerCase(),
  );

  const myLatestSub = mySubmissions[0] ?? submissions[0];
  const displayName = activeCreatorHandle.replace("@", "").split(".")[0] || "Kreator";
  const capName = displayName.charAt(0).toUpperCase() + displayName.slice(1);

  if (section === "finance") {
    return (
      <section className="stack-lg" aria-labelledby="creator-wallet-heading">
        <div className="row-between">
          <div className="stack-xs">
            <h1 id="creator-wallet-heading">Dompet &amp; Komisi Saya</h1>
            <p className="text-sm muted">
              Rincian transparan fee konten, komisi pesanan selesai, potongan retur, dan bukti slip penghasilan untuk{" "}
              <strong className="text-secondary">{activeCreatorHandle}</strong>.
            </p>
          </div>
          <div className="row-wrap">
            <label htmlFor="creator-wallet-select" className="sr-only">
              Pilih akun kreator
            </label>
            <select
              id="creator-wallet-select"
              className="select"
              style={{ width: "auto" }}
              value={activeCreatorHandle}
              onChange={(e) => onChangeCreatorHandle(e.target.value)}
            >
              {uniqueHandles.map((h) => (
                <option key={h} value={h}>
                  Akun: {h}
                </option>
              ))}
            </select>
            {myBatch && (
              <a
                href={`/api/payout-batches/${myBatch.id}/slip`}
                className="btn btn-primary"
                download={`slip-komisi-${myBatch.creatorHandle.replace("@", "")}.csv`}
              >
                Unduh Slip Penghasilan
              </a>
            )}
          </div>
        </div>

        {!myBatch ? (
          <div className="empty-state">
            <h2>Belum ada pencatatan komisi untuk {activeCreatorHandle}</h2>
            <p className="text-sm muted">
              Komisi akan muncul otomatis begitu klip Anda lolos tayang dan menghasilkan transaksi valid.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate("clips", myLatestSub?.id)}
            >
              Lihat Klip &amp; Pengajuan
            </button>
          </div>
        ) : (
          <>
            <div className="grid-4">
              <div className="kpi-card">
                <span className="text-xs muted">Estimasi Komisi Bersih</span>
                <span className="kpi-value" style={{ color: "var(--safe-fg)" }}>
                  {formatRp(myBatch.netPayoutIdr)}
                </span>
                <span className={`chip ${friendlyPayoutStatus(myBatch.status).cls}`}>
                  {friendlyPayoutStatus(myBatch.status).label}
                </span>
              </div>
              <div className="kpi-card">
                <span className="text-xs muted">Fee Konten Tetap</span>
                <span className="kpi-value">{formatRp(myBatch.baseFeeIdr)}</span>
                <span className="text-xs muted">{myBatch.creatorTier}</span>
              </div>
              <div className="kpi-card">
                <span className="text-xs muted">Komisi Penjualan Valid</span>
                <span className="kpi-value">{formatRp(myBatch.validCommissionIdr)}</span>
                <span className="text-xs muted">
                  {myBatch.orderStats.validCompletedCount} pesanan selesai
                </span>
              </div>
              <div className="kpi-card">
                <span className="text-xs muted">Potongan Retur / Batal</span>
                <span className="kpi-value" style={{ color: "var(--warn-fg)" }}>
                  -{formatRp(myBatch.returnDeductionIdr)}
                </span>
                <span className="text-xs muted">
                  {myBatch.orderStats.returnedCount} retur ({myBatch.orderStats.returnRatePct}%)
                </span>
              </div>
            </div>

            {myBatch.anomalies.length > 0 && (
              <div className="card stack-sm" style={{ borderColor: "var(--warn-border)" }}>
                <h2>Catatan Penahanan Sementara</h2>
                <p className="text-sm muted">
                  Pencairan komisi Anda saat ini tertahan sementara sampai poin berikut terselesaikan:
                </p>
                {myBatch.anomalies.map((a) => (
                  <div key={a.code} className="card-elevated row-between">
                    <span className="text-sm">{a.message}</span>
                    {a.code === "UNAPPROVED_PHASE_A" && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onNavigate("clips", myLatestSub?.id)}
                      >
                        Perbaiki Klip Sekarang
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <IncomeStemChart
              batches={batches}
              title="Posisi Penghasilan Anda di Kampanye Ini"
              subtitle={`Perbandingan komisi bersih periode ${myBatch.period} pada kampanye ${campaignName}`}
              highlightHandle={activeCreatorHandle}
            />
          </>
        )}
      </section>
    );
  }

  // Overview: Beranda Clipper & Afiliator (clean spacious creator home)
  const myStatus = myLatestSub ? friendlySubmissionStatus(myLatestSub.status) : null;
  const passedSubs = submissions.filter(
    (s) => s.status === "APPROVED_TO_PUBLISH" || s.status === "OVERRIDDEN_APPROVED",
  ).length;
  const pendingCount = approvals.filter((a) => a.status === "WAITING_HUMAN_APPROVAL").length;
  const totalNet = batches.reduce((s, b) => s + Number(b.netPayoutIdr), 0);
  const totalProt = batches.reduce(
    (s, b) =>
      s + Number(b.preventedLeakageIdr) + (b.status === "HELD_ANOMALY" ? Number(b.netPayoutIdr) : 0),
    0,
  );

  return (
    <section className="stack-lg" aria-labelledby="creator-home-heading">
      {/* Greeting & Quick Creator Switcher */}
      <div className="row-between">
        <div className="stack-xs">
          <h1 id="creator-home-heading">Halo, {capName}</h1>
          <p className="text-sm muted">
            Kampanye aktif: <strong className="text-secondary">{campaignName}</strong> · Cek status kelayakan klip dan estimasi komisi Anda secara langsung.
          </p>
        </div>
        <div className="row-wrap">
          <label htmlFor="creator-account-switch" className="sr-only">
            Ganti profil clipper atau afiliator
          </label>
          <select
            id="creator-account-switch"
            className="select"
            style={{ width: "auto" }}
            value={activeCreatorHandle}
            onChange={(e) => onChangeCreatorHandle(e.target.value)}
          >
            {uniqueHandles.map((h) => (
              <option key={h} value={h}>
                Profil: {h}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate("clips", myLatestSub?.id)}
          >
            Unggah Klip Baru
          </button>
        </div>
      </div>

      {/* End-to-End 4-Stage Pipeline */}
      <PipelineBanner
        totalSubmissions={submissions.length}
        passedSubmissions={passedSubs}
        pendingApprovals={pendingCount}
        totalNetPayoutIdr={String(totalNet)}
        totalProtectedIdr={String(totalProt)}
        companion={companion}
        allowApprovalsJump={false}
        onNavigate={onNavigate}
      />

      {/* Hero Split: Twisty-style Income Tracker (Left) + Your Recent Clips (Right) */}
      <div className="grid-hero">
        <IncomeStemChart
          batches={batches}
          title="Pelacak Penghasilan"
          subtitle="Pantau perubahan estimasi komisi bersih dan status pencairan setiap periode kampanye"
          highlightHandle={activeCreatorHandle}
        />

        <div className="card stack-md" style={{ justifyContent: "space-between" }}>
          <div className="row-between">
            <h2>Klip Terbaru Anda</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigate("clips", myLatestSub?.id)}
            >
              Semua Klip
            </button>
          </div>

          <div className="stack-sm">
            {mySubmissions.length === 0 ? (
              <div className="empty-state">
                <p className="text-sm muted">Belum ada klip video yang diajukan.</p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate("clips")}
                >
                  Ajukan Klip Pertama
                </button>
              </div>
            ) : (
              mySubmissions.map((sub) => {
                const st = friendlySubmissionStatus(sub.status);
                const isExpanded = expandedId === sub.id || mySubmissions.length === 1;
                return (
                  <div key={sub.id} className="card-elevated stack-sm">
                    <div className="row-between">
                      <div className="stack-xs">
                        <div className="row-wrap">
                          <strong className="text-sm">
                            Draf Video v{sub.version} ({sub.durationSec} dtk)
                          </strong>
                          <span className={`chip ${st.cls}`}>{st.label}</span>
                        </div>
                        <span className="text-xs muted">
                          Skor kelayakan: <strong className="mono">{sub.complianceScore ?? "-"} / 100</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setExpandedId(isExpanded ? null : sub.id)}
                      >
                        {isExpanded ? "Ringkas" : "Detail"}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="stack-sm">
                        <p className="text-xs muted">&ldquo;{sub.caption}&rdquo;</p>
                        {sub.violations.length > 0 ? (
                          <div className="stack-xs">
                            <span className="text-xs" style={{ fontWeight: 700, color: "var(--warn-fg)" }}>
                              Saran Perbaikan Cepat ({sub.violations.length} poin):
                            </span>
                            {sub.violations.map((v) => (
                              <div key={v.id} className="text-xs text-secondary">
                                <span className="mono" style={{ fontWeight: 600 }}>
                                  [{v.timestampLabel}]
                                </span>{" "}
                                Ganti dengan: &ldquo;{v.safeSubtitleReplacement}&rdquo;
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs" style={{ color: "var(--safe-fg)", fontWeight: 600 }}>
                            Seluruh poin brief &amp; aturan produk terpenuhi. Klip siap dipublikasikan!
                          </span>
                        )}
                        <div className="row-wrap">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => onNavigate("clips", sub.id)}
                          >
                            Buka Studio Klip
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onNavigate("finance")}
                          >
                            Cek Dompet Komisi
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {myStatus && (
            <div className="row-between text-xs muted">
              <span>Status aktif klip terakhir</span>
              <span className={`chip ${myStatus.cls}`}>{myStatus.label}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Submission Progress Tick Bars + Active Campaign Brief Card */}
      <div className="split-even">
        <ClipProgressTickCard
          submissions={submissions}
          title="Progres Klip Kampanye"
        />

        <div className="card stack-md" style={{ justifyContent: "space-between" }}>
          <div className="row-between">
            <h2>Panduan Singkat Brief Kampanye</h2>
            <span className="chip chip-safe">Aktif</span>
          </div>
          <div className="stack-sm text-sm text-secondary">
            <div className="card-elevated">
              <strong>1. Wajib sebut &amp; tampilkan produk:</strong> GlowSerum Niacinamide 5% di 3 detik pertama.
            </div>
            <div className="card-elevated">
              <strong>2. Wajib cantumkan voucher &amp; label:</strong> Kode promo <span className="mono">GLOW15</span> dan tanda <span className="mono">#ad</span> pada caption atau teks layar.
            </div>
            <div className="card-elevated">
              <strong>3. Hindari klaim berlebihan:</strong> Gunakan kalimat &ldquo;membantu mencerahkan tampilan kulit secara bertahap&rdquo;, hindari janji hasil instan permanen.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

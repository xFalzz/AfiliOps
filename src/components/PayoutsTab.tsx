"use client";

import { useState } from "react";
import type { AutonomyPolicy, PayoutStatus } from "@/db/types";
import {
  formatRp,
  type PayoutSummaryDto,
  type SerializedPayoutBatch,
  type WorkspaceTab,
} from "./types";

interface PayoutsTabProps {
  readonly campaignId: string;
  readonly policy: AutonomyPolicy;
  readonly batches: readonly SerializedPayoutBatch[];
  readonly summary: PayoutSummaryDto | null;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
  readonly onNavigate: (tab: WorkspaceTab) => void;
}

const STATUS_META: Record<PayoutStatus, { label: string; cls: string }> = {
  AUTO_QUEUE_READY: { label: "Siap Auto-Queue", cls: "status-safe" },
  WAITING_HUMAN_APPROVAL: { label: "Menunggu HITL", cls: "status-hitl" },
  HELD_ANOMALY: { label: "Ditahan Anomali", cls: "status-crit" },
  SETTLED: { label: "Dicairkan", cls: "status-safe" },
};

export function PayoutsTab({
  campaignId,
  policy,
  batches,
  summary,
  onDataMutated,
  onNavigate,
}: PayoutsTabProps) {
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);

  const filteredBatches = batches.filter((b) => {
    const matchesStatus = statusFilter === "ALL" || b.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      q.length === 0 ||
      b.creatorHandle.toLowerCase().includes(q) ||
      b.idempotencyKey.toLowerCase().includes(q) ||
      b.anomalies.some((a) => a.code.toLowerCase().includes(q));
    return matchesStatus && matchesQuery;
  });

  async function runSampleReconciliation() {
    setIsReconciling(true);
    setReconcileError(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/reconcile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useSample: true, period: "2026-12" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Rekonsiliasi CSV gagal.");
      await onDataMutated(
        `Rekonsiliasi deterministik selesai: ${data.summary.totalValidOrders} order valid, ${data.summary.totalDroppedOrders} retur/batal dibuang, ${data.summary.duplicateCount} duplikat dicegah.`,
      );
    } catch (err) {
      setReconcileError(err instanceof Error ? err.message : "Gagal memproses rekonsiliasi.");
    } finally {
      setIsReconciling(false);
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsReconciling(true);
    setReconcileError(null);
    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("period", "2026-12");
      const res = await fetch(`/api/campaigns/${campaignId}/reconcile`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "CSV Seller Center tidak valid.");
      await onDataMutated(
        `File CSV '${file.name}' berhasil direkonsiliasi secara deterministik.`,
      );
    } catch (err) {
      setReconcileError(err instanceof Error ? err.message : "Gagal membaca CSV.");
    } finally {
      setIsReconciling(false);
      e.target.value = "";
    }
  }

  return (
    <section className="stack-lg" aria-labelledby="payouts-heading">
      <div className="row-between">
        <div className="stack-sm">
          <h1 id="payouts-heading">Rekonsiliasi CSV & Escrow Komisi (Fase B)</h1>
          <p className="muted">
            Kalkulator BigInt murni tanpa aritmetika LLM. Ambang aktif: Auto-Queue maks{" "}
            <strong className="mono">{formatRp(policy.maxAutoQueuePayoutIdr)}</strong>, batas retur{" "}
            <strong className="mono">{policy.maxReturnRatePct}%</strong>.
          </p>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-brand"
            onClick={runSampleReconciliation}
            disabled={isReconciling}
          >
            {isReconciling ? "Memproses CSV..." : "Jalankan Rekonsiliasi 201 Order"}
          </button>
          <a
            href="/api/payout-batches/all/slip"
            className="btn"
            download="afiliops-slip-komisi-all.csv"
          >
            Unduh Semua Slip CSV
          </a>
        </div>
      </div>

      {/* Focal Leakage Prevented Banner */}
      {summary && (
        <div className="focal-banner" role="region" aria-label="Ringkasan kebocoran komisi yang dicegah">
          <div className="stack-sm">
            <span className="text-sm" style={{ fontWeight: 600, color: "var(--safe-fg)" }}>
              TOTAL KEBOCORAN KOMISI YANG DICEGAH
            </span>
            <div className="focal-amount">{formatRp(summary.totalPreventedLeakageIdr)}</div>
            <p className="text-sm">
              Terdiri dari <strong className="mono">{formatRp(summary.directReturnDeductionsIdr)}</strong>{" "}
              potongan retur/batal otomatis ditambah{" "}
              <strong className="mono">{formatRp(summary.heldEscrowIdr)}</strong> dana ditahan di escrow karena anomali &amp; konten Fase A belum lulus.
            </p>
          </div>
          <div className="surface-card stack-sm">
            <div className="row-between text-sm">
              <span className="muted">Total Order Diproses</span>
              <strong className="mono">{summary.totalOrders} order</strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Order Valid (COMPLETED)</span>
              <strong className="mono">{summary.totalValidOrders} order</strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Order Dibuang (Retur/Batal)</span>
              <strong className="mono">{summary.totalDroppedOrders} order</strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Total Net Payout Bersih</span>
              <strong className="mono">{formatRp(summary.totalNetPayoutIdr)}</strong>
            </div>
          </div>
        </div>
      )}

      {reconcileError && (
        <div className="alert-box alert-error" role="alert">
          <span>{reconcileError}</span>
        </div>
      )}

      {/* Upload Custom CSV + Search & Filter Toolbar */}
      <div className="surface-card stack-md">
        <div className="row-between">
          <div className="filter-bar" role="group" aria-label="Filter status payout">
            {[
              { id: "ALL", label: `Semua (${batches.length})` },
              { id: "AUTO_QUEUE_READY", label: "Siap Auto-Queue" },
              { id: "WAITING_HUMAN_APPROVAL", label: "Menunggu HITL" },
              { id: "HELD_ANOMALY", label: "Ditahan Anomali" },
              { id: "SETTLED", label: "Dicairkan" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className="filter-pill"
                aria-pressed={statusFilter === item.id}
                onClick={() => setStatusFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="row-wrap">
            <div className="field-group" style={{ minWidth: "200px" }}>
              <label htmlFor="payout-search" className="sr-only">
                Cari kreator atau kode anomali
              </label>
              <input
                id="payout-search"
                type="search"
                className="input"
                placeholder="Cari @kreator atau anomali..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="csv-file-upload" className="sr-only">
                Unggah file CSV Seller Center
              </label>
              <input
                id="csv-file-upload"
                type="file"
                accept=".csv,text/csv"
                className="input"
                onChange={handleCsvUpload}
              />
            </div>
          </div>
        </div>

        {/* Responsive Container Table */}
        {filteredBatches.length === 0 ? (
          <div className="empty-state">
            <h3>Tidak ada batch payout yang cocok dengan filter</h3>
            <p className="muted">
              Ubah kata kunci pencarian atau tampilkan semua status payout.
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setStatusFilter("ALL");
                setSearchQuery("");
              }}
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="payout-table-caption"
            className="table-wrapper"
          >
            <table className="data-table">
              <caption id="payout-table-caption">
                Daftar batch komisi deterministik periode 2026-12 (kunci idempotency SHA-256 anti transfer ganda)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Kreator</th>
                  <th scope="col">Order Valid / Retur</th>
                  <th scope="col">Base + Komisi</th>
                  <th scope="col">Potongan Retur</th>
                  <th scope="col">Net Payout</th>
                  <th scope="col">Status &amp; Anomali</th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredBatches.map((batch) => {
                  const meta = STATUS_META[batch.status];
                  const basePlusComm =
                    BigInt(batch.baseFeeIdr) + BigInt(batch.validCommissionIdr);
                  return (
                    <tr key={batch.id}>
                      <th scope="row">
                        <div className="stack-sm" style={{ gap: "0.15rem" }}>
                          <span className="mono">{batch.creatorHandle}</span>
                          <span className="text-xs muted">{batch.creatorTier}</span>
                          <span className="text-xs mono muted">
                            IDEMP: {batch.idempotencyKey.slice(0, 10)}
                          </span>
                        </div>
                      </th>
                      <td className="mono nowrap-cell">
                        {batch.orderStats.validCompletedCount} valid /{" "}
                        {batch.orderStats.returnedCount} retur ({batch.orderStats.returnRatePct}%)
                      </td>
                      <td className="mono nowrap-cell">{formatRp(basePlusComm.toString())}</td>
                      <td className="mono nowrap-cell">
                        -{formatRp(batch.returnDeductionIdr)}
                      </td>
                      <td className="mono nowrap-cell" style={{ fontWeight: 700 }}>
                        {formatRp(batch.netPayoutIdr)}
                      </td>
                      <td>
                        <div className="stack-sm" style={{ gap: "0.25rem" }}>
                          <span className={`status-chip ${meta.cls}`}>{meta.label}</span>
                          {batch.anomalies.map((a) => (
                            <span key={a.code} className="text-xs muted">
                              {a.code}: {a.message}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="nowrap-cell">
                        <div className="row-wrap">
                          <a
                            href={`/api/payout-batches/${batch.id}/slip`}
                            className="btn btn-sm"
                            download={`slip-${batch.creatorHandle.replace("@", "")}.csv`}
                          >
                            Slip CSV
                          </a>
                          {(batch.status === "WAITING_HUMAN_APPROVAL" ||
                            batch.status === "HELD_ANOMALY") && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => onNavigate("approvals")}
                            >
                              Tinjau HITL
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

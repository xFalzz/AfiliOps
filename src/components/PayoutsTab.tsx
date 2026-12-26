"use client";

import { useState } from "react";
import type { AutonomyPolicy, PayoutStatus } from "@/db/types";
import type { WorkspaceSection } from "@/lib/roles";
import {
  formatRp,
  type PayoutSummaryDto,
  type SerializedPayoutBatch,
} from "./types";

interface PayoutsTabProps {
  readonly campaignId: string;
  readonly policy: AutonomyPolicy;
  readonly batches: readonly SerializedPayoutBatch[];
  readonly summary: PayoutSummaryDto | null;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
  readonly onNavigate: (section: WorkspaceSection) => void;
}

const STATUS_META: Record<PayoutStatus, { label: string; cls: string }> = {
  AUTO_QUEUE_READY: { label: "Siap Dicairkan", cls: "chip-safe" },
  WAITING_HUMAN_APPROVAL: { label: "Menunggu Persetujuan", cls: "chip-warn" },
  HELD_ANOMALY: { label: "Ditahan Verifikasi", cls: "chip-crit" },
  SETTLED: { label: "Sudah Dicairkan", cls: "chip-safe" },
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
      b.anomalies.some((a) => a.message.toLowerCase().includes(q) || a.code.toLowerCase().includes(q));
    return matchesStatus && matchesQuery;
  });

  async function runReconciliation() {
    setIsReconciling(true);
    setReconcileError(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/reconcile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useSample: true, period: "2026-12" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Rekonsiliasi laporan order gagal.");
      await onDataMutated(
        `Rekonsiliasi selesai: ${data.summary.totalValidOrders} transaksi valid diproses, ${data.summary.totalDroppedOrders} retur/batal dipotong otomatis.`,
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
      if (!res.ok) throw new Error(data.message || "Format CSV laporan pesanan tidak sesuai.");
      await onDataMutated(`Laporan '${file.name}' berhasil direkonsiliasi.`);
    } catch (err) {
      setReconcileError(err instanceof Error ? err.message : "Gagal membaca file CSV.");
    } finally {
      setIsReconciling(false);
      e.target.value = "";
    }
  }

  return (
    <section className="stack-lg" aria-labelledby="finance-heading">
      <div className="row-between">
        <div className="stack-xs">
          <h1 id="finance-heading">Keuangan, Komisi &amp; Pencairan</h1>
          <p className="text-sm muted">
            Perhitungan komisi otomatis dari laporan pesanan Seller Center. Batas pencairan otomatis:{" "}
            <strong className="mono text-secondary">{formatRp(policy.maxAutoQueuePayoutIdr)}</strong> · Batas rasio retur:{" "}
            <strong className="mono text-secondary">{policy.maxReturnRatePct}%</strong>.
          </p>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-emerald"
            onClick={runReconciliation}
            disabled={isReconciling}
          >
            {isReconciling ? "Memproses Laporan..." : "Hitung Ulang Laporan Order"}
          </button>
          <a
            href="/api/payout-batches/all/slip"
            className="btn"
            download="afiliops-rekap-komisi.csv"
          >
            Unduh Semua Slip CSV
          </a>
        </div>
      </div>

      {summary && (
        <div className="grid-hero" role="region" aria-label="Ringkasan perlindungan kas komisi">
          <div className="card stack-sm" style={{ borderColor: "var(--safe-border)" }}>
            <span className="text-xs" style={{ color: "var(--safe-fg)", fontWeight: 700 }}>
              TOTAL KEBOCORAN KAS DICEGAH
            </span>
            <div className="hero-figure hero-figure-safe">
              {formatRp(summary.totalPreventedLeakageIdr)}
            </div>
            <p className="text-sm muted">
              <strong className="mono text-secondary">{formatRp(summary.directReturnDeductionsIdr)}</strong>{" "}
              dari potongan pesanan retur/batal otomatis ditambah{" "}
              <strong className="mono text-secondary">{formatRp(summary.heldEscrowIdr)}</strong> dana ditahan sementara sambil menunggu verifikasi.
            </p>
          </div>
          <div className="card stack-sm" style={{ justifyContent: "center" }}>
            <div className="row-between text-sm">
              <span className="muted">Total Transaksi Diproses</span>
              <strong className="mono">{summary.totalOrders} transaksi</strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Transaksi Valid (Selesai)</span>
              <strong className="mono" style={{ color: "var(--safe-fg)" }}>
                {summary.totalValidOrders} transaksi
              </strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Retur &amp; Dibatalkan</span>
              <strong className="mono" style={{ color: "var(--crit-fg)" }}>
                {summary.totalDroppedOrders} transaksi
              </strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Total Komisi Bersih</span>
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

      <div className="card stack-md">
        <div className="row-between">
          <div className="segmented-group" role="group" aria-label="Filter status pencairan">
            {[
              { id: "ALL", label: `Semua (${batches.length})` },
              { id: "AUTO_QUEUE_READY", label: "Siap Cair" },
              { id: "WAITING_HUMAN_APPROVAL", label: "Menunggu" },
              { id: "HELD_ANOMALY", label: "Verifikasi" },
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
                Cari kreator atau catatan
              </label>
              <input
                id="payout-search"
                type="search"
                className="input"
                placeholder="Cari @kreator..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="csv-file-upload" className="sr-only">
                Unggah CSV laporan pesanan Seller Center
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

        {filteredBatches.length === 0 ? (
          <div className="empty-state">
            <h3>Tidak ada data pencairan yang cocok</h3>
            <p className="text-sm muted">Ubah kata kunci pencarian atau tampilkan semua status.</p>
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
                Rekapitulasi komisi bersih kreator periode Desember 2026 (perlindungan anti-transfer ganda aktif)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Kreator</th>
                  <th scope="col">Order Valid / Retur</th>
                  <th scope="col">Fee + Komisi</th>
                  <th scope="col">Potongan Retur</th>
                  <th scope="col">Komisi Bersih</th>
                  <th scope="col">Status &amp; Catatan</th>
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
                        <div className="stack-xs">
                          <span>{batch.creatorHandle}</span>
                          <span className="text-xs muted">{batch.creatorTier}</span>
                        </div>
                      </th>
                      <td className="mono nowrap-cell">
                        {batch.orderStats.validCompletedCount} valid /{" "}
                        {batch.orderStats.returnedCount} retur ({batch.orderStats.returnRatePct}%)
                      </td>
                      <td className="mono nowrap-cell">{formatRp(basePlusComm.toString())}</td>
                      <td className="mono nowrap-cell">-{formatRp(batch.returnDeductionIdr)}</td>
                      <td className="mono nowrap-cell" style={{ fontWeight: 700 }}>
                        {formatRp(batch.netPayoutIdr)}
                      </td>
                      <td>
                        <div className="stack-xs">
                          <span className={`chip ${meta.cls}`}>{meta.label}</span>
                          {batch.anomalies.map((a) => (
                            <span key={a.code} className="text-xs muted">
                              {a.message}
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
                              Tinjau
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

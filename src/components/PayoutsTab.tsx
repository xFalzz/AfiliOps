"use client";

import { useState } from "react";
import type { AutonomyPolicy, PayoutStatus } from "@/db/types";
import { labelAnomalyCode, labelPayoutStatus } from "@/lib/labels";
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

const FILTER_STATUSES: readonly ("ALL" | PayoutStatus)[] = [
  "ALL",
  "AUTO_QUEUE_READY",
  "WAITING_HUMAN_APPROVAL",
  "HELD_ANOMALY",
  "SETTLED",
];

export function PayoutsTab({
  campaignId,
  policy,
  batches,
  summary,
  onDataMutated,
  onNavigate,
}: PayoutsTabProps) {
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [pastedCsv, setPastedCsv] = useState("");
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
      b.anomalies.some((a) => labelAnomalyCode(a.code).toLowerCase().includes(q));
    return matchesStatus && matchesQuery;
  });

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsReconciling(true);
    setReconcileError(null);
    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("period", period.trim() || new Date().toISOString().slice(0, 7));
      const res = await fetch(`/api/campaigns/${campaignId}/reconcile`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "File laporan penjualan tidak dapat dibaca.");
      await onDataMutated(
        `Laporan '${file.name}' selesai dihitung: ${data.summary.totalValidOrders} pesanan valid, ${data.summary.totalDroppedOrders} batal/retur dipisahkan, ${data.summary.duplicateCount} duplikat diabaikan.`,
      );
    } catch (err) {
      setReconcileError(err instanceof Error ? err.message : "Gagal memproses laporan penjualan.");
    } finally {
      setIsReconciling(false);
      e.target.value = "";
    }
  }

  async function handleCsvPasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pastedCsv.trim().length < 10) {
      setReconcileError("Tempelkan header dan minimal satu baris pesanan CSV terlebih dahulu.");
      return;
    }
    setIsReconciling(true);
    setReconcileError(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/reconcile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText: pastedCsv.trim(),
          period: period.trim() || new Date().toISOString().slice(0, 7),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Data CSV tidak dapat diproses.");
      setPastedCsv("");
      await onDataMutated(
        `Data CSV selesai dihitung: ${data.summary.totalValidOrders} pesanan valid, ${data.summary.totalDroppedOrders} batal/retur dipisahkan, ${data.summary.duplicateCount} duplikat diabaikan.`,
      );
    } catch (err) {
      setReconcileError(err instanceof Error ? err.message : "Gagal menghitung data CSV.");
    } finally {
      setIsReconciling(false);
    }
  }

  function downloadEmptyTemplate() {
    const headers = "order_id,creator_handle,order_status,order_amount_idr,postal_code,order_date\n";
    const blob = new Blob([headers], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-laporan-penjualan-afiliops.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="stack-lg" aria-label="Laporan dan pembayaran komisi">
      {/* Always-Visible 4-Card Financial KPI Strip */}
      <div className="kpi-grid-4">
        <div className="kpi-card">
          <span className="kpi-label">Dana Terselamatkan</span>
          <span className="kpi-value kpi-value-safe tabular-nums">
            {formatRp(summary?.totalPreventedLeakageIdr ?? "0")}
          </span>
          <span className="text-xs muted">Potongan batal/retur dan dana yang ditahan</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Komisi Bersih</span>
          <span className="kpi-value tabular-nums">
            {formatRp(summary?.totalNetPayoutIdr ?? "0")}
          </span>
          <span className="text-xs muted">Dari {batches.length} rekap komisi kreator</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Pesanan Valid / Batal &amp; Retur</span>
          <span className="kpi-value tabular-nums">
            {summary?.totalValidOrders ?? 0} / {summary?.totalDroppedOrders ?? 0}
          </span>
          <span className="text-xs muted">Total {summary?.totalOrders ?? 0} pesanan diperiksa</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Batas Otomatis Aktif</span>
          <span className="kpi-value tabular-nums">{formatRp(policy.maxAutoQueuePayoutIdr)}</span>
          <span className="text-xs muted">Retur di atas {policy.maxReturnRatePct}% ditahan otomatis</span>
        </div>
      </div>

      {/* Upload or Direct Paste Bar */}
      <div className="surface-card stack-md">
        <div className="row-between">
          <div className="tab-segmented" role="group" aria-label="Cara memasukkan laporan penjualan">
            <button
              type="button"
              className="tab-segmented-btn"
              aria-pressed={inputMode === "file"}
              onClick={() => setInputMode("file")}
            >
              Unggah File CSV
            </button>
            <button
              type="button"
              className="tab-segmented-btn"
              aria-pressed={inputMode === "paste"}
              onClick={() => setInputMode("paste")}
            >
              Tempel Data CSV Langsung
            </button>
          </div>

          <div className="toolbar-actions">
            <button type="button" className="btn btn-sm" onClick={downloadEmptyTemplate}>
              Unduh Template CSV
            </button>
            {batches.length > 0 && (
              <a
                href={`/api/payout-batches/all/slip?campaignId=${encodeURIComponent(campaignId)}`}
                className="btn btn-brand btn-sm"
                download="rekap-komisi-semua-kreator.csv"
              >
                Unduh Rekap Komisi
              </a>
            )}
            <button type="button" className="btn btn-sm" onClick={() => onNavigate("approvals")}>
              Lihat Persetujuan
            </button>
          </div>
        </div>

        {inputMode === "file" ? (
          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="reconcile-period" className="field-label">
                Bulan Laporan
              </label>
              <input
                id="reconcile-period"
                type="month"
                className="input tabular-nums"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="reconcile-csv-file" className="field-label">
                File Laporan Penjualan Marketplace (CSV, maks. 2 MB)
              </label>
              <input
                id="reconcile-csv-file"
                type="file"
                accept=".csv,text/csv"
                className="input"
                disabled={isReconciling}
                onChange={handleCsvUpload}
              />
            </div>
          </div>
        ) : (
          <form className="stack-sm" onSubmit={handleCsvPasteSubmit}>
            <div className="form-grid-2">
              <div className="field-group">
                <label htmlFor="paste-period" className="field-label">
                  Bulan Laporan
                </label>
                <input
                  id="paste-period"
                  type="month"
                  className="input tabular-nums"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                />
              </div>
              <div className="field-group" style={{ justifyContent: "flex-end" }}>
                <button type="submit" className="btn btn-brand" disabled={isReconciling}>
                  {isReconciling ? "Menghitung Komisi..." : "Hitung Komisi dari CSV"}
                </button>
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="paste-csv-area" className="field-label">
                Tempel Isi CSV (header + baris transaksi)
              </label>
              <textarea
                id="paste-csv-area"
                className="textarea mono"
                rows={4}
                placeholder="order_id,creator_handle,order_status,order_amount_idr,postal_code,order_date"
                value={pastedCsv}
                onChange={(e) => setPastedCsv(e.target.value)}
                required
              />
            </div>
          </form>
        )}
      </div>

      {reconcileError && (
        <div className="alert-box alert-error" role="alert">
          <span>{reconcileError}</span>
        </div>
      )}

      {/* Savings Focal Banner when data exists */}
      {summary && summary.totalOrders > 0 && (
        <div className="focal-banner" role="region" aria-label="Ringkasan penghematan komisi">
          <div className="stack-xs">
            <span className="text-sm" style={{ fontWeight: 700, color: "var(--safe-fg)" }}>
              Total Dana Terselamatkan dari Salah Bayar
            </span>
            <div className="focal-amount">{formatRp(summary.totalPreventedLeakageIdr)}</div>
            <p className="text-sm">
              Terdiri dari{" "}
              <strong className="tabular-nums">{formatRp(summary.directReturnDeductionsIdr)}</strong>{" "}
              potongan pesanan batal/retur dan{" "}
              <strong className="tabular-nums">{formatRp(summary.heldEscrowIdr)}</strong> dana yang
              sedang ditahan untuk ditinjau.
            </p>
          </div>
          <div className="surface-card stack-xs">
            <div className="row-between text-sm">
              <span className="muted">Total Pesanan Diperiksa</span>
              <strong className="tabular-nums">{summary.totalOrders}</strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Pesanan Selesai (Valid)</span>
              <strong className="tabular-nums">{summary.totalValidOrders}</strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Pesanan Batal &amp; Retur</span>
              <strong className="tabular-nums">{summary.totalDroppedOrders}</strong>
            </div>
            <div className="row-between text-sm">
              <span className="muted">Total Komisi Bersih</span>
              <strong className="tabular-nums">{formatRp(summary.totalNetPayoutIdr)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Payout Table or Balanced Onboarding Guide */}
      <div className="surface-card stack-md">
        <div className="row-between">
          <h2>Rincian Komisi per Kreator ({filteredBatches.length})</h2>
          <div className="row-wrap">
            <div className="filter-bar" role="group" aria-label="Filter status pembayaran">
              {FILTER_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  className="filter-pill"
                  aria-pressed={statusFilter === st}
                  onClick={() => setStatusFilter(st)}
                >
                  {st === "ALL" ? "Semua" : labelPayoutStatus(st).label}
                </button>
              ))}
            </div>
            <label htmlFor="payout-search" className="sr-only">
              Cari kreator
            </label>
            <input
              id="payout-search"
              type="search"
              className="input"
              style={{ width: "220px" }}
              placeholder="Cari akun kreator..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {filteredBatches.length === 0 ? (
          <div className="dashboard-split-even">
            <div className="surface-subtle stack-sm">
              <h3>Format Kolom CSV Marketplace</h3>
              <p className="text-sm muted">
                Ekspor laporan pesanan dari TikTok Shop Seller Center atau Shopee Affiliate, lalu
                pastikan memuat 6 kolom berikut (atau unduh Template CSV di atas):
              </p>
              <div className="divider-list">
                <div className="divider-item text-xs">
                  <strong>order_id</strong>: nomor pesanan unik (duplikat otomatis diabaikan)
                </div>
                <div className="divider-item text-xs">
                  <strong>creator_handle</strong>: akun kreator (contoh: @namakreator)
                </div>
                <div className="divider-item text-xs">
                  <strong>order_status</strong>: COMPLETED, RETURNED, atau CANCELLED
                </div>
                <div className="divider-item text-xs">
                  <strong>order_amount_idr</strong>: nilai transaksi dalam Rupiah
                </div>
              </div>
            </div>

            <div className="surface-subtle stack-sm">
              <h3>Pengaman Perhitungan Otomatis</h3>
              <div className="divider-list">
                <div className="divider-item text-sm">
                  Pesanan batal dan retur langsung dipisahkan agar tidak ikut terhitung komisi.
                </div>
                <div className="divider-item text-sm">
                  Lonjakan retur di atas{" "}
                  <strong className="tabular-nums">{policy.maxReturnRatePct}%</strong> atau klaster
                  alamat mencurigakan otomatis ditahan untuk ditinjau Owner.
                </div>
                <div className="divider-item text-sm">
                  Komisi yang lolos otomatis langsung memiliki slip CSV siap unduh bagi brand dan
                  kreator.
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kreator</th>
                  <th>Periode</th>
                  <th className="num">Pesanan Valid / Retur</th>
                  <th className="num">Fee Tetap</th>
                  <th className="num">Komisi Valid</th>
                  <th className="num">Potongan Retur</th>
                  <th className="num">Komisi Bersih</th>
                  <th>Status &amp; Catatan</th>
                  <th>Slip</th>
                </tr>
              </thead>
              <tbody>
                {filteredBatches.map((b) => {
                  const meta = labelPayoutStatus(b.status);
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="stack-xs">
                          <strong>{b.creatorHandle}</strong>
                          <span className="text-xs muted">{b.creatorTier}</span>
                        </div>
                      </td>
                      <td className="tabular-nums text-xs">{b.period}</td>
                      <td className="num tabular-nums">
                        {b.orderStats.validCompletedCount} / {b.orderStats.returnedCount} (
                        {b.orderStats.returnRatePct}%)
                      </td>
                      <td className="num tabular-nums">{formatRp(b.baseFeeIdr)}</td>
                      <td className="num tabular-nums">{formatRp(b.validCommissionIdr)}</td>
                      <td className="num tabular-nums">{formatRp(b.returnDeductionIdr)}</td>
                      <td className="num tabular-nums" style={{ fontWeight: 700 }}>
                        {formatRp(b.netPayoutIdr)}
                      </td>
                      <td>
                        <div className="stack-xs">
                          <span className={`status-chip ${meta.cls}`}>{meta.label}</span>
                          {b.anomalies.map((a) => (
                            <span
                              key={a.code}
                              className="text-xs"
                              style={{ color: "var(--crit-fg)" }}
                            >
                              {labelAnomalyCode(a.code)}: {a.message}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <a
                          href={`/api/payout-batches/${b.id}/slip`}
                          className="btn btn-sm"
                          download={`slip-komisi-${b.creatorHandle.replace("@", "")}.csv`}
                        >
                          Unduh Slip
                        </a>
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

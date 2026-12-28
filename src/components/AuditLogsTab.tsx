"use client";

import { useState } from "react";
import type { AuditLogRecord } from "@/db/types";
import { labelActorType, labelEventType } from "@/lib/labels";

interface AuditLogsTabProps {
  readonly auditLogs: readonly AuditLogRecord[];
  readonly canRollback?: boolean;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

const FILTER_OPTIONS: readonly { readonly id: string; readonly label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "HUMAN_HITL", label: "Keputusan Anda" },
  { id: "POLICY_GATE", label: "Pengaman Otomatis" },
  { id: "AGENT_TIER_1", label: "Pemeriksaan Sistem" },
  { id: "ROLLBACK", label: "Pembatalan" },
];

export function AuditLogsTab({
  auditLogs,
  canRollback = true,
  onDataMutated,
}: AuditLogsTabProps) {
  const [actorFilter, setActorFilter] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = auditLogs.filter((log) => {
    const matchesActor = actorFilter === "ALL" || log.actorType === actorFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      log.summary.toLowerCase().includes(q) ||
      labelEventType(log.eventType).toLowerCase().includes(q) ||
      log.actorId.toLowerCase().includes(q);
    return matchesActor && matchesQuery;
  });

  const humanCount = auditLogs.filter((l) => l.actorType === "HUMAN_HITL").length;
  const policyCount = auditLogs.filter((l) => l.actorType === "POLICY_GATE").length;
  const undoableCount = auditLogs.filter((l) => l.reversible && !l.rolledBack).length;

  async function triggerUndo(auditId: string) {
    setBusyId(auditId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/approvals/${auditId}/rollback`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Gagal membatalkan aksi tersebut.");
      }
      await onDataMutated("Aksi berhasil dibatalkan dan data dikembalikan ke kondisi sebelumnya.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal membatalkan aksi.");
    } finally {
      setBusyId(null);
    }
  }

  function exportFilteredCsv() {
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = [
      "waktu,sumber,pelaku,aktivitas,keterangan,status_pembatalan",
      ...filtered.map((l) =>
        [
          new Date(l.createdAt).toISOString(),
          labelActorType(l.actorType).label,
          l.actorId,
          labelEventType(l.eventType),
          l.summary,
          l.rolledBack ? "Dibatalkan" : "Aktif",
        ]
          .map(escape)
          .join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `riwayat-aktivitas-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="stack-lg" aria-label="Riwayat aktivitas kampanye">
      <div className="kpi-grid-4">
        <div className="kpi-card">
          <span className="kpi-label">Total Catatan Aktivitas</span>
          <span className="kpi-value tabular-nums">{auditLogs.length}</span>
          <span className="text-xs muted">Tersimpan permanen di database</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Keputusan Pengguna</span>
          <span className="kpi-value tabular-nums">{humanCount}</span>
          <span className="text-xs muted">Persetujuan, aturan, &amp; perubahan tim</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Pengaman Otomatis</span>
          <span className="kpi-value tabular-nums">{policyCount}</span>
          <span className="text-xs muted">Penahanan dana &amp; pelanggaran klaim</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Dapat Dibatalkan</span>
          <span className="kpi-value kpi-value-safe tabular-nums">{undoableCount}</span>
          <span className="text-xs muted">
            {canRollback ? "Tersedia tombol Batalkan Aksi" : "Khusus Owner Brand"}
          </span>
        </div>
      </div>

      <div className="surface-card stack-md">
        <div className="row-between">
          <div>
            <h2>Riwayat Aktivitas ({filtered.length})</h2>
            <p className="text-sm muted">
              Semua perubahan pengaturan, pemeriksaan video, dan persetujuan tercatat rapi di sini.
              Keputusan penting dapat dibatalkan kapan saja.
            </p>
          </div>
          {filtered.length > 0 && (
            <button type="button" className="btn btn-sm" onClick={exportFilteredCsv}>
              Ekspor Riwayat (CSV)
            </button>
          )}
        </div>

        <div className="row-between">
          <div className="filter-bar" role="group" aria-label="Filter sumber aktivitas">
            {FILTER_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="filter-pill"
                aria-pressed={actorFilter === f.id}
                onClick={() => setActorFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <label htmlFor="audit-search" className="sr-only">
            Cari riwayat aktivitas
          </label>
          <input
            id="audit-search"
            type="search"
            className="input"
            style={{ width: "220px" }}
            placeholder="Cari aktivitas..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {errorMsg && (
          <div className="alert-box alert-error" role="alert">
            <span>{errorMsg}</span>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>Belum ada riwayat aktivitas</h3>
            <p className="text-sm muted">
              Setiap perubahan yang Anda lakukan akan langsung tercatat di halaman ini.
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Sumber</th>
                  <th>Aktivitas</th>
                  <th>Keterangan</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((log) => {
                  const actorMeta = labelActorType(log.actorType);
                  return (
                    <tr key={log.id}>
                      <td className="tabular-nums text-xs">
                        {new Date(log.createdAt).toLocaleString("id-ID")}
                      </td>
                      <td>
                        <div className="stack-xs">
                          <span className={`status-chip ${actorMeta.cls}`}>{actorMeta.label}</span>
                          <span className="text-xs muted">{log.actorId}</span>
                        </div>
                      </td>
                      <td className="text-sm" style={{ fontWeight: 600 }}>
                        {labelEventType(log.eventType)}
                      </td>
                      <td className="text-sm">{log.summary}</td>
                      <td>
                        {canRollback && log.reversible && !log.rolledBack ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={busyId === log.id}
                            onClick={() => void triggerUndo(log.id)}
                          >
                            {busyId === log.id ? "Membatalkan..." : "Batalkan Aksi"}
                          </button>
                        ) : log.rolledBack ? (
                          <span className="status-chip status-crit">Sudah Dibatalkan</span>
                        ) : (
                          <span className="text-xs muted">Tercatat</span>
                        )}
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

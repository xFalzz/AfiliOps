"use client";

import { useEffect, useRef, useState } from "react";
import type { ApprovalRequestRecord } from "@/db/types";
import { labelApprovalStatus, labelGateType } from "@/lib/labels";

interface ApprovalsTabProps {
  readonly approvals: readonly ApprovalRequestRecord[];
  readonly canApprovePayouts?: boolean;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

export function ApprovalsTab({
  approvals,
  canApprovePayouts = true,
  onDataMutated,
}: ApprovalsTabProps) {
  const [typeFilter, setTypeFilter] = useState<"ALL" | "CONTENT" | "PAYOUT">("ALL");
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [replanOpenId, setReplanOpenId] = useState<string | null>(null);
  const [replanFeedback, setReplanFeedback] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ApprovalRequestRecord | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const pendingApprovals = approvals.filter((a) => a.status === "WAITING_HUMAN_APPROVAL");
  const decidedApprovals = approvals.filter((a) => a.status !== "WAITING_HUMAN_APPROVAL");
  const pendingContentCount = pendingApprovals.filter((a) => a.type === "CONTENT").length;
  const pendingPayoutCount = pendingApprovals.filter((a) => a.type === "PAYOUT").length;
  const approvedCount = decidedApprovals.filter(
    (a) => a.status === "APPROVED" || a.status === "OVERRIDDEN",
  ).length;
  const filteredPending = pendingApprovals.filter(
    (a) => typeFilter === "ALL" || a.type === typeFilter,
  );

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (confirmTarget && !dlg.open) {
      dlg.showModal();
    } else if (!confirmTarget && dlg.open) {
      dlg.close();
    }
  }, [confirmTarget]);

  async function submitDecision(
    approval: ApprovalRequestRecord,
    decision: "APPROVE" | "OVERRIDE_ADD_EXCEPTION" | "REJECT_WITH_FEEDBACK",
  ) {
    setBusyId(approval.id);
    setErrorMsg(null);
    try {
      const editedDraft = draftEdits[approval.id] ?? approval.draftMessage;
      const feedback = replanFeedback[approval.id]?.trim() ?? "";

      if (decision === "REJECT_WITH_FEEDBACK" && feedback.length < 5) {
        throw new Error("Tulis arahan perubahan minimal 5 karakter sebelum memperbarui saran.");
      }

      const res = await fetch(`/api/approvals/${approval.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          editedDraftMessage: editedDraft,
          feedback: decision === "REJECT_WITH_FEEDBACK" ? feedback : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Gagal menyimpan keputusan Anda.");
      }

      if (decision === "REJECT_WITH_FEEDBACK") {
        setDraftEdits((prev) => ({
          ...prev,
          [approval.id]: data.approval.draftMessage,
        }));
        setReplanOpenId(null);
        await onDataMutated(
          `Saran pesan untuk ${approval.creatorHandle} berhasil disesuaikan dengan arahan Anda.`,
        );
      } else if (decision === "OVERRIDE_ADD_EXCEPTION") {
        await onDataMutated(
          `Disetujui khusus dan ditambahkan ke daftar pengecualian untuk ${approval.creatorHandle}.`,
        );
      } else {
        await onDataMutated(
          "Keputusan berhasil disetujui. Anda dapat membatalkannya kapan saja lewat Riwayat Aktivitas.",
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memproses keputusan.");
    } finally {
      setBusyId(null);
      setConfirmTarget(null);
    }
  }

  function handleDialogClose() {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const choice = dlg.returnValue;
    dlg.returnValue = "";
    const target = confirmTarget;
    setConfirmTarget(null);
    if (choice === "confirm" && target) {
      void submitDecision(target, "APPROVE");
    }
  }

  return (
    <section className="stack-lg" aria-label="Daftar item menunggu persetujuan">
      {/* 4-Card Summary Strip */}
      <div className="kpi-grid-4">
        <div className="kpi-card">
          <span className="kpi-label">Total Menunggu Keputusan</span>
          <span className="kpi-value tabular-nums">{pendingApprovals.length}</span>
          <span className="text-xs muted">Belum dijalankan sebelum Anda setujui</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Revisi Video Menunggu</span>
          <span className="kpi-value tabular-nums">{pendingContentCount}</span>
          <span className="text-xs muted">Pesan revisi siap dikirim ke kreator</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Komisi Menunggu</span>
          <span className="kpi-value tabular-nums">{pendingPayoutCount}</span>
          <span className="text-xs muted">
            {canApprovePayouts ? "Siap Anda putuskan" : "Khusus keputusan Owner Brand"}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Sudah Disetujui</span>
          <span className="kpi-value kpi-value-safe tabular-nums">{approvedCount}</span>
          <span className="text-xs muted">Dari {decidedApprovals.length} keputusan selesai</span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="surface-card row-between">
        <div>
          <h2>Antrean Keputusan ({filteredPending.length})</h2>
          <p className="text-sm muted">
            Pengiriman revisi ke kreator, penahanan dana, dan pencairan komisi besar tidak akan
            dijalankan sebelum dikonfirmasi di sini.
          </p>
        </div>

        <div className="filter-bar" role="group" aria-label="Filter jenis persetujuan">
          {[
            { id: "ALL", label: `Semua (${pendingApprovals.length})` },
            { id: "CONTENT", label: `Video (${pendingContentCount})` },
            { id: "PAYOUT", label: `Komisi (${pendingPayoutCount})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className="filter-pill"
              aria-pressed={typeFilter === f.id}
              onClick={() => setTypeFilter(f.id as "ALL" | "CONTENT" | "PAYOUT")}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="alert-box alert-error" role="alert">
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Proportional 2-Column Workspace */}
      <div className="dashboard-split-studio">
        <div className="stack-md">
          {filteredPending.length === 0 ? (
            <div className="surface-card empty-state">
              <h3>Semua persetujuan sudah selesai</h3>
              <p className="text-sm muted">
                Belum ada permintaan revisi video atau pencairan komisi yang menunggu keputusan
                Anda. Antrean akan muncul otomatis saat pemeriksaan video menemukan klaim berisiko
                atau laporan komisi melampaui batas otomatis.
              </p>
            </div>
          ) : (
            filteredPending.map((card) => {
              const currentDraft = draftEdits[card.id] ?? card.draftMessage;
              const isReplanOpen = replanOpenId === card.id;
              const isBusy = busyId === card.id;
              return (
                <article key={card.id} className="surface-card stack-md">
                  <div className="row-between">
                    <div className="row-wrap">
                      <span className="status-chip status-hitl">
                        {labelGateType(card.gateType, card.type)}
                      </span>
                      <span className="status-chip">{card.creatorHandle}</span>
                      {card.iteration > 1 && (
                        <span className="status-chip tabular-nums">
                          Revisi Saran ke-{card.iteration}
                        </span>
                      )}
                    </div>
                    <span className="text-xs muted tabular-nums">
                      {new Date(card.createdAt).toLocaleString("id-ID")}
                    </span>
                  </div>

                  <div className="stack-xs">
                    <h3>{card.title}</h3>
                    <p className="text-sm" style={{ color: "var(--crit-fg)" }}>
                      {card.riskSummary}
                    </p>
                    <p className="text-sm muted">{card.evidenceSummary}</p>
                  </div>

                  <div className="form-grid-2">
                    <div className="surface-subtle stack-xs">
                      <span className="text-xs muted" style={{ fontWeight: 600 }}>
                        Kondisi Saat Ini
                      </span>
                      <strong className="text-sm">{card.beforeLabel}</strong>
                    </div>
                    <div className="surface-subtle stack-xs">
                      <span className="text-xs muted" style={{ fontWeight: 600 }}>
                        Hasil Setelah Disetujui
                      </span>
                      <strong className="text-sm">{card.afterLabel}</strong>
                    </div>
                  </div>

                  <div className="field-group">
                    <label htmlFor={`draft-${card.id}`} className="field-label">
                      {card.type === "CONTENT"
                        ? "Pesan Revisi untuk Kreator (bisa Anda ubah sebelum dikirim)"
                        : "Catatan Pencairan / Penahanan Dana"}
                    </label>
                    <textarea
                      id={`draft-${card.id}`}
                      className="textarea"
                      rows={3}
                      value={currentDraft}
                      onChange={(e) =>
                        setDraftEdits((prev) => ({ ...prev, [card.id]: e.target.value }))
                      }
                    />
                  </div>

                  {isReplanOpen && (
                    <div className="surface-subtle stack-sm">
                      <label htmlFor={`replan-${card.id}`} className="field-label">
                        Arahan Anda untuk Memperbaiki Saran Pesan
                      </label>
                      <textarea
                        id={`replan-${card.id}`}
                        className="textarea"
                        rows={2}
                        placeholder="Contoh: Jadwal tayang besok pagi, cukup bisukan suara pada bagian tertentu tanpa rekam ulang..."
                        value={replanFeedback[card.id] ?? ""}
                        onChange={(e) =>
                          setReplanFeedback((prev) => ({ ...prev, [card.id]: e.target.value }))
                        }
                      />
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-brand btn-sm"
                          disabled={isBusy}
                          onClick={() => void submitDecision(card, "REJECT_WITH_FEEDBACK")}
                        >
                          {isBusy ? "Menyusun Ulang..." : "Perbarui Saran Pesan"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setReplanOpenId(null)}
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}

                  {card.type === "PAYOUT" && !canApprovePayouts ? (
                    <div className="alert-box">
                      <span>
                        Persetujuan pencairan dan penahanan komisi hanya dapat diputuskan oleh
                        Owner Brand.
                      </span>
                    </div>
                  ) : (
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-brand"
                        disabled={isBusy}
                        onClick={() => setConfirmTarget(card)}
                      >
                        Setujui &amp; Lanjutkan
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={isBusy}
                        onClick={() => void submitDecision(card, "OVERRIDE_ADD_EXCEPTION")}
                      >
                        Izinkan &amp; Catat Pengecualian
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={isBusy}
                        onClick={() => setReplanOpenId(isReplanOpen ? null : card.id)}
                      >
                        Ubah Saran Pesan
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* Right Sticky Guide & Recent Decisions */}
        <div className="stack-md sticky-side">
          <div className="surface-card stack-sm">
            <h2>Panduan Pilihan Keputusan</h2>
            <div className="divider-list">
              <div className="divider-item stack-xs">
                <strong className="text-sm">1. Setujui &amp; Lanjutkan</strong>
                <p className="text-xs muted">
                  Menjalankan tindakan resmi (mengirim panduan revisi ke portal kreator atau
                  memproses status pencairan komisi).
                </p>
              </div>
              <div className="divider-item stack-xs">
                <strong className="text-sm">2. Izinkan &amp; Catat Pengecualian</strong>
                <p className="text-xs muted">
                  Meloloskan konten secara khusus sekaligus menyimpan kalimatnya ke daftar
                  pengecualian brand agar tidak ditandai lagi di masa depan.
                </p>
              </div>
              <div className="divider-item stack-xs">
                <strong className="text-sm">3. Ubah Saran Pesan</strong>
                <p className="text-xs muted">
                  Menulis arahan singkat agar sistem menyusun ulang pesan revisi dengan nada dan
                  instruksi sesuai kebutuhan tim Anda.
                </p>
              </div>
            </div>
          </div>

          <div className="surface-card stack-sm">
            <h2>Riwayat Keputusan Terbaru ({decidedApprovals.length})</h2>
            {decidedApprovals.length === 0 ? (
              <p className="text-sm muted">
                Belum ada keputusan yang tercatat. Seluruh keputusan Anda dapat dibatalkan kapan
                saja melalui menu Riwayat Aktivitas.
              </p>
            ) : (
              <div className="divider-list">
                {decidedApprovals.slice(0, 6).map((item) => {
                  const st = labelApprovalStatus(item.status);
                  return (
                    <div key={item.id} className="divider-item stack-xs">
                      <div className="row-between">
                        <strong className="text-sm">{item.creatorHandle}</strong>
                        <span className={`status-chip ${st.cls}`}>{st.label}</span>
                      </div>
                      <p className="text-xs muted">{item.title}</p>
                      <span className="text-xs muted tabular-nums">
                        {item.decidedBy ?? "-"} ·{" "}
                        {item.decidedAt ? new Date(item.decidedAt).toLocaleString("id-ID") : "-"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <dialog
        ref={dialogRef}
        className="modal-dialog"
        aria-labelledby="confirm-approval-title"
        onClose={handleDialogClose}
      >
        <form method="dialog" className="stack-md">
          <h2 id="confirm-approval-title">Konfirmasi Persetujuan</h2>
          <p className="text-sm muted">
            Anda akan menyetujui <strong>{confirmTarget?.title}</strong>. Keputusan ini langsung
            dicatat pada Riwayat Aktivitas dan dapat dibatalkan kapan saja jika diperlukan.
          </p>
          <div className="row-wrap" style={{ justifyContent: "flex-end" }}>
            <button type="submit" value="cancel" className="btn">
              Batal
            </button>
            <button type="submit" value="confirm" className="btn btn-brand">
              Ya, Setujui
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

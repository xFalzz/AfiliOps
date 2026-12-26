"use client";

import { useEffect, useRef, useState } from "react";
import type { ApprovalRequestRecord } from "@/db/types";

interface ApprovalsTabProps {
  readonly approvals: readonly ApprovalRequestRecord[];
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

export function ApprovalsTab({ approvals, onDataMutated }: ApprovalsTabProps) {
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
      const feedback =
        replanFeedback[approval.id] ??
        "Jadwal tayang besok pagi, hindari reshoot ulang. Cukup bisukan audio detik 00:08, tambahkan teks layar aman, dan lengkapi kode GLOW15.";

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
      if (!res.ok) throw new Error(data.message || "Gagal memproses keputusan.");

      if (decision === "REJECT_WITH_FEEDBACK") {
        setDraftEdits((prev) => ({ ...prev, [approval.id]: data.approval.draftMessage }));
        setReplanOpenId(null);
        await onDataMutated(
          `Rencana revisi versi #${data.approval.iteration} telah disusun ulang oleh AI untuk ${approval.creatorHandle}.`,
        );
      } else if (decision === "OVERRIDE_ADD_EXCEPTION") {
        await onDataMutated(
          `Pengecualian disetujui dan disimpan ke aturan brand untuk ${approval.creatorHandle}.`,
        );
      } else {
        await onDataMutated(
          `Keputusan disetujui: ${approval.title}. Dapat dibatalkan lewat Riwayat Audit bila diperlukan.`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim keputusan.");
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
    <section className="stack-lg" aria-labelledby="approvals-heading">
      <div className="row-between">
        <div className="stack-xs">
          <h1 id="approvals-heading">Pusat Persetujuan</h1>
          <p className="text-sm muted">
            Tindakan sensitif (pengiriman revisi klip, penahanan dana verifikasi, dan pencairan nominal besar) selalu menunggu persetujuan akhir Anda.
          </p>
        </div>
        <div className="segmented-group" role="group" aria-label="Filter kategori persetujuan">
          {[
            { id: "ALL", label: `Semua (${pendingApprovals.length})` },
            {
              id: "CONTENT",
              label: `Review Klip (${pendingApprovals.filter((a) => a.type === "CONTENT").length})`,
            },
            {
              id: "PAYOUT",
              label: `Pencairan (${pendingApprovals.filter((a) => a.type === "PAYOUT").length})`,
            },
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

      {filteredPending.length === 0 ? (
        <div className="empty-state">
          <h2>Semua persetujuan telah ditangani</h2>
          <p className="text-sm muted">
            Tidak ada permintaan revisi klip maupun pencairan dana yang menunggu keputusan saat ini.
          </p>
        </div>
      ) : (
        <div className="stack-md">
          {filteredPending.map((card) => {
            const currentDraft = draftEdits[card.id] ?? card.draftMessage;
            const isReplanOpen = replanOpenId === card.id;
            const isBusy = busyId === card.id;
            return (
              <article key={card.id} className="card stack-md">
                <div className="row-between">
                  <div className="row-wrap">
                    <span className="chip chip-warn">
                      {card.type === "CONTENT" ? "Review Klip Video" : "Persetujuan Keuangan"}
                    </span>
                    <span className="chip mono">Draf #{card.iteration}</span>
                  </div>
                  <span className="text-xs muted">{card.creatorHandle}</span>
                </div>

                <div className="stack-xs">
                  <h2>{card.title}</h2>
                  <p className="text-sm" style={{ color: "var(--crit-fg)", fontWeight: 600 }}>
                    {card.riskSummary}
                  </p>
                  <p className="text-sm muted">{card.evidenceSummary}</p>
                </div>

                <div className="split-even">
                  <div className="card-elevated stack-xs">
                    <span className="text-xs muted">Kondisi Sebelumnya</span>
                    <strong className="text-sm">{card.beforeLabel}</strong>
                  </div>
                  <div className="card-elevated stack-xs">
                    <span className="text-xs muted">Dampak Setelah Disetujui</span>
                    <strong className="text-sm" style={{ color: "var(--safe-fg)" }}>
                      {card.afterLabel}
                    </strong>
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor={`draft-${card.id}`} className="field-label">
                    Pesan ke Kreator / Ringkasan Tindakan (Dapat Disesuaikan)
                  </label>
                  <textarea
                    id={`draft-${card.id}`}
                    className="textarea"
                    value={currentDraft}
                    onChange={(e) =>
                      setDraftEdits((prev) => ({ ...prev, [card.id]: e.target.value }))
                    }
                  />
                </div>

                <div className="hitl-legend">
                  <strong>Pilihan Keputusan:</strong> <em>Setujui &amp; Jalankan</em> mengeksekusi tindakan secara resmi · <em>Izinkan &amp; Simpan Pengecualian</em> meloloskan &amp; mengajarkan aturan baru ke Memori Brand · <em>Minta AI Susun Ulang</em> memicu Re-Plan draf baru sesuai arahan Anda.
                </div>

                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-emerald"
                    disabled={isBusy}
                    onClick={() => setConfirmTarget(card)}
                  >
                    Setujui &amp; Jalankan
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={isBusy}
                    onClick={() => void submitDecision(card, "OVERRIDE_ADD_EXCEPTION")}
                  >
                    Izinkan &amp; Simpan Pengecualian
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isBusy}
                    aria-expanded={isReplanOpen}
                    onClick={() => setReplanOpenId(isReplanOpen ? null : card.id)}
                  >
                    Minta AI Susun Ulang
                  </button>
                </div>

                {isReplanOpen && (
                  <div className="card-elevated stack-sm">
                    <label htmlFor={`replan-${card.id}`} className="field-label">
                      Arahan Koreksi Baru (Menyusun Draf #{card.iteration + 1})
                    </label>
                    <textarea
                      id={`replan-${card.id}`}
                      className="textarea"
                      value={
                        replanFeedback[card.id] ??
                        "Jadwal tayang besok pagi, hindari reshoot ulang. Cukup bisukan audio detik 00:08, tambahkan teks layar aman, dan lengkapi kode GLOW15."
                      }
                      onChange={(e) =>
                        setReplanFeedback((prev) => ({ ...prev, [card.id]: e.target.value }))
                      }
                    />
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={isBusy}
                        onClick={() => void submitDecision(card, "REJECT_WITH_FEEDBACK")}
                      >
                        {isBusy ? "Menyusun Ulang..." : "Susun Ulang dengan AI"}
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
              </article>
            );
          })}
        </div>
      )}

      {decidedApprovals.length > 0 && (
        <div className="card stack-sm">
          <h2>Riwayat Keputusan Terbaru ({decidedApprovals.length})</h2>
          {decidedApprovals.map((item) => (
            <div key={item.id} className="card-elevated row-between">
              <div className="stack-xs">
                <strong className="text-sm">{item.title}</strong>
                <span className="text-xs muted">
                  Oleh {item.decidedBy} · Draf #{item.iteration}
                </span>
              </div>
              <span className="chip chip-safe">
                {item.status === "APPROVED" ? "Disetujui" : "Pengecualian"}
              </span>
            </div>
          ))}
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby="approval-confirm-title"
        onClose={handleDialogClose}
      >
        <div className="dialog-body">
          <h2 id="approval-confirm-title">Konfirmasi Keputusan</h2>
          {confirmTarget && (
            <div className="stack-sm">
              <p className="text-sm">
                Anda akan menyetujui dan mengeksekusi: <strong>{confirmTarget.title}</strong>.
              </p>
              <p className="text-xs muted">
                Seluruh keputusan tercatat di Riwayat Audit dan dapat dibatalkan kapan saja bila diperlukan.
              </p>
            </div>
          )}
          <form method="dialog" className="row-wrap" style={{ justifyContent: "flex-end" }}>
            <button type="submit" value="cancel" className="btn" autoFocus>
              Batal
            </button>
            <button type="submit" value="confirm" className="btn btn-emerald">
              Ya, Konfirmasi
            </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}

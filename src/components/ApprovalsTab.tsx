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
        "Deadline tayang besok pagi, hindari reshoot total. Cukup mute audio detik 00:08, pasang overlay teks aman, dan tambahkan kode GLOW15.";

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
        throw new Error(data.message || "Gagal memproses keputusan HITL.");
      }

      if (decision === "REJECT_WITH_FEEDBACK") {
        setDraftEdits((prev) => ({
          ...prev,
          [approval.id]: data.approval.draftMessage,
        }));
        setReplanOpenId(null);
        await onDataMutated(
          data.replanSummary ||
            `Re-Plan Iterasi #${data.approval.iteration} selesai untuk ${approval.creatorHandle}.`,
        );
      } else if (decision === "OVERRIDE_ADD_EXCEPTION") {
        await onDataMutated(
          `Override aman disimpan ke Brand Exception Memory untuk ${approval.creatorHandle}.`,
        );
      } else {
        await onDataMutated(
          `Disetujui & dieksekusi: ${approval.title}. Tersedia tombol Rollback di Audit Log.`,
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
        <div className="stack-sm">
          <h1 id="approvals-heading">Antrean Persetujuan Human-in-the-Loop (HITL)</h1>
          <p className="muted">
            Seluruh aksi Tier 3 dicegat secara deterministik oleh Policy Gate di backend. Anda memegang keputusan akhir: Setujui, Override ke Memori Brand, atau Tolak untuk memicu Agent Re-Planning.
          </p>
        </div>
        <div className="filter-bar" role="group" aria-label="Filter tipe antrean HITL">
          {[
            { id: "ALL", label: `Semua (${pendingApprovals.length})` },
            {
              id: "CONTENT",
              label: `Konten Fase A (${pendingApprovals.filter((a) => a.type === "CONTENT").length})`,
            },
            {
              id: "PAYOUT",
              label: `Payout Fase B (${pendingApprovals.filter((a) => a.type === "PAYOUT").length})`,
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
          <h2>Antrean HITL bersih</h2>
          <p className="muted">
            Tidak ada aksi krusial yang menunggu persetujuan pada filter ini. Anda dapat menguji audit ulang di Fase A atau reset sandbox di Dashboard Utama.
          </p>
        </div>
      ) : (
        <div className="stack-md">
          {filteredPending.map((card) => {
            const currentDraft = draftEdits[card.id] ?? card.draftMessage;
            const isReplanOpen = replanOpenId === card.id;
            const isBusy = busyId === card.id;
            return (
              <article key={card.id} className="surface-card stack-md">
                <div className="row-between">
                  <div className="row-wrap">
                    <span className="status-chip status-hitl">{card.gateType}</span>
                    <span className="status-chip mono">{card.toolName}</span>
                    <span className="status-chip mono">Iterasi #{card.iteration}</span>
                  </div>
                  <span className="mono text-xs muted">
                    IDEMP: {card.idempotencyKey.slice(0, 18)}
                  </span>
                </div>

                <div className="stack-sm">
                  <h2>{card.title}</h2>
                  <p className="text-sm" style={{ color: "var(--crit-fg)", fontWeight: 600 }}>
                    {card.riskSummary}
                  </p>
                  <p className="text-sm muted">{card.evidenceSummary}</p>
                </div>

                <div className="split-even">
                  <div className="surface-subtle stack-sm">
                    <span className="text-xs mono muted">SEBELUM TINDAKAN</span>
                    <strong className="text-sm">{card.beforeLabel}</strong>
                  </div>
                  <div className="surface-subtle stack-sm">
                    <span className="text-xs mono muted">SESUDAH TINDAKAN</span>
                    <strong className="text-sm" style={{ color: "var(--safe-fg)" }}>
                      {card.afterLabel}
                    </strong>
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor={`draft-${card.id}`} className="field-label">
                    Draf Pesan / Ringkasan Eksekusi (Dapat Diedit Sebelum Setuju)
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

                {card.cutFixDirective && (
                  <details className="surface-subtle">
                    <summary className="text-sm" style={{ fontWeight: 600 }}>
                      Pratinjau CutFixDirective ({card.cutFixDirective.operations.length} operasi Luna Studio)
                    </summary>
                    <pre className="code-block" style={{ marginTop: "0.65rem" }}>
                      {JSON.stringify(card.cutFixDirective, null, 2)}
                    </pre>
                  </details>
                )}

                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-brand"
                    disabled={isBusy}
                    onClick={() => setConfirmTarget(card)}
                  >
                    Setujui &amp; Eksekusi
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={isBusy}
                    onClick={() => void submitDecision(card, "OVERRIDE_ADD_EXCEPTION")}
                  >
                    Override Aman (+Memori Brand)
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isBusy}
                    aria-expanded={isReplanOpen}
                    onClick={() => setReplanOpenId(isReplanOpen ? null : card.id)}
                  >
                    Tolak &amp; Re-Plan Agen
                  </button>
                </div>

                {isReplanOpen && (
                  <div className="surface-subtle stack-sm">
                    <label htmlFor={`replan-${card.id}`} className="field-label">
                      Arahan Koreksi Baru untuk Agent Re-Planning (Iterasi #{card.iteration + 1})
                    </label>
                    <textarea
                      id={`replan-${card.id}`}
                      className="textarea"
                      value={
                        replanFeedback[card.id] ??
                        "Deadline tayang besok pagi, hindari reshoot total. Cukup mute audio detik 00:08, pasang overlay teks aman, dan tambahkan kode GLOW15."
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
                        {isBusy ? "Menyusun Ulang Rencana..." : "Jalankan Re-Plan Agen"}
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
        <div className="surface-card stack-sm">
          <h2>Riwayat Keputusan Sesi Ini ({decidedApprovals.length})</h2>
          {decidedApprovals.map((item) => (
            <div key={item.id} className="surface-subtle row-between">
              <div className="stack-sm" style={{ gap: "0.2rem" }}>
                <strong>{item.title}</strong>
                <span className="text-xs muted">
                  Diputuskan oleh {item.decidedBy} · Iterasi #{item.iteration}
                </span>
              </div>
              <span className="status-chip status-safe">{item.status}</span>
            </div>
          ))}
        </div>
      )}

      {/* Native <dialog> Confirmation (no role="dialog" / aria-modal per modern-web-guidance) */}
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby="hitl-confirm-title"
        onClose={handleDialogClose}
      >
        <div className="dialog-body">
          <h2 id="hitl-confirm-title">Konfirmasi Eksekusi Aksi Tier 3</h2>
          {confirmTarget && (
            <div className="stack-sm">
              <p className="text-sm">
                Anda akan menyetujui dan mengeksekusi:{" "}
                <strong>{confirmTarget.title}</strong>.
              </p>
              <div className="surface-subtle text-xs mono">
                Tool: {confirmTarget.toolName} · IDEMP: {confirmTarget.idempotencyKey.slice(0, 18)}
              </div>
              <p className="text-xs muted">
                Aksi ini dicatat di Immutable Audit Log dan tetap menyediakan tombol Rollback jika perlu dibatalkan.
              </p>
            </div>
          )}
          <form method="dialog" className="row-wrap" style={{ justifyContent: "flex-end" }}>
            <button type="submit" value="cancel" className="btn" autoFocus>
              Batal
            </button>
            <button type="submit" value="confirm" className="btn btn-brand">
              Ya, Eksekusi Sekarang
            </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}

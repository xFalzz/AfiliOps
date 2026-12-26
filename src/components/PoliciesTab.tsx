"use client";

import { useState } from "react";
import type {
  AuditLogRecord,
  AutonomyPolicy,
  BrandExceptionRecord,
  CampaignRecord,
} from "@/db/types";
import { formatRp } from "./types";

interface PoliciesTabProps {
  readonly campaign: CampaignRecord;
  readonly exceptions: readonly BrandExceptionRecord[];
  readonly auditLogs: readonly AuditLogRecord[];
  readonly themeSetting: "system" | "light" | "dark";
  readonly systemScheme: "light" | "dark";
  readonly onChangeThemeSetting: (next: "system" | "light" | "dark") => void;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

export function PoliciesTab({
  campaign,
  exceptions,
  auditLogs,
  themeSetting,
  systemScheme,
  onChangeThemeSetting,
  onDataMutated,
}: PoliciesTabProps) {
  const [policy, setPolicy] = useState<AutonomyPolicy>(campaign.autonomyPolicy);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);

  const [newRuleCode, setNewRuleCode] = useState("SEMANTIC_HYPERBOLE_FILTER");
  const [newPattern, setNewPattern] = useState("");
  const [newRationale, setNewRationale] = useState("");
  const [excError, setExcError] = useState<string | null>(null);
  const [isAddingExc, setIsAddingExc] = useState(false);
  const [busyAuditId, setBusyAuditId] = useState<string | null>(null);

  async function savePolicy(e: React.FormEvent) {
    e.preventDefault();
    setIsSavingPolicy(true);
    try {
      const res = await fetch(`/api/campaigns/${campaign.id}/policy`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policy),
      });
      if (!res.ok) throw new Error("Gagal menyimpan kebijakan otonomi.");
      await onDataMutated(
        "Kebijakan otonomi diperbarui dan status antrean payout langsung dihitung ulang.",
      );
    } finally {
      setIsSavingPolicy(false);
    }
  }

  async function addException(e: React.FormEvent) {
    e.preventDefault();
    setExcError(null);
    setIsAddingExc(true);
    try {
      const res = await fetch("/api/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign.id,
          ruleCode: newRuleCode,
          exceptionPattern: newPattern,
          rationale: newRationale,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal menambah memori pengecualian.");
      setNewPattern("");
      setNewRationale("");
      await onDataMutated("Brand Exception Memory baru aktif untuk audit berikutnya.");
    } catch (err) {
      setExcError(err instanceof Error ? err.message : "Gagal menyimpan pengecualian.");
    } finally {
      setIsAddingExc(false);
    }
  }

  async function revokeException(id: string) {
    const res = await fetch(`/api/exceptions?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await onDataMutated("Pengecualian brand dicabut dan dicatat ke Audit Log.");
    }
  }

  async function triggerRollback(auditId: string) {
    setBusyAuditId(auditId);
    try {
      const res = await fetch(`/api/approvals/${auditId}/rollback`, { method: "POST" });
      if (res.ok) {
        await onDataMutated("Rollback berhasil: state dikembalikan ke posisi sebelum eksekusi.");
      }
    } finally {
      setBusyAuditId(null);
    }
  }

  return (
    <section className="stack-lg" aria-labelledby="policies-heading">
      <div className="stack-sm">
        <h1 id="policies-heading">Kebijakan Otonomi, Memori Brand &amp; Audit Log</h1>
        <p className="muted">
          Sesuaikan batas kewenangan agen AI secara transparan. Setiap perubahan kebijakan, override pengecualian, dan keputusan HITL tercatat permanen dengan opsi Rollback.
        </p>
      </div>

      <div className="split-even">
        {/* Left: Autonomy Policy Sliders + 3-State Theme Selector */}
        <div className="stack-md">
          <form className="surface-card stack-md" onSubmit={savePolicy}>
            <h2>Slider Kebijakan Otonomi Agen</h2>

            <div className="field-group">
              <div className="row-between">
                <label htmlFor="slider-score" className="field-label">
                  Skor Minimum Auto-Approve Konten
                </label>
                <span className="mono" style={{ fontWeight: 600 }}>
                  {policy.minAutoApproveScore} / 100
                </span>
              </div>
              <input
                id="slider-score"
                type="range"
                min={70}
                max={100}
                step={1}
                value={policy.minAutoApproveScore}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, minAutoApproveScore: Number(e.target.value) }))
                }
              />
            </div>

            <div className="field-group">
              <div className="row-between">
                <label htmlFor="slider-payout" className="field-label">
                  Batas Maksimum Auto-Queue Payout
                </label>
                <span className="mono" style={{ fontWeight: 600 }}>
                  {formatRp(policy.maxAutoQueuePayoutIdr)}
                </span>
              </div>
              <input
                id="slider-payout"
                type="range"
                min={100000}
                max={2000000}
                step={50000}
                value={policy.maxAutoQueuePayoutIdr}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, maxAutoQueuePayoutIdr: Number(e.target.value) }))
                }
              />
            </div>

            <div className="field-group">
              <div className="row-between">
                <label htmlFor="slider-return" className="field-label">
                  Ambang Return Spike Anomali
                </label>
                <span className="mono" style={{ fontWeight: 600 }}>
                  {policy.maxReturnRatePct}%
                </span>
              </div>
              <input
                id="slider-return"
                type="range"
                min={5}
                max={50}
                step={1}
                value={policy.maxReturnRatePct}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, maxReturnRatePct: Number(e.target.value) }))
                }
              />
            </div>

            <label
              htmlFor="chk-phase-a"
              className="row-wrap"
              style={{ alignItems: "center", fontWeight: 600, fontSize: "0.875rem" }}
            >
              <input
                id="chk-phase-a"
                type="checkbox"
                checked={policy.requireApprovedPhaseAForPayout}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    requireApprovedPhaseAForPayout: e.target.checked,
                  }))
                }
              />
              <span>Wajibkan draf Fase A berstatus disetujui sebelum pencairan payout</span>
            </label>

            <button type="submit" className="btn btn-brand" disabled={isSavingPolicy}>
              {isSavingPolicy ? "Menyimpan..." : "Simpan & Hitung Ulang Antrean"}
            </button>
          </form>

          {/* 3-State Color Scheme Settings Surface (modern-web-guidance: dark-mode-toggle) */}
          <div className="surface-card stack-md">
            <h2>Preferensi Tampilan (Tema)</h2>
            <p className="text-sm muted">
              Atur tema permanen untuk ruang kerja ini atau ikuti preferensi sistem perangkat Anda.
            </p>
            <div className="filter-bar" role="radiogroup" aria-label="Pilih skema warna antarmuka">
              {[
                {
                  value: "system" as const,
                  label: `Sistem (Saat ini ${systemScheme === "dark" ? "Gelap" : "Terang"})`,
                },
                { value: "light" as const, label: "Terang" },
                { value: "dark" as const, label: "Gelap" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={themeSetting === opt.value}
                  className="filter-pill"
                  onClick={() => onChangeThemeSetting(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Brand Exception Memory + Immutable Audit Log */}
        <div className="stack-md">
          <div className="surface-card stack-md">
            <h2>Brand Exception Memory ({exceptions.length})</h2>
            <p className="text-sm muted">
              Pola frasa yang disetujui manusia dibaca ulang oleh agen pada audit berikutnya agar tidak memicu false positive berulang.
            </p>

            {exceptions.length === 0 ? (
              <div className="empty-state">
                <p className="muted">Belum ada pengecualian brand aktif.</p>
              </div>
            ) : (
              <div className="stack-sm">
                {exceptions.map((exc) => (
                  <div key={exc.id} className="surface-subtle row-between">
                    <div className="stack-sm" style={{ gap: "0.2rem" }}>
                      <div className="row-wrap">
                        <span className="status-chip mono">{exc.ruleCode}</span>
                        <strong className="text-sm">&ldquo;{exc.exceptionPattern}&rdquo;</strong>
                      </div>
                      <span className="text-xs muted">{exc.rationale}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void revokeException(exc.id)}
                    >
                      Cabut
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form className="stack-sm" onSubmit={addException}>
              <h3>Tambah Pengecualian Baru</h3>
              {excError && (
                <div className="alert-box alert-error" role="alert">
                  <span>{excError}</span>
                </div>
              )}
              <div className="field-group">
                <label htmlFor="exc-rule" className="field-label">
                  Kode Aturan
                </label>
                <select
                  id="exc-rule"
                  className="select"
                  value={newRuleCode}
                  onChange={(e) => setNewRuleCode(e.target.value)}
                >
                  <option value="SEMANTIC_HYPERBOLE_FILTER">SEMANTIC_HYPERBOLE_FILTER</option>
                  <option value="BPOM_OVERCLAIM_PERMANENT">BPOM_OVERCLAIM_PERMANENT</option>
                  <option value="ANY">ANY (Umum)</option>
                </select>
              </div>
              <div className="field-group">
                <label htmlFor="exc-pattern" className="field-label">
                  Frasa Pengecualian (min. 6 karakter)
                </label>
                <input
                  id="exc-pattern"
                  className="input"
                  placeholder="Contoh: kulit tampak lebih glowing sehat"
                  value={newPattern}
                  onChange={(e) => setNewPattern(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
              <div className="field-group">
                <label htmlFor="exc-rationale" className="field-label">
                  Alasan Persetujuan Brand Manager
                </label>
                <input
                  id="exc-rationale"
                  className="input"
                  placeholder="Contoh: Diizinkan bila diikuti penjelasan pemakaian rutin"
                  value={newRationale}
                  onChange={(e) => setNewRationale(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={isAddingExc}>
                {isAddingExc ? "Menyimpan..." : "Simpan ke Memori Brand"}
              </button>
            </form>
          </div>

          {/* Immutable Audit Log + Rollback */}
          <div className="surface-card stack-md">
            <h2>Immutable Audit Log ({auditLogs.length})</h2>
            <div className="stack-sm">
              {auditLogs.slice(0, 12).map((log) => (
                <div key={log.id} className="surface-subtle row-between">
                  <div className="stack-sm" style={{ gap: "0.2rem", flex: "1 1 220px" }}>
                    <div className="row-wrap">
                      <span className="status-chip mono">{log.actorType}</span>
                      <span className="text-xs mono muted">{log.eventType}</span>
                    </div>
                    <p className="text-sm">{log.summary}</p>
                    <span className="text-xs mono muted">
                      {new Date(log.createdAt).toLocaleTimeString("id-ID")} · {log.actorId}
                    </span>
                  </div>
                  {log.reversible && !log.rolledBack && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={busyAuditId === log.id}
                      onClick={() => void triggerRollback(log.id)}
                    >
                      {busyAuditId === log.id ? "Membatalkan..." : "Rollback"}
                    </button>
                  )}
                  {log.rolledBack && (
                    <span className="status-chip mono">Sudah Di-Rollback</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

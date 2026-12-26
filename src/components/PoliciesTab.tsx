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
  readonly themeSetting: "dark" | "light" | "system";
  readonly systemScheme: "light" | "dark";
  readonly onChangeThemeSetting: (next: "dark" | "light" | "system") => void;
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
      if (!res.ok) throw new Error("Gagal menyimpan pengaturan kebijakan.");
      await onDataMutated(
        "Kebijakan otomatisasi diperbarui dan status antrean pencairan langsung disesuaikan.",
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
      if (!res.ok) throw new Error(data.message || "Gagal menambah daftar pengecualian.");
      setNewPattern("");
      setNewRationale("");
      await onDataMutated("Pengecualian aturan brand baru telah aktif.");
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
      await onDataMutated("Pengecualian aturan dicabut dan tercatat di Riwayat Audit.");
    }
  }

  async function triggerRollback(auditId: string) {
    setBusyAuditId(auditId);
    try {
      const res = await fetch(`/api/approvals/${auditId}/rollback`, { method: "POST" });
      if (res.ok) {
        await onDataMutated("Pembatalan berhasil: status dikembalikan ke kondisi sebelumnya.");
      }
    } finally {
      setBusyAuditId(null);
    }
  }

  return (
    <section className="stack-lg" aria-labelledby="governance-heading">
      <div className="stack-xs">
        <h1 id="governance-heading">Kebijakan Otomatisasi &amp; Riwayat Audit</h1>
        <p className="text-sm muted">
          Atur ambang batas persetujuan otomatis untuk review klip dan pencairan komisi, kelola pengecualian kalimat brand, serta pantau seluruh riwayat keputusan.
        </p>
      </div>

      <div className="split-even">
        <div className="stack-md">
          <form className="card stack-md" onSubmit={savePolicy}>
            <h2>Batas Persetujuan Otomatis</h2>

            <div className="field-group">
              <div className="row-between">
                <label htmlFor="slider-score" className="field-label">
                  Skor Minimum Lolos Review Otomatis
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
                  Batas Nominal Pencairan Tanpa Persetujuan Manual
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
                  Ambang Peringatan Rasio Retur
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
              style={{ alignItems: "center", fontWeight: 600, fontSize: "0.84375rem" }}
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
              <span>Wajibkan klip kreator lolos review sebelum pencairan komisi</span>
            </label>

            <button type="submit" className="btn btn-emerald" disabled={isSavingPolicy}>
              {isSavingPolicy ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          </form>

          <div className="card stack-md">
            <h2>Preferensi Tampilan</h2>
            <p className="text-xs muted">
              Pilih mode warna yang paling nyaman untuk ruang kerja Anda.
            </p>
            <div className="segmented-group" role="radiogroup" aria-label="Pilih mode tampilan">
              {[
                { value: "dark" as const, label: "Gelap" },
                { value: "light" as const, label: "Terang" },
                {
                  value: "system" as const,
                  label: `Sistem (${systemScheme === "dark" ? "Gelap" : "Terang"})`,
                },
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

        <div className="stack-md">
          <div className="card stack-md">
            <h2>Daftar Pengecualian Kalimat Brand ({exceptions.length})</h2>
            <p className="text-xs muted">
              Frasa yang diizinkan di sini akan otomatis dikenali aman pada pemeriksaan klip berikutnya.
            </p>

            {exceptions.length === 0 ? (
              <div className="empty-state">
                <p className="text-sm muted">Belum ada pengecualian kalimat aktif.</p>
              </div>
            ) : (
              <div className="stack-sm">
                {exceptions.map((exc) => (
                  <div key={exc.id} className="card-elevated row-between">
                    <div className="stack-xs">
                      <strong className="text-sm">&ldquo;{exc.exceptionPattern}&rdquo;</strong>
                      <span className="text-xs muted">{exc.rationale}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void revokeException(exc.id)}
                    >
                      Hapus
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
                  Kategori Aturan
                </label>
                <select
                  id="exc-rule"
                  className="select"
                  value={newRuleCode}
                  onChange={(e) => setNewRuleCode(e.target.value)}
                >
                  <option value="SEMANTIC_HYPERBOLE_FILTER">Gaya Bahasa &amp; Hiperbola</option>
                  <option value="BPOM_OVERCLAIM_PERMANENT">Klaim Manfaat Produk</option>
                  <option value="ANY">Umum</option>
                </select>
              </div>
              <div className="field-group">
                <label htmlFor="exc-pattern" className="field-label">
                  Frasa yang Diizinkan (min. 6 karakter)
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
                  Catatan Persetujuan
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
                {isAddingExc ? "Menyimpan..." : "Simpan Pengecualian"}
              </button>
            </form>
          </div>

          <div className="card stack-md">
            <h2>Riwayat Audit Aktivitas ({auditLogs.length})</h2>
            <div className="stack-sm">
              {auditLogs.slice(0, 12).map((log) => (
                <div key={log.id} className="card-elevated row-between">
                  <div className="stack-xs" style={{ flex: "1 1 220px" }}>
                    <div className="row-wrap">
                      <span className="chip">{log.actorId}</span>
                      <span className="text-xs mono muted">
                        {new Date(log.createdAt).toLocaleTimeString("id-ID")}
                      </span>
                    </div>
                    <p className="text-xs text-secondary">{log.summary}</p>
                  </div>
                  {log.reversible && !log.rolledBack && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={busyAuditId === log.id}
                      onClick={() => void triggerRollback(log.id)}
                    >
                      {busyAuditId === log.id ? "Membatalkan..." : "Batalkan"}
                    </button>
                  )}
                  {log.rolledBack && <span className="chip">Dibatalkan</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

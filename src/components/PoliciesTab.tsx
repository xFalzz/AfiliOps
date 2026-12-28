"use client";

import { useState } from "react";
import type { AutonomyPolicy, BrandExceptionRecord, CampaignRecord } from "@/db/types";
import { labelRuleCode } from "@/lib/labels";
import { getRulebookPreset } from "@/services/compliance/rulebooks";
import { formatRp } from "./types";

interface PoliciesTabProps {
  readonly campaign: CampaignRecord;
  readonly exceptions: readonly BrandExceptionRecord[];
  readonly themeSetting: "system" | "light" | "dark";
  readonly systemScheme: "light" | "dark";
  readonly onChangeThemeSetting: (next: "system" | "light" | "dark") => void;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

export function PoliciesTab({
  campaign,
  exceptions,
  themeSetting,
  systemScheme,
  onChangeThemeSetting,
  onDataMutated,
}: PoliciesTabProps) {
  const [policy, setPolicy] = useState<AutonomyPolicy>(campaign.autonomyPolicy);
  const [isPublic, setIsPublic] = useState<boolean>(Boolean(campaign.isPublic));
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);
  const [policyError, setPolicyError] = useState<string | null>(null);

  const [newRuleCode, setNewRuleCode] = useState("SEMANTIC_HYPERBOLE_FILTER");
  const [newPattern, setNewPattern] = useState("");
  const [newRationale, setNewRationale] = useState("");
  const [excError, setExcError] = useState<string | null>(null);
  const [isAddingExc, setIsAddingExc] = useState(false);

  async function savePolicy(e: React.FormEvent) {
    e.preventDefault();
    setPolicyError(null);
    setIsSavingPolicy(true);
    try {
      const res = await fetch(`/api/campaigns/${campaign.id}/policy`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...policy, isPublic }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal menyimpan pengaturan.");
      await onDataMutated(
        "Pengaturan aturan kampanye diperbarui dan status komisi otomatis disesuaikan.",
      );
    } catch (err) {
      setPolicyError(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.");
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
      if (!res.ok) throw new Error(data.message || "Gagal menambahkan pengecualian.");
      setNewPattern("");
      setNewRationale("");
      await onDataMutated("Pengecualian kalimat brand berhasil disimpan.");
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
      await onDataMutated("Pengecualian kalimat dicabut dari aturan aktif.");
    }
  }

  return (
    <section className="dashboard-split-even" aria-label="Aturan dan preferensi brand">
      <div className="stack-md">
        <form className="surface-card stack-md" onSubmit={savePolicy}>
          <div className="stack-xs">
            <h2>Batas Persetujuan &amp; Akses Kampanye</h2>
            <p className="text-sm muted">
              Atur kapan video lolos otomatis, batas pencairan komisi, serta apakah kampanye ini
              terbuka untuk lamaran kreator publik.
            </p>
          </div>

          {policyError && (
            <div className="alert-box alert-error" role="alert">
              <span>{policyError}</span>
            </div>
          )}

          <div className="field-group">
            <div className="row-between">
              <label htmlFor="slider-score" className="field-label">
                Skor Minimum Video Lolos Otomatis
              </label>
              <span className="mono" style={{ fontWeight: 700 }}>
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
                Batas Maksimal Pembayaran Otomatis
              </label>
              <span className="mono" style={{ fontWeight: 700 }}>
                {formatRp(policy.maxAutoQueuePayoutIdr)}
              </span>
            </div>
            <input
              id="slider-payout"
              type="range"
              min={100_000}
              max={5_000_000}
              step={100_000}
              value={policy.maxAutoQueuePayoutIdr}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, maxAutoQueuePayoutIdr: Number(e.target.value) }))
              }
            />
          </div>

          <div className="field-group">
            <div className="row-between">
              <label htmlFor="slider-return" className="field-label">
                Batas Maksimal Tingkat Retur
              </label>
              <span className="mono" style={{ fontWeight: 700 }}>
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

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={policy.requireApprovedPhaseAForPayout}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, requireApprovedPhaseAForPayout: e.target.checked }))
              }
            />
            <span className="text-sm">
              Pastikan video sudah disetujui sebelum komisi kreator boleh dicairkan
            </span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
            />
            <span className="text-sm">
              Buka sebagai <strong>Kampanye Publik</strong> agar kreator baru dapat melihat dan melamar bergabung
            </span>
          </label>

          <div className="surface-subtle stack-xs">
            <strong className="text-xs">Ringkasan Dampak Pengaturan</strong>
            <p className="text-xs muted">
              Video skor <strong>&ge; {policy.minAutoApproveScore}</strong> lolos otomatis.
              Pencairan hingga <strong>{formatRp(policy.maxAutoQueuePayoutIdr)}</strong> siap cair
              selama retur <strong>&le; {policy.maxReturnRatePct}%</strong>. Status akses:{" "}
              <strong>{isPublic ? "Terbuka untuk Lamaran Publik" : "Privat (Khusus Kode Undangan)"}</strong>.
            </p>
            <p className="text-xs muted">
              <strong>Standar Produk Aktif:</strong> {getRulebookPreset(campaign.rulebookPreset).name}
            </p>
          </div>

          <button type="submit" className="btn btn-primary" disabled={isSavingPolicy}>
            {isSavingPolicy ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
        </form>

        <div className="surface-card stack-sm">
          <h2>Tampilan Layar</h2>
          <p className="text-sm muted">
            Tema perangkat Anda saat ini: <strong>{systemScheme === "dark" ? "Gelap" : "Terang"}</strong>.
          </p>
          <div className="filter-bar" role="radiogroup" aria-label="Pilihan tema tampilan">
            {(
              [
                { id: "system", label: "Ikuti Perangkat" },
                { id: "light", label: "Terang" },
                { id: "dark", label: "Gelap" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                className="filter-pill"
                aria-checked={themeSetting === opt.id}
                onClick={() => onChangeThemeSetting(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="surface-card stack-md">
        <div className="stack-xs">
          <h2>Daftar Pengecualian Kalimat ({exceptions.length})</h2>
          <p className="text-sm muted">
            Tambahkan ungkapan tertentu (minimal 6 huruf) yang memang diizinkan brand Anda agar
            tidak dianggap sebagai pelanggaran pada pemeriksaan video berikutnya.
          </p>
        </div>

        <form className="surface-subtle stack-sm" onSubmit={addException}>
          {excError && (
            <div className="alert-box alert-error" role="alert">
              <span>{excError}</span>
            </div>
          )}

          <div className="field-group">
            <label htmlFor="exc-rule" className="field-label">
              Jenis Aturan yang Dikecualikan
            </label>
            <select
              id="exc-rule"
              className="select"
              value={newRuleCode}
              onChange={(e) => setNewRuleCode(e.target.value)}
            >
              <option value="SEMANTIC_HYPERBOLE_FILTER">Hiperbola &amp; Bahasa Gaul</option>
              <option value="BPOM_OVERCLAIM_PERMANENT">Klaim Hasil Instan / Permanen</option>
              <option value="BPOM_MEDICAL_CLAIM">Klaim Medis / Penyakit</option>
              <option value="ANY">Semua Aturan Produk</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="exc-pattern" className="field-label">
              Kalimat yang Diizinkan (minimal 6 huruf)
            </label>
            <input
              id="exc-pattern"
              type="text"
              className="input"
              placeholder="Contoh: terasa sejuk di kulit"
              value={newPattern}
              onChange={(e) => setNewPattern(e.target.value)}
              minLength={6}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="exc-rationale" className="field-label">
              Alasan Diizinkan
            </label>
            <input
              id="exc-rationale"
              type="text"
              className="input"
              placeholder="Contoh: Sesuai gaya penyampaian kampanye ini"
              value={newRationale}
              onChange={(e) => setNewRationale(e.target.value)}
              minLength={6}
              required
            />
          </div>

          <button type="submit" className="btn btn-brand btn-sm" disabled={isAddingExc}>
            {isAddingExc ? "Menyimpan..." : "Tambah Pengecualian"}
          </button>
        </form>

        {exceptions.length === 0 ? (
          <p className="text-sm muted">
            Belum ada pengecualian kalimat aktif pada kampanye ini.
          </p>
        ) : (
          <div className="divider-list">
            {exceptions.map((exc) => (
              <div key={exc.id} className="divider-item row-between">
                <div className="stack-xs">
                  <div className="row-wrap">
                    <span className="status-chip">{labelRuleCode(exc.ruleCode)}</span>
                    <strong className="text-sm">&ldquo;{exc.exceptionPattern}&rdquo;</strong>
                  </div>
                  <p className="text-xs muted">
                    {exc.rationale} · dicatat oleh {exc.approvedBy}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => void revokeException(exc.id)}
                >
                  Hapus
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

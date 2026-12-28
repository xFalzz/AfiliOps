"use client";

import { useEffect, useRef, useState } from "react";
import { labelPlatform } from "@/lib/labels";
import {
  normalizeSocialPlatformId,
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
  type SocialAccountDraft,
} from "@/lib/social-platforms";
import { SocialAccountsPicker, SocialLinksBadges } from "./SocialPlatformUi";
import { formatRp, type SerializedCreatorDto } from "./types";

interface CreatorsTabProps {
  readonly creators: readonly SerializedCreatorDto[];
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

export function CreatorsTab({ creators, onDataMutated }: CreatorsTabProps) {
  const [displayName, setDisplayName] = useState("");
  const [tier, setTier] = useState("Kreator Mikro");
  const [createSocials, setCreateSocials] = useState<SocialAccountDraft[]>([
    { platform: "tiktok_shop", username: "" },
  ]);
  const [baseFeeIdr, setBaseFeeIdr] = useState("0");
  const [commissionPct, setCommissionPct] = useState("10");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit Creator modal state
  const editDialogRef = useRef<HTMLDialogElement | null>(null);
  const [editingCreator, setEditingCreator] = useState<SerializedCreatorDto | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editTier, setEditTier] = useState("Kreator Mikro");
  const [editSocials, setEditSocials] = useState<SocialAccountDraft[]>([
    { platform: "tiktok_shop", username: "" },
  ]);
  const [editBaseFeeIdr, setEditBaseFeeIdr] = useState("0");
  const [editCommissionPct, setEditCommissionPct] = useState("10");
  const [isUpdating, setIsUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    const dlg = editDialogRef.current;
    if (!dlg) return;
    if (editingCreator && !dlg.open) {
      dlg.showModal();
    } else if (!editingCreator && dlg.open) {
      dlg.close();
    }
  }, [editingCreator]);

  function openEditModal(creator: SerializedCreatorDto) {
    setEditError(null);
    setEditingCreator(creator);
    setEditDisplayName(creator.displayName);
    setEditTier(creator.tier);
    const resolved = resolveSocialAccountsWithFallback(
      creator.socialAccounts,
      creator.platform,
      creator.handle,
    );
    setEditSocials(
      resolved.length > 0
        ? resolved.map((acc) => ({ platform: acc.platform, username: acc.username }))
        : [
            {
              platform: normalizeSocialPlatformId(creator.platform),
              username: creator.handle.replace(/^@+/, ""),
            },
          ],
    );
    setEditBaseFeeIdr(String(creator.defaultBaseFeeIdr ?? "0"));
    setEditCommissionPct((creator.defaultCommissionBps / 100).toFixed(1));
  }

  const filtered = creators.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const matchesSocial = (c.socialAccounts ?? []).some(
      (s) =>
        s.handle.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        labelPlatform(s.platform).toLowerCase().includes(q),
    );
    return (
      c.handle.toLowerCase().includes(q) ||
      c.displayName.toLowerCase().includes(q) ||
      labelPlatform(c.platform).toLowerCase().includes(q) ||
      c.tier.toLowerCase().includes(q) ||
      matchesSocial
    );
  });

  async function handleCreateCreator(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const cleanSocials = sanitizeSocialAccounts(createSocials);
    if (cleanSocials.length === 0) {
      setErrorMsg("Pilih minimal satu platform sosial media dan isi username kreator.");
      return;
    }

    setIsSaving(true);
    try {
      const pctNum = Number(commissionPct);
      const bps = Number.isFinite(pctNum) ? Math.round(pctNum * 100) : 1000;
      const res = await fetch("/api/creators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle: cleanSocials[0]!.handle,
          displayName: displayName.trim(),
          tier: tier.trim(),
          platform: cleanSocials[0]!.platform,
          socialAccounts: cleanSocials,
          defaultBaseFeeIdr: baseFeeIdr.replace(/[^0-9]/g, "") || "0",
          defaultCommissionBps: bps,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Gagal mendaftarkan kreator.");
      }
      setDisplayName("");
      setCreateSocials([{ platform: "tiktok_shop", username: "" }]);
      setBaseFeeIdr("0");
      setCommissionPct("10");
      await onDataMutated(`Kreator ${data.creator.handle} berhasil ditambahkan.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan kreator.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleUpdateCreator(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCreator) return;
    setEditError(null);
    const cleanSocials = sanitizeSocialAccounts(editSocials);
    if (cleanSocials.length === 0) {
      setEditError("Pilih minimal satu platform sosial media dan isi username kreator.");
      return;
    }

    setIsUpdating(true);
    try {
      const pctNum = Number(editCommissionPct);
      const bps = Number.isFinite(pctNum) ? Math.round(pctNum * 100) : 1000;
      const res = await fetch("/api/creators", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingCreator.id,
          displayName: editDisplayName.trim(),
          tier: editTier.trim(),
          platform: cleanSocials[0]!.platform,
          socialAccounts: cleanSocials,
          defaultBaseFeeIdr: editBaseFeeIdr.replace(/[^0-9]/g, "") || "0",
          defaultCommissionBps: bps,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Gagal memperbarui data kreator.");
      }
      const handleLabel = editingCreator.handle;
      setEditingCreator(null);
      await onDataMutated(`Profil, sosial media, dan tarif ${handleLabel} berhasil diperbarui.`);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Gagal memperbarui data kreator.");
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleDeleteCreator(id: string, creatorHandle: string) {
    setDeletingId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/creators?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Gagal menghapus kreator.");
      }
      await onDataMutated(`Kreator ${creatorHandle} berhasil dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus kreator.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="dashboard-split-asymmetric" aria-label="Daftar kreator afiliasi">
      <div className="surface-card stack-md">
        <div className="row-between">
          <div>
            <h2>Kreator Terdaftar ({creators.length})</h2>
            <p className="text-sm muted">
              Klik lencana sosial media untuk membuka profil resmi kreator secara langsung. Fee tetap
              dan komisi otomatis dipakai saat menghitung laporan penjualan.
            </p>
          </div>
          <div className="field-group" style={{ minWidth: "210px" }}>
            <label htmlFor="creator-search" className="sr-only">
              Cari kreator
            </label>
            <input
              id="creator-search"
              type="search"
              className="input"
              placeholder="Cari akun, nama, atau sosmed..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {errorMsg && (
          <div className="alert-box alert-error" role="alert">
            <span>{errorMsg}</span>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>{creators.length === 0 ? "Belum ada kreator terdaftar" : "Tidak ditemukan"}</h3>
            <p className="text-sm muted">
              {creators.length === 0
                ? "Tambahkan kreator pertama Anda melalui formulir di samping, atau bagikan Kode Undangan Brand di menu Tim & Undangan."
                : "Coba ubah kata kunci pencarian Anda."}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kreator</th>
                  <th>Sosial Media (Klik untuk Kunjungi)</th>
                  <th>Kategori</th>
                  <th className="num">Fee Tetap</th>
                  <th className="num">Komisi</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const accounts = resolveSocialAccountsWithFallback(
                    c.socialAccounts,
                    c.platform,
                    c.handle,
                  );
                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="stack-xs">
                          <strong>{c.displayName}</strong>
                          <span className="text-xs muted mono">{c.handle}</span>
                        </div>
                      </td>
                      <td>
                        <SocialLinksBadges accounts={accounts} />
                      </td>
                      <td>{c.tier}</td>
                      <td className="num mono">{formatRp(c.defaultBaseFeeIdr)}</td>
                      <td className="num mono">{(c.defaultCommissionBps / 100).toFixed(1)}%</td>
                      <td>
                        <div className="row-wrap">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openEditModal(c)}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={deletingId === c.id}
                            onClick={() => void handleDeleteCreator(c.id, c.handle)}
                          >
                            {deletingId === c.id ? "Menghapus..." : "Hapus"}
                          </button>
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

      <form className="surface-card stack-md sticky-side" onSubmit={handleCreateCreator}>
        <div className="stack-xs">
          <h2>Tambah Kreator Baru</h2>
          <p className="text-sm muted">
            Pilih satu atau lebih sosial media kreator beserta tarif komisinya agar tautan profil dan
            perhitungan pembayaran selalu akurat.
          </p>
        </div>

        <div className="field-group">
          <label htmlFor="creator-display-name" className="field-label">
            Nama Lengkap
          </label>
          <input
            id="creator-display-name"
            type="text"
            className="input"
            placeholder="Nama kreator"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
        </div>

        <SocialAccountsPicker
          idPrefix="create-creator-social"
          value={createSocials}
          onChange={setCreateSocials}
          compact
        />

        <div className="field-group">
          <label htmlFor="creator-tier" className="field-label">
            Kategori Kreator
          </label>
          <select
            id="creator-tier"
            className="select"
            value={tier}
            onChange={(e) => setTier(e.target.value)}
          >
            <option value="Kreator Nano">Kreator Nano</option>
            <option value="Kreator Mikro">Kreator Mikro</option>
            <option value="Kreator Menengah">Kreator Menengah</option>
            <option value="Kreator Utama">Kreator Utama</option>
          </select>
        </div>

        <div className="form-grid-2">
          <div className="field-group">
            <label htmlFor="creator-base-fee" className="field-label">
              Fee Tetap (Rupiah)
            </label>
            <input
              id="creator-base-fee"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              className="input mono"
              value={baseFeeIdr}
              onChange={(e) => setBaseFeeIdr(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="creator-commission" className="field-label">
              Komisi Penjualan (%)
            </label>
            <input
              id="creator-commission"
              type="number"
              inputMode="decimal"
              min={0}
              max={50}
              step={0.5}
              className="input mono"
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              required
            />
          </div>
        </div>

        <button type="submit" className="btn btn-brand btn-block" disabled={isSaving}>
          {isSaving ? "Menyimpan..." : "Simpan Kreator"}
        </button>
      </form>

      {/* Edit Creator Socials, Rate & Profile Dialog */}
      <dialog
        ref={editDialogRef}
        className="modal-dialog"
        aria-labelledby="edit-creator-dialog-title"
        onClose={() => setEditingCreator(null)}
      >
        <form className="stack-md" onSubmit={handleUpdateCreator}>
          <div className="row-between">
            <div>
              <h2 id="edit-creator-dialog-title">
                Ubah Profil &amp; Tarif {editingCreator?.handle}
              </h2>
              <p className="text-xs muted">
                Perbarui tautan sosial media dan kesepakatan tarif kreator pada brand ini.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setEditingCreator(null)}
            >
              Tutup
            </button>
          </div>

          {editError && (
            <div className="alert-box alert-error" role="alert">
              <span>{editError}</span>
            </div>
          )}

          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="edit-creator-name" className="field-label">
                Nama Lengkap
              </label>
              <input
                id="edit-creator-name"
                type="text"
                className="input"
                value={editDisplayName}
                onChange={(e) => setEditDisplayName(e.target.value)}
                required
                minLength={2}
              />
            </div>

            <div className="field-group">
              <label htmlFor="edit-creator-tier" className="field-label">
                Kategori Kreator
              </label>
              <select
                id="edit-creator-tier"
                className="select"
                value={editTier}
                onChange={(e) => setEditTier(e.target.value)}
              >
                <option value="Kreator Nano">Kreator Nano</option>
                <option value="Kreator Mikro">Kreator Mikro</option>
                <option value="Kreator Menengah">Kreator Menengah</option>
                <option value="Kreator Utama">Kreator Utama</option>
              </select>
            </div>
          </div>

          <SocialAccountsPicker
            idPrefix="edit-creator-social"
            value={editSocials}
            onChange={setEditSocials}
            compact
            label="Akun Sosial Media Kreator"
          />

          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="edit-creator-fee" className="field-label">
                Fee Tetap (Rupiah)
              </label>
              <input
                id="edit-creator-fee"
                type="number"
                inputMode="numeric"
                min={0}
                step={10000}
                className="input mono"
                value={editBaseFeeIdr}
                onChange={(e) => setEditBaseFeeIdr(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="edit-creator-comm" className="field-label">
                Komisi Penjualan (%)
              </label>
              <input
                id="edit-creator-comm"
                type="number"
                inputMode="decimal"
                min={0}
                max={50}
                step={0.5}
                className="input mono"
                value={editCommissionPct}
                onChange={(e) => setEditCommissionPct(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="row-wrap" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn"
              onClick={() => setEditingCreator(null)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={isUpdating}>
              {isUpdating ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

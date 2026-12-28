"use client";

import { useEffect, useRef, useState } from "react";
import { labelPlatform } from "@/lib/labels";
import { formatRp, type SerializedCreatorDto } from "./types";

interface CreatorsTabProps {
  readonly creators: readonly SerializedCreatorDto[];
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

export function CreatorsTab({ creators, onDataMutated }: CreatorsTabProps) {
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [tier, setTier] = useState("Kreator Mikro");
  const [platform, setPlatform] = useState("tiktok_shop");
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
  const [editPlatform, setEditPlatform] = useState("tiktok_shop");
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
    setEditPlatform(creator.platform);
    setEditBaseFeeIdr(String(creator.defaultBaseFeeIdr ?? "0"));
    setEditCommissionPct((creator.defaultCommissionBps / 100).toFixed(1));
  }

  const filtered = creators.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.handle.toLowerCase().includes(q) ||
      c.displayName.toLowerCase().includes(q) ||
      labelPlatform(c.platform).toLowerCase().includes(q) ||
      c.tier.toLowerCase().includes(q)
    );
  });

  async function handleCreateCreator(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setIsSaving(true);
    try {
      const pctNum = Number(commissionPct);
      const bps = Number.isFinite(pctNum) ? Math.round(pctNum * 100) : 1000;
      const res = await fetch("/api/creators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle: handle.trim(),
          displayName: displayName.trim(),
          tier: tier.trim(),
          platform,
          defaultBaseFeeIdr: baseFeeIdr.replace(/[^0-9]/g, "") || "0",
          defaultCommissionBps: bps,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Gagal mendaftarkan kreator.");
      }
      setHandle("");
      setDisplayName("");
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
          platform: editPlatform,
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
      await onDataMutated(`Tarif dan profil kreator ${handleLabel} berhasil diperbarui.`);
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
              Fee tetap dan persentase komisi di sini otomatis dipakai saat menghitung laporan
              penjualan brand ini.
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
              placeholder="Cari akun atau nama..."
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
                  <th>Akun Kreator</th>
                  <th>Nama</th>
                  <th>Platform</th>
                  <th>Kategori</th>
                  <th className="num">Fee Tetap</th>
                  <th className="num">Komisi</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {c.handle}
                    </td>
                    <td>{c.displayName}</td>
                    <td>{labelPlatform(c.platform)}</td>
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
                          Ubah Tarif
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className="surface-card stack-md sticky-side" onSubmit={handleCreateCreator}>
        <div className="stack-xs">
          <h2>Tambah Kreator Baru</h2>
          <p className="text-sm muted">
            Atur profil dan kesepakatan komisi kreator agar perhitungan pembayaran selalu konsisten.
          </p>
        </div>

        <div className="field-group">
          <label htmlFor="creator-handle" className="field-label">
            Nama Akun Media Sosial
          </label>
          <input
            id="creator-handle"
            type="text"
            className="input mono"
            placeholder="@namakreator"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            required
          />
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

        <div className="form-grid-2">
          <div className="field-group">
            <label htmlFor="creator-platform" className="field-label">
              Platform Utama
            </label>
            <select
              id="creator-platform"
              className="select"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
            >
              <option value="tiktok_shop">TikTok Shop</option>
              <option value="shopee_video">Shopee Video</option>
              <option value="instagram_reels">Instagram Reels</option>
              <option value="youtube_shorts">YouTube Shorts</option>
            </select>
          </div>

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

      {/* Edit Creator Rate & Profile Dialog */}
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
                Perubahan berlaku untuk perhitungan komisi periode berikutnya di brand ini.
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

          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="edit-creator-platform" className="field-label">
                Platform Utama
              </label>
              <select
                id="edit-creator-platform"
                className="select"
                value={editPlatform}
                onChange={(e) => setEditPlatform(e.target.value)}
              >
                <option value="tiktok_shop">TikTok Shop</option>
                <option value="shopee_video">Shopee Video</option>
                <option value="instagram_reels">Instagram Reels</option>
                <option value="youtube_shorts">YouTube Shorts</option>
              </select>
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

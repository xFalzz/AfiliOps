"use client";

import { useState } from "react";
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
              Fee tetap dan persentase komisi di sini akan otomatis dipakai saat menghitung laporan
              penjualan.
            </p>
          </div>
          <div className="field-group" style={{ minWidth: "220px" }}>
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
                ? "Tambahkan kreator pertama Anda melalui formulir di samping untuk mulai mencatat video dan komisinya."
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
                    <td style={{ fontWeight: 600 }}>{c.handle}</td>
                    <td>{c.displayName}</td>
                    <td>{labelPlatform(c.platform)}</td>
                    <td>{c.tier}</td>
                    <td className="num tabular-nums">{formatRp(c.defaultBaseFeeIdr)}</td>
                    <td className="num tabular-nums">
                      {(c.defaultCommissionBps / 100).toFixed(1)}%
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={deletingId === c.id}
                        onClick={() => void handleDeleteCreator(c.id, c.handle)}
                      >
                        {deletingId === c.id ? "Menghapus..." : "Hapus"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className="surface-card stack-md" onSubmit={handleCreateCreator}>
        <div className="stack-sm">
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
            className="input"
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
              className="input tabular-nums"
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
              className="input tabular-nums"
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
    </section>
  );
}

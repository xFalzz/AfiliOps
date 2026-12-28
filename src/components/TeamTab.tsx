"use client";

import { useCallback, useEffect, useState } from "react";
import { APP_ROLES, ROLE_META, type AppRole } from "@/lib/roles";

interface TeamMemberDto {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: AppRole;
  readonly creatorHandle: string | null;
  readonly createdAt: string;
}

interface TeamTabProps {
  readonly currentUserId: string;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

const ROLE_CAPABILITIES: readonly { readonly role: AppRole; readonly scope: string }[] = [
  {
    role: "owner",
    scope:
      "Akses penuh: kelola kampanye, setujui pencairan komisi, ubah aturan brand, atur peran tim, dan batalkan aksi.",
  },
  {
    role: "admin",
    scope:
      "Operasional harian: periksa draf video, setujui revisi konten, kelola daftar kreator, dan unggah laporan penjualan.",
  },
  {
    role: "kreator",
    scope:
      "Portal terpadu kreator & afiliator: unggah video, baca revisi per detik, pantau komisi pribadi, dan unduh slip.",
  },
  {
    role: "developer",
    scope:
      "Konsol diagnostik sistem (kesehatan DB, log agen AI, baris tabel) serta izin uji lintas seluruh portal peran.",
  },
];

export function TeamTab({ currentUserId, onDataMutated }: TeamTabProps) {
  const [members, setMembers] = useState<TeamMemberDto[]>([]);
  const [roleFilter, setRoleFilter] = useState<"ALL" | AppRole>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/team", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal memuat daftar tim.");
      setMembers(data.members ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat daftar tim.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadMembers();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadMembers]);

  async function handleRoleChange(userId: string, nextRole: AppRole, name: string) {
    setBusyId(userId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal mengubah peran anggota.");
      await loadMembers();
      await onDataMutated(
        `Peran ${name} berhasil diperbarui menjadi ${ROLE_META[nextRole].label}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengubah peran.");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = members.filter((m) => {
    const matchRole = roleFilter === "ALL" || m.role === roleFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      m.fullName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      (m.creatorHandle ?? "").toLowerCase().includes(q);
    return matchRole && matchSearch;
  });

  const countByRole = (r: AppRole) => members.filter((m) => m.role === r).length;

  return (
    <section className="stack-lg" aria-label="Manajemen tim dan peran">
      <div className="kpi-grid-4">
        <div className="kpi-card">
          <span className="kpi-label">Total Akun Terdaftar</span>
          <span className="kpi-value tabular-nums">{members.length}</span>
          <span className="text-xs muted">Aktif di ruang kerja AfiliOps</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Owner &amp; Admin</span>
          <span className="kpi-value tabular-nums">
            {countByRole("owner")} / {countByRole("admin")}
          </span>
          <span className="text-xs muted">Pengelola brand &amp; operasional</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Kreator &amp; Afiliator</span>
          <span className="kpi-value kpi-value-safe tabular-nums">{countByRole("kreator")}</span>
          <span className="text-xs muted">Mitra konten video &amp; penjualan</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Developer</span>
          <span className="kpi-value tabular-nums">{countByRole("developer")}</span>
          <span className="text-xs muted">Akses konsol teknis &amp; uji lintas portal</span>
        </div>
      </div>

      <div className="dashboard-split-asymmetric">
        <div className="surface-card stack-md">
          <div className="row-between">
            <div>
              <h2>Daftar Pengguna &amp; Peran ({filtered.length})</h2>
              <p className="text-sm muted">
                Atur peran setiap akun agar setiap orang hanya mengakses ruang kerja sesuai
                tugasnya.
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => void loadMembers()}>
              Segarkan Daftar
            </button>
          </div>

          <div className="row-between">
            <div className="filter-bar" role="group" aria-label="Filter peran anggota">
              <button
                type="button"
                className="filter-pill"
                aria-pressed={roleFilter === "ALL"}
                onClick={() => setRoleFilter("ALL")}
              >
                Semua ({members.length})
              </button>
              {APP_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="filter-pill"
                  aria-pressed={roleFilter === r}
                  onClick={() => setRoleFilter(r)}
                >
                  {ROLE_META[r].shortLabel} ({countByRole(r)})
                </button>
              ))}
            </div>
            <label htmlFor="team-search" className="sr-only">
              Cari anggota tim
            </label>
            <input
              id="team-search"
              type="search"
              className="input"
              style={{ maxWidth: "220px" }}
              placeholder="Cari nama atau email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {errorMsg && (
            <div className="alert-box alert-error" role="alert">
              <span>{errorMsg}</span>
            </div>
          )}

          {isLoading ? (
            <div className="stack-sm">
              <div className="skeleton-line" style={{ maxWidth: "40%" }} />
              <div className="skeleton-line" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <h3>{members.length === 0 ? "Belum ada anggota terdaftar" : "Tidak ditemukan"}</h3>
              <p className="text-sm muted">
                {members.length === 0
                  ? "Anggota tim yang mendaftar lewat halaman Daftar akan muncul otomatis di sini."
                  : "Ubah filter peran atau kata kunci pencarian Anda."}
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Akun Kreator</th>
                    <th>Peran Aktif</th>
                    <th>Ubah Peran</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => {
                    const isSelf = m.id === currentUserId;
                    return (
                      <tr key={m.id}>
                        <td>
                          <strong>{m.fullName}</strong>
                          {isSelf && (
                            <span
                              className="status-chip status-safe"
                              style={{ marginInlineStart: "0.5rem" }}
                            >
                              Anda
                            </span>
                          )}
                        </td>
                        <td className="text-sm">{m.email}</td>
                        <td className="text-sm muted">{m.creatorHandle ?? "-"}</td>
                        <td>
                          <span className="status-chip">{ROLE_META[m.role].label}</span>
                        </td>
                        <td>
                          <label htmlFor={`role-select-${m.id}`} className="sr-only">
                            Ubah peran untuk {m.fullName}
                          </label>
                          <select
                            id={`role-select-${m.id}`}
                            className="select select-compact"
                            value={m.role}
                            disabled={busyId === m.id}
                            onChange={(e) =>
                              void handleRoleChange(m.id, e.target.value as AppRole, m.fullName)
                            }
                          >
                            {APP_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_META[r].label}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: 4-Role Access Matrix Reference */}
        <div className="surface-card stack-sm sticky-side">
          <h2>Matriks Hak Akses 4 Peran</h2>
          <p className="text-xs muted">
            Gunakan panduan ini sebelum memindahkan peran anggota tim. Perubahan peran berlaku
            segera pada sesi berikutnya.
          </p>
          <div className="divider-list">
            {ROLE_CAPABILITIES.map((item) => (
              <div key={item.role} className="divider-item stack-xs">
                <div className="row-between">
                  <strong className="text-sm">{ROLE_META[item.role].label}</strong>
                  <span className="status-chip">{ROLE_META[item.role].dashboardPath}</span>
                </div>
                <p className="text-xs muted">{item.scope}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

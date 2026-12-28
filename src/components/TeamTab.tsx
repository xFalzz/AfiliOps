"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  BrandInviteRecord,
  BrandRecord,
  BrandRole,
  CampaignApplicationRecord,
} from "@/db/types";
import { ROLE_META } from "@/lib/roles";
import type { SocialAccountEntry } from "@/lib/social-platforms";
import { SocialLinksBadges } from "./SocialPlatformUi";

interface BrandMemberDto {
  readonly id: string;
  readonly membershipId: string;
  readonly brandId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: BrandRole;
  readonly status: "active" | "suspended";
  readonly creatorHandle: string | null;
  readonly socialAccounts: readonly SocialAccountEntry[];
  readonly joinedAt: string;
}

interface TeamTabProps {
  readonly currentUserId: string;
  readonly canManageRoles?: boolean;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
}

const BRAND_ROLES: readonly BrandRole[] = ["owner", "admin", "kreator"];

const ROLE_CAPABILITIES: readonly { readonly role: BrandRole; readonly scope: string }[] = [
  {
    role: "owner",
    scope:
      "Akses penuh brand ini: kelola kampanye, setujui pencairan komisi, atur kode undangan, ubah aturan brand, dan kelola peran anggota.",
  },
  {
    role: "admin",
    scope:
      "Operasional harian brand ini: periksa draf video, setujui revisi konten, tinjau lamaran kreator publik, dan unggah laporan penjualan.",
  },
  {
    role: "kreator",
    scope:
      "Mitra konten & afiliasi brand ini: unggah video, terima panduan revisi per detik, pantau komisi bersih, dan unduh slip komisi.",
  },
];

export function TeamTab({
  currentUserId,
  canManageRoles = true,
  onDataMutated,
}: TeamTabProps) {
  const [brand, setBrand] = useState<BrandRecord | null>(null);
  const [members, setMembers] = useState<BrandMemberDto[]>([]);
  const [invites, setInvites] = useState<BrandInviteRecord[]>([]);
  const [applications, setApplications] = useState<CampaignApplicationRecord[]>([]);
  const [roleFilter, setRoleFilter] = useState<"ALL" | BrandRole>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTeamData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/team", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal memuat data tim & undangan brand.");
      setBrand(data.brand ?? null);
      setMembers(data.members ?? []);
      setInvites(data.invites ?? []);
      setApplications(data.applications ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat data tim.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadTeamData();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadTeamData]);

  async function handleRoleChange(userId: string, nextRole: BrandRole, name: string) {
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
      await loadTeamData();
      await onDataMutated(
        `Peran ${name} pada brand ini berhasil diubah menjadi ${ROLE_META[nextRole].label}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengubah peran.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRegenerateInvite(targetRole: "admin" | "kreator") {
    setBusyId(`invite-${targetRole}`);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/brands/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal membuat ulang kode undangan.");
      setInvites(data.invites ?? []);
      await onDataMutated(
        `Kode undangan baru untuk ${ROLE_META[targetRole].label} siap dibagikan.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memperbarui kode undangan.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2200);
    } catch {
      setErrorMsg("Browser memblokir salin otomatis. Silakan sorot dan salin kode secara manual.");
    }
  }

  async function handleReviewApplication(
    applicationId: string,
    decision: "APPROVED" | "REJECTED",
    handle: string,
  ) {
    setBusyId(`app-${applicationId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/campaigns/applications/${applicationId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal memproses lamaran kreator.");
      await loadTeamData();
      await onDataMutated(
        decision === "APPROVED"
          ? `Lamaran ${handle} disetujui dan otomatis tergabung ke brand Anda.`
          : `Lamaran ${handle} ditolak.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memproses lamaran.");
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

  const countByRole = (r: BrandRole) => members.filter((m) => m.role === r).length;
  const pendingApps = applications.filter((a) => a.status === "PENDING");
  const adminInvite = invites.find((i) => i.targetRole === "admin");
  const kreatorInvite = invites.find((i) => i.targetRole === "kreator");

  return (
    <section className="stack-lg" aria-label="Tim, kode undangan brand, dan lamaran kreator">
      {/* KPI Row */}
      <div className="kpi-grid-4">
        <div className="kpi-card">
          <span className="kpi-label">Ruang Kerja Aktif</span>
          <span className="kpi-value" style={{ fontSize: "1.25rem" }}>
            {brand?.name ?? "Brand Anda"}
          </span>
          <span className="text-xs muted">Data terisolasi khusus brand ini</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Owner &amp; Admin Tim</span>
          <span className="kpi-value mono">
            {countByRole("owner")} / {countByRole("admin")}
          </span>
          <span className="text-xs muted">Pengelola operasional internal</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Kreator &amp; Afiliator</span>
          <span className="kpi-value kpi-value-safe mono">{countByRole("kreator")}</span>
          <span className="text-xs muted">Tergabung di brand ini</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Lamaran Publik Menunggu</span>
          <span className="kpi-value mono">{pendingApps.length}</span>
          <span className="text-xs muted">Dari kampanye berstatus publik</span>
        </div>
      </div>

      {errorMsg && (
        <div className="alert-box alert-error" role="alert">
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Brand Invite Codes (Separate for Admin vs Kreator) */}
      <div className="dashboard-split-even">
        <article className="surface-card stack-sm">
          <div className="row-between">
            <div>
              <h2>Kode Undangan Admin Operasional</h2>
              <p className="text-xs muted">
                Bagikan khusus ke staf internal Anda agar otomatis bergabung sebagai Admin Brand ini.
              </p>
            </div>
            <span className="status-chip status-hitl">
              Dipakai {adminInvite?.usedCount ?? 0}x
            </span>
          </div>

          <div className="invite-code-box">
            <span className="invite-code-value">{adminInvite?.code ?? "Memuat..."}</span>
            <div className="row-wrap">
              {adminInvite && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleCopyCode(adminInvite.code)}
                >
                  {copiedCode === adminInvite.code ? "Tersalin" : "Salin Kode"}
                </button>
              )}
              {canManageRoles && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busyId === "invite-admin"}
                  onClick={() => void handleRegenerateInvite("admin")}
                >
                  {busyId === "invite-admin" ? "Membuat..." : "Buat Ulang"}
                </button>
              )}
            </div>
          </div>
        </article>

        <article className="surface-card stack-sm">
          <div className="row-between">
            <div>
              <h2>Kode Undangan Kreator &amp; Afiliator</h2>
              <p className="text-xs muted">
                Bagikan ke kreator afiliasi Anda agar langsung terhubung ke kampanye brand ini.
              </p>
            </div>
            <span className="status-chip status-safe">
              Dipakai {kreatorInvite?.usedCount ?? 0}x
            </span>
          </div>

          <div className="invite-code-box">
            <span className="invite-code-value">{kreatorInvite?.code ?? "Memuat..."}</span>
            <div className="row-wrap">
              {kreatorInvite && (
                <button
                  type="button"
                  className="btn btn-brand btn-sm"
                  onClick={() => void handleCopyCode(kreatorInvite.code)}
                >
                  {copiedCode === kreatorInvite.code ? "Tersalin" : "Salin Kode"}
                </button>
              )}
              {canManageRoles && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busyId === "invite-kreator"}
                  onClick={() => void handleRegenerateInvite("kreator")}
                >
                  {busyId === "invite-kreator" ? "Membuat..." : "Buat Ulang"}
                </button>
              )}
            </div>
          </div>
        </article>
      </div>

      {/* Public Campaign Applications Review */}
      <div className="surface-card stack-md">
        <div className="row-between">
          <div>
            <h2>Lamaran Kreator dari Kampanye Publik ({applications.length})</h2>
            <p className="text-sm muted">
              Kreator yang menemukan kampanye publik brand Anda akan masuk ke daftar ini untuk Anda setujui.
            </p>
          </div>
          <span className="status-chip status-hitl">{pendingApps.length} Menunggu</span>
        </div>

        {applications.length === 0 ? (
          <div className="empty-inline">
            <p className="text-sm muted">
              Belum ada lamaran masuk. Aktifkan opsi <strong>Kampanye Publik</strong> saat membuat
              kampanye atau di menu Aturan Brand agar kreator bisa melamar langsung.
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kreator</th>
                  <th>Kampanye Tujuan</th>
                  <th>Catatan Perkenalan</th>
                  <th>Status</th>
                  <th>Keputusan</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <div className="stack-xs">
                        <strong>{app.applicantName}</strong>
                        <SocialLinksBadges accounts={app.socialAccounts} emptyLabel={app.creatorHandle} />
                      </div>
                    </td>
                    <td>
                      <strong>{app.campaignName}</strong>
                      <div className="text-xs muted">{app.campaignNiche}</div>
                    </td>
                    <td className="text-sm">{app.pitchNote || "Tidak ada catatan tambahan."}</td>
                    <td>
                      <span
                        className={`status-chip ${
                          app.status === "APPROVED"
                            ? "status-safe"
                            : app.status === "REJECTED"
                              ? "status-crit"
                              : "status-hitl"
                        }`}
                      >
                        {app.status === "APPROVED"
                          ? "Disetujui"
                          : app.status === "REJECTED"
                            ? "Ditolak"
                            : "Menunggu"}
                      </span>
                    </td>
                    <td>
                      {app.status === "PENDING" ? (
                        <div className="row-wrap">
                          <button
                            type="button"
                            className="btn btn-brand btn-sm"
                            disabled={busyId === `app-${app.id}`}
                            onClick={() =>
                              void handleReviewApplication(app.id, "APPROVED", app.creatorHandle)
                            }
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={busyId === `app-${app.id}`}
                            onClick={() =>
                              void handleReviewApplication(app.id, "REJECTED", app.creatorHandle)
                            }
                          >
                            Tolak
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs muted">Selesai ditinjau</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Active Brand Members Table + Capabilities */}
      <div className="dashboard-split-asymmetric">
        <div className="surface-card stack-md">
          <div className="row-between">
            <div>
              <h2>Anggota Brand Aktif ({filtered.length})</h2>
              <p className="text-sm muted">
                Hanya menampilkan akun yang tergabung pada ruang kerja {brand?.name ?? "brand ini"}.
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => void loadTeamData()}>
              Segarkan
            </button>
          </div>

          <div className="row-between">
            <div className="filter-bar" role="group" aria-label="Filter peran anggota brand">
              <button
                type="button"
                className="filter-pill"
                aria-pressed={roleFilter === "ALL"}
                onClick={() => setRoleFilter("ALL")}
              >
                Semua ({members.length})
              </button>
              {BRAND_ROLES.map((r) => (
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
              Cari anggota brand
            </label>
            <input
              id="team-search"
              type="search"
              className="input"
              style={{ maxWidth: "230px" }}
              placeholder="Cari nama atau email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {isLoading ? (
            <div className="stack-sm">
              <div className="skeleton-line" style={{ maxWidth: "40%" }} />
              <div className="skeleton-line" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <h3>{members.length === 0 ? "Belum ada anggota terdaftar" : "Tidak ditemukan"}</h3>
              <p className="text-sm muted">
                Bagikan Kode Undangan Brand di atas agar Admin dan Kreator Anda dapat bergabung.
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
                    <th>Peran di Brand</th>
                    {canManageRoles && <th>Ubah Peran</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => {
                    const isSelf = m.id === currentUserId;
                    return (
                      <tr key={m.membershipId}>
                        <td>
                          <strong>{m.fullName}</strong>
                          {isSelf && (
                            <span
                              className="status-chip status-safe"
                              style={{ marginInlineStart: "0.45rem" }}
                            >
                              Anda
                            </span>
                          )}
                        </td>
                        <td className="text-sm">{m.email}</td>
                        <td>
                          <SocialLinksBadges
                            accounts={m.socialAccounts}
                            emptyLabel={m.creatorHandle ?? "-"}
                          />
                        </td>
                        <td>
                          <span className="status-chip">{ROLE_META[m.role].label}</span>
                        </td>
                        {canManageRoles && (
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
                                void handleRoleChange(
                                  m.id,
                                  e.target.value as BrandRole,
                                  m.fullName,
                                )
                              }
                            >
                              {BRAND_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_META[r].label}
                                </option>
                              ))}
                            </select>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="surface-card stack-sm sticky-side">
          <h2>Batas Wewenang per Peran</h2>
          <p className="text-xs muted">
            Peran anggota berlaku khusus di dalam brand ini dan tidak memengaruhi keanggotaan mereka di brand lain.
          </p>
          <div className="divider-list">
            {ROLE_CAPABILITIES.map((item) => (
              <div key={item.role} className="divider-item stack-xs">
                <strong className="text-sm">{ROLE_META[item.role].label}</strong>
                <p className="text-xs muted">{item.scope}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

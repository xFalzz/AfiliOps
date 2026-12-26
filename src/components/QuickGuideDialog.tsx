"use client";

import { useEffect, useRef, useState } from "react";
import { ROLE_ORDER, ROLE_PROFILES, type AppRole, type WorkspaceSection } from "@/lib/roles";
import type { CompanionStatusResponse } from "@/services/be-bridge";

interface QuickGuideDialogProps {
  readonly open: boolean;
  readonly currentRole: AppRole;
  readonly pendingApprovalsCount: number;
  readonly totalSubmissionsCount: number;
  readonly companion: CompanionStatusResponse | null;
  readonly defaultSubmissionId?: string;
  readonly isResetting: boolean;
  readonly onClose: () => void;
  readonly onJumpTo: (role: AppRole, section: WorkspaceSection, submissionId?: string) => void;
  readonly onResetDemo: () => void;
}

type GuideTab = "jury" | "roles" | "team";

const ROLE_BRIEF: Readonly<Record<AppRole, { readonly who: string; readonly tasks: string }>> = {
  creator: {
    who: "Clipper & Afiliator (Pengguna Akhir)",
    tasks: "Unggah draf video pendek, cek skor kepatuhan AI & detik revisi, pantau komisi dan unduh slip penghasilan.",
  },
  admin: {
    who: "Admin Operasional Kampanye",
    tasks: "Jalankan audit klip AI (SSE), proses persetujuan revisi (HITL / Re-Plan), dan rekonsiliasi laporan order CSV.",
  },
  owner: {
    who: "Pemilik Brand UMKM (Owner)",
    tasks: "Pantau perlindungan kas dari retur/anomali, setujui pencairan nominal besar, atur batas otomatisasi & batalkan aksi (Rollback).",
  },
  developer: {
    who: "Tim Teknis, Juri Teknis & Integrasi",
    tasks: "Inspeksi Live Tool Calling SSE, kontrak JSON CutFixDirective, sinkronisasi 9 tabel Supabase, uji keamanan MP4, dan bridge BE-Local-Engine.",
  },
};

export function QuickGuideDialog({
  open,
  currentRole,
  pendingApprovalsCount,
  totalSubmissionsCount,
  companion,
  defaultSubmissionId,
  isResetting,
  onClose,
  onJumpTo,
  onResetDemo,
}: QuickGuideDialogProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>("jury");
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  function handleJump(targetRole: AppRole, targetSection: WorkspaceSection, subId?: string) {
    onClose();
    onJumpTo(targetRole, targetSection, subId);
  }

  function handleBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog guide-dialog"
      aria-labelledby="quick-guide-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="dialog-body stack-md">
        <div className="row-between">
          <div className="stack-xs">
            <h2 id="quick-guide-title">Panduan Cepat &amp; Tur Demo AfiliOps</h2>
            <p className="text-xs muted">
              Ringkasan alur uji 3 menit untuk juri, peta 4 portal peran untuk pengguna, dan kontrak integrasi FE/BE untuk rekan tim.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} autoFocus>
            Tutup
          </button>
        </div>

        <div className="segmented-group" role="tablist" aria-label="Pilih kategori panduan">
          <button
            type="button"
            role="tab"
            className="filter-pill"
            aria-selected={activeTab === "jury"}
            onClick={() => setActiveTab("jury")}
          >
            Tur Juri (3 Menit)
          </button>
          <button
            type="button"
            role="tab"
            className="filter-pill"
            aria-selected={activeTab === "roles"}
            onClick={() => setActiveTab("roles")}
          >
            Peta 4 Portal
          </button>
          <button
            type="button"
            role="tab"
            className="filter-pill"
            aria-selected={activeTab === "team"}
            onClick={() => setActiveTab("team")}
          >
            Panduan Tim (FE &amp; BE)
          </button>
        </div>

        {/* TAB 1: JURY 3-MINUTE INTERACTIVE TOUR */}
        {activeTab === "jury" && (
          <div className="stack-sm">
            <div className="alert-box">
              <span className="text-xs">
                <strong>Skenario siap pakai:</strong> {totalSubmissionsCount} draf klip &amp;{" "}
                {pendingApprovalsCount} persetujuan HITL aktif. Klik tombol di setiap langkah untuk langsung melompat ke layar uji.
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={onResetDemo}
                disabled={isResetting}
              >
                {isResetting ? "Mereset..." : "Reset Data Uji"}
              </button>
            </div>

            <div className="guide-step-list">
              <div className="card-elevated row-between">
                <div className="stack-xs" style={{ flex: "1 1 320px" }}>
                  <div className="row-wrap">
                    <span className="chip mono">LANGKAH 01</span>
                    <strong className="text-sm">Audit Video AI &amp; Deteksi Overclaim (Fase A)</strong>
                  </div>
                  <p className="text-xs muted">
                    Buka Studio Review Klip (Admin), klik <strong>Jalankan Pemeriksaan AI</strong> pada{" "}
                    <span className="mono">@nadia.glow</span> untuk melihat deteksi klaim terlarang per detik (00:08), rekomendasi kalimat aman, dan live tool calling SSE.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => handleJump("admin", "clips", defaultSubmissionId)}
                >
                  Uji Langkah 1
                </button>
              </div>

              <div className="card-elevated row-between">
                <div className="stack-xs" style={{ flex: "1 1 320px" }}>
                  <div className="row-wrap">
                    <span className="chip mono">LANGKAH 02</span>
                    <strong className="text-sm">Kendali Manusia (HITL), Memori Brand &amp; Re-Plan</strong>
                  </div>
                  <p className="text-xs muted">
                    Buka Pusat Persetujuan ({pendingApprovalsCount} item menunggu). Uji{" "}
                    <strong>Minta AI Susun Ulang</strong> untuk merevisi draf tanpa reshoot, atau{" "}
                    <strong>Izinkan &amp; Simpan Pengecualian</strong> agar AI mempelajari aturan baru brand.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => handleJump("admin", "approvals")}
                >
                  Uji Langkah 2
                </button>
              </div>

              <div className="card-elevated row-between">
                <div className="stack-xs" style={{ flex: "1 1 320px" }}>
                  <div className="row-wrap">
                    <span className="chip mono">LANGKAH 03</span>
                    <strong className="text-sm">Rekonsiliasi CSV Deterministik (Zero LLM Arithmetic)</strong>
                  </div>
                  <p className="text-xs muted">
                    Buka Keuangan &amp; Proteksi Kas (Owner), klik <strong>Hitung Ulang Laporan Order</strong> untuk melihat pemotongan retur otomatis, deteksi return spike, dan ekspor slip CSV aman.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => handleJump("owner", "finance")}
                >
                  Uji Langkah 3
                </button>
              </div>

              <div className="card-elevated row-between">
                <div className="stack-xs" style={{ flex: "1 1 320px" }}>
                  <div className="row-wrap">
                    <span className="chip mono">LANGKAH 04</span>
                    <strong className="text-sm">Batas Otomatisasi, Rollback &amp; Bridge BE Local</strong>
                  </div>
                  <p className="text-xs muted">
                    Sesuaikan slider kebijakan &amp; uji tombol <strong>Batalkan (Rollback)</strong> di Kebijakan &amp; Audit, atau inspeksi koneksi BE-Local-Engine &amp; uji penolakan file palsu (HTTP 422) di Developer Console.
                  </p>
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleJump("owner", "governance")}
                  >
                    Kebijakan &amp; Audit
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => handleJump("developer", "developer")}
                  >
                    Developer
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 4 SEPARATE PORTALS MAP */}
        {activeTab === "roles" && (
          <div className="split-even">
            {ROLE_ORDER.map((r) => {
              const prof = ROLE_PROFILES[r];
              const brief = ROLE_BRIEF[r];
              const isActive = currentRole === r;
              return (
                <div key={r} className="card-elevated stack-sm" style={{ justifyContent: "space-between" }}>
                  <div className="stack-xs">
                    <div className="row-between">
                      <strong className="text-sm">{prof.label}</strong>
                      <span className={`chip mono ${isActive ? "chip-safe" : ""}`}>
                        {prof.routePath}
                      </span>
                    </div>
                    <span className="text-xs" style={{ fontWeight: 600 }}>
                      {brief.who}
                    </span>
                    <p className="text-xs muted">{brief.tasks}</p>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${isActive ? "" : "btn-primary"}`}
                    onClick={() => handleJump(r, prof.navItems[0]?.id ?? "overview")}
                  >
                    {isActive ? "Sedang Dibuka" : `Masuk Portal ${prof.shortLabel}`}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: TEAM INTEGRATION PLAYBOOK (FE & BE) */}
        {activeTab === "team" && (
          <div className="split-even">
            <div className="card-elevated stack-sm">
              <div className="row-between">
                <strong className="text-sm">Untuk Tim Frontend (FE-WebPage)</strong>
                <span className="chip mono">Landing -&gt; Dashboard</span>
              </div>
              <p className="text-xs muted">
                Arahkan tombol CTA dari halaman landing informasi langsung ke 4 URL portal terpisah berikut sesuai jenis akun:
              </p>
              <div className="stack-xs mono text-xs">
                <div>/creator : Portal Clipper &amp; Afiliator</div>
                <div>/admin : Portal Admin Operasional</div>
                <div>/owner : Portal Pemilik Brand (Owner)</div>
                <div>/developer : Console Teknis &amp; Diagnostik</div>
              </div>
              <p className="text-xs muted">
                Semua rute sudah SSR penuh (0ms data awal), mendukung mode Putih/Hitam, dan responsif di layar HP hingga desktop.
              </p>
            </div>

            <div className="card-elevated stack-sm">
              <div className="row-between">
                <strong className="text-sm">Untuk Tim Backend (BE-Local-Engine &amp; Luna)</strong>
                <span className={`chip mono ${companion?.available ? "chip-safe" : ""}`}>
                  {companion?.available ? companion.engineName : "Mode Mandiri"}
                </span>
              </div>
              <p className="text-xs muted">
                Dashboard ini memakai 9 tabel PostgreSQL (Drizzle ORM) yang sejajar dan menyambung aman lewat loopback lokal:
              </p>
              <div className="stack-xs mono text-xs">
                <div>GET /api/local-engine/status (probe :3001 / :8000)</div>
                <div>GET /api/local-engine/sync (sinkron read-only)</div>
                <div>POST /api/local-engine/dispatch (kirim CutFixDirective)</div>
                <div>GET /api/submissions/:id/revision-guide (JSON edit)</div>
              </div>
              <p className="text-xs muted">
                Jalankan BE-Local-Engine di port lokal 3001 atau set variabel{" "}
                <span className="mono">BE_ENGINE_URL</span> di <span className="mono">.env.local</span> untuk koneksi langsung tanpa mengubah branch BE.
              </p>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

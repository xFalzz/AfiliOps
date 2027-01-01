"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DASHBOARD_LOGIN_URL } from "@/lib/config";
import {
  calculateDeterministicEscrow,
  formatIdr,
  type EscrowInput,
  type PayoutGateStatus,
} from "@/lib/escrow";
import {
  PHASE_A_SCENARIO,
  PHASE_B_PRESETS,
} from "@/lib/landing-data";
import { AfiliOpsMark, ClippedSwitch, ElasticButton, type SwitchOption } from "./PremotioPrimitives";

type StudioMode = "phase-a" | "phase-b";
type FindingDecision =
  | "WAITING_HUMAN_APPROVAL"
  | "REVISION_DISPATCHED"
  | "OVERRIDDEN_SAFE"
  | "REPLAN_ITERATION_2";

const MODE_TABS: readonly SwitchOption[] = [
  { id: "phase-a", label: "Cek Video" },
  { id: "phase-b", label: "Hitung Komisi" },
];

function gateBadge(status: PayoutGateStatus) {
  if (status === "AUTO_QUEUE_READY") {
    return { cls: "status-safe", label: "Siap Dibayar Otomatis" };
  }
  if (status === "HELD_ANOMALY") {
    return { cls: "status-crit", label: "Ditahan untuk Pemeriksaan" };
  }
  return { cls: "status-warn", label: "Menunggu Persetujuan Owner" };
}

function decisionLabel(decision: FindingDecision): string {
  if (decision === "REVISION_DISPATCHED") return "Revisi Terkirim ke Kreator";
  if (decision === "OVERRIDDEN_SAFE") return "Diizinkan Tayang";
  if (decision === "REPLAN_ITERATION_2") return "Diminta Rencana Ulang";
  return "Menunggu Keputusan Anda";
}

function severityLabel(severity: "CRITICAL" | "WARNING" | "INFO"): string {
  if (severity === "CRITICAL") return "Risiko Tinggi";
  if (severity === "WARNING") return "Perlu Penafian";
  return "Info";
}

function ruleFriendlyLabel(ruleCode: string): string {
  if (ruleCode === "BPOM_OVERCLAIM_PERMANENT") return "Klaim Hasil Permanen";
  if (ruleCode === "BPOM_SKIN_DISCLAIMER_REQUIRED") return "Perlu Penafian Jenis Kulit";
  return "Aturan Konten Brand";
}

/**
 * Exact Premotio Handoff Studio Finale (p100_y49834.png):
 * Centered framed white Studio application window with scroll-into-view zoom &
 * floating bottom "Membuka AfiliOps" progress capsule, powered by our REAL
 * interactive Fase A Video Audit + Fase B Deterministic BigInt Escrow simulator!
 */
export function HandoffStudioSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const windowRef = useRef<HTMLDivElement | null>(null);
  const capsuleFillRef = useRef<HTMLSpanElement | null>(null);

  // Studio shared tab
  const [tab, setTab] = useState<StudioMode>("phase-a");

  // Fase A state
  const [currentSec, setCurrentSec] = useState(4);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedFindingId, setSelectedFindingId] = useState(PHASE_A_SCENARIO.findings[0].id);
  const [decisions, setDecisions] = useState<Record<string, FindingDecision>>({
    [PHASE_A_SCENARIO.findings[0].id]: "WAITING_HUMAN_APPROVAL",
    [PHASE_A_SCENARIO.findings[1].id]: "WAITING_HUMAN_APPROVAL",
  });
  const [showJson, setShowJson] = useState(false);
  const [liveReel, setLiveReel] = useState<"off" | "dashboard" | "engine">("off");

  // Fase B state (100% synced with escrow.ts / escrow.test.ts)
  const [activePresetId, setActivePresetId] = useState("proposal");
  const [escrowInput, setEscrowInput] = useState<EscrowInput>(() => {
    const p = PHASE_B_PRESETS.find((x) => x.id === "proposal") ?? PHASE_B_PRESETS[0];
    return { ...p.values, avgDroppedOrderValueIdr: p.values.avgDroppedOrderValueIdr ?? 0 };
  });

  // Scroll-into-view progress ONLY active while #simulator is near viewport (0 layout reads offscreen!)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    let listening = false;
    let raf = 0;

    const measure = () => {
      raf = 0;
      if (el.offsetParent === null) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const p = Math.max(0, Math.min(1, (vh - rect.top) / (vh * 0.85)));
      if (windowRef.current) {
        const scaleVal = 0.94 + p * 0.06;
        windowRef.current.style.transform = `scale(${scaleVal.toFixed(4)})`;
      }
      if (capsuleFillRef.current) {
        capsuleFillRef.current.style.transform = `scaleX(${p.toFixed(3)})`;
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };

    const io = new IntersectionObserver(
      (entries) => {
        const near = Boolean(entries[0]?.isIntersecting) && el.offsetParent !== null;
        if (near && !listening) {
          listening = true;
          measure();
          window.addEventListener("scroll", onScroll, { passive: true });
        } else if (!near && listening) {
          listening = false;
          cancelAnimationFrame(raf);
          raf = 0;
          window.removeEventListener("scroll", onScroll);
        }
      },
      { rootMargin: "320px 0px" }
    );
    io.observe(el);

    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      if (listening) window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Playback timer for 15-second Fase A filmstrip
  useEffect(() => {
    if (!isPlaying || tab !== "phase-a") return;
    const id = window.setInterval(() => {
      setCurrentSec((sec) => {
        const next = Number((sec + 0.5).toFixed(1));
        return next > PHASE_A_SCENARIO.durationSec ? 0 : next;
      });
    }, 350);
    return () => window.clearInterval(id);
  }, [isPlaying, tab]);

  const activeFinding =
    PHASE_A_SCENARIO.findings.find((f) => f.id === selectedFindingId) ??
    PHASE_A_SCENARIO.findings[0];
  const activeDecision = decisions[activeFinding.id] ?? "WAITING_HUMAN_APPROVAL";

  const complianceScore = useMemo(() => {
    let score = PHASE_A_SCENARIO.baseScore;
    for (const f of PHASE_A_SCENARIO.findings) {
      const d = decisions[f.id];
      if (d === "REVISION_DISPATCHED" || d === "OVERRIDDEN_SAFE") score += 22;
      else if (d === "REPLAN_ITERATION_2") score += 14;
    }
    return Math.min(100, score);
  }, [decisions]);

  const escrowResult = useMemo(() => calculateDeterministicEscrow(escrowInput), [escrowInput]);
  const badge = gateBadge(escrowResult.gateStatus);

  const applyPreset = (id: string) => {
    const found = PHASE_B_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setActivePresetId(id);
    setEscrowInput({
      ...found.values,
      avgDroppedOrderValueIdr: found.values.avgDroppedOrderValueIdr ?? 0,
    });
  };

  const updateNum = (key: keyof EscrowInput, raw: string) => {
    const num = Math.max(0, Number(raw) || 0);
    setActivePresetId("custom");
    setEscrowInput((prev) => ({ ...prev, [key]: num }));
  };

  return (
    <section
      id="simulator"
      ref={sectionRef}
      className="handoff-section"
      aria-label="Studio Simulator Interaktif AfiliOps"
    >
      <div
        ref={windowRef}
        className="handoff-window"
        style={{ transform: "scale(0.97)" }}
      >
        <div className="pm-studio-window">
          {/* Top App Bar (1:1 Premotio Studio topbar) */}
          <div className="pm-studio-topbar">
            <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
              <AfiliOpsMark size={20} />
              <strong style={{ fontSize: "0.92rem", letterSpacing: "-0.02em" }}>afiliops</strong>
              <span className="muted" style={{ fontSize: "0.84rem" }}>
                / {PHASE_A_SCENARIO.campaignName}
              </span>
            </div>

            <ClippedSwitch
              options={MODE_TABS}
              value={tab}
              onChange={(id) => setTab(id as StudioMode)}
              ariaLabel="Pilih mode studio simulator"
            />

            <ElasticButton
              label="Masuk Dasbor"
              href={DASHBOARD_LOGIN_URL}
              variant="primary"
              size="s"
              dataCta="studio-login"
            />
          </div>

          {tab === "phase-a" ? (
            <div className="pm-studio-grid">
              {/* Left Sidebar: Findings & Draft Info */}
              <div className="pm-studio-sidebar">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: "0.88rem" }}>Temuan Detik</strong>
                  <span className="mono muted" style={{ fontSize: "0.76rem" }}>
                    Skor {complianceScore}/100
                  </span>
                </div>

                {PHASE_A_SCENARIO.findings.map((finding) => {
                  const isSel = finding.id === activeFinding.id;
                  const dec = decisions[finding.id];
                  return (
                    <button
                      key={finding.id}
                      type="button"
                      className="pm-preset-btn"
                      aria-pressed={isSel}
                      onClick={() => {
                        setSelectedFindingId(finding.id);
                        setCurrentSec(finding.timestampSec);
                        setIsPlaying(false);
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                        <span className="mono" style={{ fontSize: "0.74rem", fontWeight: 600 }}>
                          {finding.timestampLabel} · {severityLabel(finding.severity)}
                        </span>
                        <span style={{ fontSize: "0.68rem", opacity: 0.78 }}>
                          {dec === "WAITING_HUMAN_APPROVAL" ? "Tunggu" : "Selesai"}
                        </span>
                      </div>
                      <strong style={{ fontSize: "0.84rem", lineHeight: 1.25 }}>
                        {finding.title}
                      </strong>
                      <span className="muted" style={{ fontSize: "0.74rem" }}>
                        {ruleFriendlyLabel(finding.ruleCode)}
                      </span>
                    </button>
                  );
                })}

                <div
                  style={{
                    marginTop: "auto",
                    paddingTop: "0.75rem",
                    borderTop: "1px solid var(--hairline)",
                    fontSize: "0.76rem",
                  }}
                >
                  <div className="muted">Draf aktif</div>
                  <div className="mono" style={{ marginTop: "0.2rem" }}>
                    {PHASE_A_SCENARIO.fileName} ({PHASE_A_SCENARIO.fileSizeLabel})
                  </div>
                </div>
              </div>

              {/* Center Stage: #09090b Video Monitor + White Transport & 15s Filmstrip */}
              <div className="pm-studio-center">
                <div className="pm-monitor">
                  {liveReel !== "off" ? (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
                        <span className="mono" style={{ fontSize: "0.74rem", opacity: 0.82 }}>
                          {liveReel === "dashboard"
                            ? "CUPLIKAN NYATA · DASBOR BRAND (TERANG & GELAP)"
                            : "CUPLIKAN NYATA · SISTEM PEMERIKSA & PANDUAN EDIT"}
                        </span>
                        <button
                          type="button"
                          className="stage-media-play"
                          onClick={() => setLiveReel("off")}
                        >
                          Kembali ke Cek Detik
                        </button>
                      </div>
                      <video
                        key={liveReel}
                        src={liveReel === "dashboard" ? "/media/reel-dashboard.webm" : "/media/reel-engine.webm"}
                        poster={liveReel === "dashboard" ? "/media/dash-owner.webp" : "/media/be-local-engine.webp"}
                        width={640}
                        height={400}
                        preload="auto"
                        controls
                        muted
                        playsInline
                        loop
                        autoPlay
                        style={{
                          width: "100%",
                          aspectRatio: "16 / 10",
                          borderRadius: "0.7rem",
                          objectFit: "cover",
                          background: "#0a0a0c",
                          border: "1px solid rgba(255,255,255,0.14)",
                        }}
                      />
                    </>
                  ) : (
                    <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
                    <span className="mono" style={{ fontSize: "0.74rem", opacity: 0.78, minWidth: 0, overflowWrap: "anywhere" }}>
                      {PHASE_A_SCENARIO.creatorHandle} · {PHASE_A_SCENARIO.fileName}
                    </span>
                    <span
                      className={`status-chip ${
                        activeFinding.severity === "CRITICAL" ? "status-crit" : "status-warn"
                      }`}
                    >
                      {ruleFriendlyLabel(activeFinding.ruleCode)}
                    </span>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", marginBlock: "auto" }}>
                    <span className="mono" style={{ fontSize: "0.72rem", opacity: 0.65 }}>
                      UCAPAN TERDETEKSI PADA {activeFinding.timestampLabel}
                    </span>
                    <div
                      style={{
                        fontSize: "clamp(1.25rem, 2.2vw, 1.75rem)",
                        fontWeight: 500,
                        lineHeight: 1.15,
                        letterSpacing: "-0.02em",
                      }}
                    >
                      &ldquo;{activeFinding.violationQuote}&rdquo;
                    </div>
                    <p style={{ fontSize: "0.86rem", lineHeight: 1.4, opacity: 0.8, maxWidth: "52ch" }}>
                      {activeFinding.riskExplanation}
                    </p>
                  </div>

                  <div
                    style={{
                      background: "rgba(255,255,255,0.09)",
                      borderRadius: "0.75rem",
                      padding: "0.75rem 0.95rem",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.25rem",
                    }}
                  >
                    <span className="mono" style={{ fontSize: "0.68rem", opacity: 0.7 }}>
                      SUBTITLE PENGGANTI AMAN ({activeFinding.suggestedCutRange})
                    </span>
                    <span style={{ fontSize: "0.86rem", fontWeight: 500 }}>
                      {activeFinding.safeSubtitleReplacement}
                    </span>
                  </div>
                    </>
                  )}
                </div>

                <div className="pm-transport">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        style={{
                          width: "2.75rem",
                          height: "2.75rem",
                          borderRadius: "999px",
                          background: "var(--fg)",
                          color: "var(--on-fg)",
                          fontWeight: 700,
                          fontSize: "0.82rem",
                        }}
                        aria-label={isPlaying ? "Jeda pemutaran draf" : "Putar draf video"}
                      >
                        {isPlaying ? "||" : "▶"}
                      </button>
                      <span className="mono" style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                        0:{currentSec.toFixed(1).padStart(4, "0")} / 0:{PHASE_A_SCENARIO.durationSec}.00
                      </span>
                    </div>

                    <div className="pm-action-row">
                      <button
                        type="button"
                        className={`pm-action-pill ${liveReel === "dashboard" ? "is-active" : ""}`}
                        onClick={() => setLiveReel((r) => (r === "dashboard" ? "off" : "dashboard"))}
                      >
                        {liveReel === "dashboard" ? "Tutup Demo" : "Demo Dasbor"}
                      </button>
                      <button
                        type="button"
                        className={`pm-action-pill ${liveReel === "engine" ? "is-active" : ""}`}
                        onClick={() => setLiveReel((r) => (r === "engine" ? "off" : "engine"))}
                      >
                        {liveReel === "engine" ? "Tutup Sistem" : "Demo Sistem"}
                      </button>
                      <button
                        type="button"
                        className={`pm-action-pill ${showJson ? "is-active" : ""}`}
                        onClick={() => setShowJson((s) => !s)}
                      >
                        {showJson ? "Tutup Ringkasan" : "Ringkasan Edit"}
                      </button>
                    </div>
                  </div>

                  <div
                    className="pm-filmstrip"
                    role="slider"
                    tabIndex={0}
                    aria-label="Linimasa video 15 detik"
                    aria-valuemin={0}
                    aria-valuemax={PHASE_A_SCENARIO.durationSec}
                    aria-valuenow={currentSec}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                      setCurrentSec(Number((ratio * PHASE_A_SCENARIO.durationSec).toFixed(1)));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight") setCurrentSec((s) => Math.min(15, s + 1));
                      if (e.key === "ArrowLeft") setCurrentSec((s) => Math.max(0, s - 1));
                    }}
                  >
                    <div
                      className="pm-playhead"
                      style={{ left: `${(currentSec / PHASE_A_SCENARIO.durationSec) * 100}%` }}
                    />
                    {PHASE_A_SCENARIO.findings.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className="pm-pin"
                        style={{
                          left: `${(f.timestampSec / PHASE_A_SCENARIO.durationSec) * 100}%`,
                          background: f.id === activeFinding.id ? "#ffffff" : "#2373F4",
                          color: f.id === activeFinding.id ? "#1d1d1f" : "#ffffff",
                        }}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedFindingId(f.id);
                          setCurrentSec(f.timestampSec);
                        }}
                      >
                        {f.timestampLabel}
                      </button>
                    ))}
                  </div>

                  {showJson ? (
                    <div className="pm-edit-summary">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                        <strong style={{ fontSize: "0.82rem" }}>Langkah Perbaikan Cepat</strong>
                        <span className="mono muted" style={{ fontSize: "0.72rem" }}>
                          {activeDecision === "REVISION_DISPATCHED" ? "Sudah Disetujui" : "Menunggu Izin Owner"}
                        </span>
                      </div>
                      <ul style={{ display: "flex", flexDirection: "column", gap: "0.45rem", fontSize: "0.8rem" }}>
                        {activeFinding.operations.map((op, i) => (
                          <li key={`${op.op}-${i}`}>
                            <span className="mono" style={{ fontWeight: 600 }}>
                              00:{String(op.startSec).padStart(2, "0")}-00:{String(op.endSec).padStart(2, "0")}
                            </span>{" "}
                            ·{" "}
                            {op.op === "MUTE_AUDIO_RANGE"
                              ? "Bisukan suara pada rentang ini."
                              : op.op === "ADD_OVERLAY_CAPTION"
                                ? `Pasang teks layar: "${op.replacementText ?? ""}"`
                                : `Perbarui caption postingan: "${op.replacementText ?? ""}"`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Right Inspector: HITL Tier 3 Decisions */}
              <div className="pm-studio-inspector">
                <div>
                  <div className="mono muted" style={{ fontSize: "0.72rem" }}>
                    KENDALI PERSETUJUAN ANDA
                  </div>
                  <strong style={{ fontSize: "1.05rem", display: "block", marginTop: "0.2rem" }}>
                    Keputusan Owner / Admin
                  </strong>
                </div>

                <span
                  className={`status-chip ${
                    activeDecision === "WAITING_HUMAN_APPROVAL"
                      ? "status-warn"
                      : activeDecision === "REVISION_DISPATCHED"
                        ? "status-safe"
                        : "status-neutral"
                  }`}
                  style={{ alignSelf: "flex-start" }}
                >
                  {decisionLabel(activeDecision)}
                </span>

                <p className="muted" style={{ fontSize: "0.84rem", lineHeight: 1.45 }}>
                  {activeDecision === "REPLAN_ITERATION_2"
                    ? activeFinding.replanNote
                    : `Saran edit cepat: potong atau bisukan pada rentang ${activeFinding.suggestedCutRange}, lalu tampilkan teks layar pengganti yang aman.`}
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                  <ElasticButton
                    label="Setujui & Kirim Revisi"
                    variant="primary"
                    size="s"
                    onClick={() =>
                      setDecisions((prev) => ({
                        ...prev,
                        [activeFinding.id]: "REVISION_DISPATCHED",
                      }))
                    }
                  />
                  <ElasticButton
                    label="Izinkan Tanpa Revisi"
                    variant="secondary"
                    size="s"
                    plain
                    onClick={() =>
                      setDecisions((prev) => ({
                        ...prev,
                        [activeFinding.id]: "OVERRIDDEN_SAFE",
                      }))
                    }
                  />
                  <ElasticButton
                    label="Minta Rencana Ulang"
                    variant="secondary"
                    size="s"
                    plain
                    onClick={() =>
                      setDecisions((prev) => ({
                        ...prev,
                        [activeFinding.id]: "REPLAN_ITERATION_2",
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="pm-studio-grid">
              {/* Left Sidebar: Fase B Escrow Presets */}
              <div className="pm-studio-sidebar">
                <strong style={{ fontSize: "0.88rem" }}>Contoh Laporan Penjualan</strong>
                {PHASE_B_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="pm-preset-btn"
                    aria-pressed={activePresetId === preset.id}
                    onClick={() => applyPreset(preset.id)}
                  >
                    <strong style={{ fontSize: "0.84rem" }}>{preset.label}</strong>
                    <span className="muted" style={{ fontSize: "0.74rem", lineHeight: 1.35 }}>
                      {preset.summary}
                    </span>
                  </button>
                ))}
              </div>

              {/* Center Stage: Live BigInt Calculation Visual */}
              <div className="pm-studio-center">
                <div className="pm-monitor">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                    <span className="mono" style={{ fontSize: "0.72rem", opacity: 0.72 }}>
                      KODE REKAP: PERIODE-Q1-VALID
                    </span>
                    <span className={`status-chip ${badge.cls}`}>{badge.label}</span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))", gap: "1rem", marginBlock: "auto" }}>
                    <div>
                      <span className="mono" style={{ fontSize: "0.72rem", opacity: 0.65 }}>
                        KOMISI BERSIH TERHITUNG
                      </span>
                      <div className="mono" style={{ fontSize: "clamp(1.28rem, 1.85vw, 1.85rem)", fontWeight: 600, marginTop: "0.25rem", whiteSpace: "nowrap" }}>
                        {formatIdr(escrowResult.netPayoutIdr)}
                      </div>
                    </div>

                    <div>
                      <span className="mono" style={{ fontSize: "0.72rem", opacity: 0.65 }}>
                        SELISIH BAYAR DICEGAH
                      </span>
                      <div className="mono" style={{ fontSize: "clamp(1.28rem, 1.85vw, 1.85rem)", fontWeight: 600, marginTop: "0.25rem", whiteSpace: "nowrap" }}>
                        {formatIdr(escrowResult.preventedLeakageIdr)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", opacity: 0.85, flexWrap: "wrap", gap: "0.75rem" }}>
                    <span className="mono">Total Pesanan: {escrowResult.totalOrders}</span>
                    <span className="mono">Rasio Retur: {escrowResult.returnRatePct}%</span>
                    <span className="mono">Komisi Valid: {formatIdr(escrowResult.validCommissionIdr)}</span>
                    <span className="mono">Potong Retur: -{formatIdr(escrowResult.returnDeductionIdr)}</span>
                  </div>
                </div>

                {escrowResult.gateReasons.length > 0 ? (
                  <div className="pm-transport">
                    <strong style={{ fontSize: "0.84rem" }}>Catatan Pemeriksaan</strong>
                    {escrowResult.gateReasons.map((reason) => (
                      <div key={reason} className="muted" style={{ fontSize: "0.82rem" }}>
                        &rarr; {reason}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Right Inspector: Editable Deterministic Inputs */}
              <div className="pm-studio-inspector">
                <div>
                  <div className="mono muted" style={{ fontSize: "0.72rem" }}>
                    HITUNGAN PASTI · TANPA TEBAKAN AI
                  </div>
                  <strong style={{ fontSize: "1.02rem", display: "block", marginTop: "0.2rem" }}>
                    Angka Pesanan &amp; Komisi
                  </strong>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.76rem" }}>
                    <span className="muted">Pesanan Selesai</span>
                    <input
                      type="number"
                      min={0}
                      className="pm-input-num"
                      value={escrowInput.completedOrders}
                      onChange={(e) => updateNum("completedOrders", e.target.value)}
                    />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.76rem" }}>
                    <span className="muted">Pesanan Batal</span>
                    <input
                      type="number"
                      min={0}
                      className="pm-input-num"
                      value={escrowInput.cancelledOrders}
                      onChange={(e) => updateNum("cancelledOrders", e.target.value)}
                    />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.76rem" }}>
                    <span className="muted">Pesanan Retur</span>
                    <input
                      type="number"
                      min={0}
                      className="pm-input-num"
                      value={escrowInput.returnedOrders}
                      onChange={(e) => updateNum("returnedOrders", e.target.value)}
                    />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.76rem" }}>
                    <span className="muted">Biaya Tetap (Rp)</span>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      className="pm-input-num"
                      value={escrowInput.baseFeeIdr}
                      onChange={(e) => updateNum("baseFeeIdr", e.target.value)}
                    />
                  </label>
                </div>

                <div style={{ fontSize: "0.78rem", borderTop: "1px solid var(--hairline)", paddingTop: "0.75rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span className="muted">Total Penjualan Valid</span>
                    <span className="mono">{formatIdr(escrowResult.netValidGmvIdr)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span className="muted">Sisa Potongan Berikutnya</span>
                    <span className="mono">{formatIdr(escrowResult.carryForwardDebtIdr)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Exact Premotio Bottom Floating Progress Capsule */}
      <div className="handoff-capsule" aria-hidden="true">
        <span className="handoff-capsule__label">Membuka AfiliOps Studio</span>
        <span className="handoff-capsule__track">
          <span
            ref={capsuleFillRef}
            className="handoff-capsule__fill"
            style={{ transform: "scaleX(0.5)" }}
          />
        </span>
      </div>
    </section>
  );
}


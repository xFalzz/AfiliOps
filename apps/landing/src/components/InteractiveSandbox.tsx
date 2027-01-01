"use client";

import { useMemo, useRef, useState } from "react";
import { PHASE_A_SCENARIO, PHASE_B_PRESETS, buildCutFixDirective } from "@/lib/landing-data";
import {
  DEMO_PAYOUT_IDENTITY,
  calculateDeterministicEscrow,
  formatIdr,
  type PayoutGateStatus,
} from "@/lib/escrow";

type SandboxTab = "phase-a" | "phase-b";

const SANDBOX_TABS: ReadonlyArray<{
  readonly id: SandboxTab;
  readonly label: string;
}> = [
  { id: "phase-a", label: "Fase A: Audit Video" },
  { id: "phase-b", label: "Fase B: Hitung Komisi" },
];
type FindingDecision =
  | "WAITING_HUMAN_APPROVAL"
  | "REVISION_DISPATCHED"
  | "OVERRIDDEN_SAFE"
  | "REPLAN_ITERATION_2";

interface MiniAuditEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly findingLabel: string;
  readonly action: string;
  readonly note: string;
}

const GATE_META: Record<
  PayoutGateStatus,
  { readonly label: string; readonly className: string }
> = {
  AUTO_QUEUE_READY: { label: "Siap Dibayar", className: "status-chip status-safe" },
  WAITING_HUMAN_APPROVAL: {
    label: "Perlu Persetujuan",
    className: "status-chip status-hitl",
  },
  HELD_ANOMALY: { label: "Dana Ditahan", className: "status-chip status-crit" },
};

const DECISION_META: Record<
  FindingDecision,
  { readonly label: string; readonly className: string }
> = {
  WAITING_HUMAN_APPROVAL: {
    label: "Perlu Persetujuan",
    className: "status-chip status-hitl",
  },
  REVISION_DISPATCHED: {
    label: "Revisi Terkirim",
    className: "status-chip status-safe",
  },
  OVERRIDDEN_SAFE: {
    label: "Diizinkan, Aturan Disimpan",
    className: "status-chip status-safe",
  },
  REPLAN_ITERATION_2: {
    label: "Menunggu Koreksi Kreator",
    className: "status-chip status-hitl",
  },
};

export function InteractiveSandbox() {
  const [activeTab, setActiveTab] = useState<SandboxTab>("phase-a");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % SANDBOX_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + SANDBOX_TABS.length) % SANDBOX_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = SANDBOX_TABS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = SANDBOX_TABS[nextIndex];
    setActiveTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  }

  // Fase A state
  const [queueCleared, setQueueCleared] = useState(false);
  const [selectedFindingId, setSelectedFindingId] = useState(
    PHASE_A_SCENARIO.findings[0].id
  );
  const [showDirectiveJson, setShowDirectiveJson] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, FindingDecision>>({});
  const [exceptionMemory, setExceptionMemory] = useState<string[]>([]);
  const [replanOpen, setReplanOpen] = useState(false);
  const [replanFeedback, setReplanFeedback] = useState("");
  const [replanError, setReplanError] = useState<string | null>(null);
  const [phaseALoading, setPhaseALoading] = useState(false);
  const [phaseAFeedback, setPhaseAFeedback] = useState<string | null>(null);
  const [auditEntries, setAuditEntries] = useState<MiniAuditEntry[]>([]);

  // Fase B state
  const [activePresetId, setActivePresetId] = useState<string>("proposal");
  const [completedOrders, setCompletedOrders] = useState<string>(
    String(PHASE_B_PRESETS[1].values.completedOrders)
  );
  const [cancelledOrders, setCancelledOrders] = useState<string>(
    String(PHASE_B_PRESETS[1].values.cancelledOrders)
  );
  const [returnedOrders, setReturnedOrders] = useState<string>(
    String(PHASE_B_PRESETS[1].values.returnedOrders)
  );
  const [avgDroppedOrderValue, setAvgDroppedOrderValue] = useState<string>(
    String(PHASE_B_PRESETS[1].values.avgDroppedOrderValueIdr ?? PHASE_B_PRESETS[1].values.avgOrderValueIdr)
  );
  const [avgOrderValue, setAvgOrderValue] = useState<string>(
    String(PHASE_B_PRESETS[1].values.avgOrderValueIdr)
  );
  const [commissionPct, setCommissionPct] = useState<string>("10");
  const [baseFeeIdr, setBaseFeeIdr] = useState<string>(
    String(PHASE_B_PRESETS[1].values.baseFeeIdr)
  );
  const [hitlThresholdIdr, setHitlThresholdIdr] = useState<string>(
    String(PHASE_B_PRESETS[1].values.hitlThresholdIdr)
  );
  const [phaseBLoading, setPhaseBLoading] = useState(false);
  const [phaseBLockedKey, setPhaseBLockedKey] = useState<string | null>(null);

  const selectedFinding = useMemo(() => {
    return (
      PHASE_A_SCENARIO.findings.find((item) => item.id === selectedFindingId) ??
      PHASE_A_SCENARIO.findings[0]
    );
  }, [selectedFindingId]);

  const currentDecision: FindingDecision =
    decisions[selectedFinding.id] ?? "WAITING_HUMAN_APPROVAL";

  const directivePreview = useMemo(
    () =>
      buildCutFixDirective(
        selectedFinding,
        currentDecision === "REVISION_DISPATCHED" ||
          currentDecision === "REPLAN_ITERATION_2"
      ),
    [selectedFinding, currentDecision]
  );

  const nowTimeLabel = () => {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  };

  function runPhaseADecision(
    nextDecision: FindingDecision,
    actionTitle: string,
    note: string,
    addExceptionCode?: string
  ) {
    setPhaseALoading(true);
    setPhaseAFeedback(null);
    setReplanError(null);

    window.setTimeout(() => {
      setDecisions((prev) => ({
        ...prev,
        [selectedFinding.id]: nextDecision,
      }));
      if (addExceptionCode) {
        setExceptionMemory((prev) =>
          prev.includes(addExceptionCode) ? prev : [addExceptionCode, ...prev]
        );
      }
      setAuditEntries((prev) =>
        [
          {
            id: `${Date.now()}-${Math.random()}`,
            timestamp: nowTimeLabel(),
            findingLabel: `${selectedFinding.timestampLabel} · ${selectedFinding.ruleCode}`,
            action: actionTitle,
            note,
          },
          ...prev,
        ].slice(0, 5)
      );
      setPhaseAFeedback(note);
      setPhaseALoading(false);
    }, 220);
  }

  function handleApproveRevision() {
    setReplanOpen(false);
    runPhaseADecision(
      "REVISION_DISPATCHED",
      "Disetujui & Revisi Terkirim",
      `Instruksi potong ${selectedFinding.suggestedCutRange} dan subtitle pengganti aman dikirim ke kreator serta siap dibuka di Luna Studio.`
    );
  }

  function handleOverrideSafe() {
    setReplanOpen(false);
    runPhaseADecision(
      "OVERRIDDEN_SAFE",
      "Override Aman (+Memori Brand)",
      `Aturan ${selectedFinding.ruleCode} disimpan ke Brand Exception Memory agar tidak memicu false positive pada audit berikutnya.`,
      selectedFinding.ruleCode
    );
  }

  function handleSubmitReplan(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = replanFeedback.trim();
    if (cleaned.length < 10) {
      setReplanError(
        "Tuliskan arahan koreksi minimal 10 karakter agar agen dapat menyusun rencana Iterasi #2."
      );
      return;
    }
    setReplanError(null);
    setReplanFeedback("");
    setReplanOpen(false);
    runPhaseADecision(
      "REPLAN_ITERATION_2",
      "Tolak & Re-Plan (Iterasi #2)",
      `Arahan manusia diterima ("${cleaned}"). Agen menyusun ulang rencana: ${selectedFinding.replanNote}`
    );
  }

  function handleResetPhaseA() {
    setQueueCleared(false);
    setSelectedFindingId(PHASE_A_SCENARIO.findings[0].id);
    setDecisions({});
    setExceptionMemory([]);
    setReplanOpen(false);
    setReplanFeedback("");
    setReplanError(null);
    setPhaseAFeedback(null);
    setAuditEntries([]);
  }

  // Fase B validation & deterministic calculation
  const phaseBParsed = useMemo(() => {
    const completedNum = Number(completedOrders);
    const cancelledNum = Number(cancelledOrders);
    const returnedNum = Number(returnedOrders);
    const droppedAvgNum = Number(avgDroppedOrderValue);
    const avgNum = Number(avgOrderValue);
    const commNum = Number(commissionPct);
    const baseNum = Number(baseFeeIdr);
    const thresholdNum = Number(hitlThresholdIdr);

    const errors: string[] = [];
    if (!Number.isFinite(completedNum) || completedNum < 0 || completedNum > 10000) {
      errors.push("Order selesai harus bernilai antara 0 hingga 10.000.");
    }
    if (!Number.isFinite(cancelledNum) || cancelledNum < 0 || cancelledNum > 10000) {
      errors.push("Order batal harus bernilai antara 0 hingga 10.000.");
    }
    if (!Number.isFinite(returnedNum) || returnedNum < 0 || returnedNum > 10000) {
      errors.push("Order retur harus bernilai antara 0 hingga 10.000.");
    }
    if (!Number.isFinite(droppedAvgNum) || droppedAvgNum < 1000 || droppedAvgNum > 50_000_000) {
      errors.push(
        "Rata-rata nilai order batal/retur harus antara Rp 1.000 hingga Rp 50.000.000."
      );
    }
    if (!Number.isFinite(avgNum) || avgNum < 1000 || avgNum > 50_000_000) {
      errors.push("Rata-rata nilai order harus antara Rp 1.000 hingga Rp 50.000.000.");
    }
    if (!Number.isFinite(commNum) || commNum < 0 || commNum > 50) {
      errors.push("Tarif komisi harus berada pada rentang 0% hingga 50%.");
    }
    if (!Number.isFinite(baseNum) || baseNum < 0 || baseNum > 50_000_000) {
      errors.push("Base fee kreator tidak boleh negatif atau melebihi Rp 50.000.000.");
    }
    if (!Number.isFinite(thresholdNum) || thresholdNum < 0 || thresholdNum > 50_000_000) {
      errors.push("Batas bayar otomatis tidak valid.");
    }

    if (!Number.isInteger(completedNum) || !Number.isInteger(cancelledNum) || !Number.isInteger(returnedNum)) {
      errors.push("Jumlah order harus berupa angka bulat.");
    }

    if (errors.length > 0) {
      return { errors, result: null };
    }

    const result = calculateDeterministicEscrow({
      completedOrders: completedNum,
      cancelledOrders: cancelledNum,
      returnedOrders: returnedNum,
      avgOrderValueIdr: avgNum,
      avgDroppedOrderValueIdr: droppedAvgNum,
      commissionBps: Math.round(commNum * 100),
      baseFeeIdr: baseNum,
      hitlThresholdIdr: thresholdNum,
    });
    return { errors: [], result };
  }, [
    completedOrders,
    cancelledOrders,
    returnedOrders,
    avgDroppedOrderValue,
    avgOrderValue,
    commissionPct,
    baseFeeIdr,
    hitlThresholdIdr,
  ]);

  function applyPreset(presetId: string) {
    const preset = PHASE_B_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setCompletedOrders(String(preset.values.completedOrders));
    setCancelledOrders(String(preset.values.cancelledOrders));
    setReturnedOrders(String(preset.values.returnedOrders));
    setAvgDroppedOrderValue(
      String(preset.values.avgDroppedOrderValueIdr ?? preset.values.avgOrderValueIdr)
    );
    setAvgOrderValue(String(preset.values.avgOrderValueIdr));
    setCommissionPct(String(preset.values.commissionBps / 100));
    setBaseFeeIdr(String(preset.values.baseFeeIdr));
    setHitlThresholdIdr(String(preset.values.hitlThresholdIdr));
    setPhaseBLockedKey(null);
  }

  function clearPhaseBToEmpty() {
    setActivePresetId("custom");
    setCompletedOrders("0");
    setCancelledOrders("0");
    setReturnedOrders("0");
    setPhaseBLockedKey(null);
  }

  // Sama seperti backend: kunci hanya bergantung pada kampanye, kreator, dan periode.
  function simulateIdempotencyLock() {
    if (!phaseBParsed.result || phaseBParsed.result.totalOrders === 0) return;
    setPhaseBLoading(true);
    window.setTimeout(() => {
      setPhaseBLockedKey(DEMO_PAYOUT_IDENTITY);
      setPhaseBLoading(false);
    }, 220);
  }

  const effectiveComplianceScore = useMemo(() => {
    let score = PHASE_A_SCENARIO.baseScore;
    // Hanya override yang menaikkan skor video ini; revisi dan rencana ulang menunggu video baru.
    for (const f of PHASE_A_SCENARIO.findings) {
      const dec = decisions[f.id];
      if (dec === "OVERRIDDEN_SAFE") {
        score += f.severity === "CRITICAL" ? 30 : 15;
      }
    }
    return Math.min(100, score);
  }, [decisions]);

  return (
    <div className="sandbox-shell">
      <div className="sandbox-topbar">
        <div
          className="tablist-pills"
          role="tablist"
          aria-label="Pilih simulasi Fase A atau Fase B"
        >
          {SANDBOX_TABS.map((tab, index) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                aria-selected={isSelected}
                aria-controls={`panel-${tab.id}`}
                className="tab-pill"
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="status-chip status-neutral">
          Simulasi client-side · Tanpa login wall
        </span>
      </div>

      {/* PANEL FASE A */}
      <div
        id="panel-phase-a"
        role="tabpanel"
        aria-labelledby="tab-phase-a"
        hidden={activeTab !== "phase-a"}
      >
        {queueCleared ? (
          <div className="empty-state-box">
            <h3>Antrean audit sandbox sedang kosong</h3>
            <p className="muted" style={{ maxWidth: "48ch" }}>
              Tidak ada draf video yang menunggu peninjauan saat ini. Muat ulang sampel draf
              skincare ({PHASE_A_SCENARIO.creatorHandle}) untuk menguji penanda waktu dan gerbang
              persetujuan manusia kembali.
            </p>
            <button
              type="button"
              className="btn btn-obsidian"
              onClick={handleResetPhaseA}
            >
              Muat Ulang Draf Sampel
            </button>
          </div>
        ) : (
          <div className="sandbox-grid">
            <div className="sandbox-pane">
              <div className="video-meta-bar">
                <div>
                  <strong className="mono">{PHASE_A_SCENARIO.fileName}</strong>
                  <p className="muted" style={{ fontSize: "0.84rem" }}>
                    {PHASE_A_SCENARIO.creatorHandle} · {PHASE_A_SCENARIO.fileSizeLabel} ·{" "}
                    {PHASE_A_SCENARIO.durationSec} detik
                  </p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="mono" style={{ fontWeight: 700, fontSize: "1.08rem" }}>
                    Skor: {effectiveComplianceScore}/100
                  </div>
                  <div style={{ width: 130, marginTop: 4 }}>
                    <div className="hatch-bar-light" aria-hidden="true">
                      <div
                        className="hatch-bar-light-fill"
                        style={{ width: `${effectiveComplianceScore}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="timeline-stage">
                <div
                  className="focal-row"
                  style={{ fontSize: "0.84rem", fontWeight: 600 }}
                >
                  <span>Scrubber Pelanggaran Interaktif (Klik detik bermasalah)</span>
                  <span className="mono muted">
                    Fokus: {selectedFinding.timestampLabel}
                  </span>
                </div>

                <div className="timeline-track">
                  <div
                    className="timeline-fill"
                    style={{
                      width: `${(selectedFinding.timestampSec / PHASE_A_SCENARIO.durationSec) * 100}%`,
                    }}
                  />
                  {PHASE_A_SCENARIO.findings.map((finding) => {
                    const leftPct =
                      (finding.timestampSec / PHASE_A_SCENARIO.durationSec) * 100;
                    const isSelected = finding.id === selectedFinding.id;
                    return (
                      <button
                        key={finding.id}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={`Lompat ke temuan detik ${finding.timestampLabel} (${finding.severity})`}
                        className={`timeline-marker ${
                          finding.severity === "CRITICAL" ? "is-crit" : "is-warn"
                        }`}
                        style={{ left: `${leftPct}%` }}
                        onClick={() => {
                          setSelectedFindingId(finding.id);
                          setPhaseAFeedback(null);
                          setReplanError(null);
                        }}
                      >
                        {finding.timestampSec}s
                      </button>
                    );
                  })}
                </div>

                <div className="timeline-scale" aria-hidden="true">
                  <span>00:00</span>
                  <span>00:05</span>
                  <span>00:10</span>
                  <span>00:15</span>
                </div>

                <div className="marker-buttons">
                  {PHASE_A_SCENARIO.findings.map((finding) => {
                    const dec = decisions[finding.id] ?? "WAITING_HUMAN_APPROVAL";
                    return (
                      <button
                        key={finding.id}
                        type="button"
                        className="marker-btn"
                        aria-pressed={finding.id === selectedFinding.id}
                        onClick={() => {
                          setSelectedFindingId(finding.id);
                          setPhaseAFeedback(null);
                          setReplanError(null);
                        }}
                      >
                        <div className="focal-row" style={{ width: "100%" }}>
                          <span className="mono" style={{ fontWeight: 700 }}>
                            {finding.timestampLabel}
                          </span>
                          <span
                            className={`status-chip ${
                              dec !== "WAITING_HUMAN_APPROVAL"
                                ? "status-safe"
                                : finding.severity === "CRITICAL"
                                  ? "status-crit"
                                  : "status-hitl"
                            }`}
                          >
                            {dec !== "WAITING_HUMAN_APPROVAL"
                              ? DECISION_META[dec].label
                              : finding.severity}
                          </span>
                        </div>
                        <span style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                          {finding.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="finding-box">
                <div className="focal-row">
                  <h3>{selectedFinding.title}</h3>
                  <span className={DECISION_META[currentDecision].className}>
                    {DECISION_META[currentDecision].label}
                  </span>
                </div>

                <div
                  className={`quote-callout ${
                    selectedFinding.severity === "WARNING" ? "is-warn" : ""
                  }`}
                >
                  Kutipan transkrip ({selectedFinding.suggestedCutRange}): &ldquo;
                  {selectedFinding.violationQuote}&rdquo;
                </div>

                <p className="muted" style={{ fontSize: "0.9rem" }}>
                  {selectedFinding.riskExplanation}
                </p>

                <div className="safe-callout">
                  <strong>Saran subtitle aman:</strong>{" "}
                  {selectedFinding.safeSubtitleReplacement}
                </div>

                <div className="focal-row" style={{ fontSize: "0.84rem" }}>
                  <span className="muted">
                    Saran alat Luna:{" "}
                    <strong>{selectedFinding.lunaToolRecommendation}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-expanded={showDirectiveJson}
                    onClick={() => setShowDirectiveJson((prev) => !prev)}
                  >
                    {showDirectiveJson
                      ? "Sembunyikan Panduan Edit"
                      : "Lihat Panduan Edit Video"}
                  </button>
                </div>

                {showDirectiveJson && (
                  <pre className="code-block" aria-label="Contoh panduan edit video">
                    <code>{JSON.stringify(directivePreview, null, 2)}</code>
                  </pre>
                )}
              </div>
            </div>

            <div className="sandbox-pane">
              <div className="focal-row">
                <h3>Keputusan Anda</h3>
                <span className="mono muted" style={{ fontSize: "0.8rem" }}>
                  Memori Brand: {exceptionMemory.length}
                </span>
              </div>

              <p className="muted" style={{ fontSize: "0.88rem" }}>
                Revisi baru dikirim ke kreator setelah Anda memilih salah satu tindakan di
                bawah ini.
              </p>

              <div className="action-stack">
                <button
                  type="button"
                  className="btn btn-obsidian"
                  disabled={phaseALoading}
                  onClick={handleApproveRevision}
                >
                  {phaseALoading ? "Memproses..." : "Setujui & Kirim Revisi"}
                </button>
                <button
                  type="button"
                  className="btn btn-mint"
                  disabled={phaseALoading}
                  onClick={handleOverrideSafe}
                >
                  Izinkan, Simpan Aturan
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  disabled={phaseALoading}
                  aria-expanded={replanOpen}
                  onClick={() => {
                    setReplanOpen((prev) => !prev);
                    setReplanError(null);
                  }}
                >
                  Tolak &amp; Minta Rencana Ulang
                </button>
              </div>

              {replanOpen && (
                <form
                  className="finding-box"
                  onSubmit={handleSubmitReplan}
                  noValidate
                >
                  <div className="field-group">
                    <label htmlFor="replan-feedback-input" className="field-label">
                      Arahan koreksi untuk rencana ulang
                    </label>
                    <textarea
                      id="replan-feedback-input"
                      className="text-area"
                      value={replanFeedback}
                      onChange={(event) => {
                        setReplanFeedback(event.target.value);
                        if (replanError) setReplanError(null);
                      }}
                      placeholder="Contoh: Deadline tayang besok, minta edit subtitle ringan tanpa reshoot total."
                    />
                  </div>
                  {replanError && (
                    <div className="inline-alert is-error" role="alert">
                      {replanError}
                    </div>
                  )}
                  <div className="action-stack">
                    <button
                      type="submit"
                      className="btn btn-pine btn-sm"
                      disabled={phaseALoading}
                    >
                      Minta Rencana Ulang
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setReplanOpen(false);
                        setReplanError(null);
                      }}
                    >
                      Batal
                    </button>
                  </div>
                </form>
              )}

              {phaseALoading && (
                <div className="inline-alert is-info" role="status">
                  Mencatat keputusan ke riwayat sesi ini...
                </div>
              )}

              {!phaseALoading && phaseAFeedback && (
                <div className="inline-alert is-success" role="status">
                  <strong>Keputusan tercatat:</strong> {phaseAFeedback}
                </div>
              )}

              <div>
                <h4 style={{ fontSize: "0.92rem", marginBottom: 8 }}>
                  Riwayat Keputusan ({auditEntries.length})
                </h4>
                {auditEntries.length === 0 ? (
                  <p className="muted" style={{ fontSize: "0.84rem" }}>
                    Belum ada keputusan. Pilih salah satu tombol di atas.
                  </p>
                ) : (
                  <ul className="audit-mini-list">
                    {auditEntries.map((entry) => (
                      <li key={entry.id} className="audit-mini-item">
                        <div className="focal-row">
                          <strong>{entry.action}</strong>
                          <span className="mono muted" style={{ fontSize: "0.75rem" }}>
                            {entry.timestamp}
                          </span>
                        </div>
                        <span className="mono muted" style={{ fontSize: "0.76rem" }}>
                          {entry.findingLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="action-stack" style={{ paddingTop: 8, borderTop: "1px solid var(--border-subtle)" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setQueueCleared(true)}
                >
                  Kosongkan Antrean
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleResetPhaseA}
                >
                  Reset Simulasi
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* PANEL FASE B */}
      <div
        id="panel-phase-b"
        role="tabpanel"
        aria-labelledby="tab-phase-b"
        hidden={activeTab !== "phase-b"}
      >
        <div className="sandbox-grid">
          <div className="sandbox-pane">
            <div>
              <h3 style={{ marginBottom: 6 }}>Data Laporan &amp; Kebijakan</h3>
              <p className="muted" style={{ fontSize: "0.88rem" }}>
                Ubah angka di bawah atau pilih skenario. Komisi dihitung dengan rumus yang sama
                seperti di dashboard, bukan oleh AI.
              </p>
            </div>

            <div className="preset-row">
              {PHASE_B_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`btn btn-sm ${
                    activePresetId === preset.id ? "btn-obsidian" : ""
                  }`}
                  onClick={() => applyPreset(preset.id)}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                onClick={clearPhaseBToEmpty}
              >
                Reset ke 0 Order
              </button>
            </div>

            <div className="input-grid-2">
              <div className="field-group">
                <label htmlFor="sim-completed" className="field-label">
                  Order Selesai (COMPLETED)
                </label>
                <input
                  id="sim-completed"
                  type="number"
                  min={0}
                  max={10000}
                  className="text-input mono"
                  value={completedOrders}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setCompletedOrders(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sim-cancelled" className="field-label">
                  Order Batal (CANCELLED)
                </label>
                <input
                  id="sim-cancelled"
                  type="number"
                  min={0}
                  max={10000}
                  className="text-input mono"
                  value={cancelledOrders}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setCancelledOrders(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sim-returned" className="field-label">
                  Order Retur (RETURNED)
                </label>
                <input
                  id="sim-returned"
                  type="number"
                  min={0}
                  max={10000}
                  className="text-input mono"
                  value={returnedOrders}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setReturnedOrders(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sim-aov" className="field-label">
                  Rata-rata Nilai Order (Rp)
                </label>
                <input
                  id="sim-aov"
                  type="number"
                  min={1000}
                  step={1000}
                  className="text-input mono"
                  value={avgOrderValue}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setAvgOrderValue(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sim-dropped-aov" className="field-label">
                  Rata-rata Nilai Order Batal/Retur (Rp)
                </label>
                <input
                  id="sim-dropped-aov"
                  type="number"
                  min={1000}
                  step={1000}
                  className="text-input mono"
                  value={avgDroppedOrderValue}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setAvgDroppedOrderValue(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sim-commission" className="field-label">
                  <span>Tarif Komisi (%)</span>
                  <span className="mono muted">{commissionPct || "0"}%</span>
                </label>
                <input
                  id="sim-commission"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  className="text-input mono"
                  value={commissionPct}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setCommissionPct(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sim-base-fee" className="field-label">
                  Base Fee Kreator (Rp)
                </label>
                <input
                  id="sim-base-fee"
                  type="number"
                  min={0}
                  step={25000}
                  className="text-input mono"
                  value={baseFeeIdr}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setBaseFeeIdr(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sim-threshold" className="field-label">
                  Batas Bayar Otomatis (Rp)
                </label>
                <input
                  id="sim-threshold"
                  type="number"
                  min={0}
                  step={50000}
                  className="text-input mono"
                  value={hitlThresholdIdr}
                  onChange={(event) => {
                    setActivePresetId("custom");
                    setHitlThresholdIdr(event.target.value);
                    setPhaseBLockedKey(null);
                  }}
                />
              </div>
            </div>

            {phaseBParsed.errors.length > 0 && (
              <div className="inline-alert is-error" role="alert">
                <strong>Input belum valid:</strong>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                  {phaseBParsed.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="escrow-total-card">
            {!phaseBParsed.result ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <h3>Menunggu input valid</h3>
                <p className="focal-obsidian-note">
                  Perbaiki nilai yang ditandai agar komisi bersih bisa dihitung.
                </p>
              </div>
            ) : phaseBParsed.result.totalOrders === 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <span className="status-chip status-neutral" style={{ alignSelf: "flex-start" }}>
                  Belum ada data order CSV
                </span>
                <h3>Rekonsiliasi kosong (0 order)</h3>
                <p className="focal-obsidian-note">
                  Masukkan jumlah order selesai atau pilih salah satu skenario di sebelah kiri.
                </p>
                <button
                  type="button"
                  className="btn btn-mint btn-sm"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() => applyPreset("proposal")}
                >
                  Muat Skenario Fase B Proposal
                </button>
              </div>
            ) : (
              <>
                <div className="focal-row">
                  <span className="focal-kicker">Estimasi Komisi Bersih</span>
                  <span className={GATE_META[phaseBParsed.result.gateStatus].className}>
                    {GATE_META[phaseBParsed.result.gateStatus].label}
                  </span>
                </div>

                <div className="focal-obsidian-value">
                  {formatIdr(phaseBParsed.result.netPayoutIdr)}
                </div>
                {phaseBParsed.result.carryForwardDebtIdr > 0n && (
                  <p className="focal-obsidian-note">
                    Potongan retur melebihi komisi order selesai, jadi komisi bulan ini Rp 0 dan
                    sisa potongan {formatIdr(phaseBParsed.result.carryForwardDebtIdr)} dibawa ke
                    periode berikutnya.
                  </p>
                )}

                <div className="escrow-breakdown">
                  <div className="escrow-line">
                    <span>Total order terbaca</span>
                    <strong>{phaseBParsed.result.totalOrders} order</strong>
                  </div>
                  <div className="escrow-line">
                    <span>Nilai order selesai</span>
                    <strong>{formatIdr(phaseBParsed.result.netValidGmvIdr)}</strong>
                  </div>
                  <div className="escrow-line">
                    <span>Komisi dari order selesai</span>
                    <strong>{formatIdr(phaseBParsed.result.validCommissionIdr)}</strong>
                  </div>
                  <div className="escrow-line">
                    <span>Base fee</span>
                    <strong>{formatIdr(phaseBParsed.result.baseFeeIdr)}</strong>
                  </div>
                  <div className="escrow-line">
                    <span>Potongan order retur</span>
                    <strong>-{formatIdr(phaseBParsed.result.returnDeductionIdr)}</strong>
                  </div>
                  <div className="escrow-line">
                    <span>Komisi tidak jadi salah bayar (retur + batal)</span>
                    <strong>{formatIdr(phaseBParsed.result.preventedLeakageIdr)}</strong>
                  </div>
                  <div className="escrow-line">
                    <span>Tingkat retur (retur / selesai + retur)</span>
                    <strong>{phaseBParsed.result.returnRatePct}%</strong>
                  </div>
                  <div className="escrow-line">
                    <span>Kunci pembayaran periode ini</span>
                    <strong style={{ fontSize: "0.78rem" }}>Kampanye Serum Q1 · Kreator demo · 2027-01</strong>
                  </div>
                </div>

                {phaseBParsed.result.gateReasons.length > 0 ? (
                  <div className="inline-alert is-info">
                    <strong>Perlu ditinjau dulu:</strong>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                      {phaseBParsed.result.gateReasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="inline-alert is-success">
                    Tingkat retur aman dan nilai bersih di bawah batas. Komisi siap masuk antrean
                    bayar otomatis.
                  </div>
                )}

                <div className="action-stack">
                  <button
                    type="button"
                    className="btn btn-mint"
                    disabled={phaseBLoading}
                    onClick={simulateIdempotencyLock}
                  >
                    {phaseBLoading ? "Memeriksa..." : "Simulasikan Bayar Ulang Periode Ini"}
                  </button>
                </div>

                {phaseBLockedKey && (
                  <div className="inline-alert is-success" role="status">
                    Komisi periode ini sudah diajukan, jadi pengajuan ulang ditolak untuk
                    mencegah pembayaran ganda. Kunci tetap sama walaupun jumlah order berubah.
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

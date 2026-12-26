"use client";

import { useEffect, useState } from "react";
import type {
  AgentRunRecord,
  CampaignRecord,
  SubmissionRecord,
  ToolCallTraceEntry,
} from "@/db/types";
import type { AppRole, WorkspaceSection } from "@/lib/roles";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import { StoryboardCanvas } from "./StoryboardCanvas";
import type { RevisionGuideDto, RulebookSummaryDto } from "./types";

interface ComplianceTabProps {
  readonly role: AppRole;
  readonly campaign: CampaignRecord;
  readonly rulebooks: readonly RulebookSummaryDto[];
  readonly submissions: readonly SubmissionRecord[];
  readonly companion: CompanionStatusResponse | null;
  readonly selectedSubmissionId: string;
  readonly initialRun: AgentRunRecord | null;
  readonly activeCreatorHandle?: string;
  readonly onSelectSubmission: (id: string) => void;
  readonly onChangeRulebook: (presetId: CampaignRecord["rulebookPreset"]) => Promise<void>;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
  readonly onNavigate: (section: WorkspaceSection) => void;
}

export function ComplianceTab({
  role,
  campaign,
  rulebooks,
  submissions,
  companion,
  selectedSubmissionId,
  initialRun,
  activeCreatorHandle,
  onSelectSubmission,
  onChangeRulebook,
  onDataMutated,
  onNavigate,
}: ComplianceTabProps) {
  const isCreatorView = role === "creator";
  const isDevView = role === "developer";

  const scopedSubmissions = isCreatorView && activeCreatorHandle
    ? submissions.filter(
        (s) => s.creatorHandle.toLowerCase() === activeCreatorHandle.toLowerCase(),
      )
    : submissions;
  const visibleSubmissions = scopedSubmissions.length > 0 ? scopedSubmissions : submissions;

  const activeSubmission =
    visibleSubmissions.find((s) => s.id === selectedSubmissionId) ?? visibleSubmissions[0] ?? null;

  const [currentSec, setCurrentSec] = useState(
    activeSubmission?.violations[0]?.timestampSec ?? 0,
  );
  const [liveTrace, setLiveTrace] = useState<ToolCallTraceEntry[]>(
    initialRun?.toolCalls ?? [],
  );
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [guideState, setGuideState] = useState<{
    subId: string;
    data: RevisionGuideDto;
  } | null>(null);
  const [copiedDirective, setCopiedDirective] = useState(false);
  const [isDispatchingLocal, setIsDispatchingLocal] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);

  const guide =
    activeSubmission && guideState?.subId === activeSubmission.id
      ? guideState.data
      : null;

  const [uploadHandle, setUploadHandle] = useState(activeCreatorHandle || "@nadia.glow");
  const [uploadCaption, setUploadCaption] = useState(
    "Review GlowSerum Niacinamide 5% membantu mencerahkan tampilan kulit secara bertahap. Kode GLOW15 #ad",
  );
  const [uploadTranscript, setUploadTranscript] = useState(
    "Halo semuanya, pemakaian rutin GlowSerum Niacinamide 5 persen membantu kulit tampak lebih cerah dan lembap. Pakai kode GLOW15 ya!",
  );
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const activeSubId = activeSubmission?.id ?? "";
  const activeSubScore = activeSubmission?.complianceScore ?? null;
  const activeSubStatus = activeSubmission?.status ?? "";

  useEffect(() => {
    if (!activeSubId) return;
    let cancelled = false;
    fetch(`/api/submissions/${activeSubId}/revision-guide`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RevisionGuideDto | null) => {
        if (!cancelled && data) {
          setGuideState({ subId: activeSubId, data });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeSubId, activeSubScore, activeSubStatus]);

  function handleSelectSub(nextId: string) {
    onSelectSubmission(nextId);
    const nextSub = visibleSubmissions.find((s) => s.id === nextId);
    setCurrentSec(nextSub?.violations[0]?.timestampSec ?? 0);
    setAuditError(null);
  }

  async function runSseAudit() {
    if (!activeSubmission) return;
    setIsAuditing(true);
    setAuditError(null);
    setLiveTrace([]);

    try {
      const res = await fetch(`/api/submissions/${activeSubmission.id}/audit?stream=1`, {
        method: "POST",
        headers: { Accept: "text/event-stream" },
      });

      if (!res.ok || !res.body) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.message || "Gagal menjalankan pemeriksaan klip AI.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const rawChunk of chunks) {
          const eventMatch = rawChunk.match(/^event:\s*(.+)$/m);
          const dataMatch = rawChunk.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const evtName = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (evtName === "tool_call") {
            setLiveTrace((prev) => [...prev, payload as ToolCallTraceEntry]);
          } else if (evtName === "error") {
            setAuditError(payload.message || "Terjadi kendala saat memeriksa klip.");
          }
        }
      }

      await onDataMutated(
        `Pemeriksaan klip selesai untuk ${activeSubmission.creatorHandle}. Skor kelayakan dan catatan revisi diperbarui.`,
      );
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Pemeriksaan gagal dijalankan.");
    } finally {
      setIsAuditing(false);
    }
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsUploading(true);
    setUploadError(null);

    try {
      let res: Response;
      if (uploadFile) {
        const formData = new FormData();
        formData.set("campaignId", campaign.id);
        formData.set("creatorHandle", isCreatorView && activeCreatorHandle ? activeCreatorHandle : uploadHandle);
        formData.set("caption", uploadCaption);
        formData.set("transcript", uploadTranscript);
        formData.set("durationSec", "15");
        formData.set("file", uploadFile);
        res = await fetch("/api/submissions/upload", { method: "POST", body: formData });
      } else {
        res = await fetch("/api/submissions/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            campaignId: campaign.id,
            creatorHandle: isCreatorView && activeCreatorHandle ? activeCreatorHandle : uploadHandle,
            caption: uploadCaption,
            transcript: uploadTranscript,
            durationSec: 15,
            sourceEngine: "direct_upload",
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Pengajuan klip video ditolak.");

      const newSub = data.submission as SubmissionRecord;
      setUploadFile(null);
      handleSelectSub(newSub.id);
      await onDataMutated(`Klip baru ${newSub.creatorHandle} v${newSub.version} berhasil diajukan.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Gagal mengunggah klip.");
    } finally {
      setIsUploading(false);
    }
  }

  async function copyDirectiveJson() {
    if (!guide?.cutFixDirective) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(guide.cutFixDirective, null, 2));
      setCopiedDirective(true);
      window.setTimeout(() => setCopiedDirective(false), 2000);
    } catch {
      setCopiedDirective(false);
    }
  }

  async function dispatchToLocalBeEngine() {
    if (!activeSubmission) return;
    setIsDispatchingLocal(true);
    setDispatchNotice(null);
    try {
      const res = await fetch("/api/local-engine/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId: activeSubmission.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal mengirim panduan ke BE Local.");
      setDispatchNotice(data.message);
      await onDataMutated(data.message);
    } catch (err) {
      setDispatchNotice(err instanceof Error ? err.message : "Gagal menghubungi BE Local.");
    } finally {
      setIsDispatchingLocal(false);
    }
  }

  if (!activeSubmission) {
    return (
      <section className="empty-state" aria-label="Belum ada klip">
        <h2>Belum ada klip video</h2>
        <p className="text-sm muted">Ajukan klip video pertama Anda untuk mulai pemeriksaan otomatis.</p>
      </section>
    );
  }

  const score = activeSubmission.complianceScore;
  const scoreClass =
    score === null ? "" : score >= 90 ? "chip-safe" : score >= 70 ? "chip-warn" : "chip-crit";

  return (
    <section className="stack-lg" aria-labelledby="clips-heading">
      <div className="row-between">
        <div className="stack-xs">
          <h1 id="clips-heading">
            {isCreatorView ? "Klip & Pengajuan Saya" : "Studio Review Klip Video"}
          </h1>
          <p className="text-sm muted">
            {isCreatorView
              ? "Periksa skor kelayakan video sebelum tayang, lihat saran perbaikan per detik, dan ajukan versi revisi Anda."
              : "Tinjau pratinjau klip per detik, jalankan pemeriksaan kepatuhan otomatis AI, dan kirim panduan edit ringan ke kreator."}
          </p>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-emerald"
            onClick={runSseAudit}
            disabled={isAuditing}
          >
            {isAuditing
              ? "Memeriksa Klip..."
              : isCreatorView
                ? "Cek Kelayakan Klip (AI)"
                : "Jalankan Pemeriksaan AI"}
          </button>
          {!isCreatorView && (
            <button type="button" className="btn" onClick={() => onNavigate("approvals")}>
              Pusat Persetujuan
            </button>
          )}
        </div>
      </div>

      {/* Controls Strip */}
      <div className="card row-between">
        <div className="field-group" style={{ minWidth: "240px", flex: "1 1 260px" }}>
          <label htmlFor="submission-select" className="field-label">
            {isCreatorView ? "Pilih Versi Klip Anda" : "Pilih Klip Kreator"}
          </label>
          <select
            id="submission-select"
            className="select"
            value={activeSubmission.id}
            onChange={(e) => handleSelectSub(e.target.value)}
          >
            {visibleSubmissions.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.creatorHandle} (v{sub.version}) | Skor:{" "}
                {sub.complianceScore !== null ? `${sub.complianceScore}/100` : "Menunggu"}
              </option>
            ))}
          </select>
        </div>

        {!isCreatorView && (
          <div className="field-group" style={{ minWidth: "240px", flex: "1 1 260px" }}>
            <label htmlFor="rulebook-select" className="field-label">
              Standar Panduan Kampanye
            </label>
            <select
              id="rulebook-select"
              className="select"
              value={campaign.rulebookPreset}
              onChange={(e) =>
                void onChangeRulebook(e.target.value as CampaignRecord["rulebookPreset"])
              }
            >
              {rulebooks.map((rb) => (
                <option key={rb.presetId} value={rb.presetId}>
                  {rb.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {auditError && (
        <div className="alert-box alert-error" role="alert">
          <span>{auditError}</span>
          <button type="button" className="btn btn-sm" onClick={runSseAudit}>
            Coba Lagi
          </button>
        </div>
      )}

      <div className="split-studio">
        {/* Left: Storyboard + Findings + Upload Form */}
        <div className="stack-md">
          <div className="card stack-md">
            <div className="row-between">
              <h2>Pratinjau &amp; Penanda Waktu</h2>
              <span className={`chip mono ${scoreClass}`}>
                Skor Kelayakan: {score !== null ? `${score}/100` : "Menunggu"}
              </span>
            </div>

            <StoryboardCanvas
              submission={activeSubmission}
              currentSec={currentSec}
              onSeek={setCurrentSec}
            />

            <div className="card-elevated stack-xs">
              <span className="text-xs muted" style={{ fontWeight: 700 }}>
                Caption Video
              </span>
              <p className="text-sm">{activeSubmission.caption}</p>
            </div>

            <div className="stack-sm">
              <h3>Catatan Review ({activeSubmission.violations.length})</h3>
              {activeSubmission.violations.length === 0 ? (
                <div className="alert-box alert-safe">
                  <span>
                    Seluruh poin brief dan keamanan klaim terpenuhi. Klip ini layak dipublikasikan.
                  </span>
                </div>
              ) : (
                activeSubmission.violations.map((v) => (
                  <div key={v.id} className="card-elevated stack-xs">
                    <div className="row-between">
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-sm mono"
                          onClick={() => setCurrentSec(v.timestampSec)}
                        >
                          Detik {v.timestampLabel}
                        </button>
                        <span
                          className={`chip ${
                            v.severity === "CRITICAL" ? "chip-crit" : "chip-warn"
                          }`}
                        >
                          {v.severity === "CRITICAL" ? "Wajib Diperbaiki" : "Saran Revisi"}
                        </span>
                      </div>
                      <span className="text-xs mono muted">Rentang edit: {v.suggestedCutRange}</span>
                    </div>
                    <p className="text-sm">
                      <strong>Terdeteksi:</strong> &ldquo;{v.violationQuote}&rdquo;
                    </p>
                    <p className="text-xs muted">{v.reason}</p>
                    <p className="text-xs" style={{ color: "var(--safe-fg)", fontWeight: 600 }}>
                      Rekomendasi kalimat aman: &ldquo;{v.safeSubtitleReplacement}&rdquo;
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Submit New / Revised Clip Form */}
          <form className="card stack-md" onSubmit={handleUploadSubmit}>
            <div className="stack-xs">
              <h2>{isCreatorView ? "Ajukan Klip Baru / Versi Revisi" : "Unggah Draf Klip Baru"}</h2>
              <p className="text-xs muted">
                Format video yang didukung: MP4 atau WebM (maksimal 12 MB).
              </p>
            </div>

            {uploadError && (
              <div className="alert-box alert-error" role="alert">
                <span>{uploadError}</span>
              </div>
            )}

            <div className="split-even">
              {!isCreatorView && (
                <div className="field-group">
                  <label htmlFor="upload-handle" className="field-label">
                    Akun Kreator
                  </label>
                  <input
                    id="upload-handle"
                    className="input"
                    value={uploadHandle}
                    onChange={(e) => setUploadHandle(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="field-group" style={{ gridColumn: isCreatorView ? "1 / -1" : undefined }}>
                <label htmlFor="upload-video" className="field-label">
                  File Video MP4/WebM (Opsional, maks 12 MB)
                </label>
                <input
                  id="upload-video"
                  type="file"
                  accept="video/mp4,video/webm"
                  className="input"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="upload-transcript" className="field-label">
                Naskah / Ucapan Utama di Video
              </label>
              <textarea
                id="upload-transcript"
                className="textarea"
                value={uploadTranscript}
                onChange={(e) => setUploadTranscript(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="upload-caption" className="field-label">
                Caption Postingan
              </label>
              <input
                id="upload-caption"
                className="input"
                value={uploadCaption}
                onChange={(e) => setUploadCaption(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={isUploading}>
              {isUploading ? "Mengirim Klip..." : "Ajukan Klip untuk Review"}
            </button>
          </form>
        </div>

        {/* Right: Friendly Edit Guide for Clipper/Admin + Technical JSON/Trace for Developer */}
        <div className="stack-md">
          <div className="card scroll-reveal stack-md">
            <div className="row-between">
              <div className="stack-xs">
                <h2>Panduan Edit Cepat &amp; Integrasi BE Local</h2>
                <span className="text-xs muted">
                  Status: {companion?.available ? `${companion.engineName} Terhubung` : "Mode Mandiri (Handoff JSON Siap)"}
                </span>
              </div>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void dispatchToLocalBeEngine()}
                  disabled={isDispatchingLocal || !guide}
                >
                  {isDispatchingLocal ? "Mengirim..." : "Kirim ke BE / Luna"}
                </button>
                {!isCreatorView && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={copyDirectiveJson}
                    disabled={!guide}
                  >
                    {copiedDirective ? "Tersalin" : "Salin JSON"}
                  </button>
                )}
              </div>
            </div>
            {dispatchNotice && (
              <div className="alert-box alert-safe" role="status">
                <span className="text-xs">{dispatchNotice}</span>
              </div>
            )}
            <p className="text-xs muted">
              {guide?.summary ??
                "Panduan potong dan perbaikan subtitle otomatis agar kreator cukup edit ringan di editor klip."}
            </p>

            {guide && guide.actionItems.length > 0 ? (
              <div className="stack-sm">
                {guide.actionItems.map((item, idx) => (
                  <div key={`${item.timestamp}-${idx}`} className="card-elevated stack-xs">
                    <div className="row-between">
                      <span className="chip mono">Detik {item.suggestedCutRange}</span>
                      <span className="text-xs muted">{item.lunaToolRecommendation}</span>
                    </div>
                    <p className="text-xs text-secondary">
                      <strong>Ganti dengan:</strong> {item.safeSubtitleReplacement}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="alert-box alert-safe">
                <span>Tidak ada langkah revisi diperlukan untuk klip ini.</span>
              </div>
            )}

            {isDevView && guide && (
              <pre className="code-block">
                {JSON.stringify(guide.cutFixDirective, null, 2)}
              </pre>
            )}
          </div>

          {/* Step-by-Step AI Review Progress */}
          <div className="card stack-md">
            <div className="row-between">
              <h2>{isDevView ? "Live Tool Trace (SSE)" : "Riwayat Pemeriksaan Otomatis"}</h2>
              <span className="chip mono">
                {isAuditing ? "Memproses..." : `${liveTrace.length} tahap`}
              </span>
            </div>

            {liveTrace.length === 0 ? (
              <div className="empty-state">
                <p className="text-xs muted">
                  Klik &ldquo;{isCreatorView ? "Cek Kelayakan Klip (AI)" : "Jalankan Pemeriksaan AI"}&rdquo; untuk menjalankan evaluasi terbaru.
                </p>
              </div>
            ) : (
              <ol className="trace-list" aria-live="polite">
                {liveTrace.map((entry) => (
                  <li
                    key={entry.id}
                    className={`trace-item stack-xs ${
                      entry.executionStatus === "INTERCEPTED_HITL" ? "is-hitl" : ""
                    }`}
                  >
                    <div className="row-between">
                      <span className="text-xs" style={{ fontWeight: 700 }}>
                        {isDevView ? `#${entry.sequenceNo} ${entry.toolName}` : `Tahap ${entry.sequenceNo}`}
                      </span>
                      <span
                        className={`chip ${
                          entry.executionStatus === "INTERCEPTED_HITL" ? "chip-warn" : "chip-safe"
                        }`}
                      >
                        {entry.executionStatus === "INTERCEPTED_HITL"
                          ? "Diteruskan ke Persetujuan"
                          : "Selesai"}
                      </span>
                    </div>
                    <p className="text-xs text-secondary">{entry.summary}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AgentRunRecord,
  CampaignRecord,
  SubmissionRecord,
  ToolCallTraceEntry,
} from "@/db/types";
import {
  labelCheckStep,
  labelCheckStepStatus,
  labelDetectionSource,
  labelEditOperation,
  labelRuleCode,
  labelSeverity,
  labelSubmissionStatus,
} from "@/lib/labels";
import { getRulebookPreset } from "@/services/compliance/rulebooks";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import { SocialLinksBadges } from "./SocialPlatformUi";
import { StoryboardCanvas } from "./StoryboardCanvas";
import type {
  RevisionGuideDto,
  RulebookSummaryDto,
  SerializedCreatorDto,
  WorkspaceTab,
} from "./types";

interface ComplianceTabProps {
  readonly campaign: CampaignRecord;
  readonly rulebooks: readonly RulebookSummaryDto[];
  readonly creators: readonly SerializedCreatorDto[];
  readonly submissions: readonly SubmissionRecord[];
  readonly companion?: CompanionStatusResponse | null;
  readonly selectedSubmissionId: string;
  readonly initialRun: AgentRunRecord | null;
  readonly onSelectSubmission: (id: string) => void;
  readonly onChangeRulebook: (presetId: CampaignRecord["rulebookPreset"]) => Promise<void>;
  readonly onRefreshCompanion?: () => Promise<void>;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
  readonly onNavigate: (tab: WorkspaceTab) => void;
}

function formatSecRange(startSec: number, endSec: number): string {
  const fmt = (n: number) => {
    const s = Math.max(0, Math.floor(n));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };
  return `${fmt(startSec)} - ${fmt(endSec)}`;
}

export function ComplianceTab({
  campaign,
  rulebooks,
  creators,
  submissions,
  companion,
  selectedSubmissionId,
  initialRun,
  onSelectSubmission,
  onChangeRulebook,
  onRefreshCompanion,
  onDataMutated,
  onNavigate,
}: ComplianceTabProps) {
  const activeSubmission =
    submissions.find((s) => s.id === selectedSubmissionId) ?? submissions[0] ?? null;
  const activeCreator = activeSubmission
    ? creators.find(
        (c) => c.handle.toLowerCase() === activeSubmission.creatorHandle.toLowerCase(),
      ) ?? null
    : null;

  const videoRef = useRef<HTMLVideoElement | null>(null);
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
  const [copiedGuide, setCopiedGuide] = useState(false);
  const [isCheckingCompanion, setIsCheckingCompanion] = useState(false);

  const guide =
    activeSubmission && guideState?.subId === activeSubmission.id
      ? guideState.data
      : null;

  const [uploadHandle, setUploadHandle] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadTranscript, setUploadTranscript] = useState("");
  const [uploadDurationSec, setUploadDurationSec] = useState("15");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isDraggingUpload, setIsDraggingUpload] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const activeRulebook = getRulebookPreset(campaign.rulebookPreset);

  const uploadPreviewUrl = useMemo(
    () => (uploadFile ? URL.createObjectURL(uploadFile) : null),
    [uploadFile],
  );

  useEffect(() => {
    return () => {
      if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    };
  }, [uploadPreviewUrl]);

  const activeSubId = activeSubmission?.id ?? "";
  const activeSubScore = activeSubmission?.complianceScore ?? null;
  const activeSubStatus = activeSubmission?.status ?? "";

  useEffect(() => {
    if (!activeSubId) return;
    let cancelled = false;
    fetch(`/api/submissions/${activeSubId}/revision-guide`, { cache: "no-store" })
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
    const nextSub = submissions.find((s) => s.id === nextId);
    setCurrentSec(nextSub?.violations[0]?.timestampSec ?? 0);
    setAuditError(null);
  }

  function seekToSecond(sec: number) {
    setCurrentSec(sec);
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
    }
  }

  async function runComplianceCheck() {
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
        throw new Error(errJson?.message || "Pemeriksaan video gagal dijalankan.");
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
            setAuditError(payload.message || "Terjadi kendala saat memeriksa video.");
          }
        }
      }

      await onDataMutated(
        `Pemeriksaan selesai untuk video ${activeSubmission.creatorHandle}. Skor dan catatan perbaikan telah diperbarui.`,
      );
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Pemeriksaan video gagal dijalankan.");
    } finally {
      setIsAuditing(false);
    }
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsUploading(true);
    setUploadError(null);

    try {
      const dur = Math.min(600, Math.max(3, Number(uploadDurationSec) || 15));
      let res: Response;
      if (uploadFile) {
        const formData = new FormData();
        formData.set("campaignId", campaign.id);
        formData.set("creatorHandle", uploadHandle.trim());
        formData.set("caption", uploadCaption.trim());
        formData.set("transcript", uploadTranscript.trim());
        formData.set("durationSec", String(dur));
        formData.set("file", uploadFile);
        res = await fetch("/api/submissions/upload", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/submissions/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            campaignId: campaign.id,
            creatorHandle: uploadHandle.trim(),
            caption: uploadCaption.trim(),
            transcript: uploadTranscript.trim(),
            durationSec: dur,
            sourceEngine: "direct_upload",
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Unggahan draf video tidak dapat diproses.");
      }

      const newSub = data.submission as SubmissionRecord;
      setUploadHandle("");
      setUploadCaption("");
      setUploadTranscript("");
      setUploadFile(null);
      onSelectSubmission(newSub.id);
      await onDataMutated(
        `Draf video ${newSub.creatorHandle} (versi ${newSub.version}) berhasil disimpan dan siap diperiksa.`,
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Gagal menyimpan draf video.");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleCheckCompanion() {
    if (!onRefreshCompanion) return;
    setIsCheckingCompanion(true);
    try {
      await onRefreshCompanion();
    } finally {
      setIsCheckingCompanion(false);
    }
  }

  function downloadRevisionDirectiveJson() {
    if (!guide || !activeSubmission) return;
    const payload = {
      submissionId: guide.submissionId,
      creatorHandle: guide.creatorHandle,
      version: guide.version,
      companionMode: guide.companionMode,
      lunaStudioUrl: guide.lunaStudioUrl,
      summary: guide.summary,
      actionItems: guide.actionItems,
      cutFixDirective: guide.cutFixDirective,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `panduan-edit-${activeSubmission.creatorHandle.replace("@", "")}-v${activeSubmission.version}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyCreatorGuide() {
    if (!guide || !activeSubmission) return;
    const ops = guide.cutFixDirective.operations;
    const lines = [
      `Panduan Revisi untuk ${activeSubmission.creatorHandle} (Versi ${activeSubmission.version})`,
      guide.summary,
      "",
      ...ops.map(
        (op, idx) =>
          `${idx + 1}. [${formatSecRange(op.startSec, op.endSec)}] ${labelEditOperation(op.op)}: ${op.reason}${op.replacementText ? ` -> Ganti dengan: "${op.replacementText}"` : ""}`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedGuide(true);
      window.setTimeout(() => setCopiedGuide(false), 2200);
    } catch {
      setCopiedGuide(false);
    }
  }

  const score = activeSubmission?.complianceScore ?? null;
  const scoreClass =
    score === null ? "" : score >= 90 ? "status-safe" : score >= 70 ? "status-hitl" : "status-crit";

  return (
    <section className="stack-lg" aria-label="Pemeriksaan video kreator">
      {/* Top Control Bar */}
      <div className="surface-card toolbar-grid">
        <div className="field-group">
          <label htmlFor="submission-select" className="field-label">
            Pilih Draf Video ({submissions.length})
          </label>
          <select
            id="submission-select"
            className="select"
            value={activeSubmission?.id ?? ""}
            disabled={submissions.length === 0}
            onChange={(e) => handleSelectSub(e.target.value)}
          >
            {submissions.length === 0 ? (
              <option value="">Belum ada draf video pada kampanye ini</option>
            ) : (
              submissions.map((sub) => {
                const st = labelSubmissionStatus(sub.status);
                return (
                  <option key={sub.id} value={sub.id}>
                    {sub.creatorHandle} (Versi {sub.version}) ·{" "}
                    {sub.complianceScore !== null ? `Skor ${sub.complianceScore}/100` : "Belum diperiksa"}{" "}
                    · {st.label}
                  </option>
                );
              })
            )}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="rulebook-select" className="field-label">
            Standar Pemeriksaan Produk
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

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-brand"
            onClick={runComplianceCheck}
            disabled={isAuditing || !activeSubmission}
          >
            {isAuditing ? "Sedang Memeriksa..." : "Periksa Video Sekarang"}
          </button>
          <button type="button" className="btn" onClick={() => onNavigate("approvals")}>
            Lihat Persetujuan
          </button>
        </div>
      </div>

      {auditError && (
        <div className="alert-box alert-error" role="alert">
          <span>{auditError}</span>
          {activeSubmission && (
            <button type="button" className="btn btn-sm" onClick={runComplianceCheck}>
              Coba Lagi
            </button>
          )}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="dashboard-split-studio">
        {/* Left: Video Preview + Violations + Upload Form */}
        <div className="stack-md">
          {activeSubmission ? (
            <div className="surface-card stack-md">
              <div className="row-between">
                <div className="stack-xs">
                  <h2>
                    {activeSubmission.creatorHandle} (Versi {activeSubmission.version})
                  </h2>
                  <p className="text-xs muted">
                    {activeSubmission.videoMimeType
                      ? "Video terunggah dan siap diputar"
                      : "Draf naskah dan caption"}
                  </p>
                  {activeCreator && activeCreator.socialAccounts.length > 0 && (
                    <SocialLinksBadges accounts={activeCreator.socialAccounts} />
                  )}
                </div>
                <div className="row-wrap">
                  <span
                    className={`status-chip ${labelSubmissionStatus(activeSubmission.status).cls}`}
                  >
                    {labelSubmissionStatus(activeSubmission.status).label}
                  </span>
                  <span className={`status-chip tabular-nums ${scoreClass}`}>
                    {score !== null ? `Skor ${score}/100` : "Belum Dinilai"}
                  </span>
                </div>
              </div>

              {activeSubmission.videoSignedUrl ? (
                <div className="video-player-wrap">
                  <video
                    ref={videoRef}
                    src={activeSubmission.videoSignedUrl}
                    controls
                    width={760}
                    height={428}
                    className="real-video-player"
                    onTimeUpdate={(e) =>
                      setCurrentSec(Math.floor(e.currentTarget.currentTime))
                    }
                  />
                </div>
              ) : (
                <StoryboardCanvas
                  submission={activeSubmission}
                  currentSec={currentSec}
                  onSeek={seekToSecond}
                />
              )}

              <div className="surface-subtle stack-xs">
                <span className="text-xs muted" style={{ fontWeight: 600 }}>
                  Caption Postingan Kreator
                </span>
                <p className="text-sm">{activeSubmission.caption}</p>
              </div>

              <div className="stack-sm">
                <h3>Catatan Pemeriksaan ({activeSubmission.violations.length})</h3>
                {activeSubmission.violations.length === 0 ? (
                  <div className="alert-box alert-safe">
                    <span>
                      {activeSubmission.complianceScore === null
                        ? "Draf ini belum diperiksa. Klik 'Periksa Video Sekarang' di bagian atas untuk mengecek kelayakan konten."
                        : "Tidak ada masalah ditemukan. Konten sudah sesuai aturan produk dan siap tayang."}
                    </span>
                  </div>
                ) : (
                  <div className="divider-list">
                    {activeSubmission.violations.map((v) => (
                      <div key={v.id} className="divider-item stack-xs">
                        <div className="row-between">
                          <div className="row-wrap">
                            <span
                              className={`status-chip ${
                                v.severity === "CRITICAL" ? "status-crit" : "status-hitl"
                              }`}
                            >
                              {labelSeverity(v.severity)}
                            </span>
                            <strong className="text-sm">{labelRuleCode(v.ruleCode)}</strong>
                            <button
                              type="button"
                              className="btn btn-sm tabular-nums"
                              onClick={() => seekToSecond(v.timestampSec)}
                            >
                              Lihat Detik {v.timestampLabel}
                            </button>
                          </div>
                          <span className="text-xs muted">
                            {labelDetectionSource(v.detectionSource)}
                          </span>
                        </div>
                        <p className="text-sm">
                          <strong>Bagian yang terdeteksi:</strong> &ldquo;{v.violationQuote}&rdquo;
                        </p>
                        <p className="text-sm muted">{v.reason}</p>
                        <p className="text-sm">
                          <strong>Saran kalimat aman:</strong> {v.safeSubtitleReplacement}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="surface-card empty-state">
              <h2>Belum ada draf video di kampanye ini</h2>
              <p className="text-sm muted">
                Unggah file video kreator (MP4 atau WebM) atau masukkan caption dan isi ucapannya di
                formulir bawah untuk mulai memeriksa keamanan konten.
              </p>
            </div>
          )}

          {/* Upload Form */}
          <form className="surface-card stack-md" onSubmit={handleUploadSubmit}>
            <div className="stack-xs">
              <h2>Unggah Draf Video Kreator</h2>
              <p className="text-sm muted">
                Lampirkan file video MP4 atau WebM (maksimal 12 MB), atau cukup isi caption dan
                transkrip ucapan untuk pemeriksaan cepat.
              </p>
            </div>

            {uploadError && (
              <div className="alert-box alert-error" role="alert">
                <span>{uploadError}</span>
              </div>
            )}

            <div className="form-grid-2">
              <div className="field-group">
                <label htmlFor="upload-handle" className="field-label">
                  Akun Kreator
                </label>
                <input
                  id="upload-handle"
                  type="text"
                  list="registered-creators-list"
                  className="input"
                  placeholder="@namakreator"
                  value={uploadHandle}
                  onChange={(e) => setUploadHandle(e.target.value)}
                  required
                />
                <datalist id="registered-creators-list">
                  {creators.map((c) => (
                    <option key={c.id} value={c.handle}>
                      {c.displayName}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="field-group">
                <label htmlFor="upload-duration" className="field-label">
                  Durasi Video (detik)
                </label>
                <input
                  id="upload-duration"
                  type="number"
                  inputMode="numeric"
                  min={3}
                  max={600}
                  className="input tabular-nums"
                  value={uploadDurationSec}
                  onChange={(e) => setUploadDurationSec(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="upload-video-file" className="field-label">
                File Video MP4 / WebM (opsional, maks. 12 MB)
              </label>
              <div
                className={`upload-dropzone ${isDraggingUpload ? "is-dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingUpload(true);
                }}
                onDragLeave={() => setIsDraggingUpload(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingUpload(false);
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  if (dropped) setUploadFile(dropped);
                }}
              >
                <input
                  id="upload-video-file"
                  type="file"
                  accept="video/mp4,video/webm"
                  className="input"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                />
                <span className="text-xs muted">
                  {uploadFile
                    ? `Terpilih: ${uploadFile.name} (${(uploadFile.size / (1024 * 1024)).toFixed(2)} MB). Durasi terdeteksi otomatis.`
                    : "Tarik dan lepaskan video ke sini, atau pilih langsung dari komputer."}
                </span>
              </div>
            </div>

            {uploadPreviewUrl && (
              <div className="video-player-wrap">
                <video
                  src={uploadPreviewUrl}
                  controls
                  width={760}
                  height={428}
                  className="real-video-player"
                  onLoadedMetadata={(e) => {
                    const d = Math.round(e.currentTarget.duration);
                    if (Number.isFinite(d) && d >= 3 && d <= 600) {
                      setUploadDurationSec(String(d));
                    }
                  }}
                />
              </div>
            )}

            <div className="field-group">
              <label htmlFor="upload-caption" className="field-label">
                Caption Postingan
              </label>
              <textarea
                id="upload-caption"
                className="textarea"
                rows={2}
                placeholder="Tempel caption lengkap yang akan ditulis kreator..."
                value={uploadCaption}
                onChange={(e) => setUploadCaption(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="upload-transcript" className="field-label">
                Isi Ucapan &amp; Teks di Layar Video
              </label>
              <textarea
                id="upload-transcript"
                className="textarea"
                rows={3}
                placeholder="Tulis kalimat yang diucapkan atau ditampilkan pada video..."
                value={uploadTranscript}
                onChange={(e) => setUploadTranscript(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-brand" disabled={isUploading}>
              {isUploading ? "Menyimpan Draf..." : "Simpan Draf Video"}
            </button>
          </form>
        </div>

        {/* Right: Human-Readable Check Steps, Active Rulebook & Visual Revision Guide */}
        <div className="stack-md sticky-side">
          <div className="surface-card stack-sm">
            <div className="row-between">
              <h2>Standar Pemeriksaan Aktif</h2>
              <span className="status-chip">{campaign.niche}</span>
            </div>
            <strong className="text-sm">{activeRulebook.name}</strong>
            <p className="text-sm muted">{activeRulebook.briefSummary}</p>
            <div className="divider-list">
              {activeRulebook.rules.map((r) => (
                <div key={r.code} className="divider-item stack-xs">
                  <div className="row-between">
                    <strong className="text-xs">{labelRuleCode(r.code)}</strong>
                    <span
                      className={`status-chip ${
                        r.severity === "CRITICAL" ? "status-crit" : "status-hitl"
                      }`}
                    >
                      {labelSeverity(r.severity)}
                    </span>
                  </div>
                  <p className="text-xs muted">
                    Contoh yang ditandai: {r.forbiddenPatterns.slice(0, 3).join(", ")}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card stack-sm">
            <div className="row-between">
              <h2>Tahapan Pemeriksaan</h2>
              {liveTrace.length > 0 && (
                <span className="text-xs muted tabular-nums">{liveTrace.length} langkah</span>
              )}
            </div>

            {liveTrace.length === 0 ? (
              <p className="text-sm muted">
                Klik <strong>Periksa Video Sekarang</strong> untuk melihat langkah pemeriksaan
                kepatuhan secara langsung.
              </p>
            ) : (
              <ol className="divider-list step-list">
                {liveTrace.map((t) => {
                  const st = labelCheckStepStatus(t.executionStatus);
                  return (
                    <li key={t.id} className="divider-item stack-xs">
                      <div className="row-between">
                        <strong className="text-sm">
                          {t.sequenceNo}. {labelCheckStep(t.toolName)}
                        </strong>
                        <span className={`status-chip ${st.cls}`}>{st.label}</span>
                      </div>
                      <p className="text-sm muted">{t.summary}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div className="surface-card stack-md">
            <div className="row-between">
              <h2>Panduan Perbaikan Video</h2>
              {guide && guide.cutFixDirective.operations.length > 0 && (
                <div className="row-wrap">
                  <button type="button" className="btn btn-sm" onClick={copyCreatorGuide}>
                    {copiedGuide ? "Tersalin" : "Salin Panduan"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={downloadRevisionDirectiveJson}
                  >
                    Unduh Panduan Edit
                  </button>
                </div>
              )}
            </div>

            <div className="surface-subtle stack-xs">
              <div className="row-between">
                <span className={`status-chip ${companion?.available ? "status-safe" : ""}`}>
                  {companion?.available
                    ? "Editor Video Luna Terhubung"
                    : "Mode Browser Aktif (Editor Lokal Opsional)"}
                </span>
                {onRefreshCompanion && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isCheckingCompanion}
                    onClick={() => void handleCheckCompanion()}
                  >
                    {isCheckingCompanion ? "Mengecek..." : "Cek Editor Lokal"}
                  </button>
                )}
              </div>
              <p className="text-xs muted">
                {companion?.message ??
                  "Unggah video MP4/WebM langsung di browser atau sambungkan Editor Video Luna di komputer Anda untuk memotong video secara lokal."}
              </p>
              {companion?.available && companion.studioUrl && (
                <div>
                  <a
                    href={companion.studioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-brand btn-sm"
                  >
                    Buka Luna Studio (Lokal)
                  </a>
                </div>
              )}
            </div>

            {!guide ? (
              <p className="text-sm muted">
                Pilih draf video yang sudah tersimpan untuk melihat saran perbaikan per detik yang
                siap dikirim ke kreator.
              </p>
            ) : guide.cutFixDirective.operations.length === 0 ? (
              <p className="text-sm muted">{guide.summary}</p>
            ) : (
              <div className="stack-sm">
                <p className="text-sm muted">{guide.summary}</p>
                <div className="divider-list">
                  {guide.cutFixDirective.operations.map((op, idx) => (
                    <div key={`${op.op}-${idx}`} className="divider-item stack-xs">
                      <div className="row-between">
                        <span className="status-chip status-hitl">
                          {labelEditOperation(op.op)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm tabular-nums"
                          onClick={() => seekToSecond(op.startSec)}
                        >
                          {formatSecRange(op.startSec, op.endSec)}
                        </button>
                      </div>
                      <p className="text-sm">{op.reason}</p>
                      {op.replacementText && (
                        <p className="text-xs muted">
                          <strong>Teks pengganti:</strong> &ldquo;{op.replacementText}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

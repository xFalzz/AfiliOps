"use client";

import { useEffect, useState } from "react";
import type {
  AgentRunRecord,
  CampaignRecord,
  SubmissionRecord,
  ToolCallTraceEntry,
} from "@/db/types";
import { StoryboardCanvas } from "./StoryboardCanvas";
import type { RevisionGuideDto, RulebookSummaryDto, WorkspaceTab } from "./types";

interface ComplianceTabProps {
  readonly campaign: CampaignRecord;
  readonly rulebooks: readonly RulebookSummaryDto[];
  readonly submissions: readonly SubmissionRecord[];
  readonly selectedSubmissionId: string;
  readonly initialRun: AgentRunRecord | null;
  readonly onSelectSubmission: (id: string) => void;
  readonly onChangeRulebook: (presetId: CampaignRecord["rulebookPreset"]) => Promise<void>;
  readonly onDataMutated: (toastMessage: string) => Promise<void>;
  readonly onNavigate: (tab: WorkspaceTab) => void;
}

export function ComplianceTab({
  campaign,
  rulebooks,
  submissions,
  selectedSubmissionId,
  initialRun,
  onSelectSubmission,
  onChangeRulebook,
  onDataMutated,
  onNavigate,
}: ComplianceTabProps) {
  const activeSubmission =
    submissions.find((s) => s.id === selectedSubmissionId) ?? submissions[0] ?? null;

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

  const guide =
    activeSubmission && guideState?.subId === activeSubmission.id
      ? guideState.data
      : null;

  // Upload form state
  const [uploadHandle, setUploadHandle] = useState("@nadia.glow");
  const [uploadCaption, setUploadCaption] = useState(
    "Review GlowSerum Niacinamide 5% membantu mencerahkan kulit secara bertahap. Kode GLOW15 #ad",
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
    const nextSub = submissions.find((s) => s.id === nextId);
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
        throw new Error(errJson?.message || "Gagal menjalankan stream audit AI.");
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
            setAuditError(payload.message || "Terjadi kesalahan saat streaming audit.");
          }
        }
      }

      await onDataMutated(
        `Audit SSE selesai untuk ${activeSubmission.creatorHandle}. Jejak tool dan status kepatuhan diperbarui.`,
      );
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Audit gagal dijalankan.");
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
        formData.set("creatorHandle", uploadHandle);
        formData.set("caption", uploadCaption);
        formData.set("transcript", uploadTranscript);
        formData.set("durationSec", "15");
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
            creatorHandle: uploadHandle,
            caption: uploadCaption,
            transcript: uploadTranscript,
            durationSec: 15,
            sourceEngine: "direct_upload",
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Unggahan draf video ditolak.");
      }

      const newSub = data.submission as SubmissionRecord;
      setUploadFile(null);
      onSelectSubmission(newSub.id);
      await onDataMutated(`Draf baru ${newSub.creatorHandle} v${newSub.version} tersimpan dan siap diaudit.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Gagal mengunggah draf.");
    } finally {
      setIsUploading(false);
    }
  }

  async function testOversizedUploadError() {
    setUploadError(null);
    const fakeHeader = new Uint8Array(64);
    const invalidFile = new File([fakeHeader], "file-rusak-bukan-mp4.mp4", {
      type: "video/mp4",
    });
    const formData = new FormData();
    formData.set("campaignId", campaign.id);
    formData.set("creatorHandle", uploadHandle);
    formData.set("caption", "Pengujian keamanan magic bytes");
    formData.set("file", invalidFile);

    const res = await fetch("/api/submissions/upload", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) {
      setUploadError(`${data.code}: ${data.message}`);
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

  if (!activeSubmission) {
    return (
      <section className="empty-state" aria-label="Belum ada draf video">
        <h2>Belum ada draf video di kampanye ini</h2>
        <p className="muted">Unggah draf video kreator atau reset data sandbox untuk memulai audit Fase A.</p>
      </section>
    );
  }

  const score = activeSubmission.complianceScore;
  const scoreClass =
    score === null ? "" : score >= 90 ? "status-safe" : score >= 70 ? "status-hitl" : "status-crit";

  return (
    <section className="stack-lg" aria-labelledby="compliance-heading">
      <div className="row-between">
        <div className="stack-sm">
          <h1 id="compliance-heading">Studio Audit Video Pra-Tayang (Fase A)</h1>
          <p className="muted">
            Evaluasi hibrida (Rulebook BPOM, semantik bahasa gaul, cek brief wajib, dan Brand Exception Memory) dengan jejak tool SSE live dan panduan edit Luna Studio.
          </p>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-brand"
            onClick={runSseAudit}
            disabled={isAuditing}
          >
            {isAuditing ? "Menjalankan Audit SSE..." : "Jalankan Audit AI (SSE Live)"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onNavigate("approvals")}
          >
            Lihat Antrean HITL
          </button>
        </div>
      </div>

      {/* Controls Strip: Sample Switcher & Rulebook Preset */}
      <div className="surface-card row-between">
        <div className="field-group" style={{ minWidth: "240px", flex: "1 1 260px" }}>
          <label htmlFor="submission-select" className="field-label">
            Pilih Draf Video Kreator
          </label>
          <select
            id="submission-select"
            className="select"
            value={activeSubmission.id}
            onChange={(e) => handleSelectSub(e.target.value)}
          >
            {submissions.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.creatorHandle} (v{sub.version}) | Skor:{" "}
                {sub.complianceScore !== null ? `${sub.complianceScore}/100` : "Belum"} |{" "}
                {sub.status}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group" style={{ minWidth: "240px", flex: "1 1 260px" }}>
          <label htmlFor="rulebook-select" className="field-label">
            Preset Brand Rulebook Aktif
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
      </div>

      {auditError && (
        <div className="alert-box alert-error" role="alert">
          <span>{auditError}</span>
          <button type="button" className="btn btn-sm" onClick={runSseAudit}>
            Coba Lagi
          </button>
        </div>
      )}

      {/* Main Studio Split */}
      <div className="split-studio">
        {/* Left: Storyboard Player + Violations + Upload Form */}
        <div className="stack-md">
          <div className="surface-card stack-md">
            <div className="row-between">
              <h2>Pratinjau & Timeline Pelanggaran</h2>
              <span className={`status-chip mono ${scoreClass}`}>
                Skor: {score !== null ? `${score}/100` : "Pending"}
              </span>
            </div>

            <StoryboardCanvas
              submission={activeSubmission}
              currentSec={currentSec}
              onSeek={setCurrentSec}
            />

            <div className="surface-subtle stack-sm">
              <span className="text-xs mono muted">CAPTION DRAF KREATOR</span>
              <p className="text-sm">{activeSubmission.caption}</p>
            </div>

            {/* Interactive Violations List */}
            <div className="stack-sm">
              <h3>Temuan Kepatuhan ({activeSubmission.violations.length})</h3>
              {activeSubmission.violations.length === 0 ? (
                <div className="alert-box alert-safe">
                  <span>
                    Tidak ditemukan pelanggaran aturan maupun poin brief yang terlewat. Konten siap tayang.
                  </span>
                </div>
              ) : (
                activeSubmission.violations.map((v) => (
                  <div key={v.id} className="surface-subtle stack-sm">
                    <div className="row-between">
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-sm mono"
                          onClick={() => setCurrentSec(v.timestampSec)}
                        >
                          Lompat {v.timestampLabel}
                        </button>
                        <span
                          className={`status-chip ${
                            v.severity === "CRITICAL" ? "status-crit" : "status-hitl"
                          }`}
                        >
                          {v.severity} · {v.ruleCode}
                        </span>
                        <span className="status-chip mono">{v.detectionSource}</span>
                      </div>
                      <span className="text-xs mono muted">Potong: {v.suggestedCutRange}</span>
                    </div>
                    <p className="text-sm">
                      <strong>Kutipan:</strong> &ldquo;{v.violationQuote}&rdquo;
                    </p>
                    <p className="text-sm muted">{v.reason}</p>
                    <p className="text-sm">
                      <strong>Saran Kalimat Aman:</strong> {v.safeSubtitleReplacement}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Upload New Draft Form (tests real API + magic-bytes / 12 MB guardrail) */}
          <form className="surface-card stack-md" onSubmit={handleUploadSubmit}>
            <div className="row-between">
              <h2>Unggah Draf Baru / Revisi vNext</h2>
              <button
                type="button"
                className="btn btn-sm"
                onClick={testOversizedUploadError}
              >
                Uji Validasi File Rusak
              </button>
            </div>

            {uploadError && (
              <div className="alert-box alert-error" role="alert">
                <span>{uploadError}</span>
              </div>
            )}

            <div className="split-even">
              <div className="field-group">
                <label htmlFor="upload-handle" className="field-label">
                  Handle Kreator
                </label>
                <input
                  id="upload-handle"
                  className="input"
                  value={uploadHandle}
                  onChange={(e) => setUploadHandle(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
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
                Transkrip Audio / Kalimat Utama Video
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
                Caption Unggahan
              </label>
              <input
                id="upload-caption"
                className="input"
                value={uploadCaption}
                onChange={(e) => setUploadCaption(e.target.value)}
                required
              />
            </div>

            <div className="row-wrap">
              <button type="submit" className="btn btn-primary" disabled={isUploading}>
                {isUploading ? "Menyimpan Draf..." : "Simpan Draf vNext"}
              </button>
              <span className="text-xs muted">
                File biner divalidasi dengan MP4/WebM magic bytes dan batas ketat 12 MB di server.
              </span>
            </div>
          </form>
        </div>

        {/* Right: SSE Glass-Box Live Trace + Luna Studio CutFixDirective */}
        <div className="stack-md">
          <div className="surface-card stack-md">
            <div className="row-between">
              <h2>Glass-Box Live Agent Trace</h2>
              <span className="status-chip mono">
                {isAuditing ? "Streaming SSE..." : `${liveTrace.length} langkah tool`}
              </span>
            </div>
            <p className="text-sm muted">
              Setiap pemanggilan tool agen dicatat berurutan beserta Tier otonomi, hash SHA-256 argumen, dan intersep Policy Gate.
            </p>

            {liveTrace.length === 0 ? (
              <div className="empty-state">
                <p className="muted">
                  Klik &ldquo;Jalankan Audit AI (SSE Live)&rdquo; untuk melihat eksekusi tool calling agen secara langsung.
                </p>
              </div>
            ) : (
              <ol className="trace-list" aria-live="polite">
                {liveTrace.map((entry) => (
                  <li
                    key={entry.id}
                    className={`trace-item stack-sm ${
                      entry.executionStatus === "INTERCEPTED_HITL" ? "is-hitl" : ""
                    }`}
                  >
                    <div className="row-between">
                      <span className="mono text-sm" style={{ fontWeight: 600 }}>
                        #{entry.sequenceNo} {entry.toolName}
                      </span>
                      <span
                        className={`status-chip mono ${
                          entry.executionStatus === "INTERCEPTED_HITL"
                            ? "status-hitl"
                            : "status-safe"
                        }`}
                      >
                        {entry.tier} · {entry.executionStatus}
                      </span>
                    </div>
                    <p className="text-sm">{entry.summary}</p>
                    <div className="row-between text-xs mono muted">
                      <span>SHA256: {entry.argsSha256.slice(0, 14)}</span>
                      <span>{entry.latencyMs} ms</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Luna Companion Revision Guide & CutFixDirective */}
          <div className="surface-card stack-md">
            <div className="row-between">
              <h2>Panduan Edit Luna Studio (CutFixDirective)</h2>
              <button
                type="button"
                className="btn btn-sm"
                onClick={copyDirectiveJson}
                disabled={!guide}
              >
                {copiedDirective ? "JSON Tersalin" : "Salin JSON Directive"}
              </button>
            </div>
            <p className="text-sm muted">
              Kontrak lintas-engine menuju <strong>BE-Local-Engine / Luna Local Studio</strong>: kreator cukup bisukan segmen terlarang dan pasang subtitle aman tanpa reshoot total.
            </p>

            {guide ? (
              <>
                <div className="row-wrap">
                  <span className="status-chip mono">
                    Mode: {guide.companionMode}
                  </span>
                  <span className="status-chip mono">
                    Operasi: {guide.cutFixDirective.operations.length}
                  </span>
                  <span
                    className={`status-chip ${
                      guide.cutFixDirective.approvedByHuman ? "status-safe" : "status-hitl"
                    }`}
                  >
                    {guide.cutFixDirective.approvedByHuman
                      ? "Disetujui Manusia"
                      : "Menunggu Persetujuan HITL"}
                  </span>
                </div>
                <pre className="code-block">
                  {JSON.stringify(guide.cutFixDirective, null, 2)}
                </pre>
              </>
            ) : (
              <p className="text-sm muted">Memuat panduan edit Luna Studio...</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

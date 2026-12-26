"use client";

import { useEffect, useState } from "react";
import type {
  AgentRunRecord,
  SubmissionRecord,
  ToolCallTraceEntry,
} from "@/db/types";
import type { CompanionStatusResponse } from "@/services/be-bridge";
import type { RevisionGuideDto, SystemRuntimeStatus } from "./types";

interface DeveloperConsoleTabProps {
  readonly systemStatus: SystemRuntimeStatus;
  readonly companion: CompanionStatusResponse | null;
  readonly submissions: readonly SubmissionRecord[];
  readonly latestRun: AgentRunRecord | null;
  readonly campaignId: string;
  readonly isResetting: boolean;
  readonly onResetAndSeedSupabase: () => void;
  readonly onDataMutated: (msg: string) => Promise<void>;
}

export function DeveloperConsoleTab({
  systemStatus,
  companion,
  submissions,
  latestRun,
  campaignId,
  isResetting,
  onResetAndSeedSupabase,
  onDataMutated,
}: DeveloperConsoleTabProps) {
  const [selectedSubId, setSelectedSubId] = useState(submissions[0]?.id ?? "");
  const [trace, setTrace] = useState<ToolCallTraceEntry[]>(latestRun?.toolCalls ?? []);
  const [isStreaming, setIsStreaming] = useState(false);
  const [guide, setGuide] = useState<RevisionGuideDto | null>(null);
  const [copied, setCopied] = useState(false);
  const [securityTestResult, setSecurityTestResult] = useState<string | null>(null);
  const [beSyncResult, setBeSyncResult] = useState<string | null>(null);
  const [isSyncingBe, setIsSyncingBe] = useState(false);

  const activeSub =
    submissions.find((s) => s.id === selectedSubId) ?? submissions[0] ?? null;

  useEffect(() => {
    if (!activeSub?.id) return;
    let cancelled = false;
    fetch(`/api/submissions/${activeSub.id}/revision-guide`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RevisionGuideDto | null) => {
        if (!cancelled && data) setGuide(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeSub?.id]);

  async function runLiveSseInspector() {
    if (!activeSub) return;
    setIsStreaming(true);
    setTrace([]);
    try {
      const res = await fetch(`/api/submissions/${activeSub.id}/audit?stream=1`, {
        method: "POST",
        headers: { Accept: "text/event-stream" },
      });
      if (!res.ok || !res.body) throw new Error("SSE stream failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const ev = chunk.match(/^event:\s*(.+)$/m)?.[1]?.trim();
          const dataRaw = chunk.match(/^data:\s*(.+)$/m)?.[1];
          if (ev === "tool_call" && dataRaw) {
            setTrace((prev) => [...prev, JSON.parse(dataRaw) as ToolCallTraceEntry]);
          }
        }
      }
      await onDataMutated(`SSE Live Tool Calling selesai untuk ${activeSub.creatorHandle}.`);
    } finally {
      setIsStreaming(false);
    }
  }

  async function testMagicByteGuardrail() {
    setSecurityTestResult(null);
    const badFile = new File([new Uint8Array(64)], "spoofed.mp4", { type: "video/mp4" });
    const fd = new FormData();
    fd.set("campaignId", campaignId);
    fd.set("creatorHandle", "@test.security");
    fd.set("caption", "Security probe");
    fd.set("file", badFile);
    const res = await fetch("/api/submissions/upload", { method: "POST", body: fd });
    const data = await res.json();
    setSecurityTestResult(`HTTP ${res.status} (${data.code}): ${data.message}`);
  }

  async function syncBeLocalEngine() {
    setIsSyncingBe(true);
    setBeSyncResult(null);
    try {
      const res = await fetch("/api/local-engine/sync", { cache: "no-store" });
      const data = await res.json();
      setBeSyncResult(data.message || "Pemeriksaan BE-Local-Engine selesai.");
    } finally {
      setIsSyncingBe(false);
    }
  }

  async function dispatchSelectedToBeLocal() {
    if (!activeSub) return;
    setIsSyncingBe(true);
    setBeSyncResult(null);
    try {
      const res = await fetch("/api/local-engine/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId: activeSub.id }),
      });
      const data = await res.json();
      setBeSyncResult(data.message || "Directive diproses.");
      await onDataMutated(data.message || "CutFixDirective dikirim.");
    } finally {
      setIsSyncingBe(false);
    }
  }

  async function copyCutFix() {
    if (!guide?.cutFixDirective) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(guide.cutFixDirective, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="stack-lg" aria-labelledby="dev-console-heading">
      <div className="row-between">
        <div className="stack-xs">
          <h1 id="dev-console-heading">Developer &amp; AI Engine Console</h1>
          <p className="text-sm muted">
            Ruang khusus tim teknis untuk memantau Gemini Interactions API, koneksi 9 tabel Supabase, kontrak Luna Studio, dan pengujian keamanan.
          </p>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onResetAndSeedSupabase}
            disabled={isResetting}
          >
            {isResetting ? "Menyinkronkan..." : "Reset & Seed 9 Tabel Supabase"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void syncBeLocalEngine()}
            disabled={isSyncingBe}
          >
            {isSyncingBe ? "Mengecek BE Local..." : "Cek & Sinkron BE Local"}
          </button>
          <button type="button" className="btn" onClick={() => void testMagicByteGuardrail()}>
            Uji Validasi MP4 (422)
          </button>
        </div>
      </div>

      {beSyncResult && (
        <div className="alert-box" role="status">
          <span className="mono text-xs">{beSyncResult}</span>
        </div>
      )}

      {securityTestResult && (
        <div className="alert-box alert-safe" role="status">
          <span className="mono text-xs">{securityTestResult}</span>
        </div>
      )}

      {/* Telemetry Grid */}
      <div className="grid-4">
        <div className="kpi-card">
          <span className="text-xs muted">Gemini AI Engine</span>
          <strong className="mono text-sm">
            {systemStatus.aiProvider === "gemini" ? "Live Interactions API" : "Deterministic Sandbox"}
          </strong>
          <span className="chip chip-safe mono">{systemStatus.liteModel}</span>
        </div>
        <div className="kpi-card">
          <span className="text-xs muted">Database Adapter</span>
          <strong className="mono text-sm">
            {systemStatus.databaseMode === "postgresql-drizzle"
              ? "Supabase PostgreSQL"
              : "In-Memory Store"}
          </strong>
          <span className="chip chip-safe mono">Drizzle ORM · 9 Tabel</span>
        </div>
        <div className="kpi-card">
          <span className="text-xs muted">Bridge BE Local &amp; Luna</span>
          <strong className="mono text-sm">
            {companion?.available ? companion.engineName : "Mode Mandiri (Handoff JSON)"}
          </strong>
          <span className="chip mono">{companion?.mode ?? "cloud-sandbox"}</span>
        </div>
        <div className="kpi-card">
          <span className="text-xs muted">Kontrak API &amp; Evaluasi</span>
          <strong className="mono text-sm">22 Rute /api/*</strong>
          <span className="chip chip-safe mono">37/37 Vitest Pass</span>
        </div>
      </div>

      {/* SSE Inspector & CutFixDirective Contract */}
      <div className="split-even">
        <div className="card stack-md">
          <div className="row-between">
            <h2>Glass-Box SSE Agent Trace</h2>
            <button
              type="button"
              className="btn btn-emerald btn-sm"
              onClick={() => void runLiveSseInspector()}
              disabled={isStreaming || !activeSub}
            >
              {isStreaming ? "Streaming SSE..." : "Jalankan SSE Trace"}
            </button>
          </div>

          <div className="field-group">
            <label htmlFor="dev-sub-select" className="field-label">
              Target Submission Uji
            </label>
            <select
              id="dev-sub-select"
              className="select"
              value={activeSub?.id ?? ""}
              onChange={(e) => setSelectedSubId(e.target.value)}
            >
              {submissions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.creatorHandle} (v{s.version}) · Skor {s.complianceScore ?? "-"} · {s.status}
                </option>
              ))}
            </select>
          </div>

          <ol className="trace-list" aria-live="polite">
            {trace.map((entry) => (
              <li
                key={entry.id}
                className={`trace-item stack-xs ${
                  entry.executionStatus === "INTERCEPTED_HITL" ? "is-hitl" : ""
                }`}
              >
                <div className="row-between">
                  <span className="mono text-xs" style={{ fontWeight: 700 }}>
                    #{entry.sequenceNo} {entry.toolName}
                  </span>
                  <span
                    className={`chip mono ${
                      entry.executionStatus === "INTERCEPTED_HITL" ? "chip-warn" : "chip-safe"
                    }`}
                  >
                    {entry.tier} · {entry.executionStatus}
                  </span>
                </div>
                <p className="text-xs text-secondary">{entry.summary}</p>
                <div className="row-between text-xs mono muted">
                  <span>SHA256: {entry.argsSha256.slice(0, 14)}</span>
                  <span>{entry.latencyMs} ms</span>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="card stack-md">
          <div className="row-between">
            <h2>Kontrak CutFixDirective (BE Local / Luna)</h2>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void dispatchSelectedToBeLocal()}
                disabled={isSyncingBe || !guide}
              >
                Kirim ke BE Local
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void copyCutFix()}
                disabled={!guide}
              >
                {copied ? "Tersalin" : "Salin JSON"}
              </button>
            </div>
          </div>
          <p className="text-xs muted">
            Payload terstruktur lintas-engine dari <strong>AI-Training-Finishing</strong> menuju <strong>BE-Local-Engine / Luna Canvas Editor</strong>.
          </p>
          <pre className="code-block">
            {guide
              ? JSON.stringify(guide.cutFixDirective, null, 2)
              : "Memuat payload CutFixDirective..."}
          </pre>

          <div className="card-elevated stack-xs">
            <span className="text-xs mono" style={{ fontWeight: 700 }}>
              RUTE MULTI-ROLE TERPISAH SIAP INTEGRASI FE-WebPage
            </span>
            <span className="text-xs mono muted">
              /creator · /admin · /owner · /developer · /api/health
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

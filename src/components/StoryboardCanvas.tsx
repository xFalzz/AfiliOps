"use client";

import { useEffect, useRef, useState } from "react";
import type { SubmissionRecord } from "@/db/types";

interface StoryboardCanvasProps {
  readonly submission: SubmissionRecord;
  readonly currentSec: number;
  readonly onSeek: (sec: number) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function StoryboardCanvas({
  submission,
  currentSec,
  onSeek,
}: StoryboardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const secRef = useRef(currentSec);

  useEffect(() => {
    secRef.current = currentSec;
  }, [currentSec]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const next = secRef.current + 1;
      if (next > submission.durationSec) {
        setPlaying(false);
        onSeek(0);
      } else {
        onSeek(next);
      }
    }, 850);
    return () => window.clearInterval(timer);
  }, [playing, submission.durationSec, onSeek]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const activeFrame =
      submission.frames.find((f) => currentSec >= f.startSec && currentSec <= f.endSec) ??
      submission.frames[0];
    const activeViolation = submission.violations.find(
      (v) => Math.abs(v.timestampSec - currentSec) <= 1,
    );

    // Neutral carbon studio backdrop
    ctx.fillStyle = "#09090B";
    ctx.fillRect(0, 0, w, h);

    // Subtle hairline frame border
    ctx.strokeStyle =
      activeViolation?.severity === "CRITICAL"
        ? "#FCA5A5"
        : activeViolation?.severity === "WARNING"
          ? "#FCD34D"
          : "#27272A";
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    // Top bar: creator handle & timecode
    ctx.fillStyle = "#141417";
    ctx.fillRect(14, 14, w - 28, 44);
    ctx.fillStyle = "#FAFAFA";
    ctx.font = "600 18px sans-serif";
    ctx.fillText(
      `${submission.creatorHandle} (v${submission.version}) · ${activeFrame?.scene ?? "Pratinjau Draf"}`,
      28,
      42,
    );

    ctx.fillStyle = "#E4E4E7";
    ctx.font = "600 18px monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${formatClock(currentSec)} / ${formatClock(submission.durationSec)}`, w - 28, 42);
    ctx.textAlign = "left";

    // Visual description box
    ctx.fillStyle = "#18181B";
    ctx.fillRect(28, 76, w - 56, 118);
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "600 13px monospace";
    ctx.fillText("FRAME VISUAL & TEKS LAYAR", 44, 102);

    ctx.fillStyle = "#FAFAFA";
    ctx.font = "600 20px sans-serif";
    const visualText = activeFrame?.visual ?? submission.caption;
    ctx.fillText(visualText.slice(0, 58), 44, 138);
    if (visualText.length > 58) {
      ctx.fillText(visualText.slice(58, 116), 44, 166);
    }

    // Spoken transcript subtitle bar
    ctx.fillStyle = "#111113";
    ctx.fillRect(28, 210, w - 56, 94);
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "600 13px monospace";
    ctx.fillText("TRANSKRIP AUDIO", 44, 234);

    ctx.fillStyle = "#F4F4F5";
    ctx.font = "500 17px sans-serif";
    const spoken = activeFrame?.spoken ?? submission.caption;
    ctx.fillText(`"${spoken.slice(0, 62)}"`, 44, 266);
    if (spoken.length > 62) {
      ctx.fillText(`${spoken.slice(62, 124)}`, 44, 290);
    }

    // Violation callout pill if present at current second
    if (activeViolation) {
      const isCrit = activeViolation.severity === "CRITICAL";
      ctx.fillStyle = isCrit ? "#2A1114" : "#261E0A";
      ctx.fillRect(28, 318, w - 56, 46);
      ctx.strokeStyle = isCrit ? "#FCA5A5" : "#FCD34D";
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 318, w - 56, 46);
      ctx.fillStyle = isCrit ? "#FCA5A5" : "#FCD34D";
      ctx.font = "600 15px monospace";
      ctx.fillText(
        `[${activeViolation.severity}] ${activeViolation.timestampLabel} ${activeViolation.ruleCode}`,
        44,
        347,
      );
    }
  }, [submission, currentSec]);

  return (
    <div className="stack-sm">
      <div className="player-frame">
        <canvas
          ref={canvasRef}
          width={760}
          height={428}
          className="player-canvas"
          aria-label={`Pratinjau storyboard video ${submission.creatorHandle} pada detik ${formatClock(currentSec)}`}
        />
      </div>

      <div className="row-between">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setPlaying((p) => !p)}
          aria-pressed={playing}
        >
          {playing ? "Jeda Pratinjau" : "Putar Storyboard"}
        </button>
        <span className="mono text-sm">
          {formatClock(currentSec)} / {formatClock(submission.durationSec)}
        </span>
      </div>

      <div className="scrubber-wrap">
        <label htmlFor="video-scrubber" className="sr-only">
          Posisi detik video
        </label>
        <input
          id="video-scrubber"
          type="range"
          min={0}
          max={Math.max(1, submission.durationSec)}
          step={1}
          value={Math.min(currentSec, submission.durationSec)}
          onChange={(e) => {
            setPlaying(false);
            onSeek(Number(e.target.value));
          }}
        />

        {submission.violations.length > 0 && (
          <div className="marker-track" aria-label="Penanda detik pelanggaran">
            {submission.violations.map((v) => {
              const pct = Math.min(92, Math.max(8, (v.timestampSec / Math.max(1, submission.durationSec)) * 100));
              return (
                <button
                  key={v.id}
                  type="button"
                  className={`marker-pin ${v.severity === "CRITICAL" ? "" : "is-warning"}`}
                  style={{ left: `${pct}%` }}
                  onClick={() => {
                    setPlaying(false);
                    onSeek(v.timestampSec);
                  }}
                  title={`Lompat ke ${v.timestampLabel}: ${v.ruleCode}`}
                >
                  {v.timestampLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

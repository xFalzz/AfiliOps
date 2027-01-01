"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

/* ============================================================================
   1. AfiliOps Architectural Split-A & Precision-O Monogram (Luxury Anti-Slop)
   ============================================================================ */
export function AfiliOpsMark({
  size = 22,
  inverted = false,
}: {
  readonly size?: number;
  readonly inverted?: boolean;
}) {
  const bg = inverted ? "#ffffff" : "#2373F4";
  const fg = inverted ? "#2373F4" : "#ffffff";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect width="64" height="64" rx="16" fill={bg} />
      <path d="M27.2 12.5H30.6V25.5L20.2 51H11.2L27.2 12.5Z" fill={fg} />
      <path d="M33.4 12.5H36.8L52.8 51H43.8L33.4 25.5V12.5Z" fill={fg} />
      <circle cx="32" cy="45.2" r="5" fill={fg} />
    </svg>
  );
}

/**
 * Monumental zero-CPU vector brand emblem for the Footer squircle lockup.
 * Replaces the legacy 60fps canvas accordion with AfiliOps's sculpted Split-A
 * and Precision-O monogram + subtle Swiss watch-dial inner hairline.
 */
export function LogoCarouselCanvas() {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="afiliops-footer-emblem"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <rect x="4" y="4" width="56" height="56" rx="12.5" stroke="#2373F4" strokeOpacity="0.1" strokeWidth="1" />
      <path d="M27.2 13H30.6V25.8L20.4 50.5H11.6L27.2 13Z" fill="#2373F4" />
      <path d="M33.4 13H36.8L52.4 50.5H43.6L33.4 25.8V13Z" fill="#2373F4" />
      <circle cx="32" cy="44.8" r="4.9" fill="#2373F4" />
    </svg>
  );
}

/* ============================================================================
   2. Per-Character Rolling Link (Exact Premotio .app-link--roll)
   ============================================================================ */
interface RollLinkProps {
  readonly label: string;
  readonly href?: string;
  readonly className?: string;
  readonly onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  readonly external?: boolean;
  readonly variant?: "roll" | "line";
}

export function KineticLink({
  label,
  href,
  className = "",
  onClick,
  external = false,
  variant = "roll",
}: RollLinkProps) {
  const chars = Array.from(label);
  const content =
    variant === "line" ? (
      <span className="app-link__label--line">{label}</span>
    ) : (
      <span className="app-link__words">
        <span className="sr-only">{label}</span>
        <span className="app-link__line app-link__line--base" aria-hidden="true">
          {chars.map((ch, idx) => (
            <span
              key={`b-${idx}`}
              className="app-link__char"
              style={{ ["--ci" as string]: idx }}
            >
              {ch === " " ? "\u00A0" : ch}
            </span>
          ))}
        </span>
        <span className="app-link__line app-link__line--clone" aria-hidden="true">
          {chars.map((ch, idx) => (
            <span
              key={`c-${idx}`}
              className="app-link__char"
              style={{ ["--ci" as string]: idx }}
            >
              {ch === " " ? "\u00A0" : ch}
            </span>
          ))}
        </span>
      </span>
    );

  const cls = `app-link ${variant === "line" ? "app-link--line" : "app-link--roll"} ${className}`.trim();

  if (!href) {
    return (
      <button type="button" className={cls} onClick={onClick}>
        {content}
      </button>
    );
  }

  if (external || href.startsWith("http") || href.startsWith("mailto:")) {
    return (
      <a
        href={href}
        className={cls}
        onClick={onClick}
        target={href.startsWith("http") && external ? "_blank" : undefined}
        rel={href.startsWith("http") && external ? "noopener noreferrer" : undefined}
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={cls} onClick={onClick}>
      {content}
    </Link>
  );
}

/* ============================================================================
   3. Elastic Pill Button (Exact Premotio .app-button)
   ============================================================================ */
interface ElasticButtonProps {
  readonly label: string;
  readonly href?: string;
  readonly onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  readonly variant?: "primary" | "secondary";
  readonly size?: "s" | "m" | "l";
  readonly plain?: boolean;
  readonly external?: boolean;
  readonly className?: string;
  readonly dataCta?: string;
}

export function ElasticButton({
  label,
  href,
  onClick,
  variant = "primary",
  size = "m",
  plain = false,
  external = false,
  className = "",
  dataCta,
}: ElasticButtonProps) {
  const cls = [
    "app-button",
    variant === "primary" ? "app-button--primary" : "app-button--secondary",
    `app-button--${size}`,
    plain ? "app-button--plain" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const inner = (
    <>
      <span className="app-button__skin" aria-hidden="true" />
      <span className="app-button__frame">
        <span className="app-button__content">
          <span className="app-button__arrow-start" aria-hidden="true" />
          <span className="app-button__label">{label}</span>
          <span className="app-button__arrow-end" aria-hidden="true" />
        </span>
      </span>
    </>
  );

  if (!href) {
    return (
      <button type="button" className={cls} onClick={onClick} data-cta={dataCta}>
        {inner}
      </button>
    );
  }

  if (external || href.startsWith("http") || href.startsWith("#")) {
    const openNewTab = external && href.startsWith("http");
    return (
      <a
        href={href}
        className={cls}
        onClick={onClick}
        data-cta={dataCta}
        target={openNewTab ? "_blank" : undefined}
        rel={openNewTab ? "noopener noreferrer" : undefined}
      >
        {inner}
      </a>
    );
  }

  return (
    <Link href={href} className={cls} onClick={onClick} data-cta={dataCta}>
      {inner}
    </Link>
  );
}

/* ============================================================================
   4. Dual-Layer Clipped Sliding Pill Switch (Exact Premotio .app-switch)
   ============================================================================ */
export interface SwitchOption {
  readonly id: string;
  readonly label: string;
  readonly badge?: string;
}

interface ClippedSwitchProps {
  readonly options: readonly SwitchOption[];
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly ariaLabel: string;
  readonly large?: boolean;
}

export function ClippedSwitch({
  options,
  value,
  onChange,
  ariaLabel,
  large = false,
}: ClippedSwitchProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [geom, setGeom] = useState<{ left: number; width: number; rightInset: number }>({
    left: large ? 6 : 4,
    width: 84,
    rightInset: 100,
  });

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );

  useLayoutEffect(() => {
    const measure = () => {
      const root = rootRef.current;
      const activeBtn = btnRefs.current[activeIdx];
      if (!root || !activeBtn) return;
      const rootRect = root.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      const left = btnRect.left - rootRect.left;
      const width = btnRect.width;
      const rightInset = Math.max(0, rootRect.width - (left + width));
      setGeom({ left, width, rightInset });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [activeIdx, options, large]);

  const insetPad = large ? 6 : 4;

  return (
    <div
      ref={rootRef}
      className={`app-switch ${large ? "app-switch--l" : ""}`}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      <span
        className="app-switch__pill"
        aria-hidden="true"
        style={{ left: `${geom.left}px`, width: `${geom.width}px` }}
      />
      <div className="app-switch__dark">
        {options.map((opt, idx) => {
          const checked = opt.id === value;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              className="app-switch__option"
              onClick={() => onChange(opt.id)}
            >
              <span className="app-switch__label">{opt.label}</span>
              {opt.badge ? <span className="app-switch__badge">{opt.badge}</span> : null}
            </button>
          );
        })}
      </div>
      <div
        className="app-switch__light"
        aria-hidden="true"
        style={{
          clipPath: `inset(${insetPad}px ${geom.rightInset}px ${insetPad}px ${geom.left}px round 999px)`,
        }}
      >
        {options.map((opt) => (
          <span key={`light-${opt.id}`} className="app-switch__option">
            <span className="app-switch__label">{opt.label}</span>
            {opt.badge ? <span className="app-switch__badge">{opt.badge}</span> : null}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   5. Slot-Machine Rolling Digits (Exact Premotio .price-roll)
   ============================================================================ */
export function RollingFigure({
  prefix = "",
  digits,
  suffix = "",
}: {
  readonly prefix?: string;
  readonly digits: string;
  readonly suffix?: string;
}) {
  const chars = Array.from(digits);
  return (
    <span className="price-roll pricing__figure">
      <span className="sr-only">
        {prefix}
        {digits}
        {suffix}
      </span>
      {prefix ? (
        <span aria-hidden="true" style={{ marginRight: "0.14em" }}>
          {prefix}
        </span>
      ) : null}
      {chars.map((ch, i) => {
        const num = Number(ch);
        if (Number.isNaN(num)) {
          return (
            <span key={`sep-${i}`} aria-hidden="true">
              {ch}
            </span>
          );
        }
        return (
          <span key={`d-${i}`} className="price-roll__figure" aria-hidden="true">
            <span
              className="price-roll__strip"
              style={{ transform: `translateY(${-num}em)` }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <span key={d} className="price-roll__digit">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
      {suffix ? <span aria-hidden="true">{suffix}</span> : null}
    </span>
  );
}

/* ============================================================================
   6. Local Vertical Canvas Tick Spine (Exact Premotio .app-ruler)
   ============================================================================ */
export function LocalTickRuler({
  progress,
  tickCount = 46,
  className = "",
}: {
  readonly progress: number;
  readonly tickCount?: number;
  readonly className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(progress);
  const tickCountRef = useRef(tickCount);
  const drawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    progressRef.current = progress;
    tickCountRef.current = tickCount;
    drawRef.current?.();
  }, [progress, tickCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const syncAndDraw = () => {
      const cssW = Math.max(1, canvas.clientWidth || 18);
      const cssH = Math.max(1, canvas.clientHeight || 220);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(cssW * dpr));
      const h = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      draw();
    };

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      if (w <= 1 || h <= 1) return;
      ctx.clearRect(0, 0, w, h);

      const count = tickCountRef.current;
      const clamped = Math.max(0, Math.min(1, progressRef.current));
      const focusIdx = clamped * (count - 1);

      for (let i = 0; i < count; i++) {
        const y = ((i + 0.5) / count) * h;
        const dist = Math.abs(i - focusIdx);
        const bulge = Math.exp(-(dist * dist) / 14);
        const tickW = (4 + bulge * 13) * dpr;
        const alpha = 0.22 + bulge * 0.78;
        ctx.fillStyle = `rgba(29, 29, 31, ${alpha.toFixed(3)})`;
        ctx.fillRect(0, Math.round(y), tickW, Math.max(1, Math.round(1.1 * dpr)));
      }
    };

    drawRef.current = draw;
    syncAndDraw();
    const ro = new ResizeObserver(syncAndDraw);
    ro.observe(canvas);
    return () => {
      drawRef.current = null;
      ro.disconnect();
    };
  }, []);

  return (
    <div className={`app-ruler ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="app-ruler__canvas" />
    </div>
  );
}


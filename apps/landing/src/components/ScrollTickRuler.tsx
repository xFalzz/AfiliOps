"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Exact Premotio right-edge interactive canvas scroll ruler (.scroll-ruler):
 * - ~96 crisp hairline ticks pinned flush to right edge
 * - Gaussian fisheye wave elongating ticks around scroll progress AND pointer Y
 * - Drag or click anywhere along the ruler to scrub smoothly across the page
 * - Auto-inverts tick colors to crisp white over dark/gray scenes (.app-footer, distortion)
 */
export function ScrollTickRuler() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerYRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const scheduleRef = useRef<(() => void) | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let cssW = canvas.clientWidth || 32;
    let cssH = canvas.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    let footerTopDoc = Number.POSITIVE_INFINITY;
    let footerBottomDoc = Number.POSITIVE_INFINITY;
    let stageEl = document.querySelector<HTMLElement>(".story__stage");

    const syncMetrics = () => {
      cssW = canvas.clientWidth;
      cssH = canvas.clientHeight;
      if (cssW <= 0 || cssH <= 0) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const footerEl = document.querySelector<HTMLElement>(".app-footer");
      if (footerEl) {
        footerTopDoc = footerEl.offsetTop;
        footerBottomDoc = footerTopDoc + footerEl.offsetHeight;
      } else {
        footerTopDoc = Number.POSITIVE_INFINITY;
        footerBottomDoc = Number.POSITIVE_INFINITY;
      }
      stageEl = document.querySelector<HTMLElement>(".story__stage");
      const w = Math.max(1, Math.round(cssW * dpr));
      const h = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    syncMetrics();

    const ro = new ResizeObserver(syncMetrics);
    ro.observe(document.body);

    const draw = () => {
      raf = 0;
      if (cssW <= 0 || cssH <= 0 || window.innerWidth <= 768) return;
      const w = canvas.width;
      const h = canvas.height;
      const scrollY = window.scrollY;
      const progress = Math.max(0, Math.min(1, scrollY / maxScroll));

      const shouldHide = scrollY < 60 || progress > 0.978;
      setHidden((prev) => (prev !== shouldHide ? shouldHide : prev));
      if (shouldHide) return;

      const fTop = footerTopDoc - scrollY;
      const fBot = footerBottomDoc - scrollY;
      const stageIsGray = stageEl?.dataset.surface === "gray";

      ctx.clearRect(0, 0, w, h);

      const tickCount = 96;
      const focusIdx = progress * (tickCount - 1);
      const hoverIdx =
        pointerYRef.current !== null ? (pointerYRef.current / Math.max(1, cssH)) * (tickCount - 1) : null;

      for (let i = 0; i < tickCount; i++) {
        const normY = (i + 0.5) / tickCount;
        const cssY = normY * cssH;
        const y = Math.round(normY * h);

        const distScroll = Math.abs(i - focusIdx);
        const scrollBulge = Math.exp(-(distScroll * distScroll) / 22);
        const hoverBulge =
          hoverIdx !== null ? Math.exp(-((i - hoverIdx) * (i - hoverIdx)) / 18) * 0.65 : 0;
        const bulge = Math.min(1, Math.max(scrollBulge, hoverBulge));

        const tickW = Math.min(w - Math.round(1 * dpr), (4.5 + bulge * 12) * dpr);
        const inFooter = cssY >= fTop && cssY <= fBot;

        if (inFooter) {
          const alpha = 0.28 + bulge * 0.72;
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        } else if (stageIsGray) {
          if (bulge > 0.35) {
            ctx.fillStyle = `rgba(20, 20, 22, ${(0.55 + bulge * 0.45).toFixed(3)})`;
          } else {
            ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
          }
        } else {
          const alpha = 0.2 + bulge * 0.8;
          ctx.fillStyle = `rgba(29, 29, 31, ${alpha.toFixed(3)})`;
        }

        ctx.fillRect(w - tickW, y, tickW, Math.max(1, Math.round(1.05 * dpr)));
      }
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    scheduleRef.current = schedule;

    const onResize = () => {
      syncMetrics();
      schedule();
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("afiliops:stage-surface", schedule);

    return () => {
      scheduleRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("afiliops:stage-surface", schedule);
    };
  }, []);

  const scrubToClientY = (clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: ratio * maxScroll, behavior: "auto" });
  };

  return (
    <div
      ref={trackRef}
      className={`scroll-ruler ${hidden ? "is-hidden" : ""}`}
      role="scrollbar"
      aria-label="Penggeser linimasa halaman"
      aria-orientation="vertical"
      aria-controls="main-content"
      aria-valuenow={0}
      onPointerDown={(e) => {
        draggingRef.current = true;
        document.documentElement.classList.add("ruler-grabbing");
        e.currentTarget.setPointerCapture(e.pointerId);
        scrubToClientY(e.clientY);
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerYRef.current = e.clientY - rect.top;
        scheduleRef.current?.();
        if (draggingRef.current) {
          scrubToClientY(e.clientY);
        }
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        document.documentElement.classList.remove("ruler-grabbing");
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerLeave={() => {
        if (!draggingRef.current) {
          pointerYRef.current = null;
          scheduleRef.current?.();
        }
      }}
    >
      <canvas ref={canvasRef} className="scroll-ruler__canvas" />
    </div>
  );
}

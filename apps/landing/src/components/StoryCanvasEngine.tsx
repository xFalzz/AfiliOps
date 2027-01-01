"use client";

import { useEffect, useRef } from "react";

export interface CanvasSceneState {
  progress: number;
  distortionMode: string;
  distortionAmount: number;
  activeCategoryIdx: number;
  activeSwatchIdx: number;
}

const HERO_CARDS = [
  { tag: "CEK VIDEO · 00:04", title: "Aturan BPOM", sub: "Skor 55/100", bg: "#141416", fg: "#f5f5f7", accent: "#2373F4", img: "/media/dash-video.webp" },
  { tag: "PANDUAN EDIT", title: "Bisu 00:03", sub: "Tanpa Rekam Ulang", bg: "#2373F4", fg: "#ffffff", accent: "#ffffff", img: "/media/be-local-engine.webp" },
  { tag: "KOMISI BERSIH", title: "Hitung Pasti", sub: "Rp 2.030.000", bg: "#ffffff", fg: "#1d1d1f", accent: "#1d1d1f", img: "/media/dash-payouts.webp" },
  { tag: "PERSETUJUAN", title: "Kendali Owner", sub: "Tunggu Izin", bg: "#1d1d1f", fg: "#f5f5f7", accent: "#e5e5ea", img: "/media/dash-approvals.webp" },
  { tag: "MULTI-BRAND", title: "Data Terpisah", sub: "Ruang Kerja Aman", bg: "#26262a", fg: "#ffffff", accent: "#2373F4", img: "/media/dash-owner.webp" },
  { tag: "SIMULATOR", title: "Coba Langsung", sub: "Video & Komisi", bg: "#ffffff", fg: "#1d1d1f", accent: "#2373F4", img: "/media/fe-studio.webp" },
  { tag: "PORTAL KREATOR", title: "Banyak Sosmed", sub: "Unggah Draf", bg: "#161618", fg: "#f5f5f7", accent: "#98989d", img: "/media/dash-kreator.webp" },
  { tag: "AKUN PINTAR", title: "Satu Akun", sub: "Kenali Peran", bg: "#1A5FD0", fg: "#ffffff", accent: "#f5f5f7", img: "/media/dash-login.webp" },
  { tag: "SIAP PAKAI", title: "Aturan UMKM", sub: "Skincare & F&B", bg: "#1f1f22", fg: "#ffffff", accent: "#ffffff", img: "/media/be-python-docs.webp" },
] as const;

const SHORTCUT_SLABS = [
  { code: "AFILIOPS · 01", metric: "00:04", label: "Cek Klaim BPOM" },
  { code: "AFILIOPS · 02", metric: "100%", label: "Data Brand Terpisah" },
  { code: "AFILIOPS · 03", metric: "Rp 2,45 Jt", label: "Selisih Dicegah" },
  { code: "AFILIOPS · 04", metric: "Izin Owner", label: "Keputusan di Anda" },
  { code: "AFILIOPS · 05", metric: "3 Bidang", label: "Aturan UMKM Siap" },
  { code: "AFILIOPS · 06", metric: "Edit Cepat", label: "Tanpa Rekam Ulang" },
  { code: "AFILIOPS · 07", metric: "Hitung Pasti", label: "Tanpa Salah Bayar" },
] as const;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function isCanvasActive(p: number): boolean {
  return (
    p < 0.098 ||
    (p >= 0.39 && p <= 0.48) ||
    (p >= 0.61 && p <= 0.702) ||
    (p >= 0.845 && p <= 0.925)
  );
}

export function StoryCanvasEngine({
  stateRef,
}: {
  readonly stateRef: React.MutableRefObject<CanvasSceneState>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const loadedImgs: (HTMLImageElement | null)[] = HERO_CARDS.map(() => null);
    const imgTimer = window.setTimeout(() => {
      HERO_CARDS.forEach((card, i) => {
        const img = new Image();
        img.decoding = "async";
        img.src = card.img;
        loadedImgs[i] = img;
      });
    }, 120);

    let cssW = canvas.clientWidth || window.innerWidth;
    let cssH = canvas.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const syncSize = () => {
      cssW = Math.max(1, canvas.clientWidth || window.innerWidth);
      cssH = Math.max(1, canvas.clientHeight || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(cssW * dpr));
      const h = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    syncSize();

    const ro = new ResizeObserver(() => {
      syncSize();
      wake();
    });
    ro.observe(canvas);

    let raf = 0;
    let t = 0;
    let wasActive = true;

    const render = () => {
      raf = 0;
      const w = canvas.width;
      const h = canvas.height;
      const st = stateRef.current;
      const p = st.progress;
      const active = isCanvasActive(p);

      if (!active) {
        if (wasActive) {
          ctx.clearRect(0, 0, w, h);
          wasActive = false;
        }
        return;
      }
      wasActive = true;
      ctx.clearRect(0, 0, w, h);

      const isMobile = cssW < 640;

      if (!prefersReduced) {
        t += 0.011;
      }

      /* --------------------------------------------------------------------
         1. HERO 3D PERSPECTIVE ORBITING CARD CAROUSEL (exits cleanly by p=0.095)
         -------------------------------------------------------------------- */
      if (p < 0.098) {
        const heroExit = Math.max(0, Math.min(1, (p - 0.03) / 0.062));
        const alpha = 1 - heroExit;
        const spread = 1 + heroExit * 1.35;
        const cx = w * 0.5;
        const cy = isMobile ? h * 0.54 : h * 0.515 - heroExit * h * 0.06;
        const radiusX = (isMobile ? w * 0.34 : Math.min(w * 0.3, 440 * dpr)) * spread;
        const radiusY = (isMobile ? h * 0.035 : Math.min(h * 0.048, 44 * dpr)) * spread;
        const baseW = isMobile ? Math.max(w * 0.27, 98 * dpr) : Math.min(w * 0.104, 148 * dpr);
        const baseH = baseW * 1.28;
        const subset = isMobile ? HERO_CARDS.slice(0, 5) : HERO_CARDS;

        const cards = subset
          .map((card, i) => {
            const theta = (i / subset.length) * Math.PI * 2 + t * 0.42 + p * 8.5;
            const z = Math.sin(theta);
            const x = cx + Math.cos(theta) * radiusX;
            const y = cy + Math.sin(theta) * radiusY - z * (isMobile ? 8 : 14) * dpr;
            const scale = isMobile ? 0.68 + (z + 1) * 0.18 : 0.68 + (z + 1) * 0.24;
            return { card, idx: i, z, x, y, scale, cosT: Math.cos(theta) };
          })
          .sort((a, b) => a.z - b.z);

        ctx.save();
        ctx.globalAlpha = alpha;
        for (const item of cards) {
          const cw = baseW * item.scale;
          const ch = baseH * item.scale;
          const x = item.x - cw / 2;
          const y = item.y - ch / 2;
          const rad = Math.max(6 * dpr, cw * 0.085);

          ctx.save();
          ctx.translate(item.x, item.y);
          ctx.rotate(item.cosT * 0.075);
          ctx.translate(-item.x, -item.y);

          ctx.shadowColor = "rgba(0, 0, 0, 0.15)";
          ctx.shadowBlur = 20 * dpr * item.scale;
          ctx.shadowOffsetY = 9 * dpr * item.scale;

          drawRoundedRect(ctx, x, y, cw, ch, rad);
          ctx.fillStyle = item.card.bg;
          ctx.fill();

          ctx.shadowColor = "transparent";
          ctx.strokeStyle =
            item.card.bg === "#ffffff" ? "rgba(29,29,31,0.14)" : "rgba(255,255,255,0.14)";
          ctx.lineWidth = Math.max(1, 1 * dpr);
          ctx.stroke();

          ctx.save();
          drawRoundedRect(ctx, x, y, cw, ch, rad);
          ctx.clip();

          const pad = cw * 0.095;
          ctx.fillStyle = item.card.accent;
          drawRoundedRect(ctx, x + pad, y + pad, cw * 0.28, Math.max(2 * dpr, ch * 0.022), 2 * dpr);
          ctx.fill();

          const tagSize = Math.max(6 * dpr, Math.round(cw * 0.068));
          const titleSize = Math.max(8 * dpr, Math.round(cw * 0.112));
          const subSize = Math.max(6.5 * dpr, Math.round(cw * 0.076));

          ctx.fillStyle = item.card.fg;
          ctx.globalAlpha = alpha * 0.78;
          ctx.font = `600 ${tagSize}px sans-serif`;
          ctx.fillText(item.card.tag, x + pad, y + pad + tagSize * 1.85);

          // Real lightweight WebP product preview frame inside each orbiting card
          const img = loadedImgs[item.idx];
          const thumbTop = y + pad + tagSize * 2.55;
          const thumbBottom = y + ch - pad - subSize * 2.95;
          const thumbH = Math.max(0, thumbBottom - thumbTop);
          const thumbW = cw - pad * 2;
          if (img && img.complete && img.naturalWidth > 0 && thumbH > 16 * dpr) {
            ctx.save();
            drawRoundedRect(ctx, x + pad, thumbTop, thumbW, thumbH, Math.max(4 * dpr, rad * 0.45));
            ctx.clip();
            const imgAspect = img.naturalWidth / img.naturalHeight;
            const boxAspect = thumbW / thumbH;
            let drawW = thumbW;
            let drawH = thumbH;
            let drawX = x + pad;
            let drawY = thumbTop;
            if (imgAspect > boxAspect) {
              drawW = thumbH * imgAspect;
              drawX = x + pad - (drawW - thumbW) * 0.15;
            } else {
              drawH = thumbW / imgAspect;
              drawY = thumbTop;
            }
            ctx.globalAlpha = alpha * 0.96;
            ctx.drawImage(img, drawX, drawY, drawW, drawH);
            ctx.restore();

            ctx.save();
            drawRoundedRect(ctx, x + pad, thumbTop, thumbW, thumbH, Math.max(4 * dpr, rad * 0.45));
            ctx.strokeStyle =
              item.card.bg === "#ffffff" ? "rgba(29,29,31,0.12)" : "rgba(255,255,255,0.18)";
            ctx.lineWidth = Math.max(0.75, 0.8 * dpr);
            ctx.stroke();
            ctx.restore();
          }

          ctx.fillStyle = item.card.fg;
          ctx.globalAlpha = alpha;
          ctx.font = `600 ${titleSize}px sans-serif`;
          ctx.fillText(item.card.title, x + pad, y + ch - pad - subSize * 1.45);

          ctx.globalAlpha = alpha * 0.74;
          ctx.font = `500 ${subSize}px sans-serif`;
          ctx.fillText(item.card.sub, x + pad, y + ch - pad);

          ctx.restore();
          ctx.restore();
        }
        ctx.restore();
      }

      /* --------------------------------------------------------------------
         2. SHORTCUT SWEEPING CONTRAST RIBBON (progress 0.39 -> 0.48)
         -------------------------------------------------------------------- */
      if (p >= 0.39 && p <= 0.48) {
        const local = (p - 0.39) / 0.09;
        const env = Math.sin(Math.min(1, Math.max(0, local)) * Math.PI);
        ctx.save();
        ctx.globalAlpha = Math.min(1, env * 1.45);

        for (let i = 0; i < SHORTCUT_SLABS.length; i++) {
          const slab = SHORTCUT_SLABS[i];
          const cardW = isMobile ? w * 0.44 : w * 0.21;
          const cardH = h * 0.48;
          const offset = (i - 2.6) * (cardW * 1.12);
          const x = w * (0.95 - local * 1.15) + offset;
          const y = h * 0.5 - cardH / 2 + Math.sin(i * 1.3 + t) * 20 * dpr;

          drawRoundedRect(ctx, x, y, cardW, cardH, 16 * dpr);
          ctx.fillStyle = i % 2 === 0 ? "#111113" : "#1c1c20";
          ctx.fill();

          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.lineWidth = 1 * dpr;
          ctx.stroke();

          ctx.save();
          drawRoundedRect(ctx, x, y, cardW, cardH, 16 * dpr);
          ctx.clip();

          const pad = 18 * dpr;
          ctx.fillStyle = "rgba(255,255,255,0.48)";
          ctx.font = `600 ${Math.round(10.5 * dpr)}px monospace`;
          ctx.fillText(slab.code, x + pad, y + 30 * dpr);

          ctx.fillStyle = "rgba(255,255,255,0.14)";
          ctx.fillRect(x + pad, y + 42 * dpr, cardW - pad * 2, 1 * dpr);
          ctx.fillRect(x + pad, y + cardH - 64 * dpr, cardW - pad * 2, 1 * dpr);

          ctx.fillStyle = "rgba(255,255,255,0.52)";
          ctx.font = `600 ${Math.round(22 * dpr)}px sans-serif`;
          ctx.fillText(slab.metric, x + pad, y + cardH - 36 * dpr);

          ctx.fillStyle = "rgba(255,255,255,0.38)";
          ctx.font = `500 ${Math.round(11 * dpr)}px sans-serif`;
          ctx.fillText(slab.label, x + pad, y + cardH - 18 * dpr);

          ctx.restore();
        }
        ctx.restore();
      }

      /* --------------------------------------------------------------------
         3. DISTORTION OPTICAL / AUDIT SHADER CANVAS (strictly 0.61 -> 0.702!)
         -------------------------------------------------------------------- */
      if (p >= 0.61 && p <= 0.702) {
        const local = (p - 0.61) / 0.092;
        const env = Math.min(1, local * 4.5) * Math.min(1, (1 - local) * 4.5);
        const amt = st.distortionAmount / 100;
        const mode = st.distortionMode;

        ctx.save();
        ctx.globalAlpha = env;

        const cx = isMobile ? w * 0.5 : w * 0.61;
        const cy = isMobile ? h * 0.5 : h * 0.46;
        const cardW = isMobile ? w * 0.74 : Math.min(w * 0.28, 400 * dpr);
        const cardH = isMobile ? h * 0.34 : Math.min(h * 0.5, 430 * dpr);

        const ringCount = mode === "off" ? 6 : 16;
        for (let i = 0; i < ringCount; i++) {
          const ratio = (i + 1) / ringCount;
          const phase = t * (mode === "off" ? 0.3 : 1.15) + i * 0.35;
          const warp =
            mode === "bend"
              ? Math.sin(phase) * 26 * amt * dpr
              : mode === "flare"
                ? Math.cos(phase) * 18 * amt * dpr
                : mode === "prism"
                  ? Math.sin(phase * 1.4) * 14 * amt * dpr
                  : 0;

          ctx.beginPath();
          const rx = cardW * (0.55 + ratio * 0.72) + warp;
          const ry = cardH * (0.45 + ratio * 0.56) - warp * 0.45;
          ctx.ellipse(
            cx,
            cy,
            Math.max(20, rx),
            Math.max(20, ry),
            mode === "bend" ? amt * 0.1 : 0,
            0,
            Math.PI * 2
          );
          ctx.strokeStyle =
            mode === "prism" && i % 3 === 0
              ? "rgba(255,255,255,0.44)"
              : "rgba(255,255,255,0.22)";
          ctx.lineWidth = (mode === "flare" ? 1.6 : 1.05) * dpr;
          ctx.stroke();
        }

        const slices = mode === "off" ? 1 : 10;
        const sliceH = cardH / slices;
        for (let s = 0; s < slices; s++) {
          const sy = cy - cardH / 2 + s * sliceH;
          const shiftX =
            mode === "off"
              ? 0
              : mode === "flare"
                ? Math.sin(t * 2 + s * 0.55) * 10 * amt * dpr
                : mode === "prism"
                  ? ((s % 2 === 0 ? 1 : -1) * 8 * amt + Math.cos(t * 1.8 + s) * 6 * amt) * dpr
                  : Math.sin((s / slices) * Math.PI) * 20 * amt * dpr;

          drawRoundedRect(
            ctx,
            cx - cardW / 2 + shiftX,
            sy,
            cardW,
            sliceH + 1,
            s === 0 || s === slices - 1 ? 14 * dpr : 2
          );
          ctx.fillStyle = s % 4 === 1 && mode !== "off" ? "#1d1d1f" : "#101012";
          ctx.fill();
        }

        const modeLabels: Record<string, string> = {
          off: "AMAN",
          flare: "SUARA",
          prism: "TEKS LAYAR",
          bend: "RETUR",
        };
        ctx.fillStyle = "#ffffff";
        ctx.font = `600 ${Math.round(10.5 * dpr)}px monospace`;
        ctx.fillText(`CEK DETIK · ${modeLabels[mode] ?? "AMAN"}`, cx - cardW * 0.42, cy - cardH * 0.34);

        ctx.font = `600 ${Math.round(28 * dpr)}px sans-serif`;
        ctx.fillText("00:04 · BPOM", cx - cardW * 0.42, cy + 6 * dpr);

        ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.font = `500 ${Math.round(12.5 * dpr)}px sans-serif`;
        ctx.fillText(`Tingkat Ketelitian: ${Math.round(st.distortionAmount)}%`, cx - cardW * 0.42, cy + 32 * dpr);

        const scanY = cy - cardH * 0.38 + ((Math.sin(t * 1.6) + 1) * 0.5) * cardH * 0.76;
        ctx.fillStyle = mode === "off" ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.88)";
        ctx.fillRect(cx - cardW * 0.44, scanY, cardW * 0.88, 1.5 * dpr);

        ctx.restore();
      }

      /* --------------------------------------------------------------------
         4. DEVICES AMBIENT RADIAL RINGS (progress 0.845 -> 0.925)
         -------------------------------------------------------------------- */
      if (p >= 0.845 && p <= 0.925) {
        const local = (p - 0.845) / 0.08;
        const env = Math.sin(Math.min(1, Math.max(0, local)) * Math.PI);
        ctx.save();
        ctx.globalAlpha = env * 0.34;
        const cx = w * 0.5;
        const cy = h * 0.5;
        for (let r = 1; r <= 4; r++) {
          ctx.beginPath();
          ctx.arc(cx, cy, (140 + r * 88) * dpr, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(29,29,31,0.16)";
          ctx.lineWidth = 1 * dpr;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (!prefersReduced && !document.hidden) {
        raf = requestAnimationFrame(render);
      }
    };

    const wake = () => {
      if (!raf && !document.hidden) {
        raf = requestAnimationFrame(render);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && isCanvasActive(stateRef.current.progress)) {
        wake();
      }
    };

    wake();
    window.addEventListener("afiliops:canvas-wake", wake);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(imgTimer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("afiliops:canvas-wake", wake);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stateRef]);

  return <canvas ref={canvasRef} className="story-scene" aria-hidden="true" />;
}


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
  {
    code: "AfiliOps · 01",
    badge: "BPOM",
    metric: "00:04",
    label: "Cek Klaim BPOM",
    desc: "Tandai ucapan & teks layar berisiko sebelum tayang.",
    status: "Otomatis",
  },
  {
    code: "AfiliOps · 02",
    badge: "MULTI-BRAND",
    metric: "100%",
    label: "Data Brand Terpisah",
    desc: "Kampanye, kreator, dan laporan tiap brand terkunci aman.",
    status: "Terisolasi",
  },
  {
    code: "AfiliOps · 03",
    badge: "KOMISI",
    metric: "Rp 2,45 Jt",
    label: "Selisih Dicegah",
    desc: "Pesanan retur & batal dipotong pasti sebelum cair.",
    status: "Hitung Pasti",
  },
  {
    code: "AfiliOps · 04",
    badge: "IZIN OWNER",
    metric: "Izin Owner",
    label: "Keputusan di Anda",
    desc: "Revisi konten dan pencairan dana tunggu persetujuan Anda.",
    status: "Kendali Penuh",
  },
  {
    code: "AfiliOps · 05",
    badge: "UMKM",
    metric: "3 Bidang",
    label: "Aturan Siap Pakai",
    desc: "Preset Skincare BPOM, F&B Kesehatan, dan Fashion Lokal.",
    status: "Langsung Pakai",
  },
  {
    code: "AfiliOps · 06",
    badge: "PANDUAN EDIT",
    metric: "Edit Cepat",
    label: "Tanpa Rekam Ulang",
    desc: "Langkah potong detik suara & ganti teks layar yang jelas.",
    status: "Siap Kirim",
  },
  {
    code: "AfiliOps · 07",
    badge: "SLIP BERSIH",
    metric: "0% Selisih",
    label: "Tanpa Salah Bayar",
    desc: "Seluruh komisi dihitung bulat tanpa salah pembulatan.",
    status: "Terverifikasi",
  },
] as const;

// Offscreen Hero card sprite geometry (pre-bakes shadowBlur, clip, fonts & image downscale once!)
const HERO_SPRITE_W = 260;
const HERO_SPRITE_H = Math.round(HERO_SPRITE_W * 1.28);
const HERO_SPRITE_PAD = 42;
const HERO_SPRITE_TOTAL_W = HERO_SPRITE_W + HERO_SPRITE_PAD * 2;
const HERO_SPRITE_TOTAL_H = HERO_SPRITE_H + HERO_SPRITE_PAD * 2;

const SLAB_SPRITE_W = 420;
const SLAB_SPRITE_H = 580;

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

function bakeHeroCardSprite(
  card: (typeof HERO_CARDS)[number],
  img: HTMLImageElement | null,
  target?: HTMLCanvasElement
): HTMLCanvasElement {
  const off = target ?? document.createElement("canvas");
  if (off.width !== HERO_SPRITE_TOTAL_W || off.height !== HERO_SPRITE_TOTAL_H) {
    off.width = HERO_SPRITE_TOTAL_W;
    off.height = HERO_SPRITE_TOTAL_H;
  }
  const c = off.getContext("2d", { alpha: true });
  if (!c) return off;

  c.clearRect(0, 0, HERO_SPRITE_TOTAL_W, HERO_SPRITE_TOTAL_H);

  const cw = HERO_SPRITE_W;
  const ch = HERO_SPRITE_H;
  const x = HERO_SPRITE_PAD;
  const y = HERO_SPRITE_PAD;
  const rad = Math.max(12, cw * 0.085);

  // Bake soft drop shadow ONCE onto sprite (eliminates 9x per-frame GPU shadowBlur!)
  c.save();
  c.shadowColor = "rgba(0, 0, 0, 0.15)";
  c.shadowBlur = 24;
  c.shadowOffsetY = 10;
  drawRoundedRect(c, x, y, cw, ch, rad);
  c.fillStyle = card.bg;
  c.fill();
  c.restore();

  drawRoundedRect(c, x, y, cw, ch, rad);
  c.strokeStyle = card.bg === "#ffffff" ? "rgba(29,29,31,0.14)" : "rgba(255,255,255,0.14)";
  c.lineWidth = 1.5;
  c.stroke();

  c.save();
  drawRoundedRect(c, x, y, cw, ch, rad);
  c.clip();

  const pad = cw * 0.095;
  c.fillStyle = card.accent;
  drawRoundedRect(c, x + pad, y + pad, cw * 0.28, Math.max(4, ch * 0.022), 3);
  c.fill();

  const tagSize = Math.round(cw * 0.068);
  const titleSize = Math.round(cw * 0.112);
  const subSize = Math.round(cw * 0.076);

  c.fillStyle = card.fg;
  c.globalAlpha = 0.78;
  c.font = `600 ${tagSize}px sans-serif`;
  c.fillText(card.tag, x + pad, y + pad + tagSize * 1.85);

  const thumbTop = y + pad + tagSize * 2.55;
  const thumbBottom = y + ch - pad - subSize * 2.95;
  const thumbH = Math.max(0, thumbBottom - thumbTop);
  const thumbW = cw - pad * 2;
  if (img && img.complete && img.naturalWidth > 0 && thumbH > 24) {
    c.save();
    drawRoundedRect(c, x + pad, thumbTop, thumbW, thumbH, Math.max(6, rad * 0.45));
    c.clip();
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const boxAspect = thumbW / thumbH;
    let drawW = thumbW;
    let drawH = thumbH;
    let drawX = x + pad;
    const drawY = thumbTop;
    if (imgAspect > boxAspect) {
      drawW = thumbH * imgAspect;
      drawX = x + pad - (drawW - thumbW) * 0.15;
    } else {
      drawH = thumbW / imgAspect;
    }
    c.globalAlpha = 0.96;
    c.drawImage(img, drawX, drawY, drawW, drawH);
    c.restore();

    c.save();
    drawRoundedRect(c, x + pad, thumbTop, thumbW, thumbH, Math.max(6, rad * 0.45));
    c.strokeStyle = card.bg === "#ffffff" ? "rgba(29,29,31,0.12)" : "rgba(255,255,255,0.18)";
    c.lineWidth = 1.25;
    c.stroke();
    c.restore();
  }

  c.fillStyle = card.fg;
  c.globalAlpha = 1;
  c.font = `600 ${titleSize}px sans-serif`;
  c.fillText(card.title, x + pad, y + ch - pad - subSize * 1.45);

  c.globalAlpha = 0.74;
  c.font = `500 ${subSize}px sans-serif`;
  c.fillText(card.sub, x + pad, y + ch - pad);

  c.restore();
  return off;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function getResolvedFonts(): { sans: string; mono: string } {
  const bodyStyle = typeof window !== "undefined" ? getComputedStyle(document.body) : null;
  const sans = bodyStyle?.fontFamily || "sans-serif";
  const mono = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  return { sans, mono };
}

function bakeShortcutSlabSprite(
  slab: (typeof SHORTCUT_SLABS)[number],
  index: number
): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = SLAB_SPRITE_W;
  off.height = SLAB_SPRITE_H;
  const c = off.getContext("2d", { alpha: true });
  if (!c) return off;

  const { sans, mono } = getResolvedFonts();
  const w = SLAB_SPRITE_W;
  const h = SLAB_SPRITE_H;
  const pad = 34;
  const innerW = w - pad * 2;
  const rad = 28;

  // Deep obsidian/charcoal card surface keeps sweeping difference-blend headline crisp white
  drawRoundedRect(c, 1.5, 1.5, w - 3, h - 3, rad);
  c.fillStyle = index % 2 === 0 ? "#101014" : "#18181E";
  c.fill();

  c.strokeStyle = "rgba(255, 255, 255, 0.16)";
  c.lineWidth = 2;
  c.stroke();

  c.save();
  drawRoundedRect(c, 1.5, 1.5, w - 3, h - 3, rad);
  c.clip();

  // Band 1: Top Header (y = 26..72)
  c.fillStyle = "#2373F4";
  c.beginPath();
  c.arc(pad + 6, 42, 5.5, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "rgba(255, 255, 255, 0.86)";
  c.font = `600 16px ${mono}`;
  c.fillText(slab.code, pad + 22, 48);

  c.font = `600 13px ${mono}`;
  const badgeW = c.measureText(slab.badge).width + 22;
  drawRoundedRect(c, w - pad - badgeW, 26, badgeW, 30, 15);
  c.fillStyle = "rgba(255, 255, 255, 0.09)";
  c.fill();
  c.strokeStyle = "rgba(255, 255, 255, 0.16)";
  c.lineWidth = 1.25;
  c.stroke();
  c.fillStyle = "rgba(255, 255, 255, 0.86)";
  c.textAlign = "center";
  c.fillText(slab.badge, w - pad - badgeW / 2, 46);
  c.textAlign = "left";

  c.fillStyle = "rgba(255, 255, 255, 0.16)";
  c.fillRect(pad, 72, innerW, 1.5);

  // Band 2: Upper Focal Display (y = 92..204, strictly ABOVE sweeping headline)
  drawRoundedRect(c, pad, 92, 48, 5, 2.5);
  c.fillStyle = "#2373F4";
  c.fill();

  let metricSize = 68;
  c.font = `700 ${metricSize}px ${sans}`;
  while (metricSize > 42 && c.measureText(slab.metric).width > innerW) {
    metricSize -= 2;
    c.font = `700 ${metricSize}px ${sans}`;
  }
  c.fillStyle = "#FFFFFF";
  c.fillText(slab.metric, pad, 158);

  c.fillStyle = "rgba(255, 255, 255, 0.92)";
  c.font = `600 26px ${sans}`;
  c.fillText(slab.label, pad, 198);

  // Band 3: Wide Framed Center Headline Lane (y = 216..388, clear runway for difference-blend headline)
  c.fillStyle = "rgba(255, 255, 255, 0.12)";
  c.fillRect(pad, 216, innerW, 1);
  c.fillRect(pad, 388, innerW, 1);

  const numStr = String(index + 1).padStart(2, "0");
  c.fillStyle = "rgba(255, 255, 255, 0.045)";
  c.font = `700 116px ${sans}`;
  c.textAlign = "right";
  c.fillText(numStr, w - pad, 342);
  c.textAlign = "left";

  // Band 4: Lower Editorial Copy & Spec Footer (y = 404..548, strictly BELOW sweeping headline)
  c.fillStyle = "rgba(255, 255, 255, 0.82)";
  c.font = `400 19px ${sans}`;
  const descLines = wrapCanvasText(c, slab.desc, innerW);
  let descY = 420;
  for (let li = 0; li < Math.min(descLines.length, 2); li++) {
    c.fillText(descLines[li], pad, descY);
    descY += 26;
  }

  c.fillStyle = "rgba(255, 255, 255, 0.16)";
  c.fillRect(pad, 470, innerW, 1.5);

  c.fillStyle = "rgba(255, 255, 255, 0.52)";
  c.font = `600 13px ${mono}`;
  c.fillText("Standar AfiliOps", pad, 502);

  c.fillStyle = "#FFFFFF";
  c.font = `600 22px ${sans}`;
  c.fillText(slab.status, pad, 536);

  const pillText = "SIAP";
  c.font = `600 13px ${mono}`;
  const pW = c.measureText(pillText).width + 26;
  drawRoundedRect(c, w - pad - pW, 506, pW, 34, 17);
  c.fillStyle = "#2373F4";
  c.fill();
  c.fillStyle = "#FFFFFF";
  c.textAlign = "center";
  c.fillText(pillText, w - pad - pW / 2, 528);
  c.textAlign = "left";

  c.restore();
  return off;
}

function isCanvasActive(p: number): boolean {
  return (
    p < 0.092 ||
    (p >= 0.388 && p <= 0.468) ||
    (p >= 0.612 && p <= 0.698) ||
    (p >= 0.846 && p <= 0.92)
  );
}

/** True only for scenes that have continuous time-based motion (Scene 8 Devices is scroll-only). */
function isCanvasContinuous(p: number): boolean {
  return p < 0.092 || (p >= 0.388 && p <= 0.468) || (p >= 0.612 && p <= 0.698);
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
    let disposed = false;

    // Pre-bake base Hero card sprites immediately; re-bake each once when its WebP loads
    const heroSprites: HTMLCanvasElement[] = HERO_CARDS.map((card) =>
      bakeHeroCardSprite(card, null)
    );
    let slabSprites: HTMLCanvasElement[] | null = null;

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (disposed) return;
        if (slabSprites) {
          slabSprites = SHORTCUT_SLABS.map((slab, idx) => bakeShortcutSlabSprite(slab, idx));
          wake();
        }
      });
    }

    let raf = 0;
    let t = 0;
    let wasActive = true;
    let isInView = true;

    const wake = () => {
      if (!raf && !document.hidden && isInView && !disposed) {
        raf = requestAnimationFrame(render);
      }
    };

    const imgTimer = window.setTimeout(() => {
      if (disposed) return;
      const isMobileInit = (canvas.clientWidth || window.innerWidth) <= 640;
      const count = isMobileInit ? 5 : HERO_CARDS.length;
      for (let i = 0; i < count; i++) {
        const card = HERO_CARDS[i];
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (disposed) return;
          bakeHeroCardSprite(card, img, heroSprites[i]);
          wake();
        };
        img.src = card.img;
      }
    }, 60);

    let cssW = canvas.clientWidth || window.innerWidth;
    let cssH = canvas.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, cssW < 640 ? 1.25 : 1.5);

    const syncSize = () => {
      cssW = Math.max(1, canvas.clientWidth || window.innerWidth);
      cssH = Math.max(1, canvas.clientHeight || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, cssW < 640 ? 1.25 : 1.5);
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

    const io = new IntersectionObserver(
      (entries) => {
        isInView = Boolean(entries[0]?.isIntersecting);
        if (isInView && isCanvasActive(stateRef.current.progress)) {
          wake();
        }
      },
      { rootMargin: "120px 0px" }
    );
    io.observe(canvas);

    const spriteScaleRatioW = HERO_SPRITE_TOTAL_W / HERO_SPRITE_W;
    const spriteScaleRatioH = HERO_SPRITE_TOTAL_H / HERO_SPRITE_H;

    const render = () => {
      raf = 0;
      const w = canvas.width;
      const h = canvas.height;
      const st = stateRef.current;
      const p = st.progress;
      const active = isCanvasActive(p);

      if (!active || !isInView) {
        if (wasActive) {
          ctx.clearRect(0, 0, w, h);
          wasActive = false;
        }
        return;
      }
      wasActive = true;
      ctx.clearRect(0, 0, w, h);

      const isMobile = cssW <= 640;
      const isTablet = cssW > 640 && cssW <= 1024;
      const isPortraitTablet = isTablet && cssH > cssW;

      if (!prefersReduced) {
        t += 0.011;
      }

      /* --------------------------------------------------------------------
         1. HERO 3D PERSPECTIVE ORBITING CARD CAROUSEL (Sprite-accelerated!)
         -------------------------------------------------------------------- */
      if (p < 0.092) {
        const heroExit = Math.max(0, Math.min(1, (p - 0.03) / 0.06));
        const alpha = 1 - heroExit;
        const spread = 1 + heroExit * 1.35;
        const cx = w * 0.5;
        const cy = isMobile
          ? h * 0.545
          : isPortraitTablet
            ? h * 0.565
            : isTablet
              ? h * 0.535
              : h * 0.515 - heroExit * h * 0.06;
        const radiusX =
          (isMobile
            ? Math.min(w * 0.31, 130 * dpr)
            : isTablet
              ? Math.min(w * 0.29, 270 * dpr)
              : Math.min(w * 0.3, 440 * dpr)) * spread;
        const radiusY =
          (isMobile
            ? h * 0.028
            : isTablet
              ? Math.min(h * 0.036, 32 * dpr)
              : Math.min(h * 0.048, 44 * dpr)) * spread;
        const baseW = isMobile
          ? Math.min(Math.max(w * 0.235, 86 * dpr), 116 * dpr)
          : isTablet
            ? Math.min(w * 0.112, 118 * dpr, h * 0.155)
            : Math.min(w * 0.104, 148 * dpr, h * 0.155);
        const baseH = baseW * 1.28;
        const count = isMobile ? 5 : isTablet ? 7 : HERO_CARDS.length;

        const order: Array<{ idx: number; z: number; x: number; y: number; scale: number; cosT: number }> = [];
        for (let i = 0; i < count; i++) {
          const theta = (i / count) * Math.PI * 2 + t * 0.42 + p * 8.5;
          const z = Math.sin(theta);
          const cosT = Math.cos(theta);
          const x = cx + cosT * radiusX;
          const y = cy + z * radiusY - z * (isMobile ? 6 : 14) * dpr;
          const scale = isMobile ? 0.68 + (z + 1) * 0.16 : 0.68 + (z + 1) * 0.24;
          order.push({ idx: i, z, x, y, scale, cosT });
        }
        order.sort((a, b) => a.z - b.z);

        ctx.save();
        ctx.globalAlpha = alpha;
        for (let k = 0; k < order.length; k++) {
          const item = order[k];
          const cw = baseW * item.scale;
          const ch = baseH * item.scale;
          const drawW = cw * spriteScaleRatioW;
          const drawH = ch * spriteScaleRatioH;
          ctx.save();
          ctx.translate(item.x, item.y);
          ctx.rotate(item.cosT * 0.075);
          ctx.drawImage(heroSprites[item.idx], -drawW * 0.5, -drawH * 0.5, drawW, drawH);
          ctx.restore();
        }
        ctx.restore();
      }

      /* --------------------------------------------------------------------
         2. SHORTCUT SWEEPING CONTRAST RIBBON (Lazy-baked Slab Sprites!)
         Strict window 0.388 -> 0.468 aligned 1:1 with DOM .shortcut layer
         -------------------------------------------------------------------- */
      if (p >= 0.388 && p <= 0.468) {
        if (!slabSprites) {
          slabSprites = SHORTCUT_SLABS.map((slab, idx) => bakeShortcutSlabSprite(slab, idx));
        }
        const local = (p - 0.388) / 0.08;
        const env = Math.sin(Math.min(1, Math.max(0, local)) * Math.PI);
        ctx.save();
        ctx.globalAlpha = Math.min(1, env * 1.45);

        const spriteAspect = SLAB_SPRITE_W / SLAB_SPRITE_H;
        const isCompactShortcut = cssW <= 768;
        const maxCardH = isCompactShortcut
          ? Math.min(h * 0.44, 345 * dpr)
          : isTablet
            ? Math.min(h * 0.56, 450 * dpr)
            : Math.min(h * 0.58, 522 * dpr);
        const cardW = isCompactShortcut
          ? Math.min(w * 0.64, maxCardH * spriteAspect, 250 * dpr)
          : maxCardH * spriteAspect;
        const cardH = cardW / spriteAspect;
        const bobAmp = isMobile || isTablet ? 0 : 6 * dpr;
        // On <=768px place slabs strictly in lower showcase band (below top headline, above ConsentPill)
        // On desktop center Band 3 empty runway (302/580) directly behind difference-blend headline
        const laneMidRatio = 302 / 580;
        const baseY = isCompactShortcut ? h * 0.59 - cardH * 0.5 : h * 0.5 - cardH * laneMidRatio;
        for (let i = 0; i < slabSprites.length; i++) {
          const offset = (i - 2.6) * (cardW * 1.12);
          const x = w * (0.95 - local * 1.15) + offset;
          const y = baseY + Math.sin(i * 1.3 + t) * bobAmp;
          if (x + cardW < 0 || x > w) continue;
          ctx.drawImage(slabSprites[i], x, y, cardW, cardH);
        }
        ctx.restore();
      }

      /* --------------------------------------------------------------------
         3. DISTORTION OPTICAL / AUDIT SHADER CANVAS (strictly 0.612 -> 0.698!)
         -------------------------------------------------------------------- */
      if (p >= 0.612 && p <= 0.698) {
        const local = (p - 0.612) / 0.086;
        const env = Math.min(1, local * 4.5) * Math.min(1, (1 - local) * 4.5);
        const amt = st.distortionAmount / 100;
        const mode = st.distortionMode;

        ctx.save();
        ctx.globalAlpha = env;

        const cx = isMobile ? w * 0.5 : isTablet ? w * 0.58 : w * 0.61;
        const cy = isMobile ? h * 0.46 : h * 0.46;
        const cardW = isMobile
          ? Math.min(w * 0.78, 300 * dpr)
          : isTablet
            ? Math.min(w * 0.44, 340 * dpr)
            : Math.min(w * 0.28, 400 * dpr);
        const cardH = isMobile
          ? Math.min(h * 0.27, 225 * dpr)
          : isTablet
            ? Math.min(h * 0.38, 320 * dpr)
            : Math.min(h * 0.5, 430 * dpr);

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
        const titlePx = Math.round(Math.min(28 * dpr, cardW * 0.105));
        const subPx = Math.round(Math.min(12.5 * dpr, cardW * 0.048));
        const tagPx = Math.round(Math.min(10.5 * dpr, cardW * 0.04));

        ctx.fillStyle = "#ffffff";
        ctx.font = `600 ${tagPx}px monospace`;
        ctx.fillText(`CEK DETIK · ${modeLabels[mode] ?? "AMAN"}`, cx - cardW * 0.42, cy - cardH * 0.31);

        ctx.font = `600 ${titlePx}px sans-serif`;
        ctx.fillText("00:04 · BPOM", cx - cardW * 0.42, cy + titlePx * 0.22);

        ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.font = `500 ${subPx}px sans-serif`;
        ctx.fillText(
          `Tingkat Ketelitian: ${Math.round(st.distortionAmount)}%`,
          cx - cardW * 0.42,
          cy + titlePx * 0.22 + subPx * 2.1
        );

        const scanY = cy - cardH * 0.38 + ((Math.sin(t * 1.6) + 1) * 0.5) * cardH * 0.76;
        ctx.fillStyle = mode === "off" ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.88)";
        ctx.fillRect(cx - cardW * 0.44, scanY, cardW * 0.88, 1.5 * dpr);

        ctx.restore();
      }

      /* --------------------------------------------------------------------
         4. DEVICES AMBIENT RADIAL RINGS (Scroll-only - zero idle rAF loop!)
         -------------------------------------------------------------------- */
      if (p >= 0.846 && p <= 0.92) {
        const local = (p - 0.846) / 0.074;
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

      if (!prefersReduced && !document.hidden && isInView && isCanvasContinuous(p)) {
        raf = requestAnimationFrame(render);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && isInView && isCanvasActive(stateRef.current.progress)) {
        wake();
      }
    };

    wake();
    window.addEventListener("afiliops:canvas-wake", wake);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      window.clearTimeout(imgTimer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("afiliops:canvas-wake", wake);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stateRef]);

  return <canvas ref={canvasRef} className="story-scene" aria-hidden="true" />;
}

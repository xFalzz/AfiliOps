"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DASHBOARD_LOGIN_URL } from "@/lib/config";
import { PHASE_A_SCENARIO } from "@/lib/landing-data";
import { AfiliOpsMark } from "./PremotioPrimitives";

type LaunchState = "idle" | "arming" | "opened" | "blocked";

const PREVIEW_TILES = [
  { label: "Dasbor Owner", sub: "Mode Gelap", img: "/media/dash-owner-dark.webp" },
  { label: "Dasbor Brand", sub: "Mode Terang", img: "/media/dash-owner.webp" },
  { label: "Kreator Hub", sub: "Banyak Sosmed", img: "/media/dash-kreator.webp" },
  { label: "Rekap Komisi", sub: "Hitung Pasti", img: "/media/dash-payouts.webp" },
  { label: "Cek Video", sub: "Skor 55/100", img: "/media/dash-video.webp" },
  { label: "Panduan Klip", sub: "Tanpa Rekam Ulang", img: "/media/be-local-engine.webp" },
] as const;

const FILMSTRIP_SHOTS = [
  "/media/dash-owner-dark.webp",
  "/media/dash-video.webp",
  "/media/dash-kreator.webp",
  "/media/dash-payouts.webp",
  "/media/be-local-engine.webp",
  "/media/dash-owner.webp",
  "/media/dash-approvals.webp",
  "/media/dash-owner-dark.webp",
] as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Exact 1:1 Premotio Post-Footer Scroll-Curtain Handoff (Desktop / Laptop only):
 * - Completely hidden (visibility: hidden, z-index: 1) behind .app-footer (z-index: 2)
 *   until the user scrolls past the bottom edge of the black footer.
 * - As the black footer lifts up, the scaled AfiliOps workspace preview peeks smoothly
 *   from underneath and zooms forward while the floating bottom progress capsule fills.
 * - Reaching the very bottom automatically opens the AfiliOps Dashboard in a new tab,
 *   with a clean fallback CTA if the browser blocks scroll-triggered popups.
 */
export function PremotioHandoffPortal() {
  const spacerRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLAnchorElement | null>(null);
  const capsuleRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLSpanElement | null>(null);

  const [isRevealed, setIsRevealed] = useState(false);
  const [launchState, setLaunchState] = useState<LaunchState>("idle");

  const revealedRef = useRef(false);
  const launchedRef = useRef(false);
  const progressRef = useRef(0);
  const armTimerRef = useRef<number | null>(null);

  const openDashboardTab = useCallback(() => {
    if (launchedRef.current) return;
    launchedRef.current = true;
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    if (fillRef.current) {
      fillRef.current.style.transform = "scaleX(1)";
    }

    const popup = window.open(DASHBOARD_LOGIN_URL, "_blank");
    if (popup) {
      try {
        popup.opener = null;
      } catch {
        // Cross-origin opener hardening best-effort
      }
      setLaunchState("opened");
    } else {
      setLaunchState("blocked");
    }
  }, []);

  useEffect(() => {
    const spacer = spacerRef.current;
    const layer = layerRef.current;
    if (!spacer || !layer) return;

    const mqMobile = window.matchMedia("(max-width: 768px)");
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let listening = false;
    let raf = 0;

    const cancelArm = () => {
      if (armTimerRef.current !== null) {
        window.clearTimeout(armTimerRef.current);
        armTimerRef.current = null;
      }
    };

    const hideLayer = () => {
      cancelArm();
      progressRef.current = 0;
      layer.style.visibility = "hidden";
      layer.style.opacity = "0";
      document.body.classList.remove("handoff-active");
      if (revealedRef.current) {
        revealedRef.current = false;
        setIsRevealed(false);
      }
      if (launchedRef.current) {
        launchedRef.current = false;
        setLaunchState("idle");
      }
    };

    const measure = () => {
      raf = 0;
      if (mqMobile.matches || spacer.offsetParent === null) {
        hideLayer();
        return;
      }

      const rect = spacer.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const vw = window.innerWidth || 1440;
      const revealedPx = vh - rect.top;

      if (revealedPx <= 1) {
        hideLayer();
        return;
      }

      const handoffH = Math.max(1, rect.height);
      const docBottomGap =
        document.documentElement.scrollHeight - (window.scrollY + vh);
      const rawP = clamp01(revealedPx / handoffH);
      const atBottom = rawP >= 0.985 || docBottomGap <= 3;
      const p = atBottom ? 1 : rawP;
      progressRef.current = p;

      layer.style.visibility = "visible";
      layer.style.opacity = "1";
      document.body.classList.toggle("handoff-active", p >= 0.72);
      if (!revealedRef.current) {
        revealedRef.current = true;
        setIsRevealed(true);
      }

      // Exact Premotio screen zoom curve:
      // Peeks at ~0.59x centered neatly below the black footer curtain, then
      // zooms cleanly toward full-bleed as the user approaches bottom scroll.
      const reduced = mqReduced.matches;
      const zoomEase = Math.pow(p, 2.05);
      const scale = reduced ? 0.72 : 0.59 + zoomEase * 0.37;
      const tx = (vw * (1 - scale)) / 2;
      const ty = reduced
        ? (vh * (1 - scale)) * 0.45
        : vh * (0.145 * (1 - zoomEase) + 0.02 * zoomEase);
      const cornerPx = (20 * (1 - zoomEase * 0.45)) / scale;

      if (screenRef.current) {
        screenRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        screenRef.current.style.setProperty("--scale", scale.toFixed(4));
        screenRef.current.style.setProperty("--corner", `${cornerPx.toFixed(2)}px`);
      }

      if (capsuleRef.current) {
        const capIn = clamp01(p / 0.14);
        const capY = (1 - capIn) * 22;
        capsuleRef.current.style.opacity = capIn.toFixed(3);
        capsuleRef.current.style.transform = `translate3d(-50%, ${capY.toFixed(1)}px, 0)`;
      }

      if (fillRef.current && !launchedRef.current) {
        const barRatio = atBottom ? 1 : p * 0.92;
        fillRef.current.style.transform = `scaleX(${barRatio.toFixed(3)})`;
      }

      // Reset latch when user scrolls meaningfully back up so re-scrolling works again
      if (p < 0.65) {
        cancelArm();
        if (launchedRef.current) {
          launchedRef.current = false;
          setLaunchState("idle");
        } else {
          setLaunchState((prev) => (prev === "arming" ? "idle" : prev));
        }
        return;
      }

      if (atBottom && !launchedRef.current && armTimerRef.current === null) {
        setLaunchState("arming");
        armTimerRef.current = window.setTimeout(() => {
          armTimerRef.current = null;
          if (progressRef.current >= 0.96 && !launchedRef.current) {
            openDashboardTab();
          }
        }, 320);
      } else if (!atBottom && armTimerRef.current !== null) {
        cancelArm();
        setLaunchState((prev) => (prev === "arming" ? "idle" : prev));
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        progressRef.current >= 0.96 &&
        !launchedRef.current &&
        (e.key === "ArrowDown" || e.key === "PageDown" || e.key === "End" || e.key === " ")
      ) {
        openDashboardTab();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const near = Boolean(entries[0]?.isIntersecting) && !mqMobile.matches;
        if (near && !listening) {
          listening = true;
          measure();
          window.addEventListener("scroll", onScroll, { passive: true });
          window.addEventListener("resize", onScroll, { passive: true });
          window.addEventListener("keydown", onKeyDown);
        } else if (!near && listening) {
          listening = false;
          cancelAnimationFrame(raf);
          raf = 0;
          window.removeEventListener("scroll", onScroll);
          window.removeEventListener("resize", onScroll);
          window.removeEventListener("keydown", onKeyDown);
          hideLayer();
        }
      },
      { rootMargin: "240px 0px" }
    );
    io.observe(spacer);

    const onMediaChange = () => {
      if (mqMobile.matches) {
        hideLayer();
      } else if (listening) {
        measure();
      }
    };
    mqMobile.addEventListener("change", onMediaChange);

    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      cancelArm();
      document.body.classList.remove("handoff-active");
      mqMobile.removeEventListener("change", onMediaChange);
      if (listening) {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
        window.removeEventListener("keydown", onKeyDown);
      }
    };
  }, [openDashboardTab]);

  return (
    <>
      {/* Transparent scroll runway below .app-footer (desktop/laptop only) */}
      <div ref={spacerRef} id="handoff-portal" className="handoff" aria-hidden="true" />

      {/* Fixed preview layer tucked behind .app-footer (z-index: 1 vs footer z-index: 2) */}
      <div
        ref={layerRef}
        className="handoff-layer"
        aria-hidden={!isRevealed}
      >
        <a
          ref={screenRef}
          className="handoff-layer__screen"
          href={DASHBOARD_LOGIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={isRevealed ? 0 : -1}
          aria-label="Buka Dasbor AfiliOps di tab baru"
          onClick={() => {
            launchedRef.current = true;
            setLaunchState("opened");
          }}
        >
          <div className="handoff-preview" aria-hidden="true">
            {/* Dark Studio Top Bar */}
            <div className="handoff-preview__topbar">
              <div className="handoff-preview__brand">
                <AfiliOpsMark size={22} />
                <strong>AfiliOps</strong>
                <span className="handoff-preview__crumb">
                  / {PHASE_A_SCENARIO.campaignName}
                </span>
              </div>
              <div className="handoff-preview__tabs">
                <span className="is-active">Dasbor Brand</span>
                <span>Cek Video</span>
                <span>Hitung Komisi</span>
              </div>
              <span className="handoff-preview__open-chip">Buka Dasbor &rarr;</span>
            </div>

            {/* 3-Column Dark Workspace Silhouette (Exact Premotio Studio Proportions) */}
            <div className="handoff-preview__body">
              {/* Left Rail: 2-Column Visual Preset Grid */}
              <div className="handoff-preview__left">
                <div className="handoff-preview__section-head">
                  <span>MODUL UTAMA</span>
                  <span>6 TAMPILAN</span>
                </div>
                <div className="handoff-preview__grid">
                  {PREVIEW_TILES.map((tile) => (
                    <div key={tile.label} className="handoff-preview__tile">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={tile.img}
                        alt=""
                        width={200}
                        height={125}
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="handoff-preview__tile-meta">
                        <strong>{tile.label}</strong>
                        <span>{tile.sub}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Center Stage: Live Dark Monitor + 15s Filmstrip Timeline */}
              <div className="handoff-preview__center">
                <div className="handoff-preview__stage">
                  <div className="handoff-preview__stage-top">
                    <span className="mono">
                      {PHASE_A_SCENARIO.creatorHandle} · {PHASE_A_SCENARIO.fileName}
                    </span>
                    <span className="handoff-preview__badge">Skor Kepatuhan · 92/100</span>
                  </div>
                  <div className="handoff-preview__shot">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/media/dash-owner-dark.webp"
                      alt=""
                      width={800}
                      height={500}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                </div>

                <div className="handoff-preview__timeline">
                  <div className="handoff-preview__transport">
                    <span className="handoff-preview__play">&#9654;</span>
                    <span className="mono">0:04.00 / 0:15.00</span>
                    <span className="handoff-preview__chip-blue">00:04 · Perlu Revisi</span>
                    <span className="handoff-preview__chip-muted">00:11 · Penafian</span>
                  </div>
                  <div className="handoff-preview__strip">
                    {FILMSTRIP_SHOTS.map((src, idx) => (
                      <div
                        key={`${src}-${idx}`}
                        className={`handoff-preview__frame ${idx === 1 ? "is-marked" : ""}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt=""
                          width={120}
                          height={75}
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Inspector: Controls & Clean IDR Payout */}
              <div className="handoff-preview__right">
                <div className="handoff-preview__prop-group">
                  <span className="handoff-preview__prop-title">ATURAN BRAND</span>
                  <div className="handoff-preview__prop-row">
                    <span>Preset Aktif</span>
                    <strong>Skincare BPOM</strong>
                  </div>
                  <div className="handoff-preview__prop-row">
                    <span>Isolasi Data</span>
                    <strong>Terkunci per Brand</strong>
                  </div>
                </div>

                <div className="handoff-preview__prop-group">
                  <span className="handoff-preview__prop-title">PERSETUJUAN OWNER</span>
                  <div className="handoff-preview__prop-row">
                    <span>Status Antrean</span>
                    <strong className="is-blue">Menunggu Izin</strong>
                  </div>
                  <div className="handoff-preview__prop-row">
                    <span>Komisi Bersih</span>
                    <strong className="mono">Rp 2.030.000</strong>
                  </div>
                  <div className="handoff-preview__prop-row">
                    <span>Selisih Dicegah</span>
                    <strong className="mono">Rp 2.450.000</strong>
                  </div>
                </div>

                <div className="handoff-preview__cta-preview">
                  Setujui &amp; Kirim Revisi
                </div>
              </div>
            </div>
          </div>
        </a>

        {/* Exact Premotio Floating Bottom Capsule ("Membuka AfiliOps [====---]") */}
        <div
          ref={capsuleRef}
          className={`handoff-layer__capsule ${launchState === "opened" || launchState === "blocked" ? "is-actionable" : ""}`}
          role="status"
          aria-live="polite"
        >
          {launchState === "idle" || launchState === "arming" ? (
            <>
              <span className="handoff-layer__label">
                {launchState === "arming" ? "Membuka AfiliOps di tab baru" : "Membuka AfiliOps"}
              </span>
              <span className="handoff-layer__track" aria-hidden="true">
                <span ref={fillRef} className="handoff-layer__fill" />
              </span>
            </>
          ) : launchState === "opened" ? (
            <>
              <span className="handoff-layer__label">AfiliOps dibuka di tab baru</span>
              <a
                href={DASHBOARD_LOGIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="handoff-layer__cta"
              >
                Buka lagi &rarr;
              </a>
            </>
          ) : (
            <>
              <span className="handoff-layer__label">Siap buka Dasbor AfiliOps</span>
              <a
                href={DASHBOARD_LOGIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="handoff-layer__cta"
                onClick={() => setLaunchState("opened")}
              >
                Buka tab baru &rarr;
              </a>
            </>
          )}
        </div>
      </div>
    </>
  );
}

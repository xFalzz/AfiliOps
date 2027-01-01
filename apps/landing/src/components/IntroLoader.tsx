"use client";

import { useEffect, useState } from "react";
import { LogoCarouselCanvas } from "./PremotioPrimitives";

/**
 * Exact Premotio opening splash loader (.app-loader):
 * Centered 4rem animated mark + rolling tabular count 00 -> 100, then flies out cleanly.
 */
export function IntroLoader() {
  const [count, setCount] = useState(0);
  const [phase, setPhase] = useState<"loading" | "flying" | "done">("loading");

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = 560;
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      if (prefersReduced) {
        setPhase("done");
        return;
      }
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setCount(Math.round(eased * 100));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setPhase("flying");
        window.setTimeout(() => setPhase("done"), 360);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (phase === "done") return null;

  return (
    <div
      className={`app-loader ${phase === "flying" ? "is-flying is-fading" : ""}`}
      aria-hidden="true"
    >
      <div className="app-loader__ground" />
      <div className="app-loader__mark">
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "22%",
            background: "#ffffff",
            boxShadow: "0 8px 24px rgba(29,29,31,0.12)",
            overflow: "hidden",
          }}
        >
          <LogoCarouselCanvas />
        </div>
      </div>
      <div className="app-loader__count">
        <span>{String(count).padStart(2, "0")}</span>
      </div>
    </div>
  );
}

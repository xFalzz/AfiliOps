"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ElasticButton } from "./PremotioPrimitives";

const CONSENT_KEY = "afiliops_local_pref_ack";

/**
 * Exact Premotio floating pill (.app-consent) with expandable preferences card
 * and clip-path sliding .app-toggle switches. Honest to AfiliOps privacy policy:
 * zero third-party ad cookies, strictly local UI preferences & simulator state.
 */
export function ConsentPill() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [smoothMotion, setSmoothMotion] = useState(true);
  const [localDraftSave, setLocalDraftSave] = useState(true);

  useEffect(() => {
    const syncConsentState = () => {
      try {
        const saved = localStorage.getItem(CONSENT_KEY);
        if (!saved) {
          setDismissed(false);
        }
      } catch {
        setDismissed(false);
      }
      if (window.scrollY > 420) {
        setVisible(true);
      }
    };

    const onScroll = () => {
      if (window.scrollY > 420) {
        setVisible(true);
      }
    };

    const onOpenPanel = () => {
      setDismissed(false);
      setVisible(true);
      setPanelOpen(true);
    };

    const initRaf = requestAnimationFrame(syncConsentState);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("afiliops:open-preferences", onOpenPanel);
    return () => {
      cancelAnimationFrame(initRaf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("afiliops:open-preferences", onOpenPanel);
    };
  }, []);

  const persistChoice = (mode: "accept" | "reject" | "custom") => {
    try {
      localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({ mode, smoothMotion, localDraftSave, ts: Date.now() })
      );
    } catch {
      // ignore storage errors
    }
    setPanelOpen(false);
    setDismissed(true);
  };

  if (dismissed || !visible) return null;

  return (
    <aside className="app-consent" aria-label="Preferensi lokal browser">
      {panelOpen ? (
        <div className="app-consent__panel" role="dialog" aria-label="Pengaturan preferensi lokal">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
            <strong style={{ fontSize: "1.02rem", fontWeight: 600 }}>Pengaturan Tampilan AfiliOps</strong>
            <button
              type="button"
              className="app-consent__link"
              onClick={() => setPanelOpen(false)}
            >
              Tutup
            </button>
          </div>
          <p className="muted" style={{ fontSize: "0.86rem", lineHeight: 1.45 }}>
            Halaman ini tidak memasang iklan atau pelacak pihak ketiga. Seluruh simulasi berjalan
            langsung di perangkat Anda.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
              <div>
                <div style={{ fontWeight: 500, fontSize: "0.9rem" }}>Simpan Hasil Uji Sementara</div>
                <div className="muted" style={{ fontSize: "0.78rem" }}>
                  Menyimpan simulasi cek video dan hitungan komisi selama Anda membuka halaman ini.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={localDraftSave}
                aria-label="Aktifkan penyimpanan hasil uji sementara"
                className={`app-toggle ${localDraftSave ? "is-on" : ""}`}
                onClick={() => setLocalDraftSave((v) => !v)}
              >
                <span className="app-toggle__fill" />
                <span className="app-toggle__knob" />
              </button>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
              <div>
                <div style={{ fontWeight: 500, fontSize: "0.9rem" }}>Animasi Halaman Halus</div>
                <div className="muted" style={{ fontSize: "0.78rem" }}>
                  Menyesuaikan otomatis dengan pengaturan gerak nyaman di ponsel atau komputer Anda.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={smoothMotion}
                aria-label="Aktifkan animasi panggung kinetik"
                className={`app-toggle ${smoothMotion ? "is-on" : ""}`}
                onClick={() => setSmoothMotion((v) => !v)}
              >
                <span className="app-toggle__fill" />
                <span className="app-toggle__knob" />
              </button>
            </div>
          </div>

          <hr className="app-menu__rule" />

          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <ElasticButton
              label="Simpan pilihan"
              variant="primary"
              size="s"
              plain
              onClick={() => persistChoice("custom")}
            />
            <Link href="/privasi" className="app-consent__link" style={{ marginLeft: "auto" }}>
              Kebijakan Privasi
            </Link>
          </div>
        </div>
      ) : (
        <div className="app-consent__bar">
          <span className="app-consent__message">Simpan tampilan?</span>
          <div className="app-consent__choice">
            <button
              type="button"
              className="app-consent__link"
              onClick={() => setPanelOpen(true)}
            >
              Atur
            </button>
            <div className="app-consent__buttons">
              <ElasticButton
                label="Tolak"
                variant="primary"
                size="s"
                plain
                onClick={() => persistChoice("reject")}
              />
              <ElasticButton
                label="Terima"
                variant="primary"
                size="s"
                plain
                onClick={() => persistChoice("accept")}
              />
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

"use client";

import { useRef, useState } from "react";
import { DASHBOARD_LOGIN_URL, DASHBOARD_REGISTER_URL } from "@/lib/config";
import { ROLE_PORTALS, UMKM_RULEBOOKS } from "@/lib/landing-data";

function getNextTabIndex(key: string, currentIndex: number, length: number): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (currentIndex + 1) % length;
    case "ArrowLeft":
    case "ArrowUp":
      return (currentIndex - 1 + length) % length;
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return null;
  }
}

export function PortalShowcase() {
  const [selectedId, setSelectedId] = useState(ROLE_PORTALS[0].id);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const currentPortal =
    ROLE_PORTALS.find((portal) => portal.id === selectedId) ?? ROLE_PORTALS[0];
  const ctaHref =
    currentPortal.ctaTarget === "register" ? DASHBOARD_REGISTER_URL : DASHBOARD_LOGIN_URL;

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    const nextIndex = getNextTabIndex(event.key, currentIndex, ROLE_PORTALS.length);
    if (nextIndex === null) return;
    event.preventDefault();
    setSelectedId(ROLE_PORTALS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div className="portal-layout">
      <div
        className="portal-nav"
        role="tablist"
        aria-label="Pilih peran portal AfiliOps"
      >
        {ROLE_PORTALS.map((portal, index) => {
          const isSelected = portal.id === selectedId;
          return (
            <button
              key={portal.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`portal-tab-${portal.id}`}
              tabIndex={isSelected ? 0 : -1}
              aria-selected={isSelected}
              aria-controls={`portal-panel-${portal.id}`}
              className="portal-tab"
              onClick={() => setSelectedId(portal.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span className="portal-tab-title">{portal.title}</span>
              <span className="portal-tab-route">{portal.route}</span>
            </button>
          );
        })}
      </div>

      <div
        id={`portal-panel-${currentPortal.id}`}
        role="tabpanel"
        aria-labelledby={`portal-tab-${currentPortal.id}`}
        className="portal-detail"
      >
        <div className="focal-row">
          <div>
            <span className="section-kicker">{currentPortal.audience}</span>
            <h3 style={{ fontSize: "1.6rem", marginTop: 4 }}>{currentPortal.title}</h3>
          </div>
          <span className="status-chip status-neutral mono">{currentPortal.route}</span>
        </div>

        <p className="muted" style={{ maxWidth: "62ch", fontSize: "1rem" }}>
          {currentPortal.summary}
        </p>

        <ul className="check-list">
          {currentPortal.capabilities.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <div className="action-stack" style={{ paddingTop: 6 }}>
          <a
            href={ctaHref}
            className="btn btn-obsidian"
            data-cta={`portal-${currentPortal.id}-${currentPortal.ctaTarget}`}
          >
            {currentPortal.ctaLabel}
          </a>
          <a
            href={DASHBOARD_LOGIN_URL}
            className="btn"
            data-cta={`portal-${currentPortal.id}-login`}
          >
Sudah Punya Akun? Masuk
          </a>
        </div>
      </div>
    </div>
  );
}

export function RulebookInspector() {
  const [selectedRuleId, setSelectedRuleId] = useState(UMKM_RULEBOOKS[0].id);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const currentRule =
    UMKM_RULEBOOKS.find((rule) => rule.id === selectedRuleId) ?? UMKM_RULEBOOKS[0];

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    const nextIndex = getNextTabIndex(event.key, currentIndex, UMKM_RULEBOOKS.length);
    if (nextIndex === null) return;
    event.preventDefault();
    setSelectedRuleId(UMKM_RULEBOOKS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div className="rulebook-box">
      <div className="focal-row">
        <div>
          <h3 style={{ fontSize: "1.25rem" }}>3 Preset Rulebook UMKM Siap Pakai</h3>
          <p className="muted" style={{ fontSize: "0.9rem", marginTop: 4 }}>
            Contoh klaim yang ditandai otomatis dan saran kalimat pengganti aman sesuai niche.
          </p>
        </div>

        <div
          className="tablist-pills"
          role="tablist"
          aria-label="Pilih preset rulebook UMKM"
        >
          {UMKM_RULEBOOKS.map((rule, index) => {
            const isSelected = rule.id === selectedRuleId;
            return (
              <button
                key={rule.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`rule-tab-${rule.id}`}
                tabIndex={isSelected ? 0 : -1}
                aria-selected={isSelected}
                aria-controls={`rule-panel-${rule.id}`}
                className="tab-pill"
                onClick={() => setSelectedRuleId(rule.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {rule.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        id={`rule-panel-${currentRule.id}`}
        role="tabpanel"
        aria-labelledby={`rule-tab-${currentRule.id}`}
        style={{ display: "flex", flexDirection: "column", gap: 14 }}
      >
        <div className="focal-row">
          <span className="status-chip status-neutral">{currentRule.focus}</span>
          <span className="mono muted" style={{ fontSize: "0.82rem" }}>
            Kode aturan: {currentRule.ruleCode}
          </span>
        </div>

        <div className="rulebook-compare">
          <div className="quote-callout">
            <div style={{ fontSize: "0.78rem", marginBottom: 4 }}>Contoh klaim ditandai:</div>
            &ldquo;{currentRule.blockedPhrase}&rdquo;
          </div>
          <div className="safe-callout">
            <div style={{ fontSize: "0.78rem", fontWeight: 700, marginBottom: 4 }}>
              Saran kalimat pengganti aman:
            </div>
            &ldquo;{currentRule.safeReplacement}&rdquo;
          </div>
        </div>

        <p className="muted" style={{ fontSize: "0.88rem" }}>
          <strong>Alasan evaluasi:</strong> {currentRule.reason}
        </p>
      </div>
    </div>
  );
}

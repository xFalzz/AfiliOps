"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  getGuideCatalog,
  resolveFeatureGuide,
  type GuideRoleKey,
} from "@/lib/guides";

interface HelpGuideTriggerProps {
  readonly role: GuideRoleKey;
  readonly featureId?: string;
  readonly label?: string;
  readonly variant?: "topbar" | "inline";
}

export function HelpGuideTrigger({
  role,
  featureId,
  label,
  variant = "inline",
}: HelpGuideTriggerProps) {
  const [open, setOpen] = useState(false);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | undefined>(featureId);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();

  const catalog = getGuideCatalog(role);
  const activeGuide = resolveFeatureGuide(
    role,
    open ? (selectedFeatureId ?? featureId) : featureId,
  );
  const hasMultipleTopics = catalog.items.length > 1;

  function handleOpen() {
    setSelectedFeatureId(featureId);
    setOpen(true);
  }

  function handleClose() {
    setOpen(false);
  }

  // Open/close native <dialog> and lock background page scrolling completely while open
  useEffect(() => {
    const dlg = dialogRef.current;
    const triggerEl = triggerRef.current;
    if (!dlg) return;

    if (!open) {
      if (dlg.open) dlg.close();
      return;
    }

    const scrollY = window.scrollY;
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const scrollbarGap = Math.max(0, window.innerWidth - htmlEl.clientWidth);

    const prevHtmlOverflow = htmlEl.style.overflow;
    const prevHtmlOverscroll = htmlEl.style.overscrollBehavior;
    const prevBodyOverflow = bodyEl.style.overflow;
    const prevBodyPosition = bodyEl.style.position;
    const prevBodyTop = bodyEl.style.top;
    const prevBodyLeft = bodyEl.style.left;
    const prevBodyRight = bodyEl.style.right;
    const prevBodyPaddingRight = bodyEl.style.paddingRight;
    const prevBodyOverscroll = bodyEl.style.overscrollBehavior;

    htmlEl.style.overflow = "hidden";
    htmlEl.style.overscrollBehavior = "none";
    bodyEl.style.overflow = "hidden";
    bodyEl.style.overscrollBehavior = "none";
    bodyEl.style.position = "fixed";
    bodyEl.style.top = `-${scrollY}px`;
    bodyEl.style.left = "0";
    bodyEl.style.right = "0";
    if (scrollbarGap > 0) {
      bodyEl.style.paddingRight = `${scrollbarGap}px`;
    }

    if (!dlg.open) {
      dlg.showModal();
    }

    return () => {
      if (dlg.open) dlg.close();
      htmlEl.style.overflow = prevHtmlOverflow;
      htmlEl.style.overscrollBehavior = prevHtmlOverscroll;
      bodyEl.style.overflow = prevBodyOverflow;
      bodyEl.style.position = prevBodyPosition;
      bodyEl.style.top = prevBodyTop;
      bodyEl.style.left = prevBodyLeft;
      bodyEl.style.right = prevBodyRight;
      bodyEl.style.paddingRight = prevBodyPaddingRight;
      bodyEl.style.overscrollBehavior = prevBodyOverscroll;
      window.scrollTo({ top: scrollY, behavior: "instant" as ScrollBehavior });
      triggerEl?.focus();
    };
  }, [open]);

  const accessibleLabel =
    label ?? `Buka panduan cara penggunaan ${activeGuide.shortLabel} (${catalog.roleLabel})`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`help-trigger-btn ${variant === "topbar" ? "is-topbar" : "is-inline"}`}
        onClick={handleOpen}
        aria-label={accessibleLabel}
        title={accessibleLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M9.1 9a3 3 0 0 1 5.83 1c0 2-3 2.5-3 4"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="17.5" r="1.25" fill="currentColor" />
        </svg>
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          className={`guide-dialog ${hasMultipleTopics ? "has-rail" : "is-single"}`}
          aria-labelledby={titleId}
          onCancel={(e) => {
            e.preventDefault();
            handleClose();
          }}
          onClick={(e) => {
            if (e.target === dialogRef.current) {
              handleClose();
            }
          }}
        >
        <div className="guide-dialog-header">
          <div className="stack-xs" style={{ minInlineSize: 0 }}>
            <div className="row-wrap">
              <span className={`status-chip ${catalog.roleBadgeClass}`}>
                Panduan {catalog.roleLabel}
              </span>
              <span className="status-chip">{activeGuide.shortLabel}</span>
            </div>
            <h2 id={titleId} className="guide-dialog-title">
              {activeGuide.title}
            </h2>
            <p className="text-xs muted">{activeGuide.summary}</p>
          </div>

          <button
            type="button"
            className="guide-close-btn"
            onClick={handleClose}
            aria-label="Tutup panduan"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M18 6L6 18M6 6L18 18"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className={`guide-dialog-layout ${hasMultipleTopics ? "has-rail" : ""}`}>
          {hasMultipleTopics && (
            <aside className="guide-topic-rail" aria-label="Daftar panduan fitur">
              <div className="guide-feature-switcher" role="tablist" aria-label="Pilih panduan fitur">
                {catalog.items.map((item) => {
                  const isSelected = item.id === activeGuide.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      className={`guide-tab-pill ${isSelected ? "is-active" : ""}`}
                      onClick={() => setSelectedFeatureId(item.id)}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          <div className="guide-dialog-body">
            <div className="stack-xs">
              <h3 className="guide-section-heading">Langkah Penggunaan</h3>
              <ol
                className={`guide-step-list ${
                  activeGuide.steps.length <= 2 ? "is-few" : ""
                }`}
              >
                {activeGuide.steps.map((step, index) => (
                  <li key={step.title} className="guide-step-card">
                    <span className="guide-step-num" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div className="stack-xs" style={{ minInlineSize: 0 }}>
                      <strong className="text-sm">{step.title}</strong>
                      <p className="text-xs muted">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="guide-bottom-grid">
              {activeGuide.tips.length > 0 && (
                <div className="guide-tips-box stack-xs">
                  <h3 className="guide-section-heading">Tips &amp; Hal Penting</h3>
                  <ul className="guide-tip-list">
                    {activeGuide.tips.map((tip) => (
                      <li key={tip} className="text-xs">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="guide-scope-box stack-xs">
                <strong className="text-xs">Hak Akses {catalog.roleLabel}</strong>
                <p className="text-xs muted">{activeGuide.roleScopeNote}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="guide-dialog-footer">
          <span className="text-xs muted">Tekan Esc atau klik di luar jendela untuk menutup</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleClose}>
            Mengerti, Tutup Panduan
          </button>
        </div>
        </dialog>
      )}
    </>
  );
}

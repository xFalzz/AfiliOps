"use client";

import { useState } from "react";
import { PRODUCT_FAQS } from "@/lib/landing-data";

export function FaqAccordion() {
  const [openId, setOpenId] = useState<string | null>(PRODUCT_FAQS[0].id);

  return (
    <div className="faq-list">
      {PRODUCT_FAQS.map((item) => {
        const isOpen = openId === item.id;
        const panelId = `${item.id}-panel`;
        return (
          <div key={item.id} className="faq-item">
            <button
              type="button"
              className="faq-trigger"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpenId(isOpen ? null : item.id)}
            >
              <span>{item.question}</span>
              <span className="faq-icon" aria-hidden="true">
                {isOpen ? "-" : "+"}
              </span>
            </button>
            <div id={panelId} className="faq-panel" hidden={!isOpen}>
              <p>{item.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

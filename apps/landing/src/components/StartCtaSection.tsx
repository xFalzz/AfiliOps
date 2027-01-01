"use client";

import { DASHBOARD_REGISTER_URL } from "@/lib/config";
import { ElasticButton } from "./PremotioPrimitives";

export function StartCtaSection() {
  return (
    <section id="contact" className="start" aria-labelledby="start-title">
      <div className="start__content">
        <div className="start__words">
          <h2 id="start-title" className="start__title">
            <span>
              Unggah draf Anda. Lihat hasilnya{" "}
              <span className="start__bracket">
                <span>
                  langsung <span aria-hidden="true">(</span>
                </span>
                <span className="start__marquee">
                  <span className="start__marquee-size" data-word="patuh" aria-hidden="true" />
                  <span className="start__marquee-track">
                    <span className="start__marquee-word">aman</span>
                    <span className="start__marquee-word">patuh</span>
                    <span className="start__marquee-word">teruji</span>
                    <span className="start__marquee-word" aria-hidden="true">aman</span>
                  </span>
                </span>
                <span aria-hidden="true">)</span>
              </span>
            </span>
          </h2>
          <p className="start__text">
            Tanpa daftar. Tanpa pasang alat tambahan. Langsung uji di browser.
          </p>
        </div>

        <div className="start__actions">
          <ElasticButton
            label="Mulai sekarang"
            href={DASHBOARD_REGISTER_URL}
            variant="primary"
            size="l"
            dataCta="start-register"
          />
          <ElasticButton
            label="Buka simulator"
            href="#simulator"
            variant="secondary"
            size="l"
            className="start-simulator-btn"
            dataCta="start-simulator"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("simulator")?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        </div>
      </div>
    </section>
  );
}

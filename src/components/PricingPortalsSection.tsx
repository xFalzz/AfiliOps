"use client";

import Link from "next/link";
import { useState } from "react";
import { buildDashboardRegisterUrl, DASHBOARD_LOGIN_URL } from "@/lib/config";
import { ROLE_PORTALS } from "@/lib/landing-data";
import { ClippedSwitch, ElasticButton, RollingFigure, type SwitchOption } from "./PremotioPrimitives";

const MODE_OPTIONS: readonly SwitchOption[] = [
  { id: "single", label: "Satu Brand" },
  { id: "multi", label: "Banyak Brand", badge: "Terpisah Aman" },
];

export function PricingPortalsSection() {
  const [mode, setMode] = useState("single");
  const isMulti = mode === "multi";

  const kreator = ROLE_PORTALS.find((p) => p.id === "kreator") ?? ROLE_PORTALS[2];
  const admin = ROLE_PORTALS.find((p) => p.id === "admin") ?? ROLE_PORTALS[1];
  const owner = ROLE_PORTALS.find((p) => p.id === "owner") ?? ROLE_PORTALS[0];

  return (
    <section id="pricing" className="pricing" aria-labelledby="pricing-title">
      <div className="pricing__header">
        <div className="pricing__heading">
          <h2 id="pricing-title" className="pricing__title">
            Coba seluruh simulator sebelum kami minta email Anda
          </h2>
          <p className="pricing__lead">
            Tanpa kartu kredit. Uji pemeriksaan video dan hitungan komisi dulu, pilih peran Anda belakangan.
          </p>
        </div>

        <ClippedSwitch
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          ariaLabel="Mode jumlah brand yang dikelola"
        />
      </div>

      <ul className="pricing__plans">
        {/* Card 1: Kreator & Afiliator */}
        <li className="pricing__plan">
          <div className="pricing__body">
            <div className="pricing__top">
              <span className="pricing__name">{kreator.title}</span>
              <h3 className="pricing__claim">Satu akun untuk banyak brand</h3>
            </div>

            <div className="pricing__price">
              <div className="pricing__amount">
                <RollingFigure prefix="Rp" digits="0" />
                <span className="pricing__per">/ akun kreator</span>
              </div>
              <span className="pricing__note">
                {isMulti
                  ? "Gabung banyak brand sekaligus dari satu dasbor"
                  : "Gratis dipakai tanpa perlu gonta-ganti akun"}
              </span>
            </div>

            <ul className="pricing__features">
              {kreator.capabilities.map((cap) => (
                <li key={cap} className="pricing__feature">
                  {cap}
                </li>
              ))}
            </ul>
          </div>

          <div className="pricing__action">
            <ElasticButton
              label={kreator.ctaLabel}
              href={buildDashboardRegisterUrl("creator")}
              variant="secondary"
              size="m"
              dataCta="portal-kreator"
            />
          </div>
        </li>

        {/* Card 2: Admin Operasional */}
        <li className="pricing__plan">
          <div className="pricing__body">
            <div className="pricing__top">
              <span className="pricing__name">{admin.title}</span>
              <h3 className="pricing__claim">Pemeriksaan harian lebih cepat</h3>
            </div>

            <div className="pricing__price">
              <div className="pricing__amount">
                <RollingFigure digits={isMulti ? "100" : "4"} suffix={isMulti ? "%" : ""} />
                <span className="pricing__per">
                  {isMulti ? "terpisah per brand" : "langkah ringkas"}
                </span>
              </div>
              <span className="pricing__note">
                {isMulti
                  ? "Daftar video dan laporan penjualan antar brand tidak tercampur"
                  : "Cek draf video dan unggah laporan penjualan toko"}
              </span>
            </div>

            <ul className="pricing__features">
              {admin.capabilities.map((cap) => (
                <li key={cap} className="pricing__feature">
                  {cap}
                </li>
              ))}
            </ul>
          </div>

          <div className="pricing__action">
            <ElasticButton
              label={admin.ctaLabel}
              href={DASHBOARD_LOGIN_URL}
              variant="secondary"
              size="m"
              dataCta="portal-admin"
            />
          </div>
        </li>

        {/* Card 3: Owner Brand (Featured .is-pro matching Premotio) */}
        <li className="pricing__plan is-pro">
          <div className="pricing__body">
            <div className="pricing__top">
              <span className="pricing__name">{owner.title}</span>
              <h3 className="pricing__claim">Kendali penuh atas komisi</h3>
            </div>

            <div className="pricing__price">
              <div className="pricing__amount">
                <RollingFigure digits="0" suffix="%" />
                <span className="pricing__per">selisih hitungan</span>
              </div>
              <span className="pricing__note">
                {isMulti
                  ? "Kelola banyak ruang kerja brand dengan akses tim terpisah"
                  : "Komisi dihitung pasti dan selalu menunggu persetujuan Anda"}
              </span>
            </div>

            <ul className="pricing__features">
              {owner.capabilities.map((cap) => (
                <li key={cap} className="pricing__feature">
                  {cap}
                </li>
              ))}
            </ul>
          </div>

          <div className="pricing__action">
            <ElasticButton
              label={owner.ctaLabel}
              href={buildDashboardRegisterUrl("business")}
              variant="primary"
              size="m"
              dataCta="portal-owner"
            />
          </div>
        </li>
      </ul>

      <p className="pricing__fine">
        AfiliOps memisahkan data setiap brand secara aman dan memastikan setiap keputusan revisi
        maupun pencairan dana tetap di tangan Anda. Pelajari{" "}
        <Link href="/arsitektur" className="pricing__refund">
          jaminan keamanan data
        </Link>{" "}
        atau baca{" "}
        <Link href="/privasi" className="pricing__refund">
          kebijakan privasi lengkap
        </Link>
        .
      </p>
    </section>
  );
}

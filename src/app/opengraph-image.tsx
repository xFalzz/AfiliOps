import { ImageResponse } from "next/og";

export const alt = "AfiliOps: Audit Video Kreator & Escrow Komisi Afiliasi UMKM";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#F5F5F7",
          padding: "52px 60px",
          color: "#1D1D1F",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top floating monochrome capsule */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            backgroundColor: "#FFFFFF",
            border: "1px solid rgba(29, 29, 31, 0.1)",
            borderRadius: "999px",
            padding: "14px 24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "10px",
                backgroundColor: "#2373F4",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="24" height="24" viewBox="0 0 64 64" fill="none">
                <path d="M27.2 12.5H30.6V25.5L20.2 51H11.2L27.2 12.5Z" fill="#FFFFFF" />
                <path d="M33.4 12.5H36.8L52.8 51H43.8L33.4 25.5V12.5Z" fill="#FFFFFF" />
                <circle cx="32" cy="45.2" r="5" fill="#FFFFFF" />
              </svg>
            </div>
            <span style={{ fontSize: "26px", fontWeight: 700, letterSpacing: "-0.03em" }}>
              AfiliOps
            </span>
          </div>

          <div
            style={{
              display: "flex",
              padding: "8px 18px",
              borderRadius: "999px",
              backgroundColor: "#2373F4",
              color: "#FFFFFF",
              fontSize: "16px",
              fontWeight: 600,
            }}
          >
            Cek Video &amp; Komisi Afiliasi UMKM
          </div>
        </div>

        {/* Monumental split display headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "74px",
              fontWeight: 600,
              lineHeight: 0.94,
              letterSpacing: "-0.04em",
              color: "#1D1D1F",
            }}
          >
            Audit video pra-tayang.
          </div>
          <div
            style={{
              fontSize: "74px",
              fontWeight: 600,
              lineHeight: 0.94,
              letterSpacing: "-0.04em",
              color: "#6E6E73",
            }}
          >
            Komisi bersih (tanpa selisih).
          </div>
        </div>

        {/* Bottom monochrome strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: "20px",
            borderTop: "1px solid rgba(29, 29, 31, 0.12)",
            fontSize: "18px",
            fontWeight: 600,
            color: "#6E6E73",
          }}
        >
          <span>Cek Video Per Detik · Hitung Komisi Tanpa Retur · Keputusan di Tangan Anda</span>
          <span style={{ color: "#1D1D1F" }}>Untuk UMKM Indonesia</span>
        </div>
      </div>
    ),
    { ...size }
  );
}


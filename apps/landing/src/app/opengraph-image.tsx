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
          backgroundColor: "#111714",
          padding: "56px 64px",
          color: "#edf3ef",
          fontFamily: "sans-serif",
          border: "12px solid #143326",
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "12px",
                backgroundColor: "#143326",
                border: "2px solid #276146",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="30"
                height="30"
                viewBox="0 0 32 32"
                fill="none"
              >
                <path
                  d="M6 22L12 11l4.5 6.5 3.5-4.5 5 9H6z"
                  fill="none"
                  stroke="#86f0a8"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <span
                style={{
                  fontSize: "34px",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  color: "#edf3ef",
                }}
              >
                AfiliOps
              </span>
              <span
                style={{
                  fontSize: "16px",
                  fontWeight: 600,
                  color: "#c6f3d3",
                  backgroundColor: "#143326",
                  border: "1px solid #276146",
                  borderRadius: "999px",
                  padding: "6px 14px",
                }}
              >
                Multi-Brand
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              fontSize: "16px",
              fontWeight: 600,
              color: "#86f0a8",
              backgroundColor: "#151c18",
              border: "1px solid #2a3730",
              borderRadius: "999px",
              padding: "8px 18px",
            }}
          >
            Brand UMKM Indonesia
          </div>
        </div>

        {/* Main headline block */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "24px",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              fontSize: "58px",
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: "-0.025em",
              color: "#ffffff",
            }}
          >
            Audit Video Kreator &amp; Escrow Komisi Afiliasi UMKM
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "14px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "12px 20px",
                borderRadius: "12px",
                backgroundColor: "#c6f3d3",
                color: "#0a3b27",
                fontSize: "20px",
                fontWeight: 700,
              }}
            >
              Fase A · Audit Pra-Tayang
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "12px 20px",
                borderRadius: "12px",
                backgroundColor: "#143326",
                border: "1px solid #86f0a8",
                color: "#c6f3d3",
                fontSize: "20px",
                fontWeight: 600,
              }}
            >
              Fase B · Hitung Komisi
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "12px 20px",
                borderRadius: "12px",
                backgroundColor: "#1b231f",
                border: "1px solid #2a3730",
                color: "#edf3ef",
                fontSize: "20px",
                fontWeight: 600,
              }}
            >
              Keputusan Akhir di Tangan Anda
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: "24px",
            borderTop: "2px solid #2a3730",
          }}
        >
          <span
            style={{
              fontSize: "20px",
              fontWeight: 600,
              color: "#b1c2b8",
            }}
          >
            Tech League 2026/2027 · GDGoC IPB University
          </span>
          <span
            style={{
              fontSize: "20px",
              fontWeight: 600,
              color: "#86f0a8",
            }}
          >
            Pra-tayang sampai pencairan
          </span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}

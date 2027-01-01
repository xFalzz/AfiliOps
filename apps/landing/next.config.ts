import type { NextConfig } from "next";

// Tanpa variabel ini, semua tombol Masuk dan Daftar di produksi mengarah ke localhost.
if (process.env.VERCEL_ENV === "production" && !process.env.NEXT_PUBLIC_DASHBOARD_URL?.trim()) {
  throw new Error("NEXT_PUBLIC_DASHBOARD_URL wajib diisi untuk deploy produksi.");
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  compress: true,
  async headers() {
    return [
      {
        source: "/media/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

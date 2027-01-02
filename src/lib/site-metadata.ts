const LOCAL_SITE_URL = "http://localhost:3000";
const REPOSITORY_ISSUES_URL = "https://github.com/xFalzz/AfiliOps/issues";

/**
 * Urutan: NEXT_PUBLIC_SITE_URL, lalu domain produksi yang diberikan Vercel, lalu localhost.
 * Jangan isi domain yang belum terdaftar karena dipakai untuk canonical dan sitemap.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (explicit && /^https?:\/\//.test(explicit)) return explicit;

  const netlifyUrl = process.env.URL?.trim().replace(/\/+$/, "");
  if (netlifyUrl && /^https?:\/\//.test(netlifyUrl)) return netlifyUrl;

  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercelHost ? `https://${vercelHost}` : LOCAL_SITE_URL;
}

const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "AfiliOps";
export const SITE_TITLE = "AfiliOps | Cek Video Kreator & Komisi Afiliasi UMKM";
export const SITE_DESCRIPTION =
  "Periksa draf video kreator per detik sebelum tayang, hitung komisi afiliasi tanpa pesanan retur, dan setujui sendiri setiap keputusan penting. Untuk brand UMKM Indonesia.";
export const OG_IMAGE_ALT = "AfiliOps: Cek Video Kreator & Komisi Afiliasi UMKM";

export const CONTACT_HREF = CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}` : REPOSITORY_ISSUES_URL;
export const CONTACT_LABEL = CONTACT_EMAIL || "Pusat Bantuan AfiliOps";

export const SOFTWARE_APPLICATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  description: SITE_DESCRIPTION,
  url: SITE_URL,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  inLanguage: "id-ID",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "IDR",
  },
} as const;

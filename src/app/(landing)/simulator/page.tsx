import type { Metadata } from "next";
import { ConsentPill } from "@/components/ConsentPill";
import { HandoffStudioSection } from "@/components/HandoffStudioSection";
import { Navbar } from "@/components/Navbar";
import { ScrollTickRuler } from "@/components/ScrollTickRuler";
import { SiteFooter } from "@/components/SiteFooter";
import { OG_IMAGE_ALT, SITE_NAME } from "@/lib/site-metadata";

const PAGE_TITLE = "Simulator Video & Komisi | AfiliOps";
const PAGE_DESCRIPTION =
  "Uji pemeriksaan draf video kreator per detik dan hitung komisi afiliasi dari laporan penjualan secara langsung tanpa membuat akun terlebih dahulu.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: "/simulator",
  },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: "/simulator",
    siteName: SITE_NAME,
    type: "website",
    locale: "id_ID",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: OG_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

export default function SimulatorPage() {
  return (
    <>
      <ScrollTickRuler />
      <Navbar currentPath="/simulator" />
      <main id="main-content" className="simulator-page">
        <HandoffStudioSection />
      </main>
      <SiteFooter />
      <ConsentPill />
    </>
  );
}

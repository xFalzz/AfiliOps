import dynamic from "next/dynamic";
import { ConsentPill } from "@/components/ConsentPill";
import { IntroLoader } from "@/components/IntroLoader";
import { Navbar } from "@/components/Navbar";
import { PremotioStoryCinema } from "@/components/PremotioStoryCinema";
import { PricingPortalsSection } from "@/components/PricingPortalsSection";
import { ScrollTickRuler } from "@/components/ScrollTickRuler";
import { SiteFooter } from "@/components/SiteFooter";
import { StartCtaSection } from "@/components/StartCtaSection";

const HandoffStudioSection = dynamic(() =>
  import("@/components/HandoffStudioSection").then((m) => m.HandoffStudioSection)
);

export default function LandingPage() {
  return (
    <>
      <IntroLoader />
      <ScrollTickRuler />
      <Navbar currentPath="/" />

      <main id="main-content" className="home">
        {/* 1..9: Pinned Scroll Cinema (Hero -> Library -> Categories -> Shortcut -> Customization -> Distortion -> Agents -> Devices -> Export) */}
        <PremotioStoryCinema />

        {/* 10: 3-Column Portal Tiers with Clipped Switch & Slot-Machine Rolling Figures */}
        <PricingPortalsSection />

        {/* 11: Full-Viewport Monumental Closing CTA */}
        <StartCtaSection />
      </main>

      {/* 12: Pitch-Black Monumental Wordmark Curtain Footer */}
      <SiteFooter />

      {/* 13: Premotio Handoff Interactive AfiliOps Studio Finale */}
      <HandoffStudioSection />

      {/* Floating Bottom-Left Preferences Pill */}
      <ConsentPill />
    </>
  );
}

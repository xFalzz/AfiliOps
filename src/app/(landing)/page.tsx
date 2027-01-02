import { ConsentPill } from "@/components/ConsentPill";
import { IntroLoader } from "@/components/IntroLoader";
import { Navbar } from "@/components/Navbar";
import { PremotioHandoffPortal } from "@/components/PremotioHandoffPortal";
import { PremotioStoryCinema } from "@/components/PremotioStoryCinema";
import { PricingPortalsSection } from "@/components/PricingPortalsSection";
import { ScrollTickRuler } from "@/components/ScrollTickRuler";
import { SiteFooter } from "@/components/SiteFooter";
import { StartCtaSection } from "@/components/StartCtaSection";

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
      <SiteFooter showScrollHint />

      {/* 13: Exact Premotio Hidden Post-Footer Scroll-to-Open-Tab Handoff (Desktop/Laptop only) */}
      <PremotioHandoffPortal />

      {/* Floating Bottom-Right Preferences Pill */}
      <ConsentPill />
    </>
  );
}

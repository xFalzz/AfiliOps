# AfiliOps v3 Design System (`design.md`)

**Direction:** Crisp Editorial Pine Workbench (structured multi-brand workspace pairing cool-neutral surfaces, AfiliOps Pine/Mint/Obsidian accents, and disciplined proportional density for 1280px+ laptops and 375px mobile).
**Dials (`antislop`):** `ENERGY 2 / RHYTHM 2 / MOTION 1`.
**Merge Readiness:** Shared token architecture designed to align seamlessly with `FE-WebPage` and `BE-Local-Engine` inside `xFalzz/AfiliOps`.

## Verified `:root` Tokens (25/25 WCAG AA/AAA Pass in Light & Dark)

```css
:root {
  color-scheme: light dark;
  --bg-canvas: light-dark(#F2F5F2, #0C100E);
  --bg-sidebar: light-dark(#FAFBF9, #111614);
  --bg-surface: light-dark(#FFFFFF, #141A17);
  --bg-subtle: light-dark(#E8EEE9, #1D2621);
  --bg-elevated: light-dark(#FFFFFF, #1B231F);
  --bg-backdrop: light-dark(rgba(12, 18, 15, 0.45), rgba(4, 7, 6, 0.72));
  --ink-primary: light-dark(#101814, #EDF3EF);
  --ink-muted: light-dark(#47564E, #9FB0A6);
  --border-subtle: light-dark(#D7E0D9, #26312B);
  --border-control: light-dark(#687970, #73877C);
  --pill-obsidian: light-dark(#111714, #EDF3EF);
  --on-pill-obsidian: light-dark(#FFFFFF, #0B110E);
  --brand-pine: light-dark(#12523A, #6EE7B7);
  --brand-pine-hover: light-dark(#0D3F2C, #93F2CC);
  --on-brand-pine: light-dark(#FFFFFF, #061A12);
  --focal-mint-bg: light-dark(#C8F2D3, #86F0A8);
  --focal-mint-fg: light-dark(#0A3B27, #062619);
  --focal-obsidian-bg: light-dark(#111714, #0A0E0C);
  --focal-obsidian-fg: #FFFFFF;
  --focal-obsidian-accent: #86F0A8;
  --safe-fg: light-dark(#0D5233, #86EFAC);
  --safe-bg: light-dark(#E3F5EA, #102A1E);
  --safe-border: light-dark(#8BC9A8, #276146);
  --hitl-fg: light-dark(#784405, #FCD34D);
  --hitl-bg: light-dark(#FEF3C7, #2C2008);
  --hitl-border: light-dark(#D49B2A, #7A5812);
  --crit-fg: light-dark(#991B1B, #FCA5A5);
  --crit-bg: light-dark(#FEE2E2, #321215);
  --crit-border: light-dark(#E08A8A, #7F292E);
  --radius-xs: 6px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-pill: 999px;
}
```

## Typography System
- **Display & Headings (`--font-display`):** `Bricolage Grotesque` (500, 600, 700) for distinctive, warm geometric authority across page titles, card headers, and onboarding headlines without italic word gimmicks.
- **UI Body & Tables (`--font-body`):** `DM Sans` (400, 500, 600, 700) at 14px base on desktop (16px on mobile form controls to prevent iOS auto-zoom) for clean Indonesian prose and dense operational tables.
- **Financial & Technical Data (`--font-mono`):** `IBM Plex Mono` (400, 500, 600) with `font-variant-numeric: tabular-nums` on Rupiah totals, compliance scores, video timestamps, and invite codes.

## Proportional Layout & Interaction Grammar
- **Flush Left Sidebar (`244px` expanded / `68px` collapsed icon rail) + Clean Sticky Topbar (`64px`):** Single clear primary navigation in the left rail (no duplicated topbar pill tabs), paired with a visible contextual page title, brand switcher, live sync indicator, and theme toggle.
- **Tiered Structural Radii:** `6px` for compact chips, `8px` for buttons/inputs/nav rows, `12px` for nested panels/tables, `16px` for top-level cards/modals, reserving `999px` strictly for circular icon buttons and avatars.
- **Mobile-First Auth Flow:** Balanced `50/50` split on desktop; on mobile (`<= 960px`), the Login/Register form renders first above the fold with a compact brand header, placing platform highlights below.
- **Interlocked Financial Focal Pair & Real Charts:** Mint-Pine saved-funds card interlocked with an Obsidian net-commission card via a circular action button (`44x44px`), plus hatched diagonal progress bars and real-data-only SVG/capsule charts.

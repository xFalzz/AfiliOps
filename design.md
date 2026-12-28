# AfiliOps v3.1 Design System (`design.md`, Arah C+ Refined Editorial Pine Bento)

**Direction:** Modern Soft-Frosted Editorial Pine Bento: combines the floating circular/rounded left rail, solid Obsidian top pill navigation, subtle mist-ambient canvas depth, interlocked Mint + Obsidian focal cards, and hatched progress bars with crisp `Bricolage Grotesque` + `DM Sans` + `IBM Plex Mono` typography and proportional spacing.
**Dials (`antislop`):** `ENERGY 2 / RHYTHM 3 / MOTION 1`.
**Merge Readiness:** Shared token architecture designed to align cleanly with `FE-WebPage` and `BE-Local-Engine` in `xFalzz/AfiliOps`.

## Verified `:root` Tokens (WCAG AA/AAA Verified in Light & Dark)

```css
:root {
  color-scheme: light dark;
  --bg-canvas: light-dark(#E8EFE9, #0B100D);
  --bg-rail: light-dark(#F6F9F6, #111714);
  --bg-surface: light-dark(#FCFDFC, #151C18);
  --bg-subtle: light-dark(#E2EAE4, #1E2722);
  --bg-elevated: light-dark(#FFFFFF, #1B231F);
  --bg-backdrop: light-dark(rgba(12, 18, 15, 0.45), rgba(4, 7, 6, 0.72));
  --ink-primary: light-dark(#101814, #EDF3EF);
  --ink-muted: light-dark(#45554D, #A1B3A9);
  --border-subtle: light-dark(#D3DFD6, #26322B);
  --border-control: light-dark(#677970, #73877C);
  --pill-obsidian: light-dark(#111714, #EDF3EF);
  --on-pill-obsidian: light-dark(#FFFFFF, #0B110E);
  --brand-pine: light-dark(#12523A, #6EE7B7);
  --brand-pine-hover: light-dark(#0D3F2C, #93F2CC);
  --on-brand-pine: light-dark(#FFFFFF, #061A12);
  --focal-mint-bg: light-dark(#C6F3D3, #86F0A8);
  --focal-mint-fg: light-dark(#0A3B27, #062619);
  --focal-obsidian-bg: light-dark(#111714, #0A0E0C);
  --focal-obsidian-fg: #FFFFFF;
  --focal-obsidian-accent: #86F0A8;
  --radius-xs: 8px;
  --radius-sm: 12px;
  --radius-md: 16px;
  --radius-lg: 22px;
  --radius-pill: 999px;
}
```

## Typography System
- **Display & Headings (`--font-display`):** `Bricolage Grotesque` (500, 600, 700) for distinctive, warm modern character across titles and bento cards without italic gimmicks.
- **UI Body & Tables (`--font-body`):** `DM Sans` (400, 500, 600, 700) at 14.5px base on desktop (16px on mobile form inputs to prevent iOS auto-zoom).
- **Financial Figures & Codes (`--font-mono`):** `IBM Plex Mono` (400, 500, 600) with `tabular-nums` on Rupiah values, scores, timestamps, and invite codes.

## Architectural Signatures
- **Floating Frosted Left Rail (`244px` expanded / `76px` collapsed circular icon rail)** + **Top Solid Obsidian Pill Navigation Bar** + **Subtle Workspace Page Header Strip**.
- **Tiered Bento Geometry:** `22px` outer bento surfaces, `16px` nested panels/tables, `12px` form fields, and `999px` pill navigation, filters, and action buttons.
- **Balanced Full-Canvas Bento Layouts:** Both populated dashboards and first-brand / first-campaign onboarding screens fill the canvas proportionally using the Interlocked Mint + Obsidian focal pair and a 3-column capability strip.

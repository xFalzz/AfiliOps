# AfiliOps v2 Design System (`design.md`, Arah C)

**Direction:** Soft-Frosted Editorial Pine Bento (Hybrid structure of modern editorial analytics dashboards paired with AfiliOps Pine, Mint, and Obsidian brand identity).
**Dials (`antislop`):** `ENERGY 2 / RHYTHM 3 / MOTION 1`.

## Verified `:root` Tokens (24/24 WCAG AA/AAA Pass in Light & Dark)

```css
:root {
  color-scheme: light dark;
  --bg-canvas: light-dark(#EAEFE9, #0C100E);
  --bg-rail: light-dark(#F4F7F3, #111614);
  --bg-surface: light-dark(#FAFBF9, #151B18);
  --bg-subtle: light-dark(#E2EAE3, #1E2722);
  --bg-elevated: light-dark(#FFFFFF, #1C2420);
  --bg-backdrop: light-dark(rgba(12, 18, 15, 0.45), rgba(4, 7, 6, 0.72));
  --ink-primary: light-dark(#0E1612, #EEF4F0);
  --ink-muted: light-dark(#42524A, #A3B4AB);
  --border-subtle: light-dark(#D4DFD6, #27322C);
  --border-control: light-dark(#6D7E75, #6F8178);
  --pill-obsidian: light-dark(#0D1310, #EEF4F0);
  --on-pill-obsidian: light-dark(#FFFFFF, #0B110E);
  --brand-pine: light-dark(#124E38, #6EE7B7);
  --brand-pine-hover: light-dark(#0D3B2A, #93F2CC);
  --on-brand-pine: light-dark(#FFFFFF, #071811);
  --focal-mint-bg: light-dark(#C4F2D0, #86F0A8);
  --focal-mint-fg: light-dark(#0B3A28, #07261A);
  --focal-obsidian-bg: light-dark(#0D1310, #0A0E0C);
  --focal-obsidian-fg: #FFFFFF;
  --focal-obsidian-accent: #86F0A8;
  --safe-fg: light-dark(#0E5233, #86EFAC);
  --safe-bg: light-dark(#E0F4E8, #102A1E);
  --safe-border: light-dark(#8BC9A8, #276146);
  --hitl-fg: light-dark(#7C4706, #FCD34D);
  --hitl-bg: light-dark(#FEF2C4, #2C2008);
  --hitl-border: light-dark(#D49B2A, #7A5812);
  --crit-fg: light-dark(#991B1B, #FCA5A5);
  --crit-bg: light-dark(#FDE2E2, #321215);
  --crit-border: light-dark(#E08A8A, #7F292E);
  --radius-sm: 10px;
  --radius-md: 16px;
  --radius-lg: 24px;
  --radius-pill: 999px;
}
```

## Typography
- **Primary UI & Headings:** `Plus Jakarta Sans` (400, 500, 600, 700) for Indonesian UMKM readability and clean table alignment.
- **Editorial Hero Accent:** `Instrument Serif` italic (400) applied selectively to 1-2 accent words inside dashboard greetings and auth showcase headings.
- **Tabular Figures & Codes:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` on Rupiah values, compliance scores, video timestamps, and invite codes.

## Architectural & Component Signatures
- **Floating Circular Left Icon Rail (`76px`, expandable to `248px`)** paired with **Top Solid Obsidian Pill Navigation** (`--pill-obsidian` active state).
- **Interlocked Focal Pair:** Mint-Pine surface (`--focal-mint-bg`) interlocked via a circular action arrow button (`44x44px`) with an Obsidian surface (`--focal-obsidian-bg`) for instant executive visibility on saved funds vs net commission.
- **Hatched Diagonal Progress Bars:** Solid fill paired with `-45deg` repeating stripes so completion remains distinguishable without relying on color alone.
- **Real Data Charts Only:** Capsule bar chart and responsive SVG line chart render strictly from live Supabase records, switching cleanly to honest empty states when fewer than 2 records exist.

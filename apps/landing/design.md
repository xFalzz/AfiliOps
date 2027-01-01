# Design System Specification (`design.md`)

> Measured directly from live DOM capture, stylesheets, and 8 viewport scroll slices of `https://premotio.com/` via `antislop-pixel` (`capture.py` + `spec.py`), refined with verified WCAG 2.1 AA contrast checks and the AfiliOps persona adaptation map. Zero unmeasured guesses.

---

## 1. Source, Canvas & Scaling Architecture
- **Mode:** Live Link Capture (`capture.py --viewport` + 8 section scroll captures `s01..s08`)
- **Reference Source:** `https://premotio.com/`
- **Captured DOM & Stylesheets:** `1,736` DOM elements, `2` stylesheets (`119` CSS custom properties, `11` explicit motion rules)
- **Measured Canvas:** `1520x848 CSS px @ dsf 2.5` (full scroll height `48,039 CSS px` at `1520px` width; `50,734 CSS px` at `1440x900`)
- **Proportional Root Scaling Discovery:** Computed sizes at `1520px` (`105.555px`, `54.8888px`, `21.1111px`, `16.8889px`, `8.44444px`) divide cleanly by `1520 / 1440 = 1.055555...` into a `1440px` base scale (`100px` display H1/H2, `52px` H3, `20px` card radius, `16px` body, `8px` base gap).
- **Debug Artifacts Directory:** `D:\data-nawfal\kompetisi-gdgoc-ipb\AfiliOps-FE-WebPage\apps\landing\.antislop-pixel\`

---

## 2. Measured CSS Tokens (`:root`) & WCAG 2.1 AA Verification

```css
:root {
  /* Achromatic Swiss Monochrome Surfaces (Measured from premotio.com) */
  --color-bg: #f5f5f7;
  --color-surface-1: #1d1d1f;
  --color-surface-2: #ffffff;
  --color-surface-3: rgba(255, 255, 255, 0.5);
  --color-surface-4: #f0f0f0;
  --color-surface-5: rgba(29, 29, 31, 0.1);
  --color-curtain-black: #000000;

  /* Ink & Text Hierarchy */
  --color-text: #1d1d1f;
  --color-text-2: #ffffff;
  --color-text-3: #6e6e73;
  --color-text-4: #f5f5f7;
  --color-text-subtle: #98989d;

  /* Borders & Hairlines */
  --color-border: rgba(29, 29, 31, 0.1);
  --color-border-2: #1d1d1f;
  --color-border-3: #e5e5ea;

  /* Typography (Single-family geometric tight display + mono for tabular data) */
  --font-display: "Inter Tight", system-ui, -apple-system, sans-serif;
  --font-body: "Inter Tight", system-ui, -apple-system, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;

  /* Type Scale (Normalized to 1440px base from 1520px measurement) */
  --text-display: clamp(2.85rem, 6.8vw, 6.25rem); /* 100px at 1440px; 105.555px at 1520px */
  --leading-display: 0.92;
  --text-h3: clamp(1.85rem, 3.6vw, 3.25rem);      /* 52px at 1440px; 54.8888px at 1520px */
  --leading-h3: 1.02;
  --text-sub: clamp(1.25rem, 2vw, 1.75rem);       /* 28px at 1440px; 29.5555px at 1520px */
  --text-body: 1rem;                              /* 16px at 1440px; 16.8889px at 1520px */
  --text-ui: 0.9375rem;                           /* 15px at 1440px; 15.8333px at 1520px */
  --leading-body: 1.45;

  /* Radii (Measured 1440px equivalents) */
  --radius-sm: 6px;    /* 6.33px at 1520px */
  --radius-md: 8px;    /* 8.44px at 1520px */
  --radius-lg: 10px;   /* 10.55px at 1520px */
  --radius-xl: 16px;   /* 16.89px at 1520px */
  --radius-card: 20px; /* 21.11px at 1520px (18x observed) */
  --radius-pill: 999px;

  /* Spacing & Gaps */
  --space-gap-1: 2px;
  --space-gap-2: 8px;
  --space-gap-3: 10px;
  --space-gap-4: 12px;
  --space-gap-5: 16px;
  --space-gap-6: 20px;
  --space-gap-xl: 40px;

  /* Ambient Elevation (Measured) */
  --shadow-1: 0 8px 24px 0 rgba(29, 29, 31, 0.12);
  --shadow-2: 0 6px 14px -8px rgba(255, 255, 255, 0.35);
  --shadow-3: inset 0 0 0 1px rgba(29, 29, 31, 0.1);
  --shadow-pill: 0 2px 4px 0 rgba(0, 0, 0, 0.08);

  /* Motion (Measured from premotio.com stylesheets) */
  --ease-premotio: cubic-bezier(0.16, 1, 0.3, 1);
  --dur-ui: 350ms;
  --dur-scrub: 120ms;
}
```

### Verified Contrast Table (`contrast-check.py`)
| Pairing | Ratio | Normal Text (4.5:1) | Large Text (3.0:1) |
|---|---:|:---:|:---:|
| `#1D1D1F` on `#F5F5F7` (Primary on Canvas) | `15.46:1` | PASS | PASS |
| `#1D1D1F` on `#FFFFFF` (Primary on Surface) | `16.83:1` | PASS | PASS |
| `#6E6E73` on `#FFFFFF` (Muted on Surface) | `5.07:1` | PASS | PASS |
| `#6E6E73` on `#F5F5F7` (Muted on Canvas) | `4.66:1` | PASS | PASS |
| `#FFFFFF` on `#1D1D1F` (Ink Pill CTA) | `16.83:1` | PASS | PASS |
| `#F5F5F7` on `#000000` (Black Curtain) | `19.29:1` | PASS | PASS |
| `#F5F5F7` on `#111113` (Dark Mode Primary) | `17.32:1` | PASS | PASS |
| `#A1A1A6` on `#161619` (Dark Mode Muted) | `7.02:1` | PASS | PASS |

*(Note: AfiliOps functional status indicators inside the audit/escrow workbench retain verified WCAG AA semantic pairs: Safe `#166534` on `#EBF5EE`, Warning `#854D0E` on `#FEF6E7`, Critical `#991B1B` on `#FDF0F0`, while keeping 95% of UI chrome strictly Premotio monochrome.)*

---

## 3. Measured Color Palette & Typography Evidence

### Surface, Ink & Border Occurrences (`dump.json`)
| Role | Hex / RGBA | Observed Count |
|---|---|---:|
| Canvas / Page Bg | `#f5f5f7` | 4 (root canvas) |
| Solid Ink Surface / Pill | `#1d1d1f` | 22 |
| Crisp White Card / Pill | `#ffffff` | 21 |
| Translucent Frosted Pill | `rgba(255, 255, 255, 0.5)` | 5 |
| Soft Neutral Fill | `#f0f0f0` / `#e5e5ea` | 6 |
| Curtain Footer | `#000000` | 1 |
| Primary Text | `#1d1d1f` | 382 |
| Inverted Text | `#ffffff` / `#f5f5f7` | 128 |
| Secondary Muted Text | `#6e6e73` | 59 |
| Hairline / Active Border | `rgba(29, 29, 31, 0.1)` / `#1d1d1f` | 44 |

### Loaded Font & Computed Type Scale (`dump.json`)
- **Loaded Font:** `Inter Tight` (variable weight `100..900`, dominant weights `500` and `600`).
- **Key Computed Steps (at `1520px`):**
  - Display `<h1>` / `<h2>` / giant index spans: `105.555px`, weight `500`, line-height `95px` (~`0.90`).
  - Section Subhead `<h3>`: `54.8888px`, weight `500`, line-height `54.8888px` (`1.0`).
  - Feature Step Heading: `38px`, weight `500`, line-height `38px`.
  - Parameter Labels: `29.5555px`, weight `500`, line-height `36.9444px`.
  - Editorial Body `<p>` / `<li>`: `16.8889px`, weight `600` (staggered micro-copy) and `500` (prose), line-height `18.5778px`.
  - Navigation / Pills / Buttons: `15.8333px`, weight `500`, line-height `15.8333px`.

### Measured Motion Rules (`stylesheets.json`)
- Primary UI easing & duration: `transition: transform .35s cubic-bezier(.16,1,.3,1)` and `transition: clip-path .35s cubic-bezier(.16,1,.3,1)`.
- Linear scrub tracking: `transition: transform .12s linear`.
- Subtle floating bob (only under `prefers-reduced-motion: no-preference`): `2.8s ease-in-out infinite alternate`.
- Caret blink: `1.06s step-end infinite`.

---

## 4. Five Signature Visual Motifs Observed (`s01..s08`)

1. **Concentric Floating Pill Navbar (`s01`):** Detached white/frosted `999px` capsule (`~91%` viewport width, `20px` top offset, `1px` `rgba(29,29,31,0.1)` border), left compact black rounded-square emblem + wordmark, center 5 plain links, right text `Masuk` + concentrically nested solid `#1d1d1f` pill CTA.
2. **Precision Analog Tick-Mark Ruler Dials (`s02–s08`):** Global fine vertical hairline ticks pinned along the far-right viewport edge (with a live bulging darkened cluster tracking scroll depth and auto-inverting to white over `#000000` sections), plus local vertical tick spines beside interactive lists and numbered step timelines.
3. **Monumental Asymmetric Split Hero + Staggered Staircase Micro-Copy (`s01`):** Oversized `Inter Tight` headline pushed to left and right margins with parenthetical masked motion (`(tanpa selisih)`), vast Swiss negative space, and 3 compact bold Indonesian copy blocks stepped diagonally left-to-right downward.
4. **Opacity-Graded Giant Index + Numbered Spine + Tilted Ecosystem Pills & Live Input Card (`s03–s06`):**
   - Giant single-phrase interactive stack where the active item carries a heavy `→` arrow in `#1d1d1f` and inactive items fade progressively with distance while right-side floating visual cards update cleanly.
   - Asymmetric numbered step timeline (`01`..`04` hairline pill badges + local tick spine + circular swatch selectors).
   - Tilted floating white integration pills (`TikTok Shop`, `Shopee`, `Tokopedia`, `Luna Studio`) paired with an interactive white prompt/checker card (`brand × engine`, outlined pill input + circular black `↵` submit button).
5. **Framed 3-Pane Studio Workbench + Pitch-Black `#000000` Wordmark Curtain (`s08`):**
   - High-contrast 3-pane white studio window (`20px` radius, `shadow-1`, left preset browser, center `#000000` media/stage monitor + white playback transport & scrubber bar, right clean numeric inspector) running our real **Fase A + Fase B AfiliOps Simulator**.
   - Full-bleed `#000000` closing curtain featuring a colossal white AfiliOps emblem + cropped full-width display wordmark and a crisp 3-column metadata/links footer.

---

## 5. AfiliOps Brand & Persona Adaptation Map (Redesign Route)

| Premotio Section Motif | AfiliOps Adaptation (100% Real Brand, Zero Premotio Copy) | Functional / Dashboard Contract |
|---|---|---|
| Floating Pill Navbar (`s01`) | `AfiliOps` mark + `Simulator`, `Modul`, `Alur Kerja`, `Portal`, `Arsitektur` + Theme toggle (`Gelap`/`Terang`) + `Masuk` + solid `#1d1d1f` pill `Buka AfiliOps` | Real anchors + `/arsitektur` + `DASHBOARD_LOGIN_URL` / `DASHBOARD_REGISTER_URL`, labeled mobile `Menu` pill `44px` |
| Asymmetric Split Hero + Staircase Micro-Copy (`s01`) | Left: `Audit video` / `pra-tayang`, Right: `Komisi bersih` / `(tanpa selisih)` + 3-step diagonal Indonesian thesis + primary & simulator CTAs | No eyebrow pill, no fake stats, pauseable/reduced-motion-safe parenthetical reveal |
| Opacity-Graded Giant Index + Floating Cards (`s03–s04`) | 6 interactive AfiliOps modules (`Audit Video`, `Rulebook`, `Luna Studio`, `Escrow IDR`, `Antrean HITL`, `Multi-Brand`) flanked by local tick spine + right-side live visual proof deck | Keyboard roving `tabIndex`, zero nested box clutter |
| Numbered Spine Timeline + Swatches (`s05`) | 4 sequential workflow stages (`01`..`04`) from `WORKFLOW_STEPS` + interactive 3-niche UMKM Rulebook selector (`Skincare`, `F&B`, `Fashion`) | Directly showcases `BPOM_OVERCLAIM_PERMANENT`, `FNB_DISEASE_CURE_CLAIM`, `FASHION_MISLEADING_MATERIAL` |
| Ecosystem Pills + Live Input Card (`s06`) | Headline `Sambungkan alur` / `kreator lewat` / `→ AfiliOps` + tilted white pills (`TikTok Shop`, `Shopee`, `Tokopedia`, `Luna Studio`) + **Real Interactive Script Pre-Checker Card** (`AfiliOps × Rulebook UMKM`) | Real working client-side rulebook checker input (type or pick sample caption -> press `↵` -> instant violation & safe-caption result, zero placebo control!) |
| Framed 3-Pane Studio Workbench (`s08`) | Real **Dual-Phase Interactive Studio (`#simulator`)**: Left preset/tab rail, Center `#000` 9:16 Video Monitor / Proportional Escrow visual + white transport bar (`Play/Pause`, timecode, scrubber), Right human approval & deterministic `BigInt` inspector | 100% synced with `escrow.ts` + `escrow.test.ts` (`8/8` passing tests!) |
| 3-Column Architectural Section (`pricing` `100px` H2 + `52px` H3) | 3 Operational Portals (`Owner Brand`, `Admin Operasional`, `Kreator & Afiliator`) + clean strip to `/arsitektur` (`Developer Console` + 14 Tabel RLS + 20/20 Eval) | Deep-linked `?intent=business` & `?intent=creator` CTAs |
| FAQ + Pitch-Black `#000000` Wordmark Curtain (`s08`) | Clean Swiss monochrome FAQ accordion + full-bleed `#000000` monumental `AfiliOps` icon & cropped wordmark + 3-column disclaimer/Luna AGPL-3.0/links bar | Includes `/arsitektur`, `/privasi`, `Kontak`, auto-inverting white right-edge scroll ruler |

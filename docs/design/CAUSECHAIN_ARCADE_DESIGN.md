# CAUSECHAIN — Faithful Hallmark Arcade Design Specification

> **Status:** Proposed Design Specification (Audit & Planning Phase — Awaiting Approval)  
> **Direction:** Hallmark Arcade — Faithful Mode (`arcade.md` / `v2.0.0`)  
> **Selected Dials:** Colourway `ember` · Screen `grille` (`arcade: ember/grille`)  
> **Genre & Posture:** `playful` · `full-palette` · `paper: dark 14 312` · `display: pixel Silkscreen and Bungee` · `accent: chromatic-ember 40`  
> **Scope Split:** Landing page (`/`) as **marketing/entry page** (`shape` + hero rules); authenticated workspace routes (`/dashboard`, `/projects`, `/decisions`, `/evidence`, `/graph`, `/ai-council`, `/analytics`, `/time-machine`, `/what-if`, `/settings`) as **app screens** (`--scope app`); auth routes (`/login`, `/register`, `/auth/callback`) as focused **auth utility screens**.

---

## 1. Theme Identity

Hallmark Arcade treats the interface like a late-night cabinet: a deep aubergine CRT ground (`oklch(14% 0.04 312)`), lilac-white ink (`oklch(95% 0.014 315)`), uppercase `Bungee` display lines split in chromatic RGB (`--color-crt-r` and `--color-crt-c`) over crisp `Chivo` UI copy, `Silkscreen` numerals at display figure scale (`>= 40px`), hard zero-blur acid offset shadows (`6px 6px 0 var(--color-accent-2)`), and two loud inks—**Ember** leads and **Acid** answers—taking turns like two players.

### Core Material Principles
- **Tone & Voice:** Coin-op plain, direct, operational—short labels, verbs first, no decorative filler or nostalgia clichés.
- **Hierarchy via Press Physics & Stepped Ground:** Depth comes from `--color-paper` -> `--color-paper-2` -> `--color-paper-3` ground steps, `2px` `--rule-bar` borders, `1px` `--rule-hair` row dividers, and hard zero-blur offset shadows on interactive press surfaces.
- **Strict Arcade Do-Nots (`arcade.md`):**
  1. Never magenta and cyan as the accent pair (eliminates legacy `Sidebar.tsx` / `TopNavbar.tsx` violet-to-cyan gradients).
  2. Never a starfield; the CRT `grille` + `--scanline` layer is the sole texture family.
  3. Never a soft shadow, phosphor glow, neon bloom, `backdrop-blur` glassmorphism, or gradient on a button.
  4. Never a drawn sprite, joystick, controller, pixel character, or hand-drawn monitor/browser bezel (Floor 47a).
  5. Never a third accent ink on controls or figures—Ember leads, Acid answers (semantic data/domain exceptions documented explicitly in § 7).
  6. Never tracked-caps eyebrows or `[ BRACKETED ]` section labels (Floor 54 & Floor 67).

### Hallmark CSS Stamp Contract
Line 1 of `frontend/src/app/globals.css` (or imported `tokens.css` / `base.css` entry) must carry the Hallmark stamp within the first 40 lines:

```css
/* Hallmark · theme: arcade (by request) · arcade: ember/grille · genre: playful · posture: full-palette · scope: app · redesign: full · v2.0.0 */
```
*(Landing page `/` and multi-page root lock will reference `design.md` once scaffolded per `design-md.md`.)*

---

## 2. Exact Design Tokens

### 2.1 Official Hallmark Arcade `:root` Tokens (Source of Truth)

```css
:root {
  --color-paper: oklch(14% 0.04 312);
  --color-paper-2: oklch(18.5% 0.042 312);
  --color-paper-3: oklch(23% 0.045 312);
  --color-ink: oklch(95% 0.014 315);
  --color-ink-2: oklch(87% 0.018 315);
  --color-muted: oklch(71% 0.024 315);
  --color-rule: oklch(34% 0.05 312);
  --color-accent: oklch(66% 0.215 40);
  --color-accent-2: oklch(88% 0.195 115);
  --color-accent-ink: oklch(14% 0.04 312);
  --color-focus: oklch(88% 0.195 115);
  --color-crt-r: oklch(63% 0.24 25);
  --color-crt-g: oklch(80% 0.25 140);
  --color-crt-b: oklch(60% 0.24 265);
  --color-crt-c: oklch(78% 0.14 200);
  --color-shade: oklch(8% 0.02 315);
  --font-display: "Bungee", "Impact", sans-serif;
  --font-body: "Chivo", ui-sans-serif, sans-serif;
  --font-outlier: "Silkscreen", monospace;
  --radius-card: 4px;
  --radius-pill: 0;
  --rule-hair: 1px;
  --rule-bar: 2px;
  --shadow-card: 6px 6px 0 var(--color-accent-2);
  --tracking-display: 0;
  --display-weight: 400;
}
```

### 2.2 Companion Scaffold Tokens (Scale, Motion, Z-Index, CRT)
Declared in `tokens.css` alongside `:root` per `export-formats.md`, `craft.md`, and `texture.md` § 4:

```css
:root {
  /* CRT Scanline & Grille Texture Budget (texture.md § 4) */
  --scanline: oklch(from var(--color-ink) l c h / 0.06);
  --texture-opacity: 0.06;

  /* Semantic Status Tokens mapped strictly to Arcade CRT/Ink roles */
  --color-success: var(--color-accent-2);
  --color-warning: var(--color-accent);
  --color-error: var(--color-crt-r);
  --color-info: var(--color-crt-c);

  /* Spacing Scale (craft.md § 3) */
  --space-3xs: 2px;
  --space-2xs: 4px;
  --space-xs: 8px;
  --space-sm: 12px;
  --space-md: 16px;
  --space-lg: 24px;
  --space-xl: 40px;
  --space-2xl: 64px;
  --space-3xl: 96px;
  --space-4xl: 144px;

  /* App-Screen Type Scale (fixed 1.15–1.2 ratio, flow.md § App screens) */
  --text-xs: 0.75rem;      /* 12px */
  --text-sm: 0.875rem;     /* 14px */
  --text-base: 1rem;       /* 16px */
  --text-lg: 1.1875rem;    /* 19px */
  --text-xl: 1.4375rem;    /* 23px */
  --text-2xl: 1.75rem;     /* 28px */
  --text-3xl: 2.125rem;    /* 34px */
  --text-display-s: 2.5rem;/* 40px — minimum Silkscreen figure threshold */
  --text-display: clamp(2.75rem, 6vw, 4.75rem);

  /* Motion (craft.md § 5 & arcade.md) */
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-in: cubic-bezier(0.7, 0, 0.84, 0);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --dur-micro: 120ms;
  --dur-short: 220ms;
  --dur-long: 420ms;

  /* Layer Scale (craft.md § 3) */
  --z-base: 1;
  --z-raised: 10;
  --z-dropdown: 100;
  --z-sticky: 200;
  --z-sticky-nav: 300;
  --z-modal: 400;
  --z-toast: 500;
  --z-tooltip: 600;
}
```

### 2.3 Tailwind v4 Integration (`export-formats.md`)
Because CAUSECHAIN uses **Tailwind CSS v4** (`@import "tailwindcss";` + `@tailwindcss/turbopack` 4.3.3 in `frontend/package.json`), `frontend/src/app/globals.css` must keep `@import` directives at the top in exact cascade order:

```css
@import "tailwindcss";
@import "./tokens.css";
@import "./base.css" layer(base);
```

Inside `tokens.css`:
- `@theme static { ... }` exposes `--color-paper`, `--color-paper-2`, `--color-paper-3`, `--color-ink`, `--color-ink-2`, `--color-muted`, `--color-rule`, `--color-accent`, `--color-accent-2`, `--color-accent-ink`, `--color-focus`, `--color-crt-r`, `--color-crt-g`, `--color-crt-b`, `--color-crt-c`, `--color-shade`, `--color-error`, `--color-success`, `--font-display`, `--font-body`, `--font-outlier`, `--radius-card`, `--radius-pill`, `--shadow-card`, `--ease-out`, `--ease-in`, `--ease-in-out`.
- **Never define `--spacing-*` inside `@theme`** so Tailwind's `p-`, `gap-`, `max-w-` utilities remain intact.
- Legacy `--color-brand-*` aliases in `globals.css` may be mapped to Arcade `var(--color-*)` tokens during migration or retired once all components are updated—**no hex color literals** may remain outside the token block (Floor 48).

---

## 3. Typography Rules

### 3.1 Font Loading & CSP Compatibility
`frontend/next.config.ts` enforces strict Content Security Policy headers:
- `font-src 'self' data:`
- `style-src 'self' 'unsafe-inline'`

External `<link href="https://fonts.googleapis.com/...">` tags would be **blocked by CSP** in production and development. Therefore, `Bungee`, `Chivo`, and `Silkscreen` MUST be loaded via `next/font/google` in `frontend/src/app/layout.tsx` (replacing `Geist` and `Geist_Mono`) with CSS variables mapped to `--font-display`, `--font-body`, and `--font-outlier`:

- `Bungee({ weight: "400", subsets: ["latin"], variable: "--font-bungee", display: "swap" })`
- `Chivo({ weight: ["400", "700", "900"], subsets: ["latin"], variable: "--font-chivo", display: "swap" })`
- `Silkscreen({ weight: "700", subsets: ["latin"], variable: "--font-silkscreen", display: "swap" })`

Wait-note: `font-synthesis: none;` must be set in `base.css` so no synthetic bold/italic is generated.

### 3.2 Role Assignment (`arcade.md` + `craft.md`)

| Role | Face & Weight | Case & Tracking | Line Height | Size & Usage Constraints |
| --- | --- | --- | --- | --- |
| **Display (`h1`, statement, wordmark)** | `var(--font-display)` (`Bungee` 400) | Uppercase, `0` tracking (`--tracking-display`) | `1.02` (never `< 1.0`) | `< 28` characters per display line (`arcade.md`). Carries the hard RGB split (`text-shadow: -1.5px 0 0 var(--color-crt-r), 1.5px 0 0 var(--color-crt-c)`). **Maximum 1 RGB-split line per screen.** Never inside an Ember fill band. `overflow-wrap: break-word; min-width: 0; text-wrap: balance;` |
| **Section Heads (`h2`, `h3`, panel titles)** | `var(--font-body)` (`Chivo` 900) | Sentence case, `-0.02em` | `1.0` to `1.15` | One weight, one style, one color (Floor 38i/38iii). Never `[ BRACKETED ]` tracked-caps prefixes. |
| **Body Prose** | `var(--font-body)` (`Chivo` 400) | Sentence case, normal | `1.6` (`1.5–1.65`) | Minimum `16px` (`1rem`) for running prose; measure `45ch–75ch`; `text-wrap: pretty`. |
| **Labels, Table Heads, Nav Links, Tags** | `var(--font-body)` (`Chivo` 700) | **Sentence case, untracked** (`0`) | `1.2–1.3` | A step smaller (`14px` / `0.875rem`; `12px` minimum only for dense secondary metadata). **Eliminate all `text-[10px] uppercase tracking-widest font-mono` labels (Floor 67 & Gate 64).** |
| **Display Figures (`Silkscreen` Outlier)** | `var(--font-outlier)` (`Silkscreen` 700) | Tabular (`font-variant-numeric: tabular-nums`), untracked | `1.0` | **Strictly `>= 40px` (`--text-display-s` and up)** — `Silkscreen` smears below 40px (`arcade.md`). Used ONLY for headline numeric metrics (score lines, risk totals, corroborated %) paired with a `Chivo 700` unit beside it. **Never set words/sentences in `Silkscreen`** (except short units like `ms`, `%`, `ADRs`, `PM`). |
| **Code, Hashes & Technical Identifiers** | `ui-monospace, monospace` (or `Chivo` tabular for non-code UI) | Literal | `1.4` | Reserved strictly for SHA-256 hashes, decision codes (`DEC-104`), and filenames—never as costume chrome on headings/tabs/buttons (Gate 64). |

---

## 4. Surface and Shadow Rules

### 4.1 Ground & Surface Ladder
1. **Canvas Ground:** `--color-paper` (`oklch(14% 0.04 312)` — deep aubergine). Replaces `#0B0E14` / `#0D0F14` and the old 32px grid wash.
2. **Wells (Primary Containers):** `--color-paper-2` (`oklch(18.5% 0.042 312)`) with `border: var(--rule-bar) solid var(--color-rule)` (`2px`) and `border-radius: var(--radius-card)` (`4px`).
3. **Raised / Nested Controls & Inner Panels:** `--color-paper-3` (`oklch(23% 0.045 312)`), separated by `--rule-hair` (`1px solid var(--color-rule)`) rather than wrapping a card inside another card (Floor 4).
4. **Ember Field Band (Max 2 per page):** `background: var(--color-accent); color: var(--color-accent-ink);` — used sparingly for high-priority alerts or a single statement band. **No RGB split inside an Ember field.**
5. **Cursor Row (Active List / Menu Selection):** Row filled with `--color-accent` and `--color-accent-ink` text, snapping on `steps(1)` with no fade. Used for the active selected item in a list/menu/table (e.g., selected decision in `/decisions` docket or selected stratum in `/time-machine`).

### 4.2 Shadows & Borders
- **Pressables & Highlighted Wells:** Zero-blur Acid hard offset `box-shadow: var(--shadow-card)` (`6px 6px 0 var(--color-accent-2)`).
- **Resting Cards / Wells:** No soft drop shadows (`shadow-sm`, `shadow-xl`, `shadow-2xl`, `shadow-black/90` are all removed). Elevation comes from `--color-paper-2` / `--color-paper-3` lightness steps and `2px` `--color-rule` borders.
- **Radii:**
  - Cards, wells, buttons, inputs: `var(--radius-card)` (`4px`) — except square tags, badges, and `kbd` elements which take `var(--radius-pill)` (`0px`).
  - Eliminate `rounded-full` pills on badges/status chips (Arcade uses `0px` square tags/inputs, `4px` wells/buttons).
- **Dividers:** `1px solid var(--color-rule)` (`--rule-hair`) between rows; `2px solid var(--color-rule)` (`--rule-bar`) on container edges and vertical score-line dividers.

---

## 5. CRT Grille Treatment

Per `arcade.md` and `texture.md` § 4, CAUSECHAIN locks the **Screen: `grille`** dial (never mixing `mask` on the same page):

### 5.1 CSS Implementation
```css
/* Applied ONLY to structural wells, bands, and media/graph plates — NEVER under running prose */
.crt-grille {
  position: relative;
  isolation: isolate;
}

.crt-grille::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 1;
  background-image:
    repeating-linear-gradient(
      to right,
      color-mix(in oklab, var(--color-crt-r) 5%, transparent) 0 1px,
      color-mix(in oklab, var(--color-crt-g) 5%, transparent) 1px 2px,
      color-mix(in oklab, var(--color-crt-b) 5%, transparent) 2px 3px
    ),
    repeating-linear-gradient(
      to bottom,
      transparent 0 2px,
      color-mix(in oklab, var(--color-shade) 16%, transparent) 2px 3px
    );
}
```
And for the subtle page-wide atmospheric scanline (`texture.md` § 4, strictly `<= 0.06` alpha):
```css
body::after {
  content: "";
  position: fixed;
  inset: 0;
  z-index: var(--z-raised);
  pointer-events: none;
  background: repeating-linear-gradient(
    transparent 0 2px,
    var(--scanline) 2px 3px
  );
}
```

### 5.2 Texture Budget & Guardrails
- **One artifact family:** `grille` + `--scanline` only (no SVG noise grain, no halftone dots, no misregistration layers).
- **Static only:** Never animate scanlines or RGB stripes.
- **Non-blocking:** Always `pointer-events: none`; decorative overlays carry `aria-hidden="true"` when rendered as elements.
- **No monitor bezels:** Never draw a CRT monitor frame, rounded glass tube vignette, or OS window title bar (Floor 47a).
- **Contrast-safe:** Running body text containers (`DecisionDetailDrawer` prose, `ConsolidatedReport` bodies, table cells) stay clean `--color-paper-2` / `--color-paper-3` (`<= 0.05` scanline whisper or excluded from `.crt-grille`), while `.crt-grille` is placed on header mastheads, score-line strips, `GraphCanvas` SVG stage, and hero media frames.

---

## 6. Button and Input States

All interactive controls must implement **all 8 states** (`interaction-and-states.md` + `arcade.md`):

### 6.1 Press-Physics Buttons
- **Heights:**
  - Marketing `/` & Auth `/login`, `/register`: `48px` (`min-height: 48px`, matching `52px` or `48px` inputs per Gate 39b).
  - App screens (`--scope app`): `36px` (`sm`: `32px`, `md`: `36px`, `lg`: `40px`) with `>= 44px` coarse/touch hit target expansion via `::before { inset: -4px }` where needed.
- **Primary Button (1 filled primary per screen/dialog — Finish F4):**
  - **Default:** `background: var(--color-accent); color: var(--color-accent-ink); border: var(--rule-bar) solid var(--color-ink); border-radius: var(--radius-card); font-family: var(--font-body); font-weight: 700; box-shadow: var(--shadow-card);`
  - **Hover (`@media (hover: hover)`):** Moves *away* from the offset shadow: `translate: -1px -1px; box-shadow: 7px 7px 0 var(--color-accent-2);` (`transition: translate var(--dur-micro) var(--ease-out), box-shadow var(--dur-micro) var(--ease-out);` — never `transition: all`).
  - **Active:** Slams *toward* the shadow: `translate: 3px 3px; box-shadow: 2px 2px 0 var(--color-accent-2);`
  - **Focus (`:focus-visible`):** Instant `outline: 2px solid var(--color-focus); outline-offset: 2px;` (zero fade).
  - **Disabled:** `opacity: 0.55; cursor: not-allowed;` + native `disabled` attribute + zero shadow shift.
  - **Loading:** Inline spinner replacing/beside label; button width stabilized (`min-width` preserved).
- **Secondary / Outline / Ghost Buttons:**
  - Same `2px` (`--rule-bar`) `--color-ink` (or `--color-rule`) border and `var(--radius-card)`, `background: transparent; color: var(--color-ink);` with optional muted/acid offset or `--color-paper-3` hover fill—never louder than the primary button.
- **Danger / Destructive Buttons (e.g., Flag Contradiction, Unlink Identity, Cancel Auto-Renewal):**
  - Outlined in `var(--color-crt-r)` with `var(--color-ink)` / `var(--color-crt-r)` text at rest; filled `var(--color-crt-r)` with `var(--color-accent-ink)` only when deletion/rejection is the primary modal confirmation action.
- **Two-Ink Rule on Controls:** Eliminate `emerald`, `blueprint`, `violet`, `cyan`, `ochre` button color variants visually; map semantic button props (`variant="ochre" | "cyan" | "emerald" | "blueprint"`) safely in `Button.tsx` to Arcade's `primary` / `secondary` / `outline` tokens so no caller breaks while the visual output stays strictly Ember/Acid/Ink.

### 6.2 Inputs, Selects, & Textareas
- **Shape & Height:** Square (`border-radius: 0`), `52px` on `/login` & `/register`, `36px`–`40px` on app screens (matching adjacent buttons).
- **Borders & Focus:** Constant `border: var(--rule-bar) solid var(--color-muted);` (at least 3:1 contrast against `--color-paper`), `background: var(--color-paper); color: var(--color-ink);`
  - **Hover:** `background: var(--color-paper-2);` (border width unchanged).
  - **Focus (`:focus-visible`):** `outline: 2px solid var(--color-focus); outline-offset: -3px;` (inset ring, never border-width change).
  - **Error:** `border-color: var(--color-error);` + `aria-invalid="true"` + visible error message tied via `aria-describedby` in a `min-height: 1lh` helper slot.
  - **Disabled:** `opacity: 0.55; cursor: not-allowed;` + `disabled`.
  - **Labels:** Visible `Chivo 700` sentence-case `<label>` `4–8px` above every input (no `[ BRACKETED ]` caps, no placeholder-as-label).
- **Links:** `--color-ink` with a `2px` `--color-accent-2` (Acid) underline (`text-decoration-thickness: 2px; text-underline-offset: 3px;`), brightening to `--color-accent` on hover.

---

## 7. Table and Data Visualization Rules

### 7.1 Tables (Arcade Menu & Timetable Treatment)
Used in `/projects` (table view), `/decisions` (`RecentDecisionsTable` and docket list), `/evidence` (Chain-of-Custody table), and `/settings` (Team & Billing Audit tables):
- **Structure:** Full-width inside its container; horizontal `--rule-hair` (`1px solid var(--color-rule)`) dividers between rows; no outer card wrapping another card (Floor 4).
- **Headers (`<th>`):** `Chivo 700`, `14px`, **sentence case**, untracked (`letter-spacing: 0`), `white-space: nowrap`, bottom border `var(--rule-bar) solid var(--color-rule)`.
- **Numeric Columns:** `font-variant-numeric: tabular-nums;` right-aligned (`Risk score`, `Confidence`, `Amount`, `Decision count`).
- **Interaction:** Hovering or selecting a row triggers Arcade's **cursor row** (`background: var(--color-accent); color: var(--color-accent-ink); transition: background-color var(--dur-micro) steps(1);`)—or `--color-paper-3` hover + Ember cursor row for the active selected record.
- **Responsive Phone Layout (Finish F25):** On `< 640px`, tables either pin the primary identifier column + action column or restack rows into labelled hairline blocks so no critical data clips off-screen.

### 7.2 Charts & Graph Visualization (`data-viz.md` + `arcade.md`)
Recharts components (`DecisionActivityTimeline`, `StatusDistributionChart`, `EvidenceCoverageChart`, `CategoryBarChart`, `RiskDistributionChart`) and `GraphCanvas`:
- **Remove Chart Anti-Patterns:**
  - Strip `<linearGradient>` area fills (`DecisionActivityTimeline`) or limit to subtle solid/line strokes (`2px` stroke) on `--color-paper-2`.
  - Strip rounded bar corners > `2px` (`radius={[0, 0, 0, 0]}` or `2px` at data end only).
  - Replace dashed `#1E2532` gridlines with solid `1px` `var(--color-rule)` horizontal rules (3–5 lines max).
  - Replace hardcoded `#11151D` / `#0D0F14` tooltip boxes with `--color-paper-2` (`border: 2px solid var(--color-rule)`, `border-radius: 4px`, zero blur).
  - **Text never wears data colors on axis/tick labels** (`data-viz.md`): axes and labels render in `--color-ink-2` / `--color-muted` using `Chivo` tabular numerals (`fontFamily: "var(--font-body)"`).
- **Arcade Chart Palette (2-Player + CRT Semantics):**
  - Primary / Recorded / Decision series: `var(--color-accent)` (Ember).
  - Secondary / Endorsed / Verified series: `var(--color-accent-2)` (Acid).
  - Contradiction / Risk fault series (semantic warning): `var(--color-crt-r)` (CRT Red).
  - Precedent / Causal Blueprint series (when 4th semantic channel required, e.g. `GraphCanvas` edge types): `var(--color-crt-c)` (CRT Cyan).
  - Context / Total baseline series: `var(--color-muted)` / `var(--color-rule)`.
- **`StatusDistributionChart` Decision (`data-viz.md`):** Confirmed for the future dashboard phase: convert the Recharts `PieChart` into a stacked horizontal bar (with tabular legend) aligned to `data-viz.md` while keeping the exact same `DEMO_ANALYTICS.decisionsByStatus` data and tooltip behavior. (Untouched in Phase 2.)
- **`GraphCanvas` (`components/graph/GraphCanvas.tsx`):**
  - Replace `#0A0D13` canvas with `--color-paper`, `#161B26` grid strokes with `--color-rule` at low alpha, and `#131720` node boxes with `--color-paper-2` + `2px` `--color-rule` border (`rx="4"`).
  - Selected node receives `--color-accent` border + `6px 6px 0 var(--color-accent-2)` offset drop or crisp `2px` `--color-accent-2` halo (zero blur).
  - Preserve every existing mouse drag/pan, zoom, search filter, node-type filter, `blastDepth` slider (1–6 hops), and node detail drawer router navigation.

---

## 8. Sidebar and Navigation Rules

### 8.1 Verified Architecture Clarification & Final Shell Decision
Repository inspection established that:
- `AppLayout.tsx` renders **`ForensicCommandRibbon`** + **`GlobalSearchModal`** on all 10 workspace routes.
- `Sidebar.tsx` and `TopNavbar.tsx` (which mounts `CollaboratorPresencePile.tsx`, `ConnectionStatusBadge.tsx`, and `LiveActivityFeed.tsx`) remain separate standalone shell components.
- **Confirmed Phase 2 Decision:** Restyle `Sidebar.tsx`, `TopNavbar.tsx`, and all three `realtime/*` components faithfully in Arcade tokens (`--color-paper-2`, `--color-rule`, `--color-accent`, `--color-accent-2`, `4px` cards, `0px` badges/tags) **without** deleting them, merging them into `ForensicCommandRibbon.tsx`, or relocating the realtime widgets.

### 8.2 Arcade Navigation Specification (`ForensicCommandRibbon.tsx`)
Per `flow.md` § App screens and `craft.md` § 9, app navigation uses a crisp top bar (avoiding a reflexive left sidebar unless >7 top-level destinations require collapsing—here the 3-tier top ribbon already organizes 9 routes into 3 operational phases):
1. **Top Ember Announcement / Telemetry Strip (Optional / Live State):** When live telemetry or active inquest advisory is shown, use a crisp `1px` `--color-rule` hairline strip or `var(--color-paper-2)` bar; reserve solid Ember (`--color-accent` / `--color-accent-ink`) for critical alerts or the single top marquee/advisory banner on `/`.
2. **Tier 1 — Primary Command Bar (`56–64px` single line):**
   - Left: Wordmark `CAUSECHAIN` in `Bungee 400` (`< 28` chars, `text-shadow` RGB split ONLY on `/` landing header or omitted on app screens so the active screen keeps <= 1 split line).
   - Workspace Boundary Selector dropdown (`--color-paper-2`, `2px` `--color-rule` border, `Chivo 700` sentence case).
   - Center: Global Search trigger (`Ctrl+K` in `Chivo` tabular, `--rule-bar` border, `0px` kbd chip).
   - Right: Live Telemetry status indicator (text + static icon; remove infinite `animate-pulse` decorative dots per Gate 63 / Craft § 5) + User Menu button. (Realtime widgets remain mounted inside `TopNavbar.tsx` as originally wired.)
3. **Tier 2 — Operational Docket Ribbon (`40–44px` horizontal nav):**
   - Single-row phase navigation (`Docket`, `Inquest`, `Temporal` — **remove `01 DOCKET & REGISTRY:` tracked-caps group labels** per Floor 67, using crisp `1px` vertical `--color-rule` dividers and `Chivo 700` sentence-case links).
   - Active link state: **Ember cursor highlight** (`background: var(--color-accent); color: var(--color-accent-ink); font-weight: 700;`) or `2px` bottom Acid underline (`border-bottom: 2px solid var(--color-accent-2)`), never a soft glow or gradient.
   - Right actions: Quiet secondary link/button `Ingest evidence` + primary action `Draft ADR` (or keep `Draft ADR` as the page's 1 filled primary when pages don't have a separate primary CTA; if a page has its own primary CTA, ribbon uses secondary outline to obey Finish F4: one filled primary per viewport).
4. **Tier 3 — Breadcrumb Trail:**
   - Sentence case `Chivo`, slash-separated (`CAUSECHAIN / Workspace / Decisions`), no uppercase tracking, no middle-dot template strings (`•` joins removed per Floor 63).
5. **Mobile Drawer (`< 1024px` / `< 64rem`):**
   - Solid `--color-paper-2` panel (`border-right: 2px solid var(--color-rule)`), solid `--color-shade` 80% backdrop (**no `backdrop-blur-sm`**), explicit focus/Escape handling, `44px` minimum touch targets on all mobile nav links.
6. **`Sidebar.tsx`, `TopNavbar.tsx`, & Realtime Widgets:**
   - Restyle `Sidebar.tsx` (replace violet-cyan gradients & `rounded-xl` with `--color-paper-2`, `2px` `--color-rule`, `4px` radius, Ember cursor active state, `0px` badges, remove `transition-all`), `TopNavbar.tsx` (remove `backdrop-blur-md` & violet-cyan gradient avatar, apply Arcade tokens), and `CollaboratorPresencePile`, `ConnectionStatusBadge`, `LiveActivityFeed` (remove `rounded-full` pills, `purple-400`, `animate-pulse` dots, `#0F172A` surfaces; apply `0px`/`4px` Arcade tokens and semantic CRT colors).

---

## 9. Motion and Accessibility Rules

### 9.1 Motion Contract
- **No `transition: all` (Floor 10a):** Every transition lists exact properties (e.g., `transition: translate var(--dur-micro) var(--ease-out), box-shadow var(--dur-micro) var(--ease-out), background-color var(--dur-micro) steps(1);`).
- **Never animate `width`, `height`, `top`, `left`, `margin`, or `padding` (Floor 10a / Gate 10b):** Progress bars (`EvidenceUploadZone`) use `transform: scaleX(...)` with `transform-origin: left` instead of animating `width`.
- **Arcade Press & Cursor Physics:**
  - Buttons: `translate` + `box-shadow` on `--dur-micro` (`120ms`) `--ease-out`.
  - Cursor rows / table hover / active nav: `steps(1)` instant snap, no fade.
  - Display RGB split link hover (when a display line links): widens `1px` (`-2.5px` / `2.5px`) on `--dur-micro`.
- **Stop Decorative Infinite Animations (Gate 63 & Craft § 5):**
  - Remove `animate-pulse` and `animate-ping` on static status dots (`ForensicCommandRibbon`, `DashboardPage`, `ProjectsPage`, `DecisionsPage`, `EvidenceVaultPage`, `GraphPage`, `AICouncilPage`, `WhatIfLabPage`, `BackendConnectionStatus`, `AgentCard`). Only genuine active loaders (`Loader2` during in-flight requests or active SSE streaming step in `CouncilExecutionTimeline`) may animate.
- **Reduced Motion Fallback (Floor 27):**
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
  ```

### 9.2 Accessibility Contract
- **Focus Ring (Floor 26a & Gate 15):** Every `<a>`, `<button>`, `<input>`, `<select>`, `<textarea>`, `[role="button"]`, and clickable table row/card (converted to semantic `<button>` or keyboard-accessible `role="button" tabIndex={0}`) gets instant `:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }`. Acid (`oklch(88% 0.195 115)`) over Aubergine (`oklch(14% 0.04 312)`) yields high contrast (`> 11:1`), exceeding the `3:1` ring and `4.5:1` text thresholds.
- **Semantic Clickables:** Replace `<div onClick={...}>` cards/rows (`GlobalSearchModal`, `DecisionsPage`, `AgentCard`, `ProjectCard`, `RevisionComparisonView`, `ScenarioComparisonMatrix`, `EvidenceUploadZone`) with native `<button>` / `<a>` or keyboard-operable handlers (`onKeyDown` Enter/Space + `tabIndex={0}`).
- **Modals & Drawers (`Modal.tsx`, `GlobalSearchModal.tsx`, `DecisionDetailDrawer.tsx`, Settings checkout modal):** Manage focus trap/return, `Escape` dismissal, `role="dialog" aria-modal="true"`, and explicit `type="button"` on non-submit buttons.
- **SVG & Decorative Elements (Floor 33):** Decorative icons and `.crt-grille::after` carry `aria-hidden="true"`. `<svg>` charts/graphs carry `role="img"` or `aria-label`.
- **Document Root:** `overflow-x: clip` on both `html` and `body` (Floor 34 — never `overflow-x: hidden` or `100vw`).

---

## 10. Responsive Rules

- **Viewport Matrix:** Verify at `375×812` (mobile), `768×1024` (tablet), `1280×800` (laptop fold), `1440×900` (desktop baseline), and `1920×1080` (ultrawide cap).
- **Container Cap (Floor 14 / 44d):**
  - Marketing `/`: `max-width: 1440px` (`90rem`) centered with generous outer gutters at `1920px`.
  - App workspace (`AppLayout.tsx`): Cap at `max-w-[1520px]` (`95rem`) centered (`mx-auto`), holding column counts constant from `1440px` to `1920px`.
- **Grid Safety (Floor 50 & Finish F20):**
  - All grid tracks containing visuals/charts/tables use `minmax(0, 1fr)`.
  - Display `h1` and `h2` carry `overflow-wrap: break-word; min-width: 0;`.
  - Avoid orphan grid cells (e.g., 3-column grid for 4 items, or 3-column grid on `/` for 9 subsystems — `3×3` is clean on desktop, `2×` on tablet leaves 1 orphan at 9 items so prefer `1`-col or `3`-col or grouped list/table on tablet).
- **Typography Scaling:**
  - Body text never drops below `16px` (`1rem`) on mobile; inputs stay `>= 16px` on mobile to prevent iOS zoom.
  - `Silkscreen` figures scale down cleanly (`clamp(2.5rem, 5vw, 4rem)` — never below `40px` if using `Silkscreen`; if a dense mobile widget cannot fit `40px`, switch that figure's font to `Chivo 900` tabular).
- **Mobile Workspace Ergonomics:**
  - Horizontal tab bars (`DecisionsPage`, `DecisionDetailDrawer`, `SettingsPage`) scroll smoothly (`overflow-x: auto`) without wrapping.
  - Master-detail workbench (`/decisions`) opens `DecisionDetailDrawer` on `< 1024px` when a docket row is selected (already implemented; preserve).
  - `GraphCanvas` toolbar wraps filters/blast-depth controls cleanly on `< 768px` instead of hiding them (`hidden lg:flex` currently hides node-type filters on mobile/tablet—surface a compact filter `<select>` on `< 1024px`).

---

## 11. Screen-Specific Design Direction

### 11.1 `/` — Landing & Subsystem Index (`frontend/src/app/page.tsx`)
- **Confirmed Direction:** Arcade product entry page (future phase), preserving all 9 subsystem links (`/dashboard`, `/projects`, `/decisions`, `/graph`, `/evidence`, `/ai-council`, `/time-machine`, `/what-if`, `/analytics`) and `BackendConnectionStatus`.
- **Scope:** Full marketing/entry page (follows `SKILL.md` Step 6 & `arcade.md` Pictured: *Marquee Hero* or *Stage* posture, `nav` + `hero` + `Range` sections + `footer`).
- **Hero (Visible at `1280×800` without scrolling):**
  - Top single-line Arcade header: `Bungee 400` wordmark `CAUSECHAIN`, 2–3 concise links (`Workspaces`, `Docket`, `Sign in`), and 1 primary Ember button (`Launch workspace`).
  - Hero Headline (`Bungee 400`, uppercase, RGB split, `<= 7` words / `< 28` chars per line, e.g., `TRACE EVERY CAUSE` / `VERIFY EVERY PROOF`).
  - 1-sentence `Chivo 400` lede (`<= 12` words).
  - **Score-line Strip (`arcade.md` Range):** Real repository counts (`4` Bounded Contexts, `10` Docket ADRs, `6` Evidence Exhibits — or live fetched counts) rendered in `Silkscreen 700` at `>= 40px` alternating Ember and Acid, parted by `2px` `--color-rule` verticals.
  - Primary Ember CTA (`Enter causal docket`) + Secondary outline CTA (`Open AI council`), no `[ 01 ... ]` bracketed text or `v3.4.1` version badge (Gate 66).
- **Below Hero (`Range` compositions, max 450 words total):**
  - Replace the 9 identical rounded-card grid (`[ SUBSYSTEM MODULE REGISTRY ]`) with an **Arcade Menu / Timetable** (`--rule-hair` rows, Ember cursor hover on `steps(1)`, `Chivo 900` subsystem name + `Chivo 400` one-line scope + direct route link) and a **Two-Player Comparison** band (e.g., *Evidence & Lineage* vs *Council & Counterfactuals* keyed Ember vs Acid).
  - `BackendConnectionStatus` styled as an Arcade well (`--color-paper-2`, `2px` `--color-rule` border, static CRT grille strip, no pulsing pings).
  - Clean Arcade footer (wordmark + product descriptor + links, no middle-dot template strings).

### 11.2 `/dashboard` — Forensic Inquest Case Board (`frontend/src/app/dashboard/page.tsx`)
- **Scope:** `--scope app` (Workbench).
- **Layout:**
  - **Advisory Strip:** Compact `--color-paper-2` bar with `2px` `--color-crt-r` left/full border (or Ember band if critical contradiction > 0), workspace & date `<select>` controls (`36px` matching height), and single primary Ember button `Draft ADR`.
  - **Strategic Vectors (3-column `minmax(0, 1fr)`):** Replace current bracketed `[ VECTOR 01 // ... ]` headers with `Chivo 900` titles, `Silkscreen 700` `40px+` headline figure per vector (e.g., `1` fault, `83%` corroborated, `18` axioms) in alternating Ember / Acid / CRT-Red, `Chivo 700` unit beside it, and Acid-underlined action links (`Cross-examine`, `View exhibits`, `Audit axioms`).
  - **Case Board (`7 + 5` grid):** `RecentDecisionsTable` (Arcade menu table with Ember cursor hover) + `DecisionActivityTimeline` (Ember & Acid lines, solid grid) on left; `RiskOverviewCard` + `StatusDistributionChart` + `CouncilActivityFeed` on right.

### 11.3 `/projects` — Architectural Workspaces (`frontend/src/app/projects/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** Compact telemetry banner + `Chivo 900` header (`Architectural workspaces` + count) + single primary `Create workspace` button. Filter bar (`Search`, `Category`, `Sort`, `Grid/Table` toggle with Ember active state).
- **Grid vs Table:** `ProjectCard` wells (`--color-paper-2`, `2px` `--color-rule`, `4px` radius, hover lifts border to `--color-accent-2`) and full-width Arcade menu table with `steps(1)` hover. Preserves live PostgreSQL fetch vs demo fallback and `Load Demo Workspaces` empty-state action.

### 11.4 `/decisions` — Master Decision Docket (`frontend/src/app/decisions/page.tsx`)
- **Scope:** `--scope app` (2-pane Master/Detail Workbench).
- **Layout:** Status filter tabs (using `Tabs` pattern with `2px` Acid bottom indicator or Ember cursor chip) + search/domain/sort bar.
- **Left Pane (`5 cols`):** Docket list rows using Arcade **cursor row** (`background: var(--color-accent); color: var(--color-accent-ink);`) for the active selected decision, tabular risk score, and clean status badge.
- **Right Pane (`7 cols`):** Embedded Forensic Dossier in `--color-paper-2` (`2px` `--color-rule`), `Chivo 900` title, separated by `--rule-hair` internal dividers (no cards-inside-cards!). Footer actions: secondary `Open full 8-tab folio`, secondary/danger `Flag contradiction`, primary `Endorse decision`.
- **Drawer & Modal:** `DecisionDetailDrawer` (8 tabs) and `CreateDecisionModal` restyled in Arcade tokens.

### 11.5 `/evidence` — Empirical Evidence Vault (`frontend/src/app/evidence/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** Header with `Silkscreen` corroborated percentage (if >= 40px hero stat) or crisp `Chivo 700` tabular summary (`83% corroborated · 1 contradiction`), `EvidenceUploadZone` (2px dashed `--color-rule` -> `--color-accent-2` on drag, `transform: scaleX()` progress bar), search/type/status filter bar, and full-width Chain-of-Custody table with `steps(1)` cursor hover opening `EvidenceDetailModal`.

### 11.6 `/graph` — Causal Lineage & Blast Radius (`frontend/src/app/graph/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** Header + `GraphCanvas` (`--color-paper` SVG stage with subtle `.crt-grille` or clean coordinate grid in `--color-rule`, toolbar with search, node-type filter pills (`0px` square), `blastDepth` 1–6 range slider in `--color-accent`, zoom controls, crisp SVG nodes with `4px` radius and 2px border, Acid/Ember/CRT-Red/CRT-Cyan causal edges, floating Legend & Selected Node inspector in `--color-paper-2` without `backdrop-blur`), followed by the 3-column analytical notes strip using hairline top rules instead of card-grid boxes.

### 11.7 `/ai-council` — AI Decision Council Inquest (`frontend/src/app/ai-council/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** Live/Demo status toggle bar (`[ SWITCH TO DEMO MODE ]` -> `Switch to demo mode`), Header with `Gemini model` selector + primary Ember CTA `Run multi-agent inquest` (or `Deliberating...`).
- **4 Agent Cards (`4 cols`):** `AgentCard` wells (`--color-paper-2`, selected agent uses Ember border + Acid offset shadow `var(--shadow-card)`), `CouncilExecutionTimeline` (4-stage pipeline using `--color-accent-2` completed, `--color-accent` running, `--color-paper-3` pending), Interactive Mandate Bar (workspace, target ADR, directive input + secondary `Apply mandate`), Selected Agent Dossier, and `ConsolidatedReport` (two-player layout: Corroborated Findings keyed Acid vs Identified Contradictions keyed CRT-Red, plus Cross-Examination & Directives).

### 11.8 `/analytics` — Causal Analytics (`frontend/src/app/analytics/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** Header with time-range selector + secondary `Export CSV` + primary `Export PDF`.
- **Stat Row (`MetricCard` × 4):** Refactored from generic bordered cards with colored side stripes (Gate 3 tell) into an **Arcade Score Line** separated by `2px` `--color-rule` verticals, featuring `Silkscreen 700` `>= 40px` values in alternating Ember and Acid with `Chivo 700` labels and units.
- **Charts:** `DecisionActivityTimeline`, `StatusDistributionChart`, `CategoryBarChart`, `RiskDistributionChart`, and `EvidenceCoverageChart` aligned to Arcade tokens and `data-viz.md`.

### 11.9 `/time-machine` — Stratigraphic Decision Time Machine (`frontend/src/app/time-machine/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** `RevisionComparisonView` two-pane workbench (`4 cols` vertical stratigraphic timeline with Ember cursor row on selected layer + `8 cols` comparative specimen desk with **Two-Player Diff Matrix**: *Former state* keyed CRT-Red vs *Stratum state* keyed Acid, cleanly separated by `2px` top color bars and `1px` hairlines).

### 11.10 `/what-if` — What-If Counterfactual Lab (`frontend/src/app/what-if/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** `ScenarioComparisonMatrix` header + primary `Branch new scenario` CTA, compact divergence bar, 3-column scenario selector (selected scenario uses Ember border + `var(--shadow-card)`), and detailed selected scenario panel with *Strategic advantages* (Acid top bar) vs *Trade-offs & caveats* (CRT-Red top bar), plus `Modal` for branching new scenarios.

### 11.11 `/settings` — Workspace Governance (`frontend/src/app/settings/page.tsx`)
- **Scope:** `--scope app`.
- **Layout:** Header + 5-tab bar (`Team reviewers`, `Gemini inquest engine`, `Forensic audit alerts`, `Federated identities`, `Subscription & billing` — removing `[ 01 ... ]` uppercase brackets) with Acid active underline.
  - **Team tab:** Arcade table + `Invite reviewer` secondary button.
  - **AI Engine tab:** Native `<select>` + range slider styled with `accent-color: var(--color-accent)` + `44px` hit target.
  - **Notifications tab:** Hairline-divided alert rows with accessible `<label>` + checkbox (`accent-color: var(--color-accent)`).
  - **Identities tab:** Google OIDC link/unlink controls + status badges; preserve Google brand mark SVG in 1 slot (allowed by Gate 30b).
  - **Billing tab:** Current plan summary + 3-column pricing tiers (`craft.md` § 9: emphasize active tier with its button and a label rather than mismatched card tints, aligned bottom buttons) + Billing Audit Ledger table + non-prod Mock Checkout modal.

### 11.12 `/login`, `/register`, `/auth/callback` — Authentication Screens
- **Scope:** Focused Auth Utility Screens (`max-width: 28rem` centered on `--color-paper` with subtle `.crt-grille` band behind card header or full-page scanline).
- **Rules:**
  - `Bungee 400` compact display title (`SIGN IN` / `REGISTER` / `IDENTITY GATEWAY`, `< 28` chars, RGB split) + `Chivo 400` subtitle.
  - `52px` square inputs (`--radius-pill: 0`, `2px` `--color-muted` border, inset `--color-focus` ring).
  - Visible `Chivo 700` sentence-case `<label>` above every field (removing `[ EMAIL ADDRESS ]` etc.).
  - Primary Ember press-physics submit button (`48px` height, `var(--shadow-card)`).
  - Secondary Google OAuth button (`48px` height, `2px` `--color-ink` border, transparent fill).
  - NIST SP 800-63B 12-character validation indicator on `/register` using `--color-accent-2` (Acid) when satisfied and `--color-muted` before.
  - Preserve all redirect validation (`startsWith('/') && !startsWith('//')`), OAuth error mappings, and `restoreSession()` logic.

---

## 12. Component Redesign Map

| Component Path | Classification | Arcade Redesign Action |
| --- | --- | --- |
| `src/app/layout.tsx` | **Restyle only** | Swap `Geist`/`Geist_Mono` for `Bungee`, `Chivo`, `Silkscreen` via `next/font/google`; update `<body>` classes to `bg-paper text-ink font-body`. |
| `src/app/globals.css` (+ new `tokens.css`, `base.css`) | **Restructure visually** | Replace `#0B0E14` grid background & `#12161F` forensic utilities with Arcade `:root` + `@theme static` tokens, CRT `grille` + `--scanline`, `overflow-x: clip`, `:focus-visible`, `prefers-reduced-motion`, and Hallmark stamp. |
| `src/components/layout/AppLayout.tsx` | **Restyle only** | Apply `--color-paper`, capped container (`max-w-[1520px]`), clean Arcade footer (no middle-dot template strings). |
| `src/components/layout/ForensicCommandRibbon.tsx` | **Restructure visually** | Preserve all state/API/auth/router wiring; remove tracked-caps `01 DOCKET` labels, `animate-pulse` dots, `backdrop-blur-md`, and `•` dividers; apply Arcade press buttons, Ember cursor active state, and `Chivo 700` sentence-case nav. |
| `src/components/layout/GlobalSearchModal.tsx` | **Restyle only** | Arcade well (`--color-paper-2`, `2px` `--color-rule`, zero `backdrop-blur`), `steps(1)` Ember cursor hover on results, native `<button>` rows for keyboard access. |
| `src/components/layout/Sidebar.tsx` | **Restyle only** | Preserve collapse/mobile drawer behavior & nav items; replace violet-cyan gradients, `rounded-xl`, `transition-all`, and `animate-pulse` with `--color-paper-2`, `2px` `--color-rule`, `4px` radius, Ember cursor active state, and `0px` badges. |
| `src/components/layout/TopNavbar.tsx` | **Restyle only** | Preserve breadcrumbs, search trigger, realtime widget slots, and dropdowns; remove `backdrop-blur-md`, violet-cyan avatar gradient, and `rounded-xl`/`rounded-2xl`, applying Arcade tokens and press physics. |
| `src/components/realtime/CollaboratorPresencePile.tsx` | **Restyle only** | Preserve `useSocket()` presence pile & hover details; restyle avatar badges and tooltip popover to `0px`/`4px` Arcade tokens (`--color-paper-2`, `--color-accent`, `--color-accent-2`, `--color-crt-c`) without `hover:scale-110` bloat. |
| `src/components/realtime/ConnectionStatusBadge.tsx` | **Restyle only** | Preserve all 5 `connectionState` mappings; replace `rounded-full` & `animate-pulse` dot with `0px` square Arcade status chip (`--color-accent-2`, `--color-accent`, `--color-crt-c`, `--color-crt-r`, `--color-muted`). |
| `src/components/realtime/LiveActivityFeed.tsx` | **Restyle only** | Preserve notifications, `markNotificationRead`, and `clearAllNotifications`; replace `#0F172A`, `rounded-xl`, `purple-400`, and `cyan-400` with `--color-paper-2`, `4px` radius, `2px` `--color-rule`, and Arcade inks. |
| `src/components/common/Button.tsx` | **Restyle only** | Implement Arcade press physics (`translate` + `--shadow-card`), `2px` `--rule-bar` border, `:focus-visible`, 3-channel disabled state, explicit `type="button"` default safety, map legacy variant props cleanly. |
| `src/components/common/Badge.tsx` | **Restyle only** | Square `0px` radius (`--radius-pill`), `Chivo 700` sentence-case untracked text, remove decorative `dot` prop rendering by default (keep prop backwards-compatible as no-op or live-state-only). |
| `src/components/common/Card.tsx` | **Restyle only** | `--color-paper-2`, `2px` `--color-rule`, `4px` radius, zero soft shadows, `Chivo 900` headers. |
| `src/components/common/Modal.tsx` | **Restyle only** | Remove `backdrop-blur-sm` and `shadow-2xl`, apply `--color-paper-2` with `2px` `--color-ink`/`--color-rule` border, optional Acid offset shadow, `:focus-visible` close button. |
| `src/components/common/Tabs.tsx` | **Restyle only** | `Chivo 700` sentence-case tabs, `2px` `--color-accent-2` active indicator, `0px` count chips. |
| `src/components/common/DemoDataBanner.tsx` | **Restyle only** | `--color-paper-2` bar with `2px` `--color-rule`, remove `[FORENSIC TELEMETRY]` uppercase bracketed eyebrow. |
| `src/components/BackendConnectionStatus.tsx` | **Restyle only** | Arcade well + press button (`Re-probe`), remove `animate-ping` infinite dots. |
| `src/components/dashboard/MetricCard.tsx` | **Restructure visually** | Remove left-stripe card look (Gate 3); render as part of an Arcade score-line column (`Silkscreen` `>= 40px` figure + `Chivo 700` label/unit) parted by `2px` `--color-rule` dividers. |
| `src/components/dashboard/RecentDecisionsTable.tsx` | **Restyle only** | Arcade menu table (`--rule-hair` rows, sentence-case `<th>`, `steps(1)` Ember cursor hover, tabular risk score). |
| `src/components/dashboard/DecisionActivityTimeline.tsx` | **Restyle only** | Recharts `AreaChart` -> clean Ember/Acid `2px` lines (`LineChart` or zero-gradient `AreaChart`), solid `--color-rule` grid, Arcade tooltip. |
| `src/components/dashboard/StatusDistributionChart.tsx` | **Restructure visually** | Replace `PieChart` donut with `data-viz.md` stacked horizontal bar + tabular legend in Arcade inks (Ember, Acid, CRT-Red, Muted) to obey `data-viz.md` while keeping data/labels intact. |
| `src/components/dashboard/RiskOverviewCard.tsx` | **Restyle only** | Flatten card-in-card nesting (Floor 4): use `--color-paper-2` container with `--rule-hair` divided items and `2px` top/left semantic accent rules (`--color-crt-r` / `--color-accent`). |
| `src/components/dashboard/CouncilActivityFeed.tsx` | **Restyle only** | Flatten card-in-card nesting via `--rule-hair` rows inside `--color-paper-2`, remove bracketed `[severity]` tags. |
| `src/components/dashboard/EvidenceCoverageChart.tsx` | **Restyle only** | Recharts horizontal `BarChart` in `--color-accent-2` (verified) vs `--color-rule` (total), `2px` data-end radius max, solid gridlines, Arcade tooltip. |
| `src/components/analytics/CategoryBarChart.tsx` | **Restyle only** | Recharts vertical `BarChart` in `--color-accent` (Ember), solid `--color-rule` gridlines, `Chivo` tabular axes. |
| `src/components/analytics/RiskDistributionChart.tsx` | **Restyle only** | Recharts vertical `BarChart` in `--color-accent-2` (Acid), solid `--color-rule` gridlines, `Chivo` tabular axes. |
| `src/components/graph/GraphCanvas.tsx` | **Restyle only** | Preserve full pan/zoom/filter/blast-depth/drawer logic; update SVG grid & node/edge colors to Arcade tokens, replace `transition-all` on edges, remove `backdrop-blur` on floating inspector, surface mobile filters. |
| `src/components/ai/AgentCard.tsx` | **Restyle only** | `--color-paper-2` well; selected state gets `--color-accent` border + `var(--shadow-card)` Acid offset; remove `animate-pulse` on static badges; keyboard-accessible button/handler. |
| `src/components/ai/CouncilExecutionTimeline.tsx` | **Restyle only** | 4-phase row with `--color-accent-2` (completed), `--color-accent` (running), `--color-paper-3` (pending); keep spinner/pulse ONLY while `isAnalyzing && stage.status === 'running'`. |
| `src/components/ai/ConsolidatedReport.tsx` | **Restyle only** | Two-player comparison panels (Acid corroborated vs CRT-Red contradictions), flatten nested cards via `--rule-hair` lists, Arcade hash bar. |
| `src/components/decisions/CreateDecisionModal.tsx` | **Restyle only** | Arcade input states (`2px` `--color-muted` border, inset focus ring, `Chivo 700` sentence-case labels), primary Ember submit. |
| `src/components/decisions/DecisionDetailDrawer.tsx` | **Restyle only** | Solid `--color-paper` backdrop (no blur), `--color-paper-2` drawer, `2px` `--color-rule` border, flattened internal wells (`--rule-hair` dividers), `8` tabs with Acid underline. |
| `src/components/evidence/EvidenceUploadZone.tsx` | **Restyle only** | `2px` dashed `--color-rule` (`--color-accent-2` on drag), progress bar animated via `transform: scaleX()` (never `width`), keyboard-accessible trigger. |
| `src/components/evidence/EvidenceDetailModal.tsx` | **Restyle only** | Arcade modal styling, `Silkscreen` confidence figure if `>= 40px` or `Chivo 900` tabular inside dense modal grid, SHA-256 mono bar. |
| `src/components/projects/ProjectCard.tsx` | **Restyle only** | `--color-paper-2` well, `2px` `--color-rule` border, `0px` tags, hover border/surface step, keyboard-accessible click target. |
| `src/components/projects/CreateProjectModal.tsx` | **Restyle only** | Arcade inputs, labels, error alert (`--color-crt-r`), and press-physics modal actions. |
| `src/components/timemachine/RevisionComparisonView.tsx` | **Restyle only** | Left stratigraphic timeline uses Ember cursor row (`steps(1)`); right diff matrix uses Two-Player comparison (CRT-Red former vs Acid stratum). |
| `src/components/whatif/ScenarioComparisonMatrix.tsx` | **Restyle only** | Selected scenario gets Ember border + Acid offset shadow; Two-Player Pros (Acid) vs Cons (CRT-Red) panels; flatten divergence strip. |
| `src/data/mockData.ts`, `src/lib/**`, `src/services/api.ts`, `src/types/index.ts`, `src/tests/**` | **Keep unchanged** | Zero logic/data-contract changes; note only that unused `unsplash.com` avatar URLs in `mockData.ts`/`api.ts` should never be rendered as `<img>` tags (Finish F9). |

---

## 13. Verification Checklist

Before any future Arcade implementation is marked complete, every item below must pass:

- [ ] **Stamp & Tokens:** Line 1 of `globals.css` contains the valid Hallmark stamp; `tokens.css` contains all 16 official Arcade CSS variables verbatim; zero raw hex/Tailwind palette defaults (`slate-*`, `amber-*`, `rose-*`, `emerald-*`, `violet-*`, `cyan-*`) remain in redesigned UI components (Floor 48 & Gate 74).
- [ ] **Fonts & CSP:** `Bungee`, `Chivo`, and `Silkscreen` load from `'self'` via `next/font/google` with zero CSP console violations under `next.config.ts` (`font-src 'self' data:`).
- [ ] **Typography Gates:** Max 1 RGB-split `Bungee` line per screen (`< 28` chars); `Silkscreen` never used under `40px` or on prose words; zero tracked-caps eyebrows (`[ ... ]`, `uppercase tracking-widest` at `<= 15px`) (Floor 54, Floor 67); `Chivo 700` sentence case on labels, nav links, and `<th>`.
- [ ] **Surfaces & CRT Grille:** `arcade: ember/grille` applied strictly (`--color-paper` aubergine ground, `2px` `--rule-bar`, `1px` `--rule-hair`, `4px` cards, `0px` tags/inputs); zero `backdrop-blur`, zero soft shadows, zero gradients on buttons, zero card-in-card nesting (Floor 4).
- [ ] **Controls & Motion:** All 8 interactive states implemented; zero `transition: all` (Floor 10a); zero `width`/`height`/`top`/`left` animations; instant `:focus-visible` Acid ring (`>= 3:1`) (Floor 26a); `prefers-reduced-motion: reduce` disables all motion (Floor 27); decorative `animate-pulse` / `animate-ping` dots removed (Gate 63).
- [ ] **Layout & Responsive:** `overflow-x: clip` on `html` and `body` (Floor 34); zero horizontal scroll from `375px` to `1920px`; `1280×800` hero fold verified on `/`; `1920×1080` container cap holds.
- [ ] **Mechanical Linter (`sloplint.mjs`):**
  - Static & render check on `/`: `node <skill-dir>/scripts/sloplint.mjs frontend/src/app/page.tsx ... --genre playful --render --url http://localhost:3000/ --kept`
  - App-screen check on workspace routes: `node <skill-dir>/scripts/sloplint.mjs frontend/src/app/<route> ... --genre playful --scope app --render --url http://localhost:3000/<route> --kept`
  - Inspect `.hallmark/compare.html` before/after screenshots across `375`, `1280`, `1440`, and `1920`.
- [ ] **Project Integrity Checks:** `npm run lint --prefix frontend`, `npm run build --prefix frontend`, `npm run test:auth --prefix frontend`, and `npm run test:api-url --prefix frontend` all pass with zero regressions.

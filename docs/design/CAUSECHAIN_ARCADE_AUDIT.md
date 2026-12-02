# CAUSECHAIN — Repository UI & Arcade Redesign Audit Report

> **Audit Scope:** Read-only inspection of `CAUSECHAIN/frontend` and root configuration  
> **Target Design System:** Hallmark Arcade — Faithful Mode (`arcade: ember/grille`, `genre: playful`, `posture: full-palette`)  
> **Status:** Audit Complete — No application source code modified; awaiting explicit approval before implementation.

---

## 1. Repository Structure Inspected

### 1.1 Root & Configuration Files Inspected
- `package.json` — Root workspace scripts (`dev`, `build`, `typecheck`, `test:db`) and `concurrently ^9.1.2`.
- `frontend/package.json` — Next.js `16.4.6`, React `19.3.0`, Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`), `lucide-react ^1.73.0`, `recharts ^3.10.1`, `socket.io-client ^4.8.4`, `framer-motion ^14.14.0` (installed, zero imports observed in `frontend/src`).
- `frontend/next.config.ts` — Enables `cacheComponents: true`, `partialPrefetching: true`, `@tailwindcss/turbopack`, `/api/:path*` rewrites, and strict CSP headers (`font-src 'self' data:`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' blob: data:`).
- `frontend/eslint.config.mjs` — Next.js core-web-vitals + TypeScript ESLint config.
- `frontend/AGENTS.md` — Next.js version notice.

### 1.2 App Router Pages Inspected (`frontend/src/app/` — 14 Routes)
- `frontend/src/app/layout.tsx` & `frontend/src/app/globals.css`
- `frontend/src/app/page.tsx` (`/`)
- `frontend/src/app/dashboard/page.tsx` (`/dashboard`)
- `frontend/src/app/projects/page.tsx` (`/projects`)
- `frontend/src/app/decisions/page.tsx` (`/decisions`)
- `frontend/src/app/evidence/page.tsx` (`/evidence`)
- `frontend/src/app/graph/page.tsx` (`/graph`)
- `frontend/src/app/ai-council/page.tsx` (`/ai-council`)
- `frontend/src/app/analytics/page.tsx` (`/analytics`)
- `frontend/src/app/time-machine/page.tsx` (`/time-machine`)
- `frontend/src/app/what-if/page.tsx` (`/what-if`)
- `frontend/src/app/settings/page.tsx` (`/settings`)
- `frontend/src/app/login/page.tsx` (`/login`)
- `frontend/src/app/register/page.tsx` (`/register`)
- `frontend/src/app/auth/callback/page.tsx` (`/auth/callback`)

### 1.3 Components, Libraries & Services Inspected (`frontend/src/`)
- **Layout (6):** `AppLayout.tsx`, `ForensicCommandRibbon.tsx`, `GlobalSearchModal.tsx`, `Sidebar.tsx`, `TopNavbar.tsx`, `BackendConnectionStatus.tsx`
- **Common (6):** `Badge.tsx`, `Button.tsx`, `Card.tsx`, `DemoDataBanner.tsx`, `Modal.tsx`, `Tabs.tsx`
- **Dashboard (7):** `CouncilActivityFeed.tsx`, `DecisionActivityTimeline.tsx`, `EvidenceCoverageChart.tsx`, `MetricCard.tsx`, `RecentDecisionsTable.tsx`, `RiskOverviewCard.tsx`, `StatusDistributionChart.tsx`
- **Analytics (2):** `CategoryBarChart.tsx`, `RiskDistributionChart.tsx`
- **Domain Modules (12):** `ai/AgentCard.tsx`, `ai/ConsolidatedReport.tsx`, `ai/CouncilExecutionTimeline.tsx`, `decisions/CreateDecisionModal.tsx`, `decisions/DecisionDetailDrawer.tsx`, `evidence/EvidenceDetailModal.tsx`, `evidence/EvidenceUploadZone.tsx`, `graph/GraphCanvas.tsx`, `projects/CreateProjectModal.tsx`, `projects/ProjectCard.tsx`, `timemachine/RevisionComparisonView.tsx`, `whatif/ScenarioComparisonMatrix.tsx`
- **Realtime (3):** `realtime/CollaboratorPresencePile.tsx`, `realtime/ConnectionStatusBadge.tsx`, `realtime/LiveActivityFeed.tsx`
- **Auth, Config, Services & Types:** `lib/auth/authContext.tsx`, `lib/auth/apiClient.ts`, `lib/auth/tokenManager.ts`, `lib/config/apiUrl.ts`, `lib/realtime/SocketContext.tsx`, `services/api.ts`, `types/index.ts`

---

## 2. Existing Design-System Assessment

### 2.1 Verified Observations
1. **Two Divergent Visual Layers in the Repo:**
   - **Active Application Chrome (`ForensicCommandRibbon` + `globals.css` + pages):** Uses a dark slate/navy "Forensic Terminal" look (`#0B0E14`, `#0D0F14`, `#12161F`, `#131720`, `#161B26`, `#1E2638`/`#262F3E`) with `amber-400`/`amber-500` primary accents, `emerald-400`/`rose-400`/`blue-400` status accents, `Geist` + `Geist_Mono`, `2px–4px` border radii, and heavy `font-mono` `[ BRACKETED UPPERCASE ]` prefixes.
   - **Legacy Unmounted Chrome (`Sidebar.tsx`, `TopNavbar.tsx`, `realtime/*`):** Uses a generic AI-SaaS template look (`#0D1222`, `#11182A`, `rounded-xl`/`rounded-2xl`, `from-violet-600 via-indigo-600 to-cyan-500` gradients, `backdrop-blur-md`). Confirmed via codebase search that neither `Sidebar.tsx` nor `TopNavbar.tsx` is imported by `AppLayout.tsx` or any route.
2. **Underutilized CSS Tokens:** `globals.css` defines `--color-brand-*` tokens inside `@theme`, yet nearly all components hardcode literal hex colors (`bg-[#131720]`, `border-[#262F3E]`, `bg-[#0D0F14]`) and raw Tailwind palette utilities (`amber-*`, `slate-*`, `rose-*`, `emerald-*`, `blue-*`).
3. **Font System:** `layout.tsx` loads `Geist` and `Geist_Mono` via `next/font/google`, and components apply `font-mono` globally even to prose wrappers, labels, buttons, and table headers.
4. **Hallmark Gate Conflicts Observed in Current UI:**
   - **Floor 48 (Literal colours):** Widespread hex literals (`#131720`, `#262F3E`, `#0D0F14`, `#161B26`, etc.) and raw palette utilities outside `:root`.
   - **Floor 54 & 67 (Eyebrows & tracked caps):** Extensive `[ VECTOR 01 // ... ]`, `[ 01 TEAM REVIEWERS ]`, `text-[10px] uppercase tracking-widest` labels on section heads, tabs, badges, and table headers.
   - **Gate 64 (Mono as costume):** `font-mono` applied at page root (`<div className="space-y-4 font-mono">`) on nearly every screen, forcing non-code labels and headings into monospace.
   - **Floor 10a (`transition: all`):** Observed in `Sidebar.tsx` (`transition-all`), `TopNavbar.tsx` (`transition-all`), `GraphCanvas.tsx` L293 (`transition-all` on `<g>` edges), `EvidenceUploadZone.tsx` L112 (`transition-all` animating `width`), and `settings/page.tsx` L734 (`transition-all`).
   - **Floor 34 (`overflow-x: clip`):** Missing from `html` and `body` in `globals.css` / `layout.tsx`.
   - **Floor 26a & 27 (`:focus-visible` & `prefers-reduced-motion`):** Several custom clickable `<div>` elements (`GlobalSearchModal`, `DecisionsPage` docket items, `AgentCard`, `ProjectCard`, `RevisionComparisonView`, `ScenarioComparisonMatrix`, `EvidenceUploadZone`) lack native button/focus-visible semantics; no `prefers-reduced-motion` fallback exists in `globals.css`.
   - **Floor 4 (Card inside a card):** Present in `RiskOverviewCard.tsx`, `CouncilActivityFeed.tsx`, `ConsolidatedReport.tsx`, `DecisionDetailDrawer.tsx`, `DecisionsPage` right dossier pane, and `settings/page.tsx` billing/identity panels.
   - **Gate 63 (Template punctuation & decorative pulsing dots):** Middle dots (`•`) join metadata strings across `AppLayout`, `ForensicCommandRibbon`, `RecentDecisionsTable`, `EvidenceVaultPage`, `ConsolidatedReport`, `TimeMachinePage`; `animate-pulse` / `animate-ping` dots sit on static status banners across 7+ pages.
   - **Floor 63 / 11 / 29 / Glassmorphism:** `backdrop-blur` used on `Modal.tsx`, `GlobalSearchModal.tsx`, `DecisionDetailDrawer.tsx`, `ForensicCommandRibbon.tsx` mobile backdrop, `GraphCanvas.tsx` drawer, and `settings/page.tsx` checkout modal.

### 2.2 Recommendations
- Adopt **Hallmark Arcade (`ember/grille`)** cleanly via `tokens.css` + `base.css` (imported after `@import "tailwindcss";`), mapping all surfaces, inks, borders, shadows, and typography to official Arcade OKLCH variables while keeping semantic data roles (`--color-error`, `--color-success`, `--color-info`) derived strictly from Arcade's CRT palette (`--color-crt-r`, `--color-accent-2`, `--color-crt-c`).
- Treat `/` as a true Hallmark marketing/entry page (`Bungee` hero + `Silkscreen` score-line + Arcade menu table) and the 10 workspace routes as `--scope app` workbenches where Arcade lends its palette, faces, press physics, and cursor-row mechanics without restricting dense operational tables/forms.

---

## 3. Screen-by-Screen Findings

| # | Route & File Path | Existing Layout & Components | Current Typography & Colors | Visual Weaknesses | Arcade Adaptation Proposal | Functionality to Preserve | Responsive Concerns | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **`/`** `frontend/src/app/page.tsx` | Sticky header + masthead box + 3 rail cards + 3×3 subsystem card grid + `BackendConnectionStatus` + footer. | `Geist Mono` root, `Geist` prose; `#0D0F14` / `#131720` / `#262F3E`, `amber-400/500`, `emerald-400`, `cyan-400`. | Stock SaaS card wall (9 identical cards + 3 rail cards); `v3.4.1` badge (Gate 66); `[ 01 ... ]` bracketed CTAs (Floor 67); slow scroll past hero fold (`1280×800`). | **Marquee/Stage Hero** visible within `1280×800`: `Bungee` RGB-split `h1`, 1-sentence `Chivo` lede, `Silkscreen` `>=40px` live score-line (`DEMO_PROJECTS`, decisions, evidence counts), 1 Ember CTA; replace 9-card grid with **Arcade Menu Table** (`steps(1)` hover) + Two-Player capabilities band + `BackendConnectionStatus`. | Links to `/dashboard`, `/projects`, `/decisions`, `/graph`, `/evidence`, `/ai-council`, `/time-machine`, `/what-if`, `/analytics`; live `BackendConnectionStatus` health probe. | 3-col grid at `md` (`2`-col) leaves 1 orphan card (9 items); Arcade Menu table eliminates orphan grid cells on tablet/mobile. | **P1 (High)** |
| 2 | **`/dashboard`** `frontend/src/app/dashboard/page.tsx` | `AppLayout` + advisory bar + 3 strategic vector cards + 12-col split (`7` left: `RecentDecisionsTable`, `DecisionActivityTimeline`; `5` right: `RiskOverviewCard`, `StatusDistributionChart`, `CouncilActivityFeed`) + `CreateDecisionModal`. | `font-mono` wrapper, `font-sans` descriptions; `#12161F`/`#1E2638`, `rose`/`emerald`/`amber` borders. | `[ VECTOR 01 // ... ]` eyebrows (Floor 54/67); decorative `animate-pulse` dot; 3 equal vector cards; nested cards inside `RiskOverviewCard` & `CouncilActivityFeed`; Recharts gradients/donut. | Advisory strip + 3-col **Arcade Score Line** (`Silkscreen` `40px+` figure per vector + `Chivo` label & Acid-underlined link) + flattened `RecentDecisionsTable` (cursor hover) + restyled charts & feeds. | `selectedProject` & `dateRange` state, `CreateDecisionModal` open/create prepending to `decisions`, cross-links to `/ai-council`, `/evidence`, `/decisions`. | Filter `<select>`s + button wrap tightly below `sm`; ensure `36px` uniform control height and `minmax(0,1fr)` grid safety. | **P1 (High)** |
| 3 | **`/projects`** `frontend/src/app/projects/page.tsx` | `AppLayout` + live/demo banner + header + filter/view toolbar + `ProjectCard` 2-col grid OR table + `CreateProjectModal`. | `font-mono` page, `font-sans` titles; `#131720`/`#161B26`/`#262F3E`, `amber`/`emerald`. | Pulsing status dot; `Badge` with decorative `dot`; soft `shadow-md` on cards; `h1` with icon box tile (Gate 3). | Arcade header (`Chivo 900`, no icon box), clean filter toolbar (`36px`), `ProjectCard` wells (`--color-paper-2`, `2px` `--color-rule`, `4px` radius), Arcade menu table with Ember cursor hover. | Auth-aware `fetchProjects()` vs `DEMO_PROJECTS` fallback, search/category/sort filtering, `grid`/`table` toggle, `Load Demo Workspaces` button, row/card click -> `/decisions?project=<id>`, `CreateProjectModal`. | Table horizontal scroll on `< 640px`: pin workspace name + open button or stack cleanly on phone (F25). | **P2 (Medium)** |
| 4 | **`/decisions`** `frontend/src/app/decisions/page.tsx` | `AppLayout` (`Suspense`) + status tabs + search/domain/sort bar + 12-col workbench (`5` list of clickable `<div>`s + `7` embedded dossier) + `DecisionDetailDrawer` + `CreateDecisionModal`. | `font-mono` root, `font-sans` titles; `#131720`/`#161B26`/`#181F2B`, `amber`/`emerald`/`rose`. | Nested boxes inside right dossier; clickable `<div>` docket cards lack keyboard focus semantics; 3 filled colored buttons in dossier footer (`outline`, `danger` rose-700, `emerald` emerald-600 — F4). | Left list rows as keyboard-accessible buttons with **Ember cursor row** (`--color-accent` / `--color-accent-ink` on `steps(1)`) for `selectedDecision`; flattened right dossier using `--rule-hair` sections; 1 primary Ember button (`Endorse decision`) + secondary outlines. | `?selected=` & `?create=true` query param sync, live `fetchDecisionsByProject` with demo fallback, 5 status tabs, search/category/sort, `handleStatusChange`, `DecisionDetailDrawer` 8-tab folio, `CreateDecisionModal`. | On `< 1024px` right dossier hides and taps open `DecisionDetailDrawer`—preserve this; ensure tab strip scrolls horizontally cleanly. | **P1 (High)** |
| 5 | **`/evidence`** `frontend/src/app/evidence/page.tsx` | `AppLayout` + banner + header (`verifiedPct%`) + `EvidenceUploadZone` + filter bar + Chain-of-Custody table + `EvidenceDetailModal`. | `font-mono` root; `#131720`/`#161B26`/`#262F3E`, `emerald`/`amber`/`rose`/`blue`. | Nested `div` icon tiles inside table rows; tracked-caps `<th>`; `•` middle-dot joins; `EvidenceUploadZone` animates `width` (Floor 10a) and uses clickable `<div>`. | Header with `Silkscreen` `>=40px` corroborated `%` (or clean `Chivo` tabular readout); `EvidenceUploadZone` with `2px` dashed `--color-rule` & `scaleX()` progress; Arcade menu table with `steps(1)` hover. | `fetchProjectEvidence` live load + `DEMO_EVIDENCE` fallback, drag/drop & file picker upload simulation (`onUploaded`), search/type/status filters, `EvidenceDetailModal` open/close. | 7-column table overflows on mobile; ensure horizontal scroll or F25 mobile column pinning (Exhibit + Inspect). | **P2 (Medium)** |
| 6 | **`/graph`** `frontend/src/app/graph/page.tsx` | `AppLayout` + `DemoDataBanner` + header + `GraphCanvas` (700px tall) + 3 analytical note cards. | `font-mono` root; `#0A0D13` SVG stage, `#131720` cards, `blue`/`amber`/`rose`/`emerald`. | Icon box in header; `animate-pulse` status dot; `hidden lg:flex` hides node-type filters on `<1024px`; `transition-all` on SVG edges; `backdrop-blur` on floating node drawer; 3 bordered footer boxes. | `.crt-grille` subtle backdrop on `GraphCanvas` stage (`--color-paper`), Arcade SVG node/edge colors, solid `--color-paper-2` inspector drawer with `2px` rule, hairline-divided 3-col analytical notes below. | `fetchProjectGraph`, pan/zoom/reset, search filter, node-type filter, `blastDepth` slider (1–6 hops BFS), node selection halo + edge highlighting, node inspector navigation to `/decisions` & `/evidence`. | Surface node-type filter on mobile/tablet; adjust `h-[700px]` to `h-[70dvh] min-h-[480px]` so phone screens aren't trapped. | **P2 (Medium)** |
| 7 | **`/ai-council`** `frontend/src/app/ai-council/page.tsx` | `AppLayout` + Live/Demo toggle strip + header (model `<select>` + run button) + 4 `AgentCard`s + `CouncilExecutionTimeline` + mandate bar + active agent findings + `ConsolidatedReport`. | `font-mono` root, `font-sans` prose; `#131720`/`#0D0F14`/`#262F3E`, `amber`/`emerald`/`rose`. | Bracketed `[ WORKSPACE ]:`, `[ TARGET ADR ]:`, `[ INQUEST DOSSIER: ... ]`, `[ CONFIDENCE: ... ]` caps (Floor 67); `⚡`/`🧪` emojis in `<select>` options (Floor 30a); static pulsing dots; nested card boxes. | Remove emojis & bracketed caps; `AgentCard` wells with `var(--shadow-card)` on active officer; `CouncilExecutionTimeline` in Acid/Ember; Two-Player `ConsolidatedReport` (Acid vs CRT-Red). | `fetchProjects` / `fetchDecisionsByProject`, `deliberateAICouncilStream` SSE streaming (`agent_start`, `agent_complete`, `synthesis_complete`, `council_complete`, `error`), `useLiveGemini` toggle, `runSimulatedDeliberation`, mandate input, agent tab selection. | Mandate row & header selects stack cleanly on `< 640px`; ensure `AgentCard` 4-col grid steps `1 -> 2 -> 4`. | **P1 (High)** |
| 8 | **`/analytics`** `frontend/src/app/analytics/page.tsx` | `AppLayout` + banner + header (range `<select>` + CSV/PDF export) + 4 `MetricCard`s + 2 chart rows (`2+1`, `1+1`) + `EvidenceCoverageChart`. | `font-mono` root; `#12161F`/`#131720`/`#1E2638`, `amber`/`emerald`/`rose`. | 4 `MetricCard`s with colored left stripes (Gate 3); 2 filled-looking export buttons (`outline` + `primary`); Recharts pie/donut & gradients; bracketed chart titles `[ DOMAIN DISTRIBUTION // ... ]`. | Replace 4 `MetricCard` tiles with an **Arcade Score Line** (`Silkscreen` `>=40px` figures + `2px` vertical `--color-rule` dividers); restyle all 5 charts to Arcade inks/solid rules (`StatusDistributionChart` as stacked bar). | `fetchProjectAnalytics` live metrics vs `getDecisionStats`/`getEvidenceStats` fallback, `timeRange` state, `handleExport` CSV/PDF feedback notice. | `MetricCard` score line wraps cleanly (`1 -> 2 -> 4` cols) resetting dividers per breakpoint; Recharts containers stay `min-width: 0`. | **P2 (Medium)** |
| 9 | **`/time-machine`** `frontend/src/app/time-machine/page.tsx` | `AppLayout` + `DemoDataBanner` + header + `RevisionComparisonView` (`4` left timeline + `8` right field-by-field diff). | `font-mono` root; `#131720`/`#161B26`, `amber`/`rose`/`emerald`. | Clickable `<div>` strata nodes without keyboard focus; middle-dot header separator; nested cards inside diff matrix. | Left timeline uses semantic buttons with **Ember cursor row** on active stratum; right diff matrix styled as **Two-Player Comparison** (CRT-Red former state vs Acid stratum state). | `fetchProjects` -> `fetchDecisionsByProject` -> `fetchDecisionRevisions` live load + `DEMO_REVISIONS` fallback, stratum selection, `previousRev` pairing, `reasoningDiff` added/removed display. | Stack `4 + 8` columns cleanly on `< 1024px` (`grid-cols-1 lg:grid-cols-12`); diff side-by-side stacks at `< md`. | **P2 (Medium)** |
| 10 | **`/what-if`** `frontend/src/app/what-if/page.tsx` | `AppLayout` + telemetry banner + header (`[ SIMULATOR: READY ]`) + `ScenarioComparisonMatrix` (header + ASCII tree bar + 3 scenario cards + detail pros/cons + `Modal`). | `font-mono` root; `#131720`/`#0D0F14`, `amber`/`emerald`/`rose`. | Pulsing status indicators; `[ BASELINE ADR: ... ]` & `[ DIVERGENCE ]:` tracked-caps; ASCII box-drawing bar; clickable `<div>` scenario cards; nested pros/cons cards. | Selected scenario card gets Ember border + `var(--shadow-card)` Acid offset; Pros vs Cons formatted as **Two-Player Comparison** (Acid vs CRT-Red); clean divergence summary row. | `fetchDecisionScenarios` live load + `DEMO_SCENARIOS` fallback, `apiCreateScenario` POST + local fallback, scenario selection, `Modal` form submission & reset. | 3-col scenario grid stacks `1 -> 3`; ensure modal inputs & buttons follow `36–40px` app-screen sizing. | **P2 (Medium)** |
| 11 | **`/settings`** `frontend/src/app/settings/page.tsx` | `AppLayout` + `DemoDataBanner` + header + 5 tabs (`team`, `ai`, `notifications`, `identities`, `billing`) + inline mock Razorpay modal. | `font-mono` root, `font-sans` descriptions; `#131720`/`#0D0F14`/`#161B26`, `amber`/`emerald`/`rose`. | `[ 01 TEAM REVIEWERS ]` bracketed tabs & `<th>`s (Floor 67); `window.confirm()` on unlink/cancel; `transition-all` on billing cards; inline modal with `backdrop-blur-sm`; `Save Preferences` prints local notice on unrelated tabs. | Clean `Chivo 700` sentence-case tabs with Acid underline; Arcade tables for Team & Billing Ledger; pricing tiers aligned at bottom (`craft.md` § 9) with Ember active-button emphasis; native `<Modal>` styling for mock checkout. | `?tab=` URL param sync, `teamMembers` invite, `geminiModel`/`temperature` controls, `fetchLinkedIdentities`, `initiateGoogleLink`, `unlinkFederatedIdentity`, `fetchBillingPlans`, `fetchUserSubscription`, `createBillingOrder`, `window.Razorpay` & non-prod `MOCK` verification, `cancelBillingSubscription`. | 5-tab bar scrolls horizontally on mobile; 3-col billing cards stack cleanly `1 -> 3`; billing audit table needs horizontal scroll wrapper (present). | **P2 (Medium)** |
| 12 | **`/login`** `frontend/src/app/login/page.tsx` | Centered `max-w-md` card on `#0D0F14` with brand header, error alert, email/password form, Google OIDC button, `/register` link. | `font-mono` root; `#131720`/`#0D0F14`/`#262F3E`, `amber-500`, `rose`. | `[ EMAIL ADDRESS ]`, `[ AUTHENTICATE TERMINAL ]` bracketed tracked-caps labels (Floor 67); input height ~`34px` (`py-2`) vs Arcade `52px` standard on auth pages. | `Bungee 400` RGB-split heading (`Terminal access`), `Chivo 700` sentence-case labels, `52px` square inputs (`--radius-pill: 0`, `2px` `--color-muted` border, inset Acid focus ring), `48px` Ember press-physics submit CTA + Google OIDC secondary button. | `useAuth().login()`, `initiateGoogleLogin(redirectUrl)`, OAuth query error mapping (`OAUTH_ACCOUNT_LINK_REQUIRED`, etc.), safe relative redirect guard, `clearError()`. | Centered `max-w-md` fits `375px` cleanly; `>= 16px` input font prevents iOS Safari auto-zoom. | **P1 (High)** |
| 13 | **`/register`** `frontend/src/app/register/page.tsx` | Centered `max-w-md` card with brand header, error alert, name/email/password/confirm form, NIST 12-char check, `/login` link. | `font-mono` root; `#131720`/`#0D0F14`/`#262F3E`, `amber-500`, `emerald-400`. | `[ FULL LEGAL / ARCHITECT NAME ]` bracketed caps labels; `NIST SP 800-63B` pill; compact inputs. | Matching Arcade auth surface (`52px` square inputs, `Chivo 700` labels, Ember press-physics primary button, Acid `>=12 chars` NIST policy indicator). | NFC normalization & 12-char minimum validation, password match check, `useAuth().register()`, redirect to `/dashboard`. | Fits `375px`; `16px` input font size prevents mobile zoom. | **P1 (High)** |
| 14 | **`/auth/callback`** `frontend/src/app/auth/callback/page.tsx` | Centered `max-w-md` OIDC status/error card. | `font-mono` root; `#131720`/`#0D0F14`, `amber-400`, `rose`. | Bracketed `[ VALIDATING ... ]` status strings & uppercase pill. | Arcade well (`--color-paper-2`, `2px` `--color-rule`), `Bungee` compact title, `Chivo` status copy, Ember `Return to login` button on error. | `searchParams` parsing (`error`, `success`, `redirect`), OAuth error mapping, `restoreSession()`, safe redirect guard (`router.replace`). | Fits `375px` cleanly. | **P3 (Low)** |

---

## 4. Component-Level Findings

### 4.1 Classification Summary (All 36 Components in `frontend/src/components/`)

| Classification | Count | Components |
| --- | --- | --- |
| **Keep unchanged** | 0 (UI) + all non-UI (`lib/`, `services/`, `data/`, `types/`, `tests/`) | Logic/services/auth/socket providers remain untouched; every rendered UI component requires at least token migration away from hardcoded hex colors (`Floor 48`). |
| **Restyle only** | 33 | `layout/AppLayout.tsx`, `layout/GlobalSearchModal.tsx`, `layout/Sidebar.tsx`, `layout/TopNavbar.tsx`, `realtime/CollaboratorPresencePile.tsx`, `realtime/ConnectionStatusBadge.tsx`, `realtime/LiveActivityFeed.tsx`, `BackendConnectionStatus.tsx`, `common/Badge.tsx`, `common/Button.tsx`, `common/Card.tsx`, `common/DemoDataBanner.tsx`, `common/Modal.tsx`, `common/Tabs.tsx`, `dashboard/CouncilActivityFeed.tsx`, `dashboard/DecisionActivityTimeline.tsx`, `dashboard/EvidenceCoverageChart.tsx`, `dashboard/RecentDecisionsTable.tsx`, `dashboard/RiskOverviewCard.tsx`, `analytics/CategoryBarChart.tsx`, `analytics/RiskDistributionChart.tsx`, `graph/GraphCanvas.tsx`, `ai/AgentCard.tsx`, `ai/ConsolidatedReport.tsx`, `ai/CouncilExecutionTimeline.tsx`, `decisions/CreateDecisionModal.tsx`, `decisions/DecisionDetailDrawer.tsx`, `evidence/EvidenceDetailModal.tsx`, `evidence/EvidenceUploadZone.tsx`, `projects/CreateProjectModal.tsx`, `projects/ProjectCard.tsx`, `timemachine/RevisionComparisonView.tsx`, `whatif/ScenarioComparisonMatrix.tsx` |
| **Restructure visually** | 3 | `layout/ForensicCommandRibbon.tsx` (remove tracked-caps phase codes, middle dots, blur, pulsing dots; keep all 3-tier routes/dropdowns/drawer), `dashboard/MetricCard.tsx` (convert left-striped card into Arcade score-line figure unit), `dashboard/StatusDistributionChart.tsx` (replace Recharts `PieChart` with `data-viz.md` stacked horizontal bar + tabular legend in future dashboard phase) |
| **Needs further investigation** | 0 | *Resolved: `Sidebar.tsx`, `TopNavbar.tsx`, and all 3 `realtime/*` components are approved for in-place Arcade restyling without merging or deleting.* |

### 4.2 Notable Component Audit Details
- **`Button.tsx`:** Currently defines 9 variants (`primary`, `secondary`, `outline`, `ghost`, `danger`, `cyan`, `ochre`, `emerald`, `blueprint`) with `rounded-[2px]` and `active:translate-y-px`. To preserve all caller props without touching callers unnecessarily, keep the TypeScript `ButtonVariant` union intact while routing visual tokens to Arcade's two-ink press-physics system (`primary`/`ochre`/`cyan` -> Ember filled + Acid offset; `secondary`/`outline`/`ghost` -> transparent/paper-3 + `2px` border; `danger` -> CRT-Red outline/fill).
- **`Modal.tsx` & `DecisionDetailDrawer.tsx`:** Both lock body scroll via `document.body.style.overflow = 'hidden'` and bind `Escape`. Neither implements focus trapping (`inert` or tab-cycling) yet—adding light focus restoration and removing `backdrop-blur-sm` improves accessibility and Arcade fidelity.
- **`GraphCanvas.tsx`:** Self-contained interactive SVG explorer (`510` lines) with pan, zoom, search, type filters, BFS `blastDepth` calculation, and node drawer. Preserving its coordinate math and state logic while swapping inline hex colors (`#0A0D13`, `#131720`, `#161B26`, `#F59E0B`, `#10B981`, `#F43F5E`, `#3B82F6`) for CSS custom properties or Arcade hex/OKLCH equivalents + removing `transition-all` on line 293 keeps risk minimal.

---

## 5. File Paths Requiring Future Changes

*(Proposed scope only — zero files edited in this audit.)*

### 5.1 Core Design System & Config (Must Confirm Font/CSP Approach)
- `frontend/src/app/tokens.css` *(New file via `theme.mjs scaffold arcade` + Tailwind v4 `@theme static`)*
- `frontend/src/app/base.css` *(New file via `theme.mjs scaffold arcade`)*
- `frontend/src/app/globals.css`
- `frontend/src/app/layout.tsx`
- `design.md` *(Optional root lock file per `design-md.md` for multi-page redesign)*

### 5.2 Layout, Realtime & Shared Primitives (Phase 2 Scope)
- `frontend/src/components/layout/AppLayout.tsx`
- `frontend/src/components/layout/ForensicCommandRibbon.tsx`
- `frontend/src/components/layout/GlobalSearchModal.tsx`
- `frontend/src/components/layout/Sidebar.tsx` *(Restyle in place; keep separate)*
- `frontend/src/components/layout/TopNavbar.tsx` *(Restyle in place; keep separate)*
- `frontend/src/components/realtime/CollaboratorPresencePile.tsx` *(Restyle in place)*
- `frontend/src/components/realtime/ConnectionStatusBadge.tsx` *(Restyle in place)*
- `frontend/src/components/realtime/LiveActivityFeed.tsx` *(Restyle in place)*
- `frontend/src/components/common/Button.tsx`
- `frontend/src/components/common/Badge.tsx`
- `frontend/src/components/common/Card.tsx`
- `frontend/src/components/common/Modal.tsx`
- `frontend/src/components/common/Tabs.tsx`
- `frontend/src/components/common/DemoDataBanner.tsx`
- `frontend/src/components/BackendConnectionStatus.tsx` *(Future landing-page phase)*

### 5.3 Pages & Domain Components
- `frontend/src/app/page.tsx`
- `frontend/src/app/dashboard/page.tsx` + `frontend/src/components/dashboard/*.tsx` (7 files)
- `frontend/src/app/projects/page.tsx` + `frontend/src/components/projects/*.tsx` (2 files)
- `frontend/src/app/decisions/page.tsx` + `frontend/src/components/decisions/*.tsx` (2 files)
- `frontend/src/app/evidence/page.tsx` + `frontend/src/components/evidence/*.tsx` (2 files)
- `frontend/src/app/graph/page.tsx` + `frontend/src/components/graph/GraphCanvas.tsx`
- `frontend/src/app/ai-council/page.tsx` + `frontend/src/components/ai/*.tsx` (3 files)
- `frontend/src/app/analytics/page.tsx` + `frontend/src/components/analytics/*.tsx` (2 files)
- `frontend/src/app/time-machine/page.tsx` + `frontend/src/components/timemachine/RevisionComparisonView.tsx`
- `frontend/src/app/what-if/page.tsx` + `frontend/src/components/whatif/ScenarioComparisonMatrix.tsx`
- `frontend/src/app/settings/page.tsx`
- `frontend/src/app/login/page.tsx`, `frontend/src/app/register/page.tsx`, `frontend/src/app/auth/callback/page.tsx`

### 5.4 Confirmed Resolution of Previously Unmounted Shell & Realtime Files
- `frontend/src/components/layout/Sidebar.tsx`, `frontend/src/components/layout/TopNavbar.tsx`, `frontend/src/components/realtime/CollaboratorPresencePile.tsx`, `frontend/src/components/realtime/ConnectionStatusBadge.tsx`, and `frontend/src/components/realtime/LiveActivityFeed.tsx` — **Approved for Phase 2 in-place Arcade restyling** (preserving their existing component boundaries and intended usage).

---

## 6. Features and Functionality to Preserve

### 6.1 Routes & Navigation Links
- All 14 Next.js routes (`/`, `/dashboard`, `/projects`, `/decisions`, `/evidence`, `/graph`, `/ai-council`, `/analytics`, `/time-machine`, `/what-if`, `/settings`, `/login`, `/register`, `/auth/callback`) and query params (`/decisions?selected=<id>`, `/decisions?create=true`, `/decisions?project=<id>`, `/settings?tab=<tab>`, `/login?redirect=<path>&error=<code>`).
- `ForensicCommandRibbon` workspace switcher dropdown (`fetchProjects()` when authenticated, `DEMO_PROJECTS` otherwise), global search modal (`Ctrl+K` / `Cmd+K`, `Escape`), and mobile slide-over drawer.

### 6.2 Form Submissions & Validation
- `/login`: Email/password submission via `useAuth().login()`, relative open-redirect sanitization, error state clearing on input change.
- `/register`: Name/email/password/confirm validation including NIST SP 800-63B 12-char NFC-normalized check and `useAuth().register()`.
- `CreateProjectModal`: Dual-mode live `createProject()` (when `isAuthenticated`) vs demo fallback.
- `CreateDecisionModal`: Dynamic `assumptions[]` add/remove inputs, rejected alternative fields, `onCreated` callback.
- `EvidenceUploadZone`: Drag-and-drop + hidden `<input type="file">` click trigger + upload progress simulation (`onUploaded`).
- `ScenarioComparisonMatrix`: Modal branching form (`apiCreateScenario` live POST + local fallback).
- `/ai-council`: Mandate input + workspace/ADR/Gemini-mode `<select>` controls.
- `/settings`: Team invite, Gemini model/temperature state, notification alert checkboxes, Google identity link/unlink, subscription checkout & cancellation.

### 6.3 API Requests, Auth, & RBAC
- `src/lib/auth/tokenManager.ts` (in-memory closure JWT only; zero `localStorage`/`sessionStorage`/`document.cookie`), `tokenRefreshCoordinator.ts` (single-flight refresh), `apiClient.ts` (Bearer injection + safe idempotent-only 401 retry), and `apiUrl.ts` (strict HTTPS validation in production).
- All `src/services/api.ts` endpoints: `/api/health`, `/api/projects`, `/api/projects/:id/decisions`, `/api/projects/:id/graph`, `/api/projects/:id/revisions`, `/api/projects/:id/scenarios`, `/api/projects/:id/analytics`, `/api/projects/:id/search`, `/api/projects/:id/evidence`, `/api/projects/:id/ai-council/deliberate` (SSE stream), `/api/auth/*`, and `/api/billing/*`.
- Razorpay Checkout SDK (`window.Razorpay`) + non-prod explicit `MOCK` payment verification guard (`process.env.NODE_ENV !== 'production'`).

### 6.4 Realtime, Graph, Charts, & Overlays
- **SSE Streaming (`/ai-council`):** `deliberateAICouncilStream` handling `agent_start`, `agent_complete`, `synthesis_complete`, `council_complete`, `error` + abort ref cleanup.
- **Socket.IO (`SocketContext.tsx`):** Auto-connect on `isAuthenticated`, `project:join`, `events:sync`, `presence:*`, notification queue bounded to 50 items.
- **Graph (`GraphCanvas.tsx`):** Pan (`mousedown`/`mousemove`/`mouseup`), zoom (`0.5–2.0`, reset), search + type filters, `blastDepth` BFS reachability (`1–6` hops), node detail drawer + `/decisions` & `/evidence` routing.
- **Charts (`recharts`):** Interactive `<Tooltip>` hover readouts and `<ResponsiveContainer>` resizing across all 5 chart components.
- **Modals & Drawers:** `Modal.tsx` (`Escape`, backdrop click, body scroll lock), `GlobalSearchModal.tsx` (debounced `250ms` `searchProject` live query + `DEMO_*` fallback), `DecisionDetailDrawer.tsx` (8-tab switching + status mutations), `EvidenceDetailModal.tsx`.

---

## 7. Risks and Dependencies

1. **CSP Font Blocking Risk (`frontend/next.config.ts` L9–11):** `font-src 'self' data:` and `style-src 'self' 'unsafe-inline'` strictly disallow `https://fonts.googleapis.com` and `https://fonts.gstatic.com`. **Mitigation:** Load `Bungee`, `Chivo`, and `Silkscreen` exclusively via `next/font/google` in `layout.tsx` (self-hosted by Next.js) rather than `<link>` tags from `arcade.md` Build hint.
2. **Standalone Shell & Realtime Components (`Sidebar.tsx`, `TopNavbar.tsx`, `realtime/*`):** Confirmed to stay separate and unmerged with `ForensicCommandRibbon.tsx`; restyled in Phase 2 so all shell/realtime variants match the Arcade system cleanly.
3. **`StatusDistributionChart` Pie vs Stacked Bar (`data-viz.md`):** Confirmed for the future dashboard phase: convert `PieChart` -> stacked horizontal bar aligned to `data-viz.md` (untouched in Phase 2).
4. **Unused `framer-motion` & External Avatar Strings:** `framer-motion ^14.14.0` adds unused dependency weight (do not modify `package.json` without approval); `mockData.ts`, `CreateDecisionModal.tsx`, `CreateProjectModal.tsx`, `EvidenceUploadZone.tsx`, and `services/api.ts` contain `images.unsplash.com` avatar URLs (currently unused in DOM, and must stay unrendered to satisfy `img-src 'self' blob: data:` CSP and Finish F9).
5. **Tailwind v4 `@theme` Override Scope (`export-formats.md`):** Putting `--text-xs`..`--text-3xl` and `--ease-*` inside `@theme static` overrides Tailwind defaults globally. Verify compact app density (especially tables, drawers, and `GraphCanvas`) after applying app-screen scale (`1.15–1.2` ratio) so dense views don't blow up vertically.
6. **Live vs Demo Visual Parity:** Most workspace pages fall back silently to `DEMO_*` when unauthenticated. Visual verification must test both unauthenticated demo mode and authenticated/error/empty states (or mocked API states).
7. **Governance Rule Compliance:** Per `.agents/rules/project-design-independence.md` § 7 and `redesign.md`, implementation cannot start until the user explicitly approves this design specification and audit plan.

---

## 8. Recommended Implementation Order

1. **Phase 0 — Approvals & Scaffolding:** Obtain user sign-off on `CAUSECHAIN_ARCADE_DESIGN.md`, legacy component disposition, and `StatusDistributionChart` form. Run `node <skill-dir>/scripts/theme.mjs scaffold arcade --redesign full --scope app` and capture baseline `.hallmark/before/` screenshots via `sloplint.mjs --before`.
2. **Phase 1 — Foundation (`layout.tsx`, `tokens.css`, `base.css`, `globals.css`, `design.md`):** Load `Bungee`, `Chivo`, `Silkscreen` via `next/font/google`; configure Tailwind v4 `@theme static` + `:root` tokens; add `.crt-grille`, `--scanline`, `overflow-x: clip`, `:focus-visible`, and `prefers-reduced-motion`; lock `design.md`.
3. **Phase 2 — Navigation & Shared Primitives:** Redesign `AppLayout.tsx`, `ForensicCommandRibbon.tsx`, `GlobalSearchModal.tsx`, `Button.tsx`, `Badge.tsx`, `Card.tsx`, `Modal.tsx`, `Tabs.tsx`, `DemoDataBanner.tsx`, and `BackendConnectionStatus.tsx`.
4. **Phase 3 — Entry & Auth Surfaces:** Redesign `/` (`page.tsx` — hero-first + `sloplint --stage hero` + hero review), `/login`, `/register`, and `/auth/callback`.
5. **Phase 4 — Core Operational Workbenches:** Redesign `/dashboard` (including `MetricCard`, `RecentDecisionsTable`, `RiskOverviewCard`, `CouncilActivityFeed`), `/projects`, `/decisions` (plus `CreateDecisionModal` & `DecisionDetailDrawer`), and `/evidence` (plus `EvidenceUploadZone` & `EvidenceDetailModal`).
6. **Phase 5 — Charts, Graph, AI Council & Temporal/Simulation Labs:** Redesign all 5 Recharts components + `/analytics`, `GraphCanvas` + `/graph`, `/ai-council` (plus `AgentCard`, `CouncilExecutionTimeline`, `ConsolidatedReport`), `/time-machine` (`RevisionComparisonView`), `/what-if` (`ScenarioComparisonMatrix`), and `/settings`.
7. **Phase 6 — Full Sweep, Regression Tests & Handoff:** Run `sloplint.mjs --render --kept`, inspect `.hallmark/compare.html`, run finish review, and verify all Next.js build/lint/test checks.

---

## 9. Testing and Visual Verification Plan

### 9.1 Hallmark Mechanical & Visual Gates
- **Baseline Capture (Before Phase 1):** Run dev server (`npm run dev:frontend`) and execute `node <skill-dir>/scripts/sloplint.mjs ... --before --render --url http://localhost:3000/<route>` across `/`, `/dashboard`, `/decisions`, `/graph`, `/ai-council`, `/login`.
- **Hero Stage Gate (Phase 3 on `/`):** Run `sloplint.mjs frontend/src/app/page.tsx --genre playful --render --stage hero --url http://localhost:3000/` and run fresh-context hero review (`review-hero.md`).
- **Kept & App-Scope Sweep (Phase 6):** Run `sloplint.mjs` with `--genre playful --scope app --render --kept --url ...` on every workspace route and `--genre playful --render --kept --url http://localhost:3000/` on `/`. Confirm `0 FAIL` (Floor), `0 FAIL kept`, resolve/waive any `REFLEX`, and inspect `.hallmark/compare.html`.
- **Responsive & Motion Checks:** Verify `375×812`, `768×1024`, `1280×800`, `1440×900`, and `1920×1080` for zero horizontal overflow, clean table behavior, `prefers-reduced-motion: reduce`, and instant `:focus-visible` Acid rings across keyboard navigation (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, `Ctrl+K`).

### 9.2 Application Build, Lint & Automated Checks
- `npm run lint --prefix frontend` — ESLint (`eslint-config-next/core-web-vitals` + TypeScript).
- `npm run build --prefix frontend` — Next.js `16.4.6` production build + TypeScript compilation + CSP `generateCsp()` validation.
- `npm run test:auth --prefix frontend` — Verify in-memory token isolation and auth client invariants (`src/tests/verifyFrontendAuth.ts`).
- `npm run test:api-url --prefix frontend` — Verify `resolveApiUrl` validation rules (`src/tests/verifyApiUrlConfig.ts`).
- **Interactive Functional Smoke Checklist:** Login/register/OAuth error query params, `Ctrl+K` global search, project create & view-mode switch, decision filter/tabs/drawer 8-tab navigation, evidence drag/drop upload & modal, graph pan/zoom/blast-depth slider, AI Council demo/live deliberation stream, analytics export notice, time-machine stratum diff, what-if scenario modal, and settings 5-tab navigation.

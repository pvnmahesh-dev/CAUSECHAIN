# CAUSECHAIN – The AI Decision Archaeologist

> *Every decision has a reason. Every reason has evidence. Every consequence has a history.*

CAUSECHAIN is an enterprise decision-intelligence platform designed to reconstruct, analyze, and trace the causal chains behind architectural and technical decisions. By excavating the evidence, constraints, and downstream impacts of past choices, CAUSECHAIN empowers engineering and product teams to make informed decisions and prevent recurring failures.

---

## Technology Stack

### Frontend (Phase 2 UI/UX)
- **Framework:** Next.js (App Router, Turbopack)
- **UI Library:** React 19
- **Language:** TypeScript (Strict Mode)
- **Styling:** Tailwind CSS (Custom enterprise theme)
- **Iconography:** Lucide React
- **Data Visualization:** Recharts
- **Code Quality:** ESLint

### Backend (Phase 1 Foundation)
- **Runtime:** Node.js (v20+)
- **Framework:** Express.js
- **Language:** TypeScript
- **Security:** Helmet, CORS
- **Logging:** Morgan
- **Configuration:** Dotenv

### Prepared for Future Phases
- **Databases:** PostgreSQL (with `pgvector`), MongoDB (Mongoose), Prisma ORM
- **Cache & Messaging:** Redis
- **Real-Time:** Socket.IO
- **AI Engine:** Google Gemini API (`@google/genai`)
- **Containerization:** Docker

---

## Design System & Theme

CAUSECHAIN employs a distinctive, high-density enterprise dark theme:

| Element | Color Hex | Usage |
| :--- | :--- | :--- |
| **Main Background** | `#080B16` | Viewport body and root containers |
| **Secondary Background** | `#0D1222` | Navbars, sidebars, sub-panels |
| **Card Background** | `#11182A` | Primary cards and widget surfaces |
| **Elevated Surface** | `#172036` | Dropdowns, hover states, modals |
| **Primary Violet** | `#8B5CF6` | Brand accent, decision markers |
| **Electric Cyan** | `#22D3EE` | Key interactive controls, links |
| **Primary Text** | `#F8FAFC` | Headings and high-contrast labels |
| **Secondary Text** | `#94A3B8` | Subtitles and descriptive metadata |
| **Border Color** | `#273249` | Subtle structural dividing lines |
| **Success Status** | `#22C55E` | Approved decisions, verified evidence |
| **Warning Status** | `#F59E0B` | Under review, untested assumptions |
| **Danger Status** | `#EF4444` | Contradictions detected, critical risks |

---

## Application Routes & Capabilities

1. **Gateway (`/`):** Executive overview with direct module shortcuts and live Phase 1 backend connectivity verification.
2. **Dashboard (`/dashboard`):** Real-time decision velocity charts, status breakdown, 6 core metric counters, recent decisions, and active vulnerability monitors.
3. **Projects (`/projects`):** Architectural workspaces with category filtering, decision count, and empirical health scores.
4. **Decisions (`/decisions`):** Comprehensive Architectural Decision Record (ADR) manager with interactive creation modal and multi-tab detail drawer (Overview, Reasoning, Assumptions, Evidence, Alternatives, Dependencies, Outcomes, History).
5. **Graph Explorer (`/graph`):** Relationship visualizer featuring pan/zoom controls, node type filters, and connection side drawer.
6. **Evidence Vault (`/evidence`):** Repository for benchmarks, telemetry traces, and compliance audits with drag-and-drop simulated upload.
7. **AI Decision Council (`/ai-council`):** Multi-agent chamber hosting Historian, Evidence Analyst, Risk Analyst, and Strategist agents with interactive execution pipeline and synthesis reports.
8. **Decision Time Machine (`/time-machine`):** Vertical revision timeline with side-by-side field diffing and rationale evolution comparison.
9. **What-If Lab (`/what-if`):** Counterfactual simulation sandbox to branch decisions and project cost/risk tradeoffs.
10. **Analytics (`/analytics`):** Quantitative telemetry dashboards covering category distributions, review velocity, and risk ratings.
11. **Settings (`/settings`):** Team reviewer roles, Google Gemini API parameters, and alert configurations.

---

## Project Structure

```
CAUSECHAIN/
├── package.json                  # Root development orchestrator & scripts
├── frontend/                     # Next.js App Router frontend
│   ├── src/
│   │   ├── app/                  # Application pages (11 routes)
│   │   │   ├── ai-council/
│   │   │   ├── analytics/
│   │   │   ├── dashboard/
│   │   │   ├── decisions/
│   │   │   ├── evidence/
│   │   │   ├── graph/
│   │   │   ├── projects/
│   │   │   ├── settings/
│   │   │   ├── time-machine/
│   │   │   ├── what-if/
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components/           # Modular component library
│   │   │   ├── ai/
│   │   │   ├── analytics/
│   │   │   ├── common/
│   │   │   ├── dashboard/
│   │   │   ├── decisions/
│   │   │   ├── evidence/
│   │   │   ├── graph/
│   │   │   ├── layout/
│   │   │   ├── projects/
│   │   │   ├── timemachine/
│   │   │   └── whatif/
│   │   ├── data/                 # Demonstration datasets
│   │   │   └── mockData.ts
│   │   ├── services/             # API clients
│   │   │   └── api.ts
│   │   └── types/                # Strict TypeScript contracts
│   │       └── index.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── backend/                      # Express.js TypeScript API server
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── server.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── docs/                         # Architecture documentation
│   └── SYSTEM_ARCHITECTURE.md
├── .gitignore
└── README.md
```

---

## Startup Instructions

### 1. Unified Development Command (Recommended)

Run both the Next.js frontend and Express backend concurrently from the project root:

```bash
# Install root orchestrator dependencies (first-time only)
npm install

# Concurrently start frontend (port 3000) and backend (port 5000)
npm run dev
```

Output is color-coded with distinct prefixes:
- `[FRONTEND]` (Cyan) &mdash; Next.js dev server on [http://localhost:3000](http://localhost:3000)
- `[BACKEND]` (Magenta) &mdash; Express dev server on [http://localhost:5000](http://localhost:5000)

Pressing `Ctrl+C` cleanly terminates both development servers concurrently without leaving orphaned background processes.

#### Additional Root Commands
```bash
npm run dev:frontend   # Run only the frontend dev server
npm run dev:backend    # Run only the backend dev server
npm run build          # Build both frontend and backend
npm run typecheck      # Type check backend
npm run test:db        # Run backend cross-database test suite
```

### 2. Independent Service Execution

Each workspace service can still be started and managed independently:

#### Backend Service
```bash
cd backend
npm install
npm run dev     # Starts on http://localhost:5000
```
Health check endpoint: `http://localhost:5000/api/health`

#### Frontend Application
```bash
cd frontend
npm install
npm run dev     # Starts on http://localhost:3000
```

---

## Quality Verification

```bash
# Frontend Code Quality & TypeScript
cd frontend
npm run lint          # 0 errors, 0 warnings
npx tsc --noEmit      # Strict type check

# Production Build
npm run build         # Compiles all 14 static route bundles

# Backend Verification
cd ../backend
npm run typecheck     # Backend type check
npm run build         # Compile to dist/
```

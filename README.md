# CAUSECHAIN – The AI Decision Archaeologist

> *Every decision has a reason. Every reason has evidence. Every consequence has a history.*

CAUSECHAIN is an intelligent platform designed to reconstruct, analyze, and trace the causal chains behind architectural and technical decisions. By excavating the evidence, constraints, and downstream impacts of past choices, CAUSECHAIN empowers engineering and product teams to make informed decisions and prevent recurring failures.

---

## Technology Stack

### Frontend
- **Framework:** Next.js (App Router, Turbopack)
- **UI Library:** React 19
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Code Quality:** ESLint

### Backend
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

## Project Structure

```
CAUSECHAIN/
├── frontend/                     # Next.js App Router frontend
│   ├── public/                   # Static assets
│   ├── src/
│   │   ├── app/                  # Next.js App Router pages and layout
│   │   ├── components/           # Reusable UI components
│   │   └── services/             # API clients and data fetchers
│   ├── .env.example              # Frontend environment template
│   ├── package.json
│   ├── tsconfig.json
│   └── eslint.config.mjs
├── backend/                      # Express.js TypeScript API server
│   ├── src/
│   │   ├── config/               # Environment & app configuration
│   │   ├── controllers/          # Request handlers
│   │   ├── jobs/                 # Background jobs (future phases)
│   │   ├── middleware/           # Error, 404, security, logging
│   │   ├── models/               # Domain models (future phases)
│   │   ├── repositories/         # Data access layer (future phases)
│   │   ├── routes/               # API route definitions
│   │   ├── services/             # Business logic layer (future phases)
│   │   ├── sockets/              # WebSocket handlers (future phases)
│   │   ├── tests/                # Automated tests (future phases)
│   │   ├── utils/                # Helper utilities (future phases)
│   │   └── server.ts             # Express server entry point
│   ├── .env.example              # Backend environment template
│   ├── package.json
│   └── tsconfig.json
├── docs/                         # Architecture & design documentation
│   └── SYSTEM_ARCHITECTURE.md
├── .gitignore                    # Global git ignore configuration
└── README.md                     # Project documentation
```

---

## Environment Configuration

### Frontend Configuration (`frontend/.env.local`)
Copy the example template:
```bash
cp frontend/.env.example frontend/.env.local
```
Key variables:
- `NEXT_PUBLIC_API_URL`: Base URL of the backend API (e.g., `http://localhost:5000`).

### Backend Configuration (`backend/.env`)
Copy the example template:
```bash
cp backend/.env.example backend/.env
```
Key variables:
- `PORT`: HTTP port for Express (default: `5000`).
- `NODE_ENV`: Runtime mode (`development` | `production` | `test`).
- `CORS_ORIGIN`: Allowed origins for CORS (default: `http://localhost:3000`).
- Placeholders for future phases: `DATABASE_URL`, `MONGODB_URI`, `REDIS_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`.

---

## Installation Instructions

Ensure Node.js (v20+ or v22+) and npm are installed on your machine.

### 1. Install Backend Dependencies
```bash
cd backend
npm install
```

### 2. Install Frontend Dependencies
```bash
cd frontend
npm install
```

---

## Startup Instructions

### Running the Backend

In the `backend` directory:
```bash
# Start in development mode with hot-reloading (via tsx)
npm run dev

# Or build and run production compiled code
npm run build
npm start
```
The backend will be available at `http://localhost:5000`.  
Health check endpoint: `http://localhost:5000/api/health`.

### Running the Frontend

In the `frontend` directory:
```bash
# Start the development server
npm run dev

# Or compile and launch the production build
npm run build
npm start
```
The frontend will be available at `http://localhost:3000`.

---

## Quality Verification

### TypeScript Type Checking
```bash
# Backend
cd backend && npm run typecheck

# Frontend
cd frontend && npx tsc --noEmit
```

### Production Builds
```bash
# Backend build
cd backend && npm run build

# Frontend build
cd frontend && npm run build
```


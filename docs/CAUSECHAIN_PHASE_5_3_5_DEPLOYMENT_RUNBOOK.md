# CAUSECHAIN — Phase 5.3.5 Deployment Runbook
## Standard Operating Procedures for Production Build, Containerization, and Operations

**Platform:** CAUSECHAIN — The AI Decision Archaeologist\
**Audience:** Site Reliability Engineers (SRE), DevOps Engineers, Platform Administrators\
**Date:** November 22, 2026\

---

## 1. System Overview & Architecture

CAUSECHAIN is architected as a decoupled full-stack platform:
- **Backend Service:** Node.js/TypeScript Express API running on port 5000.
- **Frontend Service:** Next.js 16 (Turbopack) Server-Side Rendered application on port 3000.
- **Authoritative Relational Core:** PostgreSQL 16 container (`causechain-postgres`) on port 5432 with `pgvector` 0.8.0.
- **Document & Evidence Store:** MongoDB 8.0 instance on port 27017.
- **Physical Storage Adapter:** Local disk filesystem storage under `storage/evidence` (configured via `STORAGE_ROOT`).
- **Optional Cache:** Redis instance (compatible with RESP protocol) on port 6379 (can be disabled via `REDIS_ENABLED=false`).

---

## 2. Environment Configuration Reference

### 2.1 Backend Environment Variables (`backend/.env.production`)

| Variable | Type | Mandatory? | Description | Example Value |
| :--- | :---: | :---: | :--- | :--- |
| `NODE_ENV` | String | Yes | Must be set to `production` | `production` |
| `PORT` | Integer | No | HTTP listening port (defaults to 5000) | `5000` |
| `DATABASE_URL` | String | **Yes** | PostgreSQL connection URI (must use non-root role) | `postgresql://causechain_app:StrongP@ss123@host:5432/causechain_prod` |
| `MONGODB_URI` | String | **Yes** | MongoDB connection URI | `mongodb://mongo_app:StrongP@ss@host:27017/causechain_evidence_prod` |
| `JWT_SECRET` | String | **Yes** | HMAC signing secret (minimum 32 characters) | `production-hyper-secure-secret-token-key-256bit-min` |
| `JWT_EXPIRES_IN` | String | No | Access token TTL (defaults to `15m`) | `15m` |
| `REFRESH_TOKEN_TTL_DAYS` | Integer | No | Refresh token ceiling in days (defaults to `7`) | `7` |
| `STORAGE_ROOT` | String | No | Path to evidence storage directory | `/var/lib/causechain/evidence` |
| `BACKUP_STORAGE_ROOT` | String | No | Path to backup archives | `/var/lib/causechain/backups` |
| `BACKUP_HMAC_SECRET` | String | Yes | HMAC key for backup manifest signing | `backup-manifest-signing-hmac-sha256-key-prod` |
| `REDIS_ENABLED` | Boolean | No | Enable optional Redis cache (`true`/`false`) | `false` (default: false) |
| `REDIS_URL` | String | Conditional | Redis connection URL if `REDIS_ENABLED=true` | `redis://redis.internal:6379` |
| `GEMINI_API_KEY` | String | Conditional | Google Gemini API key for live AI Council runs | `AIzaSy...` |
| `CORS_ORIGIN` | String | Yes | Allowed frontend origin | `https://causechain.org` |

### 2.2 Frontend Environment Variables (`frontend/.env.production`)

| Variable | Type | Mandatory? | Description | Example Value |
| :--- | :---: | :---: | :--- | :--- |
| `NODE_ENV` | String | Yes | Must be set to `production` | `production` |
| `PORT` | Integer | No | Frontend HTTP port (defaults to 3000) | `3000` |
| `NEXT_PUBLIC_API_URL` | String | **Yes** | Public backend HTTPS URL (no localhost in prod) | `https://api.causechain.org` |

---

## 3. Build & Deployment Procedures

### 3.1 Bare-Metal / Virtual Machine Deployment

#### Step 1: Backend Production Build
```bash
# 1. Install production dependencies
npm --prefix backend ci --omit=dev

# 2. Compile TypeScript
npm --prefix backend run build

# 3. Validate Prisma schema
cd backend && npx prisma validate && cd ..

# 4. Start production service
NODE_ENV=production node backend/dist/server.js
```

#### Step 2: Frontend Production Build
```bash
# 1. Install frontend dependencies
npm --prefix frontend ci

# 2. Compile Next.js production build with strict HTTPS API origin
export NEXT_PUBLIC_API_URL="https://api.causechain.org"
npm --prefix frontend run build

# 3. Start Next.js server
NODE_ENV=production npm --prefix frontend start
```

---

### 3.2 Docker Container Deployment

#### Step 1: Pre-Build Audit
Verify that the host PostgreSQL container and MongoDB instances are active:
```bash
# Check PostgreSQL container
docker ps --filter "name=causechain-postgres"

# Check native MongoDB port
netstat -ano | findstr 27017
```

#### Step 2: Build Images
```bash
# Build backend container
docker build -t causechain-backend:latest -f backend/Dockerfile backend/

# Build frontend container
docker build -t causechain-frontend:latest -f frontend/Dockerfile frontend/
```

#### Step 3: Launch with Docker Compose
```bash
# Start backend and frontend connected to host databases
docker compose up -d
```

#### Step 4: Verify Container Health
```bash
# Check running containers
docker compose ps

# Query backend liveness probe
curl -i http://localhost:5000/health/live

# Query backend readiness probe
curl -i http://localhost:5000/health/ready

# Query frontend
curl -i http://localhost:3000/
```

---

## 4. Health Monitoring & Probe Integration

### 4.1 Orchestrator Liveness Probe Configuration
- **Endpoint:** `GET /health/live` (or `/api/health/live`)
- **Expected Status:** HTTP 200 OK
- **Payload:**
  ```json
  {
    "status": "ok",
    "service": "causechain-backend",
    "timestamp": "2026-11-22T15:00:00.000Z",
    "uptime": 3600
  }
  ```
- **Kubernetes Spec Example:**
  ```yaml
  livenessProbe:
    httpGet:
      path: /health/live
      port: 5000
    initialDelaySeconds: 5
    periodSeconds: 10
    timeoutSeconds: 3
    failureThreshold: 3
  ```

### 4.2 Orchestrator Readiness Probe Configuration
- **Endpoint:** `GET /health/ready` (or `/api/health/ready`)
- **Expected Status:** HTTP 200 OK (Traffic Accepted) or HTTP 503 Service Unavailable (Traffic Halted)
- **Payload (Healthy):**
  ```json
  {
    "status": "ready",
    "service": "causechain-backend",
    "timestamp": "2026-11-22T15:00:00.000Z",
    "checks": {
      "postgres": "healthy",
      "mongodb": "healthy",
      "redis": "disabled"
    }
  }
  ```
- **Kubernetes Spec Example:**
  ```yaml
  readinessProbe:
    httpGet:
      path: /health/ready
      port: 5000
    initialDelaySeconds: 5
    periodSeconds: 5
    timeoutSeconds: 2
    failureThreshold: 2
  ```

---

## 5. Graceful Shutdown & Zero-Downtime Rollouts

When scaling down or rolling out new container versions:
1. Orchestrator sends `SIGTERM` to the container process.
2. The server marks `isShuttingDown = true` and stops accepting new connections.
3. Readiness probe immediately starts returning HTTP 503 so load balancers stop sending new traffic.
4. Active requests are allowed up to 10 seconds to finish execution.
5. Evidence reconciliation and backup schedulers are stopped cleanly.
6. Prisma, MongoDB, and Redis connections are closed.
7. Process terminates with exit code 0.

---

## 6. Disaster Recovery & Backup Verification

Periodic scheduled backups run automatically via `backupSchedulerService`.
Manual verification procedures:
```bash
# Execute dry-run disaster recovery verification suite
npm --prefix backend run test:dr

# Execute production runtime verification suite
npm --prefix backend run test:runtime
```

---

## 7. Emergency Incident Response

| Symptom | Probable Cause | Action |
| :--- | :--- | :--- |
| Readiness probe returns 503 with `"postgres": "unhealthy"` | PostgreSQL container paused, out of memory, or maximum connection limit reached. | Inspect `docker logs causechain-postgres`. Verify connection pool count in `DATABASE_URL`. |
| Readiness probe returns 503 with `"mongodb": "unhealthy"` | MongoDB service stopped or authentication failed. | Check Windows service status (`Get-Service MongoDB`) or check MongoDB logs under `C:\Program Files\MongoDB\Server\8.0\log\`. |
| Backend fails boot with `FATAL: JWT_SECRET must be at least 32 characters` | Inadequate secret configured in production environment. | Generate 256-bit CSPRNG hex string (`node -e "console.log(crypto.randomBytes(32).toString('hex'))"`) and update `JWT_SECRET`. |
| Frontend fails build with `FATAL: Insecure NEXT_PUBLIC_API_URL` | Localhost or HTTP URL passed in production mode. | Configure valid HTTPS URL (e.g. `https://api.causechain.org`). |

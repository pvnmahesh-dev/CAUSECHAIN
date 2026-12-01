# ==============================================================================
# CAUSECHAIN Backend Multi-Stage Production Dockerfile
#
# Stage 1: Build & TypeScript Compilation
# Stage 2: Minimal Production Runtime with Non-Root Security Boundary
# ==============================================================================

# --- Stage 1: Builder ---
FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Install openssl for Prisma native binary engine
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

# Install dependencies deterministically (uses prebuilt linux-x64 native binaries)
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci

# Copy configuration and TypeScript sources
COPY tsconfig.json prisma.config.ts* ./
COPY src ./src/

# Generate Prisma Client and compile TypeScript to dist/
RUN npx prisma generate
RUN npm run build

# Prune development dependencies for minimal production runner footprint
RUN npm prune --omit=dev

# --- Stage 2: Production Runner ---
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

# Install curl and openssl for container healthcheck and Prisma runtime
RUN apt-get update && apt-get install -y --no-install-recommends curl openssl && rm -rf /var/lib/apt/lists/*

# Copy production node_modules, Prisma, and compiled dist from builder
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

# Create dedicated persistent storage and backup directories with non-root ownership
RUN mkdir -p /app/storage/evidence /app/backups /app/.restore_journals \
    && chown -R node:node /app

# Enforce least-privilege non-root execution (UID 1000)
USER node

# Expose backend API port
EXPOSE 5000

# Native health check against backend liveness probe
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://127.0.0.1:5000/api/health/live || exit 1

# Launch production server with proper signal handling
CMD ["node", "dist/server.js"]

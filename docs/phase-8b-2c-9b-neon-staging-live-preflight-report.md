# CAUSECHAIN — PHASE 8B.2C.9B
## NEON LIVE STAGING PREFLIGHT — GATE A RE-EXECUTION REPORT

- **Role**: Principal PostgreSQL Database Reliability Engineer, Prisma Migration Specialist, and Application Security Auditor
- **Repository**: `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`
- **Previous Reports**: `docs/phase-8b-2c-9-neon-staging-readiness-report.md`, `docs/phase-8b-2c-9a-neon-connectivity-root-cause-report.md`
- **Authorization Scope**: Gate A Read-Only Inspection Only (Zero DDL, Zero DML, Zero Migrations, Zero Network Configuration Changes, Zero Cloud Deployments)
- **Reference Date**: 2026-11-30

---

## 1. EXECUTIVE SUMMARY & FINAL GATE A VERDICT

### Final Gate A Verdict
```text
BLOCKED
```

### Executive Summary
During Phase 8B.2C.9B network precondition verification (Section 2), read-only checks revealed that while the `CloudflareWARP` Windows background service was `Running`, the **Cloudflare WARP tunnel client itself was disconnected** (`warp-cli status`: `Status update: Disconnected / Reason: Settings Changed`) and the `CloudflareWARP` virtual network adapter was absent from active adapters.

Consequently, pre-connection PostgreSQL wire-protocol checks against TCP port `5432` on both `DIRECT_URL` (`ep-muddy***.c-5.ap-southeast-1.aws.neon.tech`) and `DATABASE_URL` (`ep-muddy***-pooler.c-5.ap-southeast-1.aws.neon.tech`) failed immediately with **`ECONNRESET`**.

Per Section 2 of the authorization mandate (*"Confirm Cloudflare WARP is active ... Do not modify WARP, ExpressVPN, firewall, DNS, proxy, or network settings ... If connectivity fails again, stop and report the failure"*), this phase did **not** reconnect WARP, did **not** weaken TLS, did **not** substitute localhost, and **halted safely prior to sending any PostgreSQL `StartupMessage` or authentication credentials**.

In addition, comparing Phase 8B.2C.9A (15:48 IST, WARP Connected -> `SSLRequest` `'S'` & `TLSv1.3`) against Phase 8B.2C.9B (16:14 IST, WARP Disconnected -> `ECONNRESET`) establishes reproducible A/B evidence on the exact same machine and Wi-Fi network confirming that unencapsulated port `5432` traffic over the `Wi-Fi` interface is reset upstream unless the WARP tunnel is connected.

---

## 2. NETWORK CONFIGURATION USED (PRECONDITION AUDIT)

| Network Component | Observed State (16:14 IST) | Requirement | Status |
| :--- | :--- | :--- | :--- |
| **`CloudflareWARP` Windows Service** | `Running` | Running | **PASS** |
| **`warp-cli status` (Tunnel State)** | `Disconnected` (`Reason: Settings Changed`) | Active / Connected | **FAIL (PRECONDITION)** |
| **Active Network Adapter** | `Wi-Fi` only (`CloudflareWARP` tunnel adapter down) | `CloudflareWARP` tunnel Up | **FAIL (PRECONDITION)** |
| **DNS Servers (Wi-Fi)** | `172.16.10.1`, `192.168.168.1` (reverted from `127.0.2.2`) | Verified | **PARTIAL** |
| **Static Staging Config (`backend/.env.staging.local`)** | `DIRECT_URL` (direct) & `DATABASE_URL` (`-pooler`), `sslmode=verify-full`, port `5432`, `neondb` | Valid & unchanged | **PASS** |

*No WARP, ExpressVPN, firewall, DNS, proxy, or interface settings were modified.*

---

## 3. DIRECT CONNECTION RESULT (`DIRECT_URL`)

- **Configured Hostname (Masked)**: `ep-muddy***.c-5.ap-southeast-1.aws.neon.tech` (`isPooler: false`, port `5432`, `sslmode=verify-full`)
- **Precondition `SSLRequest` + TLS 1.3 Check**: Failed with `ECONNRESET` (`tlsSuccess: false`)
- **Authenticated PostgreSQL Session / `BEGIN READ ONLY`**: **NOT ATTEMPTED** (halted at Section 2 network precondition failure per stop directive)
- **Status**: **BLOCKED**

---

## 4. POOLED CONNECTION RESULT (`DATABASE_URL`)

- **Configured Hostname (Masked)**: `ep-muddy***.c-5.ap-southeast-1.aws.neon.tech` (`isPooler: true`, port `5432`, `sslmode=verify-full`)
- **Precondition `SSLRequest` + TLS 1.3 Check**: Failed with `ECONNRESET` (`tlsSuccess: false`)
- **Authenticated PostgreSQL Session / `BEGIN READ ONLY`**: **NOT ATTEMPTED** (halted at Section 2 network precondition failure per stop directive)
- **Status**: **BLOCKED**

---

## 5. DATABASE IDENTITY

- **Configured Target**: `neondb` on `ep-muddy***.c-5.ap-southeast-1.aws.neon.tech` (`ap-southeast-1`)
- **Live Server Identity (`current_database()`, `current_user`, `session_user`, `current_schema()`, `inet_server_addr()`)**: **NOT ESTABLISHED** (blocked by port `5432` `ECONNRESET` while WARP is disconnected)
- **Direct vs. Pooled Identity Comparison**: **NOT ESTABLISHED**

---

## 6. POSTGRESQL VERSION

- **Target PostgreSQL Version**: PostgreSQL 18
- **Live `version()`, `server_version`, `server_version_num`**: **NOT ESTABLISHED** (blocked by port `5432` `ECONNRESET` while WARP is disconnected)

---

## 7. TLS VERIFICATION

- **Client Configuration (`PASS`)**:
  - `backend/.env.staging.local` specifies `sslmode=verify-full` for both `DIRECT_URL` and `DATABASE_URL`.
  - `backend/src/config/database.ts` deletes `parsed.ssl` from `pg-connection-string` and enforces `rejectUnauthorized: true` with SAN hostname verification.
  - `backend/src/scripts/validateMigrationEnv.ts` rejects non-`verify-full` TLS modes before invoking the Prisma CLI.
- **Live Session Verification (`BLOCKED`)**:
  - Port `5432` connections suffered `ECONNRESET` prior to TLS handshake completion in this disconnected-WARP state; `pg_stat_ssl` could **not** be queried. (In Phase 8B.2C.9A while WARP was connected, port `5432` negotiated `TLSv1.3` with `authorized: true` against `*.c-5.ap-southeast-1.aws.neon.tech`.)

---

## 8. SCHEMA INVENTORY

- **Live Catalog State (Schemas, Tables, Views, Sequences, Custom Types, Functions, Indexes, PKs, FKs)**: **NOT ESTABLISHED** (blocked by port `5432` `ECONNRESET` precondition failure).

---

## 9. MIGRATION HISTORY

- **Live `public._prisma_migrations` Table**: **NOT ESTABLISHED** (blocked by port `5432` `ECONNRESET` precondition failure).
- **Repository Baseline**: 6 migration directories intact (`20261116085502` through `20261124150000`).

---

## 10. MIGRATION CHECKSUM COMPARISON

All six repository migration SQL SHA-256 hashes were re-verified against the historical baseline (`PASS`):

| Migration Name | Expected & Calculated SHA-256 Hash | Status |
| :--- | :--- | :--- |
| `20261116085502_init_causechain_schema` | `ffb56f13d94e2e587971ebae5f7df237d5b9c01d104b3eb4a8be5daff9eada5f` | **PASS (MATCH)** |
| `20261123100000_add_google_oauth_federated_identity` | `1bafde6df2f9637eb3eada502f27696210f18b7dd6c9fa4c3e2640fa2d5cf9b7` | **PASS (MATCH)** |
| `20261123210000_add_payment_billing_subscription` | `6cfbf5dda6c2d815531b81bdeec057a37646b9c37d5c2a3b6463b768af7c7c0d` | **PASS (MATCH)** |
| `20261124110000_add_realtime_events` | `1e3a1e41ec35a451083b2baced1e5ed75053de23cb8181762787c910fbd59419` | **PASS (MATCH)** |
| `20261124120000_add_vector_embeddings` | `7fc619b803a04a6644ef3a6802fb71979831b61ed3ed1fb1af982387aad7c4dc` | **PASS (MATCH)** |
| `20261124150000_add_durable_orphan_storage_objects` | `7c9686527f0f7e8a692e6ec13aa42c1879140e987eead6237c01267d442b5865` | **PASS (MATCH)** |

- **Database Checksum Comparison (`_prisma_migrations.checksum`)**: **NOT ESTABLISHED** (could not inspect live table).

---

## 11. EXTENSION AVAILABILITY AND INSTALLATION STATE (`vector`)

- **`pg_available_extensions` / `pg_extension` / `pg_available_extension_versions`**: **NOT ESTABLISHED** (blocked by port `5432` `ECONNRESET` precondition failure).
- **Readiness Classification**: **NOT ESTABLISHED**

---

## 12. ROLE AND PRIVILEGE INSPECTION

- **Live `pg_roles` / Database & Schema Privileges**: **NOT ESTABLISHED** (blocked by port `5432` `ECONNRESET` precondition failure).

---

## 13. CAPACITY FINDINGS

- **`max_connections`, `statement_timeout`, `idle_in_transaction_session_timeout`, `pg_database_size`, Active Sessions**: **NOT AVAILABLE** (blocked by port `5432` `ECONNRESET` precondition failure).

---

## 14. VECTOR CONTRACT

- **Static Application & Schema Alignment (`PASS`)**:
  - `backend/src/repositories/vectorEmbedding.repository.ts`: enforces `PGVECTOR_DIMENSION = 768` via `validateAndSerializeEmbedding`, binds `$5::vector` and `<=> $2::vector`.
  - `backend/prisma/schema.prisma`: `Unsupported("vector(768)")`.
  - `backend/prisma/migrations/20261124120000_add_vector_embeddings/migration.sql`: `vector(768)` + HNSW index (`vector_cosine_ops`).
  - `backend/prisma.config.ts`: routes migrations to `env("DIRECT_URL")`.
- **Live PostgreSQL Vector Extension & DDL Alignment**: **NOT ESTABLISHED** (blocked by port `5432` `ECONNRESET`).

---

## 15. CRITICAL BLOCKERS

1. **Cloudflare WARP Tunnel Disconnected (`Reason: Settings Changed`) Causing Port `5432` `ECONNRESET`**:
   - At the time of Phase 8B.2C.9B execution, `CloudflareWARP` had transitioned to `Status update: Disconnected (Reason: Settings Changed)`, exposing port `5432` traffic to the upstream `Wi-Fi` path where `ECONNRESET` occurs immediately.
   - Because modifying WARP settings is strictly prohibited during this phase, live database inspection could not proceed safely.

---

## 16. REMAINING UNCERTAINTIES

1. Whether `neondb` is pristine or has existing tables/`_prisma_migrations` rows.
2. Live PostgreSQL 18 exact minor version on `causechain-staging`.
3. `vector` extension availability, installed status, `trusted` attribute, and `neondb_owner` privileges.
4. Neon staging `max_connections`, `statement_timeout`, and compute capacity metrics.

---

## 17. FINAL GATE A VERDICT

```text
BLOCKED
```

Live read-only inspection could not be performed because `warp-cli status` reported `Disconnected` and port `5432` returned `ECONNRESET` during network preconditions.

---

## 18. RECOMMENDATION FOR A SEPARATE GATE B AUTHORIZATION

**DO NOT AUTHORIZE GATE B YET.**

**Immediate Required Action by User**:
1. Manually reconnect **Cloudflare WARP** in the Windows system tray and verify `warp-cli status` reports **`Connected`** (and the `CloudflareWARP` adapter is `Up`).
2. Re-authorize **Gate A (Phase 8B.2C.9B / 9C)** read-only preflight so the live database catalog, PostgreSQL 18 version, `_prisma_migrations` table, `vector` extension, and `neondb_owner` privileges can be inspected read-only before considering any Gate B `prisma migrate deploy` authorization.

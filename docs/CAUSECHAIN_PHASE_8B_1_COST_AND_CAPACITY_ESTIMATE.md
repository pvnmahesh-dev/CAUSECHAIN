# CAUSECHAIN — Phase 8B.1 Cost & Capacity Estimate
## Multi-Tier Budget Modeling, Free-Tier Quota Engineering, Storage Calculations & Billing Guardrails
### Phase 8B.1.2 Final Architecture Freeze Edition

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Document Version:** 1.2.0 (Phase 8B.1.2 Final Architecture Freeze)\
**Status:** COMPLETE / FROZEN FOR FINAL USER REVIEW (STRICT READ-ONLY INFRASTRUCTURE — ZERO PROVISIONING)\
**Author:** Principal FinOps Analyst, Cloud Solutions Architect & Technical Reviewer\
**Date:** November 26, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` on branch `master`\
**Reference Exchange Rate Assumption:** 1 USD = 83.50 INR *(Dated Reference: November 2026; Subject to live commercial forex rates; CURRENT PROVIDER VERIFICATION REQUIRED)*\

---

## 1. Executive Summary & Cost Classification Taxonomy

This document establishes the financial and capacity model for the CAUSECHAIN staging deployment.

### Cost Classification Standards:
Every numerical cost or quota in this document is categorized under the following taxonomy:
- **Verified Provider Free Tier:** Confirmed platform free tier within stated usage bounds ($0.00).
- **Historical Price Reference:** Observed catalog rate from previous engineering cycles; requires preflight check before provisioning.
- **Estimate:** Derived multi-factor operational projection.
- **Unknown / Requires Verification:** Rate that cannot be authoritatively confirmed without live provider consultation; marked with **`CURRENT PROVIDER VERIFICATION REQUIRED`**.

---

## 2. Cloud Provider Quotas, Constraints & Suitability Audit

| Cloud Platform | Service / Plan | Cost Classification | Quota & Entitlement Baseline | Technical Suitability & Operational Posture | Quota Exhaustion / Inactivity Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Vercel** | Hobby (Personal) | Verified Provider Free Plan | 100 GB Bandwidth / month<br/>15s Serverless Execution Ceiling | **High** (Presentation & API Proxy)<br/>*Risk:* Long AI Council streams (>15s) timeout | HTTP 402 / Account suspension on bandwidth breach |
| **Render** | Free Web Service | Verified Provider Free Plan | 750 Compute Hours / month<br/>512 MB RAM, 0.1 vCPU<br/>Shared Dynamic Outbound IPs | **Low to Medium**<br/>Spins down after 15m idle; severs WebSockets; dynamic IPs block safe Atlas use | Service disabled upon exceeding 750 hours; sleeps when idle |
| **Render** | Starter Plan | Historical Price Reference: **$7.00/mo**<br/>*(CURRENT PROVIDER VERIFICATION REQUIRED)* | 512 MB – 1 GB RAM, 1 vCPU<br/>Always-on compute; zero idle sleep | **High** (Continuous Compute)<br/>Avoids idle sleep; single instance does NOT provide HA | Billed monthly per active instance |
| **Render** | Static Outbound IP | Historical Price Reference: **$4.00/mo**<br/>*(CURRENT PROVIDER VERIFICATION REQUIRED)* | Dedicated static IPv4 address for outbound egress | **High** (Enables `/32` Atlas access list) | Billed monthly as an add-on |
| **Neon** | Serverless Free | Verified Provider Free Plan | **0.5 GiB** (512 MB) Relational Data<br/>100 Pooler Connections<br/>Auto-suspend after 5m idle | **High** (Relational & pgvector)<br/>Resumes in ~500ms on incoming connection | Write operations blocked (HTTP 500 / Read-only) upon exceeding 0.5 GB |
| **MongoDB Atlas** | Shared Cluster (M0) | Verified Provider Free Plan | **512 MB** Storage<br/>500 Max Concurrent Connections | **UNSUITABLE ON RENDER FREE**<br/>Requires static IP; **DEFERRED in Option C** | Writes rejected with disk quota error |
| **Cloudflare R2** | Free Tier | Verified Provider Free Tier | **10 GB** Storage<br/>1M Class A ops / mo<br/>10M Class B ops / mo<br/>$0 Egress | **High** (Binary Evidence)<br/>Card required on file for activation ($0 billed) | Excess operations billed at $4.50/M or rejected if billing unlinked |
| **Google AI Studio**| Gemini Free Quota | Verified Provider Free Tier | 15 RPM / 1M TPM / 1,500 RPD | **High** (Multi-Agent Reasoning) | HTTP 429 Too Many Requests (Rate limit backoff triggered) |
| **Razorpay** | Test Sandbox | Verified Provider Sandbox | Unlimited Test Data / Orders | **High** (Subscription Simulation) | Zero charges; virtual test transactions |

---

## 3. Capacity & Resource Sizing Modeling

The staging environment is modeled for evaluation by 5 to 25 concurrent engineers, architects, and stakeholders over a 30-day testing window.

### 3.1 Workload & Storage Sizing Assumptions
- **Target Active Projects:** 50 projects.
- **Decisions Recorded:** 1,000 architectural decision records (ADRs).
- **Causal Graph Relationships:** 5,000 edges (`SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`).
- **Evidence Documents Ingested:** 1,000 binary artifacts (PDF, PNG, JSON).
- **AI Council Debate Runs:** 500 multi-agent reasoning runs.

```mermaid
flowchart TD
    subgraph StorageBreakdown ["Staging Storage Allocation vs Quotas"]
        direction TB
        subgraph NeonBreakdown ["Neon PostgreSQL (512 MB Quota)"]
            PgRelational["Relational ADRs & Relations: ~30 MB"]
            PgVectors["pgvector Embeddings (768-dim): ~45 MB"]
            PgOrphans["Orphan Recovery Records: ~5 MB"]
            PgFree["Remaining Headroom: ~432 MB (84%)"]
        end

        subgraph MongoBreakdown ["MongoDB Document Tier (Option C vs Option B)"]
            DocOptionC["Option C: DEFERRED from Cloud (Local/Mock)"]
            DocOptionB["Option B (If Funded): ~85 MB / 512 MB (M0)"]
        end

        subgraph R2Breakdown ["Cloudflare R2 (10,240 MB Quota)"]
            Blobs["Evidence Artifacts (1,000 files): ~2,500 MB"]
            Backups["Cold Backup Archives: ~500 MB"]
            R2Free["Remaining Headroom: ~7,240 MB (70%)"]
        end
    end
```

### 3.2 Relational & Vector Storage (Neon PostgreSQL 16)
1. **Relational Data:**
   - 1 Decision Record $\approx$ 2 KB. 1,000 decisions $\approx$ **2.0 MB**.
   - 1 Relationship $\approx$ 0.5 KB. 5,000 edges $\approx$ **2.5 MB**.
   - Supporting entities (Users, Projects, Revisions, Outbox, Payments) $\approx$ **25.5 MB**.
   - Subtotal: $\approx$ **30 MB**.
2. **Vector Embeddings (`vector_embeddings` table):**
   - 768-dimensional `float4` vector $= 768 \times 4 \text{ bytes} = 3,072 \text{ bytes}$ ($\approx 3.0 \text{ KB}$).
   - Metadata + Text Chunk + HNSW Index Overhead $\approx 3.0 \text{ KB}$.
   - Total per embedding row: $\approx 6.0 \text{ KB}$.
   - 7,500 Chunks $\times 6.0 \text{ KB} \approx$ **45.0 MB**.
3. **Total Neon Storage Required:** $\approx$ **75 MB** out of 512 MB (**14.6% utilization**; **85.4% safety headroom**).

### 3.3 Document Storage (MongoDB)
- **Option C (Deferred):** Cloud Atlas M0 storage utilized is **0 MB** (runs locally on Windows or mocked).
- **Option B (Funded with Static IP):** 1,000 evidence metadata records + 500 AI council transcripts + audit logs $\approx$ **85 MB** out of 512 MB (**16.6% utilization**).

### 3.4 Object Storage (Cloudflare R2)
- 1,000 binary files (average 2.5 MB) $\approx$ **2,500 MB**.
- 7 rolling backup archives $\times 75 \text{ MB} \approx$ **525 MB**.
- Total R2 Storage Required: $\approx$ **3,025 MB** (2.95 GB) out of 10,240 MB (**29.5% utilization**; **70.5% safety headroom**).

---

## 4. Comprehensive Staging Budget Scenarios

### Scenario 1: Free-First Intermittent Evaluation (Option A & C Baseline - Recommended)
Designed for immediate validation with a potential free-tier configuration (estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability), explicitly accepting Render Free sleep interruptions and deferring cloud MongoDB Atlas:

| Component | Platform / Service | Allocation / Usage | Monthly Cost (USD) | Monthly Cost (INR) | Cost Classification & Verification Notes |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Frontend & Proxy**| Vercel Hobby Tier | 35 GB Bandwidth, 50k Invocations | $0.00 | ₹0.00 | Verified Provider Free Plan (100 GB cap) |
| **Backend Compute** | Render Free Service | Up to 750 Compute Hours (0.1 vCPU, 512MB RAM) | $0.00 | ₹0.00 | Verified Provider Free Plan (15m idle sleep accepted) |
| **Relational DB** | Neon Serverless Free | 75 MB / 512 MB Storage | $0.00 | ₹0.00 | Verified Provider Free Plan (0.5 GiB cap) |
| **Document DB** | MongoDB Atlas M0 | **DEFERRED FROM CLOUD** (Local/Mock) | $0.00 | ₹0.00 | **CAUSECHAIN does not authorize 0.0.0.0/0** |
| **Object Storage** | Cloudflare R2 Free | 3.0 GB / 10 GB, <50k Operations | $0.00 | ₹0.00 | Verified Provider Free Tier (Card on file; $0 billed) |
| **AI LLM API** | Google Gemini Free | <50k Tokens/day, <15 RPM | $0.00 | ₹0.00 | Verified Provider Free Tier (Rate quotas apply) |
| **Payment Sandbox** | Razorpay Test Mode | Virtual Sandbox Transactions | $0.00 | ₹0.00 | Verified Provider Sandbox ($0.00) |
| **Custom Domain** | Provider Subdomains | `*.vercel.app` & `*.onrender.com` | $0.00 | ₹0.00 | Zero domain cost on default subdomains |
| **TOTAL SCENARIO 1**| | | **$0.00** | **₹0.00** | **Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability.** |

---

### Scenario 2: Minimum Reliable Staging (Option B Baseline)
Designed for continuous availability without free-tier inactivity sleep, and a verified static IP allowlist on MongoDB Atlas (*provisional estimate; CURRENT PROVIDER VERIFICATION REQUIRED; no external provider accounts or APIs accessed*):

| Component | Platform / Service | Plan / Add-On | Monthly Cost (USD) | Monthly Cost (INR) | Cost Classification & Verification Notes |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Frontend & Proxy**| Vercel Hobby Tier | Standard Free Plan | $0.00 | ₹0.00 | Verified Provider Free Plan |
| **Backend Compute** | Render Starter Instance | 1 vCPU, 512 MB RAM, Always-On | $7.00 | ₹584.50 | Provisional historical price reference *(CURRENT PROVIDER VERIFICATION REQUIRED)* |
| **Static Outbound IP** | Render Static Egress IP | Dedicated Static IPv4 Address | $4.00 | ₹334.00 | Provisional historical price reference *(CURRENT PROVIDER VERIFICATION REQUIRED)* |
| **Relational DB** | Neon Serverless Free | Standard Free Plan (0.5 GB) | $0.00 | ₹0.00 | Verified Provider Free Plan |
| **Document DB** | MongoDB Atlas M0 | Shared Free Cluster (Static IP Whitelisted) | $0.00 | ₹0.00 | Verified Provider Free Plan (Restricted to `/32`) |
| **Object Storage** | Cloudflare R2 Standard | Baseline Storage (under 10 GB) | $0.00 | ₹0.00 | Verified Provider Free Tier ($0.00 within quota) |
| **AI LLM API** | Google Gemini Studio | Free Quota Tier | $0.00 | ₹0.00 | Verified Provider Free Tier |
| **Custom Domain** | Provider Subdomains | Default Subdomains | $0.00 | ₹0.00 | $0.00 ($10–$15/yr if custom domain purchased) |
| **TOTAL SCENARIO 2**| | | **~$11.00** | **~₹918.50** | **Provisional monthly operational cost estimate (Pre-tax; CURRENT PROVIDER VERIFICATION REQUIRED; no external accounts or APIs accessed)** |

---

### Scenario 3: Production Reference Budget — Illustrative, Not a Verified High-Availability Architecture
Illustrative production reference budget benchmark for enterprise deployment (*provisional estimate; CURRENT PROVIDER VERIFICATION REQUIRED; no external provider accounts or APIs accessed*).

> **Architectural Notice:** Two backend instances and Redis do not independently establish end-to-end HA. Load balancing, distributed state, database availability, storage resilience, monitoring, recovery, and tested failover must also be considered.

| Component | Platform / Service | Production Configuration | Monthly Cost (USD) | Monthly Cost (INR) | Cost Classification & Verification Notes |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Frontend Ingress** | Vercel Pro | Custom Domain, Team Access, 1 TB Egress | $20.00 | ₹1,670.00 | Standard Pro plan list price |
| **Backend Compute** | Render Standard (2x) | 2 Replicas (HA, 2 GB RAM, 1 vCPU) | $50.00 | ₹4,175.00 | Historical estimate *(CURRENT PROVIDER VERIFICATION REQUIRED)* |
| **Distributed Cache** | Render Redis / Upstash | Managed Redis for Socket.IO Adapter | $10.00 | ₹835.00 | Historical estimate *(CURRENT PROVIDER VERIFICATION REQUIRED)* |
| **Relational DB** | Neon Launch / Scale | 10 GB Storage, Dedicated Compute, pgvector | $19.00 | ₹1,586.50 | Published Launch plan rate |
| **Document DB** | MongoDB Atlas M10 | Dedicated Cluster with AWS VPC Peering | $60.00 | ₹5,010.00 | Estimate based on ~$0.08/hr *(CURRENT PROVIDER VERIFICATION REQUIRED)* |
| **Object Storage** | Cloudflare R2 | 100 GB Storage + Lifecycle Archiving | $1.50 | ₹125.25 | Standard R2 rate: $0.015/GB |
| **AI LLM API** | Google Gemini Paid API | Pay-as-you-go High Volume Reasoning | $25.00 | ₹2,087.50 | Estimate based on $0.15/M input tokens |
| **TOTAL SCENARIO 3**| | | **~$185.50** | **~₹15,489.25** | **Production reference budget — illustrative, not a verified high-availability architecture (Pre-tax; provisional estimate; CURRENT PROVIDER VERIFICATION REQUIRED)** |

---

## 5. Surprise Billing Risks & Defensive Guardrails

1. **Vercel Spend Management:** Configure Spend Management with a hard limit of **$0.00**; email notification at 75 GB bandwidth.
2. **Cloudflare R2 Billing Alarm:** Configure an automated billing notification at **$1.00**; enable bucket-level rate limiting on Class A operations.
3. **Google Cloud Gemini Quota Caps:** In Google Cloud Console, cap daily requests to **1,000 requests/day** to prevent infinite loop billing.
4. **Render Account Free Hour Depletion:** Render provides 750 free hours shared across all free services on an account. Strictly maintain **exactly 1 single web service** to avoid premature exhaustion.
5. **Neon Serverless Storage Limit:** Exceeding 0.5 GiB blocks database writes. Background orphan cleanup jobs keep storage well below this threshold.

---

## 6. Items Requiring Provider Price Verification Prior to Provisioning

The following items are marked with **`CURRENT PROVIDER VERIFICATION REQUIRED`** and must be reviewed against live provider pricing pages before entering Phase 8B.2:

1. **Render Static Outbound IP Add-on:** Listed at $4.00/mo. Must be verified in Render billing documentation.
2. **Render Starter Web Service:** Listed at $7.00/mo. Verify current plan rates and RAM allocations.
3. **Neon Launch Tier Storage Overages:** Verify per-GiB rates if scaling beyond 0.5 GiB.
4. **MongoDB Atlas M10 Dedicated Tier:** Modeled at ~$60.00/mo for production reference; verify live hourly rates.
5. **USD to INR Exchange Rate:** Modeled at 1 USD = 83.50 INR. Subject to commercial forex fluctuations.

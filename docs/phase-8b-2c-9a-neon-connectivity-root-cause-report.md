# CAUSECHAIN — PHASE 8B.2C.9A
## NEON CONNECTIVITY ROOT-CAUSE INVESTIGATION REPORT

- **Role**: Senior Network Reliability Engineer, PostgreSQL Connectivity Specialist, and Cloud Infrastructure Security Auditor
- **Repository**: `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`
- **Previous Report**: `docs/phase-8b-2c-9-neon-staging-readiness-report.md`
- **Authorization Scope**: Network & Protocol Diagnostics Only (Zero PostgreSQL Authentication, Zero SQL, Zero Credentials Sent, Zero Config Modifications)
- **Reference Date**: 2026-11-30

---

## 1. EXECUTIVE SUMMARY & FINAL VERDICT

### Final Verdict
```text
LIKELY ROOT CAUSE
```

### Root-Cause Summary
During Phase 8B.2C.9 (13:42–13:46 IST), outbound TCP connections to port `5432` on both Neon staging endpoints completed TCP 3-way handshakes and then immediately received `ECONNRESET` (`read ECONNRESET`) upon sending the 8-byte PostgreSQL `SSLRequest` or a direct TLS `ClientHello`, while port `443` direct TLS 1.3 succeeded (`authorized: true`).

During Phase 8B.2C.9A (15:43–15:56 IST), diagnostic re-testing **with the `CloudflareWARP` tunnel interface active (`172.16.0.2`)** demonstrated that:
- Both `ep-muddy-salad-bi1fenhw.c-5.ap-southeast-1.aws.neon.tech` (direct) and `ep-muddy-salad-bi1fenhw-pooler.c-5.ap-southeast-1.aws.neon.tech` (pooled) resolve cleanly to AWS Singapore (`ap-southeast-1`) IPv4/IPv6 addresses (`PASS`).
- All three resolved IPv4 addresses (`47.131.202.219`, `54.255.3.74`, `18.136.225.198`) and both hostnames complete TCP `5432` handshakes, respond **`S`** to the PostgreSQL 8-byte `SSLRequest`, and complete **full TLS 1.3 (`TLS_AES_256_GCM_SHA384`) handshakes with `authorized: true`** against `*.c-5.ap-southeast-1.aws.neon.tech` (`PASS`).
- Windows Defender Firewall has no outbound block rules targeting port `5432` or Node.js, and WinHTTP has no proxy configured (`PASS`).

**Conclusion**: Neon's endpoints, DNS, and TLS certificates are healthy and properly configured. The earlier `ECONNRESET` on port `5432` (while port `443` succeeded) is **likely caused by upstream network/ISP filtering (DPI resetting non-443/port-5432 traffic on the `10.4.102.9` Wi-Fi network) or a transient tunnel state**, which is bypassed when traffic is encapsulated through the active `CloudflareWARP` tunnel (`172.16.0.2`). Because an independent A/B test on an alternate network (e.g., mobile hotspot) or with WARP toggled off was not executed during this read-only session, the verdict is **LIKELY ROOT CAUSE** (Classification **B: ISP or network filtering**).

---

## 2. INITIAL REPOSITORY AND ENVIRONMENT BASELINE

| Item | Observed Value | Status |
| :--- | :--- | :--- |
| **Git Branch** | `master` | **PASS** |
| **Git HEAD** | `ab314ed745102158865c38642d83cec9c9e0c4ec` | **PASS** |
| **Git Porcelain Entries** | `198` (existing user changes preserved; 0 commits/staging) | **PASS** |
| **Protected Directories** | `.agents/` and `.github/` intact | **PASS** |
| **Direct Endpoint (`DIRECT_URL`)** | `ep-muddy-salad-bi1fenhw.c-5.ap-southeast-1.aws.neon.tech`, port `5432`, `isPooler: false` | **PASS** |
| **Pooled Endpoint (`DATABASE_URL`)** | `ep-muddy-salad-bi1fenhw-pooler.c-5.ap-southeast-1.aws.neon.tech`, port `5432`, `isPooler: true` | **PASS** |
| **Region Verification** | Both endpoints target `ap-southeast-1` (Singapore) | **PASS** |

*Note: No usernames, passwords, connection strings, query parameters, or CA contents were printed or logged.*

---

## 3. DIRECT ENDPOINT DNS RESULTS (`ep-muddy-salad-bi1fenhw.c-5.ap-southeast-1.aws.neon.tech`)

- **Resolver Used**: `127.0.2.2` (`connectivity-check.warp-svc`)
- **CNAME Target**: `c-5.ap-southeast-1.aws.neon.tech`
- **IPv4 (`A`) Records (Lookup 1 & Lookup 2)**:
  - `47.131.202.219` (TTL `300s` -> `299s`)
  - `54.255.3.74` (TTL `300s` -> `299s`)
  - `18.136.225.198` (TTL `300s` -> `299s`)
- **IPv6 (`AAAA`) Records**:
  - `2406:da18:1fd8:5d0b:54dd:de58:b397:4176` (TTL `300s`)
  - `2406:da18:1fd8:5d28:3072:ad69:1540:2068` (TTL `300s`)
  - `2406:da18:1fd8:5d13:dfd3:43de:d160:1d29` (TTL `300s`)
- **Consistency**: Repeated lookups returned identical IPv4/IPv6 sets (`PASS`).

---

## 4. POOLED ENDPOINT DNS RESULTS (`ep-muddy-salad-bi1fenhw-pooler.c-5.ap-southeast-1.aws.neon.tech`)

- **Resolver Used**: `127.0.2.2` (`connectivity-check.warp-svc`)
- **CNAME Target**: `c-5.ap-southeast-1.aws.neon.tech`
- **IPv4 (`A`) Records (Lookup 1 & Lookup 2)**:
  - `18.136.225.198` (TTL `300s` -> `299s`)
  - `54.255.3.74` (TTL `300s` -> `299s`)
  - `47.131.202.219` (TTL `300s` -> `299s`)
- **IPv6 (`AAAA`) Records**:
  - `2406:da18:1fd8:5d0b:54dd:de58:b397:4176` (TTL `300s`)
  - `2406:da18:1fd8:5d13:dfd3:43de:d160:1d29` (TTL `300s`)
  - `2406:da18:1fd8:5d28:3072:ad69:1540:2068` (TTL `300s`)
- **Consistency**: Both endpoints resolve to the same AWS `ap-southeast-1` Neon proxy cluster (`PASS`).

---

## 5. PER-IP TCP CONNECTIVITY MATRIX (PORT 5432)

Controlled diagnostic run (2 attempts per resolved IPv4 address: TCP-only clean close, and TCP + 8-byte `SSLRequest`):

| Target IPv4 | Mode | TCP Handshake | Connect Latency | Socket Outcome | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `47.131.202.219` | TCP-only | Completed | `164 ms` | Graceful close (`totalMs: 794`) | **PASS** |
| `47.131.202.219` | `SSLRequest` | Completed | `168 ms` | Received `'S'`, graceful close (`postSendMs: 158`) | **PASS** |
| `54.255.3.74` | TCP-only | Completed | `130 ms` | Graceful close (`totalMs: 678`) | **PASS** |
| `54.255.3.74` | `SSLRequest` | Completed | `127 ms` | Received `'S'`, graceful close (`postSendMs: 2676`) | **PASS** |
| `18.136.225.198` | TCP-only | Completed | `128 ms` | Graceful close (`totalMs: 678`) | **PASS** |
| `18.136.225.198` | `SSLRequest` | Completed | `184 ms` | Received `'S'`, graceful close (`postSendMs: 142`) | **PASS** |

*Zero socket resets (`ECONNRESET`) or timeouts occurred during this matrix.*

---

## 6. POSTGRESQL `SSLREQUEST` RESULTS (PORT 5432)

Sent only the 8-byte PostgreSQL `SSLRequest` packet (`len=8`, `code=80877103`; zero `StartupMessage`, zero credentials):

| Endpoint | TCP Connect | Response Byte | Post-Send Latency | Socket Reset | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ep-muddy-salad-bi1fenhw.c-5.ap-southeast-1.aws.neon.tech` | `246 ms` | `'S'` | `285 ms` | `false` | **PASS** |
| `ep-muddy-salad-bi1fenhw-pooler.c-5.ap-southeast-1.aws.neon.tech` | `390 ms` | `'S'` | `663 ms` | `false` | **PASS** |

*Contrast with Phase 8B.2C.9 (13:45 IST): At that time, both hostnames suffered `ECONNRESET` immediately after transmitting `SSLRequest`.*

---

## 7. TLS HANDSHAKE RESULTS (PORT 5432 AFTER `SSLREQUEST -> 'S'`)

After receiving `'S'`, upgraded the socket with `tls.connect({ socket, servername: host, rejectUnauthorized: true })` without sending any PostgreSQL `StartupMessage` or authentication:

| Property | Direct Endpoint | Pooled Endpoint |
| :--- | :--- | :--- |
| **TLS Handshake** | Succeeded (`PASS`) | Succeeded (`PASS`) |
| **Negotiated Version** | `TLSv1.3` | `TLSv1.3` |
| **Cipher Suite** | `TLS_AES_256_GCM_SHA384` | `TLS_AES_256_GCM_SHA384` |
| **Certificate Subject** | `CN=*.c-5.ap-southeast-1.aws.neon.tech` | `CN=*.c-5.ap-southeast-1.aws.neon.tech` |
| **Certificate Issuer** | `C=US, O=Let's Encrypt, CN=YR1` | `C=US, O=Let's Encrypt, CN=YR1` |
| **SAN Coverage** | `DNS:*.c-5.ap-southeast-1.aws.neon.tech` | `DNS:*.c-5.ap-southeast-1.aws.neon.tech` |
| **Validity Period** | `Nov 12 17:39:22 2026 GMT` – `Feb 10 17:39:21 2027 GMT` | `Nov 12 17:39:22 2026 GMT` – `Feb 10 17:39:21 2027 GMT` |
| **Chain & Hostname Verified** | `authorized: true` (`authorizationError: null`) | `authorized: true` (`authorizationError: null`) |

---

## 8. PORT 443 COMPARISON

| Property | Direct Endpoint (`:443`) | Pooled Endpoint (`:443`) |
| :--- | :--- | :--- |
| **TLS Handshake** | Succeeded (`PASS`) | Succeeded (`PASS`) |
| **Negotiated Version / Cipher** | `TLSv1.3` / `TLS_AES_256_GCM_SHA384` | `TLSv1.3` / `TLS_AES_256_GCM_SHA384` |
| **Certificate SAN & Verification** | `DNS:*.c-5.ap-southeast-1.aws.neon.tech` (`authorized: true`) | `DNS:*.c-5.ap-southeast-1.aws.neon.tech` (`authorized: true`) |

*Note: Port 443 TLS verification is for diagnostic comparison only; PostgreSQL connections are never routed over port 443.*

---

## 9. WINDOWS NETWORKING FINDINGS

- **Active Interfaces**:
  - `CloudflareWARP` (`Cloudflare WARP Interface Tunnel`): `Up`, IPv4 `172.16.0.2`, DNS `127.0.2.2`, `127.0.2.3`.
  - `Wi-Fi` (`Realtek RTL8822CE 802.11ac PCIe Adapter`): `Up`, IPv4 `10.4.102.9`, Default Gateway `10.4.103.254` (`0.0.0.0/0`, metric `40`).
- **Routing**: Primary Wi-Fi sits behind a `10.4.x.x` managed/NAT network, with `CloudflareWARP` providing an encrypted WireGuard/MASQUE tunnel overlay.

---

## 10. FIREWALL, PROXY, AND VPN FINDINGS

- **Windows Defender Firewall (`mpssvc`)**: `Running`. All three profiles (`Domain`, `Private`, `Public`) are `Enabled: True` with `DefaultOutboundAction: NotConfigured` (outbound allowed). No outbound block rule targets port `5432` or `node.exe`.
- **Microsoft Defender Antivirus (`WinDefend`)**: `Stopped`.
- **WinHTTP Proxy**: `Direct access (no proxy server)`.
- **VPN / Tunnel Services**: `CloudflareWARP` (`Running`), `ExpressVPNService` (`Running`).

---

## 11. ALTERNATE-NETWORK COMPARISON

- **Status**: **NOT TESTED** (No alternate network / mobile hotspot comparison was executed in this session).
- **Manual Comparison Procedure (If Re-Testing Needed)**:
  1. Connect to an independent network (e.g., personal mobile hotspot).
  2. Run the credential-free `SSLRequest` + TLS diagnostic against `ep-muddy-salad-bi1fenhw.c-5.ap-southeast-1.aws.neon.tech:5432` and `ep-muddy-salad-bi1fenhw-pooler.c-5.ap-southeast-1.aws.neon.tech:5432`.
  3. Compare whether `SSLRequest` returns `'S'` cleanly without `CloudflareWARP`.

---

## 12. NEON CONFIGURATION FINDINGS

- **Project / Region**: `ap-southeast-1` (`c-5.ap-southeast-1.aws.neon.tech`).
- **Endpoints**: Direct (`ep-muddy-salad-bi1fenhw...`) and Pooled (`ep-muddy-salad-bi1fenhw-pooler...`) both actively accept TCP `5432`, return `'S'` to `SSLRequest`, and serve valid Let's Encrypt `TLSv1.3` certificates.
- **IP Allowlisting / Suspension**: No evidence of IP allowlist rejection or endpoint suspension blocking port `5432` handshakes at 15:48–15:52 IST.

---

## 13. ROOT-CAUSE CLASSIFICATION

- **Classification**: **B. ISP or network filtering (upstream `10.4.x` Wi-Fi / DPI reset on port 5432 when unencapsulated, bypassed when `CloudflareWARP` tunnel is active)** — **LIKELY ROOT CAUSE**.
- **Ruled Out**:
  - *A (Local Windows Firewall / Proxy)*: No outbound 5432 block rules; WinHTTP is direct.
  - *C (DNS / Routing)*: Both endpoints resolve consistently to AWS `ap-southeast-1` IPs.
  - *D (Neon Endpoint Config)*: Neon endpoints respond `'S'` and complete `TLSv1.3` (`authorized: true`) on port `5432`.
  - *E (PostgreSQL Protocol Negotiation)*: `SSLRequest` -> `'S'` -> `TLSv1.3` succeeds cleanly under current tunnel state.

---

## 14. CONFIRMED FACTS

1. At 13:42–13:46 IST (Phase 8B.2C.9), TCP `5432` connected and then immediately reset (`ECONNRESET`) upon sending `SSLRequest` or direct TLS `ClientHello`, while port `443` TLS `1.3` succeeded.
2. At 15:43–15:56 IST (Phase 8B.2C.9A), with `CloudflareWARP` (`172.16.0.2`, DNS `127.0.2.2`) active, all 3 resolved IPv4 addresses and both hostnames on port `5432` returned `'S'` to `SSLRequest` and completed `TLSv1.3` (`authorized: true`).
3. Neon's `*.c-5.ap-southeast-1.aws.neon.tech` Let's Encrypt certificate (`Nov 12 2026`–`Feb 10 2027`) is valid and trusted by Windows/Node.js.

---

## 15. HYPOTHESES NOT YET ESTABLISHED

1. Whether the earlier `13:45 IST` `ECONNRESET` occurred because `CloudflareWARP` was disconnected/reconnecting at that moment (exposing port `5432` to `10.4.x` Wi-Fi DPI) or due to a transient upstream ISP reset. (Not directly observed because interface state was not captured at 13:45 IST.)

---

## 16. RECOMMENDED NEXT DIAGNOSTIC STEP

Because port `5432` `SSLRequest` + `TLSv1.3` now succeeds cleanly across both direct and pooled Neon endpoints under the current `CloudflareWARP` tunnel:
- **Re-run Phase 8B.2C.9 (Gate A Read-Only Neon Staging Preflight)** in a new authorized turn while keeping `CloudflareWARP` connected (or from an unrestricted network/CI environment) so that the live PostgreSQL 18 catalog, `_prisma_migrations`, `vector` extension, and `neondb_owner` privileges can be verified read-only.

---

## 17. EXPLICIT SAFETY AFFIRMATION

- **Zero PostgreSQL authentication** occurred.
- **Zero SQL** was executed.
- **Zero database connections** (authenticated sessions) were established.
- **Zero migrations** were run.
- **Zero TLS downgrades** occurred (`rejectUnauthorized: true` and `servername` SNI were enforced on every test).
- **Zero firewall, DNS, proxy, VPN, or Neon configurations** were modified.
- **Zero cloud deployments** or source code changes occurred.

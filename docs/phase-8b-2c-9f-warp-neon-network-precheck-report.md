# CAUSECHAIN — PHASE 8B.2C.9F
## WARP RECOVERY & NEON NETWORK PRECHECK REPORT

- **Role:** Senior Windows Network Diagnostics Engineer and PostgreSQL Connectivity Specialist
- **Repository:** `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN` (Git `master` HEAD: `ab314ed745102158865c38642d83cec9c9e0c4ec`)
- **Scope:** Read-Only Network Precheck Only (Zero WARP/DNS/Routing/Firewall/Adapter Changes, Zero PostgreSQL Auth, Zero SQL, Zero Migrations, Zero Source Edits)
- **Execution Date & Window:** `2026-11-30` (`20:47:15`–`20:50:38 IST` / `15:17:15`–`15:20:38Z`)

---

## FINAL DECISION

```text
BLOCKED
```

**Gate A Readiness Assessment:** Full Gate A is **NOT safe or possible to attempt yet**. Cloudflare WARP remains manually disconnected (`Disconnected — Reason: Manual Disconnection`), the `CloudflareWARP` virtual interface is absent, and Neon DNS resolution fails across both configured endpoints (`ENOTFOUND`, `EREFUSED`, `RCODE_REFUSED`). Precheck stopped cleanly after Sections 2 and 3; zero TCP packets, `SSLRequest` payloads, TLS handshakes, authentication attempts, or SQL queries touched Neon.

---

## 1. WARP STATE (`FAIL`)

Captured at `2026-11-30T15:17:15.7816354Z` (`20:47:15.7926435+05:30`):

- **`warp-cli status`**:
  ```text
  Status update: Disconnected
  Reason: Manual Disconnection
  ```
- **Windows WARP Services**:
  - `CloudflareWARP` (`Cloudflare WARP`, `Automatic`): **`Running`**
  - `WarpJITSvc` (`Warp JIT Service`, `Manual`): **`Stopped`**
- **`warp-cli settings` (relevant fields)**:
  - `Always On: false` (`derived`)
  - `Switch Locked: false` (`override`)
  - `Mode: Warp` (`default`)
  - `WARP tunnel protocol: MASQUE` (`network policy`, HTTP/3 with HTTP/2 fallback)
  - `Disabled for Wifi: false` / `Disabled for Ethernet: false` / `Disable Auto Fallback: false`
- **WARP Service Log Evidence (`C:\ProgramData\Cloudflare\cfwarp_service_log.txt`)**:
  - Latest IPC status broadcast at `2026-11-30T15:17:15.876Z`:
    `DEBUG main_loop: warp_ipc_helpers: Sending IPC status update: Disconnected(Manual)`
  - Daemon telemetry notes `registration was none!` when attempting `actor_statistics::handler` upload while disconnected, confirming the service is running in user-initiated `Disconnected(Manual)` state rather than crashed or driver-corrupted.

---

## 2. ACTIVE ADAPTER & ROUTING STATE (`FAIL` FOR WARP)

| ifIndex | Adapter Name | Description | Status | LinkSpeed | IPv4 Address | DNS Servers |
| :---: | :--- | :--- | :---: | :---: | :--- | :--- |
| `15` | **`Wi-Fi`** | `Realtek RTL8822CE 802.11ac PCIe Adapter` | **`Up`** | `130 Mbps` | `192.168.31.94` | `192.168.31.1`, `2409:4091:802b:da23:869e:56ff:feda:aa0` |
| `7` | `Local Area Connection` | `TAP-Windows Adapter V9` | `Disconnected` | `1 Gbps` | `169.254.10.189` (link-local) | IPv6 site-local defaults |
| `9` | `Ethernet 2` | `ExpressVPN TAP Adapter` | `Disconnected` | `1 Gbps` | `169.254.130.22` (link-local) | IPv6 site-local defaults |
| `13` | `Ethernet` | `Realtek Gaming GbE Family Controller` | `Disconnected` | `0 bps` | `169.254.51.3` (link-local) | `172.16.10.1`, `192.168.168.1` (DHCP stale) |
| `17` | `Bluetooth Network Connection` | `Bluetooth Device (Personal Area Network)` | `Disconnected` | `3 Mbps` | `169.254.29.12` (link-local) | IPv6 site-local defaults |
| — | **`CloudflareWARP`** | Cloudflare WARP Virtual Adapter | **ABSENT** | — | — | — |

- **Active Wi-Fi Network (`netsh wlan show interfaces`):** `SSID: Palla`, `AP BSSID: 06:9e:56:da:0a:a1`, `802.11n`, `130 Mbps` Rx/Tx. (Note: host moved from earlier `srmap-byod` campus Wi-Fi seen in `9D` onto home/local `Palla` Wi-Fi.)
- **ExpressVPN Interference Check:** `ExpressVPNService` is `Running` (`Automatic`), but `ExpressVPN TAP Adapter` (`Ethernet 2`) is `Disconnected` with zero default routes; ExpressVPN is not intercepting traffic.
- **Current Default Routes (`Get-NetRoute`):**
  - **IPv4 `0.0.0.0/0`:** `ifIndex 15` (`Wi-Fi`) -> NextHop `192.168.31.1`, RouteMetric `0`, InterfaceMetric `50`
  - **IPv6 `::/0`:** `ifIndex 15` (`Wi-Fi`) -> NextHop `fe80::869e:56ff:feda:aa0`, RouteMetric `16`, InterfaceMetric `50`
  - **Local Subnet:** `192.168.31.0/24` on `Wi-Fi` (`ifIndex 15`) and `127.0.0.0/8` on `Loopback Pseudo-Interface 1`.

---

## 3. ORDINARY INTERNET CONNECTIVITY (`PASS`)

Safe read-only HTTPS requests executed at `2026-11-30T15:18Z` confirm general IPv4 and IPv6 internet and TLS 1.3 connectivity works normally on `Palla` Wi-Fi:

| Target URL | Result | HTTP Status | Remote IP Used | TLS Protocol | `authorized` | Latency |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: |
| `https://oauth2.googleapis.com/tokeninfo` | **PASS** | `400` (expected without token) | `192.178.158.95` (IPv4) | `TLSv1.3` | `true` | `2981 ms` |
| `https://www.google.com/generate_204` | **PASS** | `204` | `2001:4860:482a:7700::` (IPv6) | `TLSv1.3` | `true` | `681 ms` |
| `https://1.1.1.1/cdn-cgi/trace` | **PASS** | `200` | `1.1.1.1` (IPv4) | `TLSv1.3` | `true` | `1490 ms` |
| `https://daily-cloudcode-pa.googleapis.com/` | **PASS** | `404` | `2001:4860:4845:400::` (IPv6) | `TLSv1.3` | `true` | `1092 ms` |

*Significance:* Both Google OAuth (`oauth2.googleapis.com`) and Antigravity Cloud Code (`daily-cloudcode-pa.googleapis.com`) resolve and complete TLS 1.3 cleanly. There is **no** general internet outage.

---

## 4. DNS RESOLVER & COMPARISON FINDINGS (`PASS` GOOGLE / `FAIL` NEON)

### Active Resolver Configuration
- **Node.js `dns.getServers()`:** `["2409:4091:802b:da23:869e:56ff:feda:aa0", "192.168.31.1"]`
- **Windows `Wi-Fi` DNS Servers:** `192.168.31.1` (IPv4 router) and `2409:4091:802b:da23:869e:56ff:feda:aa0` (IPv6 router/ISP DNS)

### Google Hostnames DNS Results (`PASS`)

| Hostname | Node `dns.lookup` | Node `resolve4` (A) | Node `resolve6` (AAAA) | `Resolve-DnsName -Type A` | `Resolve-DnsName -Type AAAA` | Divergence? |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `daily-cloudcode-pa.googleapis.com` | **PASS** (`8` IPv6 + `8` IPv4) | **PASS** (`172.217.112.4`–`119.4`) | **PASS** (`2001:4860:4840:400::`–`4847:400::`) | **PASS** (identical `8` A records on both `192.168.31.1` and `2409:...`) | **PASS** (identical `8` AAAA records on both servers) | None |
| `oauth2.googleapis.com` | **PASS** (`192.178.158.95`, `2404:6800:4013:813::5f`) | **PASS** (`192.178.158.95`) | **PASS** (`2404:6800:4013:813::5f`) | **PASS** (`192.178.158.95`) | **PASS** (`2404:6800:4013:813::5f`) | None |

---

## 5. DIRECT NEON DNS RESULT (`FAIL`)

Target hostname (from `backend/.env.staging.local` `DIRECT_URL`, endpoint ID redacted per prior report convention): `ep-muddy***.c-5.ap-southeast-1.aws.neon.tech`.

| Diagnostic Method | Server Queried | Result | Exact Error / Returned Records |
| :--- | :--- | :---: | :--- |
| **Node.js `dns.lookup(host, { all: true })`** | System DNS (`getaddrinfo`) | **FAIL** | `code: "ENOTFOUND"`, `message: "getaddrinfo ENOTFOUND ep-muddy***.c-5.ap-southeast-1.aws.neon.tech"` |
| **Node.js `dns.resolve4`** | `["2409:4091:...", "192.168.31.1"]` | **FAIL** | `code: "EREFUSED"`, `message: "queryA EREFUSED ..."` |
| **Node.js `dns.resolve6`** | `["2409:4091:...", "192.168.31.1"]` | **FAIL** | `code: "EREFUSED"`, `message: "queryAaaa EREFUSED ..."` |
| **Windows `Resolve-DnsName -Type A`** | System default / `192.168.31.1` / `2409:4091:...` | **FAIL** | `RCODE_REFUSED` (`DNS operation refused`) on default lookup and both explicit `-Server 192.168.31.1` and `-Server 2409:4091:802b:da23:869e:56ff:feda:aa0` |
| **Windows `Resolve-DnsName -Type AAAA`** | System / `192.168.31.1` / `2409:4091:...` | **PARTIAL / ANOMALOUS** | Returned CNAME (`Type 5` -> `c-5.ap-southeast-1.aws.neon.tech`) + `3` IPv6 `AAAA` records (`2406:da18:1fd8:5d0b:54dd:de58:b397:4176`, `2406:da18:1fd8:5d13:dfd3:43de:d160:1d29`, `2406:da18:1fd8:5d28:3072:ad69:1540:2068`) |

**System DNS vs Node.js Divergence on Direct Neon:** Windows `Resolve-DnsName -Type AAAA` obtained a CNAME -> AAAA chain on both router resolvers while `Resolve-DnsName -Type A` returned `RCODE_REFUSED` and Node.js `dns.lookup` (`ENOTFOUND`), `dns.resolve4` (`EREFUSED`), and `dns.resolve6` (`EREFUSED`) all failed completely. Because Prisma/`pg` uses Node.js `dns.lookup` (and requires a healthy IPv4/IPv6 endpoint via system `getaddrinfo`), Direct Neon DNS resolution **FAILS**.

---

## 6. POOLED NEON DNS RESULT (`FAIL`)

Target hostname (from `backend/.env.staging.local` `DATABASE_URL`): `ep-muddy***-pooler.c-5.ap-southeast-1.aws.neon.tech`.

| Diagnostic Method | Server Queried | Result | Exact Error |
| :--- | :--- | :---: | :--- |
| **Node.js `dns.lookup(host, { all: true })`** | System DNS (`getaddrinfo`) | **FAIL** | `code: "ENOTFOUND"`, `message: "getaddrinfo ENOTFOUND ep-muddy***-pooler.c-5.ap-southeast-1.aws.neon.tech"` |
| **Node.js `dns.resolve4`** | `["2409:4091:...", "192.168.31.1"]` | **FAIL** | `code: "EREFUSED"`, `message: "queryA EREFUSED ..."` |
| **Node.js `dns.resolve6`** | `["2409:4091:...", "192.168.31.1"]` | **FAIL** | `code: "EREFUSED"`, `message: "queryAaaa EREFUSED ..."` |
| **Windows `Resolve-DnsName -Type A`** | System / `192.168.31.1` / `2409:4091:...` | **FAIL** | `RCODE_REFUSED` (`DNS operation refused`) on all queries |
| **Windows `Resolve-DnsName -Type AAAA`** | System / `192.168.31.1` / `2409:4091:...` | **FAIL** | `RCODE_REFUSED` (`DNS operation refused`) on all queries |

*Divergence:* Zero divergence — both Windows DNS and Node.js fail identically across every query method and both local DNS servers (`192.168.31.1` and `2409:4091:802b:da23:869e:56ff:feda:aa0`).

---

## 7. GATED NEON CONNECTIVITY STAGES (SECTIONS 4–6)

Because **Section 2 (WARP Connected + `CloudflareWARP` Up)** failed and **Section 3 (Neon Direct & Pooled DNS)** failed, all downstream Neon protocol stages were strictly skipped per safety protocol:

- **Section 4 — TCP Port 5432:** **`NOT TESTED`** (blocked by failed WARP & DNS preconditions; zero SYN packets sent to Neon).
- **Section 5 — PostgreSQL SSLRequest:** **`NOT TESTED`** (zero `SSLRequest` or `StartupMessage` bytes sent).
- **Section 6 — TLS Verification:** **`NOT TESTED`** (zero TLS connections opened to Neon).

---

## 8. CLASSIFICATION MATRIX (SECTION 7)

### Neon Precheck Matrix

| Check | Direct Neon | Pooled Neon |
| :--- | :---: | :---: |
| **DNS** | **FAIL** (`getaddrinfo ENOTFOUND`; `EREFUSED` / `RCODE_REFUSED` on `A`; anomalous `AAAA` CNAME only) | **FAIL** (`getaddrinfo ENOTFOUND`; `EREFUSED` & `RCODE_REFUSED` on all `A`/`AAAA`) |
| **TCP 5432** | **NOT TESTED** | **NOT TESTED** |
| **PostgreSQL SSLRequest** | **NOT TESTED** | **NOT TESTED** |
| **TLS handshake** | **NOT TESTED** | **NOT TESTED** |
| **Certificate validation** | **NOT TESTED** | **NOT TESTED** |

### Surrounding Environment Preconditions

| Check | Status | Details |
| :--- | :---: | :--- |
| **`warp-cli status`** | **FAIL** | `Disconnected — Reason: Manual Disconnection` |
| **`CloudflareWARP` Adapter** | **FAIL** | Absent from `Get-NetAdapter` |
| **General Internet (`443`)** | **PASS** | `oauth2.googleapis.com`, `google.com`, `1.1.1.1`, `daily-cloudcode-pa.googleapis.com` all TLS 1.3 OK |
| **Google DNS Resolution** | **PASS** | Both `A` and `AAAA` match between Windows & Node.js |

---

## 9. REMAINING BLOCKERS & REMEDIATION STEPS FOR USER

1. **Cloudflare WARP Manually Disconnected (`Disconnected — Reason: Manual Disconnection`):** Re-enable Cloudflare WARP manually via the Windows system tray app (`Always On` toggle ON / Connect) and confirm `warp-cli status` reports **`Connected`** and `Get-NetAdapter` shows **`CloudflareWARP`** as **`Up`**.
2. **Router/ISP DNS Refusal (`192.168.31.1` / `2409:4091:...` returning `RCODE_REFUSED`):** While WARP is disconnected on the `Palla` Wi-Fi network, the local IPv4/IPv6 DNS resolvers refuse lookups for `*.aws.neon.tech` (`EREFUSED`/`ENOTFOUND`). Enabling WARP in `Mode: Warp` routes DNS through Cloudflare's DNS-over-WARP (`DoH`) resolver and encapsulates port `5432` away from local ISP/router filtering (as established in Phase 8B.2C.9A).

---

## 10. FINAL SAFETY CONFIRMATION

Confirmed unconditionally for Phase 8B.2C.9F (`2026-11-30T15:17Z`–`15:21Z`):
- **Zero PostgreSQL authentication attempts**
- **Zero SQL queries**
- **Zero database writes**
- **Zero Prisma migrations**
- **Zero network configuration changes** (DNS, firewall, proxy, adapters, and routes untouched)
- **Zero WARP or VPN changes** (WARP left in `Disconnected — Reason: Manual Disconnection`; ExpressVPN untouched)
- **Zero application source code changes** (only this diagnostic report was created; all existing user modifications and diagnostic scripts remain intact)

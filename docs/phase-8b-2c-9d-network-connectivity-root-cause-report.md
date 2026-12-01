# CAUSECHAIN — PHASE 8B.2C.9D
## WARP DISCONNECTION AND ANTIGRAVITY CLOUD CODE CONNECTIVITY DIAGNOSIS

- **Role**: Senior Windows Network Diagnostics Engineer, Cloud Connectivity Engineer, and Application Security Auditor
- **Repository**: `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`
- **Authorization Scope**: Read-Only Diagnostics Only (Zero Service Restarts, Zero WARP/VPN/Network Changes, Zero Database Auth, Zero SQL, Zero Migrations, Zero Git Mutations)
- **Reference Date**: 2026-11-30

---

## 1. EXECUTIVE SUMMARY

Forensic investigation of Windows network state, `C:\ProgramData\Cloudflare\cfwarp_service_log.txt`, `C:\Users\testp\.gemini\antigravity\cli.log`, Windows Event Logs, and pre-authentication network probes established clear, evidence-backed explanations for both **Issue A (WARP / Neon)** and **Issue B (Antigravity Cloud Code)**:

1. **Issue A — Cloudflare WARP `Disconnected — Reason: Settings Changed` (`VERIFIED`)**:
   - WARP service logs prove that at **`16:10:40.136 IST` (`10:40:40.136Z`)**, `warp-svc` received an IPC command `SetAlwaysOn(false)` (`event="UserToggledV0" toggle="off"`), transitioning `UserOverrides.always_on` from `true` to `false`.
   - `warp-svc` intentionally stopped the tunnel and logged `Disconnecting after always_on change disconnected_reason=Disconnected(SettingsChanged) always_on=false`, tearing down the `CloudflareWARP` adapter and reverting `Wi-Fi` (`srmap-byod`, `10.4.102.9`) DNS to DHCP (`172.16.10.1`, `192.168.168.1`).
   - With WARP disconnected, unencapsulated TCP port `5432` probes to both Neon endpoints complete TCP handshakes in `63–64 ms` and immediately reset (`ECONNRESET`) in `4–6 ms` before `SSLRequest` returns `'S'`, confirming persistent port `5432` filtering/reset on the `srmap-byod` Wi-Fi path.

2. **Issue B — Antigravity `daily-cloudcode-pa.googleapis.com:443` `TLS handshake timeout` (`VERIFIED`)**:
   - `cli.log` shows a single transient `attempt 1 failed (... net/http: TLS handshake timeout)` at **`16:18:16.991 IST`** (8 minutes *after* WARP disconnected), which recovered automatically after a `4s` retry (`16:18:43 IST` onward succeeded across 20+ consecutive calls).
   - Earlier while WARP was connected (`15:59:30–16:10:34 IST`), Antigravity's Go `net/http` streams suffered 4 connection drops (`wsasend: forcibly closed` over WARP's IPv6 tunnel `[2606:4700:110:...]->[2001:4860:484x:400::]:443` and an IPv4 timeout over `172.16.0.2`), alongside `5.4%–8.0%` packet loss and `DnsProxy timeout` entries logged by WARP on `srmap-byod`.
   - Current live probes to `daily-cloudcode-pa.googleapis.com:443` succeed cleanly over all 4 tested IPv4 endpoints (`23–26 ms` TCP, `27–63 ms` `TLSv1.3`, `ALPN h2`, `authorized: true`). Direct IPv6 fails immediately with `ENETUNREACH` (`8 ms`) because `srmap-byod` lacks IPv6 routing when WARP is off.

3. **ExpressVPN Interaction (`VERIFIED` No Interference in Current Failure)**:
   - `ExpressVPNService` and `expressvpnd` are running, but `ExpressVPN TAP Adapter` is `Disconnected` with zero active routes. It did **not** trigger WARP's `SettingsChanged` state.

4. **Correlation Conclusion**:
   - The two issues have **distinct immediate triggers** (`SetAlwaysOn(false)` user toggle for Issue A; transient >10s TLS stall on `srmap-byod` Wi-Fi at `16:18:16 IST` for Issue B), both occurring over the same underlying `srmap-byod` (`10.4.x`) campus/managed Wi-Fi network that deterministically blocks/resets unencapsulated port `5432` (Neon) while exhibiting intermittent packet loss on port `443` (Cloud Code).

---

## 2. GIT AND WORKING-TREE BASELINE

| Check | Value | Status |
| :--- | :--- | :--- |
| **Git Branch** | `master` | **VERIFIED** |
| **Git HEAD** | `ab314ed745102158865c38642d83cec9c9e0c4ec` | **VERIFIED** |
| **Porcelain Entries** | `201` (all existing user changes, `gate_a_precheck.js`, `check_warp.ps1`, and prior reports preserved) | **VERIFIED** |

---

## 3. WARP STATUS AND DIAGNOSTIC EVIDENCE

### Live CLI & Service State (`17:28 IST`)
- **`warp-cli status`**: `Status update: Disconnected`, `Reason: Settings Changed`
- **`warp-cli settings` (relevant fields)**:
  - `Always On: false`
  - `Switch Locked: false`
  - `Mode: Warp`
  - `WARP tunnel protocol: MASQUE` (`HTTP/3 with HTTP/2 fallback`, post-quantum enabled)
  - `Disabled for Wifi: false` / `Disabled for Ethernet: false`
  - `Disable Auto Fallback: false`
  - `Registration Scope: System`
- **Services**:
  - `CloudflareWARP` (`Automatic`): `Running`
  - `WarpJITSvc` (`Manual`): `Stopped`
- **Processes**:
  - `Cloudflare WARP` (`PID 16236`, started `10:49:20`)
  - `warp-svc` (`PID 4752`)

### Forensic Log Timeline (`C:\ProgramData\Cloudflare\cfwarp_service_log.txt`)

| Timestamp (IST) | Timestamp (UTC) | Exact Log Event | Interpretation |
| :--- | :--- | :--- | :--- |
| `13:49:40` | `08:19:40Z` | `WARP status: Unable(NoNetwork)` | Network drop / sleep-wake (`POWEREVENT`) |
| `14:30:31` | `09:00:31Z` | `NetworkInfoChanged("PrimaryInterfacesChanged... SsidChanged")` -> `Disconnected(Manual)` | Wi-Fi interface / SSID change on `srmap-byod` |
| `15:37:16` | `10:07:16Z` | `Ipc request: SetAlwaysOn(true)` (`UserToggledV0 toggle="on"`) | User switched WARP ON; MASQUE tunnel connected (`15:37:28 IST`) |
| `15:42`–`15:47` | `10:12`–`10:17Z` | `NetworkDegraded { loss_percent: 5.4%..8.0%, rtt_ms: 81..115 }` | Packet loss on underlying `srmap-byod` Wi-Fi path |
| `16:10:40.136` | `10:40:40.136Z` | `Ipc request: SetAlwaysOn(false)` (`UserToggledV0 toggle="off"`) | User/GUI toggled WARP switch OFF (`always_on: true -> false`) |
| `16:10:40.155` | `10:40:40.155Z` | `Disconnecting after always_on change disconnected_reason=Disconnected(SettingsChanged)` | Daemon cleanly tore down tunnel and restored DHCP DNS |
| `17:28:27` | `11:58:27Z` | `Sending IPC status update: Disconnected(SettingsChanged)` | Current persistent state |

### Evaluation of `Settings Changed` Causes
- **WARP `always_on` switched to `false`**: **VERIFIED** (`SetAlwaysOn(false)` logged at `16:10:40.136 IST`).
- **DNS-only mode**: **Ruled out** (`Mode: Warp`, `WARP tunnel protocol: MASQUE`).
- **Policy restriction / crash / driver corruption / VPN interference**: **Ruled out**.

---

## 4. ADAPTER AND ROUTING STATE

| Adapter Name | Description | Status | AdminStatus | Driver Version |
| :--- | :--- | :--- | :--- | :--- |
| `Wi-Fi` | Realtek RTL8822CE 802.11ac PCIe Adapter | `Up` | `Up` | Active (`10.4.102.9`) |
| `Ethernet` | Realtek Gaming GbE Family Controller | `Disconnected` | `Up` | Cable unplugged |
| `Ethernet 2` | ExpressVPN TAP Adapter | `Disconnected` | `Up` | `9.24.2.45` (Signed) |
| `Local Area Connection` | TAP-Windows Adapter V9 | `Disconnected` | `Up` | Unplugged |
| `CloudflareWARP` | Cloudflare WARP Interface Tunnel (Wintun) | **Absent** | — | Removed on disconnect |

- **IPv4 Routing (`Wi-Fi`)**: `10.4.102.9` -> Gateway `10.4.103.254` (`0.0.0.0/0`, metric `40`).
- **DNS (`Wi-Fi`)**: `172.16.10.1`, `192.168.168.1`.
- **Proxies**: WinHTTP `Direct access (no proxy server)`; WinINET `ProxyEnable: 0`; `HTTP_PROXY` / `HTTPS_PROXY` unset.
- **Windows Event Log Note**: `13:44:42 IST` recorded a `Tcpip` Warning (`ephemeral port number from the global UDP port space` exhausted), not recurring at `16:18` or `17:28 IST`.

---

## 5. EXPRESSVPN FINDINGS

- **Service**: `ExpressVPNService` (`Automatic`, `Running`).
- **Process**: `expressvpnd` (`PID 6820`).
- **Adapter**: `ExpressVPN TAP Adapter` (`Status: Disconnected`).
- **Active Routes**: Zero active ExpressVPN routes in `Get-NetRoute`.
- **Windows Event Logs**: Only `nssm` `POWEREVENT` power-notification entries (`12:53`–`15:53 IST`).
- **Conclusion**: **VERIFIED** that ExpressVPN is idle/disconnected and did **not** cause WARP's `Disconnected(SettingsChanged)` or Antigravity's `16:18 IST` TLS timeout. Coexistence conflict is **NOT ESTABLISHED** while ExpressVPN remains disconnected, though running both concurrently if connected could contend for default routes/DNS.

---

## 6. NEON ENDPOINT DIAGNOSTICS (`17:31 IST`, PRE-AUTH ONLY)

Zero credentials sent; zero authenticated sessions opened:

| Endpoint (Masked) | DNS Result | TCP `5432` | `SSLRequest` Outcome | TLS Handshake | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Direct (`ep-muddy***.c-5.ap-southeast-1.aws.neon.tech`)** | 3 IPv4s resolved | Connected (`64 ms`) | **`ECONNRESET`** after `6 ms` (no `'S'` byte) | `BLOCKED` | **FAIL** |
| **Pooled (`ep-muddy***.c-5.ap-southeast-1.aws.neon.tech`)** | 3 IPv4s resolved | Connected (`63 ms`) | **`ECONNRESET`** after `4 ms` (no `'S'` byte) | `BLOCKED` | **FAIL** |

- **Comparison with WARP-Connected Baseline (Phase 8B.2C.9A, `15:48 IST`)**:
  - When WARP was connected, TCP connect took `127–390 ms` (transiting WARP MASQUE to Singapore) and returned `'S'` + `TLSv1.3` (`authorized: true`) across all 3 IPs.
  - With WARP disconnected, TCP connects in `63–64 ms` and resets in `4–6 ms` immediately upon `SSLRequest`, strongly indicating local/campus gateway interception or immediate firewall RST on `srmap-byod` (`10.4.102.9`) for port `5432`.

---

## 7. GOOGLE CLOUD CODE API DIAGNOSTICS (`daily-cloudcode-pa.googleapis.com:443`)

### Live Probes (`17:31–17:32 IST`)
- **DNS `A` Records (`8` IPs)**: `172.217.112.4` through `172.217.119.4` (TTL `179s`, `0 ms` cached).
- **DNS `AAAA` Records (`8` IPv6s)**: `2001:4860:4840:400::` through `2001:4860:4847:400::` (TTL `198s`).
- **IPv4 TCP + TLS Probes (4 tested IPs)**:
  - `172.217.115.4:443`: TCP `25 ms`, `TLSv1.3` `63 ms` (`TLS_AES_256_GCM_SHA384`, `ALPN h2`, `Google Trust Services`, `authorized: true`)
  - `172.217.112.4:443`: TCP `23 ms`, `TLSv1.3` `28 ms` (`authorized: true`)
  - `172.217.117.4:443`: TCP `26 ms`, `TLSv1.3` `27 ms` (`authorized: true`)
  - `172.217.118.4:443`: TCP `23 ms`, `TLSv1.3` `29 ms` (`authorized: true`)
- **IPv6 TCP Probe (`2001:4860:4845:400:::443`)**: Immediate `ENETUNREACH` (`8 ms`) because `srmap-byod` lacks global IPv6 routing (Go Happy Eyeballs falls back to IPv4).

### Antigravity Error Log Findings (`C:\Users\testp\.gemini\antigravity\cli.log`)
- **`15:37:16–15:37:22 IST`**: WARP tunnel startup (`Connecting(ConfiguringFirewallRules)`) aborted open `10.4.102.9->172.217.x.x:443` sockets (`wsarecv: aborted by software in your host machine`) and temporarily blocked socket access.
- **`15:59:30–16:10:34 IST`**: While WARP was active, 4 `streamGenerateContent` requests dropped over WARP's IPv6 address `[2606:4700:110:...]:443` (`wsasend: forcibly closed`) and IPv4 `172.16.0.2` (`16:08:36`).
- **`16:18:16.991 IST`**: `attempt 1 failed (Post "https://daily-cloudcode-pa.googleapis.com/v1internal:streamGenerateContent?alt=sse": net/http: TLS handshake timeout), retrying in 4s`. Subsequent calls from `16:18:43 IST` through `17:32 IST` succeeded (`20+` calls).
- **Stage Classification for Issue B**: Transient **TLS handshake timeout** (`>10s`) at `16:18:16 IST` on `srmap-byod` (DNS, persistent TCP/443 reachability, and certificate validation are all healthy).

---

## 8. CORRELATION ANALYSIS

| Diagnostic | Neon PostgreSQL (`:5432`) | Google Cloud Code (`:443`) |
| :--- | :--- | :--- |
| **DNS** | **VERIFIED** (`3` IPv4s, `3` IPv6s in `ap-southeast-1`) | **VERIFIED** (`8` IPv4s, `8` IPv6s for `googleapis.com`) |
| **TCP** | Connects in `63–64 ms`, then resets on first payload packet | Connects in `23–26 ms` (IPv4); IPv6 `ENETUNREACH` (WARP off) |
| **TLS** | `BLOCKED` (`ECONNRESET` before `SSLRequest` `'S'` when WARP off; `TLSv1.3` works when WARP on) | `TLSv1.3` (`ALPN h2`, `authorized: true`) succeeds in `27–63 ms` currently; had 1 transient `TLS handshake timeout` at `16:18:16 IST` |
| **Authentication** | Not attempted | Not attempted |
| **Likely Failure Layer** | **Deterministic network/DPI `ECONNRESET` on port `5432`** over `srmap-byod` Wi-Fi exposed after WARP `SetAlwaysOn(false)` | **Transient transport/TLS stall** on `srmap-byod` (`16:18:16`) and earlier WARP IPv6/firewall transitions (`15:37–16:10`), auto-recovered |

### Shared vs. Independent Cause Determination
**Two distinct immediate failures over one shared noisy/filtered local Wi-Fi network (`srmap-byod`)**:
1. **Neon (`5432`)** is persistently blocked/reset unless encapsulated (WARP off = `100% ECONNRESET`).
2. **Antigravity (`443`)** is *not* blocked on port `443`, experienced a single transient `TLS handshake timeout` at `16:18:16 IST` (8 minutes after WARP was already off) and previously dropped streams during WARP startup firewall configuration and over WARP's IPv6 path (`15:59–16:10 IST`).

---

## 9. ROOT-CAUSE CONFIDENCE

- **Issue A (WARP `Disconnected — Reason: Settings Changed` -> Neon `ECONNRESET`)**: **VERIFIED** (`cfwarp_service_log.txt` directly logs `SetAlwaysOn(false)` at `16:10:40.136 IST`, and A/B probes show port `5432` passes with WARP on and resets in `4–6 ms` with WARP off).
- **Issue B (Antigravity `TLS handshake timeout`)**: **LIKELY** transient packet loss / network jitter on `srmap-byod` Wi-Fi (`5.4%–8.0%` loss observed in WARP health telemetry), corroborated by `16:18:43+ IST` immediate recovery and healthy `27–63 ms` `TLSv1.3` probes at `17:31 IST`.

---

## 10. MANUAL RECOVERY RECOMMENDATIONS (USER APPROVAL / ACTION REQUIRED)

*None of these steps were executed by the auditor.*

### 1. Cloudflare WARP Connectivity (Manual User Action)
1. Open the **Cloudflare WARP** system tray UI and toggle it **ON** (confirm Mode remains **1.1.1.1 with WARP**, not DNS-only).
2. Verify in PowerShell: `warp-cli status` reports `Connected` and `Get-NetAdapter` shows `CloudflareWARP` as `Up`.

### 2. ExpressVPN Coexistence (Manual User Hygiene)
1. Confirm **ExpressVPN** stays disconnected while using Cloudflare WARP (do not enable both tunnels simultaneously, to avoid route/DNS contention).

### 3. Antigravity Cloud Code Connectivity (Manual User Observation / Fallback)
1. Wait ~15–20 seconds after toggling WARP ON before sending active AI prompts so `ConfiguringFirewallRules` completes without aborting in-flight TCP sockets.
2. Note: During `15:59–16:10 IST`, Antigravity logged `wsasend` drops specifically on WARP IPv6 (`[2606:4700:110:...]:443`). If Cloud Code stalls again *while* WARP is on, switching to a **mobile hotspot without WARP** provides the cleanest bypass for Antigravity, or keeping WARP on only during Neon database phases.

### 4. Neon Gate A Readiness (After Step 1)
1. Only after manually confirming `warp-cli status` = `Connected` (or switching to a mobile hotspot that does not filter port `5432`), authorize re-running **Gate A (Phase 8B.2C.9E)** for live read-only PostgreSQL 18 inspection.

---

## 11. REMAINING UNCERTAINTIES

1. **Upstream Campus Firewall Behavior (`srmap-byod`)**: Direct confirmation from `srmap-byod` network administrators regarding port `5432` DPI reset rules and the root cause of the `16:18:16 IST` >10s TLS stall is not available from client-side logs alone (`NOT ESTABLISHED`).
2. **WARP Toggle Trigger Source**: `cfwarp_service_log.txt` proves `UserToggledV0` (`SetAlwaysOn(false)`) came over IPC at `16:10:40.136 IST`, matching a tray-UI toggle click; exact human vs GUI focus event is outside daemon log scope.

---

## 12. EXPLICIT SAFETY CONFIRMATION

- **Zero changes** were made to WARP, ExpressVPN, firewall rules, DNS, routes, proxy settings, or adapters.
- **Zero services** were started, stopped, or restarted.
- **Zero PostgreSQL authentication**, **zero SQL**, **zero database writes**, and **zero migrations** occurred.
- **Zero Antigravity API tokens** or `streamGenerateContent` replays were sent.
- **Zero secrets, passwords, license keys, or connection strings** were exposed.
- All existing user files, [`gate_a_precheck.js`](file:///C:/Users/testp/.gemini/antigravity/brain/b67bdc56-4998-4165-bf3f-40879eef2f3a/scratch/gate_a_precheck.js), [`check_warp.ps1`](file:///C:/Users/testp/.gemini/antigravity/brain/b67bdc56-4998-4165-bf3f-40879eef2f3a/scratch/check_warp.ps1), and prior reports remain intact.

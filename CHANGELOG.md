# Changelog

All notable changes to this project are documented here.

## [0.4.0] - 2027-01-02

### Added

- Declare `dsh.dataDirs` protocol v2: `dsh-lan-entry-data` (`root: "dshHome"`, `path: "lan-entry"`, `role: "config"`) so backup/migration tools discover the persisted lock/proxy/upstream state. Static metadata only; no runtime dependency or storage change.
- Verified with `dsh-data-dirs validate` (ok, v2, 1 area, 0 error / 0 warning); typecheck, build and tests green.

## [0.3.0] - 2026-12-28

### Added

- Persisted **lock** switch ("锁定：随桌面版启动自动开启反代"): when locked, the host auto-starts the fixed-port proxy when the desktop app boots, with no manual Start click. The lock is stored in `<DSH_HOME>/lan-entry/lock.json` as `{ locked, port }` (no token).
- Authenticated route `POST /api/dsh-lan-entry/proxy/lock` with JSON `{ locked: boolean, port?: number }`. Locking on validates and remembers the port and starts the proxy immediately when the entry is known; locking before an entry is captured arms the lock and the proxy starts as soon as `webserver/entry-url` is announced. Unlocking keeps a running daemon alive but restores manual control.
- `GET /api/dsh-lan-entry/info` now also returns `lock: { locked, port }`; `lock.port` prefills the fixed-port input.
- Settings panel: lock checkbox, locked/unlocked hint, disabled port input and Stop button while locked with a title explaining how to unlock.
- Tests: auto-start from a persisted lock on the entry event, lock-on starts, Stop refused with `LOCKED` while locked, Start cannot retarget the locked port, unlock then Stop works, malformed lock requests rejected, arming a lock before the entry arrives, and lock.json round-trip/defaults (including corrupt or invalid port falling back to unlocked).

### Changed

- While locked, `POST /api/dsh-lan-entry/proxy/stop` answers 409 `LOCKED`, and `POST /api/dsh-lan-entry/proxy/start` ignores its `port` and uses the locked port.
- Startup auto-start is idempotent: if the detached daemon survived the restart it is reused; a failed start is surfaced through `proxy.error` and the lock stays armed for the next start.

## [0.2.0] - 2026-12-28

### Added

- Optional fixed-port reverse proxy, off by default, started/stopped from **Settings → LAN entry**. Default fixed port 34568 (editable); binds 0.0.0.0 while running.
- Detached proxy daemon (`lib/lan-proxy.js`) spawned on demand via `ELECTRON_RUN_AS_NODE`, so the fixed port survives a DSH desktop restart. It follows the new dynamic upstream port by re-reading `<DSH_HOME>/lan-entry/upstream.json` on every request (port only, never the token).
- `FixedPortProxy`: HTTP forwarding plus WebSocket-style upgrade forwarding; rewrites same-origin Host/Origin/Referer authorities to the loopback upstream and preserves cookies, redirects rewritten back to the public fixed host. Includes a local identity path for liveness detection.
- Authenticated routes `POST /api/dsh-lan-entry/proxy/start` (JSON `{ port }`) and `POST /api/dsh-lan-entry/proxy/stop`; `GET /api/dsh-lan-entry/info` now also returns `proxy`, `lanAddresses`, `defaultFixedPort`.
- Settings panel: fixed-port input, Start/Stop buttons, running status, last error, stable entry URLs for each LAN IPv4 address plus the local fixed URL, copy buttons, firewall hint, and an explicit LAN-exposure warning.
- Tests: `test/proxy.test.ts` (HTTP forwarding, header rewriting, dynamic port follow, WebSocket upgrade, stop/release, port conflict) and `test/proxy-control.test.ts` (detached daemon lifecycle, new controller sees the running daemon, upstream change after "restart", stale state). `test/host.test.ts` covers the new routes and payload fields.

### Changed

- The settings section is no longer strictly display-only: without starting the proxy it stays display-only; starting the proxy is an explicit user action that adds a LAN listener.
- zh/en dictionaries and package metadata updated for the proxy controls.

## [0.1.0] - 2026-12-28

### Added

- Host half listens to `webserver/entry-url` (`{ global: true }`) and caches the `dsh web` entry (port, token, URL, origin) from its `?token=` query parameter. Entries without a token are ignored.
- Authenticated exact route `GET /api/dsh-lan-entry/info` (`auth: required`, `cache-control: no-store`, `x-content-type-options: nosniff`) returning `{ available, port, token, url, origin }`; `available: false` before any entry is captured (for example after a hot install).
- Client half registers the `settings.section` entry `dsh-lan-entry` (order 55, `局域网接入 / LAN entry`) showing the port, the masked Auth token with show/hide, the full entry URL, copy buttons, and a refresh button.
- zh/en dictionaries (`src/client/locales.ts`, `locale/zh.json`, `locale/en.json`).
- `test/host.test.ts`: entry event parsing, unavailable state, token-less entries, disposal, method handling.
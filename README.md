# dsh-lan-entry

A DSH desktop plugin that shows the current host's `dsh web` entry in **Settings → LAN entry** — port, process-level **Auth token**, full entry URL — and offers a one-click **fixed-port reverse proxy**: a separate script process listens on a fixed port and forwards to the desktop host's current random port, following a new port after a desktop restart so LAN / phone control has a stable address.

The desktop host starts with `--host 127.0.0.1 --port 0` (a random port every run) and never prints the `dsh web` URL anywhere visible. This plugin surfaces those facts in the app window and adds an optional stable entry.

## What it does

- **Display**: port, Auth token (masked by default; show/hide/copy), full entry URL, refresh.
- **Optional fixed-port reverse proxy (off by default)**: pressing **Start proxy** launches a separate Node script process listening on a fixed local port (default `34568`, editable; bound to `0.0.0.0` for LAN access) and forwards HTTP requests and WebSocket upgrades to the current dynamic port.
  - When the dynamic port changes (e.g. the desktop host restarts), the next request follows the new port automatically.
  - The proxy script runs detached from the desktop host: it keeps listening on the same fixed port after DSH exits/restarts until you press **Stop proxy** or shut down the machine.
  - The settings panel lists a stable entry URL for every LAN IPv4 address plus a local stable URL, each with a copy button.
  - **Lock (auto-start with the desktop app)**: tick the lock checkbox in the proxy panel and the fixed port is persisted; every later desktop start brings the proxy up automatically on that port without pressing Start. While locked, the port field and Stop button are disabled (unlock first to change the port or stop the proxy).
- **What it does not do**: change DSH's listen address or start parameters, change authentication, open tunnels/relays, or replace `dsh-client-remote-connection` / any login UI.

## Using the proxy

1. Open **Settings → LAN entry** and check the current port / token / URL.
2. Under **Fixed-port reverse proxy**, enter a fixed port (default `34568`) and press **Start proxy**. The status becomes “Running · 0.0.0.0:34568”.
3. Open the **Stable entry URLs (LAN)** item for your PC's LAN IP (`http://<lan-ip>:<fixed-port>/?token=<token>`) on a phone browser. The token changes each time DSH restarts — copy it again from this page; the fixed port and host:port stay the same.
4. Optional: tick **Lock: auto-start the proxy with the desktop app** to have the proxy come up by itself on every desktop start (no manual click). Unlock to change the port or press Stop.
5. Press **Stop proxy** when done: the proxy process ends and the port is released.
6. If the phone cannot connect: make sure it is on the same network as this PC and allow inbound traffic to the fixed port in Windows Firewall (Windows may prompt the first time the port is bound).

## How it works

- **Host half** (`lib/index.js`): listens to the host's `webserver/entry-url` collection event (with `{ global: true }`) and caches the first entry URL that carries a non-empty `token` query parameter and an explicit port. It writes the current entry **port only** (never the token) to `<DSH_HOME>/lan-entry/upstream.json` and registers four exact routes, all with `auth: required`:

  ```
  GET  /api/dsh-lan-entry/info          -> { available, port, token, url, origin, proxy, lanAddresses, defaultFixedPort, lock }
  POST /api/dsh-lan-entry/proxy/start   { port }  -> start / switch the fixed-port proxy
  POST /api/dsh-lan-entry/proxy/stop               -> stop the proxy and release the port (409 LOCKED while locked)
  POST /api/dsh-lan-entry/proxy/lock    { locked, port? } -> persist / clear the auto-start lock (locking starts the proxy now)
  ```

- **Proxy core** (`lib/proxy.js`): `FixedPortProxy` forwards with Node's `http` / `net`. Every request re-reads the current port from `upstream.json`, so a desktop restart with a new port needs no proxy restart. Only same-origin `Host`/`Origin`/`Referer` authorities are rewritten to the loopback upstream; cookies and the launch token pass through untouched, so the host's own authentication remains the gate.
- **Lock / auto-start**: `POST .../proxy/lock` validates and writes `<DSH_HOME>/lan-entry/lock.json` (`{ locked, port }`, never the token). When `locked` is true, the `webserver/entry-url` handler in the host half starts the proxy on that port as soon as the entry is captured — this is what makes a desktop start need no manual click. Starting is idempotent, so a detached daemon that survived the restart is simply reused. While locked, `proxy/stop` answers 409 `LOCKED` and `proxy/start` ignores its `port` in favour of the locked one; unlocking restores manual Stop and port editing.
- **Detached script process** (`lib/lan-proxy.js`): spawned detached by the host half when you press Start (Electron is run as Node via `ELECTRON_RUN_AS_NODE=1`). It writes `<DSH_HOME>/lan-entry/proxy.json` (pid, port, listen host) and answers its own identity at `/__dsh_lan_entry_proxy/status`, so the next desktop process can tell the proxy is still running.
- **Client half** (`lib/client.js`): registers the `zh`/`en` dictionaries and contributes one `settings.section` entry (`id: dsh-lan-entry`, `order: 55`, label 「局域网接入 / LAN entry」). The section fetches the info route with `credentials: same-origin`, masks the token by default, and offers show/hide, copy, and refresh; the proxy panel adds the fixed-port input, Start/Stop buttons, running status, stable URL list, and copy buttons.

State files hold only port / pid / listen host — **never the token**. The token is the process-level launch token owned by `@deepseek-ai/dsh-host-authentication-token`; the entry-url event is its only outward path, so the plugin reads it from there and never from disk or config, and never logs or writes it.

### Late load

`webserver/entry-url` is announced once after startup. If the plugin is installed or reloaded after that announcement, no entry has been captured yet and the route answers `available: false`; the section shows 「未捕获入口信息 / Entry not captured」 and asks you to restart DSH. A proxy that is already running is unaffected and is still detected by the settings page after a desktop restart.

## Security

- The token is a login credential for the host's web GUI. Treat the full URL like a password.
- All four routes use `auth: required`; requests without an authenticated session are rejected by the host (401/403). Responses carry `cache-control: no-store` and `x-content-type-options: nosniff`.
- **Starting or locking the proxy adds a listener on `0.0.0.0:<fixed-port>`** — an explicit user action (a lock makes the same listener come back automatically on every desktop start until you unlock and stop it). Access still requires the token and the proxy never bypasses host authentication; only enable it on a trusted LAN and press Stop when done.
- Same-origin Host/Origin/Referer authorities are rewritten to the loopback upstream; a foreign `Origin` is left untouched for the host to judge. The token is never logged or written to disk.

## Requirements

- DSH desktop `0.3.0-rc.5` (the host API this plugin was built and verified against). Target range: `>=0.3.0-rc.5 <0.5.0-0`.
- Node `>=22.19.0 || >=24.0.0` for building from source.

## Install

### From npm

The package is published on the public npm registry as `dsh-lan-entry`. Install it into the desktop profile (a pnpm workspace root, so `-w` is required) and restart DeepSeek Harness:

```bash
dsh plugin --profile desktop add dsh-lan-entry -w
```

If your npm config points at a mirror that has not synced the release yet, pin the public registry:

```bash
dsh plugin --profile desktop add dsh-lan-entry -w --registry=https://registry.npmjs.org
```

Make sure `dsh-lan-entry` is listed in `dsh.profile.bundles` of `~/.dsh/profiles/desktop/package.json` (the plugin CLI normally does this for you).

### From a local build or tarball

Build/pack the repository, then add the tarball to the desktop profile (`C:\Users\<you>\.dsh\profiles\desktop`):

```bash
npm install
npm run gate
npm pack
```

In the profile's `package.json`, add the tarball to `dependencies` and `dsh-lan-entry` to `dsh.profile.bundles`, then install with pnpm and restart the desktop app:

```json
{
  "dependencies": { "dsh-lan-entry": "file:E:/path/to/dsh-lan-entry-0.3.0.tgz" },
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "@deepseek-ai/dsh-desktop-host", "dsh-lan-entry"] } }
}
```

```bash
cd ~/.dsh/profiles/desktop
pnpm install --ignore-scripts
```

Restart DeepSeek Harness, open **Settings → 局域网接入 / LAN entry**, and check the port, token, and URL. The plugin must be loaded at process start to receive the one-shot entry-url announcement; after a hot install, restart DSH.

## Development

```bash
npm install
npm run typecheck   # host + client type surfaces
npm run build       # tsc host -> lib/*.js, tsdown client -> lib/client.js
npm test            # vitest: host routes, FixedPortProxy core, detached-process control
npm run gate        # typecheck + build + test
```

Layout:

```
src/index.ts               host half (entry-url listener + info routes + proxy control)
src/proxy.ts               FixedPortProxy: HTTP + WebSocket forwarding core
src/proxy-control.ts       ProxyController: detached daemon start/stop/status
src/lan-proxy.ts           the detached proxy script process
src/shared.ts              shared constants, state file names and wire types
src/client/index.tsx       browser half (locale registration + settings.section)
src/client/section.tsx     the settings section component
src/client/proxy-panel.tsx fixed-port proxy panel (buttons/status/URL list)
src/client/styles.ts       shared inline styles
src/client/locales.ts      zh/en UI dictionaries
locale/*.json              package metadata (title/description)
test/host.test.ts          host route unit tests
test/proxy.test.ts         FixedPortProxy unit tests (WebSocket, dynamic port, conflicts)
test/proxy-control.test.ts detached daemon lifecycle and restart-follow tests
```

## License

MIT
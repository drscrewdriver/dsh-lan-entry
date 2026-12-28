# Acceptance evidence — 2026-12-28

Environment: DSH Desktop **0.3.0-rc.5** (Electron 44.11.5, Chrome 152), profile `C:\Users\joshua\.dsh\profiles\desktop`, plugin `dsh-lan-entry@0.1.0` installed from `dsh-lan-entry-0.1.0-r2.tgz`.

This file deliberately contains **no token plaintext**. The token is identified only by length and SHA-256.

## Build & unit gate

`npm run gate` (typecheck + build + test):

- `tsc -p tsconfig.json` and `tsc -p tsconfig.client.json`: clean.
- `tsc -p tsconfig.build.json` → `lib/index.js`, `lib/index.d.ts`, `lib/shared.js`, `lib/shared.d.ts`.
- `tsdown` → `lib/client.js` + sourcemap; wrapper `window.__ModuleLoader__.load({ id: "dsh-lan-entry", ... })`, only externals `react` and `react/jsx-runtime`.
- `vitest run`: **12 passed** in `test/host.test.ts`.

## Desktop real-host verification after restart

The desktop app was restarted with the new profile bundle. After the restart, the new host listened on **127.0.0.1:10691** (the port changes every launch).

### 1. Host half captured the real entry-url announcement

Queried from the desktop renderer (`dsh-app://app/`) with its desktop session (the Electron main process attaches the private `dsh-desktop-session` credential to same-origin requests; the renderer never sees it):

```
fetch('/api/dsh-lan-entry/info', { credentials: 'same-origin', cache: 'no-store' })
→ HTTP 200, content-type: application/json; charset=utf-8, cache-control: no-store
→ { available: true, port: 10691, origin: "http://127.0.0.1:10691", ... }
```

`url` equals `http://127.0.0.1:10691/?token=<token>`: true. Token length 43. SHA-256(token) prefix `d53f653508ba5a74`.

This matches the listener actually bound by the desktop host process (`Get-NetTCPConnection` → `127.0.0.1:10691`).

### 2. Token round-trip through the host's launch-token provider

```
GET http://127.0.0.1:10691/?token=<captured token>   (redirect: manual)
→ 303, Set-Cookie: dsh-auth-… (1 cookie)

GET /api/dsh-lan-entry/info   (with that dsh-auth cookie)
→ 200, cache-control: no-store
→ available:true, portMatch:true, tokenMatch:true, urlMatch:true, originMatch:true
  token SHA-256 identical (d53f653508ba5a74…)
```

The host's own token provider accepting the captured token proves the displayed Auth token is the live process launch token, not a copy.

### 3. Unauthenticated request refused

```
curl http://127.0.0.1:10691/api/dsh-lan-entry/info   (no cookie)
→ 401
```

### 4. Settings UI

CDP DOM inspection of the open dialog (Settings → 局域网接入) showed:

- Navigation label: **局域网接入** (settings.section entry registered by the plugin).
- Port value: **10691** (monospace, large).
- Auth token: 12 bullets masked by default; clicking **显示** revealed a single 43-character `[A-Za-z0-9_-]` span; clicking **隐藏** returned to bullets.
- Full entry URL: `http://127.0.0.1:10691/?token=…` (shown in full by the UI; masked in the screenshot below).
- Buttons: 刷新, 显示/隐藏, 复制 (port, token, URL).
- Only-display note present.
- Clicking **刷新** triggered a fresh `GET dsh-app://app/api/dsh-lan-entry/info → 200` (observed via CDP Network domain).

Screenshot (token and URL token masked for the record): [lan-entry-settings-masked.png](lan-entry-settings-masked.png)

### 5. Copy button — caveat

With focus emulation enabled, clicking the URL copy button flipped its label to **已复制**. The clipboard content could not be independently read from this automation session: PowerShell `Get-Clipboard` failed in this session and the in-page `navigator.clipboard.readText()` returned an empty string. The copy button and feedback are therefore visually verified; independent clipboard-content verification is **not** claimed.

## Isolated rc.5 headless farm host (earlier, same host version)

- `0.3.0-rc.5` farm cell on port 3106 (sandbox home, never touched the real desktop profile): after adding this plugin the info route returned `available:true` and port/token/url/origin equal to the host's own startup `dsh web: …` banner; no-cookie request → 401.
- Index manifest contained `{"id":"dsh-lan-entry","url":"plugins/??dsh-lan-entry/client.js&rev=…","inject":["@deepseek-ai/dsh-client-locale","@deepseek-ai/dsh-client-ui-slots"]}`; the combo URL returned 200 `text/javascript` with `__ModuleLoader__`.

## Notes

- The one-shot `webserver/entry-url` collection runs synchronously, but the token provider registers its listener after async startup work and may append `dsh web` **after** this plugin's listener ran. The host half therefore re-reads the shared entries array in a microtask after the emit; without this the route returned `available:false` on 0.3.0-rc.5. Covered by a unit test with a late-appended entry.
- A hot-installed/reloaded copy that misses the announcement answers `available:false` and the section shows 「未捕获入口信息」 / “Entry not captured” and asks for a DSH restart.

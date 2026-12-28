# dsh-lan-entry

A display-only DSH desktop plugin that shows the current host's `dsh web` entry in **Settings → LAN entry**: the listening port, the process launch **Auth token**, and the complete entry URL (`http://127.0.0.1:<port>/?token=<token>`).

The desktop host starts with `--host 127.0.0.1 --port 0` (a random port every run) and never prints the `dsh web` URL anywhere visible. This plugin surfaces those facts in the app window so you can wire up your own tunnel or port forward.

## Scope — display only

- It does **not** change the listen address or start parameters.
- It does **not** forward ports, open tunnels, start proxies, or expose the host to the network.
- It does **not** replace `dsh-client-remote-connection` or any login UI.
- Reaching the host from a phone or a LAN still requires your own SSH tunnel or proxy. That remains your responsibility.

## How it works

- **Host half** (`lib/index.js`): listens to the host's `webserver/entry-url` collection event (with `{ global: true }`) and caches the first entry URL that carries a non-empty `token` query parameter and an explicit port. It serves the cached facts from an exact route:

  ```
  GET /api/dsh-lan-entry/info   (auth: required)
  -> 200 application/json; charset=utf-8, cache-control: no-store
  { available, port, token, url, origin }
  ```

  The token is the process-level launch token owned by `@deepseek-ai/dsh-host-authentication-token`. The entry-url event is its only outward path, so the plugin reads it from there and never from disk or config. The token is never logged or written to disk.
- **Client half** (`lib/client.js`): registers the `zh`/`en` dictionaries and contributes one `settings.section` entry (`id: dsh-lan-entry`, `order: 55`, label 「局域网接入 / LAN entry」). The section fetches the route on mount with `credentials: same-origin`, masks the token by default, and offers show/hide, copy, and refresh.

### Late load

`webserver/entry-url` is announced once after startup. If the plugin is installed or reloaded after that announcement, no entry has been captured yet and the route answers `available: false`. The section then shows 「未捕获入口信息 / Entry not captured」 and asks you to restart DSH. Opening or refreshing the section afterwards fetches live facts, so the port and token always match the current process.

## Requirements

- DSH desktop `0.3.0-rc.5` (the host API this plugin was built and verified against). Target range: `>=0.3.0-rc.5 <0.5.0-0`.
- Node `>=22.19.0 || >=24.0.0` for building from source.

## Install

Build/pack the repository, then add the tarball to the desktop profile (`C:\Users\<you>\.dsh\profiles\desktop`):

```bash
npm install
npm run gate
npm pack
```

In the profile's `package.json`, add the tarball to `dependencies` and `dsh-lan-entry` to `dsh.profile.bundles`, then install with pnpm and restart the desktop app:

```json
{
  "dependencies": { "dsh-lan-entry": "file:E:/path/to/dsh-lan-entry-0.1.0.tgz" },
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "@deepseek-ai/dsh-desktop-host", "dsh-lan-entry"] } }
}
```

```bash
cd ~/.dsh/profiles/desktop
pnpm install --ignore-scripts
```

Restart DeepSeek Harness, open **Settings → 局域网接入 / LAN entry**, and check the port, token, and URL. The plugin must be loaded at process start to receive the one-shot entry-url announcement; after a hot install, restart DSH.

For a web profile, `dsh plugin --profile <name> add <tarball>` performs the same dependency + bundle registration.

## Security

- The token is a login credential for the host's web GUI. Treat the full URL like a password.
- The info route is registered with `auth: required` (the default). A request without an authenticated session is rejected by the host (401/403).
- Responses carry `cache-control: no-store` and `x-content-type-options: nosniff`. The plugin never logs the token.
- The section masks the token by default; revealing it or copying the URL is an explicit user action.
- Because the desktop host binds only to `127.0.0.1`, the token is only reachable from this machine unless *you* forward the port. The plugin adds no exposure of its own.

## Development

```bash
npm install
npm run typecheck   # host + client type surfaces
npm run build       # tsc host -> lib/*.js, tsdown client -> lib/client.js
npm test            # vitest: test/host.test.ts
npm run gate        # typecheck + build + test
```

Layout:

```
src/index.ts             host half (entry-url listener + info route)
src/shared.ts            shared constants and wire types
src/client/index.tsx     browser half (locale registration + settings.section)
src/client/section.tsx   the settings section component
src/client/locales.ts    zh/en UI dictionaries
locale/*.json            package metadata (title/description) for the marketplace
test/host.test.ts        host unit tests (mocked ctx.on/webServer/effect)
```

## License

MIT

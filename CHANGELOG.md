# Changelog

All notable changes to this project are documented here.

## [0.1.0] - 2026-12-28

### Added

- Host half listens to `webserver/entry-url` (`{ global: true }`) and caches the `dsh web` entry (port, token, URL, origin) from its `?token=` query parameter. Entries without a token are ignored.
- Authenticated exact route `GET /api/dsh-lan-entry/info` (`auth: required`, `cache-control: no-store`, `x-content-type-options: nosniff`) returning `{ available, port, token, url, origin }`; `available: false` before any entry is captured (for example after a hot install).
- Client half registers the `settings.section` entry `dsh-lan-entry` (order 55, `局域网接入 / LAN entry`) showing the port, the masked Auth token with show/hide, the full entry URL, copy buttons, and a refresh button.
- zh/en dictionaries (`src/client/locales.ts`, `locale/zh.json`, `locale/en.json`).
- `test/host.test.ts`: entry event parsing, unavailable state, token-less entries, disposal, method handling.

# CHANGELOG

## 1.0.2
- Fix: sessions failed to start on macOS with `posix_spawnp failed` after a fresh install, because `node-pty` ships `spawn-helper` without the execute permission
- Dependencies: update `package-lock.json` to patched versions

## 1.0.1
- Security: refuse WebSocket upgrades from other origins, and HTTP requests from other origins when no token is set
- Security: without a token, a server bound to loopback only accepts a loopback `Host` (DNS rebinding). Breaking: tunnels and reverse proxies now need `AUTH_TOKEN`
- Thanks to F1Security Team HLML (@HLMLSAMDO) for privately reporting these issues and suggesting a patch
- Architecture: refactor `bin/run-web.js` into service-oriented modules with TDD guardrails (`daemon-service`, `daemon-state`, `cloudflare-service`, `cloudflare-state`, `cloudflare-setup-service`, `cloudflare-setup-deps`, `cloudflare-utils`)
- Tests: add focused unit tests for refactored modules (`cloudflare-utils`, `cloudflare-state`, `cloudflare-service`, `cloudflare-setup-service`, `cloudflare-setup-deps`, `daemon-service`)
- CLI behavior: keep `run/start/stop/status/check/cloudflare/wc` user-facing behavior stable while moving logic behind injectable services
- Cloudflare setup: preflight sections, domain inference, clearer hints, and overwrite guidance for DNS route conflicts
- Cloudflare status/diagnose: configurable local health check URL/path and improved output details
- Web UI: display app version in header (via API)
- API: expose app version in `/api/status` and `X-App-Version` header
- Web UI/API: interactive shell toggle for sessions (uses login+interactive shell)
- Conversation API + UI view (JSON snapshot, polling, idle hook)
- Conversation view: reduce duplicate output when terminal emits repetitive ANSI frames (planned)
- Conversation view: headless terminal buffer with dirty-row deltas and optional context lines
- Conversation view: profile selection now explicit (`none` or `copilot`), with `none` as default
- Conversation view: removed `auto` profile mode to avoid false positives; profile behavior is now deterministic
- Conversation view: Copilot prompt-block trimming remains profile-scoped (`copilot` only)
- Conversation view: suppress duplicate spinner-only frames via canonical terminal text de-dup
- Conversation view: show dirty row range in event meta header (e.g. `rows: 20-23`) for diagnostics
- Web UI: Send now triggers submit sequence (focus + enter)
- Web UI: textarea send uses API /keys + double submit to reliably trigger Copilot CLI thinking (WS-only input was flaky)
- Web UI: support `#conversation` URL hash deep-link and mode sync on toggle/hash change
- Web UI: new session default name increments as `tab01`, `tab02`, ... with local counter persistence
- Xterm view: fixed PTY-mode intermittent clipping on refresh by avoiding FitAddon in PTY mode and capping local display rows to visible viewport capacity
- Xterm view: improved replay/render settling with staged scroll-to-bottom callbacks after large writes
- Debug tooling: added `enableDebugMode()` / `disableDebugMode()` browser helpers and `cp_debug_xterm` localStorage toggle
- Debug tooling: added `Copy xterm debug` / `Reset xterm debug` buttons, in-memory log buffer, and clipboard reset support
- Known issue: xterm view may show duplicate/garbled output after refresh or view toggles (tracking)
- Packaging/metadata: tighten npm publish files, add description/keywords/engines, and update README install guidance
- Security: trust `X-Forwarded-For` only when explicitly enabled via `--use-x-forwarded-for` (or `USE_X_FORWARDED_FOR=1`)
- Security: simplified proxy trust config to a single switch (`--use-x-forwarded-for` / `USE_X_FORWARDED_FOR=1`)
- Test tooling: added `clean:appledouble` and run it before `test:ui` to avoid Playwright parsing macOS `._*` files

## 1.0.0
- PTY-backed proxy for Copilot CLI
- Web UI (xterm.js) with multi-session tabs
- HTTP API + WebSocket streaming
- Idle hooks with Markdown pipeline
- Telegram sink support
- Auth token for API/WS
- Cloudflare Tunnel helpers (setup/start/stop/status/check)
- WSS client via `npx copilot-proxy-web wc`
- Unit tests for core helpers and CLI

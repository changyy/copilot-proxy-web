# ROADMAP

## Current Features
- [x] PTY-backed Copilot proxy (multi-session)
- [x] Web UI (xterm.js) with tabs, create/start/stop
- [x] HTTP API (send/submit/keys/sessions/status/resize)
- [x] WebSocket streaming + auth token
- [x] Idle hooks + Markdown pipeline
- [x] Telegram sink
- [x] Log rotation + per-session logs
- [x] Cloudflare Tunnel helpers (setup/start/stop/status/check/diagnose/token)
- [x] WSS client via `npx copilot-proxy-web wc`
- [x] Unit tests + Playwright UI tests
- [x] Web UI i18n (EN + zh-TW)

## TODO
- [ ] Conversation view: reduce duplicate output when terminal emits repetitive ANSI frames
- [x] Conversation view: optional Copilot CLI profile (prompt/status line filtering)
- [x] Conversation mode: use API send/submit flow instead of raw PTY input
- [ ] Xterm view: verify PTY-mode viewport row cap behavior across browsers/window sizes
- [ ] Xterm view: keep investigating duplicate/garbled output after refresh or view toggles
- [x] Input handling: document why API /keys + double submit is more reliable than WS-only for Copilot CLI
- [x] Debug UX: add optional visual indicator when xterm debug mode is enabled

## Architecture Refactor (TDD)
- [x] Add Cloudflare utility unit tests and extract pure helpers from `bin/run-web.js` to `lib/cloudflare-utils.js`
- [x] Extract Cloudflare state/token file operations from `bin/run-web.js` to `lib/cloudflare-state.js`
- [x] Extract Cloudflare state/token read-write and process lifecycle (`start/stop/status/check/diagnose`) into `lib/cloudflare-service.js`
- [x] Add focused tests for Cloudflare service module (state, pid, token, diagnostics formatting)
- [ ] Keep `bin/run-web.js` as thin command router (argument parsing + subcommand dispatch only)
- [x] Extract daemon/process control (`run/start/stop/status/check`) into `lib/daemon-service.js`
- [x] Add regression tests for CLI dispatch behavior after extraction
- [x] Update `README.arch.md` with final module boundaries and dependency direction

## Release Prep
- [ ] Bump npm version (patch/minor based on release scope)
- [ ] Move `Unreleased` notes in `CHANGELOG.md` to a dated version section
- [ ] Tag release and push tag
- [ ] Publish to npm (`npm publish`)

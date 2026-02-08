# Architecture

## Overview

Copilot Proxy runs local PTY sessions and exposes them through Web UI, WebSocket streaming, and an HTTP API.

The codebase is now split into three layers:

- Launcher layer: `bin/run-web.js` (CLI parsing + command dispatch)
- Runtime layer: `copilot-proxy.js` (session manager + API/WS server + hooks pipeline)
- Service/helper layer: `lib/*` (daemon/cloudflare services, state stores, adapters, and pure helpers)

## Diagram

```
User/UI/Client
  ├─ Web UI (xterm.js)
  ├─ WebSocket client
  └─ HTTP API client
           │
           ▼
     copilot-proxy.js
       ├─ Session Manager
       │    ├─ Session (default)
       │    │    └─ PTY (copilot shell)
       │    └─ Session (s-*)
       │         └─ PTY (copilot shell)
       ├─ Hook Registry
       │    ├─ Markdown pipeline
       │    └─ Telegram sink
       └─ Log files (run.log / idle.log)

 CLI (bin/run-web.js)
   ├─ daemon-service + daemon-state
   │    └─ run/start/stop/status/check
   ├─ cloudflare-service + cloudflare-state + cloudflare-utils
   │    └─ cloudflare start/stop/status/check/diagnose/token
   └─ cloudflare setup (still in run-web, uses shared helpers)
```

## Components

- `copilot-proxy.js`: runtime server, session manager, PTY spawn, API/WS wiring, hook pipeline.
- `bin/run-web.js`: launcher entry; parses CLI flags and routes subcommands.
- `public/`: Web UI (xterm.js) with session tabs.
- `lib/daemon-service.js`: background process lifecycle for run/start/stop/status/check.
- `lib/daemon-state.js`: pid/state file persistence for daemon lifecycle.
- `lib/cloudflare-service.js`: cloudflare lifecycle checks and status flow.
- `lib/cloudflare-state.js`: cloudflare pid/state/token persistence.
- `lib/cloudflare-utils.js`: pure hostname/path/check formatting helpers.
- `lib/`: other shared helpers (PTY utils, hooks, markdown, telegram, auth, log rotation).

## Dependency direction

- `bin/run-web.js` depends on `lib/*` services/stores/utils.
- `copilot-proxy.js` depends on API/WS/helper modules under `lib/*`.
- `lib/*` modules do not depend on `bin/*`.
- State stores (`daemon-state`, `cloudflare-state`) are filesystem adapters used by services.

## Data flow

1) Web UI / WS client selects a session.
2) Each session owns a PTY and its own history buffer.
3) PTY output fan-outs to:
   - Terminal stdout
   - `run.log`
   - WebSocket broadcast (per session)
   - Idle buffer (per session)
   - Hook registry (`raw_output`, `thinking_start`, `thinking_end`)
4) Hooks can forward to:
   - Markdown pipeline (idle log / markdown output)
   - Telegram sink (MarkdownV2)

## Auth

- HTTP: `Authorization: Bearer <token>`
- WebSocket: `Sec-WebSocket-Protocol: auth.<base64url(token)>`

## Session scope

- WebSocket: `ws(s)://host/ws?sessionId=...`
- HTTP: `/api/sessions/:id/*` or `x-session-id` header or `?sessionId=...`
- Default session id: `default`

## Cloudflare Tunnel

`cloudflare setup` writes an ingress rule that maps a public hostname (optional path) to a local service target (default: `http://127.0.0.1:<port>`).

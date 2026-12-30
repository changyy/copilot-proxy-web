const WebSocket = require("ws");
const { normalizeText } = require("./pty");
const {
  recordFailure,
  clearFailures,
  isBlocked,
} = require("./auth-rate-limit");
const { getRejectReason } = require("./request-guard");

function parseSessionId(request) {
  const url = request.url || "";
  const idx = url.indexOf("?");
  if (idx === -1) return null;
  const params = new URLSearchParams(url.slice(idx + 1));
  return params.get("sessionId");
}

function decodeAuthProtocol(protocol) {
  if (!protocol || !protocol.startsWith("auth.")) return null;
  const enc = protocol.slice("auth.".length);
  try {
    return Buffer.from(enc, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

function extractProtocols(header) {
  if (!header) return [];
  return header
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

function firstForwardedIp(value) {
  if (typeof value !== "string" || value.length === 0) return "";
  const first = value.split(",")[0].trim();
  return first || "";
}

function getClientIp(request, useXForwardedFor = false) {
  if (useXForwardedFor) {
    const forwarded = firstForwardedIp(request.headers?.["x-forwarded-for"]);
    if (forwarded) return forwarded;
  }
  return request.socket?.remoteAddress || "";
}

function attachWsServer({
  server,
  sessionManager,
  debugWs,
  debugStream,
  authToken,
  useXForwardedFor = false,
  accessLog,
  accessLogMode = "auth",
  loopbackOnly = false,
}) {
  function shouldLogWs(event) {
    if (accessLogMode === "off") return false;
    if (accessLogMode === "all") return true;
    if (event.type === "ws_upgrade") {
      return event.status === "blocked" || event.status === "rejected";
    }
    return false;
  }

  function writeWsAccess(event) {
    if (!accessLog) return;
    if (!shouldLogWs(event)) return;
    accessLog(event);
  }

  const wss = new WebSocket.Server({
    noServer: true,
    handleProtocols: authToken
      ? (protocols) => {
          for (const protocol of protocols) {
            const token = decodeAuthProtocol(protocol);
            if (token && token === authToken) return protocol;
          }
          return false;
        }
      : undefined,
  });

  server.on("upgrade", (request, socket, head) => {
    if (request.url && request.url.startsWith("/ws")) {
      const ip = getClientIp(request, useXForwardedFor);
      // browsers always send Origin on a WebSocket: allow only our page
      const reason = getRejectReason(request.headers, { loopbackOnly });
      if (reason) {
        writeWsAccess({
          type: "ws_upgrade",
          ip,
          path: request.url,
          status: "rejected",
          reason,
        });
        socket.destroy();
        return;
      }
      if (authToken) {
        if (isBlocked(ip)) {
          writeWsAccess({
            type: "ws_upgrade",
            ip,
            path: request.url,
            status: "blocked",
            auth: "blocked",
          });
          socket.destroy();
          return;
        }
        const offered = extractProtocols(request.headers["sec-websocket-protocol"]);
        const ok = offered.some((p) => decodeAuthProtocol(p) === authToken);
        if (!ok) {
          recordFailure(ip);
          writeWsAccess({
            type: "ws_upgrade",
            ip,
            path: request.url,
            status: "rejected",
            auth: "failed",
          });
          socket.destroy();
          return;
        }
        clearFailures(ip);
      }
      writeWsAccess({
        type: "ws_upgrade",
        ip,
        path: request.url,
        status: "accepted",
        auth: authToken ? "ok" : "disabled",
      });
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on("connection", (ws, request) => {
    const ip = getClientIp(request, useXForwardedFor);
    const sessionId = parseSessionId(request);
    const session =
      (sessionId && sessionManager.getSession(sessionId)) ||
      sessionManager.getDefaultSession();
    if (!session || !session.term) {
      writeWsAccess({
        type: "ws_connection",
        ip,
        path: request.url || "/ws",
        status: "closed",
        reason: "session_not_found",
      });
      ws.close();
      return;
    }
    const { clients, history } = session;
    clients.add(ws);
    writeWsAccess({
      type: "ws_connection",
      ip,
      path: request.url || "/ws",
      status: "open",
      sessionId: session.id,
    });
    if (history.length > 0) {
      ws.send(history.join(""));
    }
    ws.on("message", (message, isBinary) => {
      if (!session.term) return;
      if (isBinary) {
        const buf = Buffer.from(message);
        const type = buf[0];
        const payload = buf.subarray(1);
        const data = payload.toString();
        if (type === 1) {
          if (debugWs) {
            debugStream.write(
              `[WS] keys(bin) ${data.length} chars hex=${payload.toString("hex")}\n`
            );
          }
          if (session.writeInput) session.writeInput(data);
          else session.term.write(data);
          return;
        }
        if (type === 2) {
          if (!data.trim()) return;
          const normalized = normalizeText(data).replace(/\n/g, "\r") + "\r";
          if (debugWs) {
            debugStream.write(
              `[WS] text(bin) ${data.length} chars hex=${payload.toString("hex")}\n`
            );
          }
          if (session.writeInput) session.writeInput(normalized);
          else session.term.write(normalized);
          return;
        }
      }

      const raw = message.toString();
      let handled = false;
      try {
        const payload = JSON.parse(raw);
        if (payload && payload.type === "resize") {
          const cols = Number(payload.cols);
          const rows = Number(payload.rows);
          if (Number.isFinite(cols) && Number.isFinite(rows)) {
          session.term.resize(cols, rows);
          if (session.screen) session.screen.resize(cols, rows);
        }
        handled = true;
      }
      if (payload && payload.type === "keys" && typeof payload.data === "string") {
        if (debugWs) {
          debugStream.write(`[WS] keys ${payload.data.length} chars\n`);
        }
          if (session.writeInput) session.writeInput(payload.data);
          else session.term.write(payload.data);
          handled = true;
        }
      if (payload && payload.type === "text" && typeof payload.data === "string") {
        const text = payload.data;
        if (!text.trim()) return;
        const normalized = normalizeText(text).replace(/\n/g, "\r") + "\r";
        if (debugWs) {
          debugStream.write(`[WS] text ${text.length} chars\n`);
        }
        if (session.writeInput) session.writeInput(normalized);
        else session.term.write(normalized);
        handled = true;
      }
      } catch {
        // fall back to plain text
      }
      if (!handled) {
        const text = raw;
        if (!text.trim()) return;
        const normalized = normalizeText(text).replace(/\n/g, "\r") + "\r";
        if (debugWs) {
          debugStream.write(`[WS] plain ${text.length} chars\n`);
        }
        if (session.writeInput) session.writeInput(normalized);
        else session.term.write(normalized);
      }
    });
    ws.on("close", () => {
      clients.delete(ws);
      writeWsAccess({
        type: "ws_connection",
        ip,
        path: request.url || "/ws",
        status: "close",
        sessionId: session.id,
      });
    });
  });

  return wss;
}

module.exports = {
  attachWsServer,
};

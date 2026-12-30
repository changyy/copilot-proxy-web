// Browser-facing request checks: stop other web pages (Origin) and
// DNS rebinding (Host) from reaching the local API/WS.

function isLoopbackName(host) {
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(host || "");
}

// Clients that are not browsers (curl, `wc`) send no Origin and are allowed.
function isSameOrigin(headers) {
  const { origin, host = "" } = headers;
  if (!origin) return true;
  try {
    return new URL(origin).host === host.toLowerCase();
  } catch {
    return false;
  }
}

// Returns null when the request is acceptable, otherwise the reason.
function getRejectReason(headers, { loopbackOnly = false } = {}) {
  if (!isSameOrigin(headers)) return "origin_mismatch";
  if (loopbackOnly && !isLoopbackName(headers.host)) return "host_not_loopback";
  return null;
}

// With a token, HTTP needs an Authorization header that other pages cannot
// send, so the check only applies when there is no token.
function createHttpGuard({
  authToken,
  loopbackOnly = false,
  accessLog,
  accessLogMode = "auth",
} = {}) {
  return (req, res, next) => {
    const reason = authToken ? null : getRejectReason(req.headers, { loopbackOnly });
    if (!reason) return next();
    if (accessLog && accessLogMode !== "off") {
      accessLog({
        type: "http",
        ip: req.socket?.remoteAddress || "",
        method: req.method,
        path: req.originalUrl || req.url,
        status: 403,
        auth: "disabled",
        reason,
      });
    }
    res.status(403).json({ ok: false, error: "forbidden", reason });
  };
}

module.exports = {
  isLoopbackName,
  isSameOrigin,
  getRejectReason,
  createHttpGuard,
};

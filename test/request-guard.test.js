const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const WebSocket = require("ws");

const { getRejectReason, createHttpGuard } = require("../lib/request-guard");
const { attachWsServer } = require("../lib/ws");

const LOCAL = "127.0.0.1:3000";

test("getRejectReason checks Origin against Host", () => {
  const ok = [
    { host: LOCAL },
    { host: LOCAL, origin: `http://${LOCAL}` },
    { host: "localhost:3000", origin: "http://localhost:3000" },
    { host: "[::1]:3000", origin: "http://[::1]:3000" },
    { host: "proxy.example.com", origin: "https://proxy.example.com" },
  ];
  for (const headers of ok) assert.equal(getRejectReason(headers), null);

  const badOrigins = [
    "http://evil.test",
    "null",
    "http://127.0.0.1:4000",
    "http://localhost:3000",
    "http://127.0.0.1:3000.evil.test",
    "http://127.0.0.1:3000@evil.test",
  ];
  for (const origin of badOrigins) {
    assert.equal(getRejectReason({ host: LOCAL, origin }), "origin_mismatch", origin);
  }
});

test("getRejectReason checks for a loopback Host when asked", () => {
  const opts = { loopbackOnly: true };
  for (const host of [LOCAL, "localhost", "LOCALHOST:3000", "[::1]:3000"]) {
    assert.equal(getRejectReason({ host }, opts), null, host);
  }
  const bad = [
    undefined,
    "evil.test:3000",
    "localhost.evil.test",
    "127.0.0.1.evil.test:3000",
    "evil.test\n127.0.0.1",
  ];
  for (const host of bad) {
    assert.equal(getRejectReason({ host }, opts), "host_not_loopback", host);
  }
  assert.equal(
    getRejectReason({ host: "evil.test:3000", origin: "http://evil.test:3000" }, opts),
    "host_not_loopback"
  );
});

async function listen(t, server) {
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    return server.address().port;
  } catch (err) {
    if (err && err.code === "EPERM") {
      t.skip("listen not permitted in this environment");
      return null;
    }
    throw err;
  }
}

function post(port, headers) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, method: "POST", path: "/api/submit", agent: false, headers },
      (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      }
    );
    req.on("error", reject);
    req.end();
  });
}

test("http guard refuses other origins and logs them", async (t) => {
  for (const authToken of ["", "TOKEN"]) {
    const logs = [];
    let hits = 0;
    const app = express();
    app.use(createHttpGuard({ authToken, loopbackOnly: !authToken, accessLog: (e) => logs.push(e) }));
    app.post("/api/submit", (_req, res) => {
      hits += 1;
      res.json({ ok: true });
    });
    const server = http.createServer(app);
    const port = await listen(t, server);
    if (port === null) return;
    try {
      assert.equal(await post(port, {}), 200);
      assert.equal(await post(port, { origin: `http://127.0.0.1:${port}` }), 200);
      const refused = authToken ? 200 : 403;
      assert.equal(await post(port, { origin: "http://evil.test" }), refused);
      assert.equal(await post(port, { host: "evil.test" }), refused);
      assert.equal(hits, authToken ? 4 : 2);
      assert.deepEqual(
        logs.map((e) => e.reason),
        authToken ? [] : ["origin_mismatch", "host_not_loopback"]
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }
});

test("ws upgrade refuses other origins and logs them", async (t) => {
  const logs = [];
  const session = {
    id: "tab01",
    term: { write() {}, resize() {} },
    clients: new Set(),
    history: [],
  };
  const server = http.createServer();
  const wss = attachWsServer({
    server,
    sessionManager: { getSession: () => session, getDefaultSession: () => session },
    loopbackOnly: true,
    accessLog: (e) => logs.push(e),
  });
  const port = await listen(t, server);
  if (port === null) return;
  const connect = (headers) =>
    new Promise((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?sessionId=tab01`, { headers });
      ws.on("open", () => {
        ws.terminate();
        resolve("open");
      });
      ws.on("error", () => resolve("refused"));
    });
  try {
    assert.equal(await connect({}), "open");
    assert.equal(await connect({ origin: `http://127.0.0.1:${port}` }), "open");
    assert.equal(await connect({ origin: "http://evil.test" }), "refused");
    assert.equal(await connect({ origin: "http://evil.test", host: "evil.test" }), "refused");
    assert.deepEqual(
      logs.map((e) => [e.status, e.reason]),
      [
        ["rejected", "origin_mismatch"],
        ["rejected", "host_not_loopback"],
      ]
    );
  } finally {
    await new Promise((resolve) => wss.close(resolve));
    await new Promise((resolve) => server.close(resolve));
  }
});

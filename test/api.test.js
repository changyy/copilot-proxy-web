const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable, Writable } = require("node:stream");

const express = require("express");
const { createApiRouter } = require("../lib/api");

function makeReq({ method, url, headers, body }) {
  const normalizedHeaders = {};
  if (headers) {
    for (const [key, value] of Object.entries(headers)) {
      normalizedHeaders[key.toLowerCase()] = value;
    }
  }
  const req = new Readable({
    read() {
      this.push(body || null);
    },
  });
  req.method = method;
  req.url = url;
  req.headers = normalizedHeaders;
  return req;
}

function makeRes() {
  const chunks = [];
  const res = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  res.statusCode = 200;
  res.headers = {};
  res.write = (chunk) => {
    if (chunk) chunks.push(Buffer.from(chunk));
    return true;
  };
  res.setHeader = (key, value) => {
    res.headers[key.toLowerCase()] = value;
  };
  res.getHeader = (key) => res.headers[key.toLowerCase()];
  res.writeHead = (status, headers) => {
    res.statusCode = status;
    if (headers) {
      for (const [key, value] of Object.entries(headers)) {
        res.setHeader(key, value);
      }
    }
  };
  res.end = (chunk) => {
    if (chunk) chunks.push(Buffer.from(chunk));
    res.emit("finish");
  };
  res.getBody = () => Buffer.concat(chunks).toString("utf8");
  return res;
}

function appRequest(app, { method, url, headers, mockBody }) {
  return new Promise((resolve) => {
    const req = makeReq({ method, url, headers });
    if (mockBody !== undefined) req.body = mockBody;
    const res = makeRes();
    const originalEnd = res.end;
    res.end = (chunk) => {
      originalEnd(chunk);
      const text = res.getBody();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      resolve({ status: res.statusCode, json, text, headers: res.headers });
    };
    app.handle(req, res);
  });
}

function getJson(app, url, headers) {
  return appRequest(app, { method: "GET", url, headers });
}

function postJson(app, url, payload, headers) {
  return appRequest(app, {
    method: "POST",
    url,
    headers: {
      ...(headers || {}),
    },
    mockBody: payload,
  });
}

function createTestApp(options) {
  const app = express();
  app.use(createApiRouter(options));
  return app;
}

function createSessionManagerMock(defaultSession) {
  const sessions = new Map([[defaultSession.id, defaultSession]]);
  return {
    getDefaultSession() {
      return defaultSession;
    },
    getSession(id) {
      return sessions.get(id);
    },
    createSession({ id, cmd, args, cwd, shell, autoStart } = {}) {
      const sessionId = id || "s-new";
      if (sessions.has(sessionId)) return sessions.get(sessionId);
      const session = {
        id: sessionId,
        term: autoStart === false ? null : { write() {} },
        cmd,
        args,
        cwd,
        shell,
        history: [],
        clients: new Set(),
        sseClients: new Set(),
        hookEvents: [],
        hookErrors: [],
        idleActive: false,
        lastOutputTs: null,
        createdAt: Date.now(),
      };
      sessions.set(sessionId, session);
      return session;
    },
    startSession(id, { cmd, args, cwd, shell } = {}) {
      const session = sessions.get(id);
      if (!session) return null;
      if (!session.term) session.term = { write() {} };
      if (cmd) session.cmd = cmd;
      if (args) session.args = args;
      if (cwd) session.cwd = cwd;
      if (shell !== undefined) session.shell = shell;
      return session;
    },
    listSessions() {
      return Array.from(sessions.values()).map((s) => ({
        id: s.id,
        started: Boolean(s.term),
        cmd: s.cmd,
        args: s.args,
        cwd: s.cwd,
        idleActive: s.idleActive,
        lastOutputTs: s.lastOutputTs,
        createdAt: s.createdAt,
      }));
    },
    deleteSession(id) {
      return sessions.delete(id);
    },
    sessions,
  };
}

test("status reflects current flags", async () => {
  let idleMs = 5000;
  let webEnabled = true;
  let apiEnabled = true;
  const defaultSession = {
    id: "default",
    term: { write() {} },
    cmd: "copilot",
    args: ["--model", "gpt-5-mini"],
    cwd: "/tmp",
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const sessionManager = createSessionManagerMock(defaultSession);

  const app = createTestApp({
    sessionManager,
    idleMs: () => idleMs,
    webEnabled: () => webEnabled,
    apiEnabled: () => apiEnabled,
  });

  defaultSession.idleActive = true;
  idleMs = 1234;
  defaultSession.lastOutputTs = 999;
  webEnabled = false;

  const { status, json } = await getJson(app, "/api/status");
  assert.equal(status, 200);
  assert.equal(json.ok, true);
  assert.equal(json.sessionId, "default");
  assert.equal(json.idleActive, true);
  assert.equal(json.idleMs, 1234);
  assert.equal(json.lastOutputTs, 999);
  assert.equal(json.webEnabled, false);
  assert.equal(json.apiEnabled, true);
  assert.equal(json.cmd, "copilot");
  assert.deepEqual(json.args, ["--model", "gpt-5-mini"]);
  assert.equal(json.cwd, "/tmp");
});

test("send rejects empty text", async () => {
  const defaultSession = {
    id: "default",
    term: { write() {} },
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const app = createTestApp({
    sessionManager: createSessionManagerMock(defaultSession),
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
  });

  const { status, json } = await postJson(app, "/api/send", {
    text: "   ",
  });
  assert.equal(status, 400);
  assert.equal(json.ok, false);
  assert.equal(json.error, "text is required");
});

test("send and submit write expected sequences", async () => {
  const writes = [];
  const term = { write(data) { writes.push(data); } };
  const defaultSession = {
    id: "default",
    term,
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const app = createTestApp({
    sessionManager: createSessionManagerMock(defaultSession),
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
  });

  const sendRes = await postJson(app, "/api/send", {
    text: "hello",
    submit: false,
  });
  assert.equal(sendRes.status, 200);
  assert.equal(sendRes.json.ok, true);
  assert.equal(writes[0], "\u001b[O");
  assert.equal(writes[1], "\u001b[I");
  assert.equal(writes[2], "\u001b[200~hello\u001b[201~");
  assert.equal(writes[3], "\u001b[O");

  const submitRes = await postJson(app, "/api/submit", {});
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.json.ok, true);
  assert.equal(writes[4], "\u001b[I");
  assert.equal(writes[5], "\r");
});

test("keys validates and writes payload", async () => {
  const writes = [];
  const term = { write(data) { writes.push(data); } };
  const defaultSession = {
    id: "default",
    term,
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const app = createTestApp({
    sessionManager: createSessionManagerMock(defaultSession),
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
  });

  const bad = await postJson(app, "/api/keys", { data: "" });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.ok, false);

  const ok = await postJson(app, "/api/keys", { data: "abc" });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.ok, true);
  assert.equal(writes[0], "abc");
});

test("events streams data to SSE clients", async () => {
  const defaultSession = {
    id: "default",
    term: { write() {} },
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    hookEvents: [],
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const app = createTestApp({
    sessionManager: createSessionManagerMock(defaultSession),
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
  });

  const req = makeReq({ method: "GET", url: "/api/events" });
  const res = makeRes();
  app.handle(req, res);

  assert.equal(defaultSession.sseClients.has(res), true);
  res.write(`data: ${JSON.stringify({ type: "ping" })}\n\n`);
  assert.ok(res.getBody().includes('data: {"type":"ping"}'));

  req.emit("close");
  res.end();
});

test("sessions create/list/delete", async () => {
  const defaultSession = {
    id: "default",
    term: { write() {} },
    cmd: "copilot",
    args: [],
    cwd: "/tmp",
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    hookEvents: [],
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const sessionManager = createSessionManagerMock(defaultSession);
  const app = createTestApp({
    sessionManager,
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
  });

  const list1 = await getJson(app, "/api/sessions");
  assert.equal(list1.status, 200);
  assert.equal(list1.json.sessions.length, 1);
  assert.equal(list1.json.sessions[0].cmd, "copilot");
  assert.equal(list1.json.sessions[0].cwd, "/tmp");

  const created = await postJson(app, "/api/sessions", {
    id: "s1",
    cmd: "copilot",
    args: ["--model", "gpt-5-mini"],
    cwd: "/work",
    autoStart: false,
  });
  assert.equal(created.status, 200);
  assert.equal(created.json.session.id, "s1");
  assert.equal(created.json.session.started, false);

  const started = await postJson(
    app,
    "/api/sessions/s1/start",
    { cmd: "copilot", args: ["--model", "gpt-5-mini"], cwd: "/work" }
  );
  assert.equal(started.status, 200);
  assert.equal(started.json.session.started, true);

  const list2 = await getJson(app, "/api/sessions");
  assert.equal(list2.json.sessions.length, 2);
  const s1 = list2.json.sessions.find((s) => s.id === "s1");
  assert.equal(s1.cmd, "copilot");
  assert.deepEqual(s1.args, ["--model", "gpt-5-mini"]);
  assert.equal(s1.cwd, "/work");

  const del = await appRequest(app, { method: "DELETE", url: "/api/sessions/s1" });
  assert.equal(del.status, 200);
  assert.equal(del.json.ok, true);
});

test("session start preserves shell when omitted", async () => {
  const defaultSession = {
    id: "default",
    term: { write() {} },
    cmd: "copilot",
    args: [],
    cwd: "/tmp",
    shell: false,
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    hookEvents: [],
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const sessionManager = createSessionManagerMock(defaultSession);
  const app = createTestApp({
    sessionManager,
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
  });

  const created = await postJson(app, "/api/sessions", {
    id: "s1",
    cmd: "copilot",
    args: [],
    cwd: "/work",
    shell: true,
    autoStart: false,
  });
  assert.equal(created.status, 200);
  assert.equal(sessionManager.getSession("s1").shell, true);

  const started = await postJson(
    app,
    "/api/sessions/s1/start",
    { cmd: "copilot", args: [], cwd: "/work" }
  );
  assert.equal(started.status, 200);
  assert.equal(sessionManager.getSession("s1").shell, true);

  const startedExplicit = await postJson(
    app,
    "/api/sessions/s1/start",
    { cmd: "copilot", args: [], cwd: "/work", shell: false }
  );
  assert.equal(startedExplicit.status, 200);
  assert.equal(sessionManager.getSession("s1").shell, false);
});

test("hooks endpoint returns recent events", async () => {
  const defaultSession = {
    id: "default",
    term: { write() {} },
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    hookEvents: [{ type: "thinking_end", ts: "2026-02-03T00:00:00Z" }],
    hookErrors: [{ type: "thinking_end", ts: "2026-02-03T00:00:00Z", message: "boom" }],
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const app = createTestApp({
    sessionManager: createSessionManagerMock(defaultSession),
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
  });

  const res = await getJson(app, "/api/hooks");
  assert.equal(res.status, 200);
  assert.equal(res.json.events.length, 1);
  assert.equal(res.json.events[0].type, "thinking_end");

  const statusRes = await getJson(app, "/api/hooks/status");
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.json.errorCount, 1);
  assert.equal(statusRes.json.lastError.message, "boom");

  const clearRes = await postJson(app, "/api/hooks/clear", {});
  assert.equal(clearRes.status, 200);

  const afterClear = await getJson(app, "/api/hooks");
  assert.equal(afterClear.json.events.length, 0);
});

test("auth token protects API", async () => {
  const defaultSession = {
    id: "default",
    term: { write() {} },
    history: [],
    clients: new Set(),
    sseClients: new Set(),
    hookEvents: [],
    hookErrors: [],
    idleActive: false,
    lastOutputTs: null,
    createdAt: Date.now(),
  };
  const app = createTestApp({
    sessionManager: createSessionManagerMock(defaultSession),
    idleMs: () => 0,
    webEnabled: () => false,
    apiEnabled: () => true,
    authToken: "secret",
  });

  const unauth = await getJson(app, "/api/status");
  assert.equal(unauth.status, 401);

  const auth = await getJson(app, "/api/status", { Authorization: "Bearer secret" });
  assert.equal(auth.status, 200);
  assert.equal(auth.json.ok, true);
});

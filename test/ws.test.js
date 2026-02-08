const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const WebSocket = require("ws");

const { attachWsServer } = require("../lib/ws");

function waitForMessage(ws) {
  return new Promise((resolve, reject) => {
    ws.once("message", (data) => resolve(data.toString()));
    ws.once("error", reject);
  });
}

function waitForOpen(ws) {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) {
      resolve();
      return;
    }
    ws.once("open", resolve);
    ws.once("error", reject);
  });
}

function waitForClose(ws) {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.CLOSED) {
      resolve();
      return;
    }
    ws.once("close", resolve);
    ws.once("error", reject);
  });
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${label}`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

test("ws replays history and writes binary/text/resize", { timeout: 2000 }, async (t) => {
  const writes = [];
  const resizes = [];
  const term = {
    write(data) {
      writes.push(data);
    },
    resize(cols, rows) {
      resizes.push([cols, rows]);
    },
  };
  const session = {
    id: "default",
    term,
    clients: new Set(),
    history: ["hello"],
  };
  const sessionManager = {
    getDefaultSession() {
      return session;
    },
    getSession(id) {
      return id === session.id ? session : null;
    },
  };

  const server = http.createServer((_req, res) => res.end("ok"));
  const wss = attachWsServer({
    server,
    sessionManager,
    debugWs: false,
    debugStream: process.stdout,
  });

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
  } catch (err) {
    if (err && err.code === "EPERM") {
      await new Promise((resolve) => wss.close(resolve));
      await new Promise((resolve) => server.close(resolve));
      t.skip("listen not permitted in this environment");
      return;
    }
    throw err;
  }
  const { port } = server.address();

  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?sessionId=default`);
  const historyPromise = waitForMessage(ws);
  try {
    await withTimeout(waitForOpen(ws), 500, "ws open");
    const initial = await withTimeout(historyPromise, 500, "ws history");
    assert.equal(initial, "hello");

    const encoder = new TextEncoder();
    const keysPayload = encoder.encode("abc");
    const keysBuf = new Uint8Array(keysPayload.length + 1);
    keysBuf[0] = 1;
    keysBuf.set(keysPayload, 1);
    ws.send(keysBuf);

    const textPayload = encoder.encode("hi\nthere");
    const textBuf = new Uint8Array(textPayload.length + 1);
    textBuf[0] = 2;
    textBuf.set(textPayload, 1);
    ws.send(textBuf);

    ws.send(JSON.stringify({ type: "resize", cols: 120, rows: 40 }));
    ws.send("plain");

    await new Promise((resolve) => setTimeout(resolve, 30));

    assert.equal(writes[0], "abc");
    assert.equal(writes[1], "hi\rthere\r");
    assert.equal(writes[2], "plain\r");
    assert.deepEqual(resizes[0], [120, 40]);
  } finally {
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CLOSING) {
      ws.terminate();
    }
    await new Promise((resolve) => wss.close(resolve));
    await new Promise((resolve) => server.close(resolve));
    await withTimeout(waitForClose(ws), 500, "ws close");
  }
});

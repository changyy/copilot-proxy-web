const test = require("node:test");
const assert = require("node:assert/strict");

const { parseArgs, parseHeaders } = require("../bin/wss-client");

test("parseArgs collects url/sessionId and headers", () => {
  const out = parseArgs([
    "--url",
    "wss://proxy.example.com/ws",
    "--sessionId",
    "s1",
    "--token",
    "secret",
    "--origin",
    "https://term.ptt.cc",
    "--header",
    "User-Agent: test",
    "--header",
    "X-Test: 1",
    "--no-stdin",
  ]);

  assert.equal(out.url, "wss://proxy.example.com/ws");
  assert.equal(out.sessionId, "s1");
  assert.equal(out.token, "secret");
  assert.equal(out.origin, "https://term.ptt.cc");
  assert.equal(out.noStdin, true);
  assert.deepEqual(out.headers, ["User-Agent: test", "X-Test: 1"]);
});

test("parseHeaders merges origin and custom headers", () => {
  const headers = parseHeaders(["User-Agent: test", "X-Test: 1"], "https://term.ptt.cc");
  assert.deepEqual(headers, {
    Origin: "https://term.ptt.cc",
    "User-Agent": "test",
    "X-Test": "1",
  });
});

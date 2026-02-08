const test = require("node:test");
const assert = require("node:assert/strict");

const { parseArgs } = require("../lib/cli");

test("parseArgs defaults to copilot command", () => {
  const out = parseArgs([]);
  assert.equal(out.cmd, "copilot");
  assert.deepEqual(out.args, []);
  assert.equal(out.host, "127.0.0.1");
});

test("parseArgs honors --port and --api-port", () => {
  const out = parseArgs([
    "--web",
    "--api",
    "--port",
    "3001",
    "--api-port",
    "4001",
    "--host",
    "0.0.0.0",
    "--",
    "copilot",
    "--model",
    "gpt-5-mini",
  ]);
  assert.equal(out.port, 3001);
  assert.equal(out.apiPort, 4001);
  assert.equal(out.host, "0.0.0.0");
  assert.equal(out.cmd, "copilot");
  assert.deepEqual(out.args, ["--model", "gpt-5-mini"]);
});

test("parseArgs converts idle seconds to ms", () => {
  const out = parseArgs(["--idle-seconds", "7"]);
  assert.equal(out.idleMs, 7000);
});

test("parseArgs accepts idle 0 and buffer max", () => {
  const out = parseArgs(["--idle-ms", "0", "--idle-buffer-max", "1234"]);
  assert.equal(out.idleMs, 0);
  assert.equal(out.idleBufferMaxChars, 1234);
});

test("parseArgs enables x-forwarded-for trust only when explicitly requested", () => {
  const def = parseArgs([]);
  assert.equal(def.useXForwardedFor, false);
  const out = parseArgs(["--use-x-forwarded-for"]);
  assert.equal(out.useXForwardedFor, true);
});

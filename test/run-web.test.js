const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");

const cliPath = path.join(__dirname, "..", "bin", "run-web.js");

function run(args = [], env = {}) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

test("run-web accepts run subcommand", () => {
  const out = run(["run", "--help"]);
  assert.equal(out.status, 0);
});

test("run-web rejects unknown subcommand", () => {
  const out = run(["nope"]);
  assert.equal(out.status, 1);
  assert.match(out.stderr, /Unknown subcommand/);
});

test("run-web cloudflare requires action", () => {
  const out = run(["cloudflare"]);
  assert.equal(out.status, 1);
  assert.match(out.stderr, /cloudflare/);
});

test("run-web cloudflare diagnose missing state", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const out = run(["cloudflare", "diagnose"], { COPILOT_PROXY_HOME: tmp });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /Missing hostname/);
});

test("run-web cloudflare clean removes local state", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const cfRoot = path.join(tmp, "cloudflare");
  fs.mkdirSync(cfRoot, { recursive: true });
  fs.writeFileSync(path.join(cfRoot, "config.yml"), "x");
  fs.writeFileSync(path.join(cfRoot, "state.json"), "{}");
  fs.writeFileSync(path.join(cfRoot, "cloudflared.pid"), "123");
  const out = run(["cloudflare", "clean"], { COPILOT_PROXY_HOME: tmp });
  assert.equal(out.status, 0);
  assert.equal(fs.existsSync(path.join(cfRoot, "config.yml")), false);
  assert.equal(fs.existsSync(path.join(cfRoot, "state.json")), false);
  assert.equal(fs.existsSync(path.join(cfRoot, "cloudflared.pid")), false);
});

test("run-web cloudflare setup validates hostname", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const out = run(["cloudflare", "setup"], { COPILOT_PROXY_HOME: tmp });
  assert.equal(out.status, 1);
  assert.match(out.stderr, /Missing --hostname/);
});

test("run-web cloudflare token set/get/clear", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const setOut = run(
    ["cloudflare", "token", "set", "--token", "abc123"],
    { COPILOT_PROXY_HOME: tmp }
  );
  assert.equal(setOut.status, 0);
  const tokenPath = path.join(tmp, "cloudflare", "token.txt");
  assert.equal(fs.existsSync(tokenPath), true);
  const getOut = run(["cloudflare", "token", "get"], { COPILOT_PROXY_HOME: tmp });
  assert.equal(getOut.status, 0);
  const clearOut = run(["cloudflare", "token", "clear"], { COPILOT_PROXY_HOME: tmp });
  assert.equal(clearOut.status, 0);
  assert.equal(fs.existsSync(tokenPath), false);
  const getOut2 = run(["cloudflare", "token", "get"], { COPILOT_PROXY_HOME: tmp });
  assert.equal(getOut2.status, 1);
});

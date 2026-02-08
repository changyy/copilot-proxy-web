const test = require("node:test");
const assert = require("node:assert/strict");

const { createCloudflareService } = require("../lib/cloudflare-service");

function makeExitTrap() {
  const calls = [];
  function exit(code) {
    calls.push(code);
    throw new Error(`EXIT:${code}`);
  }
  return { calls, exit };
}

function expectExit(fn, code) {
  assert.throws(fn, new RegExp(`^Error: EXIT:${code}$`));
}

test("cloudflare service start exits 0 when pid already alive", () => {
  const exitTrap = makeExitTrap();
  const logs = [];
  const service = createCloudflareService({
    ensureCloudflaredOrExit: () => "/usr/bin/cloudflared",
    cfStateStore: {
      readCfPid: () => 123,
      readCfState: () => ({}),
      writeCfPid: () => {},
      clearCfPid: () => {},
    },
    cfConfigFile: "/tmp/config.yml",
    fsLike: { existsSync: () => true, readFileSync: () => "" },
    spawnFn: () => ({ pid: 999, unref() {} }),
    isProcessAlive: () => true,
    sleepFn: () => {},
    processLike: { kill: () => {}, exit: exitTrap.exit },
    consoleLike: {
      log: (s) => logs.push(s),
      error: () => {},
    },
    httpsLike: { get: () => ({ on: () => {} }) },
    httpLike: { get: () => ({ on: () => {} }) },
    getCloudflareArg: () => null,
    normalizePath: (v) => v,
    port: "3000",
  });

  expectExit(() => service.cloudflareStart(), 0);
  assert.equal(logs.some((s) => s.includes("already running")), true);
});

test("cloudflare service start uses token mode when token file exists", () => {
  const spawnCalls = [];
  const service = createCloudflareService({
    ensureCloudflaredOrExit: () => "/usr/bin/cloudflared",
    cfStateStore: {
      readCfPid: () => null,
      readCfState: () => ({ tokenFile: "/tmp/token.txt" }),
      writeCfPid: () => {},
      clearCfPid: () => {},
    },
    cfConfigFile: "/tmp/config.yml",
    fsLike: {
      existsSync: (p) => p === "/tmp/config.yml" || p === "/tmp/token.txt",
      readFileSync: () => "abc123",
    },
    spawnFn: (bin, args) => {
      spawnCalls.push({ bin, args });
      return { pid: 99, unref() {} };
    },
    isProcessAlive: () => false,
    sleepFn: () => {},
    processLike: { kill: () => {}, exit: () => {} },
    consoleLike: { log: () => {}, error: () => {} },
    httpsLike: { get: () => ({ on: () => {} }) },
    httpLike: { get: () => ({ on: () => {} }) },
    getCloudflareArg: () => null,
    normalizePath: (v) => v,
    port: "3000",
  });

  service.cloudflareStart();
  assert.deepEqual(spawnCalls[0], {
    bin: "/usr/bin/cloudflared",
    args: ["tunnel", "run", "--token", "abc123"],
  });
});

test("cloudflare service stop exits 0 when pid missing", () => {
  const exitTrap = makeExitTrap();
  const service = createCloudflareService({
    ensureCloudflaredOrExit: () => "/usr/bin/cloudflared",
    cfStateStore: {
      readCfPid: () => null,
      readCfState: () => ({}),
      writeCfPid: () => {},
      clearCfPid: () => {},
    },
    cfConfigFile: "/tmp/config.yml",
    fsLike: { existsSync: () => true, readFileSync: () => "" },
    spawnFn: () => ({ pid: 99, unref() {} }),
    isProcessAlive: () => false,
    sleepFn: () => {},
    processLike: { kill: () => {}, exit: exitTrap.exit },
    consoleLike: { log: () => {}, error: () => {} },
    httpsLike: { get: () => ({ on: () => {} }) },
    httpLike: { get: () => ({ on: () => {} }) },
    getCloudflareArg: () => null,
    normalizePath: (v) => v,
    port: "3000",
  });

  expectExit(() => service.cloudflareStop(), 0);
});

test("cloudflare service token set/get/clear lifecycle", () => {
  const exitTrap = makeExitTrap();
  const logs = [];
  const errors = [];
  let tokenPresent = false;
  const state = {};
  const service = createCloudflareService({
    ensureCloudflaredOrExit: () => "/usr/bin/cloudflared",
    cfStateStore: {
      readCfPid: () => null,
      readCfState: () => state,
      writeCfPid: () => {},
      clearCfPid: () => {},
      patchCfState: (patch) => Object.assign(state, patch),
      setToken: () => {
        tokenPresent = true;
      },
      clearToken: () => {
        tokenPresent = false;
      },
      clean: () => {},
    },
    cfConfigFile: "/tmp/config.yml",
    cfTokenFile: "/tmp/token.txt",
    fsLike: {
      existsSync: () => tokenPresent,
      readFileSync: () => "abc123",
    },
    spawnFn: () => ({ pid: 99, unref() {} }),
    isProcessAlive: () => false,
    sleepFn: () => {},
    processLike: { kill: () => {}, exit: exitTrap.exit },
    consoleLike: {
      log: (s) => logs.push(s),
      error: (s) => errors.push(s),
    },
    httpsLike: { get: () => ({ on: () => {} }) },
    httpLike: { get: () => ({ on: () => {} }) },
    getCloudflareArg: () => null,
    normalizePath: (v) => v,
    port: "3000",
  });

  expectExit(() => service.cloudflareToken("set", "abc123"), 0);
  assert.equal(tokenPresent, true);
  expectExit(() => service.cloudflareToken("get"), 0);
  expectExit(() => service.cloudflareToken("clear"), 0);
  assert.equal(tokenPresent, false);
  expectExit(() => service.cloudflareToken("get"), 1);
  assert.equal(logs.some((s) => s.includes("token is set")), true);
  assert.equal(logs.some((s) => s.includes("token is not set")), true);
  assert.equal(errors.length, 0);
});

test("cloudflare service clean exits 0 on success", () => {
  const exitTrap = makeExitTrap();
  const logs = [];
  const service = createCloudflareService({
    ensureCloudflaredOrExit: () => "/usr/bin/cloudflared",
    cfStateStore: {
      readCfPid: () => null,
      readCfState: () => ({}),
      writeCfPid: () => {},
      clearCfPid: () => {},
      clean: () => {},
    },
    cfConfigFile: "/tmp/config.yml",
    cfTokenFile: "/tmp/token.txt",
    fsLike: { existsSync: () => false, readFileSync: () => "" },
    spawnFn: () => ({ pid: 99, unref() {} }),
    isProcessAlive: () => false,
    sleepFn: () => {},
    processLike: { kill: () => {}, exit: exitTrap.exit },
    consoleLike: {
      log: (s) => logs.push(s),
      error: () => {},
    },
    httpsLike: { get: () => ({ on: () => {} }) },
    httpLike: { get: () => ({ on: () => {} }) },
    getCloudflareArg: () => null,
    normalizePath: (v) => v,
    port: "3000",
  });

  expectExit(() => service.cloudflareClean(), 0);
  assert.equal(logs.some((s) => s.includes("state cleaned")), true);
});

const test = require("node:test");
const assert = require("node:assert/strict");

const { createDaemonService } = require("../lib/daemon-service");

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

test("daemon service start exits 0 when already running", () => {
  const exitTrap = makeExitTrap();
  const logs = [];
  const service = createDaemonService({
    daemonStateStore: {
      readPid: () => 123,
      readState: () => null,
      writePid: () => {},
      writeState: () => {},
      clearPid: () => {},
    },
    buildArgs: () => ["x"],
    spawnFn: () => ({ pid: 999, unref() {} }),
    isProcessAlive: () => true,
    sleepFn: () => {},
    processLike: { execPath: process.execPath, kill: () => {}, exit: exitTrap.exit, on: () => {} },
    consoleLike: { log: (s) => logs.push(s), error: () => {} },
    httpLike: { get: () => ({ on: () => {} }) },
    resolveHostForPrint: () => "127.0.0.1",
    resolveApiPortForPrint: () => "3000",
    hasAuthConfigured: () => true,
    port: "3000",
    log: "run.log",
    ptyCols: "80",
    ptyRows: "24",
    noDefaultSession: true,
    noStdin: true,
    noStdout: true,
    passthrough: [],
    restoreTerminal: () => {},
  });

  expectExit(() => service.startBackground(), 0);
  assert.equal(logs.some((s) => s.includes("Already running")), true);
});

test("daemon service status exits 1 when stopped", () => {
  const exitTrap = makeExitTrap();
  const service = createDaemonService({
    daemonStateStore: {
      readPid: () => null,
      readState: () => null,
      writePid: () => {},
      writeState: () => {},
      clearPid: () => {},
    },
    buildArgs: () => ["x"],
    spawnFn: () => ({ pid: 999, unref() {} }),
    isProcessAlive: () => false,
    sleepFn: () => {},
    processLike: { execPath: process.execPath, kill: () => {}, exit: exitTrap.exit, on: () => {} },
    consoleLike: { log: () => {}, error: () => {} },
    httpLike: { get: () => ({ on: () => {} }) },
    resolveHostForPrint: () => "127.0.0.1",
    resolveApiPortForPrint: () => "3000",
    hasAuthConfigured: () => true,
    port: "3000",
    log: "run.log",
    ptyCols: "80",
    ptyRows: "24",
    noDefaultSession: true,
    noStdin: true,
    noStdout: true,
    passthrough: [],
    restoreTerminal: () => {},
  });

  expectExit(() => service.status(), 1);
});

test("daemon service stop exits 0 when pid missing", () => {
  const exitTrap = makeExitTrap();
  const service = createDaemonService({
    daemonStateStore: {
      readPid: () => null,
      readState: () => null,
      writePid: () => {},
      writeState: () => {},
      clearPid: () => {},
    },
    buildArgs: () => ["x"],
    spawnFn: () => ({ pid: 999, unref() {} }),
    isProcessAlive: () => false,
    sleepFn: () => {},
    processLike: { execPath: process.execPath, kill: () => {}, exit: exitTrap.exit, on: () => {} },
    consoleLike: { log: () => {}, error: () => {} },
    httpLike: { get: () => ({ on: () => {} }) },
    resolveHostForPrint: () => "127.0.0.1",
    resolveApiPortForPrint: () => "3000",
    hasAuthConfigured: () => true,
    port: "3000",
    log: "run.log",
    ptyCols: "80",
    ptyRows: "24",
    noDefaultSession: true,
    noStdin: true,
    noStdout: true,
    passthrough: [],
    restoreTerminal: () => {},
  });

  expectExit(() => service.stopBackground(), 0);
});

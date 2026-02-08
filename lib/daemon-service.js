function createDaemonService({
  daemonStateStore,
  buildArgs,
  spawnFn,
  isProcessAlive,
  sleepFn,
  processLike,
  consoleLike,
  httpLike,
  resolveHostForPrint,
  resolveApiPortForPrint,
  hasAuthConfigured,
  port,
  log,
  ptyCols,
  ptyRows,
  noDefaultSession,
  noStdin,
  noStdout,
  passthrough,
  restoreTerminal,
}) {
  function runForeground() {
    const child = spawnFn(processLike.execPath, buildArgs(), { stdio: "inherit" });
    processLike.on("SIGINT", () => {
      restoreTerminal();
    });
    child.on("exit", (code, signal) => {
      restoreTerminal();
      if (signal) {
        processLike.kill(processLike.pid, signal);
        return;
      }
      processLike.exit(code ?? 0);
    });
  }

  function startBackground() {
    const existingPid = daemonStateStore.readPid();
    if (existingPid && isProcessAlive(existingPid)) {
      consoleLike.log(`Already running (pid ${existingPid}).`);
      processLike.exit(0);
      return;
    }
    if (existingPid && !isProcessAlive(existingPid)) {
      daemonStateStore.clearPid();
    }
    const child = spawnFn(processLike.execPath, buildArgs(), {
      stdio: "ignore",
      detached: true,
    });
    child.unref();
    daemonStateStore.writePid(child.pid);
    daemonStateStore.writeState({
      pid: child.pid,
      startedAt: new Date().toISOString(),
      port,
      log,
      ptyCols,
      ptyRows,
      noDefaultSession,
      noStdin,
      noStdout,
      passthrough,
    });
    const hostForPrint = resolveHostForPrint();
    const apiPortForPrint = resolveApiPortForPrint();
    const isLoopbackHost =
      hostForPrint === "127.0.0.1" || hostForPrint === "localhost" || hostForPrint === "::1";
    if (!hasAuthConfigured()) {
      consoleLike.log(
        `[${new Date().toISOString()}] WARNING: AUTH_TOKEN not set; API/WS are unauthenticated. Use --auth-token or AUTH_TOKEN env.`
      );
      if (!isLoopbackHost) {
        consoleLike.log(
          `[${new Date().toISOString()}] WARNING: host=${hostForPrint} is not loopback; unauthenticated API/WS may be exposed.`
        );
      }
    }
    consoleLike.log(
      `[${new Date().toISOString()}] Web UI listening on http://${hostForPrint}:${port}`
    );
    consoleLike.log(
      `[${new Date().toISOString()}] API listening on http://${hostForPrint}:${apiPortForPrint}/api`
    );
    consoleLike.log(`Started (pid ${child.pid}).`);
  }

  function stopBackground() {
    const pid = daemonStateStore.readPid();
    if (!pid) {
      consoleLike.log("Not running.");
      processLike.exit(0);
      return;
    }
    if (!isProcessAlive(pid)) {
      daemonStateStore.clearPid();
      consoleLike.log("Not running.");
      processLike.exit(0);
      return;
    }
    try {
      processLike.kill(pid, "SIGTERM");
    } catch {
      daemonStateStore.clearPid();
      consoleLike.error("Failed to stop process.");
      processLike.exit(1);
      return;
    }
    for (let i = 0; i < 20; i += 1) {
      if (!isProcessAlive(pid)) break;
      sleepFn(100);
    }
    if (isProcessAlive(pid)) {
      try {
        processLike.kill(pid, "SIGKILL");
      } catch {
        // ignore
      }
    }
    daemonStateStore.clearPid();
    consoleLike.log("Stopped.");
  }

  function status() {
    const pid = daemonStateStore.readPid();
    if (pid && isProcessAlive(pid)) {
      const state = daemonStateStore.readState();
      if (state?.port) {
        consoleLike.log(`Running (pid ${pid}) on port ${state.port}.`);
      } else {
        consoleLike.log(`Running (pid ${pid}).`);
      }
      processLike.exit(0);
      return;
    }
    consoleLike.log("Stopped.");
    processLike.exit(1);
  }

  function check() {
    const state = daemonStateStore.readState();
    const targetPort = state?.port || port;
    function get(pathname, onDone) {
      const req = httpLike.get(
        {
          host: "127.0.0.1",
          port: targetPort,
          path: pathname,
          timeout: 3000,
        },
        (res) => {
          res.resume();
          onDone(null, res.statusCode);
        }
      );
      req.on("timeout", () => {
        req.destroy();
        onDone(new Error("timeout"));
      });
      req.on("error", (err) => {
        onDone(err);
      });
    }

    get("/api/status", (err, statusCode) => {
      if (err) {
        consoleLike.error("Unhealthy (connection failed)");
        processLike.exit(1);
        return;
      }
      if (statusCode >= 200 && statusCode < 300) {
        consoleLike.log(`OK (http://127.0.0.1:${targetPort}/api/status)`);
        processLike.exit(0);
        return;
      }
      if (statusCode === 404) {
        get("/api/sessions", (err2, statusCode2) => {
          if (err2) {
            consoleLike.error("Unhealthy (connection failed)");
            processLike.exit(1);
            return;
          }
          if (statusCode2 >= 200 && statusCode2 < 300) {
            consoleLike.log(`OK (no default session) http://127.0.0.1:${targetPort}`);
            processLike.exit(0);
            return;
          }
          consoleLike.error(`Unhealthy (HTTP ${statusCode2})`);
          processLike.exit(1);
        });
        return;
      }
      consoleLike.error(`Unhealthy (HTTP ${statusCode})`);
      processLike.exit(1);
    });
  }

  return {
    runForeground,
    startBackground,
    stopBackground,
    status,
    check,
  };
}

module.exports = {
  createDaemonService,
};

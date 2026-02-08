function createDaemonStateStore({ fs, homeRoot, pidFile, stateFile }) {
  function ensureHome() {
    fs.mkdirSync(homeRoot, { recursive: true });
  }

  function readState() {
    try {
      const raw = fs.readFileSync(stateFile, "utf8");
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeState(state) {
    ensureHome();
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
  }

  function writePid(pid) {
    ensureHome();
    fs.writeFileSync(pidFile, String(pid));
  }

  function readPid() {
    try {
      const raw = fs.readFileSync(pidFile, "utf8");
      const pid = Number(raw.trim());
      return Number.isFinite(pid) ? pid : null;
    } catch {
      return null;
    }
  }

  function clearPid() {
    try {
      fs.unlinkSync(pidFile);
    } catch {
      // ignore
    }
  }

  return {
    ensureHome,
    readState,
    writeState,
    writePid,
    readPid,
    clearPid,
  };
}

module.exports = {
  createDaemonStateStore,
};

function createCloudflareStateStore({ fs, paths }) {
  function readCfState() {
    try {
      const raw = fs.readFileSync(paths.cfStateFile, "utf8");
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeCfState(state) {
    fs.mkdirSync(paths.cfRoot, { recursive: true });
    fs.writeFileSync(paths.cfStateFile, JSON.stringify(state, null, 2));
  }

  function writeCfPid(pid) {
    fs.mkdirSync(paths.cfRoot, { recursive: true });
    fs.writeFileSync(paths.cfPidFile, String(pid));
  }

  function readCfPid() {
    try {
      const raw = fs.readFileSync(paths.cfPidFile, "utf8");
      const pid = Number(raw.trim());
      return Number.isFinite(pid) ? pid : null;
    } catch {
      return null;
    }
  }

  function clearCfPid() {
    try {
      fs.unlinkSync(paths.cfPidFile);
    } catch {
      // ignore
    }
  }

  function readToken() {
    try {
      return fs.readFileSync(paths.cfTokenFile, "utf8").trim();
    } catch {
      return "";
    }
  }

  function hasToken() {
    try {
      fs.accessSync(paths.cfTokenFile, fs.constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  function setToken(tokenValue) {
    fs.mkdirSync(paths.cfRoot, { recursive: true });
    fs.writeFileSync(paths.cfTokenFile, tokenValue, { mode: 0o600 });
  }

  function clearToken() {
    try {
      if (fs.existsSync(paths.cfTokenFile)) fs.unlinkSync(paths.cfTokenFile);
    } catch {
      // ignore
    }
  }

  function patchCfState(patch) {
    const current = readCfState() || {};
    const next = { ...current, ...patch };
    writeCfState(next);
    return next;
  }

  function clean() {
    if (fs.existsSync(paths.cfConfigFile)) fs.unlinkSync(paths.cfConfigFile);
    if (fs.existsSync(paths.cfStateFile)) fs.unlinkSync(paths.cfStateFile);
    if (fs.existsSync(paths.cfPidFile)) fs.unlinkSync(paths.cfPidFile);
  }

  return {
    paths,
    readCfState,
    writeCfState,
    writeCfPid,
    readCfPid,
    clearCfPid,
    readToken,
    hasToken,
    setToken,
    clearToken,
    patchCfState,
    clean,
  };
}

module.exports = {
  createCloudflareStateStore,
};

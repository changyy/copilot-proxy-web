function createCloudflareSetupDeps({
  fs,
  path,
  os,
  dns,
  spawnSync,
  cfRoot,
  cfConfigFile,
}) {
  function readLatestCredentialsFile() {
    const dir = path.join(os.homedir(), ".cloudflared");
    let entries;
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return null;
    }
    let latest = null;
    let latestMtime = 0;
    for (const entry of entries) {
      if (!entry.endsWith(".json")) continue;
      const full = path.join(dir, entry);
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;
      if (stat.mtimeMs > latestMtime) {
        latestMtime = stat.mtimeMs;
        latest = full;
      }
    }
    return latest;
  }

  async function lookupDnsAddresses(hostname) {
    if (!hostname) return { status: "missing" };
    try {
      const [v4, v6] = await Promise.allSettled([
        dns.promises.resolve4(hostname),
        dns.promises.resolve6(hostname),
      ]);
      const addrs = [];
      if (v4.status === "fulfilled") addrs.push(...(v4.value || []));
      if (v6.status === "fulfilled") addrs.push(...(v6.value || []));
      if (addrs.length === 0) return { status: "missing" };
      return { status: "found", addrs };
    } catch (err) {
      return { status: "error", error: err };
    }
  }

  function hasOriginCert() {
    try {
      fs.accessSync(path.join(os.homedir(), ".cloudflared", "cert.pem"), fs.constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  function resolveTunnelId(bin, name) {
    const res = spawnSync(bin, ["tunnel", "list"], { encoding: "utf8" });
    if (res.error) return null;
    const lines = (res.stdout || "").split("\n").slice(1);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 2) {
        const [id, tunnelName] = parts;
        if (tunnelName === name) return id;
      }
    }
    return null;
  }

  function findDnsRouteLine(bin, hostname) {
    const res = spawnSync(bin, ["tunnel", "route", "dns", "list"], { encoding: "utf8" });
    if (res.error || res.status !== 0) return null;
    const needle = hostname.toLowerCase();
    const line = (res.stdout || "")
      .split("\n")
      .find((line) => line.toLowerCase().includes(needle));
    return line || null;
  }

  function findCredentialsForTunnel(tunnelId) {
    if (!tunnelId) return null;
    const file = path.join(os.homedir(), ".cloudflared", `${tunnelId}.json`);
    try {
      fs.accessSync(file, fs.constants.R_OK);
      return file;
    } catch {
      return null;
    }
  }

  function writeCloudflareConfigWithService({
    tunnel,
    credentialsFile,
    hostname,
    service,
    pathMatch,
  }) {
    fs.mkdirSync(cfRoot, { recursive: true });
    const pathLine = pathMatch ? `    path: ${pathMatch}` : null;
    const content = [
      `tunnel: ${tunnel}`,
      `credentials-file: ${credentialsFile}`,
      "ingress:",
      `  - hostname: ${hostname}`,
      ...(pathLine ? [pathLine] : []),
      `    service: ${service}`,
      "  - service: http_status:404",
      "",
    ].join("\n");
    fs.writeFileSync(cfConfigFile, content);
  }

  return {
    readLatestCredentialsFile,
    lookupDnsAddresses,
    hasOriginCert,
    resolveTunnelId,
    findDnsRouteLine,
    findCredentialsForTunnel,
    writeCloudflareConfigWithService,
  };
}

module.exports = {
  createCloudflareSetupDeps,
};

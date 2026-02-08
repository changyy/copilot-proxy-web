function createCloudflareSetupService({
  extractHostname,
  inferDomainFromHostname,
  resolveHostnameWithDomain,
  ensureCloudflaredOrExit,
  port,
  cfStateStore,
  resolveTunnelId,
  findCredentialsForTunnel,
  readLatestCredentialsFile,
  hasOriginCert,
  lookupDnsAddresses,
  findDnsRouteLine,
  writeCloudflareConfigWithService,
  parseRouteCreatedRecord,
  spawnFn,
  consoleLike,
  processLike,
  formatCheckLine,
  cfConfigFile,
}) {
  function cloudflareSetup(cfArgs) {
    function getArg(flag) {
      const idx = cfArgs.indexOf(flag);
      if (idx >= 0 && idx + 1 < cfArgs.length) return cfArgs[idx + 1];
      return null;
    }
    const tunnelName = getArg("--tunnel-name") || "copilot-proxy-web";
    const rawHostname = extractHostname(getArg("--hostname"));
    let domain = extractHostname(getArg("--domain"));
    let inferredDomain = "";
    if (!domain && rawHostname) {
      inferredDomain = inferDomainFromHostname(rawHostname);
      if (inferredDomain) domain = inferredDomain;
    }
    let hostname = rawHostname;
    let inferredHostname = false;
    try {
      const resolved = resolveHostnameWithDomain(rawHostname, domain);
      hostname = resolved.hostname;
      inferredHostname = Boolean(rawHostname) && Boolean(domain) && !rawHostname.includes(".");
    } catch (err) {
      consoleLike.error(err?.message || "Invalid --domain/--hostname combination");
      processLike.exit(1);
      return;
    }
    const localPort = getArg("--port") || port;
    const serviceMode = getArg("--service");
    const serviceUrl = getArg("--service-url");
    const pathMatch = getArg("--path");
    let serviceTarget = `http://127.0.0.1:${localPort}`;
    let inferredService = true;
    if (serviceUrl) {
      serviceTarget = serviceUrl.trim();
      inferredService = false;
    } else if (serviceMode) {
      const mode = serviceMode.trim().toLowerCase();
      if (mode !== "http" && mode !== "https") {
        consoleLike.error("Invalid --service. Use http or https.");
        processLike.exit(1);
        return;
      }
      serviceTarget = `${mode}://127.0.0.1:${localPort}`;
      inferredService = false;
    }
    if (!hostname) {
      consoleLike.error("Missing --hostname (e.g. --hostname proxy.example.com)");
      consoleLike.error("Examples:");
      consoleLike.error("  npx copilot-proxy-web cloudflare setup --hostname proxy.example.com");
      consoleLike.error("  npx copilot-proxy-web cloudflare setup --hostname proxy.example.com --tunnel-name copilot-proxy-web");
      consoleLike.error("  npx copilot-proxy-web cloudflare setup --hostname proxy.example.com --tunnel-name copilot-proxy-web --port 3000");
      consoleLike.error("  npx copilot-proxy-web cloudflare setup --hostname proxy.example.com --tunnel-name copilot-proxy-web --port 3000 --service http");
      consoleLike.error("  npx copilot-proxy-web cloudflare setup --hostname proxy.example.com --tunnel-name copilot-proxy-web --service http --service-url http://127.0.0.1:3000");
      consoleLike.error("  npx copilot-proxy-web cloudflare setup --hostname proxy.example.com --tunnel-name copilot-proxy-web --service https --service-url https://127.0.0.1:3000");
      consoleLike.error("This will create a Cloudflare Tunnel and route DNS for that hostname.");
      consoleLike.error(`Service target: http://127.0.0.1:${port} (HTTP only by default)`);
      consoleLike.error("You can override service with --service http|https or --service-url <url>.");
      consoleLike.error("Use --path <path> to match a public URL path (requires --service-url if you need a different target path).");
      consoleLike.error("Use --domain <zone> to pin a DNS zone or allow short hostnames (auto-infers from hostname if omitted).");
      consoleLike.error("Auth options:");
      consoleLike.error("  1) cloudflared tunnel login (creates ~/.cloudflared/cert.pem for management)");
      consoleLike.error("  2) tunnel credentials JSON (~/.cloudflared/<TUNNEL-UUID>.json for locally-managed tunnel)");
      consoleLike.error("  3) tunnel token (Zero Trust Dashboard → Networks → Connectors → (tunnel) → token)");
      consoleLike.error("Docs: https://developers.cloudflare.com/cloudflare-one/");
      processLike.exit(1);
      return;
    }
    if (!domain && !hostname.includes(".")) {
      consoleLike.error("Missing --domain for short hostname (e.g. --hostname office --domain example.com)");
      processLike.exit(1);
      return;
    }
    if (domain && !(hostname.toLowerCase() === domain.toLowerCase() || hostname.toLowerCase().endsWith(`.${domain.toLowerCase()}`))) {
      consoleLike.error(`Hostname '${hostname}' is outside --domain '${domain}'.`);
      processLike.exit(1);
      return;
    }
    const bin = ensureCloudflaredOrExit();
    consoleLike.log("Cloudflare setup:");
    consoleLike.log(`  hostname: ${hostname}${inferredHostname ? " (inferred)" : ""}`);
    if (domain) consoleLike.log(`  domain: ${domain}${inferredDomain ? " (inferred)" : ""}`);
    consoleLike.log(`  tunnel-name: ${tunnelName}`);
    consoleLike.log(`  port: ${localPort}`);
    consoleLike.log(`  service: ${serviceTarget}${inferredService ? " (default)" : ""}`);
    if (pathMatch) consoleLike.log(`  path: ${pathMatch}`);

    const hasCert = hasOriginCert();
    const preflightTunnelId = hasCert ? resolveTunnelId(bin, tunnelName) : null;
    const preflightToken = cfStateStore.hasToken();
    const preflightCredentials =
      (preflightTunnelId && findCredentialsForTunnel(preflightTunnelId)) ||
      (hasCert ? readLatestCredentialsFile() : null);

    const runLogin = () =>
      new Promise((resolve, reject) => {
        const proc = spawnFn(bin, ["tunnel", "login"], { stdio: "inherit" });
        proc.on("exit", (code) => {
          if (code === 0) resolve();
          else reject(new Error("login failed"));
        });
      });

    const runCreate = () =>
      new Promise((resolve, reject) => {
        const proc = spawnFn(bin, ["tunnel", "create", tunnelName], { stdio: "inherit" });
        proc.on("exit", (code) => {
          if (code === 0) resolve();
          else reject(new Error("create failed"));
        });
      });

    const runRoute = () =>
      new Promise((resolve, reject) => {
        const proc = spawnFn(bin, ["tunnel", "route", "dns", tunnelName, hostname], {
          stdio: ["ignore", "pipe", "pipe"],
        });
        let stderr = "";
        proc.stdout.on("data", (chunk) => {
          processLike.stdout.write(String(chunk));
        });
        proc.stderr.on("data", (chunk) => {
          const text = String(chunk);
          stderr += text;
          processLike.stderr.write(text);
        });
        proc.on("exit", (code) => {
          if (code === 0) {
            resolve();
            return;
          }
          if (/code:\s*1003/i.test(stderr) || /already exists/i.test(stderr)) {
            consoleLike.error("Hint: overwrite the existing record with:");
            consoleLike.error(`  cloudflared tunnel route dns -f ${tunnelName} ${hostname}`);
          }
          const createdRecord = parseRouteCreatedRecord(stderr);
          if (createdRecord && domain) {
            const lowerDomain = domain.toLowerCase();
            const lowerCreated = createdRecord.toLowerCase();
            if (!(lowerCreated === lowerDomain || lowerCreated.endsWith(`.${lowerDomain}`))) {
              reject(
                new Error(
                  `route failed: cloudflared is targeting a different zone (${createdRecord}). Re-run 'cloudflared tunnel login' and choose zone '${domain}'.`
                )
              );
              return;
            }
          }
          reject(new Error("route failed"));
        });
      });

    (async () => {
      const dnsLookup = await lookupDnsAddresses(hostname);
      consoleLike.log("Preflight checks:");
      consoleLike.log("  [1] Hostname / Application");
      consoleLike.log(formatCheckLine("    hostname", hostname));
      consoleLike.log(formatCheckLine("    domain", domain || "missing"));
      consoleLike.log(formatCheckLine("    zero trust app", "needs manual check in Zero Trust dashboard"));
      consoleLike.log("  [2] Tunnel");
      consoleLike.log(formatCheckLine("    tunnel-name", tunnelName));
      consoleLike.log(
        formatCheckLine(
          "    tunnel",
          preflightTunnelId ? `exists (${preflightTunnelId})` : hasCert ? "missing" : "unknown (login required)"
        )
      );
      consoleLike.log("  [3] Tunnel ↔ DNS Route");
      if (dnsLookup.status === "found") {
        consoleLike.log(formatCheckLine("    dns lookup", "found (record exists; proxy may hide CNAME)"));
      } else if (dnsLookup.status === "missing") {
        consoleLike.log(formatCheckLine("    dns lookup", "missing"));
      } else {
        consoleLike.log(formatCheckLine("    dns lookup", "unknown (lookup failed)"));
      }
      consoleLike.log(formatCheckLine("    dns route", "needs manual check (cloudflared or Zero Trust dashboard)"));
      consoleLike.log(formatCheckLine("    hint", `cloudflared tunnel route dns ${tunnelName} ${hostname}`));
      consoleLike.log(formatCheckLine("    hint", `nslookup ${hostname}`));
      consoleLike.log("  [4] Local credentials");
      consoleLike.log(formatCheckLine("    login", hasCert ? "OK" : "required"));
      if (preflightCredentials) {
        consoleLike.log(formatCheckLine("    credentials", preflightCredentials));
      } else {
        consoleLike.log(formatCheckLine("    credentials", "missing (download JSON or use token)"));
      }
      consoleLike.log(formatCheckLine("    token", preflightToken ? "present" : "missing"));
      if (hasCert && preflightTunnelId && !preflightCredentials && !preflightToken) {
        consoleLike.log("Next steps:");
        consoleLike.log("  - Download tunnel credentials JSON from Zero Trust → Networks → Connectors → (tunnel) and place it in ~/.cloudflared/");
        consoleLike.log("  - Or set a tunnel token and skip credentials: npx copilot-proxy-web cloudflare token set --token <TOKEN>");
      }
      if (!hasCert) {
        await runLogin();
      }
      const tunnelId = resolveTunnelId(bin, tunnelName);
      const existingRouteLine = findDnsRouteLine(bin, hostname);
      if (existingRouteLine) {
        if (tunnelId && existingRouteLine.includes(tunnelId)) {
          consoleLike.log(`Cloudflare DNS route already exists for ${hostname}.`);
        } else {
          consoleLike.error(`Hostname already has a DNS route: ${hostname}`);
          consoleLike.error(existingRouteLine.trim());
          consoleLike.error("Please remove or update the DNS route manually, then retry.");
          processLike.exit(1);
          return;
        }
      }
      if (!tunnelId) {
        await runCreate();
      }
      const resolvedId = resolveTunnelId(bin, tunnelName);
      const credentialsFile =
        findCredentialsForTunnel(resolvedId) || readLatestCredentialsFile();
      if (!credentialsFile) {
        consoleLike.error("Failed to locate credentials file in ~/.cloudflared");
        consoleLike.error("Download credentials from Zero Trust dashboard and place it there.");
        processLike.exit(1);
        return;
      }
      writeCloudflareConfigWithService({
        tunnel: resolvedId || tunnelName,
        credentialsFile,
        hostname,
        service: serviceTarget,
        pathMatch: pathMatch || null,
      });
      if (!existingRouteLine) {
        const routeTarget = resolvedId ? `${tunnelName} (${resolvedId})` : tunnelName;
        consoleLike.log(`Routing DNS: ${hostname} -> ${routeTarget}`);
        await runRoute();
      }
      cfStateStore.writeCfState({
        tunnelName,
        tunnelId: resolvedId || tunnelName,
        hostname,
        domain: domain || null,
        localPort,
        path: pathMatch || null,
        service: serviceTarget,
        credentialsFile,
        configFile: cfConfigFile,
        createdAt: new Date().toISOString(),
      });
      consoleLike.log("Cloudflare tunnel setup complete.");
    })().catch((err) => {
      consoleLike.error(err?.message || "cloudflare setup failed");
      processLike.exit(1);
    });
  }

  return {
    cloudflareSetup,
  };
}

module.exports = {
  createCloudflareSetupService,
};

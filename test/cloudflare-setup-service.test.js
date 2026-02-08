const test = require("node:test");
const assert = require("node:assert/strict");

const { createCloudflareSetupService } = require("../lib/cloudflare-setup-service");

function makeExitTrap() {
  function exit(code) {
    throw new Error(`EXIT:${code}`);
  }
  return { exit };
}

function makeService(overrides = {}) {
  const logs = [];
  const errors = [];
  const exitTrap = makeExitTrap();
  const service = createCloudflareSetupService({
    extractHostname: (v) => (v || "").trim(),
    inferDomainFromHostname: () => "",
    resolveHostnameWithDomain: (h, d) => ({ hostname: h, zone: d || "" }),
    ensureCloudflaredOrExit: () => "/usr/bin/cloudflared",
    port: "3000",
    cfStateStore: { hasToken: () => false, writeCfState: () => {} },
    resolveTunnelId: () => null,
    findCredentialsForTunnel: () => null,
    readLatestCredentialsFile: () => null,
    hasOriginCert: () => false,
    lookupDnsAddresses: async () => ({ status: "missing" }),
    findDnsRouteLine: () => null,
    writeCloudflareConfigWithService: () => {},
    parseRouteCreatedRecord: () => null,
    spawnFn: () => ({ on: () => {}, stdout: { on: () => {} }, stderr: { on: () => {} } }),
    consoleLike: {
      log: (s) => logs.push(s),
      error: (s) => errors.push(s),
    },
    processLike: {
      exit: exitTrap.exit,
      stdout: { write: () => {} },
      stderr: { write: () => {} },
    },
    formatCheckLine: (label, value) => `  ${label}: ${value || "missing"}`,
    cfConfigFile: "/tmp/config.yml",
    ...overrides,
  });
  return { service, logs, errors };
}

test("cloudflare setup exits when hostname is missing", () => {
  const { service, errors } = makeService();
  assert.throws(() => service.cloudflareSetup([]), /EXIT:1/);
  assert.equal(errors.some((s) => s.includes("Missing --hostname")), true);
});

test("cloudflare setup exits when --service is invalid", () => {
  const { service, errors } = makeService();
  assert.throws(() => service.cloudflareSetup(["--hostname", "proxy.example.com", "--service", "ftp"]), /EXIT:1/);
  assert.equal(errors.some((s) => s.includes("Invalid --service")), true);
});

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");

const { createCloudflareSetupDeps } = require("../lib/cloudflare-setup-deps");

test("writeCloudflareConfigWithService writes ingress config", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const cfRoot = path.join(tmp, "cloudflare");
  const cfConfigFile = path.join(cfRoot, "config.yml");
  const deps = createCloudflareSetupDeps({
    fs,
    path,
    os,
    dns: { promises: { resolve4: async () => [], resolve6: async () => [] } },
    spawnSync: () => ({ stdout: "", status: 0 }),
    cfRoot,
    cfConfigFile,
  });

  deps.writeCloudflareConfigWithService({
    tunnel: "t-1",
    credentialsFile: "/tmp/cred.json",
    hostname: "proxy.example.com",
    service: "http://127.0.0.1:3000",
    pathMatch: "/api",
  });

  const content = fs.readFileSync(cfConfigFile, "utf8");
  assert.match(content, /tunnel: t-1/);
  assert.match(content, /hostname: proxy\.example\.com/);
  assert.match(content, /path: \/api/);
});

test("lookupDnsAddresses reports found when v4 exists", async () => {
  const deps = createCloudflareSetupDeps({
    fs,
    path,
    os,
    dns: {
      promises: {
        resolve4: async () => ["1.2.3.4"],
        resolve6: async () => [],
      },
    },
    spawnSync: () => ({ stdout: "", status: 0 }),
    cfRoot: "/tmp/noop",
    cfConfigFile: "/tmp/noop/config.yml",
  });

  const result = await deps.lookupDnsAddresses("proxy.example.com");
  assert.equal(result.status, "found");
  assert.deepEqual(result.addrs, ["1.2.3.4"]);
});

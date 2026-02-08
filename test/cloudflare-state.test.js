const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  createCloudflareStateStore,
} = require("../lib/cloudflare-state");

function makePaths(root) {
  const cfRoot = path.join(root, "cloudflare");
  return {
    cfRoot,
    cfPidFile: path.join(cfRoot, "cloudflared.pid"),
    cfStateFile: path.join(cfRoot, "state.json"),
    cfConfigFile: path.join(cfRoot, "config.yml"),
    cfTokenFile: path.join(cfRoot, "token.txt"),
  };
}

test("cloudflare state store read/write pid and state", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const store = createCloudflareStateStore({ fs, paths: makePaths(tmp) });

  assert.equal(store.readCfPid(), null);
  store.writeCfPid(12345);
  assert.equal(store.readCfPid(), 12345);
  store.clearCfPid();
  assert.equal(store.readCfPid(), null);

  assert.equal(store.readCfState(), null);
  store.writeCfState({ hostname: "proxy.example.com" });
  assert.deepEqual(store.readCfState(), { hostname: "proxy.example.com" });
});

test("cloudflare state store token and state patch lifecycle", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const store = createCloudflareStateStore({ fs, paths: makePaths(tmp) });

  assert.equal(store.hasToken(), false);
  store.setToken("abc123");
  assert.equal(store.hasToken(), true);
  assert.equal(store.readToken(), "abc123");

  const next = store.patchCfState({ tokenFile: store.paths.cfTokenFile, enabled: true });
  assert.equal(next.enabled, true);
  assert.equal(next.tokenFile, store.paths.cfTokenFile);

  store.clearToken();
  assert.equal(store.hasToken(), false);
});

test("cloudflare state store clean removes local files", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-web-"));
  const paths = makePaths(tmp);
  const store = createCloudflareStateStore({ fs, paths });
  fs.mkdirSync(paths.cfRoot, { recursive: true });
  fs.writeFileSync(paths.cfConfigFile, "x");
  fs.writeFileSync(paths.cfStateFile, "{}");
  fs.writeFileSync(paths.cfPidFile, "1");

  store.clean();

  assert.equal(fs.existsSync(paths.cfConfigFile), false);
  assert.equal(fs.existsSync(paths.cfStateFile), false);
  assert.equal(fs.existsSync(paths.cfPidFile), false);
});

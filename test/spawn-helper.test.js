const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { ensureSpawnHelperExecutable } = require("../lib/spawn-helper");

function makePtyRoot(t, mode) {
  const ptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cpw-spawn-helper-"));
  t.after(() => fs.rmSync(ptyRoot, { recursive: true, force: true }));
  const dir = path.join(ptyRoot, "prebuilds", "darwin-arm64");
  fs.mkdirSync(dir, { recursive: true });
  const helper = path.join(dir, "spawn-helper");
  fs.writeFileSync(helper, "");
  fs.chmodSync(helper, mode);
  return { ptyRoot, helper };
}

const modeOf = (file) => fs.statSync(file).mode & 0o777;
const skip = process.platform === "win32" ? "needs POSIX file modes" : false;
const mac = { platform: "darwin", arch: "arm64" };

test("spawn-helper gets the missing execute bit once", { skip }, (t) => {
  const { ptyRoot, helper } = makePtyRoot(t, 0o644);
  assert.equal(ensureSpawnHelperExecutable({ ...mac, ptyRoot }), true);
  assert.equal(modeOf(helper), 0o755);
  assert.equal(ensureSpawnHelperExecutable({ ...mac, ptyRoot }), false);
});

test("spawn-helper is left alone on other platforms or when missing", { skip }, (t) => {
  const { ptyRoot, helper } = makePtyRoot(t, 0o644);
  assert.equal(ensureSpawnHelperExecutable({ platform: "linux", arch: "arm64", ptyRoot }), false);
  assert.equal(ensureSpawnHelperExecutable({ platform: "darwin", arch: "x64", ptyRoot }), false);
  assert.equal(modeOf(helper), 0o644);
});

test("spawn-helper warns instead of throwing when chmod fails", { skip }, (t) => {
  const { ptyRoot, helper } = makePtyRoot(t, 0o644);
  const warnings = [];
  const fsLike = {
    statSync: fs.statSync,
    chmodSync() {
      throw Object.assign(new Error("denied"), { code: "EPERM" });
    },
  };
  const result = ensureSpawnHelperExecutable({
    ...mac,
    ptyRoot,
    fsLike,
    warn: (msg) => warnings.push(msg),
  });
  assert.equal(result, false);
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes("EPERM") && warnings[0].includes(helper));
});

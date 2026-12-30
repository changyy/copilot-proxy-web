const fs = require("node:fs");
const path = require("node:path");

// node-pty 1.1.0 ships its prebuilt macOS `spawn-helper` without the execute
// bit, so every spawn fails with "posix_spawnp failed". Add the missing bit.
function ensureSpawnHelperExecutable({
  platform = process.platform,
  arch = process.arch,
  ptyRoot,
  fsLike = fs,
  warn = console.warn,
} = {}) {
  if (platform !== "darwin") return false;
  const root = ptyRoot || path.dirname(require.resolve("node-pty/package.json"));
  const helper = path.join(root, "prebuilds", `${platform}-${arch}`, "spawn-helper");
  let mode;
  try {
    mode = fsLike.statSync(helper).mode;
  } catch {
    return false; // node-pty was built from source: no prebuilt helper
  }
  if ((mode & 0o111) === 0o111) return false;
  try {
    fsLike.chmodSync(helper, (mode & 0o777) | 0o111);
    return true;
  } catch (err) {
    warn(
      `WARNING: cannot make node-pty's spawn-helper executable (${err.code || err.message}). ` +
        `If sessions fail to start, run: sudo chmod +x "${helper}"`
    );
    return false;
  }
}

module.exports = { ensureSpawnHelperExecutable };

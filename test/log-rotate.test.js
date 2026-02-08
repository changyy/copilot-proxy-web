const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const { rotateLogFile } = require("../lib/log-rotate");

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "copilot-proxy-"));
}

test("rotateLogFile rotates when size exceeds maxBytes", () => {
  const dir = makeTempDir();
  const filePath = path.join(dir, "run.log");
  fs.writeFileSync(filePath, "12345678901");

  rotateLogFile(filePath, {
    maxBytes: 10,
    retainDays: 14,
    now: new Date(2026, 1, 5, 9, 10),
  });

  assert.equal(fs.existsSync(filePath), false);
  const rotated = path.join(dir, "run.20260205_0910.log");
  assert.equal(fs.existsSync(rotated), true);
});

test("rotateLogFile cleans up rotations older than retention", () => {
  const dir = makeTempDir();
  const filePath = path.join(dir, "run.log");
  fs.writeFileSync(filePath, "ok");
  const oldRotated = path.join(dir, "run.20200101_0000.log");
  fs.writeFileSync(oldRotated, "old");

  rotateLogFile(filePath, {
    maxBytes: 1000,
    retainDays: 14,
    now: new Date(2026, 1, 5, 9, 10),
  });

  assert.equal(fs.existsSync(oldRotated), false);
  assert.equal(fs.existsSync(filePath), true);
});

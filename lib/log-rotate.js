const fs = require("node:fs");
const path = require("node:path");

function pad2(value) {
  return String(value).padStart(2, "0");
}

function formatTimestamp(date) {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  return `${yyyy}${mm}${dd}_${hh}${min}`;
}

function parseTimestamp(value) {
  if (!/^\d{8}_\d{4}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(4, 6));
  const day = Number(value.slice(6, 8));
  const hour = Number(value.slice(9, 11));
  const minute = Number(value.slice(11, 13));
  if (!Number.isFinite(year)) return null;
  if (!Number.isFinite(month) || month < 1 || month > 12) return null;
  if (!Number.isFinite(day) || day < 1 || day > 31) return null;
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  if (!Number.isFinite(minute) || minute < 0 || minute > 59) return null;
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

function getRotatePattern(filePath) {
  const filename = path.basename(filePath);
  if (filename.endsWith(".log")) {
    return {
      prefix: filename.slice(0, -4) + ".",
      suffix: ".log",
    };
  }
  return {
    prefix: filename + ".",
    suffix: "",
  };
}

function buildRotatedPath(filePath, timestamp) {
  if (filePath.endsWith(".log")) {
    return filePath.slice(0, -4) + `.${timestamp}.log`;
  }
  return `${filePath}.${timestamp}`;
}

function cleanupOldRotations(filePath, retainDays, nowTs) {
  if (!Number.isFinite(retainDays) || retainDays <= 0) return;
  const dir = path.dirname(filePath);
  let entries;
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return;
  }
  const { prefix, suffix } = getRotatePattern(filePath);
  const cutoff = nowTs - retainDays * 24 * 60 * 60 * 1000;
  for (const entry of entries) {
    if (!entry.startsWith(prefix) || !entry.endsWith(suffix)) continue;
    const tsPart = entry.slice(prefix.length, entry.length - suffix.length);
    const parsed = parseTimestamp(tsPart);
    if (parsed === null) continue;
    if (parsed < cutoff) {
      try {
        fs.unlinkSync(path.join(dir, entry));
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

function rotateLogFile(filePath, { maxBytes, retainDays, now = new Date() } = {}) {
  if (!filePath) return;
  const resolved = path.resolve(filePath);
  const nowTs = now instanceof Date ? now.getTime() : Date.now();
  cleanupOldRotations(resolved, retainDays, nowTs);

  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    return;
  }
  if (!stat.isFile()) return;
  if (Number.isFinite(maxBytes) && stat.size <= maxBytes) return;

  const ts = formatTimestamp(now instanceof Date ? now : new Date(nowTs));
  const rotatedPath = buildRotatedPath(resolved, ts);
  try {
    fs.renameSync(resolved, rotatedPath);
  } catch {
    // ignore rotate errors
  }
}

module.exports = {
  rotateLogFile,
  formatTimestamp,
  parseTimestamp,
  buildRotatedPath,
  cleanupOldRotations,
};

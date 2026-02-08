const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 100;

const entries = new Map();

function getEntry(key) {
  if (!entries.has(key)) {
    entries.set(key, {
      firstTs: Date.now(),
      count: 0,
      blocked: false,
    });
  }
  return entries.get(key);
}

function recordFailure(key) {
  if (!key) return;
  const entry = getEntry(key);
  if (entry.blocked) return;
  const now = Date.now();
  if (now - entry.firstTs > WINDOW_MS) {
    entry.firstTs = now;
    entry.count = 1;
  } else {
    entry.count += 1;
  }
  if (entry.count >= MAX_FAILS) {
    entry.blocked = true;
  }
}

function clearFailures(key) {
  if (!key) return;
  entries.delete(key);
}

function isBlocked(key) {
  if (!key) return false;
  const entry = entries.get(key);
  return Boolean(entry && entry.blocked);
}

function getRemaining(key, now = Date.now()) {
  if (!key) return MAX_FAILS;
  const entry = entries.get(key);
  if (!entry) return MAX_FAILS;
  if (entry.blocked) return 0;
  if (now - entry.firstTs > WINDOW_MS) return MAX_FAILS;
  const remaining = MAX_FAILS - entry.count;
  return remaining > 0 ? remaining : 0;
}

module.exports = {
  recordFailure,
  clearFailures,
  isBlocked,
  getRemaining,
};

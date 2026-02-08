const test = require("node:test");
const assert = require("node:assert/strict");

const { createHookRegistry } = require("../lib/hooks");

test("hooks run in registration order", () => {
  const registry = createHookRegistry();
  const seen = [];
  registry.addHook((event) => seen.push(`a:${event.type}`));
  registry.addHook((event) => seen.push(`b:${event.type}`));
  registry.emit({ type: "ping" });
  assert.deepEqual(seen, ["a:ping", "b:ping"]);
});

test("hook errors do not stop others", () => {
  const registry = createHookRegistry();
  let ran = false;
  registry.addHook(() => {
    throw new Error("boom");
  });
  registry.addHook(() => {
    ran = true;
  });
  registry.emit({ type: "ping" });
  assert.equal(ran, true);
});

test("hook errors report via onError", () => {
  const seen = [];
  const registry = createHookRegistry({
    onError(err, event) {
      seen.push([err.message, event.type]);
    },
  });
  registry.addHook(() => {
    throw new Error("boom");
  });
  registry.emit({ type: "ping" });
  assert.deepEqual(seen, [["boom", "ping"]]);
});

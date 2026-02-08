const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");

const { createSessionManager } = require("../copilot-proxy");

function createFakeTerm() {
  const term = new EventEmitter();
  term.write = () => {};
  term.resize = () => {};
  term.kill = () => {};
  return term;
}

test("session manager creates default session and lists it", () => {
  const sessions = [];
  const manager = createSessionManager({
    spawn: () => {
      const term = createFakeTerm();
      sessions.push(term);
      return term;
    },
    stdout: null,
    log: null,
    idleLog: null,
  });

  const list = manager.listSessions();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "default");
});

test("create/delete session updates list", () => {
  const manager = createSessionManager({
    spawn: createFakeTerm,
    stdout: null,
    log: null,
    idleLog: null,
  });

  const created = manager.createSession({ id: "s1" });
  assert.equal(created.id, "s1");
  assert.equal(manager.listSessions().length, 2);

  const removed = manager.deleteSession("s1");
  assert.equal(removed, true);
  assert.equal(manager.listSessions().length, 1);
});

test("idle timer triggers thinking_end", async () => {
  const events = [];
  const manager = createSessionManager({
    spawn: createFakeTerm,
    stdout: null,
    log: null,
    idleLog: null,
    idleMs: 5,
  });
  const session = manager.getDefaultSession();
  session.hookRegistry.addHook((event) => events.push(event.type));

  session.term.emit("data", "hello");
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.ok(events.includes("raw_output"));
  assert.ok(events.includes("thinking_start"));
  assert.ok(events.includes("thinking_end"));
});

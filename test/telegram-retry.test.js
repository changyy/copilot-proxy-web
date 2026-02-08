const test = require("node:test");
const assert = require("node:assert/strict");

const { sendWithRetry } = require("../lib/telegram");

test("sendWithRetry retries and eventually succeeds", async () => {
  let attempts = 0;
  const sendFn = async () => {
    attempts += 1;
    if (attempts < 3) {
      throw new Error("fail");
    }
    return { ok: true };
  };

  const res = await sendWithRetry({ token: "t", chatId: "c", text: "x" }, 3, 1, sendFn);
  assert.equal(res.ok, true);
  assert.equal(attempts, 3);
});

test("sendWithRetry fails after retries exhausted", async () => {
  let attempts = 0;
  const sendFn = async () => {
    attempts += 1;
    throw new Error("fail");
  };

  await assert.rejects(
    () => sendWithRetry({ token: "t", chatId: "c", text: "x" }, 2, 1, sendFn),
    /fail/
  );
  assert.equal(attempts, 3);
});

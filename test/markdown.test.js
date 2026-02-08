const test = require("node:test");
const assert = require("node:assert/strict");

const { sliceText, formatMarkdownEvent } = require("../lib/markdown");

test("sliceText returns single chunk when maxChars is 0", () => {
  const out = sliceText("hello", 0);
  assert.deepEqual(out, ["hello"]);
});

test("sliceText chunks text by maxChars", () => {
  const out = sliceText("abcdef", 2);
  assert.deepEqual(out, ["ab", "cd", "ef"]);
});

test("formatMarkdownEvent renders header and code blocks", () => {
  const parts = formatMarkdownEvent(
    { type: "thinking_end", ts: "2026-02-03T00:00:00Z", content: "hi" },
    { info: "text" }
  );
  assert.equal(parts.length, 1);
  assert.ok(parts[0].includes("### thinking_end"));
  assert.ok(parts[0].includes("- ts: 2026-02-03T00:00:00Z"));
  assert.ok(parts[0].includes("```text"));
  assert.ok(parts[0].includes("hi"));
});

test("formatMarkdownEvent splits with tag suffixes", () => {
  const parts = formatMarkdownEvent(
    { type: "raw_output", ts: "2026-02-03T00:00:00Z", content: "abcdef" },
    { info: "text", maxChars: 2 }
  );
  assert.equal(parts.length, 3);
  assert.ok(parts[0].includes("```text-1"));
  assert.ok(parts[1].includes("```text-2"));
  assert.ok(parts[2].includes("```text-3"));
});

test("formatMarkdownEvent strips ANSI by default", () => {
  const parts = formatMarkdownEvent(
    { type: "raw_output", ts: "2026-02-03T00:00:00Z", content: "\u001b[31mred\u001b[0m" },
    { info: "text" }
  );
  assert.ok(parts[0].includes("red"));
  assert.ok(!parts[0].includes("\u001b[31m"));
});

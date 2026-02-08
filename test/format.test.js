const test = require("node:test");
const assert = require("node:assert/strict");

const { stripAnsi, formatEventMarkdown } = require("../lib/format");

test("stripAnsi removes escape codes", () => {
  const input = "\u001b[31mred\u001b[0m plain";
  assert.equal(stripAnsi(input), "red plain");
});

test("formatEventMarkdown renders header and code block", () => {
  const event = {
    type: "thinking_end",
    ts: "2026-02-03T00:00:00Z",
    content: "hello\nworld",
  };
  const out = formatEventMarkdown(event);
  assert.ok(out.includes("### thinking_end"));
  assert.ok(out.includes("- ts: 2026-02-03T00:00:00Z"));
  assert.ok(out.includes("```text"));
  assert.ok(out.includes("hello"));
});

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  escapeMarkdownV2,
  escapeMarkdownV2Code,
  formatTelegramMarkdownEvent,
} = require("../lib/telegram");

test("escapeMarkdownV2 escapes special chars", () => {
  const out = escapeMarkdownV2("_*[]()~`>#+-=|{}.!\\");
  assert.equal(out, "\\_\\*\\[\\]\\(\\)\\~\\`\\>\\#\\+\\-\\=\\|\\{\\}\\.\\!\\\\");
});

test("escapeMarkdownV2Code escapes backslash and backtick", () => {
  const out = escapeMarkdownV2Code("a\\b`c");
  assert.equal(out, "a\\\\b\\`c");
});

test("formatTelegramMarkdownEvent splits parts and adds header", () => {
  const parts = formatTelegramMarkdownEvent(
    { type: "thinking_end", ts: "2026-02-03T00:00:00Z", content: "abcdef" },
    { maxChars: 2 }
  );
  assert.equal(parts.length, 3);
  assert.ok(parts[0].includes("*thinking\\_end*"));
  assert.ok(parts[0].includes("- part: 1/3"));
  assert.ok(parts[0].includes("```"));
});

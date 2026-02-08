const test = require("node:test");
const assert = require("node:assert/strict");

const { normalizeText, makePasteSeq } = require("../lib/pty");

test("normalizeText converts CRLF to LF", () => {
  assert.equal(normalizeText("a\r\nb\nc"), "a\nb\nc");
});

test("makePasteSeq wraps text in bracketed paste", () => {
  const out = makePasteSeq("hi");
  assert.equal(out, "\u001b[200~hi\u001b[201~");
});

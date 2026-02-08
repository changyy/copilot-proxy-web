const { stripAnsi, toMarkdownBlock } = require("./format");

function sliceText(text, maxChars) {
  if (!Number.isFinite(maxChars) || maxChars <= 0) return [text];
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    chunks.push(text.slice(start, start + maxChars));
    start += maxChars;
  }
  return chunks;
}

function formatMarkdownEvent(event, options = {}) {
  const info = options.info || "text";
  const maxChars = options.maxChars ?? 0;
  const clean = options.clean !== false;
  const content = event.content ?? "";
  const body = clean ? stripAnsi(content) : content;
  const chunks = sliceText(body, maxChars);

  const meta = [
    `- type: ${event.type}`,
    `- ts: ${event.ts || new Date().toISOString()}`,
  ];
  if (event.sessionId) meta.push(`- session: ${event.sessionId}`);
  if (typeof event.index === "number") meta.push(`- index: ${event.index}`);
  if (typeof event.total === "number") meta.push(`- total: ${event.total}`);

  return chunks.map((chunk, idx) => {
    const header = `\n\n### ${event.type}\n\n${meta.join("\n")}\n`;
    const tag = info + (chunks.length > 1 ? `-${idx + 1}` : "");
    return header + toMarkdownBlock(chunk, tag);
  });
}

module.exports = {
  sliceText,
  formatMarkdownEvent,
};

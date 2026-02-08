const ansiRegex = new RegExp(
  "[\\u001B\\u009B][[\\]()#;?]*(?:" +
    "(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?" +
    "[0-9A-ORZcf-nqry=><~])",
  "g"
);

function stripAnsi(text) {
  return text.replace(ansiRegex, "");
}

function toMarkdownBlock(text, info = "text") {
  return `\n\n\`\`\`${info}\n${text}\n\`\`\`\n`;
}

function formatEventMarkdown(event) {
  const header = `\n\n### ${event.type}\n\n- ts: ${event.ts}\n`;
  if (event.content) {
    return header + toMarkdownBlock(event.content);
  }
  return header;
}

module.exports = {
  ansiRegex,
  stripAnsi,
  toMarkdownBlock,
  formatEventMarkdown,
};

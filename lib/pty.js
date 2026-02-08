function normalizeText(text) {
  return text.replace(/\r?\n/g, "\n");
}

function makePasteSeq(text) {
  const normalized = normalizeText(text);
  return `\u001b[200~${normalized}\u001b[201~`;
}

module.exports = {
  normalizeText,
  makePasteSeq,
};

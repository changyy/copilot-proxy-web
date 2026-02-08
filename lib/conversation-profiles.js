function detectProfileFromChunk(chunk = "", state = null) {
  const text = String(chunk);
  const hasCopilotVersion = /GitHub Copilot v/i.test(text);
  const hasPromptMarker = text.includes("Type @ to mention files");

  if (state && typeof state === "object") {
    if (hasCopilotVersion) state.seenVersion = true;
    if (hasPromptMarker) state.seenPrompt = true;
    if (state.seenVersion && state.seenPrompt) return "copilot";
    return "";
  }

  if (hasCopilotVersion && hasPromptMarker) {
    return "copilot";
  }
  return "";
}

function filterConversationLines(lines, profile = "none") {
  if (profile !== "copilot") return lines;

  const isSeparatorLine = (value) => /^[─━\-]+$/.test(value.replace(/\s+/g, ""));
  const isThinkingLine = (value) =>
    /^[◐◑◒◓◎◉∙•●]\s+Thinking \(Esc to cancel/.test(value.trim());
  const isPromptOrFooterLine = (value) => {
    const t = value.trim();
    if (!t) return true;
    if (isSeparatorLine(t)) return true;
    if (t.startsWith("❯")) return true;
    if (t.includes("Type @ to mention files")) return true;
    if (t.includes("shift+tab cycle mode")) return true;
    if (t.includes("Remaining requests")) return true;
    if (/^[/~].*\[[^\]]+\]/.test(t)) return true;
    return false;
  };
  const stripPromptBlockFromBottom = (inputLines) => {
    if (!Array.isArray(inputLines) || inputLines.length < 4) return inputLines;
    const out = inputLines.slice();
    let n = -1;
    for (let i = out.length - 1; i >= 0; i -= 1) {
      const t = String(out[i] || "").trim();
      if (t.includes("shift+tab cycle mode")) {
        n = i;
        break;
      }
    }
    if (n < 2) return out;
    const sepBelowPrompt = String(out[n - 1] || "").trim();
    const promptLine = String(out[n - 2] || "").trim();
    if (!isSeparatorLine(sepBelowPrompt)) return out;
    if (!(promptLine.startsWith("❯") || promptLine.includes("Type @ to mention files"))) return out;
    let m = -1;
    for (let i = n - 3; i >= 0; i -= 1) {
      if (isSeparatorLine(String(out[i] || "").trim())) {
        m = i;
        break;
      }
    }
    if (m < 0 || m >= n - 1) return out;
    out.splice(m, (n - 1) - m + 1);
    return out;
  };

  const out = stripPromptBlockFromBottom(lines);
  const trimmed = out.map((line) => String(line || "").trim()).filter(Boolean);
  if (!trimmed.length) return out;
  const thinking = trimmed.filter((line) => isThinkingLine(line));
  const informative = trimmed.filter(
    (line) => !isThinkingLine(line) && !isPromptOrFooterLine(line)
  );
  if (thinking.length && informative.length === 0) {
    return [thinking[thinking.length - 1]];
  }
  return out;
}

module.exports = {
  detectProfileFromChunk,
  filterConversationLines,
};

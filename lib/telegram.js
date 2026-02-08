const https = require("node:https");
let HttpsProxyAgent;

function escapeMarkdownV2(text) {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}

function escapeMarkdownV2Code(text) {
  return text.replace(/[\\`]/g, "\\$&");
}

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

function formatTelegramMarkdownEvent(event, options = {}) {
  const maxChars = options.maxChars ?? 3500;
  const content = event.content ?? "";
  const chunks = sliceText(content, maxChars);
  const ts = event.ts || new Date().toISOString();
  const type = event.type || "event";
  const sessionId = event.sessionId ? String(event.sessionId) : "";

  return chunks.map((chunk, idx) => {
    const header = `*${escapeMarkdownV2(type)}*`;
    const meta = [
      `- ts: ${escapeMarkdownV2(ts)}`,
      ...(sessionId ? [`- session: ${escapeMarkdownV2(sessionId)}`] : []),
      ...(chunks.length > 1
        ? [`- part: ${escapeMarkdownV2(String(idx + 1))}/${escapeMarkdownV2(String(chunks.length))}`]
        : []),
    ];
    const body = "```\n" + escapeMarkdownV2Code(chunk) + "\n```";
    return `${header}\n${meta.join("\n")}\n${body}`;
  });
}

function getProxyAgent(proxyUrl) {
  if (!proxyUrl) return undefined;
  if (!HttpsProxyAgent) {
    // lazy require to avoid dependency when unused
    HttpsProxyAgent = require("https-proxy-agent");
  }
  return new HttpsProxyAgent(proxyUrl);
}

async function sendTelegramMessage({
  token,
  chatId,
  text,
  parseMode = "MarkdownV2",
  proxy,
  timeoutMs = 10000,
}) {
  const payload = JSON.stringify({
    chat_id: chatId,
    text,
    parse_mode: parseMode,
    disable_web_page_preview: true,
  });

  const options = {
    method: "POST",
    hostname: "api.telegram.org",
    path: `/bot${token}/sendMessage`,
    headers: {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(payload),
    },
    timeout: timeoutMs,
    agent: getProxyAgent(proxy),
  };

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ ok: true, status: res.statusCode });
          return;
        }
        reject(new Error(`telegram status ${res.statusCode}: ${data}`));
      });
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy(new Error("telegram timeout"));
    });
    req.write(payload);
    req.end();
  });
}

async function sendWithRetry(options, retry = 2, backoffMs = 1000, sendFn = sendTelegramMessage) {
  let attempt = 0;
  while (true) {
    try {
      return await sendFn(options);
    } catch (err) {
      attempt += 1;
      if (attempt > retry) throw err;
      await new Promise((resolve) => setTimeout(resolve, backoffMs * attempt));
    }
  }
}

module.exports = {
  escapeMarkdownV2,
  escapeMarkdownV2Code,
  formatTelegramMarkdownEvent,
  sendTelegramMessage,
  sendWithRetry,
};

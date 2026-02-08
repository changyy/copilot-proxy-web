function parseArgs(argv) {
  let logPath = "run.log";
  let webEnabled = false;
  let webPlain = false;
  let apiEnabled = false;
  let host = "127.0.0.1";
  let port = 3000;
  let apiPort = 3000;
  let useShell = false;
  let debugWs = false;
  let debugWsPath = "";
  let ptyCols = 80;
  let ptyRows = 24;
  let idleMs = 5000;
  let idleLogPath = "";
  let idleClean = true;
  let idleMarkdown = false;
  let idleMarkdownMaxChars = 0;
  let idleBufferMaxChars = null;
  let idleBurstMs = null;
  let idlePacketMaxBytes = null;
  let conversationContext = null;
  let conversationProfile = null;
  let authToken = null;
  let useXForwardedFor = false;
  let enforceAuthOnPublic = false;
  let tgToken = null;
  let tgChat = null;
  let tgProxy = null;
  let tgParseMode = null;
  let tgRetry = null;
  let tgBackoffMs = null;
  let tgTimeoutMs = null;
  let tgMaxChars = null;
  let cleaned = [];
  let noDefaultSession = false;
  let noStdin = false;
  let noStdout = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--log" && i + 1 < argv.length) {
      logPath = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--web") {
      webEnabled = true;
      apiEnabled = true;
      continue;
    }
    if (arg === "--api") {
      apiEnabled = true;
      continue;
    }
    if (arg === "--web-plain") {
      webPlain = true;
      continue;
    }
    if (arg === "--debug-ws") {
      debugWs = true;
      if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
        debugWsPath = argv[i + 1];
        i += 1;
      }
      continue;
    }
    if (arg === "--pty-cols" && i + 1 < argv.length) {
      ptyCols = Number(argv[i + 1]) || ptyCols;
      i += 1;
      continue;
    }
    if (arg === "--pty-rows" && i + 1 < argv.length) {
      ptyRows = Number(argv[i + 1]) || ptyRows;
      i += 1;
      continue;
    }
    if (arg === "--idle-ms" && i + 1 < argv.length) {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value)) idleMs = value;
      i += 1;
      continue;
    }
    if (arg === "--idle-seconds" && i + 1 < argv.length) {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value)) idleMs = Math.max(0, value * 1000);
      i += 1;
      continue;
    }
    if (arg === "--idle-log" && i + 1 < argv.length) {
      idleLogPath = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--idle-markdown") {
      idleMarkdown = true;
      continue;
    }
    if (arg === "--idle-markdown-max" && i + 1 < argv.length) {
      idleMarkdownMaxChars = Number(argv[i + 1]) || idleMarkdownMaxChars;
      i += 1;
      continue;
    }
    if (arg === "--idle-buffer-max" && i + 1 < argv.length) {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value)) idleBufferMaxChars = value;
      i += 1;
      continue;
    }
    if (arg === "--idle-burst-ms" && i + 1 < argv.length) {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value)) idleBurstMs = value;
      i += 1;
      continue;
    }
    if (arg === "--idle-packet-max" && i + 1 < argv.length) {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value)) idlePacketMaxBytes = value;
      i += 1;
      continue;
    }
    if (arg === "--conversation-context" && i + 1 < argv.length) {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value)) conversationContext = value;
      i += 1;
      continue;
    }
    if (arg === "--conversation-profile" && i + 1 < argv.length) {
      conversationProfile = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--tg-token" && i + 1 < argv.length) {
      tgToken = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--tg-chat" && i + 1 < argv.length) {
      tgChat = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--tg-proxy" && i + 1 < argv.length) {
      tgProxy = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--tg-parse-mode" && i + 1 < argv.length) {
      tgParseMode = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--tg-retry" && i + 1 < argv.length) {
      tgRetry = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (arg === "--tg-backoff-ms" && i + 1 < argv.length) {
      tgBackoffMs = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (arg === "--tg-timeout-ms" && i + 1 < argv.length) {
      tgTimeoutMs = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (arg === "--tg-max-chars" && i + 1 < argv.length) {
      tgMaxChars = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (arg === "--auth-token" && i + 1 < argv.length) {
      authToken = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--use-x-forwarded-for") {
      useXForwardedFor = true;
      continue;
    }
    if (arg === "--enforce-auth-on-public") {
      enforceAuthOnPublic = true;
      continue;
    }
    if (arg === "--idle-raw") {
      idleClean = false;
      continue;
    }
    if (arg === "--port" && i + 1 < argv.length) {
      port = Number(argv[i + 1]) || port;
      apiPort = port;
      i += 1;
      continue;
    }
    if (arg === "--host" && i + 1 < argv.length) {
      host = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg === "--api-port" && i + 1 < argv.length) {
      apiPort = Number(argv[i + 1]) || apiPort;
      i += 1;
      continue;
    }
    if (arg === "--shell") {
      useShell = true;
      continue;
    }
    if (arg === "--no-default-session") {
      noDefaultSession = true;
      continue;
    }
    if (arg === "--no-stdin") {
      noStdin = true;
      continue;
    }
    if (arg === "--no-stdout") {
      noStdout = true;
      continue;
    }
    cleaned.push(arg);
  }

  const sepIndex = cleaned.indexOf("--");
  const cmdArgs = sepIndex >= 0 ? cleaned.slice(sepIndex + 1) : cleaned;
  const [cmd, ...args] = cmdArgs.length > 0 ? cmdArgs : ["copilot"];

  return {
    logPath,
    webEnabled,
    webPlain,
    apiEnabled,
    host,
    port,
    apiPort,
    useShell,
    debugWs,
    debugWsPath,
    ptyCols,
    ptyRows,
    idleMs,
    idleLogPath,
    idleClean,
    idleMarkdown,
    idleMarkdownMaxChars,
    idleBufferMaxChars,
    idleBurstMs,
    idlePacketMaxBytes,
    conversationContext,
    conversationProfile,
    tgToken,
    tgChat,
    tgProxy,
    tgParseMode,
    tgRetry,
    tgBackoffMs,
    tgTimeoutMs,
    tgMaxChars,
    authToken,
    useXForwardedFor,
    enforceAuthOnPublic,
    noDefaultSession,
    noStdin,
    noStdout,
    cmd,
    args,
  };
}

module.exports = {
  parseArgs,
};

function normalizePath(value) {
  if (!value) return "/";
  const trimmed = value.trim();
  if (!trimmed) return "/";
  if (trimmed.startsWith("/")) return trimmed;
  return `/${trimmed}`;
}

function extractHostname(value) {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.includes("://")) {
    try {
      const url = new URL(trimmed);
      return url.hostname;
    } catch {
      return trimmed.replace(/^\s+|\s+$/g, "");
    }
  }
  return trimmed.replace(/^\s+|\s+$/g, "").replace(/\/+$/, "");
}

function resolveHostnameWithDomain(rawHostname, domain) {
  const hostname = extractHostname(rawHostname);
  const zone = extractHostname(domain);
  if (!zone) return { hostname, zone: "" };
  const lowerHost = hostname.toLowerCase();
  const lowerZone = zone.toLowerCase();
  if (!hostname) return { hostname: "", zone: lowerZone };
  if (lowerHost === lowerZone || lowerHost.endsWith(`.${lowerZone}`)) {
    return { hostname, zone: lowerZone };
  }
  if (hostname.includes(".")) {
    throw new Error(`Hostname '${hostname}' is outside --domain '${zone}'.`);
  }
  return { hostname: `${hostname}.${zone}`, zone: lowerZone };
}

function inferDomainFromHostname(rawHostname) {
  const hostname = extractHostname(rawHostname);
  if (!hostname) return "";
  if (hostname.includes(":")) return "";
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return "";
  const parts = hostname.split(".").filter(Boolean);
  if (parts.length < 2) return "";
  return parts.slice(-2).join(".");
}

function formatCheckLine(label, value) {
  const text = value ? String(value) : "missing";
  return `  ${label}: ${text}`;
}

function parseRouteCreatedRecord(stderrText) {
  if (!stderrText) return null;
  const match = stderrText.match(/Failed to create record\s+([^\s]+)\s+with err/i);
  if (!match) return null;
  return extractHostname(match[1]);
}

module.exports = {
  normalizePath,
  extractHostname,
  resolveHostnameWithDomain,
  inferDomainFromHostname,
  formatCheckLine,
  parseRouteCreatedRecord,
};

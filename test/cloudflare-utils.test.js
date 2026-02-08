const test = require("node:test");
const assert = require("node:assert/strict");

const {
  normalizePath,
  extractHostname,
  resolveHostnameWithDomain,
  inferDomainFromHostname,
  formatCheckLine,
  parseRouteCreatedRecord,
} = require("../lib/cloudflare-utils");

test("normalizePath normalizes empty and relative values", () => {
  assert.equal(normalizePath(""), "/");
  assert.equal(normalizePath("abc"), "/abc");
  assert.equal(normalizePath("/abc"), "/abc");
  assert.equal(normalizePath("  /abc  "), "/abc");
});

test("extractHostname supports plain and URL values", () => {
  assert.equal(extractHostname("proxy.example.com"), "proxy.example.com");
  assert.equal(extractHostname(" https://proxy.example.com/path "), "proxy.example.com");
  assert.equal(extractHostname("proxy.example.com///"), "proxy.example.com");
});

test("resolveHostnameWithDomain accepts in-zone and short hostname", () => {
  assert.deepEqual(resolveHostnameWithDomain("proxy.example.com", "example.com"), {
    hostname: "proxy.example.com",
    zone: "example.com",
  });
  assert.deepEqual(resolveHostnameWithDomain("office", "example.com"), {
    hostname: "office.example.com",
    zone: "example.com",
  });
});

test("resolveHostnameWithDomain rejects out-of-zone hostname", () => {
  assert.throws(
    () => resolveHostnameWithDomain("proxy.other.com", "example.com"),
    /outside --domain/
  );
});

test("inferDomainFromHostname infers effective zone from fqdn", () => {
  assert.equal(inferDomainFromHostname("a.b.c.d"), "c.d");
  assert.equal(inferDomainFromHostname("proxy.example.com"), "example.com");
  assert.equal(inferDomainFromHostname("localhost"), "");
  assert.equal(inferDomainFromHostname("127.0.0.1"), "");
});

test("formatCheckLine and parseRouteCreatedRecord keep expected output format", () => {
  assert.equal(formatCheckLine("hostname", "proxy.example.com"), "  hostname: proxy.example.com");
  assert.equal(formatCheckLine("token", ""), "  token: missing");
  assert.equal(
    parseRouteCreatedRecord("Failed to create record proxy.example.com with err code: 1003"),
    "proxy.example.com"
  );
  assert.equal(parseRouteCreatedRecord("random error"), null);
});

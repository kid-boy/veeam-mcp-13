import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { loadHttpConfig, loadVeeamBaseUrl } from "../src/config.js";
import { path } from "../src/types/index.js";

const TOKEN = "t".repeat(32);
const ALLOWED = "https://app.example";
const veeamRequests: string[] = [];
let veeam: http.Server;
let mcp: http.Server;
let base: string;

const listen = (s: http.Server) =>
  new Promise<number>((resolve) => s.listen(0, "127.0.0.1", () => resolve((s.address() as AddressInfo).port)));

before(async () => {
  veeam = http.createServer((req, res) => {
    veeamRequests.push(`${req.method} ${req.url}`);
    res.setHeader("content-type", "application/json");
    res.end(req.url!.includes("oauth2") ? '{"access_token":"x","expires_in":900}' : '{"ok":true}');
  });
  process.env.VEEAM_SERVER = "http://127.0.0.1";
  process.env.VEEAM_PORT = String(await listen(veeam));
  process.env.VEEAM_USERNAME = "user";
  process.env.VEEAM_PASSWORD = "placeholder";

  const { createHttpApp } = await import("../src/httpServer.js");
  mcp = http.createServer(createHttpApp({ authToken: TOKEN, allowedOrigins: [ALLOWED] }));
  base = `http://127.0.0.1:${await listen(mcp)}`;
});

after(() => {
  for (const s of [veeam, mcp]) {
    s.closeAllConnections();
    s.close();
  }
});

const callTool = (name: string, args: object, headers: Record<string, string> = {}) =>
  fetch(`${base}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${TOKEN}`,
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });

test("rejects missing or wrong tokens without contacting Veeam", async () => {
  veeamRequests.length = 0;
  for (const authorization of ["", "Bearer wrong", `Basic ${TOKEN}`, `Bearer ${TOKEN}x`]) {
    const res = await callTool("GetJob", { id: "1" }, { authorization });
    assert.equal(res.status, 401);
  }
  assert.deepEqual(veeamRequests, []);
});

test("accepts the correct token and calls Veeam", async () => {
  veeamRequests.length = 0;
  const res = await callTool("GetJob", { id: "abc-123" });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /ok/);
  assert.ok(veeamRequests.includes("GET /api/v1/jobs/abc-123"), veeamRequests.join());
});

test("rejects unlisted browser origins and answers preflight for listed ones", async () => {
  const evil = await callTool("GetJob", { id: "1" }, { origin: "https://evil.example" });
  assert.equal(evil.status, 403);
  assert.equal(evil.headers.get("access-control-allow-origin"), null);

  const preflight = await fetch(`${base}/mcp`, { method: "OPTIONS", headers: { origin: ALLOWED, "access-control-request-method": "POST" } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), ALLOWED);
});

test("tool arguments cannot escape their path segment", async () => {
  veeamRequests.length = 0;
  await (await callTool("GetJob", { id: "../credentials?x=" })).text();
  assert.ok(veeamRequests.includes("GET /api/v1/jobs/..%2Fcredentials%3Fx%3D"), veeamRequests.join());

  veeamRequests.length = 0;
  assert.match(await (await callTool("GetJob", { id: ".." })).text(), /"isError":true/);
  assert.deepEqual(veeamRequests, []);
});

test("path() encodes values", () => {
  assert.equal(path`/a/${"x y"}/b/${"%2e%2e"}`, "/a/x%20y/b/%252e%252e");
  for (const bad of ["", ".", "..", undefined]) assert.throws(() => path`/a/${bad}`);
});

test("GET is refused and malformed JSON does not leak a stack trace", async () => {
  const headers = { authorization: `Bearer ${TOKEN}`, "content-type": "application/json", accept: "application/json, text/event-stream" };
  assert.equal((await fetch(`${base}/mcp`, { headers })).status, 405);

  const res = await fetch(`${base}/mcp`, { method: "POST", headers, body: "{bad" });
  assert.equal(res.status, 400);
  assert.doesNotMatch(await res.text(), /node_modules|SyntaxError/);
});

test("HTTP config fails closed", () => {
  assert.throws(() => loadHttpConfig({}), /MCP_AUTH_TOKEN/);
  assert.throws(() => loadHttpConfig({ MCP_AUTH_TOKEN: "short" }), /MCP_AUTH_TOKEN/);
  assert.throws(() => loadHttpConfig({ MCP_AUTH_TOKEN: TOKEN, MCP_ALLOWED_ORIGINS: "*" }), /MCP_ALLOWED_ORIGINS/);
  assert.equal(loadHttpConfig({ MCP_AUTH_TOKEN: TOKEN }).host, "127.0.0.1");
});

test("Veeam URL must be https unless loopback", () => {
  assert.throws(() => loadVeeamBaseUrl({ VEEAM_SERVER: "http://vbr.example" }), /https/);
  assert.equal(loadVeeamBaseUrl({ VEEAM_SERVER: "https://vbr.example/" }), "https://vbr.example:9419");
});

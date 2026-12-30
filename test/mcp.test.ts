/** Runs the server the way MCP clients do: official client, both transports, both protocol eras. */
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { loadTransportMode } from "../src/config.js";
import type { ToolDefinition } from "../src/types/index.js";

const TOKEN = "t".repeat(32);
const requests: string[] = [];
let veeam: http.Server;
let mcp: http.Server;
let mcpUrl: URL;
let env: Record<string, string>;
let allTools: ToolDefinition[];

const listen = (s: http.Server) =>
  new Promise<number>((resolve) => s.listen(0, "127.0.0.1", () => resolve((s.address() as AddressInfo).port)));

before(async () => {
  veeam = http.createServer((req, res) => {
    if (!req.url!.includes("oauth2")) requests.push(`${req.method} ${req.url}`);
    res.setHeader("content-type", "application/json");
    res.end(req.url!.includes("oauth2") ? '{"access_token":"x","expires_in":900}' : '{"name":"mock-vbr"}');
  });
  env = {
    VEEAM_SERVER: "http://127.0.0.1",
    VEEAM_PORT: String(await listen(veeam)),
    VEEAM_USERNAME: "user",
    VEEAM_PASSWORD: "placeholder",
    MCP_TRANSPORT_MODE: "stdio",
  };
  Object.assign(process.env, env);
  const { createHttpApp } = await import("../src/httpServer.js");
  ({ allTools } = await import("../src/tools/index.js"));
  mcp = http.createServer(createHttpApp({ authToken: TOKEN, allowedOrigins: [] }));
  mcpUrl = new URL(`http://127.0.0.1:${await listen(mcp)}/mcp`);
});

after(() => {
  for (const s of [veeam, mcp]) {
    s.closeAllConnections();
    s.close();
  }
});

const transports = {
  // A foreign cwd, as with real clients.
  stdio: () =>
    new StdioClientTransport({
      command: process.execPath,
      args: ["--import", import.meta.resolve("tsx"), fileURLToPath(new URL("../src/index.ts", import.meta.url))],
      cwd: tmpdir(),
      env,
      stderr: "ignore",
    }),
  http: () => new StreamableHTTPClientTransport(mcpUrl, { requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } } }),
};

for (const [name, transport] of Object.entries(transports)) {
  for (const [mode, expected] of [["auto", "2026-07-28"], ["legacy", "2025-11-25"]] as const) {
    test(`${name}: a ${expected} client can list and call tools`, async () => {
      const client = new Client({ name: "test", version: "1" }, { versionNegotiation: { mode } });
      await client.connect(transport());
      try {
        assert.equal(client.getNegotiatedProtocolVersion(), expected);
        assert.equal(client.getServerVersion()?.name, "veeam-vbr-mcp");
        assert.match(client.getInstructions() ?? "", /Veeam/);

        const { tools } = await client.listTools();
        assert.deepEqual(tools.map((t) => t.name), allTools.map((t) => t.name));

        const ok = await client.callTool({ name: "GetServerInfo", arguments: {} });
        assert.match(JSON.stringify(ok.content), /mock-vbr/);

        requests.length = 0;
        // Bad input is a tool error the model can correct, and never reaches Veeam.
        for (const args of [{}, { id: 1 }, { id: "1", typo: true }]) {
          const bad = await client.callTool({ name: "DeleteJob", arguments: args });
          assert.equal(bad.isError, true, JSON.stringify(args));
        }
        assert.deepEqual(requests, []);
        await assert.rejects(client.callTool({ name: "NoSuchTool", arguments: {} }));
      } finally {
        await client.close();
      }
    });
  }
}

test("tool names are unique and valid, and annotations match the HTTP method sent", async () => {
  const { annotationsFor, titleFor } = await import("../src/tools/annotations.js");
  // Veeam uses POST for these queries.
  const readOnlyPosts = new Set([
    "BrowseCloudEntity", "BrowseCloudEntityVirtualMachines", "BrowseCloudVaultEntity", "GetAllInventoryHosts",
    "GetAllInventoryPGs", "GetConnectionCertificate", "GetEntraIdTenantRestoreDeviceCodeState", "GetInventoryForPG",
    "GetInventoryObjects", "ResolveCloudDirectorHosts", "ResolveHyperVHosts", "VerifyEncryptionPassword",
  ]);
  assert.equal(new Set(allTools.map((t) => t.name)).size, allTools.length);

  for (const tool of allTools) {
    assert.match(tool.name, /^[A-Za-z0-9_.-]{1,128}$/);
    assert.ok(titleFor(tool.name).length > 0);

    const args = Object.fromEntries(
      (tool.inputSchema.required ?? []).map((key) => [key, key === "body" ? {} : "x"])
    );
    requests.length = 0;
    const result = await tool.handler(args);
    assert.ok(!result.isError, `${tool.name}: ${result.content[0].text}`);
    assert.ok(requests.length <= 1, tool.name);

    const method = requests[0]?.split(" ")[0];
    const a = annotationsFor(tool.name);
    if (a.readOnlyHint) assert.ok(!method || method === "GET" || readOnlyPosts.has(tool.name), `${tool.name} sends ${method}`);
    if (method === "DELETE" || method === "PUT") assert.equal(a.destructiveHint, true, tool.name);
    if (!a.readOnlyHint) assert.equal(a.idempotentHint, method === "DELETE" || method === "PUT", tool.name);
  }
});

test("transport mode defaults to stdio and rejects unknown values", () => {
  assert.equal(loadTransportMode({}), "stdio");
  assert.equal(loadTransportMode({ MCP_TRANSPORT_MODE: "Streamable-HTTP" }), "streamable-http");
  assert.throws(() => loadTransportMode({ MCP_TRANSPORT_MODE: "sse" }), /MCP_TRANSPORT_MODE/);
});

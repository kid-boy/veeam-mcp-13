/**
 * Entry point: Veeam VBR MCP Server
 *
 * Supports two transport modes:
 *   1. stdio            - for Claude Desktop / Cursor (default)
 *   2. streamable-http  - for Dify, cloud AI agents (replaces deprecated SSE mode)
 *
 * The "streamable-http" mode implements the MCP 2025-03-26 Streamable HTTP spec,
 * which is the current standard required by Dify and modern MCP clients.
 *
 * Environment variables:
 *   MCP_TRANSPORT_MODE  = "stdio" (default) | "streamable-http"
 *   MCP_HTTP_PORT       = HTTP listen port (default: 3000)
 *   MCP_HTTP_HOST       = HTTP bind address (default: 127.0.0.1)
 *   MCP_AUTH_TOKEN      = bearer token, required in streamable-http mode (32+ chars)
 *   MCP_ALLOWED_ORIGINS = comma-separated browser origins (default: none)
 *   VEEAM_SERVER        = https://<hostname | IP>
 *   VEEAM_PORT          = 9419
 *   VEEAM_USERNAME      = admin username
 *   VEEAM_PASSWORD      = admin password
 *   VEEAM_CA_CERT       = path to a PEM file to trust (for self-signed certificates)
 *   VEEAM_TLS_INSECURE  = "true" disables certificate checks for Veeam only (lab use)
 */

import { loadHttpConfig } from "./config.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createHttpApp } from "./httpServer.js";
import { createMcpServer } from "./server.js";
import { getVeeamClient } from "./veeamClient.js";

const MODE = (process.env.MCP_TRANSPORT_MODE ?? "stdio").toLowerCase();

// ─────────────────────────────────────────────
// stdio mode
// ─────────────────────────────────────────────
async function startStdio(): Promise<void> {
  console.error("[MCP] Starting in stdio mode...");
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[MCP] stdio ready.");
}

// ─────────────────────────────────────────────
// Streamable HTTP mode (MCP 2025-03-26 spec)
// ─────────────────────────────────────────────
async function startStreamableHTTP(): Promise<void> {
  const config = loadHttpConfig();
  const app = createHttpApp(config);

  const httpServer = app.listen(config.port, config.host, () => {
    console.error(`[MCP] Streamable HTTP server listening on http://${config.host}:${config.port}`);
    console.error(`[MCP]   MCP endpoint : /mcp (Authorization: Bearer <MCP_AUTH_TOKEN>)`);
    console.error(`[MCP]   Health       : /health`);
  });
  httpServer.on("error", (error) => {
    console.error("[MCP] HTTP server error:", error.message);
    process.exit(1);
  });
}

// ─────────────────────────────────────────────
// Entry point
// ─────────────────────────────────────────────
(async () => {
  try {
    getVeeamClient(); // Fail at startup on an insecure or invalid Veeam configuration
    if (MODE === "stdio") {
      await startStdio();
    } else {
      await startStreamableHTTP();
    }
  } catch (error) {
    console.error("[MCP] Fatal startup error:", error);
    process.exit(1);
  }
})();

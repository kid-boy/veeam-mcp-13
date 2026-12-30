#!/usr/bin/env node
/**
 * Entry point: Veeam VBR MCP Server
 *
 * Supports both standard MCP transports:
 *   1. stdio            - the client starts this process (default)
 *   2. streamable-http  - standalone server for remote clients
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

import { loadHttpConfig, loadTransportMode } from "./config.js";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createHttpApp } from "./httpServer.js";
import { createMcpServer } from "./server.js";
import { getVeeamClient } from "./veeamClient.js";

// ─────────────────────────────────────────────
// stdio mode
// ─────────────────────────────────────────────
function startStdio(): void {
  serveStdio(createMcpServer, {
    onerror: (error) => console.error("[MCP] stdio error:", error.message),
  });
  console.error("[MCP] stdio ready.");
}

// ─────────────────────────────────────────────
// Streamable HTTP mode
// ─────────────────────────────────────────────
function startStreamableHTTP(): void {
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
try {
  const mode = loadTransportMode();
  getVeeamClient(); // Fail at startup on an insecure or invalid Veeam configuration
  if (mode === "stdio") {
    startStdio();
  } else {
    startStreamableHTTP();
  }
} catch (error) {
  console.error("[MCP] Fatal startup error:", error instanceof Error ? error.message : error);
  process.exit(1);
}

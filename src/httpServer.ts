/**
 * Streamable HTTP transport, stateless.
 *
 * Serves MCP 2026-07-28 and, from the same endpoint, clients that still use the
 * 2025 revisions (initialize handshake).
 *
 * Every tool runs with the Veeam account from the environment, so anyone who can
 * call /mcp has that account's rights. All requests must carry the bearer token.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import express, { Express, NextFunction, Request, Response } from "express";
import cors from "cors";
import type { HttpConfig } from "./config.js";
import { createMcpServer } from "./server.js";

const sha256 = (value: string) => createHash("sha256").update(value).digest();

function rpcError(res: Response, status: number, code: number, message: string): void {
  res.status(status).json({ jsonrpc: "2.0", error: { code, message }, id: null });
}

export function createHttpApp(config: Pick<HttpConfig, "authToken" | "allowedOrigins">): Express {
  const app = express();
  app.disable("x-powered-by");

  // ── Health check (unauthenticated, so it reveals nothing about the server) ──
  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  // Browsers always send Origin on cross-site POSTs. Server-side clients
  // do not, so a missing header is fine and an unlisted one is rejected.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin !== undefined && !config.allowedOrigins.includes(origin)) {
      rpcError(res, 403, -32000, "Origin not allowed.");
      return;
    }
    next();
  });

  app.use(cors({
    origin: config.allowedOrigins,
    methods: ["POST", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "Mcp-Protocol-Version", "Mcp-Method", "Mcp-Name"],
  }));

  // Authenticate before parsing the body.
  const expected = sha256(config.authToken);
  app.use("/mcp", (req: Request, res: Response, next: NextFunction) => {
    const token = /^Bearer +(\S+)$/i.exec(req.headers.authorization ?? "")?.[1];
    // Hashing gives equal-length buffers, which timingSafeEqual requires.
    if (!token || !timingSafeEqual(sha256(token), expected)) {
      res.setHeader("WWW-Authenticate", "Bearer");
      rpcError(res, 401, -32001, "Unauthorized.");
      return;
    }
    next();
  });

  // Every request gets its own server instance, so any number of clients can connect.
  // GET and DELETE belong to sessions, which this server does not have: answered with 405.
  const handler = createMcpHandler(createMcpServer, {
    onerror: (error) => console.error("[MCP] Request error:", error.message),
  });
  const nodeHandler = toNodeHandler(handler);
  app.all("/mcp", (req: Request, res: Response) => nodeHandler(req, res));

  // ── 404 fallback ──
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Not found. MCP endpoint is /mcp (POST)" });
  });

  // Express' default handler returns stack traces unless NODE_ENV=production.
  app.use((error: any, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    console.error("[MCP] Request failed:", error?.message ?? error);
    rpcError(res, 500, -32603, "Internal server error.");
  });

  return app;
}

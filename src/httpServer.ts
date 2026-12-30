/**
 * Streamable HTTP transport (MCP 2025-03-26), stateless.
 *
 * Every tool runs with the Veeam account from the environment, so anyone who can
 * call /mcp has that account's rights. All requests must carry the bearer token.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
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

  // Browsers always send Origin on cross-site POSTs. Server-side clients such as
  // Dify do not, so a missing header is fine and an unlisted one is rejected.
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
    allowedHeaders: ["Authorization", "Content-Type", "mcp-session-id", "Last-Event-ID", "mcp-protocol-version"],
    exposedHeaders: ["mcp-session-id", "mcp-protocol-version"],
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

  // Stateless: every request gets its own transport + server, so several clients
  // can connect without "Server already initialized" errors.
  app.post("/mcp", express.json(), async (req: Request, res: Response) => {
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    const server = createMcpServer();
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  // There is no session to stream from or delete. Accepting GET would leave an
  // idle SSE connection open for every caller.
  app.all("/mcp", (_req: Request, res: Response) => {
    res.setHeader("Allow", "POST");
    rpcError(res, 405, -32000, "Method not allowed.");
  });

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
    const status = error?.status >= 400 && error?.status < 500 ? error.status : 500;
    if (status === 500) console.error("[MCP] Request failed:", error?.message ?? error);
    rpcError(res, status, status === 500 ? -32603 : -32700, status === 500 ? "Internal server error." : "Invalid request body.");
  });

  return app;
}

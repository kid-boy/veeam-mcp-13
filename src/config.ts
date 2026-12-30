/**
 * Loads .env and validates the security-relevant settings.
 * Import this module before anything that reads process.env.
 */
import { fileURLToPath } from "node:url";
import * as dotenv from "dotenv";

// quiet: dotenv 17 logs to stdout by default, which corrupts the stdio JSON-RPC stream.
// The path is fixed to this project's root: MCP clients start the server from any
// directory, and a .env found there must not change where Veeam credentials go.
dotenv.config({ quiet: true, path: fileURLToPath(new URL("../.env", import.meta.url)) });

export type TransportMode = "stdio" | "streamable-http";

export function loadTransportMode(env: NodeJS.ProcessEnv = process.env): TransportMode {
  const mode = env.MCP_TRANSPORT_MODE?.trim().toLowerCase() || "stdio";
  if (mode !== "stdio" && mode !== "streamable-http") {
    throw new Error(`MCP_TRANSPORT_MODE must be "stdio" or "streamable-http", got "${mode}".`);
  }
  return mode;
}

export const MIN_AUTH_TOKEN_LENGTH = 32;

export interface HttpConfig {
  host: string;
  port: number;
  authToken: string;
  allowedOrigins: string[];
}

export function loadHttpConfig(env: NodeJS.ProcessEnv = process.env): HttpConfig {
  const authToken = (env.MCP_AUTH_TOKEN ?? "").trim();
  if (authToken.length < MIN_AUTH_TOKEN_LENGTH) {
    throw new Error(
      `MCP_AUTH_TOKEN must be set to at least ${MIN_AUTH_TOKEN_LENGTH} characters in streamable-http mode. ` +
        `Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
    );
  }

  const allowedOrigins = (env.MCP_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (allowedOrigins.includes("*")) {
    throw new Error("MCP_ALLOWED_ORIGINS must list explicit origins; '*' is not allowed.");
  }

  return {
    host: env.MCP_HTTP_HOST?.trim() || "127.0.0.1",
    port: parseInt(env.MCP_HTTP_PORT ?? "3000", 10),
    authToken,
    allowedOrigins,
  };
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Returns "scheme://host:port", refusing to send credentials over plain HTTP. */
export function loadVeeamBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const server = (env.VEEAM_SERVER ?? "https://localhost").replace(/\/$/, "");
  const url = new URL(server);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname))) {
    throw new Error("VEEAM_SERVER must use https:// so that credentials are not sent in clear text.");
  }
  return `${server}:${env.VEEAM_PORT ?? "9419"}`;
}

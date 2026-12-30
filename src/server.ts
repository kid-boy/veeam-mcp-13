/**
 * MCP Server setup - registers all tools and creates the server instance.
 */
import { readFileSync } from "node:fs";
import { fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { annotationsFor, titleFor } from "./tools/annotations.js";
import { allTools } from "./tools/index.js";

// Same relative location from src/ (dev) and build/ (production).
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };

const INSTRUCTIONS = `Tools for one Veeam Backup & Replication v13 server, mapped one-to-one to its REST API.
- Most tools need an object ID. Find it first with the matching list tool (GetAllJobs, GetAllRepositories, GetAllSessions, ...).
- List tools accept skip and limit. Pass a small limit and page instead of fetching everything.
- Start, restore and rescan tools return a session right away. Check the outcome with GetSession; a started session is not a finished one.
- Before an Update tool, read the object with its Get tool and send the whole modified object as body.
- Confirm with the user before any tool that is not read-only, and above all before delete, failover, restore and credential tools.`;

// Schemas are compiled once: in HTTP mode a new server instance is built for every request.
const registrations = allTools.map((tool) => ({
  name: tool.name,
  config: {
    title: titleFor(tool.name),
    description: tool.description,
    inputSchema: fromJsonSchema<Record<string, unknown>>({ ...tool.inputSchema, additionalProperties: false }),
    annotations: annotationsFor(tool.name),
  },
  handler: tool.handler,
}));

export function createMcpServer(): McpServer {
  const server = new McpServer(
    { name: "veeam-vbr-mcp", title: "Veeam Backup & Replication v13", version },
    {
      instructions: INSTRUCTIONS,
      // The tool list only changes when the server is upgraded.
      cacheHints: { "tools/list": { ttlMs: 300_000, cacheScope: "private" } },
    }
  );
  for (const { name, config, handler } of registrations) {
    server.registerTool(name, config, (args) => handler(args));
  }
  return server;
}

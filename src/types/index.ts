/**
 * Shared TypeScript types for Veeam MCP Server
 */

export interface VeeamClientConfig {
  serverUrl: string;
  username: string;
  password: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties?: Record<string, object>; required?: string[] };
  handler: (args: Record<string, unknown>) => Promise<ToolResult>;
}

export type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

export type ToolHandler = (args: Record<string, unknown>) => Promise<ToolResult>;

/** Helper: wrap any data as a successful tool result */
export function ok(data: unknown): ToolResult {
  return {
    content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
  };
}

/** Helper: wrap an error message as a failed tool result */
export function err(message: string): ToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

/** Helper: convert axios/unknown errors to a human-readable message */
export function toErrMsg(e: unknown): string {
  if (e instanceof Error) {
    const ax = e as any;
    const status = ax.response?.status;
    const detail = ax.response?.data?.message ?? ax.response?.data ?? ax.message;
    const msg = typeof detail === "string" ? detail : JSON.stringify(detail);
    return status ? `[HTTP ${status}] ${msg}` : msg;
  }
  return String(e);
}

/**
 * Tagged template that builds a REST path from untrusted tool arguments.
 *
 * Every interpolated value is confined to a single path segment. Without this,
 * an ID such as "../credentials?x=" is normalised by the URL parser and reaches
 * a different API endpoint than the one the tool is meant to call.
 */
export function path(strings: TemplateStringsArray, ...values: unknown[]): string {
  return strings.reduce((acc, part, i) => {
    if (i === 0) return part;
    const segment = String(values[i - 1] ?? "");
    // encodeURIComponent leaves dots alone, so "." and ".." need an explicit check.
    // URL parsers also treat "%2e" as a dot, but the "%" is itself encoded below.
    if (segment === "" || segment === "." || segment === "..") {
      throw new Error("Invalid path parameter: value must not be empty, '.' or '..'.");
    }
    return acc + encodeURIComponent(segment) + part;
  }, "");
}

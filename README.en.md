# Veeam VBR v13 MCP Server

[한국어](README.md) | **English** | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

![Veeam](https://img.shields.io/badge/Veeam-VBR_v13-00B336?style=for-the-badge&logo=veeam)
![MCP](https://img.shields.io/badge/MCP-2026--07--28-blue?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs)

A standard [MCP](https://modelcontextprotocol.io) server that lets AI clients such as Claude, Codex and Antigravity query and control Veeam Backup & Replication v13. It exposes the official Veeam REST API (1.3-rev1) as 328 tools.

- **Standards-based**: built on the official TypeScript SDK v2. Serves MCP 2026-07-28 as well as clients on the 2025 revisions
- **Two transports**: `stdio` (default, same PC) and Streamable HTTP (remote access)
- **Safety hints**: every tool is marked as read-only or destructive, so clients can decide when to ask for approval
- **Automatic Veeam sign-in**: obtains and renews OAuth2 tokens, and signs in again on a 401 response

## Requirements

- Node.js 20+
- Veeam Backup & Replication v13 (the PC running this server must reach the REST API on port `9419/TCP`)

## Installation

```bash
git clone https://github.com/kid-boy/veeam-mcp-13.git
cd veeam-mcp-13
npm ci
npm run build
cp .env.example .env    # Windows: copy .env.example .env
```

Enter your Veeam connection details in `.env` in the project folder. Keeping them only in this file means no client configuration has to contain the password.

```env
VEEAM_SERVER=https://vbr.example.com
VEEAM_USERNAME=<account>
VEEAM_PASSWORD=<password>
VEEAM_CA_CERT=/path/to/veeam-ca.pem
```

> `VEEAM_CA_CERT` is needed when VBR uses a self-signed certificate. `VEEAM_SERVER` must match a name in the certificate. Delete the line if you use a publicly trusted certificate.

## Connect your AI client

These steps use `stdio`, where the client starts the server itself. Replace `/path/to/veeam-mcp-13` with the **absolute path** of your installation (Windows example: `C:\veeam-mcp-13\build\index.js`).

Passing `MCP_TRANSPORT_MODE=stdio` makes the server use stdio even if `.env` is set to HTTP mode.

### Claude Code

```bash
claude mcp add --scope user --env MCP_TRANSPORT_MODE=stdio --transport stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

Check the connection with `claude mcp list`, or `/mcp` inside Claude Code. ([Official docs](https://code.claude.com/docs/en/mcp))

### Claude Desktop

Open the configuration file with **Settings > Developer > Edit Config** and add the following.

- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "veeam-vbr": {
      "command": "node",
      "args": ["C:\\veeam-mcp-13\\build\\index.js"],
      "env": { "MCP_TRANSPORT_MODE": "stdio" }
    }
  }
}
```

Save the file, then quit Claude Desktop completely and start it again. ([Official docs](https://modelcontextprotocol.io/docs/2025-11-25/develop/connect-local-servers))

### Codex

```bash
codex mcp add veeam-vbr --env MCP_TRANSPORT_MODE=stdio -- node /path/to/veeam-mcp-13/build/index.js
```

Or edit `~/.codex/config.toml` directly.

```toml
[mcp_servers.veeam-vbr]
command = "node"
args = ["/path/to/veeam-mcp-13/build/index.js"]
default_tools_approval_mode = "writes"
# enabled_tools = ["GetAllJobs", "GetAllJobsStates", "GetAllRepositoriesStates"]

[mcp_servers.veeam-vbr.env]
MCP_TRANSPORT_MODE = "stdio"
```

`default_tools_approval_mode = "writes"` asks for approval before any tool that is not read-only. Use `enabled_tools` to expose only the tools you need. Check with `codex mcp list`, or `/mcp` inside Codex. ([Official docs](https://developers.openai.com/codex/mcp))

### Google Antigravity (`agy`)

```bash
agy mcp add -e MCP_TRANSPORT_MODE=stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

Or edit `~/.gemini/config/mcp_config.json` (all projects) or `<workspace>/.agents/mcp_config.json` (that workspace only).

```json
{
  "mcpServers": {
    "veeam-vbr": {
      "command": "node",
      "args": ["/path/to/veeam-mcp-13/build/index.js"],
      "env": { "MCP_TRANSPORT_MODE": "stdio" }
    }
  }
}
```

Check with `agy mcp list`, or `/mcp` inside the CLI. Set `enabledTools` to use only the tools you need. ([Official docs](https://antigravity.google/docs/cli/mcp))

### Other clients

For clients that use the `mcpServers` format, such as Cursor, put the Claude Desktop JSON above in their configuration file (`.cursor/mcp.json` for Cursor).

## Remote access (Streamable HTTP)

Use this only when several PCs share one server. Set `.env` as follows and start the server.

```env
MCP_TRANSPORT_MODE=streamable-http
MCP_HTTP_HOST=127.0.0.1
MCP_HTTP_PORT=3000
MCP_AUTH_TOKEN=<random string of 32+ characters>
```

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # generate a token
npm start
curl http://127.0.0.1:3000/health                                          # {"status":"ok"}
```

To accept connections from other PCs, set `MCP_HTTP_HOST` to the server's IP address, restrict client IPs with a firewall, and put a TLS reverse proxy in front. The server itself speaks plain HTTP. The endpoint is `POST /mcp`.

| Client | How to register |
|---|---|
| Claude Code | `claude mcp add --scope user --transport http veeam-vbr https://mcp.example.com/mcp --header "Authorization: Bearer <token>"` |
| Codex | `codex mcp add veeam-vbr --url https://mcp.example.com/mcp --bearer-token-env-var VEEAM_MCP_TOKEN` |
| Antigravity | `agy mcp add --type http -H "Authorization: Bearer <token>" veeam-vbr https://mcp.example.com/mcp` |
| Claude Desktop | Use `stdio` as described above. A remote connector would need the **Request headers** feature for fixed tokens (beta, limited to some organizations). |

Codex reads the token from the `VEEAM_MCP_TOKEN` environment variable of the shell it runs in.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `VEEAM_SERVER` | `https://localhost` | Veeam server address. Must use `https://` |
| `VEEAM_PORT` | `9419` | REST API port |
| `VEEAM_USERNAME`, `VEEAM_PASSWORD` | - | Required. Veeam account |
| `VEEAM_CA_CERT` | - | Path to a certificate (PEM) to trust, for self-signed certificates |
| `VEEAM_TLS_INSECURE` | `false` | `true` skips certificate verification for the Veeam connection. Lab use only |
| `MCP_TRANSPORT_MODE` | `stdio` | `stdio` or `streamable-http`. The server does not start with any other value |
| `MCP_HTTP_HOST`, `MCP_HTTP_PORT` | `127.0.0.1`, `3000` | Bind address and port in HTTP mode |
| `MCP_AUTH_TOKEN` | - | Required in HTTP mode. Bearer token of 32+ characters |
| `MCP_ALLOWED_ORIGINS` | - | Browser origins allowed in HTTP mode (comma-separated, `*` not accepted) |

## Security

- Every tool runs with the rights of the `VEEAM_USERNAME` account. Use a dedicated account with only the roles you need instead of an administrator.
- Tools that delete, fail over, restore and change credentials are included. Do not turn on automatic approval for write tools in your client.
- Safety hints inform the client and do not block anything. Enforce real limits through the Veeam account's permissions.
- Do not commit `.env` or tokens to a repository or paste them into a chat.

## Tools (328)

| Module | Description | Tools |
|---|---|---|
| `service` | Server time, certificate, server information, services | 5 |
| `license` | License installation and renewal, socket, instance and capacity management | 16 |
| `credentials` | Standard and cloud (AWS, Azure, GCP) credentials | 23 |
| `encryption` | Encryption passwords, KMS servers | 13 |
| `generalOptions` | Email and notifications, traffic rules, configuration backup, deployment | 22 |
| `security` | Security analyzer, malware detection, users and roles, global exclusions | 35 |
| `inventory` | VMware and Hyper-V inventory, cloud and Entra ID browsing | 23 |
| `infrastructure` | Managed servers, repositories, SOBR, proxies, mount servers, WAN accelerators | 46 |
| `jobs` | Backup, replication and copy jobs, including start, stop and retry | 15 |
| `backups` | Backups, backup objects, restore points | 17 |
| `sessions` | Sessions and task sessions, logs, stop | 8 |
| `restore` | Instant recovery, VM restore, file-level restore, Entra ID restore | 46 |
| `operations` | Failover and failback, replicas, agents, automation import and export | 59 |

The full list can take up a large part of the model's context. Use your client's tool filter (`enabled_tools` in Codex, `enabledTools` in Antigravity) to enable only the tools you need.

## Example prompts

- "Did any backup jobs fail in the last 24 hours?"
- "Show the free space of each repository in a table"
- "Find the latest restore point of the VM WebServer01"
- "Run the DailyBackup job now and check the result"

## Upgrading from an earlier version

- Node.js 20 or later is required. Back up `.env`, run `git pull`, `npm ci` and `npm run build`, then restart the client or server. MCP connections drop briefly during the restart.
- `.env` is read only from the project folder, wherever the server is started. Move it there if you keep it elsewhere.
- The server does not start if `MCP_TRANSPORT_MODE` is anything other than `stdio` or `streamable-http`. Undefined tool arguments are rejected with an error.
- Rollback: run `git checkout 53aad59`, then `npm ci` and `npm run build` again.

## Development

```bash
npm run dev                                              # run without building
npm test                                                 # tests (against a mock Veeam server)
npx @modelcontextprotocol/inspector node build/index.js  # browse the tools in MCP Inspector
```

## License

[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0.txt)

> Veeam® and Veeam Backup & Replication are trademarks of Veeam Software. This project is not affiliated with or endorsed by Veeam.

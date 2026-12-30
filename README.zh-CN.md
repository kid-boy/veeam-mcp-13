# Veeam VBR v13 MCP Server

[한국어](README.md) | [English](README.en.md) | **简体中文** | [日本語](README.ja.md)

![Veeam](https://img.shields.io/badge/Veeam-VBR_v13-00B336?style=for-the-badge&logo=veeam)
![MCP](https://img.shields.io/badge/MCP-2026--07--28-blue?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs)

这是一个标准的 [MCP](https://modelcontextprotocol.io) 服务器，可让 Claude、Codex、Antigravity 等 AI 客户端查询和控制 Veeam Backup & Replication v13。它将 Veeam 官方 REST API（1.3-rev1）封装为 328 个工具。

- **符合标准**：基于官方 TypeScript SDK v2，同时支持 MCP 2026-07-28 以及仍使用 2025 年版规范的客户端
- **两种传输方式**：`stdio`（默认，在同一台电脑上使用）和 Streamable HTTP（远程访问）
- **安全提示**：每个工具都标明是否只读、是否具有破坏性，便于客户端判断何时需要用户批准
- **自动处理 Veeam 认证**：自动获取和更新 OAuth2 令牌，收到 401 响应时重新认证

## 系统要求

- Node.js 20+
- Veeam Backup & Replication v13 (运行本服务器的电脑必须能够访问 REST API 端口 `9419/TCP`)

## 安装

```bash
git clone https://github.com/kid-boy/veeam-mcp-13.git
cd veeam-mcp-13
npm ci
npm run build
cp .env.example .env    # Windows: copy .env.example .env
```

在项目文件夹的 `.env` 中填写 Veeam 连接信息。只在此文件中保存连接信息，就无需在各客户端配置中写入密码。

```env
VEEAM_SERVER=https://vbr.example.com
VEEAM_USERNAME=<账户>
VEEAM_PASSWORD=<密码>
VEEAM_CA_CERT=/path/to/veeam-ca.pem
```

> 当 VBR 使用自签名证书时需要设置 `VEEAM_CA_CERT`。`VEEAM_SERVER` 必须与证书中的名称一致。如果使用公共受信任的证书，请删除此行。

## 连接 AI 客户端

以下步骤使用 `stdio` 方式，由客户端直接启动服务器。请将 `/path/to/veeam-mcp-13` 替换为实际安装文件夹的**绝对路径**（Windows 示例：`C:\veeam-mcp-13\build\index.js`）。

指定 `MCP_TRANSPORT_MODE=stdio` 后，即使 `.env` 设置为 HTTP 模式，服务器也会以 stdio 方式运行。

### Claude Code

```bash
claude mcp add --scope user --env MCP_TRANSPORT_MODE=stdio --transport stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

使用 `claude mcp list` 或在 Claude Code 中输入 `/mcp` 检查连接状态。 ([官方文档](https://code.claude.com/docs/en/mcp))

### Claude Desktop

通过 **Settings > Developer > Edit Config** 打开配置文件，添加以下内容。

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

保存后，请完全退出 Claude Desktop 并重新启动。 ([官方文档](https://modelcontextprotocol.io/docs/2025-11-25/develop/connect-local-servers))

### Codex

```bash
codex mcp add veeam-vbr --env MCP_TRANSPORT_MODE=stdio -- node /path/to/veeam-mcp-13/build/index.js
```

也可以直接编辑 `~/.codex/config.toml`。

```toml
[mcp_servers.veeam-vbr]
command = "node"
args = ["/path/to/veeam-mcp-13/build/index.js"]
default_tools_approval_mode = "writes"
# enabled_tools = ["GetAllJobs", "GetAllJobsStates", "GetAllRepositoriesStates"]

[mcp_servers.veeam-vbr.env]
MCP_TRANSPORT_MODE = "stdio"
```

`default_tools_approval_mode = "writes"` 会在运行非只读工具前请求批准。可通过 `enabled_tools` 只开放所需的工具。使用 `codex mcp list` 或在 Codex 中输入 `/mcp` 进行检查。 ([官方文档](https://developers.openai.com/codex/mcp))

### Google Antigravity (`agy`)

```bash
agy mcp add -e MCP_TRANSPORT_MODE=stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

也可以直接编辑 `~/.gemini/config/mcp_config.json`（所有项目）或 `<workspace>/.agents/mcp_config.json`（仅该工作区）。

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

使用 `agy mcp list` 或在 CLI 中输入 `/mcp` 进行检查。如只需部分工具，请设置 `enabledTools`。 ([官方文档](https://antigravity.google/docs/cli/mcp))

### 其他客户端

对于 Cursor 等使用 `mcpServers` 格式的客户端，请将上面 Claude Desktop 的 JSON 写入其配置文件（Cursor 为 `.cursor/mcp.json`）。

## 远程访问（Streamable HTTP）

仅在多台电脑共用一个服务器时使用。请按如下方式设置 `.env` 并启动服务器。

```env
MCP_TRANSPORT_MODE=streamable-http
MCP_HTTP_HOST=127.0.0.1
MCP_HTTP_PORT=3000
MCP_AUTH_TOKEN=<32 个字符以上的随机字符串>
```

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # 生成令牌
npm start
curl http://127.0.0.1:3000/health                                          # {"status":"ok"}
```

如需从其他电脑访问，请将 `MCP_HTTP_HOST` 设置为服务器 IP，用防火墙限制来源 IP，并在前端部署 TLS 反向代理。服务器本身使用明文 HTTP。端点为 `POST /mcp`。

| 客户端 | 注册方法 |
|---|---|
| Claude Code | `claude mcp add --scope user --transport http veeam-vbr https://mcp.example.com/mcp --header "Authorization: Bearer <token>"` |
| Codex | `codex mcp add veeam-vbr --url https://mcp.example.com/mcp --bearer-token-env-var VEEAM_MCP_TOKEN` |
| Antigravity | `agy mcp add --type http -H "Authorization: Bearer <token>" veeam-vbr https://mcp.example.com/mcp` |
| Claude Desktop | 建议使用上述 `stdio` 方式。远程连接器需要支持固定令牌的 **Request headers** 功能（测试版，仅向部分组织提供）。 |

Codex 从其运行环境的 `VEEAM_MCP_TOKEN` 环境变量中读取令牌。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VEEAM_SERVER` | `https://localhost` | Veeam 服务器地址，必须使用 `https://` |
| `VEEAM_PORT` | `9419` | REST API 端口 |
| `VEEAM_USERNAME`, `VEEAM_PASSWORD` | - | 必填。Veeam 登录账户 |
| `VEEAM_CA_CERT` | - | 要信任的证书（PEM）路径，用于自签名证书 |
| `VEEAM_TLS_INSECURE` | `false` | 设为 `true` 时跳过 Veeam 连接的证书验证，仅限测试环境 |
| `MCP_TRANSPORT_MODE` | `stdio` | `stdio` 或 `streamable-http`。使用其他值时服务器不会启动 |
| `MCP_HTTP_HOST`, `MCP_HTTP_PORT` | `127.0.0.1`, `3000` | HTTP 模式的绑定地址和端口 |
| `MCP_AUTH_TOKEN` | - | HTTP 模式必填。32 个字符以上的 Bearer 令牌 |
| `MCP_ALLOWED_ORIGINS` | - | HTTP 模式下允许的浏览器 Origin（用逗号分隔，不接受 `*`） |

## 安全

- 所有工具都以 `VEEAM_USERNAME` 账户的权限运行。请使用仅授予必要角色的专用账户，而不是管理员账户。
- 其中包含删除、故障转移、还原和更改凭据的工具。建议不要在客户端中为写入类工具开启自动批准。
- 安全提示仅供客户端参考，不会阻止任何操作。实际限制请通过 Veeam 账户权限来设置。
- 请勿将 `.env` 或令牌提交到代码仓库，也不要粘贴到聊天窗口。

## 工具（328 个）

| 模块 | 说明 | 工具数 |
|---|---|---|
| `service` | 服务器时间、证书、服务器信息、服务 | 5 |
| `license` | 许可证安装与续订，插槽、实例和容量管理 | 16 |
| `credentials` | 标准凭据和云（AWS、Azure、GCP）凭据 | 23 |
| `encryption` | 加密密码、KMS 服务器 | 13 |
| `generalOptions` | 电子邮件与通知、流量规则、配置备份、部署 | 22 |
| `security` | 安全分析器、恶意软件检测、用户与角色、全局排除 | 35 |
| `inventory` | VMware 和 Hyper-V 清单，云与 Entra ID 浏览 | 23 |
| `infrastructure` | 托管服务器、存储库、SOBR、代理、挂载服务器、WAN 加速器 | 46 |
| `jobs` | 备份、复制和拷贝作业的管理，以及启动、停止和重试 | 15 |
| `backups` | 备份、备份对象、还原点 | 17 |
| `sessions` | 会话与任务会话查询、日志、停止 | 8 |
| `restore` | 即时恢复、虚拟机还原、文件级还原、Entra ID 还原 | 46 |
| `operations` | 故障转移与故障恢复、副本、代理程序、自动化导入与导出 | 59 |

完整的工具列表可能占用较多模型上下文。建议使用客户端的工具过滤功能（Codex 的 `enabled_tools`、Antigravity 的 `enabledTools`），只启用所需的工具。

## 使用示例

- "最近 24 小时内有失败的备份作业吗？"
- "用表格列出每个存储库的剩余空间"
- "查找虚拟机 WebServer01 的最新还原点"
- "立即运行 DailyBackup 作业并检查结果"

## 从旧版本升级

- 需要 Node.js 20 或更高版本。请先备份 `.env`，依次运行 `git pull`、`npm ci` 和 `npm run build`，然后重启客户端或服务器。重启期间 MCP 连接会短暂中断。
- 无论从何处启动，都只读取项目文件夹中的 `.env`。如果放在其他位置，请将其移动过来。
- 如果 `MCP_TRANSPORT_MODE` 不是 `stdio` 或 `streamable-http`，服务器将不会启动。未定义的工具参数会被视为错误。
- 回滚：运行 `git checkout 53aad59`，然后重新执行 `npm ci` 和 `npm run build`。

## 开发

```bash
npm run dev                                              # 无需构建直接运行
npm test                                                 # 测试（使用模拟 Veeam 服务器）
npx @modelcontextprotocol/inspector node build/index.js  # 使用 MCP Inspector 查看工具
```

## 许可证

[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0.txt)

> Veeam® 和 Veeam Backup & Replication 是 Veeam Software 的商标。本项目与 Veeam 无关联，也未获得其认可。

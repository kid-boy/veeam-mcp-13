# Veeam VBR v13 MCP Server

[한국어](README.md) | [English](README.en.md) | [简体中文](README.zh-CN.md) | **日本語**

![Veeam](https://img.shields.io/badge/Veeam-VBR_v13-00B336?style=for-the-badge&logo=veeam)
![MCP](https://img.shields.io/badge/MCP-2026--07--28-blue?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs)

Claude、Codex、Antigravity などの AI クライアントから Veeam Backup & Replication v13 を参照・操作するための標準的な [MCP](https://modelcontextprotocol.io) サーバーです。Veeam 公式 REST API（1.3-rev1）を 328 個のツールとして提供します。

- **標準準拠**：公式 TypeScript SDK v2 を使用。MCP 2026-07-28 に加え、2025 年版の仕様を使うクライアントにも対応
- **2 つの通信方式**：`stdio`（既定、同じ PC で使用）と Streamable HTTP（リモート接続）
- **安全表示**：すべてのツールに読み取り専用か破壊的操作かを明示し、クライアントが承認の要否を判断する際に利用可能
- **Veeam 認証の自動処理**：OAuth2 トークンの取得と更新、401 応答時の再認証

## 要件

- Node.js 20+
- Veeam Backup & Replication v13 (本サーバーを実行する PC から REST API ポート `9419/TCP` に接続できる必要があります)

## インストール

```bash
git clone https://github.com/kid-boy/veeam-mcp-13.git
cd veeam-mcp-13
npm ci
npm run build
cp .env.example .env    # Windows: copy .env.example .env
```

プロジェクトフォルダーの `.env` に Veeam の接続情報を入力します。接続情報をこのファイルだけに置くことで、各クライアントの設定にパスワードを書く必要がなくなります。

```env
VEEAM_SERVER=https://vbr.example.com
VEEAM_USERNAME=<アカウント>
VEEAM_PASSWORD=<パスワード>
VEEAM_CA_CERT=/path/to/veeam-ca.pem
```

> `VEEAM_CA_CERT` は、VBR が自己署名証明書を使用している場合に必要です。`VEEAM_SERVER` は証明書に登録された名前と一致する必要があります。公的に信頼された証明書を使用している場合は、この行を削除してください。

## AI クライアントの接続

以下は、クライアントがサーバーを直接起動する `stdio` 方式の手順です。`/path/to/veeam-mcp-13` は実際のインストール先の**絶対パス**に置き換えてください（Windows の例：`C:\veeam-mcp-13\build\index.js`）。

`MCP_TRANSPORT_MODE=stdio` を指定すると、`.env` が HTTP モードに設定されていても stdio で動作します。

### Claude Code

```bash
claude mcp add --scope user --env MCP_TRANSPORT_MODE=stdio --transport stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

`claude mcp list`、または Claude Code 内の `/mcp` で接続状態を確認します。 ([公式ドキュメント](https://code.claude.com/docs/en/mcp))

### Claude Desktop

**Settings > Developer > Edit Config** で設定ファイルを開き、次の内容を追加します。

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

保存後、Claude Desktop を完全に終了してから再起動します。 ([公式ドキュメント](https://modelcontextprotocol.io/docs/2025-11-25/develop/connect-local-servers))

### Codex

```bash
codex mcp add veeam-vbr --env MCP_TRANSPORT_MODE=stdio -- node /path/to/veeam-mcp-13/build/index.js
```

または `~/.codex/config.toml` を直接編集します。

```toml
[mcp_servers.veeam-vbr]
command = "node"
args = ["/path/to/veeam-mcp-13/build/index.js"]
default_tools_approval_mode = "writes"
# enabled_tools = ["GetAllJobs", "GetAllJobsStates", "GetAllRepositoriesStates"]

[mcp_servers.veeam-vbr.env]
MCP_TRANSPORT_MODE = "stdio"
```

`default_tools_approval_mode = "writes"` を指定すると、読み取り専用ではないツールの実行前に承認を求めます。`enabled_tools` で必要なツールだけを公開できます。`codex mcp list`、または Codex 内の `/mcp` で確認します。 ([公式ドキュメント](https://developers.openai.com/codex/mcp))

### Google Antigravity (`agy`)

```bash
agy mcp add -e MCP_TRANSPORT_MODE=stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

または `~/.gemini/config/mcp_config.json`（全プロジェクト）か `<workspace>/.agents/mcp_config.json`（該当ワークスペースのみ）を直接編集します。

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

`agy mcp list`、または CLI 内の `/mcp` で確認します。必要なツールだけを使う場合は `enabledTools` を指定します。 ([公式ドキュメント](https://antigravity.google/docs/cli/mcp))

### その他のクライアント

Cursor など `mcpServers` 形式を使うクライアントでは、上記 Claude Desktop の JSON を各設定ファイル（Cursor は `.cursor/mcp.json`）に記述します。

## リモート接続（Streamable HTTP）

複数の PC で 1 台のサーバーを共有する場合にのみ使用します。`.env` を次のように設定して起動します。

```env
MCP_TRANSPORT_MODE=streamable-http
MCP_HTTP_HOST=127.0.0.1
MCP_HTTP_PORT=3000
MCP_AUTH_TOKEN=<32 文字以上のランダムな文字列>
```

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # トークンの生成
npm start
curl http://127.0.0.1:3000/health                                          # {"status":"ok"}
```

他の PC から接続する場合は、`MCP_HTTP_HOST` をサーバーの IP に変更し、ファイアウォールで接続元 IP を制限したうえで、前段に TLS リバースプロキシを配置してください。サーバー自体は平文の HTTP で動作します。エンドポイントは `POST /mcp` です。

| クライアント | 登録方法 |
|---|---|
| Claude Code | `claude mcp add --scope user --transport http veeam-vbr https://mcp.example.com/mcp --header "Authorization: Bearer <token>"` |
| Codex | `codex mcp add veeam-vbr --url https://mcp.example.com/mcp --bearer-token-env-var VEEAM_MCP_TOKEN` |
| Antigravity | `agy mcp add --type http -H "Authorization: Bearer <token>" veeam-vbr https://mcp.example.com/mcp` |
| Claude Desktop | 上記の `stdio` 方式を推奨します。リモートコネクタには、固定トークン用の **Request headers** 機能（ベータ版、一部の組織のみ）が必要です。 |

Codex は、実行環境の環境変数 `VEEAM_MCP_TOKEN` からトークンを読み取ります。

## 環境変数

| 変数 | 既定値 | 説明 |
|---|---|---|
| `VEEAM_SERVER` | `https://localhost` | Veeam サーバーのアドレス。`https://` が必須 |
| `VEEAM_PORT` | `9419` | REST API ポート |
| `VEEAM_USERNAME`, `VEEAM_PASSWORD` | - | 必須。Veeam の接続アカウント |
| `VEEAM_CA_CERT` | - | 信頼する証明書（PEM）のパス。自己署名証明書の場合に指定 |
| `VEEAM_TLS_INSECURE` | `false` | `true` にすると Veeam 接続の証明書検証を省略。検証環境専用 |
| `MCP_TRANSPORT_MODE` | `stdio` | `stdio` または `streamable-http`。それ以外の値ではサーバーは起動しません |
| `MCP_HTTP_HOST`, `MCP_HTTP_PORT` | `127.0.0.1`, `3000` | HTTP モードのバインドアドレスとポート |
| `MCP_AUTH_TOKEN` | - | HTTP モードでは必須。32 文字以上の Bearer トークン |
| `MCP_ALLOWED_ORIGINS` | - | HTTP モードで許可するブラウザーの Origin（カンマ区切り、`*` は不可） |

## セキュリティ

- すべてのツールは `VEEAM_USERNAME` アカウントの権限で実行されます。管理者アカウントではなく、必要なロールだけを付与した専用アカウントを使用してください。
- 削除、フェイルオーバー、復元、資格情報の変更を行うツールも含まれます。クライアントで書き込みツールの自動承認を有効にしないことを推奨します。
- 安全表示はクライアント向けの参考情報であり、実行をブロックするものではありません。実際の制限は Veeam アカウントの権限で設定してください。
- `.env` やトークンをリポジトリにコミットしたり、チャットに貼り付けたりしないでください。

## ツール（328 個）

| モジュール | 説明 | ツール数 |
|---|---|---|
| `service` | サーバー時刻、証明書、サーバー情報、サービス | 5 |
| `license` | ライセンスのインストールと更新、ソケット・インスタンス・容量の管理 | 16 |
| `credentials` | 標準およびクラウド（AWS・Azure・GCP）の資格情報 | 23 |
| `encryption` | 暗号化パスワード、KMS サーバー | 13 |
| `generalOptions` | メールと通知、トラフィックルール、構成バックアップ、展開 | 22 |
| `security` | セキュリティアナライザー、マルウェア検出、ユーザーとロール、グローバル除外 | 35 |
| `inventory` | VMware・Hyper-V のインベントリ、クラウドと Entra ID の参照 | 23 |
| `infrastructure` | 管理対象サーバー、リポジトリ、SOBR、プロキシ、マウントサーバー、WAN アクセラレータ | 46 |
| `jobs` | バックアップ・レプリケーション・コピージョブの管理と開始・停止・再試行 | 15 |
| `backups` | バックアップ、バックアップオブジェクト、復元ポイント | 17 |
| `sessions` | セッションとタスクセッションの参照、ログ、停止 | 8 |
| `restore` | インスタントリカバリ、VM の復元、ファイルレベルの復元、Entra ID の復元 | 46 |
| `operations` | フェイルオーバーとフェイルバック、レプリカ、エージェント、自動化のインポートとエクスポート | 59 |

ツール数が多いため、一覧全体がモデルのコンテキストを大きく占有する場合があります。クライアントのツールフィルター（Codex の `enabled_tools`、Antigravity の `enabledTools`）で必要なツールだけを有効にすることを推奨します。

## プロンプトの例

- "過去 24 時間以内に失敗したバックアップジョブはありますか？"
- "リポジトリごとの空き容量を表にまとめてください"
- "VM「WebServer01」の最新の復元ポイントを探してください"
- "DailyBackup ジョブを今すぐ実行し、結果を確認してください"

## 以前のバージョンからのアップグレード

- Node.js 20 以降が必要です。`.env` をバックアップし、`git pull`、`npm ci`、`npm run build` を実行してから、クライアントまたはサーバーを再起動します。再起動中は MCP 接続が一時的に切断されます。
- `.env` は、起動場所に関係なくプロジェクトフォルダーからのみ読み込まれます。別の場所に置いている場合は移動してください。
- `MCP_TRANSPORT_MODE` が `stdio` と `streamable-http` 以外の場合、サーバーは起動しません。未定義のツール引数はエラーになります。
- ロールバック：`git checkout 53aad59` の後、`npm ci` と `npm run build` を再度実行します。

## 開発

```bash
npm run dev                                              # ビルドせずに実行
npm test                                                 # テスト（模擬 Veeam サーバーを使用）
npx @modelcontextprotocol/inspector node build/index.js  # MCP Inspector でツールを確認
```

## ライセンス

[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0.txt)

> Veeam® および Veeam Backup & Replication は Veeam Software の商標です。本プロジェクトは Veeam と提携しておらず、Veeam の承認も受けていません。

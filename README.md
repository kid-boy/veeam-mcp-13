# Veeam VBR v13 MCP Server

**한국어** | [English](README.en.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

![Veeam](https://img.shields.io/badge/Veeam-VBR_v13-00B336?style=for-the-badge&logo=veeam)
![MCP](https://img.shields.io/badge/MCP-2026--07--28-blue?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs)

Claude, Codex, Antigravity 같은 AI 클라이언트에서 Veeam Backup & Replication v13을 조회하고 제어하는 표준 [MCP](https://modelcontextprotocol.io) 서버입니다. Veeam 공식 REST API(1.3-rev1)를 328개 도구로 제공합니다.

- **표준 규격**: 공식 TypeScript SDK v2 기반. MCP 2026-07-28과 기존 2025년 규격 클라이언트를 함께 지원
- **두 가지 전송 방식**: `stdio`(기본, 같은 PC에서 사용)와 Streamable HTTP(원격 접속)
- **안전 표시**: 모든 도구에 읽기 전용·파괴적 작업 여부를 표기해 클라이언트가 승인 여부를 판단하는 데 활용
- **Veeam 인증 자동 처리**: OAuth2 토큰 발급과 갱신, 401 응답 시 재인증

## 요구사항

- Node.js 20+
- Veeam Backup & Replication v13 (서버를 실행하는 PC에서 REST API 포트 `9419/TCP`에 접근 가능해야 합니다)

## 설치

```bash
git clone https://github.com/kid-boy/veeam-mcp-13.git
cd veeam-mcp-13
npm ci
npm run build
cp .env.example .env    # Windows: copy .env.example .env
```

프로젝트 폴더의 `.env`에 Veeam 접속 정보를 입력합니다. 접속 정보를 이 파일에만 두면 클라이언트 설정 파일마다 비밀번호를 적지 않아도 됩니다.

```env
VEEAM_SERVER=https://vbr.example.com
VEEAM_USERNAME=<계정>
VEEAM_PASSWORD=<비밀번호>
VEEAM_CA_CERT=/path/to/veeam-ca.pem
```

> `VEEAM_CA_CERT`는 VBR이 자체 서명 인증서를 쓸 때 필요합니다. `VEEAM_SERVER`는 인증서에 등록된 이름과 일치해야 합니다. 공인 인증서를 쓰면 이 줄을 삭제합니다.

## AI 클라이언트 연결

아래 방법은 클라이언트가 서버를 직접 실행하는 `stdio` 방식입니다. `/path/to/veeam-mcp-13`은 실제 설치 폴더의 **절대 경로**로 바꿉니다(Windows 예: `C:\veeam-mcp-13\build\index.js`).

`MCP_TRANSPORT_MODE=stdio`를 함께 지정하면 `.env`가 HTTP 모드로 설정되어 있어도 stdio로 실행됩니다.

### Claude Code

```bash
claude mcp add --scope user --env MCP_TRANSPORT_MODE=stdio --transport stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

`claude mcp list` 또는 Claude Code 안에서 `/mcp`로 연결 상태를 확인합니다. ([공식 문서](https://code.claude.com/docs/en/mcp))

### Claude Desktop

**Settings > Developer > Edit Config**로 설정 파일을 열어 아래 내용을 추가합니다.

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

저장한 뒤 Claude Desktop을 완전히 종료하고 다시 실행합니다. ([공식 문서](https://modelcontextprotocol.io/docs/2025-11-25/develop/connect-local-servers))

### Codex

```bash
codex mcp add veeam-vbr --env MCP_TRANSPORT_MODE=stdio -- node /path/to/veeam-mcp-13/build/index.js
```

또는 `~/.codex/config.toml`에 직접 작성합니다.

```toml
[mcp_servers.veeam-vbr]
command = "node"
args = ["/path/to/veeam-mcp-13/build/index.js"]
default_tools_approval_mode = "writes"
# enabled_tools = ["GetAllJobs", "GetAllJobsStates", "GetAllRepositoriesStates"]

[mcp_servers.veeam-vbr.env]
MCP_TRANSPORT_MODE = "stdio"
```

`default_tools_approval_mode = "writes"`는 읽기 전용이 아닌 도구를 실행할 때 승인을 요청합니다. `enabled_tools`로 필요한 도구만 노출할 수 있습니다. `codex mcp list` 또는 Codex 안에서 `/mcp`로 확인합니다. ([공식 문서](https://developers.openai.com/codex/mcp))

### Google Antigravity (`agy`)

```bash
agy mcp add -e MCP_TRANSPORT_MODE=stdio veeam-vbr -- node /path/to/veeam-mcp-13/build/index.js
```

또는 `~/.gemini/config/mcp_config.json`(전체 프로젝트)이나 `<workspace>/.agents/mcp_config.json`(해당 작업 폴더)에 직접 작성합니다.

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

`agy mcp list` 또는 CLI 안에서 `/mcp`로 확인합니다. 필요한 도구만 쓰려면 `enabledTools`를 지정합니다. ([공식 문서](https://antigravity.google/docs/cli/mcp))

### 그 외 클라이언트

Cursor 등 `mcpServers` 형식을 쓰는 클라이언트는 위 Claude Desktop의 JSON을 해당 설정 파일(Cursor는 `.cursor/mcp.json`)에 사용합니다.

## 원격 접속 (Streamable HTTP)

여러 PC에서 한 서버를 함께 쓸 때만 사용합니다. `.env`를 다음과 같이 설정하고 실행합니다.

```env
MCP_TRANSPORT_MODE=streamable-http
MCP_HTTP_HOST=127.0.0.1
MCP_HTTP_PORT=3000
MCP_AUTH_TOKEN=<32자 이상의 임의 문자열>
```

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # 토큰 생성
npm start
curl http://127.0.0.1:3000/health                                          # {"status":"ok"}
```

다른 PC에서 접속하려면 `MCP_HTTP_HOST`를 서버 IP로 변경하고, 방화벽으로 접속 IP를 제한한 뒤 앞단에 TLS 리버스 프록시를 둡니다. 이 서버 자체는 평문 HTTP로 동작합니다. 엔드포인트는 `POST /mcp`입니다.

| 클라이언트 | 등록 방법 |
|---|---|
| Claude Code | `claude mcp add --scope user --transport http veeam-vbr https://mcp.example.com/mcp --header "Authorization: Bearer <token>"` |
| Codex | `codex mcp add veeam-vbr --url https://mcp.example.com/mcp --bearer-token-env-var VEEAM_MCP_TOKEN` |
| Antigravity | `agy mcp add --type http -H "Authorization: Bearer <token>" veeam-vbr https://mcp.example.com/mcp` |
| Claude Desktop | 위의 `stdio` 방식을 권장합니다. 원격 커넥터는 고정 토큰용 **Request headers** 기능(베타, 일부 조직에만 제공)이 필요합니다. |

Codex는 실행 환경의 `VEEAM_MCP_TOKEN` 환경 변수에서 토큰을 읽습니다.

## 환경 변수

| 변수 | 기본값 | 설명 |
|---|---|---|
| `VEEAM_SERVER` | `https://localhost` | Veeam 서버 주소. `https://` 필수 |
| `VEEAM_PORT` | `9419` | REST API 포트 |
| `VEEAM_USERNAME`, `VEEAM_PASSWORD` | - | 필수. Veeam 접속 계정 |
| `VEEAM_CA_CERT` | - | 신뢰할 인증서(PEM) 경로. 자체 서명 인증서 사용 시 지정 |
| `VEEAM_TLS_INSECURE` | `false` | `true`이면 Veeam 연결의 인증서 검증을 생략. 테스트 환경 전용 |
| `MCP_TRANSPORT_MODE` | `stdio` | `stdio` 또는 `streamable-http`. 그 외 값이면 서버가 시작되지 않음 |
| `MCP_HTTP_HOST`, `MCP_HTTP_PORT` | `127.0.0.1`, `3000` | HTTP 모드의 바인드 주소와 포트 |
| `MCP_AUTH_TOKEN` | - | HTTP 모드 필수. 32자 이상의 Bearer 토큰 |
| `MCP_ALLOWED_ORIGINS` | - | HTTP 모드에서 허용할 브라우저 Origin(쉼표 구분, `*` 불가) |

## 보안

- 모든 도구는 `VEEAM_USERNAME` 계정의 권한으로 실행됩니다. 관리자 계정 대신 필요한 역할만 부여한 전용 계정을 사용합니다.
- 삭제, 장애조치, 복원, 자격 증명 변경 도구도 포함되어 있습니다. 클라이언트에서 쓰기 도구의 자동 승인을 켜지 않는 것을 권장합니다.
- 안전 표시는 클라이언트를 위한 참고 정보이며 실행을 차단하지 않습니다. 실제 제한은 Veeam 계정 권한으로 설정합니다.
- `.env`와 토큰을 저장소에 커밋하거나 대화창에 붙여 넣지 않습니다.

## 도구 (328개)

| 모듈 | 설명 | 도구 수 |
|---|---|---|
| `service` | 서버 시간, 인증서, 서버 정보, 서비스 | 5 |
| `license` | 라이선스 설치·갱신, 소켓·인스턴스·용량 관리 | 16 |
| `credentials` | 표준 계정과 클라우드(AWS·Azure·GCP) 계정 | 23 |
| `encryption` | 암호화 비밀번호, KMS 서버 | 13 |
| `generalOptions` | 이메일·알림, 트래픽 규칙, 구성 백업, 배포 | 22 |
| `security` | 보안 분석기, 멀웨어 감지, 사용자·역할, 전역 제외 | 35 |
| `inventory` | VMware·Hyper-V 인벤토리, 클라우드·Entra ID 탐색 | 23 |
| `infrastructure` | 관리 서버, 저장소, SOBR, 프록시, 마운트 서버, WAN 가속기 | 46 |
| `jobs` | 백업·복제·복사 작업 관리와 시작·중지·재시도 | 15 |
| `backups` | 백업, 백업 개체, 복원 지점 | 17 |
| `sessions` | 세션·태스크 세션 조회, 로그, 중지 | 8 |
| `restore` | 즉시 복구, VM 복원, 파일 수준 복원, Entra ID 복원 | 46 |
| `operations` | 장애조치·원복, 복제본, 에이전트, 자동화 가져오기·내보내기 | 59 |

도구가 많아 전체 목록이 모델 컨텍스트를 많이 차지할 수 있습니다. 클라이언트의 도구 필터(Codex `enabled_tools`, Antigravity `enabledTools`)로 필요한 도구만 켜는 것을 권장합니다.

## 사용 예시

- "최근 24시간 내 실패한 백업 작업이 있는지 알려줘"
- "저장소별 남은 용량을 표로 정리해줘"
- "WebServer01 VM의 최신 복원 지점을 찾아줘"
- "DailyBackup 작업을 지금 실행하고 결과를 확인해줘"

## 이전 버전에서 업그레이드

- Node.js 20 이상이 필요합니다. `.env`를 백업하고 `git pull`, `npm ci`, `npm run build`를 실행한 뒤 클라이언트 또는 서버를 재시작합니다. 재시작하는 동안 MCP 연결이 잠시 끊깁니다.
- `.env`는 실행 위치와 관계없이 프로젝트 폴더에서만 읽습니다. 다른 폴더에 두었다면 옮겨야 합니다.
- `MCP_TRANSPORT_MODE`에 `stdio`, `streamable-http` 외의 값을 쓰면 시작되지 않습니다. 정의되지 않은 도구 인자는 오류로 처리됩니다.
- 롤백: `git checkout 53aad59` 후 `npm ci`와 `npm run build`를 다시 실행합니다.

## 개발

```bash
npm run dev                                              # 빌드 없이 실행
npm test                                                 # 테스트(모의 Veeam 서버 사용)
npx @modelcontextprotocol/inspector node build/index.js  # MCP Inspector로 도구 확인
```

## 라이선스

[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0.txt)

> Veeam® 및 Veeam Backup & Replication은 Veeam Software의 상표입니다. 이 프로젝트는 Veeam과 제휴하거나 Veeam의 보증을 받지 않았습니다.

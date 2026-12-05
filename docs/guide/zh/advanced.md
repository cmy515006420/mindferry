[English](../en/advanced.md) | 简体中文

# 进阶用法

这一页讲命令行、导出成 Obsidian / Logseq 笔记库、可选的网页连接，以及怎么把任意 AI 应用接入 MindFerry。不看这些，也完全能正常用。

- [命令行](#命令行)
- [导出成 Obsidian 或 Logseq 笔记库](#导出成-obsidian-或-logseq-笔记库)
- [网页连接](#网页连接)
- [任意 MCP 客户端的配置](#任意-mcp-客户端的配置)
- [数据目录和定时同步](#数据目录和定时同步)
- [本地 HTTP 接口](#本地-http-接口)
- [自己写适配器](#自己写适配器)

## 命令行

npm 包还没有发布。所有命令都通过 `npx` 运行，或者在克隆 / 解压出来的文件夹里用 `node bin/mindferry.mjs`。少打几个字：

```bash
alias mf='npx -y github:cmy515006420/mindferry'
```

```bash
mf                                         # 打开界面（http://127.0.0.1:7788）
mf demo                                    # 用虚构人物试玩
mf --lang zh                               # 用中文界面打开
mf start --port 7790 --no-open             # 换个端口，不自动打开浏览器

mf import ~/Downloads/chatgpt-export.zip   # 导入导出文件（导入后立刻同步）
mf import - --client kimi < chat.txt       # 从文本文件导入一段粘贴的对话
mf sync                                    # 执行一次同步
mf undo                                    # 撤回最近一次同步
mf status                                  # 每个 AI 的上次同步时间和数量

mf profile                                 # 完整的「关于我」档案
mf profile chatgpt                         # 按 ChatGPT 能看到的范围删减
mf card claude-code                        # 某个 AI 拿到的上下文卡
mf items --q 咖啡                          # 含「咖啡」的信息
mf items --json > facts.json               # 全部信息导出为 JSON

mf export ~/Documents/MindFerry            # 一个 Markdown 笔记文件夹（笔记库）
mf export ~/Desktop/mindferry.md           # 一个 Markdown 文件
mf export ~/Desktop/mindferry.json         # 全部数据导出为 JSON

mf connect codex                           # 把 MindFerry 登记到 Codex（会先备份）
mf disconnect codex                        # 撤销
```

AI 名字：`claude-code`、`codex`、`claude-desktop`、`gemini-cli`、`cursor`、`grok-bot`、`other-mcp`、`chatgpt`、`claude-web`、`gemini-web`、`grok-web`、`deepseek`、`kimi`、`doubao`、`qwen`、`local-llm`。`claude`、`ChatGPT` 这类常见写法也认得。

## 导出成 Obsidian 或 Logseq 笔记库

```bash
mf export ~/Documents/MindFerry
```

然后把这个文件夹当作笔记库打开。里面有：

- `About me.md`：档案；
- `Facts/<类别>.md`：每条信息，带 `sensitivity::`、`from::`（链接到各个 AI）和 `date::` 属性；
- `Conversations/<AI>/<标题>.md`：导入过的每段对话；
- `mindferry-export.json`：全部数据，方便程序读取。

在界面里：「设置」→「导出为 Markdown」或「导出为 JSON」。

## 网页连接

默认关闭。打开后，支持自定义 MCP 连接器的 AI 网站可以自己来取你的档案，不用你手动粘贴。

1. **安装 `cloudflared`**（免费，不需要账号）：Mac 运行 `brew install cloudflared`；Windows 到[官方下载页](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)下载安装包。不装的话只有 `127.0.0.1` 地址，网站连不上。
2. 在「接入」页的「网页 AI 自己来取」下，选好开多久，点「打开」，再点那个 AI 旁边的「复制地址」。地址长这样：`https://<随机>.trycloudflare.com/mcp/<令牌>`。
3. **在那个 AI 的连接器设置里添加**一个自定义 MCP 服务器，认证选「无」（令牌已经在地址里）。要选传输方式时，选 Streamable HTTP。

需要知道：
- 每个 AI 有自己的地址和令牌。默认**只读**，除非你给那个 AI 勾上允许它保存新信息的选项；用的是那个 AI 自己的分享规则。
- 快速隧道每次启动都会换一个新域名，所以重新打开连接后，要去 AI 的设置里更新地址。快速隧道只适合测试，不保证一直在线。
- 你点「关闭」、时间到了或 MindFerry 关闭时，连接就断开。
- 地址如果泄露了，在 MindFerry 里点那个 AI 的「换一个新地址」，旧地址立刻失效。
- 能访问到的只有 MCP 接口，管理页面永远不会对外。详见[威胁模型](../../zh/威胁模型.md#可选的网页连接)。

哪些 AI 网站支持自定义连接器。以下来自 2026 年 12 月各家的帮助页面，不是我们自己测试的结果，套餐和菜单经常变：

| AI | 在哪里 | 套餐和限制 | 用 MindFerry 里哪个地址 |
|---|---|---|---|
| Claude 网页版 | Customize → Connectors → + Add → Add custom connector。Team / Enterprise：Organization settings → Connectors。 | 所有套餐；免费版只能加 1 个自定义连接器；Team / Enterprise 只有所有者能加。 | Claude 网页版 |
| ChatGPT | chatgpt.com/plugins → + → Add custom MCP server。 | Business、Enterprise / Edu；Pro 只能读取；没提到 Plus。 | ChatGPT |
| Grok | grok.com/connectors → New → Custom。 | 所有用户；Business / Enterprise 需要管理员先设置。 | Grok |
| Le Chat | Connectors → + Add Connector → Custom MCP Connector。 | 只有管理员能加（免费版、Pro、学生版里你自己就是管理员）。必须是 HTTPS。 | 其他 MCP 应用 |
| Perplexity | Plugins → Add custom → Add MCP connector → Remote。 | Perplexity 没写明哪些套餐。在组织里需要管理员允许。 | 其他 MCP 应用 |
| Gemini 网页版 | 设置 → Connected Apps → Custom apps → Add a custom app。 | 仅美国、18 岁以上、个人账号、英文界面。不登录的连接器能否接受，未核实。 | Gemini |
| DeepSeek、Kimi、Microsoft Copilot（个人） | 没找到自定义连接器功能。 | — | 改用「关于我」→「生成一份发给某个 AI」。 |

官方说明：[Claude](https://support.claude.com/en/articles/11175166) · [ChatGPT](https://help.openai.com/en/articles/12584461) · [Grok](https://docs.grok.com/grok/connectors) · [Le Chat](https://docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors) · [Perplexity](https://www.perplexity.ai/help-center/en/articles/13915507) · [Gemini](https://support.google.com/gemini/answer/17209137) · [Cloudflare 快速隧道](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)

技术细节：Streamable HTTP，`POST` JSON-RPC，返回普通 JSON（不用 SSE 流，所以快速隧道不支持 SSE 也没关系）。令牌也可以用 `Authorization: Bearer <令牌>` 发到 `/mcp`。每个 AI 每分钟最多 60 次请求。本地端口是界面端口 + 11（默认 7799）。

## 任意 MCP 客户端的配置

Claude Code、Codex、Claude 桌面版、Gemini CLI、Cursor：用「一键接入」（或 `mf connect <ai>`）。接入时会改这些地方，完成后页面会告诉你改了哪个文件、备份存在哪：

| 应用 | 改动 |
|---|---|
| Claude Code | 运行 `claude mcp add --scope user mindferry -- …` |
| Codex | 在 `$CODEX_HOME/config.toml`（默认 `~/.codex/config.toml`）里加 `[mcp_servers.mindferry]` |
| Claude 桌面版 | 在 `claude_desktop_config.json` 的 `mcpServers` 里加 `mindferry` |
| Gemini CLI | 在 `~/.gemini/settings.json` 的 `mcpServers` 里加 `mindferry` |
| Cursor | 在 `~/.cursor/mcp.json` 的 `mcpServers` 里加 `mindferry` |

改文件之前，会在旁边存一份备份（`*.bak-mindferry-<时间>`），文件里的其他内容一概不动。「断开」（或 `mf disconnect <ai>`）会把这一项删掉。

其他应用：「接入」页会给出适合你电脑的配置片段。通用写法：

```json
{
  "mcpServers": {
    "mindferry": {
      "command": "npx",
      "args": ["-y", "github:cmy515006420/mindferry", "mcp", "--client", "other-mcp"]
    }
  }
}
```

从克隆下来的目录运行（启动更快）：

```json
{ "mcpServers": { "mindferry": { "command": "node", "args": ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "other-mcp"] } } }
```

Codex 用 TOML（`~/.codex/config.toml`）：

```toml
[mcp_servers.mindferry]
command = "node"
args = ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "codex"]
```

手动配置 Claude Code：`claude mcp add --scope user mindferry -- node /path/to/mindferry/bin/mindferry.mjs mcp --client claude-code`

注意：
- 每个 AI 用自己的 `--client` id，这样用的是它自己的分享规则，MindFerry 也知道信息来自哪里。没有专属 id 的应用用 `other-mcp`。
- 用 `npx` 启动后再接入，MindFerry 会把自己复制到 `~/.mindferry/app`，这样 npm 清理缓存后登记仍然有效。
- 切换过 Node 版本（比如用 nvm）后，再点一次「一键接入」：登记指向的是接入时正在用的那个 Node。
- 不支持 MCP 的机器人：启动时运行 `mf card grok-bot`，把输出放进它的系统提示词。

确认是否成功：重启那个应用，问它「你知道我什么？」。在 MindFerry 里，那个 AI 的「取用记录」会显示这次读取。

## 数据目录和定时同步

- 数据在 `~/.mindferry`（Windows 是 `%USERPROFILE%\.mindferry`）。换目录用 `--data <目录>` 或 `MINDFERRY_DATA_DIR`。每个 MCP 配置里也要设成同一个值（`"env": {"MINDFERRY_DATA_DIR": "/your/folder"}`），大家共用一个目录。
- 界面开着时，「自动同步」按你选的间隔运行。窗口关着也想定时同步，用系统的定时任务：[examples/scheduler](../../../examples/scheduler/)（Mac 用 launchd，Linux 用 cron）。本地 AI 读取时，如果同步已经过期，也会顺手补一次。

## 本地 HTTP 接口

页面通过 `http://127.0.0.1:7788/api/*` 和后台通信。这是内部接口：只在 `127.0.0.1` 上应答，检查 `Host` 和 `Origin`，并且需要一个每次启动都会变的随机令牌。它**不是稳定的公开 API**，任何版本都可能改。写脚本请用命令行（`items --json`、`status --json`、`export`）或 MCP。

## 自己写适配器

新的导出格式或新的 AI 应用，改动都不大：见[适配器开发](../../zh/适配器开发.md)。AI agent 可以根据一份虚构的、结构相同的样例帮你写一个。不要分享真实的导出文件。

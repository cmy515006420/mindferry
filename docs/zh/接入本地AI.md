# 接入本地 AI（MCP）

> English: [../en/CONNECT_LOCAL_AIS.md](../en/CONNECT_LOCAL_AIS.md)

本地 AI 应用通过 [MCP（模型上下文协议）](https://modelcontextprotocol.io) 和 MindFerry 对话。接好之后，这个 AI 会：

- 每次对话开始时调用 `memory_pull`，拿到你的资料卡和上次之后的新信息；
- 你告诉它关于自己的长期信息时，调用 `memory_push` 保存；
- 下次同步后，这些信息按你的规则传给其他 AI。

## 最简单：一键接入

打开 MindFerry →「接入」→ 点应用旁边的「一键接入」→ 重启那个应用。或者在终端里：

```bash
npx -y github:cmy515006420/mindferry connect claude-code     # 也可以是 codex、claude-desktop、gemini-cli、cursor
```

「一键接入」具体改了什么：

| 应用 | 改动 |
|---|---|
| Claude Code | 调用 Claude Code 自己的命令：`claude mcp add --scope user mindferry -- …` |
| Codex | 在 `$CODEX_HOME/config.toml`（默认 `~/.codex/config.toml`）里加一段 `[mcp_servers.mindferry]` |
| Claude 桌面版 | 在 `claude_desktop_config.json` 的 `mcpServers` 里加 `mindferry` |
| Gemini CLI | 在 `~/.gemini/settings.json` 的 `mcpServers` 里加 `mindferry` |
| Cursor | 在 `~/.cursor/mcp.json` 的 `mcpServers` 里加 `mindferry` |

改文件之前会在旁边存一份备份（`*.bak-mindferry-<时间>`），文件里别的内容一概不动。**撤销**：点「断开」，或运行 `mindferry disconnect <应用>`。

如果你是用 `npx` 打开的 MindFerry，接入时会先把程序（几百 KB、没有依赖）复制到 `~/.mindferry/app`，这样就算 npm 清了缓存，接入也不会失效。

## 手动配置

想自己改配置，或者用别的 MCP 客户端，就用下面这些。把 `/path/to/mindferry` 换成你放仓库的位置（Node.js ≥ 22）。「接入」页会显示适合你电脑的完整配置。

每个 AI 用自己的 `--client`，这样 MindFerry 知道信息来自谁、该按谁的规则发。

**Claude Code**

```bash
claude mcp add --scope user mindferry -- node /path/to/mindferry/bin/mindferry.mjs mcp --client claude-code
```

**Codex**（`~/.codex/config.toml`）

```toml
[mcp_servers.mindferry]
command = "node"
args = ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "codex"]
```

**Claude 桌面版、Gemini CLI、Cursor、Cline、Continue、Windsurf、Goose……**（JSON 的 `mcpServers`）

```json
{
  "mcpServers": {
    "mindferry": {
      "command": "node",
      "args": ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "claude-desktop"]
    }
  }
}
```

可用的 client：`claude-code`、`codex`、`claude-desktop`、`gemini-cli`、`cursor`、`grok-bot`、`other-mcp`。

**不想下载仓库**：用 `"command": "npx", "args": ["-y", "github:cmy515006420/mindferry", "mcp", "--client", "other-mcp"]`，第一次启动会慢一点。

**不支持 MCP 的机器人**（比如自己部署的 Grok 机器人）：启动时运行 `mindferry card grok-bot`，把输出放进它的系统提示词。

## 数据放在哪

默认在 `~/.mindferry`。想换文件夹：给窗口和每个 MCP 配置都设置同一个 `MINDFERRY_DATA_DIR`（配置里写 `"env": {"MINDFERRY_DATA_DIR": "/你的/文件夹"}`），它们必须共用一个文件夹。

## 检查是否接好

1. 接入后重启那个 AI 应用。
2. 问它：「调用 memory_pull，用一句话告诉我你知道我什么。」
3. 在 MindFerry 里，这个 AI 的「取用记录」会出现这次读取，卡片上显示「已接入」。

如果应用提示服务器启动失败：新开一个终端看看 `node --version` 是不是 22 或以上，然后再点一次「一键接入」（会替换掉旧的配置）。用 nvm 等工具切换了 Node 版本之后也要这样重新接入一次：配置里记的是接入时那个 Node 的路径。

<div align="center">

<img src="src/ui/static/logo.svg" width="72" alt="MindFerry 图标">

# MindFerry · AI 记忆中介

**把各家 AI 知道的「你」同步到一起：ChatGPT、Claude、Gemini、Grok、DeepSeek、Kimi、豆包、通义、Claude Code、Codex、Cursor……全部在你自己的电脑上完成。**

同步一次，各聊各的，过段时间再同步。

[English](README.md) · [使用指南](docs/zh/使用指南.md) · [接入本地 AI](docs/zh/接入本地AI.md) · [隐私说明](docs/zh/隐私说明.md) · [威胁模型](docs/zh/威胁模型.md)

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Node >= 22](https://img.shields.io/badge/node-%E2%89%A522-339933) ![零依赖](https://img.shields.io/badge/依赖-0-brightgreen) ![MCP](https://img.shields.io/badge/MCP-server-6f42c1) ![数据只在本机](https://img.shields.io/badge/数据-只在本机-orange)

<img src="docs/images/demo-zh.gif" width="860" alt="MindFerry 演示（虚构人物）：拖入聊天记录，看各家 AI 眼中的你，复制资料卡，检查信息，按 AI 设置分享规则">

</div>

## 快速开始

需要先装 **Node.js 22 或更新版本**（[nodejs.org](https://nodejs.org/zh-cn)，选 LTS，一路下一步）。**不会用电脑命令也没关系**：用下面的方法二，或者请家人朋友帮你做完这第一步，之后全部在浏览器里点按钮就行。

**方法一：一行命令（Mac / Windows / Linux）**

```bash
npx -y github:cmy515006420/mindferry
```

浏览器会自动打开 `http://127.0.0.1:7788`，这就是 MindFerry。不会上传任何东西。

**方法二：不想碰终端**：在本页点绿色的 **Code** 按钮 → **Download ZIP**，解压后双击 **`start-mac.command`**（Mac；如果提示「无法验证」：打开「系统设置 → 隐私与安全性」，往下拉，点「仍要打开」）或 **`start-windows.bat`**（Windows）。

**只想先看看？** 运行 `npx -y github:cmy515006420/mindferry demo`，里面是虚构人物，不碰你的任何数据。也可以在第一页点「先用示例数据看看」。

## 解决什么问题

你跟 ChatGPT 说过自己是前端工程师，跟 Claude 说过搬到了上海，跟 Gemini 说过喜欢徒步。每个 AI 只知道你的一部分，换一个 AI 或开一个新对话，又得从头讲一遍。

**MindFerry** 是一个开源小应用，只在你的电脑上运行。它读取你本来就能导出的聊天记录，整理出「关于你」的信息，再按你给每个 AI 设好的规则，把同一份资料交给每个 AI。健康、财务、证件号、他人隐私这类信息**默认不分享**。

| | 没有 MindFerry | 有了 MindFerry |
|---|---|---|
| 换一个 AI / 开新对话 | 从零开始 | 网页 AI 粘贴一次资料卡；本地 AI 通过 MCP 自动读取 |
| 你搬家了、换工作了 | 各家 AI 还记着旧的 | 以新的为准，并告诉你哪里变了 |
| 隐私 | 每家厂商各存一份 | 全部只在你电脑上；每个 AI 能看什么由你定 |
| 以前的对话 | 锁在各家网站里 | 在一个地方就能搜（你允许的话，编程助手也能搜） |

## 怎么用（三步）

1. **拖入聊天记录。** 把 ChatGPT / Claude / Gemini / Grok / DeepSeek 的官方导出文件拖到页面上；或者在任意 AI 网页里全选复制一个对话，点「粘贴一段对话」。（[怎么导出？](docs/zh/使用指南.md#导出聊天记录)）
2. **看「各家 AI 眼中的你」。** MindFerry 自动整理、去重、标出敏感信息；前后说法不一致时以新的为准，并提醒你。
3. **发回去。**
   - **网页 AI**（ChatGPT、Claude 网页版、Gemini、Grok、DeepSeek、Kimi、豆包、通义……）：点「复制给它」，粘贴到它的自定义指令或新对话第一句。
   - **本地 AI**（Claude Code、Codex、Claude 桌面版、Gemini CLI、Cursor 及任何 MCP 客户端）：点一次「一键接入」，之后它们会通过 MCP 自己读取和保存你的信息。

之后照常聊天。想起来的时候（或者设成定时）点「立即同步」，只处理新增的部分。

<table>
<tr>
<td><img src="docs/images/home-zh.png" alt="首页：各家 AI 眼中的你、你的 AI"></td>
<td><img src="docs/images/rules-zh.png" alt="分享规则：只给摘要 / 自定义 / 全部"></td>
</tr>
<tr>
<td><img src="docs/images/card-zh.png" alt="复制给 ChatGPT 的资料卡"></td>
<td><img src="docs/images/memory-zh.png" alt="全部信息：类别、敏感度、来源"></td>
</tr>
</table>

## 支持哪些 AI

| AI | 怎么进来 | 怎么出去 |
|---|---|---|
| ChatGPT | 官方导出 zip / conversations.json、保存的网页、粘贴文字 | 复制资料卡 → 自定义指令 |
| Claude 网页版 | 官方导出 zip（对话 + 记忆）、粘贴文字 | 复制资料卡 → 个人偏好 / Project |
| Gemini | Google Takeout「我的活动 → Gemini Apps」、粘贴文字 | 复制资料卡 → 第一句 / Gem |
| Grok | Grok 数据导出、粘贴文字 | 复制资料卡 |
| DeepSeek | 官方导出、粘贴文字 | 复制资料卡 |
| Kimi、豆包、通义等网页 AI | 粘贴文字（全选 → 复制 → 粘贴） | 复制资料卡 |
| Open WebUI / Ollama | Open WebUI「导出全部聊天」JSON | 复制资料卡 |
| Claude Code、Codex、Claude 桌面版、Gemini CLI、Cursor | **MCP**：它们自己保存信息 | **MCP**：开新对话时自己读取 |
| 其他 MCP 客户端（Cline、Continue、Goose、Windsurf、Grok 机器人……） | MCP | MCP（「接入」页有配置片段） |

想加别的 AI？适配器很小，见 [docs/zh/适配器开发.md](docs/zh/适配器开发.md)。

## 隐私，说人话

- **数据不离开你的电脑。** 没有服务器、没有账号、不收集任何统计，也不发任何网络请求。数据在 `~/.mindferry`。
- **敏感的默认不分享。** 健康、财务、证件号、他人信息、联系方式，以及拿不准的，都默认留在本地。
- **密钥类信息保存前就打码**：身份证/护照/银行卡号、API 密钥、密码会变成 `[cn-id:••••34]` 这样的占位符，任何设置都不会分享。
- **每个 AI 单独设**：「只给摘要」（默认）、「自定义」、「全部」（只给你最信任的 AI，它还能搜你的原始对话）。
- **谁拿走了什么都看得见**：每次读取都有记录；任何 AI 一键暂停；一个按钮删除全部数据。

详见 [隐私说明](docs/zh/隐私说明.md) · [威胁模型](docs/zh/威胁模型.md)（包括 MindFerry **防不了**什么）。

## 给 AI 助手 / MCP 客户端

MindFerry 是一个本地 **MCP 服务器**（stdio）。`mindferry mcp --client <id>` 启动；`mindferry connect claude-code|codex|claude-desktop|gemini-cli|cursor` 会自动登记（先备份，`mindferry disconnect …` 撤销）。

| 工具 | 作用 |
|---|---|
| `memory_pull` | 读取用户的资料卡（按用户给你的规则过滤）以及上次之后的新信息。建议每次对话开始时调用。 |
| `memory_push` | 保存用户告诉你的长期信息，下次同步时其他 AI 就知道了。 |
| `memory_search` | 搜索信息；如果用户给了「全部」，还能搜其他 AI 里的原始对话。 |
| `memory_read_conversation` | 读取搜到的某个对话（仅「全部」）。 |
| `memory_status` | 上次同步时间、数量、你能看到什么。 |

如果你是帮用户安装的 AI 助手，请看 [AGENTS.md](AGENTS.md) 和 [llms.txt](llms.txt)。

## 命令行

```text
mindferry                      打开 MindFerry（浏览器里的本地页面）
mindferry demo                 用虚构人物试用，不碰你的数据
mindferry import <文件>        导入导出文件或单个对话（.zip .json .html .md .txt）
mindferry sync                 同步一次
mindferry status               每个 AI 的上次同步时间和条数
mindferry card <ai>            打印某个 AI 的资料卡
mindferry connect <ai>         接入本地 AI 应用（可撤销）
mindferry disconnect <ai>      撤销接入
```

不开窗口也想定时同步：见 [examples/scheduler](examples/scheduler/)（macOS launchd / cron）。

## 常见问题

**用大模型提炼信息吗？** 不用。提炼是规则式的、完全离线，所以快、免费、私密；代价是会漏掉一些、偶尔留下奇怪的一条。每条信息都可以改类别、锁定或删除。可选的本地模型提炼在[路线图](docs/zh/路线图.md)里。

**会操控我的浏览器、登录网站吗？** 不会，完全不碰你的账号。你导出或复制，MindFerry 读文件。

**加密吗？** 数据存在你的用户目录里，受系统本身的保护（建议开启全盘加密，Mac 叫 FileVault）。应用内加密在路线图上；[威胁模型](docs/zh/威胁模型.md)里如实写了取舍。

## 和其他项目比

「给 AI 加记忆」的好项目不少。MindFerry 只专注一件事：**普通人（不只是开发者）在自己电脑上，把已经在用的各家 AI 的「关于我」同步起来，并且每个 AI 单独设隐私规则。** 详见 [同类项目对比](docs/zh/同类项目对比.md)。

## 参与贡献

欢迎报 bug、加新的导入器、改翻译，见 [CONTRIBUTING.md](CONTRIBUTING.md)。**请不要在 issue 里附真实聊天记录**，用 [`examples/`](examples/) 里的虚构样例。

开发：`npm test`（Node 自带测试，零依赖）。架构说明：[docs/zh/设计说明.md](docs/zh/设计说明.md)。

## 许可证

[MIT](LICENSE)

<sub>关键词：同步 ChatGPT 和 Claude 的记忆、跨 AI 记忆、个人上下文、AI 资料卡、MCP 记忆服务器、本地优先、ChatGPT 导出、Claude 导出、Gemini Takeout、Grok、DeepSeek、Kimi、豆包、通义、Claude Code、Codex、Cursor。</sub>

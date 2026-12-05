[English](../en/quick-start.md) | 简体中文

# 快速上手

做完这一页，你手上会有一份从自己聊天记录里整理出来的「关于我」。交给任何 AI，它从第一句话起就认识你。大约 10 分钟，全程在你自己的电脑上。

碰到 Node.js、终端、MCP 这些词不明白？看[几个词的意思](faq.md#几个词的意思)。

## 1. 打开 MindFerry

**Mac**
1. 下载 [ZIP 压缩包](https://github.com/cmy515006420/mindferry/archive/refs/heads/main.zip)，双击解压。
2. 双击 `start-mac.command`，浏览器会打开 MindFerry。用的时候别关那个小的终端窗口。
3. 如果 macOS 提示无法验证这个文件：打开「系统设置 → 隐私与安全性」，往下拉，点「仍要打开」，再双击一次。

**Windows**
1. 下载 [ZIP 压缩包](https://github.com/cmy515006420/mindferry/archive/refs/heads/main.zip)，右键 →「全部解压缩」。
2. 双击 `start-windows.bat`，浏览器会打开 MindFerry。用的时候别关那个黑色窗口。
3. 如果出现「Windows 已保护你的电脑」：点「更多信息」→「仍要运行」。

**还没装 Node.js？** 启动文件会自动帮你打开 [nodejs.org](https://nodejs.org/zh-cn)。下载 **LTS** 版本，一路默认安装，再双击启动文件一次。

**Linux，或者你习惯用终端：** `npx -y github:cmy515006420/mindferry`（需要 Node.js 22 或更新版本）。

**界面是英文？** 点页面上的「中文」按钮；用命令行的话加上 `--lang zh`。

## 2. 把聊天记录拖进来

从 ChatGPT、Claude、Gemini、Grok 或 DeepSeek 导出聊天记录（[各家怎么导出](export-your-chats.md)），把文件拖到页面上。其他 AI（Kimi、豆包、通义等）：在网页上打开对话，全选、复制，点「粘贴一段对话」。

## 3. 接入或复制

- **装在电脑上的 AI**（Claude Code、Codex、Claude 桌面版、Cursor、Gemini CLI）：点「一键接入」，然后重启那个应用。问它一句「你知道我什么？」就能确认。
- **网页上的 AI**：点「复制给它」，按弹窗提示粘贴（ChatGPT 是粘贴到自定义指令）。给一个新 AI：打开「关于我」→「生成一份发给某个 AI」，选好用途，再点「复制」或「下载 .md」。

就这样。以后拖入新的导出文件，点「立即同步」，只会加进新的内容。

## 豆包、Kimi、通义千问怎么用

这几家没法直接导入，也接不进来，但照样能让它们认识你：

1. 在 MindFerry 里打开「关于我」→「生成一份发给某个 AI」，选「其他 / 新的 AI」和用途，点「复制」。
2. 在那个 AI 里开一个新对话，把复制的内容粘贴在最前面发出去。
3. 如果这个产品有「设置」或「自定义」之类的地方能写长期说明，也可以粘贴在那里，以后每次新对话都不用再贴。没有的话，就每次新对话开头贴一下。

想让 MindFerry 也知道你在这些 AI 里聊过什么：打开对话，全选、复制，点「粘贴一段对话」。

装好以后平时怎么用，看[日常怎么用](everyday.md)。有疑问看[常见问题](faq.md)；想要更多控制看[进阶用法](advanced.md)。

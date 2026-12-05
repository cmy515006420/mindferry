[English](../en/quick-start.md) | 简体中文

# 快速上手

**你会得到：** 一页根据你自己的聊天记录整理出来的「关于我」，交给任何 AI，它从第一句话起就认识你。大约 10 分钟，全部在你自己的电脑上完成。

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
- **网页上的 AI**：点「复制给它」，按弹窗提示粘贴（ChatGPT 是粘贴到自定义指令）。给一个新 AI：打开「关于我」→「生成一份发给新的 AI」，选好用途，再点「复制」或「下载 .md」。

就这样。以后拖入新的导出文件，点「立即同步」，只会加进新的内容。

有疑问看[常见问题](faq.md)；想要更多控制看[进阶用法](advanced.md)。

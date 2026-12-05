[English](../en/export-your-chats.md) | 简体中文

# 导出聊天记录

照着下面的表导出，你会拿到一个装着聊天记录的文件，拖到 MindFerry 页面上就行。现在导一次，以后想同步时再导。

各家菜单经常变。标了「未核实」的行来自第三方教程或旧页面，没有找到当前的官方帮助页，可能已经变了。路径最后一次核对是 2026 年 12 月。界面是中文时，菜单名会是对应的中文。

| AI | 在哪里 | 要多久 | 得到什么 | 官方说明 |
|---|---|---|---|---|
| ChatGPT | 头像 → 设置 → 数据管控 → 导出数据 → 导出 → 确认导出。Business、Enterprise、Healthcare 工作区不能导出。 | 邮件（或短信）发下载链接，最长 7 天。链接 24 小时后失效。 | 一个 `.zip`，整个拖进来。 | [help.openai.com](https://help.openai.com/en/articles/7260999) |
| Claude 网页版 | 设置 → 隐私 → 导出数据。只能在网页或桌面版操作，手机 App 不行。Team / Enterprise 需要管理员先打开。 | 稍等一会儿后邮件发链接。24 小时后失效，可能只能用一次。 | 一个或多个 `.zip`（对话和记忆），拖进来。 | [support.claude.com](https://support.claude.com/en/articles/9450526) |
| Gemini | 打开 [takeout.google.com](https://takeout.google.com) → 取消全选 → 勾选「我的活动」→「包含所有活动数据」→ 取消全选 → 只勾「Gemini Apps」。（单独的「Gemini」那一项只有 Gem。） | 通常几小时，最多几天。邮件发链接，或存到你的网盘。 | `.zip` 或 `.tgz`，把 zip 拖进来。 | [support.google.com](https://support.google.com/gemini/answer/16920332) |
| Grok | grok.com → 设置 → Data Controls → 下载，或 accounts.x.ai/data。**未核实。** | 未核实 | 一个数据文件（格式未核实），拖进来。 | [x.ai/legal/faq](https://x.ai/legal/faq) |
| DeepSeek | 设置 → 数据 → 导出数据。**未核实：没找到官方页面。** | 未核实 | 未核实。拖进来。 | 没找到 |
| Open WebUI（Ollama 等） | 设置 → 数据库 → 导出全部聊天。**可能已变。** | 立刻 | 一个 `.json` 文件，拖进来。 | [docs.openwebui.com](https://docs.openwebui.com/) |
| Kimi、豆包、通义千问 | 没找到官方导出步骤。**未核实。** | — | 改用下面的粘贴；让它们认识你，见[快速上手](quick-start.md#豆包kimi通义千问怎么用)。 | — |
| Microsoft Copilot（个人账号） | account.microsoft.com/privacy → Copilot → Copilot 应用活动历史 → 导出全部活动历史。 | 立刻 | 一个 `.csv` 文件。MindFerry 暂时读不了，请改用粘贴。 | [support.microsoft.com](https://support.microsoft.com/en-us/privacy/manage-your-copilot-activity-history-in-the-privacy-dashboard) |
| Meta AI | meta.ai → 头像 → 设置 → 数据和隐私 → 管理你的信息 → 下载你的信息。 | 邮件发链接，最长 30 天。 | HTML 或 JSON。没有和 MindFerry 测试过：认不出来的话请改用粘贴。 | [meta.com/help](https://www.meta.com/help/artificial-intelligence/1314808549771571/) |
| Le Chat（Mistral） | admin.mistral.ai/account/export → Export。产品可能已改名。 | 直接下载 | 没写格式。没有和 MindFerry 测试过。 | [help.mistral.ai](https://help.mistral.ai/en/articles/347623) |
| Perplexity | 账号设置 → Export my data，或发邮件给 Perplexity 的隐私团队。**未核实。** | 未核实 | 未核实 | 没找到 |

## 其他任何 AI：粘贴对话

1. 在 AI 的网页上打开那段对话。
2. 全选并复制（Mac 按 ⌘A ⌘C，Windows 按 Ctrl+A Ctrl+C）。
3. 在 MindFerry 里点「粘贴一段对话」，粘贴进去，选它来自哪个 AI。

单个对话保存成的网页（`.html`）、Markdown 或文本文件也可以直接拖进来。认不出来自哪个 AI 时，MindFerry 会问你。

不顺利？看[常见问题](faq.md#错误提示)。

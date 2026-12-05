English | [简体中文](../zh/export-your-chats.md)

# Export your chats

**What you'll get:** a file with your chat history that you drop onto the MindFerry page. Do it once now, and again whenever you want to sync.

Menus change often. Rows marked *unverified* come from third-party guides or older pages, not a current official help page, so they may have changed. Paths were last checked in December 2026.

| AI | Where to find it | How long | What you get | Official page |
|---|---|---|---|---|
| ChatGPT | Profile → Settings → Data controls → Export data → Export → Confirm export. Not available in Business, Enterprise or Healthcare workspaces. | Email (or text) with a link, up to 7 days. The link expires after 24 hours. | A `.zip`. Drop the whole zip in. | [help.openai.com](https://help.openai.com/en/articles/7260999) |
| Claude.ai | Settings → Privacy → Export data. Web or desktop app only, not mobile. On Team/Enterprise an owner must turn it on. | Email link after a short wait. Expires after 24 hours and may work only once. | One or more `.zip` files (chats and memories). Drop them in. | [support.claude.com](https://support.claude.com/en/articles/9450526) |
| Gemini | [takeout.google.com](https://takeout.google.com) → Deselect all → tick **My Activity** → "All activity data included" → Deselect all → tick **Gemini Apps**. (The separate "Gemini" item only holds Gems.) | Usually hours, at most a few days. Email link or saved to your cloud drive. | A `.zip` or `.tgz`. Drop the zip in. | [support.google.com](https://support.google.com/gemini/answer/16920332) |
| Grok | grok.com → Settings → Data Controls → download, or accounts.x.ai/data. *Unverified.* | *Unverified* | A data file (format unverified). Drop it in. | [x.ai/legal/faq](https://x.ai/legal/faq) |
| DeepSeek | Settings → Data → Export data. *Unverified: no official page found.* | *Unverified* | *Unverified.* Drop it in. | none found |
| Open WebUI (Ollama etc.) | Settings → Database → Export all chats. *May have changed.* | Instant | A `.json` file. Drop it in. | [docs.openwebui.com](https://docs.openwebui.com/) |
| Kimi, Doubao, Qwen | No official export steps found. *Unverified.* | — | — | — |
| Microsoft Copilot (personal) | account.microsoft.com/privacy → Copilot → Copilot app activity history → Export all activity history. | Instant | A `.csv` file. MindFerry can't read it yet: paste chats instead. | [support.microsoft.com](https://support.microsoft.com/en-us/privacy/manage-your-copilot-activity-history-in-the-privacy-dashboard) |
| Meta AI | meta.ai → profile → Settings → Data & privacy → Manage your information → Download your information. | Email link, up to 30 days. | HTML or JSON. Not tested with MindFerry: if it isn't recognized, paste chats instead. | [meta.com/help](https://www.meta.com/help/artificial-intelligence/1314808549771571/) |
| Le Chat (Mistral) | admin.mistral.ai/account/export → Export. The product may have been renamed. | Direct download | Format not stated. Not tested with MindFerry. | [help.mistral.ai](https://help.mistral.ai/en/articles/347623) |
| Perplexity | Account settings → Export my data, or an email to Perplexity's privacy team. *Unverified.* | *Unverified* | *Unverified* | none found |

## Any other AI: paste a chat

1. Open the conversation on the AI's website.
2. Select all and copy (⌘A ⌘C on a Mac, Ctrl+A Ctrl+C on Windows).
3. In MindFerry, click **Paste a conversation**, paste, and pick which AI it's from.

A single saved chat page (`.html`), Markdown or text file works too. If MindFerry can't tell which AI a file came from, it asks you.

Something not working? See the [FAQ](faq.md#error-messages).

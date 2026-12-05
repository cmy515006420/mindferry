English | [简体中文](../zh/quick-start.md)

# Quick start

**What you'll get:** a short "About me" page built from your own chats, which you can hand to any AI so it knows you from the first message. About 10 minutes, all on your computer.

Not sure what Node.js, a terminal or MCP is? See [a few words explained](faq.md#a-few-words-explained).

## 1. Open MindFerry

**Mac**
1. Download the [ZIP](https://github.com/cmy515006420/mindferry/archive/refs/heads/main.zip) and double-click it to unzip.
2. Double-click `start-mac.command`. Your browser opens MindFerry. Keep the small terminal window open while you use it.
3. If macOS says it can't check the file: open **System Settings → Privacy & Security**, scroll down, click **Open Anyway**, then double-click the file again.

**Windows**
1. Download the [ZIP](https://github.com/cmy515006420/mindferry/archive/refs/heads/main.zip), right-click it → **Extract All**.
2. Double-click `start-windows.bat`. Your browser opens MindFerry. Keep the black window open while you use it.
3. If Windows shows "Windows protected your PC": click **More info** → **Run anyway**.

**No Node.js yet?** The launcher opens [nodejs.org](https://nodejs.org/) for you. Download the **LTS** version, install it with the default options, then double-click the launcher again.

**Linux, or you like terminals:** `npx -y github:cmy515006420/mindferry` (needs Node.js 22 or newer).

## 2. Drop your chats in

Download your chat history from ChatGPT, Claude, Gemini, Grok or DeepSeek ([how, for each AI](export-your-chats.md)) and drag the file onto the page. For any other AI, open a chat on its website, select all, copy, and click **Paste a conversation**.

## 3. Connect or copy

- **AI apps on your computer** (Claude Code, Codex, Claude Desktop, Cursor, Gemini CLI): click **Connect**, then restart that app. Ask it "What do you know about me?" to check.
- **AI websites**: click **Copy for it** and paste where the dialog tells you (for ChatGPT, its custom instructions). For a new AI, go to **About me** → **Make one for an AI**, pick what it's for, then **Copy** or **Save as a file**.

That's it. Later, drop in a fresh export and click **Sync now**; only what's new is added.

Day to day, see [Everyday use](everyday.md). Questions? See the [FAQ](faq.md). Want more control? See [Advanced](advanced.md).

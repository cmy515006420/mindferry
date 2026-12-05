# User guide

MindFerry keeps one picture of "you" for all your AIs. The rhythm is simple: **sync once, chat separately, sync again later.**

- [Install](#install)
- [Export your chats](#export-your-chats)
- [First sync](#first-sync)
- [Give it back to your AIs](#give-it-back-to-your-ais)
- [Sharing rules](#sharing-rules)
- [Later: sync again](#later-sync-again)
- [Review and fix facts](#review-and-fix-facts)
- [Troubleshooting](#troubleshooting)

## Install

1. Install **Node.js 22 or newer** from [nodejs.org](https://nodejs.org/) (the "LTS" button). Accept all defaults.
2. Start MindFerry, either way:
   - **Terminal:** `npx -y github:cmy515006420/mindferry`
   - **No terminal:** download the repository ZIP (green **Code** button → **Download ZIP**), unzip, double-click `start-mac.command` (Mac) or `start-windows.bat` (Windows). If macOS says it can't check the app: open **System Settings → Privacy & Security**, scroll down and click **Open Anyway** (on older macOS: right-click the file → **Open**).
3. Your browser opens `http://127.0.0.1:7788`. Keep the terminal window open while you use MindFerry; close it (or press Ctrl+C) to stop.

Want to look around first? Click **Try it with sample data** on the first screen. The samples are removed automatically when you import your own chats (or click **Clear samples and start**).

## Export your chats

You only need to do this the first time and then whenever you want to sync again. Menus change from time to time; look under *Settings → Data / Privacy*.

| AI | Steps |
|---|---|
| ChatGPT | Settings → Data controls → **Export data**. You get an email with a link; download the `.zip`. Drop the whole zip in. |
| Claude (claude.ai) | Settings → Privacy → **Export data**. Download the zip from the email and drop it in. It includes your Claude memories. |
| Gemini | Go to [takeout.google.com](https://takeout.google.com), click *Deselect all*, tick only **My Activity**, and in its options choose only **Gemini Apps**. Export, download, drop the zip in. |
| Grok | Grok settings → Data → **Download your data**. Drop the file in. |
| DeepSeek | Settings → Data → **Export all chats**. Drop the file in. |
| Open WebUI (Ollama etc.) | Settings → Database → **Export all chats** (JSON). Drop it in. |
| Kimi, Doubao, Qwen, anything else | Open a conversation, right-click the text → Select All → Copy (or ⌘A ⌘C / Ctrl+A Ctrl+C), then click **Paste a conversation** in MindFerry and pick which AI it is from. |

A single conversation also works: a saved web page (`.html`), Markdown or text. If MindFerry can't tell which AI a file came from, it asks you.

## First sync

Drop the files onto the big box (or anywhere on the page). For each file MindFerry:

1. reads every message (only on your computer),
2. picks out the sentences where you talk about yourself ("I'm a nurse", "我住在上海", "please keep answers short"),
3. sorts them into categories, marks sensitive ones, masks ID/card numbers and keys,
4. merges duplicates and, if two facts contradict ("I live in Austin" → "I moved to Denver"), keeps the newer one and shows you the change.

The home page then shows **How each AI sees you** — what each AI had learned on its own. After a sync, all of them can get all of it (as your rules allow).

## Give it back to your AIs

**Web AIs** (ChatGPT, Claude.ai, Gemini, Grok, DeepSeek, Kimi…): click **Copy for it** on the AI's card. The dialog tells you where to paste — for ChatGPT, *Settings → Personalization → Custom instructions*; for Claude, *Settings → Profile preferences* or a Project's instructions; otherwise just paste it as the first message of a new chat.

**Local AIs** (Claude Code, Codex, Claude Desktop, Gemini CLI, Cursor): click **Connect** once and restart that app. It now reads your card at the start of a conversation and saves new facts you tell it. Details and manual setup: [Connecting local AIs](CONNECT_LOCAL_AIS.md).

## Sharing rules

Open **Sharing** and pick one of three for each AI. You do it once; everything after that is automatic.

| Choice | What the AI gets |
|---|---|
| **Summary** (default) | Safe facts only: who you are, work, skills, projects, preferences, how you like answers, city. |
| **Custom** | Tick the categories yourself, choose the highest sensitivity, whether "uncertain" facts go too, the card length and language. |
| **Everything** | All facts including health and money, **and** it may search your past conversations from other AIs. Only for an AI you fully trust. |

ID/passport/card numbers, API keys and passwords are never shared under any rule. Facts you mark **Never share** stay private too.

On any AI's card you can **Pause sharing** (it gets nothing until you resume) and see its **Access log** — every time it read your card, searched, or read a conversation.

## Later: sync again

Chat as usual. Whenever you like — every few days, weekly — export again (or paste the chats that matter) and drop them in. Only new messages are processed. Click **Sync now** or choose **Auto-sync** (hourly to weekly) while MindFerry is open. To sync with the window closed, see [examples/scheduler](../../examples/scheduler/).

Each AI's card shows when it was last synced, how many facts came from it, and how many new facts are waiting for it.

## Review and fix facts

**Memory → Facts** lists everything. Change a category or sensitivity from the dropdowns, click **Never share** to lock a fact, or **Delete** it. Switch the filter to *Replaced by newer* to see old versions.

**Memory → Conversations** searches every message you imported, including the AIs' replies.

**Settings** shows where your data lives, the global access log, and **Delete everything**.

## Troubleshooting

MindFerry's error messages always say what happened and what to do next. The common ones:

| Message | What to do |
|---|---|
| "Port 7788 is in use" | Another program uses that port. Run `npx -y github:cmy515006420/mindferry start --port 7799`. |
| "No conversations found in this file" | Drop the official export `.zip` itself, or the `conversations.json` inside it. For a single chat, paste the text. |
| "The zip file is damaged or incomplete" | The download didn't finish. Download the export again. |
| "This archive uses the large ZIP64 format" | Unzip it yourself and drop the `conversations.json` inside. |
| "MindFerry is not running" (in the page) | You closed the terminal. Start MindFerry again and refresh the page. |
| A local AI doesn't seem to know you | Restart that app after connecting. Ask it: "call memory_pull and tell me what you know about me". Check the **Access log**. |

Still stuck? Open an issue — but please **don't attach real chats**; describe the problem or use the fake samples in `examples/`.

<div align="center">

<img src="src/ui/static/logo.svg" width="72" alt="MindFerry logo">

# MindFerry

**Sync what your AIs know about you — ChatGPT, Claude, Gemini, Grok, DeepSeek, Claude Code, Codex, Cursor — locally.**

Sync once. Chat separately. Sync again later.

[中文](README.zh-CN.md) · [User guide](docs/en/USER_GUIDE.md) · [Connect local AIs](docs/en/CONNECT_LOCAL_AIS.md) · [Privacy](docs/en/PRIVACY.md) · [Threat model](docs/en/THREAT_MODEL.md)

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Node >= 22](https://img.shields.io/badge/node-%E2%89%A522-339933) ![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen) ![MCP server](https://img.shields.io/badge/MCP-server-6f42c1) ![Local-first](https://img.shields.io/badge/data-stays%20on%20your%20computer-orange)

<img src="docs/images/demo-en.gif" width="860" alt="MindFerry demo with a made-up person: drop chat exports, see how each AI sees you, copy a context card, review facts, choose what each AI may see">

</div>

## Quick start

You need **Node.js 22 or newer** ([nodejs.org](https://nodejs.org/), pick "LTS"). Never used a terminal? Option B needs none — or ask someone to do this first step with you; after that everything happens in the browser.

**Option A — one command (Mac, Windows, Linux):**

```bash
npx -y github:cmy515006420/mindferry
```

A page opens in your browser at `http://127.0.0.1:7788`. That's MindFerry. Nothing is uploaded anywhere.

**Option B — no terminal:** download this repository as a ZIP (green **Code** button → **Download ZIP**), unzip it, then double-click **`start-mac.command`** (Mac — if macOS says it can't check the app: open **System Settings → Privacy & Security**, scroll down, click **Open Anyway**) or **`start-windows.bat`** (Windows).

**Just looking?** Run `npx -y github:cmy515006420/mindferry demo` — it loads a made-up person and touches none of your data. Or click **Try it with sample data** on the first screen.

## The problem

You told ChatGPT you're a frontend engineer. You told Claude you moved to Denver. You told Gemini you're vegetarian. Each AI knows a different slice of you, and you keep repeating yourself.

**MindFerry** is a small, open-source app that runs on your own computer. It reads the chat exports you already have, pulls out the facts *about you*, and gives every AI the same picture — following rules you set once per AI. Sensitive things (health, money, ID numbers, other people) are **not shared by default**.

| | Without MindFerry | With MindFerry |
|---|---|---|
| A new AI or a new chat | Starts from zero | Gets your context card in one paste (web AIs) or automatically (local AIs over MCP) |
| You moved / changed jobs | Every AI keeps the old fact | The newer fact wins everywhere; the change is shown to you |
| Privacy | Each vendor keeps its own memory | Everything stays on your computer; you choose per AI what it may see |
| Your old conversations | Locked inside each website | Searchable in one place, and (only if you allow it) by your coding agent |

## How to use it (3 steps)

1. **Drop in your chats.** Drag the official export from ChatGPT / Claude / Gemini / Grok / DeepSeek onto the page — or copy one conversation from any AI's website and click **Paste a conversation**. ([How do I export?](docs/en/USER_GUIDE.md#export-your-chats))
2. **Look at "How each AI sees you".** MindFerry sorts the facts, removes duplicates, marks sensitive ones, and resolves contradictions (newer wins, and it tells you).
3. **Send it back.**
   - **Web AIs** (ChatGPT, Claude.ai, Gemini, Grok, DeepSeek, Kimi, Doubao, Qwen…): click **Copy for it** and paste the card into that AI's custom instructions or the first message.
   - **Local AIs** (Claude Code, Codex, Claude Desktop, Gemini CLI, Cursor, any MCP client): click **Connect** once. From then on they read and save your facts by themselves over MCP.

Later, chat as usual. When you feel like it (or on a schedule), click **Sync now** — only what's new is processed.

<table>
<tr>
<td><img src="docs/images/home-en.png" alt="Home: how each AI sees you, and your AIs"></td>
<td><img src="docs/images/rules-en.png" alt="Sharing rules: Summary, Custom or Everything per AI"></td>
</tr>
<tr>
<td><img src="docs/images/card-en.png" alt="A context card ready to paste into ChatGPT"></td>
<td><img src="docs/images/memory-en.png" alt="All facts with category, sensitivity and source"></td>
</tr>
</table>

## What it supports

| AI | How it gets in | How it gets out |
|---|---|---|
| ChatGPT | Official export `.zip` / `conversations.json`, a saved chat page, or pasted text | Copy card → Custom instructions |
| Claude (claude.ai) | Official export `.zip` (chats + memories), or pasted text | Copy card → Profile preferences / Project |
| Gemini | Google Takeout "My Activity → Gemini Apps", or pasted text | Copy card → first message / Gem |
| Grok | Grok data export, or pasted text | Copy card |
| DeepSeek | Official export, or pasted text | Copy card |
| Kimi, Doubao, Qwen and other web AIs | Pasted text (select all → copy → paste) | Copy card |
| Open WebUI / Ollama | Open WebUI "Export all chats" JSON | Copy card |
| Claude Code, Codex, Claude Desktop, Gemini CLI, Cursor | **MCP**: they push facts themselves | **MCP**: they pull your card at the start of a chat |
| Any MCP client (Cline, Continue, Goose, Windsurf, Grok bots…) | MCP | MCP — config snippet on the Connect page |

Want another one? Adapters are small — see [docs/en/ADAPTERS.md](docs/en/ADAPTERS.md).

## Privacy, in plain words

- **Your data never leaves your computer.** MindFerry has no server, no account, no telemetry, and makes no network requests. Data lives in `~/.mindferry`.
- **Nothing sensitive is shared unless you say so.** Health, money, ID numbers, other people, contact details and anything MindFerry isn't sure about stay private by default.
- **Secrets are masked before they are even saved**: ID/passport/card numbers, API keys and passwords become placeholders like `[ssn:••••20]` and can never be shared.
- **You choose per AI**: *Summary* (default), *Custom*, or *Everything* (only for an AI you fully trust — it may also search your past conversations).
- **You can see who took what**: every read by every AI is logged; pause any AI with one click; delete everything with one button.

Details: [Privacy](docs/en/PRIVACY.md) · [Threat model](docs/en/THREAT_MODEL.md) (including what MindFerry does *not* protect against).

## For AI agents and MCP clients

MindFerry is a local **MCP server** (stdio). Start it with `mindferry mcp --client <id>`; `mindferry connect claude-code|codex|claude-desktop|gemini-cli|cursor` registers it for you (with a backup, undo with `mindferry disconnect …`).

| Tool | What it does |
|---|---|
| `memory_pull` | The user's profile card, filtered by the rule they set for you, plus what's new since your last pull. Call it at the start of a conversation. |
| `memory_push` | Save durable facts the user tells you (`{"items":[{"text":"I prefer concise answers"}]}`). Other AIs get them at the next sync. |
| `memory_search` | Search facts — and the user's past conversations from other AIs, only if they gave you *Everything*. |
| `memory_read_conversation` | Read one past conversation found by search (*Everything* only). |
| `memory_status` | Last sync time, counts, and what you are allowed to see. |

Manual config for any MCP client:

```json
{ "mcpServers": { "mindferry": { "command": "npx", "args": ["-y", "github:cmy515006420/mindferry", "mcp", "--client", "other-mcp"] } } }
```

See [AGENTS.md](AGENTS.md) and [llms.txt](llms.txt) if you are an agent setting this up for a user.

## Command line

```text
mindferry                      open MindFerry (a local page in your browser)
mindferry demo                 try it with a made-up person — your data is untouched
mindferry import <file>        import an export or a single chat (.zip .json .html .md .txt)
mindferry sync                 run one sync
mindferry status               last sync time and counts per AI
mindferry card <ai>            print an AI's context card
mindferry connect <ai>         connect a local AI app (reversible)
mindferry disconnect <ai>      undo connect
```

Scheduled sync without the window open: see [examples/scheduler](examples/scheduler/) (macOS launchd / cron).

## FAQ

**Does it use an LLM to extract facts?** No. Extraction is rule-based and runs offline, so it's fast, free and private, but it will miss some facts and occasionally keep an odd one. You can edit, re-categorize, lock or delete any fact. An optional local-model extractor is on the [roadmap](docs/en/ROADMAP.md).

**Does it control my browser or log into websites?** No. It never touches your accounts. You export or copy, MindFerry reads the file.

**Is it encrypted?** Files are stored in your user folder with your OS's normal protection (we recommend full-disk encryption). App-level encryption is on the roadmap; the [threat model](docs/en/THREAT_MODEL.md) explains the trade-offs honestly.

**Which languages?** The app and docs are in English and Chinese; extraction understands both.

## How it compares

There are several good "memory for AI" projects. MindFerry's focus is narrow: **a person (not a developer) syncing their own context across the AIs they already use, locally, with per-AI privacy rules.** See [docs/en/COMPARISON.md](docs/en/COMPARISON.md) for an honest comparison.

## Contributing

Bug reports, new importers and translations are very welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Please never attach real chat exports to issues; use the fake samples in [`examples/`](examples/).

Development: `npm test` (Node's built-in test runner, zero dependencies). Architecture: [docs/en/DESIGN.md](docs/en/DESIGN.md).

## License

[MIT](LICENSE)

<sub>Keywords: sync ChatGPT and Claude memory, cross-AI memory, personal context, AI profile, MCP memory server, local-first, ChatGPT export, Claude export, Gemini Takeout, Grok, DeepSeek, Claude Code, Codex, Cursor, Gemini CLI.</sub>

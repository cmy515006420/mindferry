# Roadmap

> 中文：[../zh/路线图.md](../zh/路线图.md)

## v0.2 (now)

- **About me**: a short profile in six parts, built only from what you said; sensitive categories never go in; leave out any line.
- **Profile generator** for web AIs and new AIs: target + purpose, sensible ticks, live preview with length, auto-shortened to fit, copy or download, remembered per AI.
- **Just what it needs**: per-AI defaults (no location for coding agents) and step-by-step MCP tools (`get_user_profile`, `memory_browse`, …).
- **Undo and recovery**: sync summary with undo, restore deleted facts, 7-day recoverable copy after deleting everything, export to Markdown / JSON / an Obsidian or Logseq vault.
- **Optional web connection** for AI websites with custom MCP connectors (off by default, per-AI tokens, read-only by default).
- CLI: `profile`, `items`, `undo`, `export`. Smoke test in CI on macOS, Windows and Linux.

## v0.1

- Importers for ChatGPT, Claude (chats + memories), Gemini (Takeout), Grok, DeepSeek and Open WebUI; pasted chats from any AI.
- Rule-based extraction (English and Chinese), secret masking, newer-wins merging.
- Per-AI rules, pause, access log, local MCP server, one-click connect for Claude Code, Codex, Claude Desktop, Gemini CLI and Cursor.

## Next

- **Dedicated importers for more vendors**: Microsoft Copilot (CSV), Meta AI, Le Chat, Perplexity, Kimi, Doubao, Qwen, once their export formats can be checked with made-up samples.
- **Optional local-model extraction** for better recall. Still nothing leaves the computer.
- **Encryption at rest** with a passphrase, using Node's built-in crypto only.
- **Docker image** for people who run their tools in containers.
- **Several devices** through a sync folder you already own (iCloud Drive, Dropbox, Syncthing…), with safe merging.
- **npm package and MCP Registry listing**, so installing is one short command.
- Testing the web connection with each vendor that supports custom connectors, and moving the ones that work to "Dedicated".

Ideas and votes are welcome in issues.

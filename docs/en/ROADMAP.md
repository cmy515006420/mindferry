# Roadmap

> 中文：[../zh/路线图.md](../zh/路线图.md)

## v0.1 (now)

- Import: ChatGPT, Claude (chats + memories), Gemini (Takeout), Grok, DeepSeek, Open WebUI exports; single chats as saved pages, Markdown, text, or pasted text from any AI (Kimi, Doubao, Qwen…).
- Rule-based extraction and classification (Chinese + English), secret masking, newer-wins merging with visible conflicts.
- Per-AI rules (Summary / Custom / Everything), pause, access log, "never share", delete everything.
- Local MCP server with pull / push / search / read / status; one-click connect for Claude Code, Codex, Claude Desktop, Gemini CLI, Cursor (with backups and undo).
- Local web UI in English and Chinese; demo mode; auto-sync while open; scheduler examples.

## Next

- **npm package and MCP Registry listing** (`npx mindferry`, one-line install in MCP clients).
- **Optional local-model extraction** via Ollama for better recall — still nothing leaves the computer.
- **App-level encryption at rest** with a passphrase (using Node's built-in crypto only).
- **Remote MCP entry for web AIs that support connectors** (e.g. Claude.ai, ChatGPT), through a tunnel the user controls, with the same per-AI rules.
- More importers: Perplexity, Microsoft Copilot, Mistral Le Chat, Poe, Character.AI; Cline / Cursor chat history.
- Per-category merge policies and a better "what changed since last sync" view.
- A desktop wrapper (tray icon, auto-start) for people who never want to see a terminal.

Ideas and votes are welcome in issues.

# Changelog

## 0.2.0 (2026-12-05)

### Added

- **About me**: a short profile in six parts (who I am; how I work and like answers; what I'm working on; goals; tools and skills; what I don't like), built only from what the user said. Health, money, ID numbers, contact details and other people never go in, and any line can be left out. New **About me** tab and `mindferry profile [ai]`.
- **Profile generator** for web AIs and any new AI: pick the target and a purpose (Everything / Work / Coding / Study / Life); items are ticked automatically, sensitive ones are left unticked with the reason; live preview with length; auto-shortened to fit (1,500 characters for ChatGPT custom instructions); **Copy** or **Download .md**; choices remembered per AI; new items marked.
- **Step-by-step MCP tools**: `get_user_profile` (start here: a few hundred tokens plus a catalog) and `memory_browse` (one category), alongside `memory_pull`, `memory_search`, `memory_read_conversation`, `memory_push` and `memory_status`.
- **Sync summary** after every sync or import ("N new · Y AIs will get them · Z private facts kept on this computer") with **Undo this sync**; `mindferry undo`.
- **Recovery**: deleted facts can be restored from **Recently deleted**; **Delete everything** keeps a recoverable copy for 7 days unless **Delete for good**.
- **Delete for good** for one fact (**Memory → Recently deleted**): removes the fact, and its sentence from the local chat archive and from the last-good copy. Cannot be undone.
- **Export everything** as Markdown or JSON, or `mindferry export <folder>` for an Obsidian / Logseq vault.
- **Optional web connection** (off by default) so AI websites that support custom MCP connectors can fetch memory themselves: per-AI address with a long random token, read-only by default (saving can be allowed per AI), rate-limited, logged, **Turn off** anytime; stays on for 1 hour, 4 hours, 1 day or until MindFerry closes, and always ends when MindFerry closes. A public HTTPS address via a Cloudflare quick tunnel if `cloudflared` is installed. Only the MCP endpoint is exposed.
- CLI commands: `profile`, `items`, `undo`, `export`, `forget [--for-good]`, `restore`, `lock` / `unlock`, `pause` / `resume`, `rule <ai> summary|everything`, `conflicts`.
- Smoke test in CI on macOS, Windows and Linux.

### Fixed

- **Copy** buttons say when they worked; if the browser blocks copying, the text is selected so you can press Ctrl+C / ⌘C.
- **Connect** shows which config file changed and where its backup is.
- **Let a connected AI help tidy up**: each sentence is checked against that AI's own rule and blanked if it couldn't receive it; web AIs can't be the organizer; a paused AI is refused.
- Religion, politics, sexuality, criminal record and immigration status are treated as sensitive; more medicine and health words are recognised.
- **Delete for good** also covers AI replies that repeat the words, copies kept by **Delete everything**, and later imports of the same sentence.
- One-click connect for Claude Code works when a custom data folder is set; `.ndjson` files import; `--data=dir` style flags work and unknown flags are refused.
- Extraction: lead-ins ("Actually…", 其实…), Chinese changes (我不吃素了, 搬到…), quoted documents and role-play, compound sentences.
- Chinese extraction picks up much more: hometown (老家), "I'm not…" (不是/不再), weekday routines (每周三…), reply rules (以后…用…, 别用表格), "我觉得我…"; small talk, shopping tasks and filler (lol, 笑死) are ignored.
- **Make one for an AI**: Copy and Save as a file wait for the preview to finish, so they always match what you see.
- Picking an AI to help tidy up now shows what it will read and asks first.
- **About me** sections share their room, and a section that still has more says so ("+N more").
- `mindferry --help` and other read-only commands no longer create an empty data folder.
- **Web connection**: every call inside a JSON-RPC batch counts toward the rate limit, and batches are capped at 20 calls.
- If `store.json` is damaged, MindFerry falls back to the last-good copy instead of starting empty.
- **About me**: lines are in the first person, duplicates are merged, and time-bound lines carry their date.
- Passing states ("I'm tired today") are no longer saved as facts about you.
- "I'm not X anymore" replaces the older "I'm X".

### Changed

- **Auto-sync** choices: off, hourly, every 6 hours, daily or weekly.
- **Per-AI defaults, "just what it needs"**: coding agents (Claude Code, Codex, Cursor, Gemini CLI) no longer get location; chat AIs get the general safe set; **Everything** is still one click.
- Documentation reorganized: English first, a one-page Quick Start per language, an export table with official links, Advanced and FAQ pages. The old user guide and "connect local AIs" pages were replaced by these.

## 0.1.0 (2026-12-05)

First public release.

- Import official exports from ChatGPT, Claude (chats and memories), Gemini (Google Takeout), Grok, DeepSeek and Open WebUI; single chats as saved pages, Markdown or text; pasted chats from any AI.
- Offline, rule-based extraction of facts about the user in English and Chinese; categories and sensitivity levels; secrets masked before saving.
- Incremental sync: newer statements win, conflicts are shown, re-imports add nothing.
- Per-AI rules (Summary / Custom / Everything), pause, "never share", access log, delete everything.
- Local MCP server (`memory_pull`, `memory_push`, `memory_search`, `memory_read_conversation`, `memory_status`).
- One-click connect with backup and undo for Claude Code, Codex, Claude Desktop, Gemini CLI and Cursor.
- Local web UI in English and Chinese with "How each AI sees you", copyable context cards, demo mode and auto-sync.
- Double-click launchers for macOS and Windows.

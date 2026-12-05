# Design

> 中文：[../zh/设计说明.md](../zh/设计说明.md)

## Principles

1. **One rhythm.** Sync once, chat separately, sync again later. Every feature fits that loop.
2. **The user sets rules once per AI, never approves fact by fact.**
3. **Just what it needs.** Each AI gets the smallest useful slice by default, and reads step by step instead of taking everything.
4. **Local only.** No server, no account, zero runtime dependencies, Node.js ≥ 22. The optional web connection is off by default and exposes only the MCP endpoint.
5. **Private by default.** Sensitive and uncertain facts stay home unless the user widens a rule.
6. **Anyone can use it.** Plain words, both languages, every error says what to do next, nothing destructive without a confirmation and a way back.

## Data flow

```
 exports / pasted chats            MCP push (Claude Code, Codex, …)
            │                                   │
            ▼                                   ▼
   importers/*  ──messages──▶  archive.jsonl (masked, searchable)
            │
            └──self-statements──▶ inbox ──sync()──▶ facts (classified, merged)
                                                        │
                                       per-AI rule ─────┤
                                                        ▼
             "About me" profile · profile generator · context card · search
                    │                       │                        │
          copy / download (web)    stdio MCP (local apps)    web connection (HTTP MCP, optional)
```

## Modules

| Path | Role |
|---|---|
| `src/core/store.mjs` | JSON store, cross-process lock, atomic writes, corruption recovery |
| `src/core/text.mjs` | Normalization, hashing, secret masking, contact detection |
| `src/core/extract.mjs` | Picks self-statements out of messages (English and Chinese), splits clauses, drops requests, questions and hypotheticals; slot detection for contradictions |
| `src/core/classify.mjs` | Category and sensitivity per fact |
| `src/core/merge.mjs` | Deduplicate; the newer statement for the same slot wins; conflicts flagged; stale imports kept as history |
| `src/core/rules.mjs` | Presets (Summary / Custom / Everything) and per-AI defaults: coding agents get no location, chat AIs get the general safe set |
| `src/core/profile.mjs` | The "About me" profile: six sections (who I am; how I work and like answers; what I'm working on; goals; tools and skills; what I don't like), built only from what the user said; health, money, IDs, contact details and other people never go in; lines can be left out |
| `src/core/generator.mjs` | Profile generator for web AIs and new AIs: target + purpose (Everything / Work / Coding / Study / Life), default ticks with reasons for what's held back, auto-shortening to a length limit (1,500 characters for ChatGPT custom instructions) |
| `src/core/card.mjs` | Context card text, by category, within a length limit |
| `src/core/archive.mjs` | Append-only message archive with word and CJK-bigram search |
| `src/core/export.mjs` | Export as one Markdown file, JSON, or a folder of notes (Obsidian / Logseq vault) |
| `src/core/hub.mjs` | The API: `ingest`, `submit`, `sync`, `undoSync`, `pull`, `profile`, `browse`, `search`, rules, pause, trash and restore, wipe with a recoverable copy, access log |
| `src/importers/` | Export parsers (ChatGPT, Claude, Gemini, Grok, DeepSeek, Open WebUI, transcripts, saved pages) and a minimal ZIP reader |
| `src/mcp/server.mjs` | MCP tools and the stdio server, one fixed client id per process |
| `src/remote.mjs` | Optional web connection: HTTP MCP endpoint with per-AI tokens, read-only by default, rate limit, optional Cloudflare quick tunnel |
| `src/connect.mjs` | One-click connect/disconnect with backups |
| `src/ui/` | Local web UI (vanilla JS, no build step) and its HTTP server |

## Sync semantics

- **Incremental.** Imports and pushes go to an inbox; `sync()` processes only the inbox. Re-importing the same export adds nothing (messages are de-duplicated by content hash).
- **Newer wins.** Facts about the same "slot" (where you live, your job, your name…) are compared by when they were said, not when they were imported. A newer statement replaces the older one, which is kept as *replaced* and shown to the user once. Importing an *older* export later doesn't overwrite newer facts.
- **Reversible.** Each sync ends with a summary (new facts, how many AIs will get them, how many private facts stay home) and can be undone. Deleted facts go to a trash and can be restored. Deleting everything keeps a copy for 7 days unless the user deletes it for good.
- **Per-AI delivery.** Each AI has its own "delivered" set, so it can be told what's new *for that AI*.

## Reading step by step

An AI shouldn't load the user's whole memory to answer one question. The MCP tools are layered:

1. `get_user_profile`: a few hundred tokens plus a catalog of categories the AI may read.
2. `memory_browse` (one category) or `memory_search` (a few words) when the task needs more.
3. `memory_read_conversation` only with **Everything** access and only when exact words matter.

`memory_pull` still returns the whole card in one go for clients that prefer that.

## Why rule-based extraction?

It runs anywhere, instantly, offline and for free, and no LLM is needed, so the user's chats don't have to go to any model. The cost is recall: it misses facts phrased unusually. Two optional smart tiers help with that, both off by default: **Tidy up with my local model** (`src/core/llm.mjs`, Ollama or LM Studio at `127.0.0.1` only), and **Let a connected AI help tidy up**, where one AI the user picks reads not-yet-tidied messages in batches over MCP and saves what it finds with `memory_push`. Unless that AI has **Everything**, private sentences are blanked before it reads them.

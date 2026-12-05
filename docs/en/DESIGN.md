# Design

> 中文：[../zh/设计说明.md](../zh/设计说明.md)

## Principles

1. **One rhythm.** Sync once, chat separately, sync again later. Every feature fits that loop.
2. **The user sets rules once per AI, never approves fact by fact.**
3. **Local only.** No server, no account, zero runtime dependencies, Node.js ≥ 22.
4. **Private by default.** Sensitive and uncertain facts stay home unless the user widens a rule.
5. **Anyone can use it.** Plain words, both languages, every error says what to do next, nothing irreversible without a confirmation and an undo.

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
                                  context card / delta / search results
                                       │                     │
                              copy & paste (web)     memory_pull (MCP)
```

## Modules

| Path | Role |
|---|---|
| `src/core/store.mjs` | JSON store, cross-process lock, atomic writes, corruption recovery |
| `src/core/text.mjs` | Normalization, hashing, secret masking, contact detection |
| `src/core/extract.mjs` | Picks self-statements out of messages (zh + en), splits clauses, drops requests/questions/hypotheticals; slot detection for contradictions |
| `src/core/classify.mjs` | Category and sensitivity per fact |
| `src/core/merge.mjs` | Deduplicate; newer statement for the same slot wins; conflicts flagged; stale imports kept as history |
| `src/core/rules.mjs` | Presets (Summary / Custom / Everything) and what each AI may receive |
| `src/core/card.mjs` | Context card text, by category, within a length limit |
| `src/core/archive.mjs` | Append-only message archive with word + CJK-bigram search |
| `src/core/hub.mjs` | The API: `ingest`, `submit`, `sync`, `pull`, `search`, rules, pause, access log, wipe |
| `src/importers/` | Export parsers (ChatGPT, Claude, Gemini, Grok, DeepSeek, Open WebUI, transcripts, saved pages) and a minimal ZIP reader |
| `src/mcp/server.mjs` | stdio MCP server, one fixed client id per process |
| `src/connect.mjs` | One-click connect/disconnect with backups |
| `src/ui/` | Local web UI (vanilla JS, no build step) and its HTTP server |

## Sync semantics

- **Incremental.** Imports and pushes go to an inbox; `sync()` processes only the inbox. Re-importing the same export adds nothing (messages are de-duplicated by content hash).
- **Newer wins.** Facts about the same "slot" (where you live, your job, your name…) are compared by when they were said, not when they were imported. A newer statement replaces the older one, which is kept as *replaced* and shown to the user once. Importing an *older* export later doesn't overwrite newer facts.
- **Per-AI delivery.** Each AI has its own "delivered" set, so `memory_pull` can say what's new *for that AI*.

## Why rule-based extraction?

It runs anywhere, instantly, offline and for free, and the user's chats never go to a model. The cost is recall: it misses facts phrased unusually. The roadmap has an optional local-model extractor (Ollama) that keeps everything on the machine.

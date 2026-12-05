# How MindFerry compares

> 中文：[../zh/同类项目对比.md](../zh/同类项目对比.md)

"Memory for AI" covers very different tools. This page is meant to help you pick the right one, including when that isn't MindFerry.

| | Built-in memory (ChatGPT, Claude, Gemini…) | Developer memory layers (mem0, Letta, Zep…) | MCP memory servers (e.g. the reference "memory" server) | Chat archive tools | **MindFerry** |
|---|---|---|---|---|---|
| Who it's for | Users of that one AI | Developers building AI apps | Developers using MCP clients | People who want to keep or search old chats | People who use several AIs and want them all to know them |
| Works across vendors | No | Through your own code | Only MCP clients | Usually read-only | Yes: web AIs by export + copy (or an optional connector), local AIs by MCP |
| Uses your existing history | Only its own | No | No | Yes | Yes: official exports and pasted chats |
| Where data lives | Vendor cloud | Your infra or their cloud | Local | Local or cloud | Local only |
| Per-AI privacy rules | n/a | You build them | No | n/a | Yes: per-AI defaults, Summary / Custom / Everything, pause, access log |
| A short profile any AI can read | Partly (custom instructions you write yourself) | No | No | No | Yes: "About me", generated from your chats, tailored per AI |
| Needs an LLM / API key | — | Usually | No | Varies | No |
| Setup | None | Code | Config | Varies | One command or double-click |

**Choose something else if** you're building an application that needs a memory API (use a developer memory layer), or you only use one AI (its built-in memory may be enough).

**MindFerry's trade-offs:** extraction is rule-based, so recall is lower than with an LLM extractor; web AIs need a manual export (and a paste, unless they accept custom connectors) because MindFerry deliberately never automates your browser or logs into your accounts.

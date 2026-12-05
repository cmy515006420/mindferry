# Privacy

> 中文：[../zh/隐私说明.md](../zh/隐私说明.md)

**Short version: everything stays on your computer, sensitive things aren't shared unless you say so, and you can see and undo everything.**

## What MindFerry stores, and where

Everything is in one folder, `~/.mindferry` (or `MINDFERRY_DATA_DIR`):

| File | Contents |
|---|---|
| `store.json` | The facts about you, your rules per AI, sync times, and the access log |
| `archive.jsonl` | The messages from the chats you imported (yours and the AI's), for search |
| `app/` | Only if you connected an app after starting with `npx`: a copy of MindFerry's code |

Before anything is written, ID/passport/card numbers, US SSNs, API keys and passwords are replaced by placeholders like `[api-key:••••]` — in facts *and* in the archive.

## What MindFerry does not do

- No server, no account, no analytics, no crash reporting, no update checks. MindFerry itself makes no network requests.
- It does not log into websites or control your browser. You export or copy; it reads files you give it.
- It does not run any AI model. Extraction is rule-based and offline.
- The web page binds to `127.0.0.1` only, checks the `Host` and `Origin` headers, and requires a random per-session token, so other websites and other devices on your network can't read it.

## What each AI can get

You choose per AI, once:

- **Summary** (default): work, skills, projects, preferences, how to talk to you, identity basics, city. **Not** health, money, ID numbers, other people, contact details, or facts MindFerry isn't sure about.
- **Custom**: your choice of categories and maximum sensitivity.
- **Everything**: all facts including sensitive ones, plus searching and reading your past conversations from other AIs.

Never shared under any rule: ID/passport/card numbers, keys and passwords (they are masked anyway), and facts you marked **Never share**.

Every time an AI reads your card, searches, or reads a conversation, it is written to the **Access log**. **Pause sharing** stops an AI from getting anything until you resume.

## Once you share, it's theirs

When you paste a card into ChatGPT or an AI reads it over MCP, that AI's provider receives that text under *its* privacy policy. MindFerry decides **what** leaves; it cannot pull it back afterwards. Choose "Everything" carefully.

## Deleting

- One fact: **Memory → Delete**.
- Everything: **Settings → Delete everything** (facts, archive and logs; cannot be undone). Or delete the `~/.mindferry` folder.
- Undo app connections: **Connect → Disconnect** or `mindferry disconnect <app>`.

See also the [threat model](THREAT_MODEL.md).

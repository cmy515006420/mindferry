# Privacy

> 中文：[../zh/隐私说明.md](../zh/隐私说明.md)

**Short version: everything stays on your computer, sensitive things aren't shared unless you say so, and you can see and undo everything.**

## What MindFerry stores, and where

Everything is in one folder: `~/.mindferry` on Mac and Linux, `%USERPROFILE%\.mindferry` on Windows (or the folder in `MINDFERRY_DATA_DIR`).

| File | Contents |
|---|---|
| `store.json` | Facts about you, your rules per AI, sync history, recently deleted facts, and the access log |
| `archive.jsonl` | Messages from the chats you imported (yours and the AI's), for search |
| `deleted-<time>/` | Only after **Delete everything**: a recoverable copy, removed after 7 days or when you click **Delete for good** |
| `app/` | Only if you connected an app after starting with `npx`: a copy of MindFerry's code |

Before anything is written, ID, passport and card numbers, US SSNs, API keys and passwords are replaced by placeholders like `[api-key:••••]`, in facts *and* in the archive.

## What MindFerry does not do

- No account, no analytics, no crash reporting, no update checks. MindFerry makes no network requests of its own.
- It does not log into websites or control your browser. You export or copy; it reads files you give it.
- It does not run any AI model. Extraction is rule-based and offline.
- The page binds to `127.0.0.1` only, checks the `Host` and `Origin` headers, and requires a random per-start token, so other websites and other devices on your network can't read it.

## What each AI can get

By default each AI gets **just what it needs**:

- Coding assistants (Claude Code, Codex, Cursor, Gemini CLI): who you are, work, skills, projects, goals, preferences, how you like answers. Not your location.
- Chat AIs: the same plus your city.
- Never by default: health, money, ID numbers, other people, contact details, or facts MindFerry isn't sure about.

You can change this per AI on the **Sharing** tab: **Summary** (the default above), **Custom** (pick categories and the highest sensitivity), or **Everything** (all facts including sensitive ones, plus searching and reading your past conversations).

The **About me** profile never contains health, money, ID numbers, contact details or other people, whatever the rule says, and you can leave any line out. The profile generator unticks sensitive items and tells you why; you can still tick them on purpose.

Never shared under any rule: ID, passport and card numbers, keys and passwords (they're masked anyway), and facts you marked **Never share**.

Every time an AI reads your profile, searches or reads a conversation, it's written to the **Access log**. **Pause sharing** stops an AI from getting anything until you resume.

## The optional web connection

Off by default. If you turn it on, AI websites you add it to can read your profile over the internet, through a Cloudflare quick tunnel, using an address with a secret token. It's read-only unless you tick **Allow it to save new facts** for that AI, follows that AI's rule, only exposes the MCP endpoint, and stops when you click **Turn off**, when the time runs out, when MindFerry closes. Treat the address like a password. See the [threat model](THREAT_MODEL.md#the-optional-web-connection).

## Once you share, it's theirs

When you paste a profile into ChatGPT, or an AI reads it over MCP, that AI's provider receives the text under *its* privacy policy. MindFerry decides **what** leaves; it can't pull it back afterwards. Choose **Everything** carefully.

## Deleting

- One fact: **Delete** on the **Memory** tab. It goes to **Recently deleted**, where you can **Restore** it.
- One sync: **Undo this sync**, or `mindferry undo`.
- Everything: **Settings → Delete everything**. A copy is kept for 7 days (**Bring back the deleted data**), unless you click **Delete for good**. Or delete the data folder yourself.
- Undo app connections: **Connect → Disconnect**, or `mindferry disconnect <app>`.
- Take your data with you first: **Export as Markdown**, **Export as JSON**, or `mindferry export <folder>`.

See also the [threat model](THREAT_MODEL.md).

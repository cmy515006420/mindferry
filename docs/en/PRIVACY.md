# Privacy

> 中文：[../zh/隐私说明.md](../zh/隐私说明.md)

**Short version: everything stays on your computer, sensitive things aren't shared unless you say so, and you can see and undo everything.**

## What MindFerry stores, and where

Everything is in one folder: `~/.mindferry` on Mac and Linux, `%USERPROFILE%\.mindferry` on Windows (or the folder in `MINDFERRY_DATA_DIR`).

| File | Contents |
|---|---|
| `store.json` | Facts about you, your rules per AI, sync history, recently deleted facts, and the access log |
| `store.json.prev` | The last-good copy of `store.json`, used if the main file gets damaged |
| `archive.jsonl` | Messages from the chats you imported (yours and the AI's), for search |
| `deleted-<time>/` | Only after **Delete everything**: a recoverable copy, removed after 7 days or when you click **Delete for good** |
| `app/` | Only if you connected an app after starting with `npx`: a copy of MindFerry's code |

Before anything is written, these are replaced by placeholders like `[cn-id:••••12]` or `[api-key:••••]`, in facts *and* in the archive:

- Chinese ID numbers (18 digits), passport numbers only when written right after the word "passport" or 护照 ("passport: E12345678" or 护照号是E12345678 is caught; "my passport number is E12345678" is not), bank card numbers, US SSNs;
- API keys (OpenAI, Anthropic, GitHub, AWS, Google, Slack styles) and passwords (written as "password is …" or 密码是…).

The real number is never kept. A sentence that had one is marked secret and is never shared with any AI.

**Also not masked:** bank account numbers written as IBANs, PINs, and abbreviated passwords ("pw is …"; "password is …" and 「密码是 …」 are masked). Don't paste those into chats you import.

**Phone numbers and email addresses are not masked.** They're kept as you wrote them, marked as contact details (sensitive), not shared by default, and left out of the default **About me** profile and cards. An AI you set to **Everything** can see them, including in your saved chats.

## What MindFerry does not do

- No account, no analytics, no crash reporting, no update checks. Apart from the web connection you turn on yourself (and the optional local model at `127.0.0.1`), MindFerry makes no network requests.
- It does not log into websites or control your browser. You export or copy; it reads files you give it.
- It doesn't need an AI model. Extraction is rule-based and runs offline on your computer.
- Two optional extras, both off until you turn them on: tidy up with a model running on your own computer (Ollama or LM Studio, reached only at `127.0.0.1`), or let one AI app on your computer that you pick read your messages a batch at a time (web AIs can't be picked). Each sentence is checked against that AI's own sharing rule first: anything it couldn't receive as a fact (by default health, money, IDs, other people, contact details, and topics like religion, politics, sexuality, criminal record or immigration status) is replaced with `[private, not shared]`. Sentences MindFerry can't place at all are shown to it as they are, because sorting those out is the point of tidying up. The check uses keyword lists, so unusual wording can slip through; don't turn this on if that matters to you.
- The page binds to `127.0.0.1` only, checks the `Host` and `Origin` headers, and requires a random per-start token, so other websites and other devices on your network can't read it.

## What each AI can get

By default each AI gets **just what it needs**:

- Coding assistants (Claude Code, Codex, Cursor, Gemini CLI): who you are, work, skills, projects, goals, preferences, how you like answers. Not your location.
- Chat AIs: the same plus your city.
- Never by default: health, money, ID numbers, other people, contact details, or facts MindFerry isn't sure about.

You can change this per AI on the **Sharing** tab: **Summary** (the default above), **Custom** (pick categories and the highest sensitivity), or **Everything** (sensitive facts too, plus searching and reading your past conversations). Even **Everything** never includes the two things below.

The default **About me** profile and the cards never include health, money, ID numbers, contact details or other people, and you can leave any line out. In the profile generator these items start unticked, with the reason shown; you can tick health, money, contact details or other people yourself on purpose. Items with ID numbers or keys can never be ticked.

Never shared under any rule: facts with an ID, passport or card number, a key or a password (and the numbers themselves were masked before saving), and facts you marked **Never share**.

Every time an AI reads your profile, searches or reads a conversation, it's written to the **Access log**. **Pause sharing** stops an AI from getting anything until you resume.

## The optional web connection

Off by default. If you turn it on, AI websites you add it to can read your profile over the internet, through a Cloudflare quick tunnel, using an address with a secret token. It's read-only unless you tick **Allow it to save new facts** for that AI, follows that AI's rule, only exposes the MCP endpoint, and stops when you click **Turn off**, when the time runs out, or when MindFerry closes. Treat the address like a password. See the [threat model](THREAT_MODEL.md#the-optional-web-connection).

## Once you share, it's theirs

When you paste a profile into ChatGPT, or an AI reads it over MCP, that AI's provider receives the text under *its* privacy policy. MindFerry decides **what** leaves; it can't pull it back afterwards. Choose **Everything** carefully.

## Deleting

- One fact: **Delete** on the **Memory** tab. It goes to **Recently deleted** (the link below the table on **Memory**), where you can **Restore** it.
- One fact, for good: in **Recently deleted**, click **Delete for good**. This removes the fact; replaces the same words with `[removed]` in your saved chats (`archive.jsonl`), including AI replies that repeat them, and in any copy kept by **Delete everything**; drops the last-good copy; and remembers a fingerprint (not the words) so importing the same sentence again later doesn't bring it back. The fingerprints survive **Delete everything**. The same thing said in different words (in a reply or a later chat) is not caught and may come back as a new fact. It can't be undone.
- One sync: **Undo this sync**, or `mindferry undo`.
- Everything: **Settings → Delete everything**. A copy is kept for 7 days (**Bring back the deleted data**), unless you click **Delete for good**. Or delete the data folder yourself.
- Undo app connections: **Connect → Disconnect**, or `mindferry disconnect <app>`.
- Take your data with you first: **Export as Markdown**, **Export as JSON**, or `mindferry export <folder>`.

See also the [threat model](THREAT_MODEL.md).

# Threat model

> 中文：[../zh/威胁模型.md](../zh/威胁模型.md)

MindFerry holds a condensed profile of a person plus their chat history, so it is worth being precise about what it protects against and what it doesn't.

## Assets

1. Facts about the user (`store.json`), some of them sensitive (health, money, family).
2. Archived chat messages (`archive.jsonl`).
3. The user's AI app configurations, which `connect` edits.

## In scope, and what we do

| Threat | Mitigation |
|---|---|
| A website you visit reads or changes MindFerry through your browser (CSRF, DNS rebinding) | Server listens on `127.0.0.1` only; rejects requests whose `Host` or `Origin` isn't `127.0.0.1:<port>` / `localhost:<port>`; every API call needs a random token embedded in the page at start; strict Content-Security-Policy; `X-Frame-Options: DENY`. |
| Another device on your network | Not reachable: loopback only. |
| An AI gets more than you intended | Default rule is *Summary*; sensitive and uncertain facts are excluded by default; each AI has its own rule; *Everything* asks for confirmation; every read is logged; *Pause* cuts an AI off. |
| An MCP client pretends to be a different AI | The client id is fixed by the command line in that app's config, not chosen by the model at runtime, so a prompt can't switch it to a more trusted AI. |
| Secrets leak through an AI or a synced card | ID/passport/card numbers, SSNs, API keys and passwords are masked **before** they're written to disk and can never be shared. |
| Malicious or malformed import files | Parsed as data only (JSON/HTML/text, a minimal ZIP reader), size limits, no code execution; imported text is inserted in the page with `textContent`, never as HTML. |
| `connect` breaks an app's config | Timestamped backup before any edit, only the `mindferry` entry is touched, `disconnect` removes it. Claude Code is configured through its own CLI. |
| Two processes write at once (window + MCP + scheduled sync) | Cross-process lock and atomic write (temp file + rename). A corrupt store is set aside, not silently overwritten. |
| Supply chain | Zero runtime dependencies. Only Node.js itself. |

## Out of scope (be aware)

- **Malware or another person using your computer account.** Anything running as you can read `~/.mindferry`, just like your browser profile. Use full-disk encryption (FileVault / BitLocker) and a screen lock. Data is not encrypted at the application level in v0.1.
- **What an AI provider does with what you share.** Once ChatGPT reads your card, it's subject to OpenAI's policy. MindFerry controls what leaves, not what happens next.
- **Prompt injection inside your own chat history.** Imported text is treated as data and shown as text, but a local AI with *Everything* access may read old conversations that contain instructions. Give *Everything* only to AIs you trust and that ask before acting.
- **Perfect detection of sensitive facts.** Classification is keyword-based. It errs on the side of "uncertain → not shared", but it can miss things. Review **Memory** after your first import, and use **Never share**.

## Reporting

Please report vulnerabilities privately as described in [SECURITY.md](../../SECURITY.md).

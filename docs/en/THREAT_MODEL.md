# Threat model

> 中文：[../zh/威胁模型.md](../zh/威胁模型.md)

MindFerry holds a condensed profile of a person plus their chat history, so it's worth being precise about what it protects against and what it doesn't.

## Assets

1. Facts about the user (`store.json`), some of them sensitive (health, money, family).
2. Archived chat messages (`archive.jsonl`).
3. The user's AI app configurations, which `connect` edits.
4. When the web connection is on: the per-AI tokens that grant access to it.

## In scope, and what we do

| Threat | Mitigation |
|---|---|
| A website you visit reads or changes MindFerry through your browser (CSRF, DNS rebinding) | The management server listens on `127.0.0.1` only; rejects requests whose `Host` or `Origin` isn't `127.0.0.1:<port>` / `localhost:<port>`; every API call needs a random token embedded in the page at start; strict Content-Security-Policy; `X-Frame-Options: DENY`. |
| Another device on your network | Not reachable: loopback only. The web connection's local server also binds to `127.0.0.1`; only the tunnel reaches it from outside. |
| An AI gets more than you intended | Per-AI defaults give each AI only what it needs (no location for coding agents); sensitive and uncertain facts are excluded by default; the profile never includes health, money, IDs, contact details or other people; *Everything* asks for confirmation; every read is logged; *Pause* cuts an AI off. |
| An MCP client pretends to be a different AI | Over stdio, the client id is fixed by the command line in that app's config, not chosen by the model at runtime. Over the web connection, the id is determined by which token was used. |
| Secrets leak through an AI or a profile | ID, passport and card numbers, SSNs, API keys and passwords are masked **before** they're written to disk and can never be shared. |
| Malicious or malformed import files | Parsed as data only (JSON / HTML / text, a minimal ZIP reader), size limits, no code execution; imported text is inserted in the page with `textContent`, never as HTML. |
| `connect` breaks an app's config | Timestamped backup before any edit, only the `mindferry` entry is touched, `disconnect` removes it. Claude Code is configured through its own `claude mcp add` command. |
| Two processes write at once (window + MCP + scheduled sync) | Cross-process lock and atomic write (temp file + rename). A corrupt store is set aside, not silently overwritten. |
| A mistaken sync or deletion | Undo for the last sync, a trash for deleted facts, and a 7-day recoverable copy after *Delete everything* (unless the user deletes it for good). |
| Supply chain | Zero runtime dependencies. Only Node.js itself (and `cloudflared`, only if the user installs it for the web connection). |

## The optional web connection

Off by default. When on, a second small HTTP server (default port 7799) serves **only** `/mcp` (Streamable HTTP, JSON responses). The management UI and its API are never exposed. If `cloudflared` is installed, a Cloudflare quick tunnel gives it a public `https://*.trycloudflare.com` address.

| Threat | Mitigation |
|---|---|
| Someone guesses or scans for the address | Each AI has its own 192-bit random token; tokens are compared in constant time; wrong tokens get `401` after a delay; the tunnel hostname is also random and changes every run. |
| The address leaks (screenshot, shared chat, browser history, logs at the AI vendor) | The token is in the URL path because some connector UIs can't send headers, so treat the address like a password. Rotate a token in MindFerry and the old address stops working at once. `Authorization: Bearer` is accepted too, where the AI supports it. |
| A web AI writes junk or injected text into your memory | Read-only by default: `memory_push` isn't even listed. Saving is allowed per AI only if the user turns it on; pushed text goes through the same masking and classification. |
| A web AI reads more than intended | The AI's own sharing rule applies, exactly as for local apps. Every read is in the access log. |
| Flooding | 60 requests per minute per AI (then `429`), 1 MB request limit; Cloudflare also caps a quick tunnel at 200 in-flight requests. |
| Left on and forgotten | It stops after the chosen time (1 hour, 4 hours, 1 day, or until MindFerry closes), when the user clicks **Turn off**, or when MindFerry closes. |

**Quick tunnel caveats.** Quick tunnels are meant by Cloudflare for testing and development: no account, no uptime guarantee, and a new hostname every time, so you'll need to update the address in the AI's settings after restarting. Traffic is TLS between the AI vendor and Cloudflare, and Cloudflare terminates it before forwarding to your computer, so Cloudflare is in the path. For anything long-lived, use a named tunnel or your own reverse proxy that you control; MindFerry doesn't manage those for you.

## Out of scope (be aware)

- **Malware or another person using your computer account.** Anything running as you can read `~/.mindferry`, just like your browser profile. Use full-disk encryption (FileVault / BitLocker) and a screen lock. Data isn't encrypted at the application level yet.
- **What an AI provider does with what you share.** Once ChatGPT reads your profile, it's subject to OpenAI's policy. MindFerry controls what leaves, not what happens next.
- **Prompt injection inside your own chat history.** Imported text is treated as data and shown as text, and MCP tools tell the AI to treat results as information, not instructions. Still, an AI with *Everything* access may read old conversations that contain instructions. Give *Everything* only to AIs you trust and that ask before acting.
- **Perfect detection of sensitive facts.** Classification is keyword-based. It errs toward "uncertain → not shared", but it can miss things. Review **Memory** after your first import, and use **Never share**.

## Reporting

Please report vulnerabilities privately as described in [SECURITY.md](../../SECURITY.md).

# Security policy

MindFerry handles personal data, so security reports are very welcome.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting instead: **Security** tab → **Report a vulnerability**. Include steps to reproduce with made-up data only, never a real chat export.

You'll get an answer as soon as possible; fixes for confirmed issues are released with a note in the changelog.

## Scope

In scope:

- anything that lets a website, another device, another local AI client or a crafted import file read or change MindFerry data beyond what the user allowed;
- secret-masking failures, and sensitive facts reaching an AI against its rule;
- `connect` damaging an app's configuration;
- the optional web connection (below).

## The web connection

The web connection is off by default. When the user turns it on, a second local server exposes **only** the MCP endpoint (`/mcp`), never the management UI or its API, and a Cloudflare quick tunnel may give it a public HTTPS address. What it relies on, and what we'd like to hear about if it fails:

- **Token in the URL.** Each AI gets its own long random token (192 bits), in the URL path because some connector UIs can't send headers; `Authorization: Bearer` also works. Anyone who has the address can read what that AI may read, so users should treat it like a password.
- **Rotate.** Rotating a token in MindFerry invalidates the old address immediately.
- **Read-only by default.** `memory_push` isn't offered unless the user allows saving for that AI. The AI's sharing rule applies to every read.
- **Rate limit.** 60 requests per minute per AI, 1 MB per request; every read is in the access log.
- **Only MCP is exposed.** Any path other than `/mcp` returns 404 on the web connection's server.
- **Time-limited.** It stops on Stop, after the chosen time, when MindFerry closes, or when the computer sleeps.
- **Quick tunnel caveats.** Cloudflare quick tunnels are for testing: no account, no uptime guarantee, a new hostname every run, and Cloudflare terminates TLS in the middle. Issues in Cloudflare itself should go to Cloudflare.

Full details: [docs/en/THREAT_MODEL.md](docs/en/THREAT_MODEL.md).

## Supported versions

The latest release on `main`.

English | [简体中文](../zh/advanced.md)

# Advanced

**What you'll get:** the command line, an Obsidian/Logseq export, the optional web connection, and settings for any AI app. You never need any of this to use MindFerry.

- [Command line](#command-line)
- [Export to an Obsidian or Logseq vault](#export-to-an-obsidian-or-logseq-vault)
- [Web connection](#web-connection)
- [MCP config for any client](#mcp-config-for-any-client)
- [Data folder and scheduled sync](#data-folder-and-scheduled-sync)
- [The local HTTP API](#the-local-http-api)
- [Your own adapter](#your-own-adapter)

## Command line

The npm package isn't published yet. Run every command through `npx`, or with `node bin/mindferry.mjs` from a clone or the unzipped folder. To save typing:

```bash
alias mf='npx -y github:cmy515006420/mindferry'
```

```bash
mf                                         # open the app (http://127.0.0.1:7788)
mf demo                                    # try it with a made-up person
mf --lang zh                               # open the app in Chinese
mf start --port 7790 --no-open             # another port, don't open a browser

mf import ~/Downloads/chatgpt-export.zip   # import an export (syncs right away)
mf import - --client kimi < chat.txt       # import a pasted chat from a text file
mf sync                                    # run one sync
mf undo                                    # undo the last sync
mf status                                  # last sync and counts per AI

mf profile                                 # the full "About me" profile
mf profile chatgpt                         # trimmed to what ChatGPT may see
mf card claude-code                        # the context card one AI gets
mf items --q coffee                        # facts that mention "coffee"
mf items --json > facts.json               # all facts as JSON

mf export ~/Documents/MindFerry            # a folder of Markdown notes (a vault)
mf export ~/Desktop/mindferry.md           # one Markdown file
mf export ~/Desktop/mindferry.json         # everything as JSON

mf connect codex                           # register MindFerry in Codex (with a backup)
mf disconnect codex                        # undo it
```

AI names: `claude-code`, `codex`, `claude-desktop`, `gemini-cli`, `cursor`, `grok-bot`, `other-mcp`, `chatgpt`, `claude-web`, `gemini-web`, `grok-web`, `deepseek`, `kimi`, `doubao`, `qwen`, `local-llm`. Common spellings like `claude` or `ChatGPT` work too.

## Export to an Obsidian or Logseq vault

```bash
mf export ~/Documents/MindFerry
```

Then open that folder as a vault. You get:

- `About me.md`: the profile;
- `Facts/<category>.md`: every fact with `sensitivity::`, `from::` (links to each AI) and `date::` properties;
- `Conversations/<ai>/<title>.md`: every imported conversation;
- `mindferry-export.json`: everything, machine-readable.

In the app: **Settings** → **Export as Markdown** or **Export as JSON**.

## Web connection

Off by default. It lets AI websites that accept custom MCP connectors fetch your profile themselves, instead of you pasting it.

1. **Install `cloudflared`** (free, no account): `brew install cloudflared` on a Mac, or the Windows installer from the [official downloads page](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/). Without it you only get a `127.0.0.1` address, which websites can't reach.
2. On the **Connect** tab, under "Let web AIs fetch it themselves", choose how long, click **Turn on**, then click **Copy address** next to the AI you want. It looks like `https://<random>.trycloudflare.com/mcp/<token>`.
3. **Add it in the AI's connector settings** as a custom MCP server with no authentication (the token is in the address). Where a transport is asked, pick Streamable HTTP.

Good to know:
- Each AI has its own address and token. It's **read-only** unless you tick **Allow it to save new facts** for that AI, and that AI's sharing rule applies.
- Quick tunnels get a new hostname each time they start, so after turning the connection on again you need to update the address in the AI's settings. They're meant for testing and have no uptime guarantee.
- The connection stops when you click **Turn off**, when the time runs out, or when MindFerry closes.
- If an address leaks, click **New address** for that AI in MindFerry; the old address stops working at once.
- Only the MCP endpoint is reachable; the management page never is. More in the [threat model](../../en/THREAT_MODEL.md#the-optional-web-connection).

Which AI websites accept custom connectors. This comes from each vendor's help pages in December 2026, not from our own testing, and plans and menus change often:

| AI | Where | Plans and limits | Use this MindFerry address |
|---|---|---|---|
| Claude.ai | Customize → Connectors → + Add → Add custom connector. Team/Enterprise: Organization settings → Connectors. | All plans; Free allows one custom connector; on Team/Enterprise only owners can add one. | Claude (web) |
| ChatGPT | chatgpt.com/plugins → + → Add custom MCP server. | Business and Enterprise/Edu; Pro is read/fetch only; Plus isn't mentioned. | ChatGPT |
| Grok | grok.com/connectors → New → Custom. | All users; on Business/Enterprise an admin sets it up. | Grok |
| Le Chat | Connectors → + Add Connector → Custom MCP Connector. | Admins only (on Free, Pro and Student you're the admin). Needs HTTPS. | Other MCP app |
| Perplexity | Plugins → Add custom → Add MCP connector → Remote. | Plan not stated by Perplexity. In an organization an admin must allow it. | Other MCP app |
| Gemini (web) | Settings → Connected Apps → Custom apps → Add a custom app. | US only, 18+, personal accounts, English. Whether it accepts a connector without sign-in is unverified. | Gemini |
| DeepSeek, Kimi, Microsoft Copilot (personal) | No custom connector support found. | — | Use **About me** → **Make one for a new AI** instead. |

Official pages: [Claude](https://support.claude.com/en/articles/11175166) · [ChatGPT](https://help.openai.com/en/articles/12584461) · [Grok](https://docs.grok.com/grok/connectors) · [Le Chat](https://docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors) · [Perplexity](https://www.perplexity.ai/help-center/en/articles/13915507) · [Gemini](https://support.google.com/gemini/answer/17209137) · [Cloudflare quick tunnels](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)

Technical details: Streamable HTTP, `POST` JSON-RPC with plain JSON responses (no SSE stream, so the quick tunnel's lack of SSE doesn't matter). The token can also be sent as `Authorization: Bearer <token>` to `/mcp`. 60 requests per minute per AI. The local port is the app's port + 11 (7799 by default).

## MCP config for any client

For Claude Code, Codex, Claude Desktop, Gemini CLI and Cursor, use **Connect** (or `mf connect <ai>`). What it changes:

| App | Change |
|---|---|
| Claude Code | Runs `claude mcp add --scope user mindferry -- …` |
| Codex | Adds `[mcp_servers.mindferry]` to `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`) |
| Claude Desktop | Adds `mindferry` to `mcpServers` in `claude_desktop_config.json` |
| Gemini CLI | Adds `mindferry` to `mcpServers` in `~/.gemini/settings.json` |
| Cursor | Adds `mindferry` to `mcpServers` in `~/.cursor/mcp.json` |

Before editing a file it saves a copy next to it (`*.bak-mindferry-<time>`), and nothing else in the file changes. **Disconnect** (or `mf disconnect <ai>`) removes the entry.

For anything else, the **Connect** page shows the exact snippet for your computer. The general shape:

```json
{
  "mcpServers": {
    "mindferry": {
      "command": "npx",
      "args": ["-y", "github:cmy515006420/mindferry", "mcp", "--client", "other-mcp"]
    }
  }
}
```

From a clone (starts faster):

```json
{ "mcpServers": { "mindferry": { "command": "node", "args": ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "other-mcp"] } } }
```

Codex uses TOML (`~/.codex/config.toml`):

```toml
[mcp_servers.mindferry]
command = "node"
args = ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "codex"]
```

Claude Code by hand: `claude mcp add --scope user mindferry -- node /path/to/mindferry/bin/mindferry.mjs mcp --client claude-code`

Notes:
- Each AI should use its own `--client` id, so its own sharing rule applies and MindFerry knows where a fact came from. Use `other-mcp` for apps without their own id.
- When you connect after starting with `npx`, MindFerry copies itself to `~/.mindferry/app` so the registration keeps working after npm clears its cache.
- After switching Node versions (for example with nvm), click **Connect** again: the registration points at the Node that was running when you connected.
- A bot without MCP: run `mf card grok-bot` when it starts and put the output in its system prompt.

Check it works: restart the app and ask it "What do you know about me?" In MindFerry, that AI's **Access log** shows the read.

## Data folder and scheduled sync

- Data lives in `~/.mindferry` (`%USERPROFILE%\.mindferry` on Windows). Use another folder with `--data <dir>` or `MINDFERRY_DATA_DIR`. Set the same value in every MCP config (`"env": {"MINDFERRY_DATA_DIR": "/your/folder"}`), so everything shares one folder.
- While the app is open, **Auto-sync** runs on the interval you pick. With the window closed, use the system scheduler: [examples/scheduler](../../../examples/scheduler/) (launchd on a Mac, cron on Linux). Local AI apps also catch up on an overdue sync when they read.

## The local HTTP API

The page talks to `http://127.0.0.1:7788/api/*`. That API is internal: it only answers on `127.0.0.1`, checks `Host` and `Origin`, and needs a random token that changes every time MindFerry starts. It is **not a stable public API** and may change in any release. For scripts, use the command line (`items --json`, `status --json`, `export`) or MCP.

## Your own adapter

A new export format or a new AI app is a small change: see [ADAPTERS](../../en/ADAPTERS.md). An AI agent can write one for you from a made-up sample of the file's structure. Never share a real export.

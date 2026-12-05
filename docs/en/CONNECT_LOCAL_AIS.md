# Connecting local AIs (MCP)

> 中文：[../zh/接入本地AI.md](../zh/接入本地AI.md)

Local AI apps talk to MindFerry over the [Model Context Protocol](https://modelcontextprotocol.io) (MCP). Once connected, the AI:

- calls `memory_pull` at the start of a conversation and gets your context card plus what's new since last time;
- calls `memory_push` when you tell it something lasting about yourself;
- after the next sync those facts reach your other AIs, as your rules allow.

## The easy way: one click

Open MindFerry → **Connect** → **Connect** next to the app → restart the app. Or from a terminal:

```bash
npx -y github:cmy515006420/mindferry connect claude-code     # or: codex, claude-desktop, gemini-cli, cursor
```

What "Connect" does, exactly:

| App | Change |
|---|---|
| Claude Code | Runs Claude Code's own command: `claude mcp add --scope user mindferry -- …` |
| Codex | Adds a `[mcp_servers.mindferry]` block to `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`) |
| Claude Desktop | Adds `mindferry` to `mcpServers` in `claude_desktop_config.json` |
| Gemini CLI | Adds `mindferry` to `mcpServers` in `~/.gemini/settings.json` |
| Cursor | Adds `mindferry` to `mcpServers` in `~/.cursor/mcp.json` |

Before editing a file it saves a copy next to it (`*.bak-mindferry-<time>`). Nothing else in the file is changed. **Undo** with the **Disconnect** button or `mindferry disconnect <app>`.

If you started MindFerry with `npx`, Connect first copies the app (a few hundred KB, no dependencies) to `~/.mindferry/app`, so the registration keeps working even after npm clears its cache.

## Manual setup

Use these if you prefer to edit configs yourself, or for any other MCP client. Replace `/path/to/mindferry` with where you put the repository (Node.js ≥ 22). The **Connect** page shows the exact snippet for your computer.

Each AI uses its own `--client`, so MindFerry knows where a fact came from and applies that AI's rule.

**Claude Code**

```bash
claude mcp add --scope user mindferry -- node /path/to/mindferry/bin/mindferry.mjs mcp --client claude-code
```

**Codex** (`~/.codex/config.toml`)

```toml
[mcp_servers.mindferry]
command = "node"
args = ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "codex"]
```

**Claude Desktop, Gemini CLI, Cursor, Cline, Continue, Windsurf, Goose…** (JSON `mcpServers`)

```json
{
  "mcpServers": {
    "mindferry": {
      "command": "node",
      "args": ["/path/to/mindferry/bin/mindferry.mjs", "mcp", "--client", "claude-desktop"]
    }
  }
}
```

Client ids: `claude-code`, `codex`, `claude-desktop`, `gemini-cli`, `cursor`, `grok-bot`, `other-mcp`.

**Without cloning:** use `"command": "npx", "args": ["-y", "github:cmy515006420/mindferry", "mcp", "--client", "other-mcp"]`. It is slower to start the first time.

**A bot without MCP** (e.g. a self-hosted Grok bot): run `mindferry card grok-bot` when it starts and put the output in its system prompt.

## Where data lives

`~/.mindferry` by default. To use another folder, set `MINDFERRY_DATA_DIR` for the window *and* in every MCP config (`"env": {"MINDFERRY_DATA_DIR": "/your/folder"}`) — they must all share one folder.

## Check that it works

1. Restart the AI app after connecting.
2. Ask it: *"Call memory_pull and tell me in one sentence what you know about me."*
3. In MindFerry, that AI's **Access log** shows the read, and its card shows **Connected**.

If the app says the server failed to start, check that `node --version` is 22 or newer in a new terminal, then click **Connect** again (it replaces the old entry). Do the same after switching Node versions (for example with nvm): the registration points at the Node that was running when you connected.

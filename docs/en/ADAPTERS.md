# Writing an adapter

> 中文：[../zh/适配器开发.md](../zh/适配器开发.md)

There are two kinds of adapters. Many AIs need neither: pasted chats, the profile generator and the generic MCP config already cover them (see the support table in the [README](../../README.md#which-ais-work)).

If you're an AI agent writing one for a user: ask them for the *structure* of their export (field names, nesting), build a made-up sample from it, and never copy their real data into the repository.

## 1. Importers (an AI whose chats can be exported)

**Try the generic importer first.** Many JSON, JSONL and CSV shapes MindFerry has never seen already work, as long as each message has a speaker (`role`, `sender`, `author`, `from`, ...) and some text (`text`, `content`, `message`, ...), or each row is a question/answer pair. Just name the AI:

```bash
mindferry import file --client <id>     # e.g. --client kimi
```

For a brand-new AI that has no id yet, test with a stand-in such as `--client chatgpt` (any known id works; only the label on the facts changes). If facts show up, the generic path works and you only need to add the AI's id: no parser. Write an importer only if that finds nothing or gets the speakers wrong.

An importer turns a file into messages. Add a parser to `src/importers/index.mjs`:

```js
function parseMyAI(json) {
  const messages = [];
  for (const conv of json.chats) {
    for (const m of conv.turns) {
      messages.push({
        role: m.from === 'me' ? 'user' : 'assistant', // only 'user' messages are mined for facts
        text: m.text,
        at: toIso(m.time),       // ISO time; used for "newer wins"
        conv: conv.id,           // conversation id (for search / reading back)
        title: conv.title,
      });
    }
  }
  return { client: 'my-ai', messages, memories: [] }; // memories: lines from the AI's own "memory" feature
}
```

A parser returns `{ client, messages, memories }`:

- `client`: the AI's id from `src/core/clients.mjs` (or `null` to let the user pick).
- `messages`: `{ role, text, at, conv, title }`. `role` is `'user'` or `'assistant'`; `at` is an ISO time or `null`.
- `memories`: `{ text, at }` lines from the AI's own memory feature (each line is saved as a fact about the user).

`importFile()` passes that to `hub.ingest(client, parsed)`, which archives the messages, pulls statements out of the user's messages and memories, and returns `{ messages, archived, statements, new, duplicates }` (counts). `importFile()` itself returns `{ file, imported: { <client>: <that object> } }`, plus `sync` when it ran a sync.

Then:

1. Recognize the file in `detect(name, data)` by its shape, not only by its file name. For JSON, add your check next to the other shape checks (the `if ('mapping' in s)` lines, or the Grok check after them), **before** the last line, `return { generic: json }`. Order matters: the first check that matches wins, so put narrow checks before loose ones, and don't make yours so loose that it grabs another AI's file.

   `.jsonl` files never reach those checks: `detect()` reads them line by line and hands the lines straight to the generic walker (`return { generic: arr }`). For a dedicated JSONL format, add your check inside that `.jsonl` branch, before its `return`.
2. Add the AI to `src/core/clients.mjs` (`kind: 'web'`, names in both languages, an optional `detect` regex for pasted text).
3. Add its export steps to the UI (`exportSteps` in `src/ui/static/app.js`, both languages) and a row to [Export your chats](../guide/en/export-your-chats.md) and its [Chinese version](../guide/zh/export-your-chats.md), with the official help link.
4. Add a **made-up** sample to `examples/exports/` and a test in `test/importers.test.mjs`. Never commit a real export.

Pasted text with `You said:` / `ChatGPT said:` / `我:` style labels, or Markdown `## User` headings, is already handled by `parseTranscript`, so many AIs need no importer at all.

## 2. Live clients (an AI app that can run an MCP server)

If the app supports MCP, it needs no code: point it at `mindferry mcp --client other-mcp`. To give it its own name, rules and one-click connect:

1. Add it to `src/core/clients.mjs` with `kind: 'mcp'`. If it's a coding agent, add its id to `CODING_AGENTS` in `src/core/rules.mjs` so it gets the coding defaults.
2. If it has a JSON config with `mcpServers`, add its path to `jsonConfigPath()` in `src/connect.mjs`; if it has a CLI with `mcp add`, add it to `CLI`.
3. Add a test in `test/connect.test.mjs` that uses a temporary `HOME`. Tests must never touch a real config.

For a web AI that accepts custom MCP connectors, nothing is needed: it can use the "Other MCP app" address of the [web connection](../guide/en/advanced.md#web-connection). To give it its own address and rule, add its id to `REMOTE_CLIENTS` in `src/remote.mjs`.

## Checklist for a pull request

- `npm test` and `npm run smoke` pass; `npm run scan` reports no personal data.
- Both languages updated (UI strings and docs).
- Only made-up data in samples and tests.
- The support table in both READMEs moves the AI to **Dedicated** only once it's actually tested.

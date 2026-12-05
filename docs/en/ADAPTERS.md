# Writing an adapter

> 中文：[../zh/适配器开发.md](../zh/适配器开发.md)

There are two kinds of adapters.

## 1. Importers (an AI whose chats can be exported)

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

Then:

1. Recognize the file in `detect(name, data)` by its shape (not only by file name).
2. Add the AI to `src/core/clients.mjs` (`kind: 'web'`, names in both languages, an optional `detect` regex for pasted text).
3. Add export steps to `exportSteps` in `src/ui/static/app.js` (both languages) and to the user guides.
4. Add a **fake** sample to `examples/exports/` and a test in `test/importers.test.mjs`. Never commit a real export.

Many AIs need no importer at all: pasted text with `You said:` / `ChatGPT said:` / `我:` style labels, or Markdown `## User` headings, is handled by `parseTranscript`.

## 2. Live clients (an AI that can run an MCP server)

If the AI supports MCP, it needs no code: point it at `mindferry mcp --client other-mcp`. To give it its own name, rules and one-click connect:

1. Add it to `src/core/clients.mjs` with `kind: 'mcp'`.
2. If it has a JSON config with `mcpServers`, add its path to `jsonConfigPath()` in `src/connect.mjs`; if it has a CLI with `mcp add`, add it to `CLI`.
3. Add a test in `test/connect.test.mjs` that uses a temporary `HOME` — tests must never touch the real config.

## Checklist for a pull request

- `npm test` passes; `npm run scan` reports no personal data.
- Both languages updated.
- Only made-up data in samples and tests.

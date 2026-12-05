// Minimal stdio MCP server (JSON-RPC 2.0, newline-delimited). Zero dependencies.
// One process per local AI: `mindferry mcp --client claude-code`. The client id is fixed
// by the command line, so one AI cannot read or write in another's name.
import { createInterface } from 'node:readline';
import { clientInfo, clientName, CLIENTS } from '../core/clients.mjs';
import { CATEGORIES } from '../core/classify.mjs';
import { FriendlyError, toFriendly, messageFor } from '../core/errors.mjs';
import { VERSION } from '../version.mjs';

const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const INSTRUCTIONS = `MindFerry keeps the user's own cross-AI memory on their computer: facts they told ChatGPT, Claude, Gemini, Grok, DeepSeek and others, filtered by the privacy rule the user set for you.
- At the start of a conversation (or whenever personal context would help), call memory_pull and use the card as background. Don't recite it back.
- To look something up ("what did I tell ChatGPT about my trip?"), call memory_search. If the user allowed it, results include their past conversations; open one with memory_read_conversation.
- When the user states a durable fact about themselves (role, projects, preferences, how they like answers, city, skills), call memory_push with short, self-contained statements written as the user would say them.
- Never push passwords, keys or ID/card numbers. Sensitive details are filtered automatically.`;

export const TOOLS = [
  {
    name: 'memory_pull',
    description: "Get the user's synced profile card (what they've told their other AIs, filtered by the privacy rule they set for you) plus what is new since you last pulled. Call at the start of a conversation.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { title: 'Get my cross-AI profile', readOnlyHint: false, idempotentHint: true },
  },
  {
    name: 'memory_search',
    description: "Search the user's memory: facts always; their past conversations from other AIs too if the user gave you 'Everything' access. Use for questions like 'what did I tell ChatGPT about X'.",
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for, any language, e.g. "trip Lisbon" or "咖啡"' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { title: 'Search my memory', readOnlyHint: false },
  },
  {
    name: 'memory_read_conversation',
    description: 'Read one past conversation found by memory_search (needs the user\'s "Everything" access).',
    inputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string', description: 'The "client" field of a search result, e.g. "chatgpt"' },
        conversation: { type: 'string', description: 'The "conv" field of a search result' },
      },
      required: ['source', 'conversation'],
      additionalProperties: false,
    },
    annotations: { title: 'Read a past conversation', readOnlyHint: false },
  },
  {
    name: 'memory_push',
    description: "Save durable facts about the user so their other AIs learn them at the next sync. One fact per item, written as the user would say it (e.g. 'I prefer concise answers').",
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          minItems: 1,
          maxItems: 50,
          items: {
            type: 'object',
            properties: {
              text: { type: 'string', description: 'One fact, e.g. "I prefer concise answers" / "我在做一个开源笔记应用"' },
              category: { type: 'string', enum: CATEGORIES.filter((c) => c !== 'ids'), description: 'Optional hint' },
              sensitive: { type: 'boolean', description: 'true if this seems private (health, money, other people…)' },
            },
            required: ['text'],
          },
        },
      },
      required: ['items'],
      additionalProperties: false,
    },
    annotations: { title: 'Remember facts about me' },
  },
  {
    name: 'memory_status',
    description: 'When MindFerry last synced, how much it holds, and what you are allowed to see.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { title: 'MindFerry status', readOnlyHint: true },
  },
];

const text = (t) => ({ content: [{ type: 'text', text: t }] });
const bilingual = (code, params) => `${messageFor(code, params, 'en')}\n${messageFor(code, params, 'zh')}`;

/** Lazy auto-sync: if the user enabled scheduled sync and it is overdue, sync now. */
async function maybeAutoSync(hub) {
  const s = hub.read();
  const mins = s.settings?.autoSyncMinutes || 0;
  if (!mins) return false;
  const last = s.lastSyncAt ? Date.parse(s.lastSyncAt) : 0;
  if (Date.now() - last < mins * 60000) return false;
  await hub.sync();
  return true;
}

export function createMcpHandler(hub, clientId) {
  if (!clientInfo(clientId) || clientInfo(clientId).kind !== 'mcp') {
    throw new FriendlyError('UNKNOWN_CLIENT', { id: String(clientId) + ' (use one of: ' + CLIENTS.filter((c) => c.kind === 'mcp').map((c) => c.id).join(', ') + ')' });
  }
  const me = clientName(clientId);

  async function callTool(name, args = {}) {
    if (name === 'memory_pull') {
      await maybeAutoSync(hub);
      const r = await hub.pull(clientId);
      if (r.paused) return text(bilingual('PAUSED', { client: me }));
      const s = hub.status();
      const empty = s.items === 0
        ? '\n(MindFerry is empty so far: the user can drop their ChatGPT/Claude/Gemini export into the MindFerry window, run `mindferry`, to fill it.)'
        : '';
      return text(`${r.card}\n---\n${r.delta}\n(last sync: ${r.lastSyncAt || s.lastSyncAt || 'never'}; new for you: ${r.newCount}; archived messages: ${s.archive.messages})${empty}`);
    }
    if (name === 'memory_search') {
      const q = String(args.query || '').trim();
      if (!q) return { ...text('Empty query.'), isError: true };
      const r = await hub.search(clientId, q, { limit: Math.min(50, Number(args.limit) || 10) });
      const out = { facts: r.facts };
      if (r.conversations) out.conversations = r.conversations;
      else out.note = messageFor('ACCESS_FACTS_ONLY', { client: me }, 'en');
      return text(JSON.stringify(out, null, 2));
    }
    if (name === 'memory_read_conversation') {
      const msgs = await hub.readConversation(clientId, String(args.source || ''), String(args.conversation || ''));
      if (!msgs.length) return text('No such conversation.');
      return text(msgs.map((m) => `${m.role === 'user' ? 'User' : clientName(args.source)}: ${m.text}`).join('\n\n'));
    }
    if (name === 'memory_push') {
      // Be forgiving about shape: models sometimes send `facts`, plain strings, or a single `text`.
      let items = args.items ?? args.facts ?? args.memories ?? (args.text ? [args.text] : []);
      if (!Array.isArray(items)) items = [items];
      const entries = items.slice(0, 50)
        .map((i) => (typeof i === 'string' ? { text: i } : i))
        .filter((i) => i && typeof i.text === 'string' && i.text.trim())
        .map((i) => ({ text: i.text, category: i.category, sensitivity: i.sensitive ? 'sensitive' : undefined }));
      if (!entries.length) return { ...text('Nothing to save. Send {"items": [{"text": "I prefer concise answers"}]} — one fact per item.'), isError: true };
      const r = await hub.submit(clientId, entries);
      await hub.sync(); // a pushed fact is visible right away (to this AI and to the user's other AIs)
      return text(`Saved ${r.accepted} new fact(s) (${r.duplicates} already known). Synced: the user's other AIs get them the next time they pull.`);
    }
    if (name === 'memory_status') {
      const s = hub.status();
      const mine = s.clients.find((c) => c.id === clientId);
      return text(JSON.stringify({
        lastSync: s.lastSyncAt, facts: s.items, archivedMessages: s.archive.messages, waitingForSync: s.inbox,
        you: { id: clientId, access: mine.rule.preset, canSearchConversations: mine.rule.archiveAccess, paused: mine.paused, newForYou: mine.pendingOut },
      }, null, 2));
    }
    const err = new Error(`Unknown tool: ${name}`);
    err.rpc = -32602;
    throw err;
  }

  /** Handle one parsed JSON-RPC message; returns a response object or null (notifications). */
  return async function handle(msg) {
    const { id, method, params } = msg || {};
    const isNotification = id === undefined || id === null;
    const ok = (result) => (isNotification ? null : { jsonrpc: '2.0', id, result });
    const fail = (code, message) => (isNotification ? null : { jsonrpc: '2.0', id, error: { code, message } });
    try {
      switch (method) {
        case 'initialize': {
          const asked = params?.protocolVersion;
          return ok({
            protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'mindferry', title: 'MindFerry', version: VERSION },
            instructions: INSTRUCTIONS,
          });
        }
        case 'ping': return ok({});
        case 'tools/list': return ok({ tools: TOOLS });
        case 'tools/call': {
          try {
            return ok(await callTool(params?.name, params?.arguments));
          } catch (e) {
            if (e.rpc === -32602) return fail(-32602, e.message);
            const f = toFriendly(e);
            return ok({ ...text(`${f.text('en')}\n${f.text('zh')}`), isError: true });
          }
        }
        default:
          if (method?.startsWith('notifications/')) return null;
          return fail(-32601, `Method not found: ${method}`);
      }
    } catch (e) {
      return fail(-32603, toFriendly(e).text('en'));
    }
  };
}

export async function runMcp(hub, clientId) {
  let handle;
  try { handle = createMcpHandler(hub, clientId); } catch (e) { console.error(toFriendly(e).text('en')); process.exit(2); }
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const write = (o) => process.stdout.write(JSON.stringify(o) + '\n');
  let chain = Promise.resolve();
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
    chain = chain.then(async () => {
      const msgs = Array.isArray(msg) ? msg : [msg];
      for (const m of msgs) { const r = await handle(m); if (r) write(r); }
    });
  });
  await new Promise((r) => rl.on('close', r));
  await chain;
}

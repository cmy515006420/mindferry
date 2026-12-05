// Optional smarter extraction with a model that runs on this computer (Ollama or LM Studio).
// MindFerry never calls an online model. Requests go only to 127.0.0.1, only when the user
// clicks "Tidy up with my local model". The built-in rules keep working without it.

const ENDPOINTS = [
  { kind: 'ollama', base: 'http://127.0.0.1:11434', list: '/api/tags', chat: '/api/chat' },
  { kind: 'lmstudio', base: 'http://127.0.0.1:1234', list: '/v1/models', chat: '/v1/chat/completions' },
];

const EMBEDDING = /embed|bge|e5-|minilm|nomic/i;

async function getJson(url, opts = {}, timeoutMs = 2500) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}

/** Find a local model server and a chat model on it. */
export async function detectLocalModel({ endpoints = ENDPOINTS } = {}) {
  for (const e of endpoints) {
    const j = await getJson(e.base + e.list);
    if (!j) continue;
    const names = (j.models || j.data || []).map((m) => m.name || m.id).filter(Boolean);
    const chat = names.filter((n) => !EMBEDDING.test(n));
    return { kind: e.kind, base: e.base, models: chat, model: chat[0] || null, endpoint: e, onlyEmbedding: !chat.length && names.length > 0 };
  }
  return null;
}

const PROMPT = `You read messages a person wrote to an AI assistant. List durable facts the person states about THEMSELVES (who they are, work, skills, projects, goals, preferences, how they like answers, tools they use, what they dislike, where they live).
Rules: only what they clearly said about themselves; write each fact in first person, short, in the language they used; skip questions, requests, hypotheticals, role-play, and facts about other people; never include passwords, keys or ID/card numbers.
Answer with JSON only: {"facts": ["...", "..."]}`;

/** Ask the local model for facts in a batch of the user's messages. */
export async function extractWithModel(found, messages, { timeoutMs = 120000 } = {}) {
  const text = messages.map((m, i) => `[${i + 1}] ${String(m.text).slice(0, 1500)}`).join('\n\n');
  const body = found.kind === 'ollama'
    ? { model: found.model, stream: false, format: 'json', options: { temperature: 0 }, messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text }] }
    : { model: found.model, temperature: 0, messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text }] };
  const j = await getJson(found.base + found.endpoint.chat, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, timeoutMs);
  const content = j?.message?.content ?? j?.choices?.[0]?.message?.content ?? '';
  let facts = [];
  try { facts = JSON.parse(content.replace(/^```(?:json)?|```$/g, '').trim()).facts || []; } catch {}
  return facts.filter((f) => typeof f === 'string' && f.trim().length >= 4 && f.length <= 300).slice(0, 40);
}

/**
 * Tidy up: send not-yet-tidied user messages to the local model in batches and submit the
 * facts it finds (as coming from the AI the messages belong to). Returns counts.
 */
export async function tidyWithLocalModel(hub, { found = null, maxMessages = 200, batch = 12, onProgress = () => {} } = {}) {
  found ||= await detectLocalModel();
  if (!found?.model) return { ok: false, reason: found?.onlyEmbedding ? 'NO_CHAT_MODEL' : 'NO_LOCAL_MODEL' };
  const done = new Set(hub.read().tidied || []);
  const todo = [];
  for (const m of hub.archive.iter()) {
    if (m.role !== 'user' || done.has(m.h) || String(m.text).trim().length < 12) continue;
    todo.push(m);
    if (todo.length >= maxMessages) break;
  }
  let facts = 0;
  for (let i = 0; i < todo.length; i += batch) {
    const part = todo.slice(i, i + batch);
    const found2 = await extractWithModel(found, part);
    const byClient = {};
    for (const f of found2) (byClient[part[0].client] ||= []).push({ text: f });
    for (const [client, entries] of Object.entries(byClient)) facts += (await hub.submit(client, entries)).accepted;
    await hub.store.update((s) => { s.tidied = [...(s.tidied || []), ...part.map((m) => m.h)].slice(-50000); });
    onProgress(Math.min(todo.length, i + batch), todo.length);
  }
  const sync = facts ? await hub.sync() : null;
  return { ok: true, model: found.model, messages: todo.length, facts, sync };
}

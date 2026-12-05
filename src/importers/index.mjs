// Importers: whole-account exports (ChatGPT, Claude, Gemini Takeout, Grok, DeepSeek,
// Open WebUI) and single conversations (pasted text, Markdown, saved web pages, JSON).
// Each parser returns { client, messages: [{role, text, at, conv, title}], memories: [{text, at}] }.
//   messages — every message; facts are extracted only from role "user"
//   memories — the vendor's own memory notes about the user
import { readFileSync, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { isZip, listZip } from './zip.mjs';
import { FriendlyError } from '../core/errors.mjs';
import { clientInfo, detectVendor } from '../core/clients.mjs';
import { hash } from '../core/text.mjs';

const MAX_FILE = 512 * 1024 * 1024;

function toIso(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'object' && v.$date) v = v.$date;
  if (typeof v === 'object' && v.$numberLong) v = Number(v.$numberLong);
  if (typeof v === 'number') return new Date(v < 1e12 ? v * 1000 : v).toISOString();
  const d = new Date(v);
  return isNaN(d) ? null : d.toISOString();
}
const roleOf = (r) => (/^(user|human|me|you)$/i.test(String(r || '')) ? 'user' : 'assistant');

// ---- ChatGPT (and DeepSeek, which uses a similar "mapping" tree) -------------
function parseMapping(json) {
  const messages = [];
  let deepseek = false;
  for (const conv of json) {
    const cid = conv.id || conv.conversation_id || hash(String(conv.title) + conv.create_time);
    for (const node of Object.values(conv.mapping || {})) {
      const m = node?.message;
      if (!m) continue;
      if (Array.isArray(m.fragments)) { // DeepSeek
        deepseek = true;
        for (const f of m.fragments) {
          if (typeof f?.content !== 'string' || f.type === 'THINK') continue;
          messages.push({ role: f.type === 'REQUEST' ? 'user' : 'assistant', text: f.content, at: toIso(m.inserted_at), conv: cid, title: conv.title });
        }
        continue;
      }
      const role = m.author?.role;
      if (role !== 'user' && role !== 'assistant') continue;
      const text = (m.content?.parts || []).filter((x) => typeof x === 'string').join('\n');
      if (text.trim()) messages.push({ role, text, at: toIso(m.create_time) || toIso(conv.update_time), conv: cid, title: conv.title });
    }
  }
  return { client: deepseek ? 'deepseek' : 'chatgpt', messages, memories: [] };
}

// ---- Claude web: conversations.json (+ memories.json) -----------------------
function parseClaude(json) {
  const messages = [];
  for (const conv of json) {
    for (const m of conv.chat_messages || []) {
      let text = m.text || '';
      if (!text && Array.isArray(m.content)) text = m.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
      if (text.trim()) messages.push({ role: m.sender === 'human' ? 'user' : 'assistant', text, at: toIso(m.created_at) || toIso(conv.updated_at), conv: conv.uuid, title: conv.name });
    }
  }
  return { client: 'claude-web', messages, memories: [] };
}

function parseClaudeMemories(json) {
  const memories = [];
  for (const m of Array.isArray(json) ? json : [json]) {
    if (typeof m?.conversations_memory === 'string') memories.push({ text: m.conversations_memory, at: null });
    for (const v of Object.values(m?.project_memories || {})) if (typeof v === 'string') memories.push({ text: v, at: null });
  }
  return { client: 'claude-web', messages: [], memories };
}

// ---- Gemini: Google Takeout "My Activity" (JSON or HTML) ---------------------
const GEMINI_PREFIX = /^(?:Prompted|已提示|提示了|已发送提示|You said|你说)\s*[:：]?\s*/i;
function parseGeminiJson(json) {
  const messages = [];
  for (const a of json) {
    if (typeof a?.title !== 'string' || !GEMINI_PREFIX.test(a.title)) continue;
    const at = toIso(a.time);
    messages.push({ role: 'user', text: a.title.replace(GEMINI_PREFIX, ''), at, conv: at?.slice(0, 10) || null, title: 'Gemini' });
  }
  return { client: 'gemini-web', messages, memories: [] };
}

function decodeEntities(s) {
  return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
}
const stripTags = (h) => decodeEntities(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|pre)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();

function parseGeminiHtml(html) {
  const messages = [];
  for (const cell of html.split(/<div class="[^"]*content-cell[^"]*"[^>]*>/).slice(1)) {
    const txt = stripTags(cell.split('</div>')[0]);
    if (GEMINI_PREFIX.test(txt)) messages.push({ role: 'user', text: txt.replace(GEMINI_PREFIX, ''), at: null, conv: null, title: 'Gemini' });
  }
  return { client: 'gemini-web', messages, memories: [] };
}

// ---- Grok ---------------------------------------------------------------------
function parseGrok(json) {
  const messages = [];
  for (const c of json.conversations || []) {
    const cid = c.conversation?.id || c.id || null;
    const title = c.conversation?.title || c.title || null;
    for (const r of c.responses || []) {
      const resp = r.response || r;
      const text = resp.message || resp.text || resp.query || '';
      if (typeof text === 'string' && text.trim()) messages.push({ role: roleOf(resp.sender || resp.role), text, at: toIso(resp.create_time || resp.createTime), conv: cid, title });
    }
  }
  return { client: 'grok-web', messages, memories: [] };
}

// ---- Open WebUI (local models) --------------------------------------------------
function parseOpenWebUI(json) {
  const messages = [];
  for (const c of json) {
    for (const m of c.chat?.messages || []) {
      if (typeof m.content === 'string' && m.content.trim()) messages.push({ role: roleOf(m.role), text: m.content, at: toIso(m.timestamp), conv: c.id, title: c.title || c.chat?.title });
    }
  }
  return { client: 'local-llm', messages, memories: [] };
}

// ---- Generic JSON fallback: any object with a role/sender + text --------------
function parseGeneric(json, client) {
  const messages = [];
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 14) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
    const r = o.role || o.sender || o.author?.role || o.from;
    if (typeof r === 'string' && /^(user|human|assistant|ai|bot|model|system)$/i.test(r) && !/system/i.test(r)) {
      const t = typeof o.text === 'string' ? o.text : typeof o.content === 'string' ? o.content : typeof o.message === 'string' ? o.message
        : Array.isArray(o.content?.parts) ? o.content.parts.filter((x) => typeof x === 'string').join('\n') : '';
      if (t.trim()) messages.push({ role: roleOf(r), text: t, at: toIso(o.created_at || o.create_time || o.timestamp || o.time), conv: 'import', title: null });
      return;
    }
    for (const v of Object.values(o)) walk(v, depth + 1);
  };
  walk(json, 0);
  return { client, messages, memories: [] };
}

// ---- Single conversation as text / Markdown -----------------------------------
const USER_LABEL = /^\s*(?:#{1,4}\s*)?(?:\*\*)?(?:you said|you|user|me|human|q|我说|我|用户|提问)(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*/i;
const AI_LABEL = /^\s*(?:#{1,4}\s*)?(?:\*\*)?(?:chatgpt said|chatgpt|claude said|claude|gemini said|gemini|grok said|grok|assistant|ai|a|bot|model|deepseek|kimi|豆包|通义千问|通义|千问|qwen|助手|回答)(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*/i;
const MD_HEADING_USER = /^\s*#{1,4}\s*(?:you|user|me|human|我|用户)\s*$/i;
const MD_HEADING_AI = /^\s*#{1,4}\s*(?:assistant|chatgpt|claude|gemini|grok|ai|deepseek|kimi|豆包|通义|助手)\s*$/i;

/** Parse a pasted chat. With speaker labels → roles; without → treated as the user's own text. */
export function parseTranscript(text, { title } = {}) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const messages = [];
  let cur = null;
  let labelled = false;
  const conv = 'paste-' + hash(String(text).slice(0, 2000));
  const flush = () => { if (cur && cur.text.trim()) messages.push({ ...cur, text: cur.text.trim() }); cur = null; };
  for (const line of lines) {
    let m;
    if (MD_HEADING_USER.test(line)) { flush(); cur = { role: 'user', text: '' }; labelled = true; continue; }
    if (MD_HEADING_AI.test(line)) { flush(); cur = { role: 'assistant', text: '' }; labelled = true; continue; }
    if ((m = line.match(USER_LABEL))) { flush(); cur = { role: 'user', text: line.slice(m[0].length) + '\n' }; labelled = true; continue; }
    if ((m = line.match(AI_LABEL))) { flush(); cur = { role: 'assistant', text: line.slice(m[0].length) + '\n' }; labelled = true; continue; }
    if (!cur) cur = { role: 'user', text: '' };
    cur.text += line + '\n';
  }
  flush();
  if (!labelled) return { messages: [{ role: 'user', text: String(text).trim(), conv, title: title || null, at: null }], labelled: false };
  return { messages: messages.map((m) => ({ ...m, conv, title: title || null, at: null })), labelled: true };
}

/** Saved conversation web page (ChatGPT has data-message-author-role; others → text). */
function parseSavedPage(html, name) {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || name;
  const conv = 'page-' + hash(html.slice(0, 5000));
  const roleBlocks = [...html.matchAll(/data-message-author-role="(user|assistant)"[^>]*>([\s\S]*?)(?=data-message-author-role="|<\/main>|$)/g)];
  if (roleBlocks.length) {
    return { client: 'chatgpt', messages: roleBlocks.map((b) => ({ role: b[1], text: stripTags(b[2]), conv, title, at: null })).filter((m) => m.text), memories: [] };
  }
  const text = stripTags(html);
  const t = parseTranscript(text, { title });
  return { client: detectVendor(title + '\n' + text), messages: t.messages.map((m) => ({ ...m, conv })), memories: [] };
}

/** Detect + parse one file. Returns a parse result, {generic: json}, or null. */
export function detect(name, data) {
  const lower = name.toLowerCase();
  const str = () => data.toString('utf8').replace(/^﻿/, '');
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const html = str();
    if (/content-cell/.test(html) && /Gemini|Bard/i.test(html)) return parseGeminiHtml(html);
    if (/content-cell/.test(html)) return null; // other Takeout activity pages
    if (/^chat\.html$/i.test(basename(lower))) return null; // ChatGPT's duplicate of conversations.json
    return parseSavedPage(html, name);
  }
  if (lower.endsWith('.md') || lower.endsWith('.txt') || lower.endsWith('.markdown')) {
    const text = str();
    const t = parseTranscript(text, { title: basename(name) });
    return { client: detectVendor(name + '\n' + text), messages: t.messages, memories: [] };
  }
  if (!lower.endsWith('.json')) return null;
  let json;
  try { json = JSON.parse(str()); } catch { return null; }
  if (/memor/.test(lower) && !Array.isArray(json?.[0]?.chat_messages)) return parseClaudeMemories(json);
  if (Array.isArray(json)) {
    const s = json.find((x) => x && typeof x === 'object') || {};
    if ('mapping' in s) return parseMapping(json);
    if ('chat_messages' in s) return parseClaude(json);
    if ('header' in s && 'title' in s) return parseGeminiJson(json);
    if (s.chat && Array.isArray(s.chat.messages)) return parseOpenWebUI(json);
    if (/users?\.json$|projects?\.json$|shared_conversations|message_feedback|model_comparisons/.test(lower)) return null;
  }
  if (Array.isArray(json?.conversations) && json.conversations.some((c) => Array.isArray(c?.responses))) return parseGrok(json);
  return { generic: json };
}

/**
 * Import an export file or a single saved chat (path or {name, buffer}).
 * @param {import('../core/hub.mjs').Hub} hub
 * @param {string|{name: string, buffer: Buffer}} input
 * @param {{client?: string, sync?: boolean}} [opts] client: force the source AI
 */
export async function importFile(hub, input, opts = {}) {
  const name = typeof input === 'string' ? basename(input) : input.name;
  if (typeof input === 'string' && !existsSync(input)) throw new FriendlyError('FILE_NOT_FOUND', { path: input }, 404);
  const buf = typeof input === 'string' ? readFileSync(input) : input.buffer;
  if (buf.length > MAX_FILE) throw new FriendlyError('FILE_TOO_LARGE', {}, 413);
  if (!buf.toString('utf8', 0, 4096).trim() && buf.length < 4096) throw new FriendlyError('FILE_BLANK', {}, 422);
  const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  const kind = /^(png|jpe?g|gif|webp|heic|bmp|tiff?|svg)$/.test(ext) ? 'image' : ext === 'pdf' ? 'pdf'
    : /^(docx?|pages|xlsx?|pptx?|key|numbers|rtf|odt)$/.test(ext) ? 'doc' : /^(mp[34]|mov|m4a|wav|exe|dmg|app|pkg)$/.test(ext) ? 'other' : null;
  if (kind) throw new FriendlyError('FILE_NOT_CHAT', { kind }, 422);
  if (opts.client && !clientInfo(opts.client)) throw new FriendlyError('UNKNOWN_CLIENT', { id: opts.client });

  const files = isZip(buf)
    ? listZip(buf).filter((e) => /\.(json|html?|md|txt)$/i.test(e.name) && !/\/__MACOSX\//.test(e.name) && e.size < MAX_FILE)
    : [{ name, read: () => buf }];

  const byClient = {};
  let unknown = 0;
  for (const f of files) {
    const r = detect(f.name, f.read());
    if (!r) continue;
    let parsed = r;
    if (r.generic !== undefined) {
      parsed = parseGeneric(r.generic, opts.client || null);
      if (!parsed.messages.length) continue;
    }
    const client = opts.client || parsed.client;
    if (!client) { unknown++; continue; }
    const b = (byClient[client] ||= { messages: [], memories: [] });
    b.messages.push(...parsed.messages);
    b.memories.push(...parsed.memories);
  }

  if (!Object.keys(byClient).length) {
    if (unknown) throw new FriendlyError('FILE_UNRECOGNIZED', {}, 422);
    throw new FriendlyError('FILE_EMPTY', {}, 422);
  }
  const result = { file: name, imported: {} };
  for (const [client, parsed] of Object.entries(byClient)) result.imported[client] = await hub.ingest(client, parsed);
  if (opts.sync) result.sync = await hub.sync();
  return result;
}

/** Import a pasted conversation. The source AI is guessed from labels unless given. */
export async function importText(hub, text, opts = {}) {
  if (!text || !String(text).trim()) throw new FriendlyError('PASTE_EMPTY');
  const client = opts.client || detectVendor(text);
  if (!client) throw new FriendlyError('FILE_UNRECOGNIZED', {}, 422);
  if (!clientInfo(client)) throw new FriendlyError('UNKNOWN_CLIENT', { id: client });
  const t = parseTranscript(text, { title: opts.title });
  const r = await hub.ingest(client, { messages: t.messages, memories: [] });
  const result = { file: opts.title || 'paste', imported: { [client]: r }, labelled: t.labelled };
  if (opts.sync) result.sync = await hub.sync();
  return result;
}

// Raw conversation archive: every imported message (user + assistant), secrets masked,
// stored locally as JSON Lines. Facts in store.json are an index on top of this.
import { appendFileSync, readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { maskSecrets, hash, normalize } from './text.mjs';

const MAX_MSG = 20000;

export class Archive {
  constructor(dir) {
    this.file = join(dir, 'archive.jsonl');
  }

  *iter() {
    if (!existsSync(this.file)) return;
    const data = readFileSync(this.file, 'utf8');
    let start = 0;
    while (start < data.length) {
      let end = data.indexOf('\n', start);
      if (end < 0) end = data.length;
      const line = data.slice(start, end);
      start = end + 1;
      if (!line.trim()) continue;
      try { yield JSON.parse(line); } catch { /* skip a torn line */ }
    }
  }

  /**
   * Append messages; skips ones already archived. Call while holding the store lock.
   * @param {{client, conv?, title?, role, text, at?}[]} msgs
   */
  add(msgs) {
    const seen = new Set();
    for (const m of this.iter()) seen.add(m.h);
    const lines = [];
    let added = 0;
    for (const m of msgs) {
      if (!m.text || !String(m.text).trim()) continue;
      const text = maskSecrets(String(m.text).slice(0, MAX_MSG)).text;
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      const h = hash(`${m.client}|${role}|${m.conv || ''}|${normalize(text)}`);
      if (seen.has(h)) continue;
      seen.add(h);
      lines.push(JSON.stringify({ h, client: m.client, conv: m.conv || null, title: m.title ? String(m.title).slice(0, 200) : null, role, text, at: m.at || null }));
      added++;
    }
    if (lines.length) appendFileSync(this.file, lines.join('\n') + '\n', { mode: 0o600 });
    return added;
  }

  stats() {
    const byClient = {};
    const convs = new Set();
    let total = 0;
    for (const m of this.iter()) {
      total++;
      byClient[m.client] = (byClient[m.client] || 0) + 1;
      if (m.conv) convs.add(m.client + '|' + m.conv);
    }
    return { messages: total, conversations: convs.size, byClient };
  }

  /** Simple local full-text search (words + CJK bigrams), newest first among equals. */
  search(query, { limit = 20, clients = null } = {}) {
    const toks = tokens(query);
    if (!toks.length) return [];
    const hits = [];
    for (const m of this.iter()) {
      if (clients && !clients.includes(m.client)) continue;
      const lower = m.text.toLowerCase();
      let matched = 0;
      for (const t of toks) if (lower.includes(t)) matched++;
      const score = matched / toks.length;
      if (score < (toks.length <= 2 ? 1 : 0.6)) continue;
      hits.push({ score, m });
    }
    hits.sort((a, b) => b.score - a.score || String(b.m.at || '').localeCompare(String(a.m.at || '')));
    return hits.slice(0, limit).map(({ score, m }) => ({
      client: m.client, conv: m.conv, title: m.title, role: m.role, at: m.at, score: +score.toFixed(2),
      snippet: snippet(m.text, toks),
    }));
  }

  conversation(client, conv) {
    const out = [];
    for (const m of this.iter()) if (m.client === client && m.conv === conv) out.push({ role: m.role, text: m.text, at: m.at, title: m.title });
    return out;
  }

  /** Every archived message (for export). */
  all() { return [...this.iter()].map(({ h, ...m }) => m); }

  reload() {}

  /**
   * Blank out sentences the user deleted for good. Each message keeps its id (so importing the
   * same export again doesn't bring the words back); only the text changes. Returns how many
   * messages changed. Call while holding the store lock.
   */
  redact(phrases) {
    const list = phrases.map((p) => String(p).trim()).filter((p) => p.length >= 4)
      .map((p) => p.replace(/[\s.。!！?？;；,，]+$/u, ''))
      .flatMap((p) => [p, p.replace(/^(?:我|I(?:'m| am)?\s)/i, '').trim()])
      .filter((p, i, all) => p.length >= 4 && all.indexOf(p) === i)
      .sort((a, b) => b.length - a.length);
    if (!list.length || !existsSync(this.file)) return 0;
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Case, spaces and line breaks don't matter: "I TAKE PROZAC  EVERY\nMORNING" is the same words.
    const re = new RegExp(list.map((x) => esc(x).replace(/\s+/g, '\\s+')).join('|'), 'gi');
    let changed = 0;
    const out = [];
    for (const m of this.iter()) {
      const text = m.text.replace(re, '[removed]');
      if (text !== m.text) changed++;
      out.push(JSON.stringify({ ...m, text }));
    }
    if (changed) { writeFileSync(this.file + '.tmp', out.join('\n') + '\n', { mode: 0o600 }); renameSync(this.file + '.tmp', this.file); }
    return changed;
  }

  clear() {
    if (existsSync(this.file)) { writeFileSync(this.file + '.tmp', ''); renameSync(this.file + '.tmp', this.file); }
  }
}

export function tokens(q) {
  const s = String(q).toLowerCase();
  const out = new Set();
  for (const w of s.match(/[a-z0-9][a-z0-9'+#.-]*/g) || []) if (w.length >= 2) out.add(w);
  for (const run of s.match(/[一-鿿]+/g) || []) {
    if (run.length === 1) out.add(run);
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
  }
  return [...out];
}

function snippet(text, toks) {
  const lower = text.toLowerCase();
  let pos = -1;
  for (const t of toks) { pos = lower.indexOf(t); if (pos >= 0) break; }
  const start = Math.max(0, pos - 80);
  const s = text.slice(start, start + 280).replace(/\s+/g, ' ');
  return (start > 0 ? '…' : '') + s + (start + 280 < text.length ? '…' : '');
}

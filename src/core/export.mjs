// Export everything MindFerry holds, so leaving is easy: one Markdown file, a JSON file,
// or a folder of Markdown notes that Obsidian / Logseq open as a vault.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATEGORY_LABELS } from './card.mjs';

const safe = (s) => String(s || 'untitled').replace(/[\\/:*?"<>|#^[\]\n\r]+/g, ' ').trim().slice(0, 80) || 'untitled';

function factsByCategory(facts) {
  const by = {};
  for (const f of facts) if (f.status === 'active') (by[f.category] ||= []).push(f);
  return by;
}

/** One Markdown document: the profile, then every fact by category. */
export function toMarkdown(data, profileText = '') {
  let out = `# MindFerry export\n\nExported ${data.exportedAt}. Everything below stayed on your computer.\n\n`;
  if (profileText) out += profileText.replace(/^# /, '## ').replace(/\n## /g, '\n### ') + '\n';
  out += '\n## All facts\n';
  for (const [cat, list] of Object.entries(factsByCategory(data.facts))) {
    out += `\n### ${CATEGORY_LABELS[cat]?.en || cat}\n`;
    for (const f of list) out += `- ${f.text} _(${f.sensitivity}; from ${f.sources.map((s) => s.client).join(', ')}; ${String(f.observedAt).slice(0, 10)})_\n`;
  }
  return out;
}

/** A folder of notes: About me.md, Facts/<category>.md, Conversations/<ai>/<title>.md */
export function toFolder(data, dir, profileText = '') {
  mkdirSync(join(dir, 'Facts'), { recursive: true });
  writeFileSync(join(dir, 'About me.md'), profileText || '# About me\n');
  for (const [cat, list] of Object.entries(factsByCategory(data.facts))) {
    const body = list.map((f) => `- ${f.text}\n  - sensitivity:: ${f.sensitivity}\n  - from:: ${f.sources.map((s) => `[[${s.client}]]`).join(' ')}\n  - date:: ${String(f.observedAt).slice(0, 10)}`).join('\n');
    writeFileSync(join(dir, 'Facts', `${CATEGORY_LABELS[cat]?.en || cat}.md`), `# ${CATEGORY_LABELS[cat]?.en || cat}\n\n${body}\n`);
  }
  const convs = new Map();
  for (const m of data.conversations || []) {
    const k = m.client + '\u0000' + (m.conv || 'loose');
    if (!convs.has(k)) convs.set(k, { client: m.client, title: m.title || m.conv || 'chat', msgs: [] });
    convs.get(k).msgs.push(m);
  }
  const used = new Set();
  for (const c of convs.values()) {
    const folder = join(dir, 'Conversations', safe(c.client));
    mkdirSync(folder, { recursive: true });
    let name = safe(c.title);
    for (let n = 2; used.has(c.client + '/' + name); n++) name = `${safe(c.title)} (${n})`;
    used.add(c.client + '/' + name);
    const body = c.msgs.map((m) => `**${m.role === 'user' ? 'Me' : c.client}**${m.at ? ` · ${String(m.at).slice(0, 16).replace('T', ' ')}` : ''}\n\n${m.text}`).join('\n\n---\n\n');
    writeFileSync(join(folder, name + '.md'), `# ${c.title}\n\n${body}\n`);
  }
  writeFileSync(join(dir, 'mindferry-export.json'), JSON.stringify(data, null, 2));
  return { facts: data.facts.length, conversations: convs.size, dir };
}

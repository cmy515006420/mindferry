// Demo data: made-up people ("Lin Xiaoyu" / 林小雨, and "Alex Moreno" in English). Used by `mindferry demo`,
// the "Try with sample data" button, screenshots and tests. No real person's data.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { importFile, importText } from './importers/index.mjs';

const ex = (f) => fileURLToPath(new URL('../examples/' + f, import.meta.url));

/** lang 'en' loads an English-speaking made-up person ("Alex Moreno"), otherwise 林小雨. */
export async function loadDemo(hub, { lang = 'zh' } = {}) {
  const dir = lang === 'en' ? 'demo-en/' : 'exports/';
  await importFile(hub, ex(dir + 'chatgpt-conversations.json'));
  await importFile(hub, ex(dir + 'gemini-MyActivity.json'));
  await importFile(hub, ex(dir + 'grok-export.json'));
  await importFile(hub, ex(dir + 'deepseek-conversations.json'));
  await hub.sync({ now: '2026-01-15T09:00:00.000Z' });
  await importFile(hub, ex(dir + 'claude-conversations.json'));
  await importFile(hub, ex(dir + 'claude-memories.json'));
  await importText(hub, readFileSync(ex(lang === 'en' ? 'demo-en/chatgpt-copied.txt' : 'single-chats/chatgpt-copied.txt'), 'utf8'));
  await hub.submit('claude-code', lang === 'en' ? [
    { text: 'I prefer TypeScript and small, well-tested pull requests.', category: 'preferences' },
    { text: 'Working on Pebble, an open-source notes app (React + SQLite).', category: 'projects' },
  ] : [
    { text: '我喜欢小而有测试的 PR。', category: 'preferences' },
    { text: 'Pebble 用 React + SQLite 写。', category: 'projects' },
  ]);
  await hub.setEnabled('codex', true);
  await hub.setEnabled('claude-web', true);
  return hub.sync();
}

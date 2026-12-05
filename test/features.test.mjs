import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hub } from '../src/core/hub.mjs';
import { importFile, importText } from '../src/importers/index.mjs';
import { createMcpHandler } from '../src/mcp/server.mjs';
import { tmpDir } from './helpers.mjs';

const ex = (f) => fileURLToPath(new URL('../examples/' + f, import.meta.url));

test('archive: every message is kept; search needs "Everything" access', async () => {
  const hub = new Hub(tmpDir());
  await importFile(hub, ex('exports/chatgpt-conversations.json'), { sync: true });
  assert.equal(hub.status().archive.messages, 4);
  let r = await hub.search('codex', '咖啡');
  assert.equal(r.facts.length, 1);
  assert.equal(r.conversations, null);
  await assert.rejects(hub.readConversation('codex', 'chatgpt', 'x'), (e) => e.code === 'ACCESS_FACTS_ONLY');
  await hub.setRule('codex', { preset: 'everything' });
  r = await hub.search('codex', '快速排序');
  assert.equal(r.conversations.length, 1);
  const conv = await hub.readConversation('codex', r.conversations[0].client, r.conversations[0].conv);
  assert.ok(conv.some((m) => m.role === 'assistant'));
  // "Everything" also unlocks sensitive facts, but never secret ones
  assert.match(hub.card('codex').text, /过敏/);
});

test('archive: re-import does not duplicate messages', async () => {
  const hub = new Hub(tmpDir());
  await importFile(hub, ex('exports/chatgpt-conversations.json'));
  const r = await importFile(hub, ex('exports/chatgpt-conversations.json'));
  assert.equal(r.imported.chatgpt.archived, 0);
  assert.equal(hub.status().archive.messages, 4);
});

test('paste: ChatGPT copy-all text is detected and only user lines become facts', async () => {
  const hub = new Hub(tmpDir());
  const r = await importText(hub, readFileSync(ex('single-chats/chatgpt-copied.txt'), 'utf8'), { sync: true });
  assert.ok(r.imported.chatgpt);
  assert.equal(r.labelled, true);
  const texts = hub.read().items.map((i) => i.text);
  assert.ok(texts.some((t) => t.includes('吉他')));
  assert.ok(texts.some((t) => t.includes('民谣')));
  assert.ok(!texts.some((t) => t.includes('杭州'))); // said by the AI, not the user
});

test('paste: unlabeled text without a chosen AI asks which AI', async () => {
  const hub = new Hub(tmpDir());
  await assert.rejects(importText(hub, '我喜欢跑步。'), (e) => e.code === 'FILE_UNRECOGNIZED');
  await assert.rejects(importText(hub, '   '), (e) => e.code === 'PASTE_EMPTY');
  const r = await importText(hub, '我喜欢跑步。', { client: 'kimi' });
  assert.equal(r.imported.kimi.new, 1);
});

test('single chats: Markdown and saved ChatGPT page', async () => {
  const hub = new Hub(tmpDir());
  const md = await importFile(hub, ex('single-chats/claude-chat.md'), { sync: true });
  assert.ok(md.imported['claude-web']);
  const page = await importFile(hub, ex('single-chats/chatgpt-saved-page.html'), { sync: true });
  assert.ok(page.imported.chatgpt);
  const texts = hub.read().items.map((i) => i.text);
  assert.ok(texts.some((t) => /half marathon/.test(t)));
  assert.ok(texts.some((t) => /oolong/.test(t)));
  assert.ok(!texts.some((t) => /lovely/.test(t)));
});

test('more sources: DeepSeek export and Open WebUI (local models)', async () => {
  const hub = new Hub(tmpDir());
  const ds = await importFile(hub, ex('exports/deepseek-conversations.json'), { sync: true });
  assert.ok(ds.imported.deepseek);
  const ow = await importFile(hub, ex('exports/open-webui-export.json'), { sync: true });
  assert.ok(ow.imported['local-llm']);
  const texts = hub.read().items.map((i) => i.text);
  assert.ok(texts.some((t) => /雅思/.test(t)));
  assert.ok(texts.some((t) => /Proxmox/.test(t)));
  assert.ok(!texts.some((t) => /AI助手/.test(t))); // AI talking about itself is not a fact
  assert.ok(!texts.some((t) => /用户在备考/.test(t))); // hidden reasoning is skipped
});

test('pause: a paused AI gets nothing and the log shows who took what', async () => {
  const dir = tmpDir();
  const hub = new Hub(dir);
  await importFile(hub, ex('exports/chatgpt-conversations.json'), { sync: true });
  const handle = createMcpHandler(hub, 'claude-code');
  const call = async (name, args = {}) => (await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).result;
  assert.match((await call('memory_pull')).content[0].text, /林小雨/);
  await hub.setPaused('claude-code', true);
  const paused = (await call('memory_pull')).content[0].text;
  assert.match(paused, /paused/);
  assert.doesNotMatch(paused, /林小雨/);
  assert.equal((await call('memory_search', { query: '杭州' })).isError, true);
  const log = hub.accessLog({ client: 'claude-code' });
  assert.deepEqual(log.map((e) => e.action).slice(0, 2), ['paused', 'pull']);
  assert.ok(log[1].count > 0);
});

test('views: how each AI sees you', async () => {
  const hub = new Hub(tmpDir());
  await importFile(hub, ex('exports/chatgpt-conversations.json'));
  await importFile(hub, ex('exports/grok-export.json'));
  await hub.sync();
  const v = hub.views();
  assert.ok(v.chatgpt.some((i) => /林小雨/.test(i.text)));
  assert.ok(v['grok-web'].some((i) => /vegetarian/.test(i.text)));
});

test('store: a damaged data file is backed up, not fatal', async () => {
  const dir = tmpDir();
  writeFileSync(join(dir, 'store.json'), '{ broken');
  const hub = new Hub(dir);
  assert.equal(hub.status().items, 0);
  assert.match(hub.status().recovered || hub.store.lastRecovery, /broken-/);
});

test('wipe: delete everything', async () => {
  const hub = new Hub(tmpDir());
  await importFile(hub, ex('exports/chatgpt-conversations.json'), { sync: true });
  await hub.wipe();
  const s = hub.status();
  assert.equal(s.items, 0);
  assert.equal(s.archive.messages, 0);
});

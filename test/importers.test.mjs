import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Hub } from '../src/core/hub.mjs';
import { importFile } from '../src/importers/index.mjs';
import { tmpDir, makeZip } from './helpers.mjs';

const ex = (f) => fileURLToPath(new URL('../examples/exports/' + f, import.meta.url));

test('import: ChatGPT conversations.json → only user self-statements', async () => {
  const hub = new Hub(tmpDir());
  const r = await importFile(hub, ex('chatgpt-conversations.json'), { sync: true });
  assert.equal(r.imported.chatgpt.new, 9);
  const texts = hub.read().items.map((i) => i.text);
  assert.ok(texts.some((t) => t.includes('林小雨')));
  assert.ok(!texts.some((t) => t.includes('服务器')));    // assistant text ignored
  assert.ok(!texts.some((t) => t.includes('快速排序'))); // request, not a fact
  const card = hub.card('claude-web').text;
  assert.match(card, /前端工程师/);
  assert.doesNotMatch(card, /过敏|月薪|老婆/);
});

test('import: re-importing the same file adds nothing', async () => {
  const hub = new Hub(tmpDir());
  await importFile(hub, ex('chatgpt-conversations.json'), { sync: true });
  const r = await importFile(hub, ex('chatgpt-conversations.json'), { sync: true });
  assert.equal(r.imported.chatgpt.new, 0);
  assert.equal(r.sync.processed, 0);
});

test('import: Claude zip (conversations + memories) — newer city wins over ChatGPT', async () => {
  const hub = new Hub(tmpDir());
  await importFile(hub, ex('chatgpt-conversations.json'), { sync: true });
  const zip = makeZip({
    'conversations.json': readFileSync(ex('claude-conversations.json')),
    'memories.json': readFileSync(ex('claude-memories.json')),
    'users.json': '[{"uuid":"u","full_name":"Fictional"}]',
  });
  const r = await importFile(hub, { name: 'data-export.zip', buffer: zip }, { sync: true });
  assert.ok(r.imported['claude-web'].new >= 4);
  assert.equal(r.sync.conflicts, 1);
  const card = hub.card('chatgpt').text;
  assert.match(card, /上海/);
  assert.doesNotMatch(card, /杭州。/);
  assert.match(card, /Pebble/);
  assert.match(card, /TypeScript over JavaScript/);
});

test('import: Gemini Takeout JSON — ID number masked and never shared', async () => {
  const hub = new Hub(tmpDir());
  const r = await importFile(hub, ex('gemini-MyActivity.json'), { sync: true });
  assert.equal(r.imported['gemini-web'].new, 2);
  const raw = JSON.stringify(hub.read());
  assert.ok(!raw.includes('110101199003071234'));
  const card = hub.card('codex').text;
  assert.match(card, /徒步/);
  assert.doesNotMatch(card, /身份证/);
});

test('import: Gemini Takeout HTML', async () => {
  const hub = new Hub(tmpDir());
  const html = '<html><div class="outer-cell"><div class="header-cell"><p class="mdl-typography--title">Gemini Apps<br></p></div><div class="content-cell mdl-cell">Prompted&nbsp;我喜欢爵士乐。<br></div></div></html>';
  const r = await importFile(hub, { name: 'MyActivity.html', buffer: Buffer.from(html) });
  assert.equal(r.imported['gemini-web'].new, 1);
});

test('import: Grok export — english, health filtered', async () => {
  const hub = new Hub(tmpDir());
  await importFile(hub, ex('grok-export.json'), { sync: true });
  const card = hub.card('claude-code').text;
  assert.match(card, /vegetarian/);
  assert.doesNotMatch(card, /anxiety/);
});

test('import: unknown format needs a client; generic walker then works', async () => {
  const hub = new Hub(tmpDir());
  const buf = Buffer.from(JSON.stringify({ chats: [{ messages: [{ role: 'user', content: 'I live in Porto.' }, { role: 'assistant', content: 'I live in the cloud.' }] }] }));
  await assert.rejects(importFile(hub, { name: 'other.json', buffer: buf }), (e) => e.code === 'FILE_UNRECOGNIZED');
  const r2 = await importFile(hub, { name: 'other.json', buffer: buf }, { client: 'grok-web', sync: true });
  assert.equal(r2.imported['grok-web'].new, 1);
});

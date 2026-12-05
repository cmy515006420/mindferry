// Edge cases from docs/测试/边界情况.md: wrong files, duplicates, odd paths, other languages,
// interrupted writes and big exports. Each test uses a throwaway data folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { Hub } from '../src/core/hub.mjs';
import { importFile, importText } from '../src/importers/index.mjs';
import { tmpDir } from './helpers.mjs';

const friendly = (code) => (e) => e.code === code || (code === '*' && !!e.code);

test('wrong files get a plain-language error, never a crash', async () => {
  const hub = new Hub(tmpDir());
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  await assert.rejects(importFile(hub, { name: 'photo.png', buffer: png }), friendly('*'));
  await assert.rejects(importFile(hub, { name: 'empty.json', buffer: Buffer.alloc(0) }), friendly('*'));
  await assert.rejects(importFile(hub, { name: 'broken.zip', buffer: Buffer.from('PK\x03\x04garbage-not-a-zip') }), friendly('*'));
  await assert.rejects(importFile(hub, { name: 'other.json', buffer: Buffer.from('{"invoice":42,"total":"9.99"}') }), friendly('*'));
  assert.equal(hub.read().items.length, 0);
});

test('importing the same export twice adds nothing the second time', async () => {
  const hub = new Hub(tmpDir());
  const conv = [{ id: 'c1', title: 't', mapping: { a: { message: { author: { role: 'user' }, content: { parts: ['I am a beekeeper in Kyoto.'] }, create_time: 1700000000 } } } }];
  const file = { name: 'conversations.json', buffer: Buffer.from(JSON.stringify(conv)) };
  const a = await importFile(hub, file, { sync: true });
  const b = await importFile(hub, file, { sync: true });
  const n = (r) => Object.values(r.imported).reduce((s, x) => s + x.new, 0);
  assert.ok(n(a) >= 1);
  assert.equal(n(b), 0);
});

test('an older export imported after a newer one does not overwrite the newer fact', async () => {
  const hub = new Hub(tmpDir());
  const exp = (city, t) => ({ name: 'conversations.json', buffer: Buffer.from(JSON.stringify([{ id: 'c-' + city, title: 'x', mapping: { a: { message: { author: { role: 'user' }, content: { parts: [`I live in ${city}.`] }, create_time: t } } } }])) });
  await importFile(hub, exp('Berlin', Date.parse('2026-06-01') / 1000), { sync: true });
  await importFile(hub, exp('Paris', Date.parse('2025-01-01') / 1000), { sync: true });
  const active = hub.read().items.filter((i) => i.category === 'location' && i.status === 'active').map((i) => i.text);
  assert.ok(active.some((t) => /Berlin/.test(t)), 'newer city stays');
  assert.ok(!active.some((t) => /Paris/.test(t)), 'older city kept only as history');
});

test('data folder with spaces and Chinese characters works', async () => {
  const dir = join(tmpDir(), '我的 资料 folder');
  mkdirSync(dir, { recursive: true });
  const hub = new Hub(dir);
  await importText(hub, 'I am a violin teacher.', { client: 'chatgpt', sync: true });
  assert.ok(hub.read().items.length >= 1);
  assert.ok(new Hub(dir).read().items.length >= 1, 're-opens fine');
});

test('Japanese, Korean and mixed text do not crash and Chinese/English facts are found', async () => {
  const hub = new Hub(tmpDir());
  await importText(hub, '私はエンジニアです。東京に住んでいます。\n저는 서울에 살아요.\n我是一名设计师。I prefer short answers.', { client: 'chatgpt', sync: true });
  const texts = hub.read().items.map((i) => i.text).join('\n');
  assert.match(texts, /设计师/);
  assert.match(texts, /short answers/);
});

test('a half-written state file (power loss) falls back instead of losing everything', async () => {
  const dir = tmpDir();
  const hub = new Hub(dir);
  await importText(hub, 'I am a carpenter.', { client: 'chatgpt', sync: true });
  await importText(hub, 'I prefer short answers.', { client: 'chatgpt', sync: true });
  const file = readdirState(dir);
  const good = readFileSync(file, 'utf8');
  writeFileSync(file, good.slice(0, Math.floor(good.length / 2)));
  let state;
  assert.doesNotThrow(() => { state = new Hub(dir).read(); });
  assert.ok(state.items.some((i) => /carpenter/.test(i.text)), 'recovered from the last good copy');
});

test('10,000 conversations import in reasonable time', async () => {
  const hub = new Hub(tmpDir());
  const convs = Array.from({ length: 10000 }, (_, k) => ({
    id: 'c' + k, title: 'chat ' + k,
    mapping: { a: { message: { author: { role: 'user' }, content: { parts: [k % 500 === 0 ? `I am learning instrument number ${k}.` : `What is ${k} plus ${k}?`] }, create_time: 1700000000 + k } } },
  }));
  const t0 = Date.now();
  let r;
  try {
    r = await importFile(hub, { name: 'conversations.json', buffer: Buffer.from(JSON.stringify(convs)) }, { sync: true });
  } catch (e) { console.log(e); throw e; }
  console.log(JSON.stringify(r.imported));
  const ms = Date.now() - t0;
  assert.equal(r.imported.chatgpt.archived, 10000);
  assert.equal(r.imported.chatgpt.new, 20);
  assert.ok(ms < 30000, `took ${ms} ms`);
  console.log(`# 10k conversations: ${ms} ms`);
});

function readdirState(dir) {
  for (const f of ['store.json']) if (existsSync(join(dir, f))) return join(dir, f);
  throw new Error('state file not found in ' + dir);
}

test('delete everything leaves no last-good copy behind', async () => {
  const dir = tmpDir();
  const hub = new Hub(dir);
  await importText(hub, 'I am a carpenter.', { client: 'chatgpt', sync: true });
  await importText(hub, 'I prefer short answers.', { client: 'chatgpt', sync: true });
  assert.ok(existsSync(join(dir, 'store.json.prev')));
  await hub.wipe({ keepCopy: false });
  assert.ok(!existsSync(join(dir, 'store.json.prev')));
  assert.doesNotMatch(readFileSync(join(dir, 'store.json'), 'utf8'), /carpenter/);
});

test('delete for good removes the words from facts, trash, the chat archive and the last-good copy', async () => {
  const dir = tmpDir();
  const hub = new Hub(dir);
  await importText(hub, 'I am a carpenter. I take sertraline for depression.', { client: 'chatgpt', sync: true });
  await importText(hub, 'I prefer short answers.', { client: 'chatgpt', sync: true });
  const it = hub.read().items.find((i) => /sertraline/.test(i.text));
  await hub.updateItem(it.id, { delete: true });
  await hub.forgetForGood(it.id);
  for (const f of ['store.json', 'archive.jsonl']) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /sertraline/, f);
  assert.ok(!existsSync(join(dir, 'store.json.prev')) || !/sertraline/.test(readFileSync(join(dir, 'store.json.prev'), 'utf8')));
  assert.match(readFileSync(join(dir, 'archive.jsonl'), 'utf8'), /carpenter/, 'the rest of the chat stays');
  await importText(hub, 'I am a carpenter. I take sertraline for depression.', { client: 'chatgpt', sync: true });
  assert.ok(!hub.read().items.some((i) => /sertraline/.test(i.text)), 'importing the same chat again does not bring it back');
});

test('CLI: forget / restore / lock / pause / rule / conflicts work on facts by id', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'mf-cli-'));
  const hub = new Hub(dir);
  await hub.submit('claude-code', [{ text: 'I love bouldering on weekends.', category: 'preferences' }]);
  await hub.sync();
  const id = hub.read().items[0].id;
  const run = (...a) => spawnSync(process.execPath, ['bin/mindferry.mjs', '--data', dir, '--lang', 'en', ...a], { encoding: 'utf8' });
  assert.match(run('lock', id).stdout, /Locked/);
  assert.equal(new Hub(dir).read().items[0].locked, true);
  assert.match(run('forget', id).stdout, /Recently deleted/);
  assert.match(run('restore', id).stdout, /Restored/);
  assert.equal(run('forget', 'nope').status, 2);
  assert.match(run('pause', 'codex').stdout, /Paused/);
  assert.equal(new Hub(dir).read().clients.codex.paused, true);
  assert.match(run('rule', 'chatgpt', 'everything').stdout, /everything/);
  assert.equal(run('rule', 'chatgpt', 'bogus').status, 2);
  assert.match(run('conflicts').stdout, /Nothing changed/);
  assert.match(run('forget', id, '--for-good').stdout, /for good/);
  assert.equal(new Hub(dir).read().items.length, 0);
});

test('delete for good also covers AI replies, later imports of the same words, and kept wipe copies', async () => {
  const dir = tmpDir();
  const hub = new Hub(dir);
  const chat = (n) => ({ client: 'chatgpt', messages: [
    { role: 'user', text: 'I drink too much on weekends. I like hiking.', at: '2026-01-0' + n + 'T10:00:00Z', conv: 'c' + n },
    { role: 'assistant', text: 'Since you drink too much on weekends, maybe plan dry Saturdays.', at: '2026-01-0' + n + 'T10:01:00Z', conv: 'c' + n },
  ] });
  await hub.ingest('chatgpt', chat(1));
  await hub.sync();
  const item = hub.read().items.find((i) => /drink/.test(i.text));
  assert.ok(item);
  await hub.forgetForGood(item.id);
  const archive = readFileSync(join(dir, 'archive.jsonl'), 'utf8');
  assert.doesNotMatch(archive, /drink too much/i);
  assert.match(archive, /hiking/);
  // The same sentence in a new chat is not archived and not learned again.
  await hub.ingest('chatgpt', chat(2));
  await hub.sync();
  assert.doesNotMatch(readFileSync(join(dir, 'archive.jsonl'), 'utf8'), /I drink too much/i);
  assert.ok(!hub.read().items.some((i) => /drink/.test(i.text)));
});

test('words deleted for good stay gone after Delete everything and with lead-ins or line breaks', async () => {
  const dir = tmpDir();
  const hub = new Hub(dir);
  const chat = { messages: [{ role: 'user', text: 'I take Prozac every morning. I like tea.', at: '2026-01-01T10:00:00Z', conv: 'a' }] };
  await hub.ingest('chatgpt', chat); await hub.sync();
  await hub.forgetForGood(hub.read().items.find((i) => /Prozac/.test(i.text)).id);
  await hub.wipe();
  await hub.ingest('chatgpt', chat);
  await hub.ingest('chatgpt', { messages: [{ role: 'user', text: 'Ugh, I take Prozac\nevery morning.', at: '2026-01-02T10:00:00Z', conv: 'b' }] });
  await hub.sync();
  assert.doesNotMatch(readFileSync(join(dir, 'archive.jsonl'), 'utf8'), /Prozac/);
  assert.ok(!hub.read().items.some((i) => /Prozac/.test(i.text)));
  assert.ok(hub.read().items.some((i) => /tea/.test(i.text)));
});

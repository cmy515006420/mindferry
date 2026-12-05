import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../src/core/hub.mjs';
import { tmpDir } from './helpers.mjs';

const T1 = '2026-01-01T00:00:00.000Z', T2 = '2026-02-01T00:00:00.000Z', T3 = '2026-03-01T00:00:00.000Z';

test('sync: gather from several AIs, distribute by rule, sensitive items stay home', async () => {
  const hub = new Hub(tmpDir());
  await hub.submit('chatgpt', ['我叫林小雨。我住在杭州。我是一名前端工程师。我对花生过敏。我老婆在银行上班。'], { raw: true, now: T1 });
  await hub.submit('claude-code', [{ text: 'Prefers concise answers in Chinese.', category: 'communication' }, { text: 'Is building an open-source note app called Pebble.' , category: 'projects'}], { now: T1 });
  const r = await hub.sync({ now: T1 });
  assert.equal(r.processed, 7);
  assert.equal(r.perClient.chatgpt.in, 5);

  const p = await hub.pull('claude-code', { now: T1 });
  assert.match(p.card, /林小雨/);
  assert.doesNotMatch(p.card, /杭州/);   // coding agents get "just what they need": no location by default
  assert.doesNotMatch(p.card, /过敏/);   // health: not shared
  assert.doesNotMatch(p.card, /老婆/);   // other people: not shared
  assert.equal(p.newCount, 2);           // name, job (its own items excluded from "new")
  const chat = await hub.pull('claude-desktop', { now: T1 });
  assert.match(chat.card, /杭州/);       // chat AIs do get the city

  const web = hub.card('chatgpt');
  assert.match(web.text, /Pebble/);
  assert.doesNotMatch(web.text, /过敏|老婆/);
});

test('sync: second sync only processes new; repeat pull returns nothing new', async () => {
  const hub = new Hub(tmpDir());
  await hub.submit('chatgpt', ['我住在杭州。'], { raw: true, now: T1 });
  await hub.sync({ now: T1 });
  await hub.pull('codex', { now: T1 });
  const again = await hub.submit('chatgpt', ['我住在杭州。'], { raw: true, now: T2 });
  assert.equal(again.duplicates, 1);
  const r = await hub.sync({ now: T2 });
  assert.equal(r.processed, 0);
  assert.equal((await hub.pull('codex', { now: T2 })).newCount, 0);
});

test('sync: conflict → newer wins and is flagged; older import does not override', async () => {
  const hub = new Hub(tmpDir());
  await hub.submit('chatgpt', [{ text: '我住在杭州。', observedAt: T1 }]);
  await hub.sync({ now: T1 });
  await hub.submit('gemini-cli', [{ text: '我住在上海。', observedAt: T2 }]);
  const r = await hub.sync({ now: T2 });
  assert.equal(r.conflicts, 1);
  let card = hub.card('claude-desktop').text;
  assert.match(card, /上海/);
  assert.doesNotMatch(card, /杭州/);
  const st = hub.status();
  assert.equal(st.conflicts, 1);
  const cur = hub.read().items.find((i) => i.status === 'active' && i.slot === 'location.home');
  assert.equal(cur.conflict.previousText, '我住在杭州。');

  // An old export (observed earlier) arriving later must not win.
  await hub.submit('grok-web', [{ text: '我住在北京。', observedAt: T1 }]);
  const r2 = await hub.sync({ now: T3 });
  assert.equal(r2.stale, 1);
  card = hub.card('claude-desktop').text;
  assert.match(card, /上海/);
  assert.doesNotMatch(card, /北京/);
});

test('rules: user can unlock sensitive for one AI, never secret', async () => {
  const hub = new Hub(tmpDir());
  await hub.submit('chatgpt', ['我对花生过敏。', '我的护照号是E12345678。'], { raw: true, now: T1 }); // privacy-scan:allow
  await hub.sync({ now: T1 });
  await hub.setRule('claude-code', { maxSensitivity: 'sensitive', categories: ['health', 'ids', 'identity'] });
  const card = hub.card('claude-code').text;
  assert.match(card, /过敏/);
  assert.doesNotMatch(card, /护照/);
  assert.doesNotMatch(hub.card('claude-desktop').text, /过敏/);
  const raw = JSON.stringify(hub.read());
  assert.ok(!raw.includes('E12345678')); // privacy-scan:allow
});

test('items: locking an item removes it from every card', async () => {
  const hub = new Hub(tmpDir());
  await hub.submit('chatgpt', ['我住在杭州。'], { raw: true, now: T1 });
  await hub.sync({ now: T1 });
  const id = hub.read().items[0].id;
  await hub.updateItem(id, { locked: true });
  assert.doesNotMatch(hub.card('claude-desktop').text, /杭州/);
});

test('status: per-AI last sync time and new counts', async () => {
  const hub = new Hub(tmpDir());
  await hub.setEnabled('claude-desktop', true);
  await hub.submit('chatgpt', ['I live in Lisbon. I am a product designer.'], { raw: true, now: T1 });
  await hub.sync({ now: T1 });
  const st = hub.status();
  const codex = st.clients.find((c) => c.id === 'claude-desktop');
  const gpt = st.clients.find((c) => c.id === 'chatgpt');
  assert.equal(codex.lastSyncAt, T1);
  assert.equal(codex.lastOut, 2);
  assert.equal(gpt.lastIn, 2);
  assert.equal(gpt.pendingOut, 0);
  assert.equal(st.clients.find((c) => c.id === 'grok-bot').lastSyncAt, null);
});

test('card: english card when items are english, respects length limit', async () => {
  const hub = new Hub(tmpDir());
  const many = Array.from({ length: 80 }, (_, i) => `I like hobby number ${i}.`);
  await hub.submit('chatgpt', many, { now: T1 });
  await hub.sync({ now: T1 });
  const c = hub.card('claude-desktop');
  assert.equal(c.lang, 'en');
  assert.ok(c.text.length <= 1500 + 2);
  assert.ok(c.itemIds.length < 80);
});

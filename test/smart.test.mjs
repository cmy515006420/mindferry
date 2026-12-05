import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Hub } from '../src/core/hub.mjs';
import { importText } from '../src/importers/index.mjs';
import { detectLocalModel, tidyWithLocalModel } from '../src/core/llm.mjs';
import { tmpDir } from './helpers.mjs';

async function hubWithChat() {
  const hub = new Hub(tmpDir());
  await importText(hub, 'User: honestly the thing is, being a vet in a small town means my weekends are never free\nChatGPT: That sounds demanding.', { client: 'chatgpt', sync: true });
  return hub;
}

test('local model tier: detects a server, skips embedding-only, submits facts it finds', async () => {
  let calls = 0;
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', (d) => { b += d; });
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'nomic-embed-text' }, { name: 'tiny-chat:1b' }] }));
      calls++;
      assert.match(JSON.parse(b).messages[1].content, /vet in a small town/);
      res.end(JSON.stringify({ message: { content: '{"facts":["I am a vet in a small town.","My weekends are rarely free."]}' } }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const endpoints = [{ kind: 'ollama', base, list: '/api/tags', chat: '/api/chat' }];
  const found = await detectLocalModel({ endpoints });
  assert.equal(found.model, 'tiny-chat:1b');
  const hub = await hubWithChat();
  const before = hub.status().items;
  const r = await tidyWithLocalModel(hub, { found });
  assert.equal(r.ok, true);
  assert.equal(r.facts, 2);
  assert.ok(hub.status().items > before);
  assert.equal((await tidyWithLocalModel(hub, { found })).messages, 0); // each message once
  assert.equal(calls, 1);
  srv.close();
  assert.equal(await detectLocalModel({ endpoints: [{ kind: 'ollama', base: 'http://127.0.0.1:9', list: '/api/tags', chat: '/x' }] }), null);
});

test('AI tidy-up tier: off unless the user picks that AI; batches the user\'s own words', async () => {
  const hub = await hubWithChat();
  await assert.rejects(hub.organizeBatch('claude-code'), (e) => e.code === 'ORGANIZE_OFF');
  await hub.updateSettings({ organizer: 'claude-code' });
  await assert.rejects(hub.organizeBatch('codex'), (e) => e.code === 'ORGANIZE_OFF');
  const b = await hub.organizeBatch('claude-code', 5);
  assert.equal(b.messages.length, 1);
  assert.match(b.messages[0].text, /vet/);
  assert.ok(!b.messages.some((m) => /demanding/.test(m.text))); // never the AI's replies
  assert.equal((await hub.organizeBatch('claude-code', 5)).messages.length, 0);
  assert.equal(hub.accessLog({ client: 'claude-code' })[0].action, 'organize');
});

test('organizer: refused when paused, and private sentences are blanked unless it has Everything', async () => {
  const { Hub } = await import('../src/core/hub.mjs');
  const { tmpDir } = await import('./helpers.mjs');
  const { importText } = await import('../src/importers/index.mjs');
  const hub = new Hub(tmpDir());
  await importText(hub, 'I am a carpenter in Leeds. My doctor diagnosed me with depression and I take sertraline. My salary is 40k.', { client: 'chatgpt', sync: true });
  await hub.updateSettings({ organizer: 'claude-code' });
  const r = await hub.organizeBatch('claude-code', 10);
  const text = r.messages.map((m) => m.text).join(' ');
  assert.match(text, /carpenter/);
  assert.doesNotMatch(text, /sertraline|depression|40k/);
  await hub.setPaused('claude-code', true);
  await assert.rejects(hub.organizeBatch('claude-code', 10), (e) => e.code === 'PAUSED');
});

test('organizer: follows its own rule, blanks sensitive topics, and a web AI can never be the organizer', async () => {
  const { Hub } = await import('../src/core/hub.mjs');
  const { tmpDir } = await import('./helpers.mjs');
  const { importText } = await import('../src/importers/index.mjs');
  const hub = new Hub(tmpDir());
  await importText(hub, 'I take Prozac every morning. I am HIV positive. I usually have a hangover on Mondays. I was arrested for DUI last year. I live in Leeds. I mostly write Go.', { client: 'chatgpt', sync: true });
  await hub.updateSettings({ organizer: 'chatgpt' });
  assert.equal(hub.read().settings.organizer, null);
  await hub.updateSettings({ organizer: 'claude-code' });
  const text = (await hub.organizeBatch('claude-code', 10)).messages.map((m) => m.text).join(' ');
  assert.doesNotMatch(text, /Prozac|HIV|hangover|DUI/);
  assert.doesNotMatch(text, /Leeds/); // coding agents don't get location by default
  assert.match(text, /write Go/);
});

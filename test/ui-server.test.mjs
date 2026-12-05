import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Hub } from '../src/core/hub.mjs';
import { createApp } from '../src/ui/server.mjs';
import { request } from 'node:http';
import { tmpDir } from './helpers.mjs';

const rawGet = (base, path, headers) => new Promise((res, rej) => {
  const u = new URL(base);
  request({ host: u.hostname, port: u.port, path, headers }, (r) => { r.resume(); res(r.statusCode); }).on('error', rej).end();
});

async function boot(opts = {}) {
  const hub = new Hub(tmpDir());
  const { server, token } = createApp(hub, { port: 0, ...opts });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  // createApp was told port 0; rebuild with the real port for Host checks.
  server.close();
  const app = createApp(hub, { port, ...opts });
  await new Promise((r) => app.server.listen(port, '127.0.0.1', r));
  const base = `http://127.0.0.1:${port}`;
  const call = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'X-MindFerry-Token': app.token, ...(opts.headers || {}) } });
  return { hub, base, call, token: app.token, close: () => app.server.close() };
}

test('ui: page embeds token; API rejects missing token, foreign Host and Origin', async () => {
  const s = await boot();
  try {
    const page = await (await fetch(s.base + '/')).text();
    assert.ok(page.includes(s.token));
    assert.equal((await fetch(s.base + '/api/status')).status, 401);
    assert.equal(await rawGet(s.base, '/api/status', { Host: 'evil.example.com', 'X-MindFerry-Token': s.token }), 421);
    assert.equal(await rawGet(s.base, '/', { Host: 'evil.example.com' }), 421);
    assert.equal((await s.call('/api/status', { headers: { Origin: 'http://evil.example.com' } })).status, 403);
    assert.equal((await fetch(s.base + '/../package.json')).status, 404);
  } finally { s.close(); }
});

test('ui: import → sync → card → delivered flow', async () => {
  const s = await boot();
  try {
    const buf = readFileSync(fileURLToPath(new URL('../examples/exports/chatgpt-conversations.json', import.meta.url)));
    const imp = await (await s.call('/api/import', { method: 'POST', body: buf, headers: { 'X-Filename': 'conversations.json' } })).json();
    assert.equal(imp.imported.chatgpt.new, 9);
    assert.ok(imp.sync.processed > 0);
    await s.call('/api/clients/claude-web/enabled', { method: 'PUT', body: JSON.stringify({ enabled: true }) });
    const sync = await (await s.call('/api/sync', { method: 'POST' })).json();
    assert.ok(sync.perClient['claude-web'].out > 0);
    const card = await (await s.call('/api/card/claude-web')).json();
    assert.match(card.text, /林小雨/);
    await s.call('/api/card/claude-web/delivered', { method: 'POST' });
    const st = await (await s.call('/api/status')).json();
    assert.equal(st.clients.find((c) => c.id === 'claude-web').pendingOut, 0);
    const items = await (await s.call('/api/items?q=咖啡')).json();
    assert.equal(items.items.length, 1);
    assert.equal(items.items[0].fingerprint, undefined);
    const rule = await (await s.call('/api/rules/codex', { method: 'PUT', body: JSON.stringify({ maxSensitivity: 'secret', categories: ['ids'] }) })).json();
    assert.equal(rule.maxSensitivity, 'personal'); // secret cannot be unlocked
    assert.deepEqual(rule.categories, []);
  } finally { s.close(); }
});

test('ui: samples on a real install are cleared by the first real import; connect is blocked meanwhile', async () => {
  const s = await boot();
  try {
    assert.equal((await s.call('/api/demo', { method: 'POST' })).status, 200);
    let st = await (await s.call('/api/status')).json();
    assert.equal(st.sample, true);
    assert.ok(st.items > 5);
    const c = await s.call('/api/connect/codex', { method: 'POST' });
    assert.equal(c.status, 409);
    assert.equal((await c.json()).error, 'SAMPLE_LOADED');
    const r = await s.call('/api/paste', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'You said:\nI am a violin teacher in Lisbon.', client: 'chatgpt' }) });
    assert.equal(r.status, 200);
    st = await (await s.call('/api/status')).json();
    assert.equal(st.sample, false);
    const { items } = await (await s.call('/api/items')).json();
    assert.ok(items.every((i) => !/林小雨|Pebble/.test(i.text)), 'samples gone');
    assert.ok(items.some((i) => /violin/.test(i.text)));
  } finally { s.close(); }
});

test('ui: demo mode never writes AI app configs', async () => {
  const s = await boot({ demo: true });
  try {
    for (const path of ['/api/connect/claude-code', '/api/disconnect/codex']) {
      const r = await s.call(path, { method: 'POST' });
      assert.equal(r.status, 409);
      assert.equal((await r.json()).error, 'DEMO_NO_CONNECT');
    }
  } finally { s.close(); }
});

test('ui: views, access log, card delivered, pause, wipe', async () => {
  const s = await boot();
  const j = (path, method = 'GET', body) => s.call(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json() }));
  try {
    await j('/api/paste', 'POST', { text: 'You said:\nI work as a nurse in Oslo. I love cycling.', client: 'chatgpt' });
    const views = (await j('/api/views')).body;
    assert.ok(views.chatgpt.length >= 1);
    await j('/api/clients/claude-web/enabled', 'PUT', { enabled: true });
    assert.equal((await j('/api/card/claude-web/delivered', 'POST')).status, 200);
    const log = (await j('/api/access-log?client=claude-web')).body.log;
    assert.equal(log[0].action, 'card copied');
    assert.equal((await j('/api/clients/claude-web/paused', 'PUT', { paused: true })).body.paused, true);
    assert.equal((await j('/api/wipe', 'POST', { confirm: 'nope' })).status, 400);
    assert.equal((await j('/api/wipe', 'POST', { confirm: 'DELETE' })).status, 200);
    assert.equal((await j('/api/status')).body.items, 0);
  } finally { s.close(); }
});

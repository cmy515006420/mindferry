import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../src/core/hub.mjs';
import { Remote } from '../src/remote.mjs';
import { tmpDir } from './helpers.mjs';

test('web connection: per-AI token, read-only by default, profile works, bad token refused, rotate, stop', async () => {
  const hub = new Hub(tmpDir());
  await hub.submit('chatgpt', ['My name is Alex. I am a product designer. I take medication for anxiety.'], { raw: true });
  await hub.sync();
  const remote = new Remote(hub, { port: 0 });
  const st = await remote.start({ hours: 1, tunnel: false });
  assert.equal(st.on, true);
  const claude = st.clients.find((c) => c.id === 'claude-web');
  assert.match(claude.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp\/[\w-]{20,}$/);
  const rpc = async (url, body, headers = {}) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) });
    return { status: r.status, body: r.status === 202 ? null : await r.json() };
  };
  const init = await rpc(claude.url, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } });
  assert.equal(init.status, 200);
  assert.equal(init.body.result.serverInfo.name, 'mindferry');
  assert.equal((await rpc(claude.url, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const tools = (await rpc(claude.url, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).body.result.tools.map((t) => t.name);
  assert.ok(tools.includes('get_user_profile'));
  assert.ok(!tools.includes('memory_push')); // read-only by default
  const prof = (await rpc(claude.url, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_user_profile', arguments: {} } })).body.result.content[0].text;
  assert.match(prof, /Alex/);
  assert.doesNotMatch(prof, /medication/);
  assert.equal(hub.accessLog({ client: 'claude-web' })[0].action, 'profile');
  // Bearer header works too, on the bare /mcp path
  const base = claude.url.replace(/\/mcp\/.*/, '/mcp');
  const token = claude.url.split('/').pop();
  assert.equal((await rpc(base, { jsonrpc: '2.0', id: 4, method: 'ping' }, { Authorization: 'Bearer ' + token })).status, 200);
  // wrong token, wrong path, the management UI is not there
  assert.equal((await rpc(claude.url.slice(0, -3) + 'xyz', { jsonrpc: '2.0', id: 5, method: 'ping' })).status, 401);
  assert.equal((await fetch(base.replace('/mcp', '/api/status'))).status, 404);
  // write can be allowed per AI
  await remote.setWrite('claude-web', true);
  const tools2 = (await rpc(claude.url, { jsonrpc: '2.0', id: 6, method: 'tools/list' })).body.result.tools.map((t) => t.name);
  assert.ok(tools2.includes('memory_push'));
  // rotate: old address stops working
  await remote.rotate('claude-web');
  assert.equal((await rpc(claude.url, { jsonrpc: '2.0', id: 7, method: 'ping' })).status, 401);
  const fresh = (await remote.status()).clients.find((c) => c.id === 'claude-web').url;
  assert.equal((await rpc(fresh, { jsonrpc: '2.0', id: 8, method: 'ping' })).status, 200);
  await remote.stop();
  await assert.rejects(fetch(fresh, { method: 'POST', body: '{}' }));
});

test('web connection: rate limit', async () => {
  const hub = new Hub(tmpDir());
  const remote = new Remote(hub, { port: 0 });
  const url = (await remote.start({ tunnel: false })).clients[0].url;
  let last = 0;
  for (let i = 0; i < 65; i++) last = (await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: i, method: 'ping' }) })).status;
  assert.equal(last, 429);
  await remote.stop();
});

test('web connection: calls inside a batch count against the limit', async () => {
  const hub = new Hub(tmpDir());
  const remote = new Remote(hub, { port: 0 });
  const url = (await remote.start({ tunnel: false })).clients[0].url;
  const batch = (n, from) => fetch(url, { method: 'POST', body: JSON.stringify(Array.from({ length: n }, (_, i) => ({ jsonrpc: '2.0', id: from + i, method: 'ping' }))) });
  try {
    assert.equal((await batch(200, 0)).status, 413);
    const codes = [];
    for (let k = 0; k < 4; k++) codes.push((await batch(20, k * 20)).status);
    // 60 calls a minute: the oversized batch counted once, so the third batch of 20 crosses the line.
    assert.deepEqual(codes, [200, 200, 429, 429]);
  } finally { await remote.stop(); }
});

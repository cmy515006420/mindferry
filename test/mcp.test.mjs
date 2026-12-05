import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpDir } from './helpers.mjs';

const BIN = fileURLToPath(new URL('../bin/mindferry.mjs', import.meta.url));

// Minimal MCP client over stdio.
function client(dataDir, id) {
  const p = spawn(process.execPath, [BIN, 'mcp', '--client', id], { env: { ...process.env, MINDFERRY_DATA_DIR: dataDir } });
  let buf = '', next = 1;
  const waiting = new Map();
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      const m = JSON.parse(line);
      waiting.get(m.id)?.(m); waiting.delete(m.id);
    }
  });
  const req = (method, params) => new Promise((r) => { const id = next++; waiting.set(id, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const notify = (method) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n');
  const call = async (name, args = {}) => (await req('tools/call', { name, arguments: args })).result;
  const close = () => new Promise((r) => { p.on('close', r); p.stdin.end(); });
  return { req, notify, call, close };
}

test('mcp: handshake, tools, push from one AI → sync → pull in another', async () => {
  const dir = tmpDir();
  const a = client(dir, 'claude-code');
  const init = await a.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } });
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.name, 'mindferry');
  a.notify('notifications/initialized');
  const tools = (await a.req('tools/list')).result.tools.map((t) => t.name).sort();
  assert.deepEqual(tools, ['get_user_profile', 'memory_browse', 'memory_organize', 'memory_pull', 'memory_push', 'memory_read_conversation', 'memory_search', 'memory_status']);

  const pushed = await a.call('memory_push', { items: [
    { text: 'I prefer concise answers.' },
    { text: "I'm building an open-source note app called Pebble.", category: 'projects' },
    { text: 'I see a therapist every week.' },
  ] });
  assert.match(pushed.content[0].text, /Saved 3/);
  await a.close();

  const { Hub } = await import('../src/core/hub.mjs');
  await new Hub(dir).sync();

  const b = client(dir, 'codex');
  await b.req('initialize', { protocolVersion: '2024-11-05', capabilities: {} });
  const pulled = (await b.call('memory_pull')).content[0].text;
  assert.match(pulled, /Pebble/);
  assert.match(pulled, /concise/);
  assert.doesNotMatch(pulled, /therapist/);
  assert.match(pulled, /new for you: 2/);
  const again = (await b.call('memory_pull')).content[0].text;
  assert.match(again, /new for you: 0/);
  const prof = (await b.call('get_user_profile')).content[0].text;
  assert.match(prof, /About me|关于我/);
  assert.match(prof, /Pebble/);
  assert.match(prof, /Catalog .*projects \(1\)/);
  assert.doesNotMatch(prof, /therapist/);
  const browsed = (await b.call('memory_browse', { category: 'projects' })).content[0].text;
  assert.match(browsed, /Pebble/);
  assert.doesNotMatch((await b.call('memory_browse', { category: 'all' })).content[0].text, /therapist/);
  const st = JSON.parse((await b.call('memory_status')).content[0].text);
  assert.equal(st.you.id, 'codex');
  assert.equal(st.you.access, 'summary');
  const unknown = await b.req('tools/call', { name: 'nope', arguments: {} });
  assert.equal(unknown.error.code, -32602);
  const nf = await b.req('resources/list');
  assert.equal(nf.error.code, -32601);
  await b.close();
});

test('mcp: refuses web client ids', async () => {
  const { createMcpHandler } = await import('../src/mcp/server.mjs');
  const { Hub } = await import('../src/core/hub.mjs');
  assert.throws(() => createMcpHandler(new Hub(tmpDir()), 'chatgpt'));
});

// Smoke test for CI on every OS: start the app, import a file through the HTTP API, run a sync,
// do an MCP handshake over stdio, and check the profile. Uses a temporary data folder whose
// path contains spaces and Chinese characters on purpose.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(root, 'bin', 'mindferry.mjs');
const base = mkdtempSync(join(tmpdir(), 'mindferry smoke '));
const data = join(base, '我的 数据');
mkdirSync(data, { recursive: true });
const env = { ...process.env, MINDFERRY_DATA_DIR: data };
const port = 7700 + Math.floor(Math.random() * 200);
const fail = (m) => { console.error('✗ ' + m); process.exitCode = 1; };

const app = spawn(process.execPath, [bin, 'start', '--no-open', '--port', String(port), '--lang', 'en'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
app.stdout.on('data', (d) => { out += d; });
app.stderr.on('data', (d) => { out += d; });
try {
  let html = '';
  for (let i = 0; i < 50 && !html; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try { html = await (await fetch(`http://127.0.0.1:${port}/`)).text(); } catch {}
  }
  if (!html.includes('mindferry-token')) throw new Error('app did not start: ' + out);
  const token = html.match(/name="mindferry-token" content="([^"]+)"/)[1];
  const headers = { 'X-MindFerry-Token': token };
  const file = readFileSync(join(root, 'examples', 'demo-en', 'chatgpt-conversations.json'));
  const imp = await (await fetch(`http://127.0.0.1:${port}/api/import`, { method: 'POST', body: file, headers: { ...headers, 'X-Filename': 'conversations.json' } })).json();
  if (!imp.sync || imp.sync.added < 3) throw new Error('import failed: ' + JSON.stringify(imp));
  console.log(`✓ app started, imported ${imp.sync.added} facts`);
  const prof = await (await fetch(`http://127.0.0.1:${port}/api/profile?lang=en`, { headers })).json();
  if (!/Alex/.test(prof.text)) throw new Error('profile missing name');
  console.log('✓ profile built');

  const mcp = spawn(process.execPath, [bin, 'mcp', '--client', 'codex'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = [];
  let buf = '';
  mcp.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { lines.push(JSON.parse(buf.slice(0, k))); buf = buf.slice(k + 1); } });
  const send = (o) => mcp.stdin.write(JSON.stringify(o) + '\n');
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_user_profile', arguments: {} } });
  for (let i = 0; i < 50 && lines.length < 2; i++) await new Promise((r) => setTimeout(r, 100));
  mcp.stdin.end();
  if (lines[0]?.result?.serverInfo?.name !== 'mindferry') throw new Error('MCP handshake failed: ' + JSON.stringify(lines));
  if (!/Alex/.test(lines[1]?.result?.content?.[0]?.text || '')) throw new Error('MCP profile failed');
  console.log('✓ MCP handshake and get_user_profile');
} catch (e) {
  fail(e.message);
} finally {
  app.kill();
  await new Promise((r) => setTimeout(r, 300));
  try { rmSync(base, { recursive: true, force: true }); } catch {}
}

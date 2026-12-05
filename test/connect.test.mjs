import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpDir } from './helpers.mjs';

// Never touch the real home: every test runs against a throwaway HOME / CODEX_HOME.
// (claude-code is not exercised here because it shells out to the real `claude` CLI.)
const SAVED = ['HOME', 'USERPROFILE', 'APPDATA', 'CODEX_HOME'].map((k) => [k, process.env[k]]);
const home = tmpDir();
process.env.HOME = home;
process.env.USERPROFILE = home; // Windows: os.homedir() reads USERPROFILE
process.env.APPDATA = join(home, 'AppData', 'Roaming'); // Windows: Claude Desktop config
process.env.CODEX_HOME = join(home, 'codex-home');
test.after(() => { for (const [k, v] of SAVED) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

const { connect, disconnect } = await import('../src/connect.mjs');

test('connect codex: adds one table, keeps the rest, undo removes only ours', () => {
  const cfg = join(process.env.CODEX_HOME, 'config.toml');
  mkdirSync(process.env.CODEX_HOME, { recursive: true });
  writeFileSync(cfg, 'model = "gpt-5"\n\n[mcp_servers.other]\ncommand = "x"\n');
  connect('codex');
  connect('codex'); // idempotent
  let t = readFileSync(cfg, 'utf8');
  assert.equal(t.match(/\[mcp_servers\.mindferry\]/g).length, 1);
  assert.match(t, /model = "gpt-5"/);
  assert.match(t, /\[mcp_servers\.other\]/);
  assert.match(t, /"--client", "codex"/);
  assert.ok(readdirSync(process.env.CODEX_HOME).some((f) => f.startsWith('config.toml.bak-mindferry-')));
  disconnect('codex');
  t = readFileSync(cfg, 'utf8');
  assert.doesNotMatch(t, /mindferry/);
  assert.match(t, /\[mcp_servers\.other\]/);
});

test('connect JSON apps (Cursor, Gemini CLI, Claude Desktop): merge + backup + undo', () => {
  mkdirSync(join(home, '.gemini'), { recursive: true });
  writeFileSync(join(home, '.gemini', 'settings.json'), JSON.stringify({ theme: 'dark', mcpServers: { keep: { command: 'k' } } }));
  for (const id of ['cursor', 'gemini-cli', 'claude-desktop']) {
    const r = connect(id);
    const cfg = JSON.parse(readFileSync(r.how, 'utf8'));
    assert.deepEqual(cfg.mcpServers.mindferry.args.slice(-2), ['--client', id]);
    if (id === 'gemini-cli') {
      assert.equal(cfg.theme, 'dark');
      assert.ok(cfg.mcpServers.keep);
      assert.ok(r.backup);
    }
    disconnect(id);
    const after = JSON.parse(readFileSync(r.how, 'utf8'));
    assert.equal(after.mcpServers.mindferry, undefined);
  }
});

test('connect refuses web AIs and broken configs', () => {
  assert.throws(() => connect('chatgpt'), (e) => e.code === 'UNKNOWN_CLIENT');
  mkdirSync(join(home, '.cursor'), { recursive: true });
  writeFileSync(join(home, '.cursor', 'mcp.json'), '{ not json');
  assert.throws(() => connect('cursor'), (e) => e.code === 'CONNECT_FAILED');
  assert.equal(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8'), '{ not json');
});

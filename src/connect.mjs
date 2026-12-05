// One-click connect/disconnect of local AI apps.
// Uses each app's own official command when it has one (claude / codex / gemini "mcp add"),
// otherwise edits its JSON config with a timestamped backup. Every change is reversible
// with disconnect(). Nothing is touched until the user asks for it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FriendlyError } from './core/errors.mjs';
import { clientInfo, clientName } from './core/clients.mjs';

export const SERVER_NAME = 'mindferry';
export const BIN = resolve(dirname(fileURLToPath(import.meta.url)), '../bin/mindferry.mjs');

function dataEnv() {
  return process.env.MINDFERRY_DATA_DIR ? { MINDFERRY_DATA_DIR: process.env.MINDFERRY_DATA_DIR } : null;
}

const ROOT = resolve(dirname(BIN), '..');

/** True when we run from a cache that may be cleaned later (npx, a temp folder). */
export function isTransient(bin = BIN) {
  return /[\\/]_npx[\\/]/.test(bin) || bin.startsWith(tmpdir());
}

/**
 * The path AI apps should start. From a durable install that is this copy; from npx we
 * copy the (dependency-free) app into ~/.mindferry/app so the registration keeps working.
 */
function stableBin({ install = false } = {}) {
  if (!isTransient()) return BIN;
  const dest = join(homedir(), '.mindferry', 'app');
  const bin = join(dest, 'bin', 'mindferry.mjs');
  if (install) {
    rmSync(dest, { recursive: true, force: true });
    mkdirSync(dest, { recursive: true });
    for (const part of ['bin', 'src', 'package.json', 'LICENSE']) {
      if (existsSync(join(ROOT, part))) cpSync(join(ROOT, part), join(dest, part), { recursive: true });
    }
  }
  return bin;
}

export function serverCommand(clientId, opts) {
  return { command: process.execPath, args: [stableBin(opts), 'mcp', '--client', clientId], env: dataEnv() };
}

function jsonConfigPath(clientId) {
  const home = homedir();
  if (clientId === 'claude-desktop') {
    if (process.platform === 'darwin') return join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
    if (process.platform === 'win32') return join(process.env.APPDATA || join(home, 'AppData', 'Roaming'), 'Claude', 'claude_desktop_config.json');
    return join(home, '.config', 'Claude', 'claude_desktop_config.json');
  }
  if (clientId === 'cursor') return join(home, '.cursor', 'mcp.json');
  if (clientId === 'gemini-cli') return join(home, '.gemini', 'settings.json');
  return null;
}

function codexConfigPath() {
  return join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml');
}

const tomlStr = (v) => JSON.stringify(v); // TOML basic strings share JSON escaping for our values
function codexBlock(c) {
  let b = `[mcp_servers.${SERVER_NAME}]\ncommand = ${tomlStr(c.command)}\nargs = [${c.args.map(tomlStr).join(', ')}]\n`;
  if (c.env) b += `env = { MINDFERRY_DATA_DIR = ${tomlStr(c.env.MINDFERRY_DATA_DIR)} }\n`;
  return b;
}
// Remove our own [mcp_servers.mindferry] table (and its sub-tables) from a TOML text.
function stripCodexBlock(text) {
  const lines = text.split('\n');
  const out = [];
  let skipping = false;
  for (const line of lines) {
    const header = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (header) skipping = header[1].trim() === `mcp_servers.${SERVER_NAME}` || header[1].trim().startsWith(`mcp_servers.${SERVER_NAME}.`);
    if (!skipping) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

const CLI = {
  'claude-code': {
    cli: 'claude',
    add: (c) => ['mcp', 'add', '--scope', 'user', SERVER_NAME, ...(c.env ? ['-e', `MINDFERRY_DATA_DIR=${c.env.MINDFERRY_DATA_DIR}`] : []), '--', c.command, ...c.args],
    remove: () => ['mcp', 'remove', '--scope', 'user', SERVER_NAME],
  },
};

/** Copy-paste snippets for every MCP app (also shown on the Connect page). */
export { codexBlock, stripCodexBlock };

export function snippets() {
  const q = JSON.stringify;
  const out = {};
  for (const id of ['claude-code']) {
    const c = serverCommand(id);
    out[id] = [CLI[id].cli, ...CLI[id].add(c)].map((a) => (/[\s"']/.test(a) ? q(a) : a)).join(' ');
  }
  const json = (id) => {
    const c = serverCommand(id);
    return JSON.stringify({ mcpServers: { [SERVER_NAME]: { command: c.command, args: c.args, ...(c.env ? { env: c.env } : {}) } } }, null, 2);
  };
  out.codex = codexBlock(serverCommand('codex'));
  out['gemini-cli'] = json('gemini-cli');
  out['claude-desktop'] = json('claude-desktop');
  out.cursor = json('cursor');
  out['grok-bot'] = json('grok-bot');
  out['other-mcp'] = json('other-mcp');
  return out;
}

function run(cli, args) {
  // When MindFerry itself was started from inside Claude Code, the `claude` CLI refuses to run
  // nested unless this marker is removed; it only affects this one child process.
  const env = { ...process.env };
  delete env.CLAUDECODE;
  const r = spawnSync(cli, args, { encoding: 'utf8', timeout: 30000, env });
  if (r.error?.code === 'ENOENT') return { missing: true };
  return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') };
}

function backup(file) {
  if (!existsSync(file)) return null;
  const b = `${file}.bak-mindferry-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  copyFileSync(file, b);
  return b;
}

function editJson(file, fn) {
  let cfg = {};
  if (existsSync(file)) {
    const raw = readFileSync(file, 'utf8');
    try { cfg = raw.trim() ? JSON.parse(raw) : {}; } catch { throw new FriendlyError('CONNECT_FAILED', { name: file, detail: 'its settings file is not valid JSON, so it was left untouched' }); }
  }
  const b = backup(file);
  fn(cfg);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
  return b;
}

/**
 * Connect a local AI app to MindFerry.
 * @returns {{ok: true, how: string, backup?: string, undo: string, restart?: boolean}}
 */
export function connect(clientId) {
  const info = clientInfo(clientId);
  if (!info || info.kind !== 'mcp') throw new FriendlyError('UNKNOWN_CLIENT', { id: clientId });
  const name = clientName(clientId);
  const c = serverCommand(clientId, { install: true });
  if (CLI[clientId]) {
    const { cli } = CLI[clientId];
    run(cli, CLI[clientId].remove()); // idempotent: replace an older registration
    const r = run(cli, CLI[clientId].add(c));
    if (r.missing) throw new FriendlyError('CONNECT_NO_CLI', { cli, name });
    if (!r.ok) throw new FriendlyError('CONNECT_FAILED', { name, detail: r.out.trim().split('\n').pop()?.slice(0, 160) || 'unknown error' });
    return { ok: true, how: `Claude Code's MCP list (${cli} mcp add --scope user)`, undo: `mindferry disconnect ${clientId}` };
  }
  if (clientId === 'codex') {
    const file = codexConfigPath();
    const before = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const b = backup(file);
    mkdirSync(dirname(file), { recursive: true });
    const kept = stripCodexBlock(before).trimEnd();
    writeFileSync(file, (kept ? kept + '\n\n' : '') + codexBlock(c));
    return { ok: true, how: file, backup: b, undo: `mindferry disconnect ${clientId}`, restart: true };
  }
  const file = jsonConfigPath(clientId);
  if (!file) throw new FriendlyError('CONNECT_NO_CLI', { cli: 'auto-connect', name });
  const b = editJson(file, (cfg) => {
    cfg.mcpServers ||= {};
    cfg.mcpServers[SERVER_NAME] = { command: c.command, args: c.args, ...(c.env ? { env: c.env } : {}) };
  });
  return { ok: true, how: file, backup: b, undo: `mindferry disconnect ${clientId}`, restart: true };
}

export function disconnect(clientId) {
  const info = clientInfo(clientId);
  if (!info || info.kind !== 'mcp') throw new FriendlyError('UNKNOWN_CLIENT', { id: clientId });
  if (CLI[clientId]) {
    const r = run(CLI[clientId].cli, CLI[clientId].remove());
    if (r.missing) throw new FriendlyError('CONNECT_NO_CLI', { cli: CLI[clientId].cli, name: clientName(clientId) });
    return { ok: true };
  }
  if (clientId === 'codex') {
    const file = codexConfigPath();
    if (!existsSync(file)) return { ok: true };
    const b = backup(file);
    writeFileSync(file, stripCodexBlock(readFileSync(file, 'utf8')).trimEnd() + '\n');
    return { ok: true, backup: b };
  }
  const file = jsonConfigPath(clientId);
  if (!file || !existsSync(file)) return { ok: true };
  const b = editJson(file, (cfg) => { if (cfg.mcpServers) delete cfg.mcpServers[SERVER_NAME]; });
  return { ok: true, backup: b };
}

export function canAutoConnect(clientId) {
  if (CLI[clientId]) return !run(CLI[clientId].cli, ['--version']).missing;
  return clientId === 'codex' || !!jsonConfigPath(clientId);
}

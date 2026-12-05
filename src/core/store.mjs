// Local JSON store with a cross-process lock and atomic writes.
// Multiple MCP server processes and the UI may touch the store at once.
import { mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { FriendlyError } from './errors.mjs';

export const STORE_VERSION = 1;

export function defaultDataDir() {
  return process.env.MINDFERRY_DATA_DIR || join(homedir(), '.mindferry');
}

export function emptyState() {
  return {
    version: STORE_VERSION,
    createdAt: new Date().toISOString(),
    items: [],
    inbox: [],
    seen: {},
    clients: {},
    settings: { autoSyncMinutes: 0, uiLang: null }, // uiLang: set when the window is opened
    syncLog: [],
    accessLog: [],
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Store {
  constructor(dir = defaultDataDir()) {
    this.dir = dir;
    this.file = join(dir, 'store.json');
    this.lockDir = join(dir, '.lock');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  read() {
    if (!existsSync(this.file)) return emptyState();
    try {
      const s = JSON.parse(readFileSync(this.file, 'utf8'));
      return { ...emptyState(), ...s };
    } catch {
      // Never crash on a damaged file: keep a backup and start fresh.
      const backup = this.file + '.broken-' + Date.now();
      try { renameSync(this.file, backup); } catch {}
      this.lastRecovery = backup;
      return emptyState();
    }
  }

  write(state) {
    const tmp = this.file + '.' + process.pid + '.tmp';
    writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  async lock(timeoutMs = 10000) {
    const start = Date.now();
    for (;;) {
      try {
        mkdirSync(this.lockDir);
        return;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try {
          // Stale lock (crashed process): break after 15s.
          if (Date.now() - statSync(this.lockDir).mtimeMs > 15000) rmSync(this.lockDir, { recursive: true, force: true });
        } catch {}
        if (Date.now() - start > timeoutMs) throw new FriendlyError('STORE_BUSY', {}, 503);
        await sleep(20 + Math.random() * 30);
      }
    }
  }

  unlock() {
    rmSync(this.lockDir, { recursive: true, force: true });
  }

  /** Run fn(state) under the lock; persist the (mutated) state; return fn's result. */
  async update(fn) {
    await this.lock();
    try {
      const state = this.read();
      const result = await fn(state);
      this.write(state);
      return result;
    } finally {
      this.unlock();
    }
  }
}

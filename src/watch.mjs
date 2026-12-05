// Optional: watch the Downloads folder and import new official chat exports automatically.
// Off by default. Only files that appear after it was turned on are considered, only names that
// look like an AI export, and each file is imported once. Everything stays on this computer.
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { importFile } from './importers/index.mjs';
import { isZip, listZip } from './importers/zip.mjs';
import { readFileSync } from 'node:fs';

export const defaultWatchDir = () => join(homedir(), 'Downloads');

// File names the vendors use for exports (checked case-insensitively).
const NAME = /(conversations?|chatgpt|openai|claude|anthropic|takeout|gemini|grok|xai|deepseek|kimi|doubao|qwen|perplexity|copilot|mistral|le ?chat|open ?webui|chat[-_ ]?export|chat[-_ ]?history|data-\d{4}|memories)/i;
const EXT = /\.(zip|json|jsonl|csv|html?)$/i;

function looksLikeExport(path, name) {
  if (!EXT.test(name)) return false;
  if (NAME.test(name)) return true;
  // Unnamed zips: peek inside for a conversations file.
  if (/\.zip$/i.test(name)) {
    try {
      const buf = readFileSync(path);
      return isZip(buf) && listZip(buf).some((e) => /conversations\.json$|MyActivity\.(json|html)$|chat.*\.json$/i.test(e.name));
    } catch { return false; }
  }
  return false;
}

export class DownloadWatcher {
  constructor(hub, { onImport = () => {}, intervalMs = 30000 } = {}) {
    this.hub = hub;
    this.onImport = onImport;
    this.intervalMs = intervalMs;
    this.timer = null;
    this.busy = false;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.scan().catch(() => {}), this.intervalMs);
    this.timer.unref?.();
  }

  stop() { clearInterval(this.timer); this.timer = null; }

  /** One pass. Returns the files imported. */
  async scan() {
    const s = this.hub.read().settings || {};
    if (!s.watchDownloads || this.busy) return [];
    const dir = s.watchDir || defaultWatchDir();
    if (!existsSync(dir)) return [];
    const since = Date.parse(s.watchSince || 0) || 0;
    const seen = new Set(s.watchSeen || []);
    const done = [];
    this.busy = true;
    try {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        let st;
        try { st = statSync(path); } catch { continue; }
        if (!st.isFile() || st.mtimeMs < since || Date.now() - st.mtimeMs < 5000) continue; // skip old and still-downloading files
        const key = `${name}|${st.size}|${Math.round(st.mtimeMs)}`;
        if (seen.has(key) || !looksLikeExport(path, name)) continue;
        seen.add(key);
        try {
          const r = await importFile(this.hub, path, { sync: true });
          done.push({ name, result: r });
          this.onImport(name, r);
        } catch (e) {
          done.push({ name, error: e.code || String(e.message || e) });
        }
      }
    } finally {
      this.busy = false;
      if (done.length) await this.hub.store.update((st) => { st.settings.watchSeen = [...seen].slice(-500); });
    }
    return done;
  }
}

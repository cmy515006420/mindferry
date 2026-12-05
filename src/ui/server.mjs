// Local UI server. Listens on 127.0.0.1 only; rejects foreign Host/Origin headers
// (DNS rebinding) and requires a per-run session token on every API call.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';
import { importFile, importText } from '../importers/index.mjs';
import { CLIENTS, clientInfo } from '../core/clients.mjs';
import { CATEGORIES, SENSITIVITY } from '../core/classify.mjs';
import { defaultRule } from '../core/rules.mjs';
import { toMarkdown } from '../core/export.mjs';
import { Remote } from '../remote.mjs';
import { DownloadWatcher } from '../watch.mjs';
import { detectLocalModel, tidyWithLocalModel } from '../core/llm.mjs';
import { FriendlyError, toFriendly } from '../core/errors.mjs';
import { snippets, connect, disconnect, canAutoConnect } from '../connect.mjs';
import { loadDemo } from '../demo.mjs';
import { VERSION } from '../version.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const STATIC = join(HERE, 'static');
const MAX_UPLOAD = 512 * 1024 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

function readBody(req, limit) {
  return new Promise((res, rej) => {
    const chunks = [];
    let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > limit) { rej(new FriendlyError('FILE_TOO_LARGE', {}, 413)); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => res(Buffer.concat(chunks)));
    req.on('error', rej);
  });
}

export function createApp(hub, { port, demo = false, lang = 'zh', remotePort = null }) {
  const token = randomBytes(24).toString('hex');
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  let autoConnect = null; // computed lazily (spawns `claude --version`)

  const send = (res, status, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
    });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };

  const json = async (req) => {
    const b = await readBody(req, 4 * 1024 * 1024);
    if (!b.length) return {};
    try { return JSON.parse(b.toString('utf8')); } catch { throw new FriendlyError('BAD_REQUEST'); }
  };
  const sampleLoaded = () => !demo && !!hub.read().settings?.sampleData;
  // Real install with the sample person loaded: the first real import clears the samples.
  const clearSamples = async () => { if (sampleLoaded()) await hub.wipe({ keepCopy: false }); };
  const remote = new Remote(hub, { port: remotePort ?? (port ? port + 11 : 0) });
  const watcher = new DownloadWatcher(hub);
  if (!demo && hub.read().settings?.watchDownloads) watcher.start();
  const known = (id) => { if (!clientInfo(id)) throw new FriendlyError('UNKNOWN_CLIENT', { id }, 404); return id; };

  async function api(req, res, url) {
    const p = url.pathname;
    const M = req.method;
    const m = (re) => p.match(re);
    let r;
    if (M === 'GET' && p === '/api/status') return send(res, 200, { ...hub.status(), demo, sample: sampleLoaded() });
    if (M === 'GET' && p === '/api/meta') {
      autoConnect ||= Object.fromEntries(CLIENTS.filter((c) => c.kind === 'mcp').map((c) => [c.id, canAutoConnect(c.id)]));
      return send(res, 200, { version: VERSION, clients: CLIENTS.map(({ detect, ...c }) => c), categories: CATEGORIES, sensitivities: SENSITIVITY, defaultRule: defaultRule(), snippets: snippets(), autoConnect, demo, lang });
    }
    if (M === 'POST' && p === '/api/sync') return send(res, 200, await hub.sync());
    if (M === 'GET' && p === '/api/views') return send(res, 200, hub.views());
    if (M === 'GET' && p === '/api/access-log') return send(res, 200, { log: hub.accessLog({ client: url.searchParams.get('client') || undefined, limit: 200 }) });
    if (M === 'GET' && (r = m(/^\/api\/card\/([\w-]+)$/))) return send(res, 200, hub.card(known(r[1])));
    if (M === 'POST' && (r = m(/^\/api\/card\/([\w-]+)\/delivered$/))) {
      const out = await hub.pull(known(r[1]), { action: 'card copied' });
      return send(res, 200, { newCount: out.newCount });
    }
    if (M === 'GET' && p === '/api/profile') {
      const c = url.searchParams.get('client');
      return send(res, 200, hub.profile(c ? known(c) : null, { lang: url.searchParams.get('lang') || null }));
    }
    if (M === 'GET' && p === '/api/generator') {
      const c = url.searchParams.get('client') || 'new-ai';
      if (c !== 'new-ai') known(c);
      return send(res, 200, hub.generator(c, url.searchParams.get('purpose'), url.searchParams.get('lang')));
    }
    if (M === 'POST' && (r = m(/^\/api\/generate\/([\w-]+)$/))) {
      if (r[1] !== 'new-ai') known(r[1]);
      const b = await json(req);
      return send(res, 200, await hub.generate(r[1], { purpose: b.purpose, on: Array.isArray(b.on) ? b.on : [], off: Array.isArray(b.off) ? b.off : [], lang: b.lang === 'zh' ? 'zh' : 'en', copied: !!b.copied }));
    }
    if (M === 'GET' && p === '/api/smart') {
      const found = await detectLocalModel();
      return send(res, 200, { local: found ? { kind: found.kind, model: found.model, models: found.models, onlyEmbedding: found.onlyEmbedding } : null, organizer: hub.read().settings?.organizer || null });
    }
    if (M === 'POST' && p === '/api/smart/tidy') {
      const r = await tidyWithLocalModel(hub, { maxMessages: 200 });
      if (!r.ok) throw new FriendlyError(r.reason, {}, 409);
      return send(res, 200, r);
    }
    if (M === 'GET' && p === '/api/remote') return send(res, 200, await remote.status());
    if (M === 'POST' && p === '/api/remote/start') {
      if (demo) throw new FriendlyError('DEMO_NO_CONNECT', {}, 409);
      const b = await json(req);
      return send(res, 200, await remote.start({ hours: Math.max(0, Math.min(24 * 7, Number(b.hours ?? 1))), tunnel: b.tunnel !== false }));
    }
    if (M === 'POST' && p === '/api/remote/stop') return send(res, 200, await remote.stop());
    if (M === 'POST' && (r = m(/^\/api\/remote\/rotate\/([\w-]+)$/))) { await remote.rotate(r[1]); return send(res, 200, await remote.status()); }
    if (M === 'PUT' && (r = m(/^\/api\/remote\/write\/([\w-]+)$/))) { await remote.setWrite(r[1], !!(await json(req)).write); return send(res, 200, await remote.status()); }
    if (M === 'POST' && p === '/api/sync/undo') return send(res, 200, await hub.undoSync());
    if (M === 'GET' && p === '/api/trash') return send(res, 200, { items: hub.trash(), deleted: hub.deletedCopies() });
    if (M === 'POST' && (r = m(/^\/api\/trash\/([\w-]+)\/restore$/))) return send(res, 200, await hub.restoreItem(r[1]));
    if (M === 'POST' && (r = m(/^\/api\/trash\/([\w-]+)\/purge$/))) return send(res, 200, await hub.forgetForGood(r[1]));
    if (M === 'POST' && p === '/api/deleted/restore') return send(res, 200, await hub.restoreDeleted());
    if (M === 'POST' && p === '/api/deleted/purge') { hub.purgeDeleted(0); return send(res, 200, { ok: true }); }
    if (M === 'GET' && p === '/api/export') {
      const fmt = url.searchParams.get('format') === 'md' ? 'md' : 'json';
      const data = hub.exportAll();
      if (fmt === 'json') return send(res, 200, data);
      return send(res, 200, toMarkdown(data, hub.profile(null).text), 'text/markdown; charset=utf-8');
    }
    if (M === 'POST' && p === '/api/import') {
      const buf = await readBody(req, MAX_UPLOAD);
      let name = 'upload.json';
      try { name = decodeURIComponent(req.headers['x-filename'] || name); } catch {}
      const client = url.searchParams.get('client') || undefined;
      if (client) known(client);
      await clearSamples();
      return send(res, 200, await importFile(hub, { name, buffer: buf }, { client, sync: true }));
    }
    if (M === 'POST' && p === '/api/paste') {
      const body = await json(req);
      if (body.client) known(body.client);
      if (String(body.text || '').trim()) await clearSamples();
      return send(res, 200, await importText(hub, String(body.text || ''), { client: body.client || undefined, title: body.title, sync: true }));
    }
    if (M === 'GET' && p === '/api/items') {
      const s = hub.read();
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const status = url.searchParams.get('status') || 'active';
      const items = s.items
        .filter((i) => (status === 'all' || i.status === status) && (!q || i.text.toLowerCase().includes(q)))
        .sort((a, b) => (a.observedAt < b.observedAt ? 1 : -1))
        .map(({ fingerprint, ...rest }) => rest);
      return send(res, 200, { items });
    }
    if (M === 'GET' && p === '/api/archive') {
      const q = url.searchParams.get('q') || '';
      return send(res, 200, { results: q.trim() ? hub.archive.search(q, { limit: 30 }) : [] });
    }
    if (M === 'GET' && p === '/api/conversation') {
      return send(res, 200, { messages: hub.archive.conversation(url.searchParams.get('client'), url.searchParams.get('conv')) });
    }
    if (M === 'PATCH' && (r = m(/^\/api\/items\/([\w-]+)$/))) return send(res, 200, await hub.updateItem(r[1], await json(req)));
    if (M === 'PUT' && (r = m(/^\/api\/rules\/([\w-]+)$/))) {
      const body = await json(req);
      return send(res, 200, await hub.setRule(known(r[1]), body.reset ? null : body));
    }
    if (M === 'PUT' && (r = m(/^\/api\/clients\/([\w-]+)\/enabled$/))) {
      await hub.setEnabled(known(r[1]), !!(await json(req)).enabled);
      return send(res, 200, { ok: true });
    }
    if (M === 'PUT' && (r = m(/^\/api\/clients\/([\w-]+)\/paused$/))) return send(res, 200, await hub.setPaused(known(r[1]), !!(await json(req)).paused));
    if (M === 'POST' && (r = m(/^\/api\/(dis)?connect\/([\w-]+)$/)) && demo) throw new FriendlyError('DEMO_NO_CONNECT', {}, 409);
    if (M === 'POST' && p.startsWith('/api/connect/') && sampleLoaded()) throw new FriendlyError('SAMPLE_LOADED', {}, 409);
    if (M === 'POST' && (r = m(/^\/api\/connect\/([\w-]+)$/))) { const out = connect(known(r[1])); await hub.setConnected(r[1], true); return send(res, 200, out); }
    if (M === 'POST' && (r = m(/^\/api\/disconnect\/([\w-]+)$/))) { const out = disconnect(known(r[1])); await hub.setConnected(r[1], false); return send(res, 200, out); }
    if (M === 'PUT' && p === '/api/settings') {
      const body = await json(req);
      if (demo) delete body.watchDownloads;
      const out = await hub.updateSettings(body);
      if (out.watchDownloads) watcher.start(); else watcher.stop();
      return send(res, 200, out);
    }
    if (M === 'POST' && p === '/api/demo') {
      if (hub.status().items > 0 && !demo) throw new FriendlyError('BAD_REQUEST');
      const body = await json(req);
      const out = await loadDemo(hub, { lang: body.lang === 'en' ? 'en' : 'zh' });
      if (!demo) await hub.store.update((st) => { st.settings.sampleData = true; });
      return send(res, 200, out);
    }
    if (M === 'POST' && p === '/api/sample/clear') {
      if (!sampleLoaded()) throw new FriendlyError('BAD_REQUEST');
      return send(res, 200, await hub.wipe({ keepCopy: false }));
    }
    if (M === 'POST' && p === '/api/wipe') {
      const body = await json(req);
      if (body.confirm !== 'DELETE') throw new FriendlyError('BAD_REQUEST');
      return send(res, 200, await hub.wipe());
    }
    return send(res, 404, new FriendlyError('BAD_REQUEST', {}, 404).toJSON());
  }

  const server = createServer(async (req, res) => {
    try {
      if (!allowedHosts.has(req.headers.host || '')) return send(res, 421, 'bad host', 'text/plain');
      const origin = req.headers.origin;
      if (origin && !allowedHosts.has(origin.replace(/^http:\/\//, ''))) return send(res, 403, 'bad origin', 'text/plain');
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (url.pathname.startsWith('/api/')) {
        if (req.headers['x-mindferry-token'] !== token) return send(res, 401, new FriendlyError('BAD_TOKEN', {}, 401).toJSON());
        return await api(req, res, url);
      }
      if (req.method !== 'GET') return send(res, 405, 'method not allowed', 'text/plain');
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!/^[\w.-]+$/.test(file)) return send(res, 404, 'not found', 'text/plain');
      let body;
      try { body = readFileSync(join(STATIC, file)); } catch { return send(res, 404, 'not found', 'text/plain'); }
      if (file === 'index.html') body = body.toString('utf8').replace('__MINDFERRY_TOKEN__', token);
      return send(res, 200, body, TYPES[file.slice(file.lastIndexOf('.'))] || 'application/octet-stream');
    } catch (e) {
      const f = toFriendly(e);
      if (f.code === 'INTERNAL') console.error('[mindferry]', e);
      return send(res, f.status || 500, f.toJSON());
    }
  });
  return { server, token, remote, watcher };
}

/** Background auto-sync while the UI runs (settings.autoSyncMinutes > 0). */
export function startAutoSync(hub, everyMs = 60000) {
  const tick = async () => {
    try {
      const s = hub.read();
      const mins = s.settings?.autoSyncMinutes || 0;
      if (!mins) return;
      const last = s.lastSyncAt ? Date.parse(s.lastSyncAt) : 0;
      if (Date.now() - last >= mins * 60000) await hub.sync();
    } catch (e) { console.error('[mindferry] auto-sync:', toFriendly(e).text('en')); }
  };
  const timer = setInterval(tick, everyMs);
  timer.unref();
  tick();
  return timer;
}

function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).unref(); } catch {}
}

async function isMindFerryAt(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return (await r.text()).includes('mindferry-token');
  } catch { return false; }
}

export async function startServer(hub, { port = 7788, open = true, lang = 'en', demo = false } = {}) {
  try { hub.purgeDeleted(); } catch {}
  const { server } = createApp(hub, { port, demo, lang });
  const url = `http://127.0.0.1:${port}/`;
  try {
    await new Promise((res, rej) => { server.once('error', rej); server.listen(port, '127.0.0.1', res); });
  } catch (e) {
    if (e.code === 'EADDRINUSE' && !demo && await isMindFerryAt(url)) {
      console.log(lang === 'zh' ? `MindFerry 已经在运行：${url}` : `MindFerry is already running: ${url}`);
      if (open) openBrowser(url);
      return null;
    }
    throw e.code === 'EADDRINUSE' ? new FriendlyError('PORT_IN_USE', { port }, 409) : e;
  }
  startAutoSync(hub);
  console.log(lang === 'zh'
    ? `MindFerry 已打开 → ${url}\n数据目录：${hub.dir}\n\n用 MindFerry 的时候，请不要关闭这个窗口。用完了直接关掉这个窗口就行（或按 Ctrl+C）。`
    : `MindFerry is running → ${url}\nData: ${hub.dir}\n\nKeep this window open while you use MindFerry. When you're done, just close it (or press Ctrl+C).`);
  if (open) openBrowser(url);
  return server;
}

// Optional "web connection": lets web AIs that support custom MCP connectors (ChatGPT,
// Claude.ai, Grok, Le Chat, Perplexity…) fetch the user's memory themselves.
//
// Off by default. When the user turns it on:
//   - a separate small HTTP server listens on 127.0.0.1 and serves ONLY the MCP endpoint
//     (never the management UI), Streamable HTTP with plain JSON responses (no SSE);
//   - each web AI gets its own long random token (in the URL path, because some connector
//     UIs cannot send headers; `Authorization: Bearer` works too), read-only by default;
//   - requests are rate-limited, every read is in the "who took what" log;
//   - if `cloudflared` is installed, a Cloudflare quick tunnel gives a public HTTPS address
//     with no account; it stops when MindFerry stops, when the user clicks Stop, or when the
//     chosen time runs out.
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { clientInfo, CLIENTS } from './core/clients.mjs';
import { createMcpHandler } from './mcp/server.mjs';
import { FriendlyError } from './core/errors.mjs';

export const REMOTE_CLIENTS = ['chatgpt', 'claude-web', 'gemini-web', 'grok-web', 'other-mcp'];
const RATE = { windowMs: 60000, max: 60 };
const MAX_BODY = 1 << 20;

const newToken = () => randomBytes(24).toString('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export function findCloudflared() {
  for (const cmd of ['cloudflared', '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared', 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe']) {
    try { execFileSync(cmd, ['--version'], { stdio: 'ignore', timeout: 4000 }); return cmd; } catch {}
  }
  return null;
}

export class Remote {
  constructor(hub, { port = 7799 } = {}) {
    this.hub = hub;
    this.port = port;
    this.server = null;
    this.tunnel = null;
    this.publicUrl = null;
    this.until = null;
    this.timer = null;
    this.hits = new Map();
    this.error = null;
  }

  /** Tokens live in the store so a restart keeps the same addresses (until rotated). */
  async tokens() {
    return this.hub.store.update((s) => {
      s.remote ||= { tokens: {} };
      for (const id of REMOTE_CLIENTS) s.remote.tokens[id] ||= { token: newToken(), write: false, createdAt: new Date().toISOString() };
      return s.remote.tokens;
    });
  }

  async rotate(clientId) {
    if (!REMOTE_CLIENTS.includes(clientId)) throw new FriendlyError('UNKNOWN_CLIENT', { id: clientId }, 404);
    return this.hub.store.update((s) => {
      s.remote ||= { tokens: {} };
      s.remote.tokens[clientId] = { token: newToken(), write: !!s.remote.tokens[clientId]?.write, createdAt: new Date().toISOString() };
    });
  }

  async setWrite(clientId, write) {
    if (!REMOTE_CLIENTS.includes(clientId)) throw new FriendlyError('UNKNOWN_CLIENT', { id: clientId }, 404);
    await this.tokens();
    return this.hub.store.update((s) => { s.remote.tokens[clientId].write = !!write; });
  }

  async status() {
    const toks = await this.tokens();
    const base = this.publicUrl || (this.server ? `http://127.0.0.1:${this.port}` : null);
    return {
      on: !!this.server,
      tunnel: !!this.publicUrl,
      cloudflared: this.cloudflared ?? (this.cloudflared = !!findCloudflared()),
      until: this.until,
      error: this.error,
      clients: REMOTE_CLIENTS.map((id) => ({
        id, write: !!toks[id].write,
        url: base ? `${base}/mcp/${toks[id].token}` : null,
      })),
    };
  }

  #limited(key) {
    const now = Date.now();
    const list = (this.hits.get(key) || []).filter((t) => now - t < RATE.windowMs);
    list.push(now);
    this.hits.set(key, list);
    return list.length > RATE.max;
  }

  async #handle(req, res) {
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
      res.end(body === undefined ? '' : JSON.stringify(body));
    };
    const url = new URL(req.url, 'http://x');
    const m = url.pathname.match(/^\/mcp(?:\/([\w-]{20,64}))?\/?$/);
    if (!m) return send(404, { error: 'not found' });
    const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const given = m[1] || bearer;
    const toks = await this.tokens();
    const clientId = given ? REMOTE_CLIENTS.find((id) => same(toks[id].token, given)) : null;
    if (!clientId) { await new Promise((r) => setTimeout(r, 300)); return send(401, { error: 'unauthorized' }); }
    if (this.#limited(clientId)) return send(429, { error: 'too many requests' }, { 'Retry-After': '30' });
    if (req.method === 'GET') return send(405, { error: 'this server does not stream; POST JSON-RPC' }, { Allow: 'POST' });
    if (req.method === 'DELETE') return send(200, {});
    if (req.method !== 'POST') return send(405, { error: 'method not allowed' }, { Allow: 'POST' });
    let size = 0;
    const chunks = [];
    for await (const c of req) { size += c.length; if (size > MAX_BODY) return send(413, { error: 'too large' }); chunks.push(c); }
    let msg;
    try { msg = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    const handle = createMcpHandler(this.hub, clientId, { remote: true, readOnly: !toks[clientId].write });
    const msgs = Array.isArray(msg) ? msg : [msg];
    // Every call in a batch counts against the limit (not just the HTTP request), and batches are small.
    if (msgs.length > 20) return send(413, { error: 'batch too large (max 20)' });
    for (let k = 1; k < msgs.length; k++) if (this.#limited(clientId)) return send(429, { error: 'too many requests' }, { 'Retry-After': '30' });
    const out = [];
    for (const one of msgs) { const r = await handle(one); if (r) out.push(r); }
    if (!out.length) return send(202);
    const sid = req.headers['mcp-session-id'] || randomBytes(12).toString('hex');
    return send(200, Array.isArray(msg) ? out : out[0], { 'Mcp-Session-Id': sid });
  }

  /** Turn the web connection on for `hours` (0 = until MindFerry closes). */
  async start({ hours = 1, tunnel = true } = {}) {
    await this.tokens();
    this.error = null;
    if (!this.server) {
      this.server = createServer((req, res) => this.#handle(req, res).catch(() => { try { res.writeHead(500); res.end(); } catch {} }));
      await new Promise((resolve, reject) => {
        this.server.once('error', reject);
        this.server.listen(this.port, '127.0.0.1', () => { this.port = this.server.address().port; resolve(); });
      }).catch((e) => { this.server = null; throw e; });
    }
    if (tunnel && !this.tunnel) {
      const bin = findCloudflared();
      this.cloudflared = !!bin;
      if (bin) await this.#openTunnel(bin);
    }
    clearTimeout(this.timer);
    this.until = hours > 0 ? new Date(Date.now() + hours * 3600000).toISOString() : null;
    if (hours > 0) this.timer = setTimeout(() => this.stop(), hours * 3600000).unref?.() ?? null;
    return this.status();
  }

  #openTunnel(bin) {
    return new Promise((resolve) => {
      const p = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${this.port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
      this.tunnel = p;
      process.once('exit', () => { try { p.kill(); } catch {} });
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const onData = (d) => {
        const hit = String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
        if (hit) { this.publicUrl = hit[0]; finish(); }
      };
      p.stdout.on('data', onData);
      p.stderr.on('data', onData);
      p.on('exit', () => { this.tunnel = null; this.publicUrl = null; finish(); });
      p.on('error', (e) => { this.error = String(e.message || e); this.tunnel = null; finish(); });
      setTimeout(() => { if (!this.publicUrl) this.error = 'tunnel did not start in 30 s'; finish(); }, 30000).unref?.();
    });
  }

  async stop() {
    clearTimeout(this.timer);
    this.until = null;
    if (this.tunnel) { try { this.tunnel.kill(); } catch {} this.tunnel = null; }
    this.publicUrl = null;
    if (this.server) { const srv = this.server; this.server = null; await new Promise((r) => { srv.close(() => r()); srv.closeAllConnections?.(); }); }
    return this.status();
  }
}

export const remoteClientName = (id, lang = 'en') => clientInfo(id)?.name[lang] || id;
export { CLIENTS };

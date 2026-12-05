// The Hub: the one API that MCP, importers, CLI and UI all go through.
//
// Sync model ("sync once, chat separately, sync again later"):
//   ingest()/submit() — a source hands in conversations or statements → archive + inbox
//   sync()            — inbox → classify → merge (newer wins, conflicts flagged)
//                       → per-AI outbox counts, last sync time, new counts
//   pull()            — an AI receives its context card + what's new for it (marks delivered)
//   search()/read()   — an AI with "Everything" access searches the raw archive
// Every delivery to an AI is written to the access log ("who took what").
import { Store, defaultDataDir, emptyState } from './store.mjs';
import { Archive } from './archive.mjs';
import { classify, CATEGORIES, SENSITIVITY } from './classify.mjs';
import { extractStatements, slotOf } from './extract.mjs';
import { mergeStatement } from './merge.mjs';
import { CLIENTS, ensureClient, clientInfo, clientName } from './clients.mjs';
import { outbox, normalizeRule, ruleFor, allowed, defaultRule, everythingRule } from './rules.mjs';
import { buildCard, buildDelta } from './card.mjs';
import { maskSecrets, hash, normalize, newId, sentences } from './text.mjs';
import { FriendlyError } from './errors.mjs';
import { tokens } from './archive.mjs';
import { buildProfile, firstPerson } from './profile.mjs';
import { candidates, renderProfile, SUGGESTED_CHARS, PURPOSES } from './generator.mjs';
import { mkdirSync, renameSync, existsSync, readdirSync, rmSync, statSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_LOG = 200;
const MAX_ACCESS_LOG = 1000;
const MAX_TEXT = 500;
const MAX_TRASH = 500;
const UNDO_MAX_ITEMS = 20000;
const DELETED_KEEP_DAYS = 7;

export class Hub {
  constructor(dir = defaultDataDir()) {
    this.store = new Store(dir);
    this.archive = new Archive(dir);
    this.dir = dir;
  }

  read() { return this.store.read(); }

  /**
   * Hand in statements from a source. Only new material is queued.
   * @param {string} clientId
   * @param {Array<string|{text:string, category?:string, sensitivity?:string, observedAt?:string}>} entries
   * @param {{raw?: boolean, now?: string}} [opts] raw=true: entries are free text to extract from
   */
  async submit(clientId, entries, opts = {}) {
    const now = opts.now || new Date().toISOString();
    return this.store.update((state) => this.#queue(state, clientId, entries, opts, now));
  }

  #queue(state, clientId, entries, opts, now) {
    const c = ensureClient(state, clientId);
    c.enabled = true;
    c.lastSeenAt = now;
    let accepted = 0, duplicates = 0;
    for (const e of entries) {
      const base = typeof e === 'string' ? { text: e } : e;
      const texts = opts.raw ? extractStatements(base.text).map((s) => s.text) : [base.text];
      for (const raw of texts) {
        if (!raw || !String(raw).trim()) continue;
        const text = maskSecrets(String(raw).trim().slice(0, MAX_TEXT)).text; // mask before disk
        const key = hash(clientId + '|' + normalize(text));
        if (state.seen[key]) { duplicates++; continue; }
        if (state.forgotten?.length && Hub.forgetKeys(text).some((k) => state.forgotten.includes(k))) continue;
        state.seen[key] = now.slice(0, 10);
        state.inbox.push({
          id: newId('in'), client: clientId, text,
          category: base.category, sensitivity: base.sensitivity,
          observedAt: base.observedAt || now, receivedAt: now,
        });
        accepted++;
      }
    }
    return { accepted, duplicates, inbox: state.inbox.length };
  }

  /**
   * Ingest parsed conversations from one source: archive every message, queue facts
   * from the user's own messages (and vendor memory notes).
   * @param {string} clientId
   * @param {{messages: {role, text, at?, conv?, title?}[], memories?: {text, at?}[]}} parsed
   */
  async ingest(clientId, parsed, opts = {}) {
    const now = opts.now || new Date().toISOString();
    return this.store.update((state) => {
      ensureClient(state, clientId);
      const forgotten = new Set(state.forgotten || []);
      parsed = { ...parsed, messages: parsed.messages.map((m) => ({ ...m, text: Hub.scrub(m.text, forgotten) })) };
      const archived = this.archive.add(parsed.messages.map((m) => ({ ...m, client: clientId })));
      const entries = [];
      for (const m of parsed.messages) {
        if (m.role === 'assistant') continue;
        for (const s of extractStatements(m.text)) entries.push({ text: s.text, observedAt: m.at || undefined });
      }
      for (const m of parsed.memories || []) {
        for (const line of String(m.text).split(/\n+|(?<=[.。])\s+/)) {
          const t = firstPerson(line.replace(/^[-*•]\s*/, ''));
          if (t.length >= 3) entries.push({ text: t, observedAt: m.at || undefined });
        }
      }
      const q = this.#queue(state, clientId, entries, {}, now);
      return { messages: parsed.messages.length, archived, statements: entries.length, new: q.accepted, duplicates: q.duplicates };
    });
  }

  /** Run one sync. */
  async sync(opts = {}) {
    const now = opts.now || new Date().toISOString();
    return this.store.update((state) => {
      // Keep what the facts looked like before, so this sync can be undone with one click.
      if (state.inbox.length && state.items.length <= UNDO_MAX_ITEMS) {
        state.undo = { at: now, items: JSON.parse(JSON.stringify(state.items)), entries: state.inbox.map((e) => ({ client: e.client, text: e.text })) };
      }
      const counts = { processed: 0, added: 0, updated: 0, touched: 0, stale: 0, conflicts: 0 };
      const inByClient = {};
      const inbox = state.inbox.sort((a, b) => (a.observedAt < b.observedAt ? -1 : 1));
      for (const e of inbox) {
        const c = classify(e.text, { category: e.category, sensitivity: e.sensitivity });
        const sv = slotOf(c.text);
        const r = mergeStatement(state.items, { ...c, slot: sv?.slot, value: sv?.value, client: e.client, observedAt: e.observedAt }, now);
        counts.processed++;
        counts[r.action]++;
        if (r.action === 'updated' && r.item.conflict) counts.conflicts++;
        if (r.action === 'added' || r.action === 'updated') inByClient[e.client] = (inByClient[e.client] || 0) + 1;
      }
      state.inbox = [];

      const perClient = {};
      for (const info of CLIENTS) {
        const cs = state.clients[info.id];
        if (!cs?.enabled) continue;
        const pending = outbox(state, info.id).length;
        cs.lastSyncAt = now;
        cs.lastIn = inByClient[info.id] || 0;
        cs.lastOut = pending;
        cs.pendingOut = pending;
        perClient[info.id] = { in: cs.lastIn, out: pending };
      }
      const active = state.items.filter((i) => i.status === 'active');
      const shareable = active.filter((i) => ['public', 'personal'].includes(i.sensitivity) && !['health', 'finance', 'ids', 'others', 'contact'].includes(i.category)).length;
      const entry = { at: now, ...counts, perClient, total: active.length, kept: active.length - shareable, ais: Object.keys(perClient).length, canUndo: !!state.undo && state.undo.at === now };
      state.syncLog.unshift(entry);
      state.syncLog.length = Math.min(state.syncLog.length, MAX_LOG);
      state.lastSyncAt = now;
      return entry;
    });
  }

  #log(state, clientId, action, count, detail) {
    state.accessLog.unshift({ at: new Date().toISOString(), client: clientId, action, count, detail: detail ? String(detail).slice(0, 120) : undefined });
    state.accessLog.length = Math.min(state.accessLog.length, MAX_ACCESS_LOG);
  }

  /**
   * Deliver to a client: full context card + delta since its last delivery.
   * Marks everything currently allowed as delivered and logs it.
   */
  async pull(clientId, opts = {}) {
    const now = opts.now || new Date().toISOString();
    const mark = opts.markDelivered !== false;
    return this.store.update((state) => {
      const c = ensureClient(state, clientId);
      c.enabled = true;
      c.lastSeenAt = now;
      if (c.paused) return { client: clientId, paused: true, card: '', delta: '', newCount: 0, newItems: [], lastSyncAt: c.lastSyncAt };
      const fresh = outbox(state, clientId);
      const first = !c.lastDeliveredAt;
      const card = buildCard(state, clientId, now);
      if (mark) {
        const rule = ruleFor(c);
        for (const i of state.items) if (allowed(i, clientId, rule)) c.delivered[i.id] = i.updatedAt;
        const ids = new Set(state.items.map((i) => i.id));
        for (const k of Object.keys(c.delivered)) if (!ids.has(k)) delete c.delivered[k];
        c.pendingOut = 0;
        c.lastDeliveredAt = now;
        this.#log(state, clientId, opts.action || 'pull', card.itemIds.length);
      }
      return {
        client: clientId,
        card: card.text,
        lang: card.lang,
        delta: first ? (card.lang === 'zh' ? '（这是第一次读取，上面全部都是新的。）' : '(First pull: everything above is new.)') : buildDelta(fresh, card.lang),
        newCount: fresh.length,
        newItems: fresh.map((i) => ({ id: i.id, text: i.text, category: i.category, replaces: i.conflict?.previousText || null })),
        lastSyncAt: c.lastSyncAt,
      };
    });
  }

  /** Search for a client: allowed facts always; raw conversations only with archive access. */
  async search(clientId, query, { limit = 10 } = {}) {
    return this.store.update((state) => {
      const c = ensureClient(state, clientId);
      c.enabled = true;
      c.lastSeenAt = new Date().toISOString();
      if (c.paused) throw new FriendlyError('PAUSED', { client: clientName(clientId) }, 403);
      const rule = ruleFor(c);
      const toks = tokens(query);
      const facts = state.items
        .filter((i) => allowed(i, clientId, rule))
        .map((i) => ({ i, n: toks.filter((t) => i.text.toLowerCase().includes(t)).length }))
        .filter((x) => x.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, limit)
        .map(({ i }) => ({ text: i.text, category: i.category, sources: i.sources.map((s) => s.client) }));
      const conversations = rule.archiveAccess ? this.archive.search(query, { limit }) : null;
      this.#log(state, clientId, 'search', facts.length + (conversations?.length || 0), query);
      return { facts, conversations, archiveAccess: rule.archiveAccess };
    });
  }

  /** Read one archived conversation (archive access only). */
  async readConversation(clientId, source, conv) {
    return this.store.update((state) => {
      const c = ensureClient(state, clientId);
      if (c.paused) throw new FriendlyError('PAUSED', { client: clientName(clientId) }, 403);
      if (!ruleFor(c).archiveAccess) throw new FriendlyError('ACCESS_FACTS_ONLY', { client: clientName(clientId) }, 403);
      const msgs = this.archive.conversation(source, conv);
      this.#log(state, clientId, 'read', msgs.length, `${source}/${conv}`);
      return msgs;
    });
  }

  status() {
    const s = this.read();
    const clients = CLIENTS.map((info) => {
      const cs = s.clients[info.id];
      return {
        id: info.id,
        kind: info.kind,
        name: info.name,
        note: info.note || null,
        enabled: !!cs?.enabled,
        paused: !!cs?.paused,
        lastSyncAt: cs?.lastSyncAt || null,
        lastSeenAt: cs?.lastSeenAt || null,
        connectedAt: cs?.connectedAt || null,
        lastDeliveredAt: cs?.lastDeliveredAt || null,
        lastIn: cs?.lastIn || 0,
        lastOut: cs?.lastOut || 0,
        pendingOut: cs?.enabled ? outbox(s, info.id).length : 0,
        known: s.items.filter((i) => i.status === 'active' && i.sources.some((x) => x.client === info.id)).length,
        rule: ruleFor(cs, info.id),
        customRule: !!cs?.rule,
      };
    });
    const active = s.items.filter((i) => i.status === 'active');
    const bySensitivity = Object.fromEntries(SENSITIVITY.map((k) => [k, active.filter((i) => i.sensitivity === k).length]));
    const byCategory = Object.fromEntries(CATEGORIES.map((k) => [k, active.filter((i) => i.category === k).length]));
    return {
      dataDir: this.dir,
      lastSyncAt: s.lastSyncAt || null,
      inbox: s.inbox.length,
      items: active.length,
      conflicts: active.filter((i) => i.conflict && !i.conflict.acknowledged).length,
      bySensitivity,
      byCategory,
      archive: this.archive.stats(),
      clients,
      settings: s.settings,
      lastSync: s.syncLog[0] || null,
      recovered: this.store.lastRecovery || null,
    };
  }

  /** "How each AI sees you": active facts grouped by the AI they came from. */
  views() {
    const s = this.read();
    const out = {};
    for (const i of s.items) {
      if (i.status !== 'active') continue;
      for (const src of i.sources) {
        (out[src.client] ||= []).push({ id: i.id, text: i.text, category: i.category, sensitivity: i.sensitivity });
      }
    }
    return out;
  }

  accessLog({ client, limit = 100 } = {}) {
    const s = this.read();
    return s.accessLog.filter((e) => !client || e.client === client).slice(0, limit);
  }

  async setRule(clientId, rule) {
    return this.store.update((state) => {
      const c = ensureClient(state, clientId);
      if (rule === null || rule?.preset === 'summary') c.rule = null;
      else if (rule?.preset === 'everything') c.rule = everythingRule({ lang: rule.lang });
      else c.rule = normalizeRule({ ...rule, preset: 'custom' }, clientId);
      return ruleFor(c);
    });
  }

  async setEnabled(clientId, enabled) {
    return this.store.update((state) => { ensureClient(state, clientId).enabled = !!enabled; });
  }

  /** Record that MindFerry registered itself in a local app's config (or removed itself). */
  async setConnected(clientId, on) {
    return this.store.update((state) => {
      const c = ensureClient(state, clientId);
      c.connectedAt = on ? new Date().toISOString() : null;
      if (on) c.enabled = true;
      else c.lastSeenAt = null;
    });
  }

  async setPaused(clientId, paused) {
    return this.store.update((state) => {
      const c = ensureClient(state, clientId);
      c.paused = !!paused;
      this.#log(state, clientId, paused ? 'paused' : 'resumed', 0);
      return { paused: c.paused };
    });
  }

  async updateItem(id, patch) {
    return this.store.update((state) => {
      const i = state.items.find((x) => x.id === id);
      if (!i) throw new FriendlyError('ITEM_NOT_FOUND', {}, 404);
      const now = new Date().toISOString();
      if (patch.delete) {
        state.items = state.items.filter((x) => x.id !== id);
        state.trash ||= [];
        state.trash.unshift({ deletedAt: now, item: i });
        state.trash.length = Math.min(state.trash.length, MAX_TRASH);
        return { deleted: true, canRestore: true };
      }
      if (typeof patch.profileHidden === 'boolean') i.profileHidden = patch.profileHidden;
      if (patch.category && CATEGORIES.includes(patch.category)) i.category = patch.category;
      if (patch.sensitivity && SENSITIVITY.includes(patch.sensitivity) && i.sensitivity !== 'secret' && patch.sensitivity !== 'secret') i.sensitivity = patch.sensitivity;
      if (typeof patch.locked === 'boolean') i.locked = patch.locked;
      if (typeof patch.text === 'string' && patch.text.trim()) i.text = maskSecrets(patch.text.trim().slice(0, MAX_TEXT)).text;
      if (patch.ackConflict && i.conflict) i.conflict.acknowledged = true;
      if (patch.category || patch.sensitivity || patch.text) i.userEdited = true;
      i.updatedAt = now;
      return i;
    });
  }

  async updateSettings(patch) {
    return this.store.update((state) => {
      if (patch.autoSyncMinutes !== undefined) state.settings.autoSyncMinutes = Math.max(0, Math.min(10080, Number(patch.autoSyncMinutes) || 0));
      if (patch.uiLang && ['zh', 'en'].includes(patch.uiLang)) state.settings.uiLang = patch.uiLang;
      if (typeof patch.watchDownloads === 'boolean') {
        if (patch.watchDownloads && !state.settings.watchDownloads) state.settings.watchSince = new Date().toISOString();
        state.settings.watchDownloads = patch.watchDownloads;
      }
      // Only an AI app on this computer may tidy up: a web AI would read raw chats over the internet.
      if (patch.organizer !== undefined) state.settings.organizer = patch.organizer && clientInfo(patch.organizer)?.kind === 'mcp' ? patch.organizer : null;
      if (typeof patch.watchDir === 'string' && patch.watchDir.trim()) state.settings.watchDir = patch.watchDir.trim();
      return state.settings;
    });
  }

  /** Delete everything MindFerry stored (facts, archive, logs). Rules/settings reset too. */
  async wipe({ keepCopy = true } = {}) {
    const r = await this.store.update((state) => {
      let copy = null;
      if (keepCopy && (state.items.length || this.archive.stats().messages)) {
        copy = join(this.dir, 'deleted-' + new Date().toISOString().replace(/[:.]/g, '-'));
        mkdirSync(copy, { recursive: true, mode: 0o700 });
        // The store file is rewritten below; copy what it holds now.
        this.store.write(state);
        copyFileSync(this.store.file, join(copy, 'store.json'));
        if (existsSync(this.archive.file)) copyFileSync(this.archive.file, join(copy, 'archive.jsonl'));
      }
      if (!keepCopy) this.purgeDeleted(0);
      const forgotten = state.forgotten || [];
      for (const k of Object.keys(state)) delete state[k];
      Object.assign(state, emptyState());
      // Fingerprints (not words) of what was deleted for good survive, so re-importing an old
      // export after "Delete everything" doesn't bring those sentences back.
      if (forgotten.length) state.forgotten = forgotten;
      this.archive.clear();
      return { wiped: true, recoverable: !!copy, keepDays: DELETED_KEEP_DAYS };
    });
    this.store.dropPrev();
    return r;
  }

  /** Copies kept by wipe(), newest first. */
  deletedCopies() {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir).filter((f) => f.startsWith('deleted-')).sort().reverse()
      .map((f) => ({ name: f, at: statSync(join(this.dir, f)).mtime.toISOString() }));
  }

  /** Bring back the most recent wiped copy (replaces what is there now). */
  async restoreDeleted() {
    const [latest] = this.deletedCopies();
    if (!latest) throw new FriendlyError('NOTHING_TO_UNDO', {}, 409);
    const dir = join(this.dir, latest.name);
    await this.store.lock();
    try {
      const keep = this.read().forgotten || [];
      copyFileSync(join(dir, 'store.json'), this.store.file);
      if (keep.length) { const st = JSON.parse(readFileSync(this.store.file, 'utf8')); st.forgotten = [...new Set([...(st.forgotten || []), ...keep])]; writeFileSync(this.store.file, JSON.stringify(st), { mode: 0o600 }); }
      if (existsSync(join(dir, 'archive.jsonl'))) copyFileSync(join(dir, 'archive.jsonl'), this.archive.file);
      this.archive.reload?.();
      rmSync(dir, { recursive: true, force: true });
    } finally { this.store.unlock(); }
    return { restored: true };
  }

  /** Remove wiped copies older than `days` (0 = all). */
  purgeDeleted(days = DELETED_KEEP_DAYS) {
    const cut = Date.now() - days * 86400000;
    for (const d of this.deletedCopies()) {
      const p = join(this.dir, d.name);
      if (days === 0 || statSync(p).mtimeMs < cut) rmSync(p, { recursive: true, force: true });
    }
  }

  /** Undo the most recent sync: facts go back to how they were; its statements are forgotten. */
  async undoSync() {
    return this.store.update((state) => {
      const u = state.undo;
      if (!u) throw new FriendlyError('NOTHING_TO_UNDO', {}, 409);
      const before = state.items.filter((i) => i.status === 'active').length;
      // Facts this undo takes away go to "Recently deleted", so undoing can itself be undone.
      const kept = new Set(u.items.map((i) => i.id));
      const gone = state.items.filter((i) => !kept.has(i.id) && i.status === 'active');
      state.trash ||= [];
      for (const i of gone) state.trash.unshift({ deletedAt: new Date().toISOString(), item: i, by: 'undo' });
      state.trash.length = Math.min(state.trash.length, MAX_TRASH);
      state.items = u.items;
      for (const e of u.entries) delete state.seen[hash(e.client + '|' + normalize(e.text))];
      delete state.undo;
      const after = state.items.filter((i) => i.status === 'active').length;
      if (state.syncLog[0]?.at === u.at) state.syncLog[0].undone = true;
      for (const cs of Object.values(state.clients)) if (cs.enabled) cs.pendingOut = outbox(state, cs.id).length;
      return { removed: Math.max(0, before - after), at: u.at, facts: gone.map((i) => i.text) };
    });
  }

  /** Recently deleted facts (can be restored). */
  trash() {
    return (this.read().trash || []).map((t) => ({ id: t.item.id, text: t.item.text, category: t.item.category, deletedAt: t.deletedAt }));
  }

  /** Fingerprints of a sentence, with and without "I"/"我" in front (see forgetForGood). */
  static forgetKeys(text) {
    const t = String(text).trim();
    return [t, t.replace(/^(?:我|I(?:'m| am)?\s)/i, '')].map((x) => hash('forgot|' + normalize(x))).filter((x, i, a) => a.indexOf(x) === i);
  }

  /** Replace sentences the user deleted for good with "[removed]" (new imports included). */
  static scrub(text, forgotten) {
    if (!forgotten?.size) return text;
    let hit = false;
    // Line breaks inside a sentence and lead-ins ("Ugh, I take…") must not hide it: check the
    // whole sentence and each clause of it.
    const flat = String(text).replace(/\s*\n\s*(?=[a-z\u4e00-\u9fff])/g, ' ');
    const out = sentences(flat).map((sen) => {
      const parts = [sen, ...sen.split(/[,，;；:：—–]\s*/)];
      return parts.some((x) => Hub.forgetKeys(x).some((k) => forgotten.has(k))) ? ((hit = true), '[removed]') : sen;
    });
    return hit ? out.join(' ') : text;
  }

  /** Delete a fact for good: out of the facts and the trash, and its words out of the chat archive. */
  async forgetForGood(id) {
    const r = await this.store.update((state) => {
      const texts = [];
      const k = (state.trash || []).findIndex((t) => t.item.id === id);
      if (k >= 0) { texts.push(state.trash[k].item.text, ...(state.trash[k].item.history || []).map((h) => h.text || '')); state.trash.splice(k, 1); }
      const j = state.items.findIndex((i) => i.id === id);
      if (j >= 0) { texts.push(state.items[j].text, ...(state.items[j].history || []).map((h) => h.text || '')); state.items.splice(j, 1); }
      if (!texts.length) throw new FriendlyError('ITEM_NOT_FOUND', { id }, 404);
      if (state.undo) state.undo = null; // an undo snapshot would bring it back
      // Remember a fingerprint (not the words) so a later import of the same chat can't bring it back.
      state.forgotten = [...new Set([...(state.forgotten || []), ...texts.filter(Boolean).flatMap((x) => Hub.forgetKeys(x))])].slice(-5000);
      const words = texts.filter(Boolean);
      // Copies kept by "Delete everything" may hold it too.
      const keys = new Set(words.map((x) => normalize(x)));
      for (const d of this.deletedCopies()) {
        const dir = join(this.dir, d.name);
        new Archive(dir).redact(words);
        const f = join(dir, 'store.json');
        try {
          const old = JSON.parse(readFileSync(f, 'utf8'));
          old.items = (old.items || []).filter((i) => !keys.has(normalize(i.text)));
          old.trash = (old.trash || []).filter((t) => !keys.has(normalize(t.item?.text)));
          old.undo = null;
          writeFileSync(f + '.tmp', JSON.stringify(old), { mode: 0o600 }); renameSync(f + '.tmp', f);
        } catch {}
      }
      return { removed: true, archiveChanged: this.archive.redact(words) };
    });
    this.store.dropPrev();
    return r;
  }

  async restoreItem(id) {
    return this.store.update((state) => {
      const k = (state.trash || []).findIndex((t) => t.item.id === id);
      if (k < 0) throw new FriendlyError('ITEM_NOT_FOUND', {}, 404);
      const [t] = state.trash.splice(k, 1);
      t.item.updatedAt = new Date().toISOString();
      state.items.push(t.item);
      return { restored: true };
    });
  }

  /** "About me": the short profile any AI can read first. With clientId: what that AI may see. */
  profile(clientId = null, opts = {}) {
    const s = this.read();
    if (clientId && !clientInfo(clientId)) throw new FriendlyError('UNKNOWN_CLIENT', { id: clientId });
    return buildProfile(s, { clientId, ...(SUGGESTED_CHARS[clientId] ? { maxChars: SUGGESTED_CHARS[clientId] } : {}), ...opts });
  }

  /** Hide / show one fact in the "About me" profile (it stays in memory). */
  async setProfileHidden(id, hidden) {
    return this.updateItem(id, { profileHidden: !!hidden });
  }

  /** Overview for an AI: what categories it may see, with counts and a few titles. */
  catalog(clientId) {
    const s = this.read();
    const rule = ruleFor(s.clients[clientId], clientId);
    const items = s.items.filter((i) => allowed(i, clientId, rule));
    const byCat = {};
    for (const i of items) (byCat[i.category] ||= []).push(i);
    return Object.entries(byCat).map(([category, list]) => ({
      category, count: list.length,
      latest: list.sort((a, b) => (b.observedAt > a.observedAt ? 1 : -1)).slice(0, 3).map((i) => i.text.slice(0, 80)),
    })).sort((a, b) => b.count - a.count);
  }

  /** Allowed facts of one category (or all), newest first, for an AI that wants more detail. */
  async browse(clientId, category, { limit = 30 } = {}) {
    return this.store.update((state) => {
      const c = ensureClient(state, clientId);
      c.enabled = true;
      c.lastSeenAt = new Date().toISOString();
      if (c.paused) throw new FriendlyError('PAUSED', { client: clientName(clientId) }, 403);
      const rule = ruleFor(c, clientId);
      const list = state.items
        .filter((i) => allowed(i, clientId, rule) && (!category || category === 'all' || i.category === category))
        .sort((a, b) => (b.observedAt > a.observedAt ? 1 : -1))
        .slice(0, limit)
        .map((i) => ({ id: i.id, text: i.text, category: i.category, date: (i.observedAt || '').slice(0, 10), sensitivity: i.sensitivity }));
      this.#log(state, clientId, 'browse', list.length, category || 'all');
      return list;
    });
  }

  /** Profile generator: candidates for a target AI and purpose (remembers the last choice). */
  generator(clientId = 'new-ai', purpose = null, lang = null) {
    const s = this.read();
    const saved = s.picks?.[clientId] || null;
    const p = PURPOSES.includes(purpose) ? purpose : (saved?.purpose || 'all');
    const list = candidates(s, p, saved);
    const L = lang || (s.settings?.uiLang === 'zh' ? 'zh' : 'en');
    const maxChars = SUGGESTED_CHARS[clientId] || SUGGESTED_CHARS.default;
    return { clientId, purpose: p, items: list, maxChars, ...renderProfile(list, { lang: L, maxChars }) };
  }

  /** Save the user's ticks for a target AI and render the final text. Logs a copy for web AIs. */
  async generate(clientId, { purpose = 'all', on = [], off = [], lang = 'en', copied = false } = {}) {
    return this.store.update((state) => {
      state.picks ||= {};
      const saved = { purpose, on: on.slice(0, 5000), off: off.slice(0, 5000), seen: state.items.filter((i) => i.status === 'active').map((i) => i.id) };
      const prev = state.picks[clientId];
      const list = candidates(state, purpose, { ...saved, seen: prev?.seen || saved.seen });
      state.picks[clientId] = saved;
      const maxChars = SUGGESTED_CHARS[clientId] || SUGGESTED_CHARS.default;
      const r = renderProfile(list, { lang, maxChars });
      if (copied && clientInfo(clientId)) {
        const c = ensureClient(state, clientId);
        c.enabled = true;
        for (const id of r.itemIds) { const it = state.items.find((i) => i.id === id); if (it) c.delivered[id] = it.updatedAt; }
        c.pendingOut = 0;
        c.lastDeliveredAt = new Date().toISOString();
        this.#log(state, clientId, 'card copied', r.itemIds.length);
      }
      return { ...r, maxChars, purpose };
    });
  }

  /**
   * "Let an AI tidy up": the one AI the user picked (settings.organizer) reads not-yet-tidied
   * messages the user wrote, a batch at a time, and saves the facts it finds with memory_push.
   * Off unless the user turned it on for exactly this AI.
   */
  async organizeBatch(clientId, n = 20) {
    return this.store.update((state) => {
      if (state.settings?.organizer !== clientId || clientInfo(clientId)?.kind !== 'mcp') throw new FriendlyError('ORGANIZE_OFF', { client: clientName(clientId) }, 403);
      const c = state.clients[clientId];
      if (c?.paused) throw new FriendlyError('PAUSED', { client: clientName(clientId) }, 403);
      // The organizer reads only what its own rule lets it see: each sentence is classified and
      // blanked unless that AI could have received it as a fact. ID numbers are always masked.
      const rule = ruleFor(c, clientId);
      const clean = (text) => String(text).split(/(?<=[.!?。！？\n])\s*/).map((sen) => {
        const k = classify(sen);
        // Sentences the rules can't place ("uncertain") are what tidying up is for, so they pass;
        // anything placed in a category or topic this AI may not see is blanked.
        const ok = (k.sensitivity === 'uncertain' && k.category === 'other') || allowed({ ...k, status: 'active', sources: [{ client: clientId }] }, clientId, rule);
        return ok ? k.text : '[private, not shared]';
      }).join(' ');
      const tidied = new Set(state.tidied || []);
      for (const h of state.organizePending?.[clientId] || []) tidied.add(h);
      const batch = [];
      let remaining = 0;
      for (const m of this.archive.iter()) {
        if (m.role !== 'user' || tidied.has(m.h) || String(m.text).trim().length < 12) continue;
        if (batch.length < n) batch.push(m); else remaining++;
      }
      state.tidied = [...tidied].slice(-50000);
      state.organizePending = { ...(state.organizePending || {}), [clientId]: batch.map((m) => m.h) };
      this.#log(state, clientId, 'organize', batch.length);
      return { messages: batch.map((m) => ({ from: m.client, chat: m.title || m.conv, at: m.at, text: clean(String(m.text).slice(0, 2000)) })), remaining };
    });
  }

  /** Everything MindFerry holds, as plain data (for export / leaving). */
  exportAll() {
    const s = this.read();
    return {
      exportedAt: new Date().toISOString(), app: 'MindFerry', storeVersion: s.version,
      facts: s.items, rules: Object.fromEntries(Object.entries(s.clients).map(([k, v]) => [k, { rule: ruleFor(v, k), paused: !!v.paused }])),
      settings: s.settings, syncLog: s.syncLog, accessLog: s.accessLog,
      conversations: this.archive.all ? this.archive.all() : [],
    };
  }

  card(clientId) {
    const s = this.read();
    if (!clientInfo(clientId)) throw new FriendlyError('UNKNOWN_CLIENT', { id: clientId });
    return buildCard(s, clientId);
  }
}

export { defaultRule };

// Per-AI sharing rules with safe defaults.
//   preset 'summary'    — the default: safe facts only (no health/finance/IDs/other people/contact/uncertain)
//   preset 'custom'     — the user picked categories / max sensitivity by hand
//   preset 'everything' — all facts up to "sensitive" + full-text search of raw conversations
// "secret" items (ID / card numbers, keys) are never shared, whatever the rule says.
import { CATEGORIES, SENS_RANK } from './classify.mjs';

export const DEFAULT_BLOCKED_CATEGORIES = ['health', 'finance', 'ids', 'others', 'contact'];
export const PRESETS = ['summary', 'custom', 'everything'];

// "Just what it needs": coding agents get how-you-work facts; chat AIs also get where you live.
export const CODING_AGENTS = ['claude-code', 'codex', 'cursor', 'gemini-cli'];
export const FOCUS_CATEGORIES = {
  coding: ['communication', 'identity', 'work', 'skills', 'projects', 'goals', 'preferences'],
  chat: CATEGORIES.filter((c) => !DEFAULT_BLOCKED_CATEGORIES.includes(c) && c !== 'other'),
};
export const focusOf = (clientId) => (CODING_AGENTS.includes(clientId) ? 'coding' : 'chat');

export function defaultRule(clientId = null) {
  return {
    preset: 'summary',
    categories: [...FOCUS_CATEGORIES[focusOf(clientId)]],
    maxSensitivity: 'personal', // public | personal | sensitive
    includeUncertain: false,
    acceptFromOthers: true,
    archiveAccess: false, // may search/read raw conversations
    maxChars: 1500,
    lang: 'auto', // auto | zh | en
  };
}

export function everythingRule(base = {}) {
  return {
    ...defaultRule(),
    ...base,
    preset: 'everything',
    categories: CATEGORIES.filter((c) => c !== 'ids'),
    maxSensitivity: 'sensitive',
    includeUncertain: true,
    archiveAccess: true,
    maxChars: Math.max(base.maxChars || 0, 6000),
  };
}

export function normalizeRule(rule, clientId = null) {
  const d = defaultRule(clientId);
  if (rule?.preset === 'everything') return { ...everythingRule(rule), lang: ['auto', 'zh', 'en'].includes(rule.lang) ? rule.lang : 'auto' };
  if (rule?.preset === 'summary') return { ...d, lang: ['auto', 'zh', 'en'].includes(rule.lang) ? rule.lang : 'auto' };
  const r = { ...d, ...(rule || {}) };
  r.preset = rule ? 'custom' : 'summary';
  r.categories = (r.categories || []).filter((c) => CATEGORIES.includes(c) && c !== 'ids');
  if (!['public', 'personal', 'sensitive'].includes(r.maxSensitivity)) r.maxSensitivity = d.maxSensitivity;
  r.maxChars = Math.max(200, Math.min(20000, Number(r.maxChars) || d.maxChars));
  if (!['auto', 'zh', 'en'].includes(r.lang)) r.lang = 'auto';
  r.includeUncertain = !!r.includeUncertain;
  r.acceptFromOthers = r.acceptFromOthers !== false;
  r.archiveAccess = !!r.archiveAccess;
  return r;
}

export function ruleFor(clientState, clientId = clientState?.id) {
  return normalizeRule(clientState?.rule, clientId);
}

/** Is this item shareable with this client under its rule? */
export function allowed(item, clientId, rule) {
  if (item.status !== 'active' || item.locked) return false;
  if (item.sensitivity === 'secret' || item.category === 'ids') return false;
  if (item.sensitivity === 'uncertain') {
    if (!rule.includeUncertain) return false;
  } else if (SENS_RANK[item.sensitivity] > SENS_RANK[rule.maxSensitivity]) return false;
  if (!rule.categories.includes(item.category)) return false;
  const fromSelf = item.sources.some((s) => s.client === clientId);
  if (!rule.acceptFromOthers && !fromSelf) return false;
  return true;
}

/** Items this client should be told about but hasn't received yet (excludes items only it provided). */
export function outbox(state, clientId) {
  const c = state.clients[clientId];
  if (c?.paused) return [];
  const rule = ruleFor(c, clientId);
  const delivered = c?.delivered || {};
  return state.items.filter((i) =>
    allowed(i, clientId, rule) &&
    delivered[i.id] !== i.updatedAt &&
    !(i.sources.length && i.sources.every((s) => s.client === clientId)));
}

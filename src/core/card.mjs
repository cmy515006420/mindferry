// Context cards: the text each AI receives (pasted for web AIs, returned by MCP for local ones).
import { allowed, ruleFor } from './rules.mjs';

export const CATEGORY_LABELS = {
  identity: { zh: '基本信息', en: 'About me' },
  work: { zh: '工作职业', en: 'Work' },
  skills: { zh: '技能', en: 'Skills' },
  projects: { zh: '项目', en: 'Projects' },
  goals: { zh: '目标', en: 'Goals' },
  preferences: { zh: '偏好习惯', en: 'Preferences' },
  communication: { zh: '沟通方式', en: 'How to talk to me' },
  location: { zh: '所在地', en: 'Location' },
  contact: { zh: '联系方式', en: 'Contact' },
  health: { zh: '健康', en: 'Health' },
  finance: { zh: '财务', en: 'Finance' },
  ids: { zh: '证件号码', en: 'ID numbers' },
  others: { zh: '他人信息', en: 'Other people' },
  other: { zh: '其他', en: 'Other' },
};

const ORDER = ['communication', 'identity', 'work', 'projects', 'goals', 'skills', 'location', 'preferences', 'other', 'contact', 'health', 'finance', 'others'];

const HEADER = {
  zh: (d) => `# 关于我（AI 记忆中介同步于 ${d}）\n以下是我在其他 AI 里提过的个人背景，请在回答时参考，不必复述。若与我之后的说法冲突，以我最新的说法为准。`,
  en: (d) => `# About me (synced by MindFerry on ${d})\nBackground I've shared with other AIs. Use it when helpful; no need to repeat it back. If anything conflicts with what I say later, my latest statement wins.`,
};

function pickLang(rule, items, uiLang) {
  if (rule.lang !== 'auto') return rule.lang;
  if (uiLang === 'zh' || uiLang === 'en') return uiLang; // follow the language the user reads the app in
  const zh = items.filter((i) => i.lang === 'zh').length;
  if (!items.length) return uiLang || 'zh';
  return zh * 2 >= items.length ? 'zh' : 'en';
}

/** Build the full context card for a client. */
export function buildCard(state, clientId, now = new Date().toISOString()) {
  const rule = ruleFor(state.clients[clientId], clientId);
  const items = state.items
    .filter((i) => allowed(i, clientId, rule))
    .sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || (b.observedAt > a.observedAt ? 1 : -1));
  const lang = pickLang(rule, items, state.settings?.uiLang);
  let out = HEADER[lang](now.slice(0, 10));
  let used = out.length;
  const included = [];
  let lastCat = null;
  for (const i of items) {
    const head = i.category !== lastCat ? `\n\n## ${CATEGORY_LABELS[i.category][lang]}` : '';
    const line = `\n- ${i.text}`;
    if (used + head.length + line.length > rule.maxChars) break;
    out += head + line;
    used += head.length + line.length;
    lastCat = i.category;
    included.push(i.id);
  }
  return { text: out + '\n', lang, itemIds: included, total: items.length };
}

/** Short delta text for "what's new since your last sync". */
export function buildDelta(items, lang = 'zh') {
  if (!items.length) return lang === 'zh' ? '（没有新的信息）' : '(nothing new)';
  const head = lang === 'zh' ? '自上次同步以来的新信息：' : 'New since your last sync:';
  return head + '\n' + items.map((i) => `- ${i.text}${i.conflict ? (lang === 'zh' ? '（更新：替代了旧说法）' : ' (updated: replaces an older statement)') : ''}`).join('\n');
}

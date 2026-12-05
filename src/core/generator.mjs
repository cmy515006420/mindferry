// The profile generator for web AIs: pick a target AI and a purpose, MindFerry pre-ticks
// what that AI needs (sensitive things stay unticked, with the reason), the user can tick or
// untick anything, and gets one text to paste or download. The choice is remembered per AI.
import { sectionOf, SECTION_TITLES, PROFILE_SECTIONS, PROFILE_OPENER, firstPerson, dedupeLines, dated } from './profile.mjs';
import { CATEGORY_LABELS } from './card.mjs';

export const PURPOSES = ['all', 'work', 'coding', 'study', 'life'];

const PURPOSE_CATEGORIES = {
  all: ['identity', 'work', 'skills', 'projects', 'goals', 'preferences', 'communication', 'location', 'other'],
  work: ['identity', 'work', 'skills', 'projects', 'goals', 'communication'],
  coding: ['communication', 'work', 'skills', 'projects', 'preferences'],
  study: ['identity', 'skills', 'projects', 'goals', 'communication', 'preferences'],
  life: ['identity', 'location', 'goals', 'preferences', 'communication', 'other'],
};

// Suggested maximum length per destination (custom-instruction fields are short).
export const SUGGESTED_CHARS = { chatgpt: 1500, 'claude-web': 3000, 'gemini-web': 3000, default: 2500 };

/** Why an item is not ticked by default, or null if it is fine to share. */
export function holdReason(item) {
  if (item.sensitivity === 'secret' || item.category === 'ids') return 'secret';
  if (['health', 'finance', 'others', 'contact'].includes(item.category)) return item.category;
  if (item.sensitivity === 'sensitive') return 'sensitive';
  if (item.sensitivity === 'uncertain') return 'uncertain';
  if (item.locked) return 'locked';
  return null;
}

/** Default tick for one item, given the purpose. */
export function defaultTick(item, purpose) {
  if (holdReason(item)) return false;
  return (PURPOSE_CATEGORIES[purpose] || PURPOSE_CATEGORIES.all).includes(item.category);
}

/**
 * Candidate list with ticks applied. `saved` is what the user chose last time for this AI:
 * {purpose, on: [ids], off: [ids], seen: [ids]}. Items added since are marked isNew.
 */
export function candidates(state, purpose, saved = null) {
  const sameRun = saved && saved.purpose === purpose;
  const on = new Set(sameRun ? saved.on : []);
  const off = new Set(sameRun ? saved.off : []);
  const seen = new Set(saved?.seen || []);
  return state.items
    .filter((i) => i.status === 'active')
    .map((i) => {
      const reason = holdReason(i);
      let ticked = defaultTick(i, purpose);
      if (on.has(i.id) && reason !== 'secret') ticked = true;
      if (off.has(i.id)) ticked = false;
      return {
        id: i.id, text: i.text, category: i.category, sensitivity: i.sensitivity,
        section: sectionOf(i), ticked, reason, canTick: reason !== 'secret',
        isNew: !!saved && !seen.has(i.id), at: i.observedAt,
      };
    })
    .sort((a, b) => (b.at > a.at ? 1 : -1));
}

/** Render the ticked items into one text. Auto-condenses to fit maxChars. */
export function renderProfile(list, { lang = 'en', maxChars = 2500, opener = true } = {}) {
  const ticked = dedupeLines(list.filter((x) => x.ticked && x.canTick));
  const build = (perSection, trim) => {
    let text = `# ${lang === 'zh' ? '关于我' : 'About me'}\n${opener ? PROFILE_OPENER[lang] + '\n' : ''}`;
    const used = [];
    const groups = new Map();
    for (const x of ticked) {
      // Sensitive things the user ticked on purpose go under their own category heading.
      const key = x.reason ? 'cat:' + x.category : 'sec:' + x.section;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(x);
    }
    const keys = [...PROFILE_SECTIONS.map((s) => 'sec:' + s), ...[...groups.keys()].filter((k) => k.startsWith('cat:'))];
    for (const k of keys) {
      const WHO = ['identity', 'work', 'location', 'preferences', 'other'];
      const g = (groups.get(k) || []).slice().sort((a, b) => (k === 'sec:who' ? WHO.indexOf(a.category) - WHO.indexOf(b.category) : 0)).slice(0, perSection);
      if (!g.length) continue;
      const title = k.startsWith('sec:') ? SECTION_TITLES[k.slice(4)][lang] : CATEGORY_LABELS[k.slice(4)][lang];
      text += `\n## ${title}\n`;
      for (const x of g) {
        const t = dated(firstPerson(x.text.replace(/\s+/g, ' ')), x.at);
        text += `- ${trim && t.length > trim ? t.slice(0, trim - 1) + '…' : t}\n`;
        used.push(x.id);
      }
    }
    return { text, used };
  };
  let r = build(Infinity, 0);
  let condensed = false;
  for (const [n, trim] of [[8, 0], [5, 160], [3, 120], [2, 90], [1, 80]]) {
    if (r.text.length <= maxChars) break;
    r = build(n, trim);
    condensed = true;
  }
  if (r.text.length > maxChars) { r.text = r.text.slice(0, maxChars - 1) + '…'; condensed = true; }
  return { text: r.text, chars: r.text.length, itemIds: r.used, condensed, ticked: ticked.length };
}

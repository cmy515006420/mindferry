// The "About me" profile: one short page (a few hundred tokens) that lets any AI, even a
// brand-new one, understand who the user is at a glance. Built only from things the user
// actually said; no inferred personality judgements. Private categories never go in.
import { allowed, ruleFor } from './rules.mjs';

export const PROFILE_SECTIONS = ['who', 'how', 'now', 'goals', 'tools', 'dislikes'];

export const SECTION_TITLES = {
  who: { en: 'Who I am', zh: '我是谁' },
  how: { en: 'How I work and like answers', zh: '我怎么工作、喜欢怎样的回答' },
  now: { en: "What I'm working on", zh: '现在在做什么' },
  goals: { en: 'Longer-term goals', zh: '长期目标' },
  tools: { en: 'Tools and skills', zh: '常用工具和技能' },
  dislikes: { en: "What I don't like", zh: '不喜欢什么' },
};

// Never in the profile, whatever the rule says (they can still be shared through the
// full card / search if the user explicitly allows them for a given AI).
export const PROFILE_EXCLUDED = ['health', 'finance', 'ids', 'others', 'contact'];

const RE = {
  dislikes: /不喜欢|讨厌|受不了|别给我|不要给我|不想要|反感|\bdon'?t (?:like|want|enjoy)|\bdislike|\bhate\b|\bcan'?t stand|\bplease don'?t|\bavoid\b|\bnot a fan/i,
  how: /回答|回复|解释|语气|中文|英文|英语|简洁|简短|详细|直接|举例|代码示例|\banswers?\b|\brespon[sd]|\breply|\bexplain|\btone\b|\bconcise|\bdetailed|\bbullet|\bformat|\bexamples?\b|\bin (?:english|chinese)|\bstep[- ]by[- ]step/i,
  goals: /目标|梦想|打算|计划|希望|想要|想成为|准备考|备考|考研|雅思|托福|\bgoals?\b|\bplan(?:ning)? to\b|\bwant to\b|\bhope to\b|\baim(?:ing)? to\b|\bdream\b|\bsomeday\b|\bpreparing for\b/i,
  now: /正在|最近在|这段时间|目前在|开始学|在做|在写|在开发|在准备|\bcurrently\b|\bworking on\b|\bbuilding\b|\bright now\b|\bthese days\b|\bjust started\b|\blearning\b/i,
  tools: /我用|常用|工具|编辑器|软件|\bI use\b|\busing\b|\beditor\b|\bIDE\b|\bapp\b|\btools?\b|VS ?Code|Vim|Neovim|Cursor|Notion|Obsidian|Figma|Excel|Python|TypeScript|JavaScript|React|Rust|Swift|Kotlin|SQL|Docker|Linux|iPad/i,
  // Case-sensitive: "Go", "Java", "Mac" are also everyday words ("go to the hills").
  toolsExact: /\b(?:Go|Java|Mac|Windows)\b/,
};
const BY_CATEGORY = { identity: 'who', location: 'who', work: 'who', communication: 'how', projects: 'now', goals: 'goals', skills: 'tools', preferences: 'who', other: 'who' };
const ORDER_IN = { who: ['identity', 'work', 'location', 'preferences', 'other'] };

export function sectionOf(item) {
  const t = item.text;
  if (RE.dislikes.test(t)) return 'dislikes';
  if (item.category === 'communication' || RE.how.test(t)) return 'how';
  if (item.category === 'goals' || RE.goals.test(t)) return 'goals';
  if (item.category === 'projects' || RE.now.test(t)) return 'now';
  if (item.category === 'skills' || (item.category !== 'identity' && (RE.tools.test(t) || RE.toolsExact.test(t)))) return 'tools';
  return BY_CATEGORY[item.category] || 'who';
}

/** Can this item ever be in the profile (before any per-AI rule)? */
/** Memory lines some AIs keep in the third person ("The user prefers X") read as first person. */
export function firstPerson(text) {
  let t = String(text).trim();
  const third = (v) => v === 'is' ? "'m" : v === 'has' ? ' have' : v === 'does' ? ' do' : v === 'was' ? ' was'
    : ' ' + (/(?:ss|sh|ch|x|o)es$/.test(v) ? v.slice(0, -2) : /[^aeiou]ies$/.test(v) ? v.slice(0, -3) + 'y' : v.replace(/s$/, ''));
  t = t.replace(/^(?:the )?user's\b/i, 'My');
  t = t.replace(/^(?:the )?user (is|has|does|was|[a-z]+s)\b/i, (_, v) => 'I' + third(v.toLowerCase()));
  t = t.replace(/^(?:the )?user (?=(?:also |often |usually |really |never |always )?[a-z])/i, 'I ');
  t = t.replace(/^(?:该)?用户(?!名|协议|数据|界面|体验|量|群)/, '我');
  return t;
}

const WORD_STOP = new Set('i im am a an the and or to of in on for with my me is are was at by it this that called just very also really so over than some more most much like'.split(' '));
const words = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').split(' ')
  .flatMap((w) => /[\u4e00-\u9fff]/.test(w) ? [...w].slice(0, -1).map((c, k) => c + w[k + 1]) : [w.replace(/(?:ing|es|s)$/, '')])
  .filter((w) => w.length > 1 && !WORD_STOP.has(w)));

/** Two lines say much the same thing (word overlap). */
export function nearDuplicate(a, b, threshold = 0.5) {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return false;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  if (both / (x.size + y.size - both) >= threshold) return true;
  // One line is mostly inside the other ("I prefer TypeScript over JavaScript" vs "I prefer TypeScript and small PRs").
  const small = Math.min(x.size, y.size);
  return small >= 3 && both / small >= 0.66;
}

const RELATIVE = /\b(?:last|this|next) (?:week|month|year|summer|winter|spring|autumn|fall)\b|\b(?:yesterday|recently|just now|a few (?:days|weeks|months) ago)\b|上个?月|上周|去年|今年|明年|下个?月|最近|刚刚|前几天/i;

/** Lines like "I moved here last month" get the date they were said, so they stay meaningful later. */
export function dated(text, at) {
  if (!at || !RELATIVE.test(text)) return text;
  const ym = String(at).slice(0, 7);
  return /[\u4e00-\u9fff]/.test(text) ? `${text.replace(/[。.]$/, '')}（${ym} 说的）` : `${text.replace(/\.$/, '')} (said ${ym}).`;
}

/** Drop near-duplicates, keeping the longer (more informative) line. Input order is kept. */
export function dedupeLines(list, textOf = (x) => x.text) {
  const keep = [];
  for (const x of list) {
    const k = keep.findIndex((y) => nearDuplicate(textOf(x), textOf(y)));
    if (k < 0) keep.push(x);
    else if (textOf(x).length > textOf(keep[k]).length) keep[k] = x;
  }
  return keep;
}

export function profileEligible(item) {
  return item.status === 'active' && !item.locked && !item.profileHidden &&
    !PROFILE_EXCLUDED.includes(item.category) &&
    (item.sensitivity === 'public' || item.sensitivity === 'personal');
}

const OPENER = {
  en: "Here is a short profile of me, the person you're talking to. Read it before you answer and use it quietly; no need to repeat it back. If something here conflicts with what I say later, what I say later wins. If you need more context, ask me.",
  zh: '下面是关于我（和你对话的人）的一份简短档案。请先读一遍再回答，自然地用上就好，不必复述。如果和我之后说的有冲突，以我之后说的为准。需要更多背景就直接问我。',
};

export function pickProfileLang(state, items) {
  const ui = state.settings?.uiLang;
  if (ui === 'zh' || ui === 'en') return ui;
  if (!items.length) return 'en';
  return items.filter((i) => i.lang === 'zh').length * 2 >= items.length ? 'zh' : 'en';
}

// Within "who", food and diet lines come before hobbies: they matter more for everyday answers.
const FOOD = /素食|吃素|不吃|不喝|忌口|饮食|过敏|吃辣|vegetarian|vegan|pescatarian|\bdiet\b|\b(?:don't |do not |never )?(?:eat|drink)\b|gluten|lactose|dairy|allerg/i;
const MORE = { en: (n) => `- (+${n} more)\n`, zh: (n) => `- （另有 ${n} 条）\n` };

/** Share `total` lines across sections: each gets up to `per`, and room a short section leaves goes to longer ones. */
function shareBudget(counts, per, total) {
  const alloc = counts.map((n) => Math.min(n, per));
  let left = total - alloc.reduce((a, b) => a + b, 0);
  while (left > 0) {
    let gave = false;
    for (let k = 0; k < counts.length && left > 0; k++) if (alloc[k] < counts[k]) { alloc[k]++; left--; gave = true; }
    if (!gave) break;
  }
  return alloc;
}

/**
 * Build the profile. With clientId, only items that AI is allowed to see are used.
 * Sections share one line budget (perSection × number of sections); a section that still has
 * lines left out ends with "(+N more)", so nothing is dropped silently.
 * @returns {{sections: {key, title, items: {id, text}[], more: number}[], text: string, lang: string, itemIds: string[]}}
 */
export function buildProfile(state, { clientId = null, lang = null, perSection = 6, maxChars = 2200, opener = true } = {}) {
  const rule = clientId ? ruleFor(state.clients[clientId], clientId) : null;
  const items = dedupeLines(state.items
    .filter((i) => profileEligible(i) && (!clientId || allowed(i, clientId, rule)))
    .sort((a, b) => (b.observedAt > a.observedAt ? 1 : -1))); // newest first, near-duplicates merged
  const L = lang || pickProfileLang(state, items);
  const buckets = Object.fromEntries(PROFILE_SECTIONS.map((k) => [k, []]));
  for (const i of items) buckets[sectionOf(i)].push(i);
  for (const k of Object.keys(ORDER_IN)) {
    const o = ORDER_IN[k];
    const rank = (i) => o.indexOf(i.category) * 2 + (i.category === 'preferences' && !FOOD.test(i.text) ? 1 : 0);
    buckets[k].sort((a, b) => rank(a) - rank(b)); // stable: newest first within a rank
  }
  const alloc = shareBudget(PROFILE_SECTIONS.map((k) => buckets[k].length), perSection, perSection * PROFILE_SECTIONS.length);
  const sections = [];
  const itemIds = [];
  let text = `# ${L === 'zh' ? '关于我' : 'About me'}\n${opener ? OPENER[L] + '\n' : ''}`;
  PROFILE_SECTIONS.forEach((key, k) => {
    const all = buckets[key];
    if (!all.length) return;
    const head = `\n## ${SECTION_TITLES[key][L]}\n`;
    let block = '';
    const kept = [];
    for (const i of all.slice(0, alloc[k])) {
      const line = `- ${dated(firstPerson(i.text.replace(/\s+/g, ' ')), i.observedAt)}\n`;
      // Keep room for the "(+N more)" line in case later lines do not fit.
      const reserve = kept.length + 1 < all.length ? MORE[L](all.length).length : 0;
      if (text.length + head.length + block.length + line.length + reserve > maxChars) break;
      block += line;
      kept.push({ id: i.id, text: i.text });
    }
    if (!kept.length) return;
    const more = all.length - kept.length;
    if (more > 0) block += MORE[L](more);
    text += head + block;
    sections.push({ key, title: SECTION_TITLES[key][L], items: kept, more });
    itemIds.push(...kept.map((x) => x.id));
  });
  if (!itemIds.length) text += L === 'zh' ? '\n（还没有内容：先在 MindFerry 里导入聊天记录。）\n' : "\n(Nothing yet: import some chats into MindFerry first.)\n";
  return { sections, text, lang: L, itemIds };
}

export { OPENER as PROFILE_OPENER };

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Hub } from '../src/core/hub.mjs';
import { tmpDir } from './helpers.mjs';

const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-02-01T00:00:00.000Z';

async function filled() {
  const hub = new Hub(tmpDir());
  await hub.submit('chatgpt', [
    'My name is Alex. I am a product designer. I live in Denver. Please keep answers short.',
    "I'm currently building a habit tracker app. I want to run a marathon someday.",
    "I use Figma and Notion every day. I don't like long lists of bullet points.",
    'I take medication for anxiety. My sister is a nurse. My card is 4111 1111 1111 1111.',
  ], { raw: true, now: T1 });
  await hub.sync({ now: T1 });
  return hub;
}

test('profile: six sections from what the user said; private things never go in', async () => {
  const hub = await filled();
  const p = hub.profile(null, { lang: 'en' });
  const keys = p.sections.map((s) => s.key);
  for (const k of ['who', 'how', 'now', 'goals', 'tools', 'dislikes']) assert.ok(keys.includes(k), k + ' in ' + keys);
  assert.match(p.text, /Alex/);
  assert.match(p.text, /marathon/);
  assert.doesNotMatch(p.text, /medication|sister|4111/);
  assert.ok(p.text.length < 2200);
});

test('profile per AI follows its rule; hiding a line removes it only from the profile', async () => {
  const hub = await filled();
  assert.doesNotMatch(hub.profile('codex', { lang: 'en' }).text, /Denver/); // coding agent: no location
  assert.match(hub.profile('claude-desktop', { lang: 'en' }).text, /Denver/);
  const id = hub.read().items.find((i) => /Denver/.test(i.text)).id;
  await hub.setProfileHidden(id, true);
  assert.doesNotMatch(hub.profile(null, { lang: 'en' }).text, /Denver/);
  assert.match(hub.card('claude-desktop').text, /Denver/);
});

test('generator: purpose pre-ticks, sensitive stays unticked with a reason, choices are remembered', async () => {
  const hub = await filled();
  const g = hub.generator('chatgpt', 'work', 'en');
  const med = g.items.find((x) => /medication/.test(x.text));
  assert.equal(med.ticked, false);
  assert.equal(med.reason, 'health');
  assert.ok(!g.items.find((x) => /4111/.test(x.text)) || g.items.find((x) => /•/.test(x.text)).canTick === false);
  const denver = g.items.find((x) => /Denver/.test(x.text));
  assert.equal(denver.ticked, false); // work purpose: no location
  const r = await hub.generate('chatgpt', { purpose: 'work', on: [denver.id], off: [], lang: 'en', copied: true });
  assert.match(r.text, /Denver/);
  assert.doesNotMatch(r.text, /medication|4111/);
  assert.ok(r.chars <= 1500);
  const again = hub.generator('chatgpt', null, 'en');
  assert.equal(again.purpose, 'work');
  assert.equal(again.items.find((x) => x.id === denver.id).ticked, true);
  assert.equal(hub.accessLog({ client: 'chatgpt' })[0].action, 'card copied');
  // a fact learned later is marked new
  await hub.submit('gemini-web', ['I live in Boulder now.'], { raw: true, now: T2 });
  await hub.sync({ now: T2 });
  assert.ok(hub.generator('chatgpt', null, 'en').items.some((x) => x.isNew));
});

test('generator condenses to fit a short field', async () => {
  const hub = await filled();
  const lines = Array.from({ length: 60 }, (_, k) => `I am working on project${k} with tool${k}a, tool${k}b and tool${k}c for client${k} in sector${k}.`);
  await hub.submit('chatgpt', lines, { now: T2 });
  await hub.sync({ now: T2 });
  const g = hub.generator('chatgpt', 'all', 'en');
  assert.ok(g.chars <= 1500);
  assert.equal(g.condensed, true);
});

test('undo sync puts facts back and lets the same chat be imported again', async () => {
  const hub = await filled();
  const before = hub.status().items;
  await hub.submit('grok-web', ['I love jazz. I enjoy chess.'], { raw: true, now: T2 });
  const s = await hub.sync({ now: T2 });
  assert.equal(s.canUndo, true);
  assert.ok(hub.status().items > before);
  const u = await hub.undoSync();
  assert.equal(u.removed, 2);
  assert.equal(hub.status().items, before);
  assert.match(hub.card('claude-desktop').text, /Denver/);
  const again = await hub.submit('grok-web', ['I love jazz. I enjoy chess.'], { raw: true, now: T2 });
  assert.equal(again.accepted, 2);
  await assert.rejects(hub.undoSync().then(() => hub.undoSync()), (e) => e.code === 'NOTHING_TO_UNDO');
});

test('deleted facts can be restored; wipe keeps a copy that can be brought back', async () => {
  const hub = await filled();
  const id = hub.read().items[0].id;
  await hub.updateItem(id, { delete: true });
  assert.equal(hub.trash()[0].id, id);
  await hub.restoreItem(id);
  assert.ok(hub.read().items.some((i) => i.id === id));
  const n = hub.status().items;
  const w = await hub.wipe();
  assert.equal(w.recoverable, true);
  assert.equal(hub.status().items, 0);
  await hub.restoreDeleted();
  assert.equal(hub.status().items, n);
  await hub.wipe({ keepCopy: false });
  assert.equal(hub.deletedCopies().length, 0);
});

test('browse and catalog only show what the AI may see', async () => {
  const hub = await filled();
  const cat = hub.catalog('codex');
  assert.ok(cat.length > 0);
  assert.ok(!cat.some((c) => ['health', 'location', 'others', 'ids'].includes(c.category)));
  const all = await hub.browse('codex', 'all');
  assert.ok(!all.some((x) => /Denver|medication/.test(x.text)));
  const exp = hub.exportAll();
  assert.ok(exp.facts.length && exp.conversations.length === 0);
  assert.ok(existsSync(hub.dir));
});

test('profile reads naturally: first person, no near-duplicates, follow-ups keep their context', async () => {
  const { firstPerson, nearDuplicate } = await import('../src/core/profile.mjs');
  const { extractStatements } = await import('../src/core/extract.mjs');
  assert.equal(firstPerson('The user prefers TypeScript over JavaScript.'), 'I prefer TypeScript over JavaScript.');
  assert.equal(firstPerson('The user is a nurse.'), "I'm a nurse.");
  assert.equal(firstPerson("User's dog is called Mo."), 'My dog is called Mo.');
  assert.equal(firstPerson('The user watches films on Fridays.'), 'I watch films on Fridays.');
  assert.equal(firstPerson('用户喜欢简短的回答。'), '我喜欢简短的回答。');
  assert.equal(firstPerson('I like tea.'), 'I like tea.');
  assert.ok(nearDuplicate('Working on Pebble, an open-source notes app (React + SQLite).', "I'm building an open-source notes app called Pebble."));
  assert.ok(!nearDuplicate('I prefer folk music.', "I'm vegetarian."));
  const s = extractStatements("I'm learning Spanish for a trip to Mexico in June. I practice every morning.");
  assert.equal(s.length, 1);
  assert.match(s[0].text, /Spanish.*practice every morning/);
  assert.equal(extractStatements('I practice every morning.').length, 1, 'alone it is still kept');
});

test('relative times get a date; mostly-contained lines count as duplicates', async () => {
  const { dated, nearDuplicate } = await import('../src/core/profile.mjs');
  assert.equal(dated('I moved to Denver last month.', '2026-11-20T00:00:00Z'), 'I moved to Denver last month (said 2026-11).');
  assert.equal(dated('我上个月搬到了上海。', '2026-11-20T00:00:00Z'), '我上个月搬到了上海（2026-11 说的）');
  assert.equal(dated('I live in Denver.', '2026-11-20T00:00:00Z'), 'I live in Denver.');
  assert.ok(nearDuplicate('I prefer TypeScript over JavaScript.', 'I prefer TypeScript and small, well-tested pull requests.'));
  assert.ok(!nearDuplicate("I'm vegetarian.", "I'm good at TypeScript and React."));
});

test('profile: sections share one budget, food comes before hobbies, left-out lines are counted', async () => {
  const { buildProfile } = await import('../src/core/profile.mjs');
  const mk = (k, text, category, sensitivity = 'public') => ({ id: 'i' + k, text, category, sensitivity, status: 'active', observedAt: `2026-01-${String(10 + (k % 20)).padStart(2, '0')}T00:00:00Z`, lang: 'en' });
  const hobbies = ['I play chess with neighbours.', 'Jazz records fill my shelves.', 'Hiking trails near lakes relax me.', 'Pottery classes happen weekly.', 'Sailing small dinghies is fun.',
    'Origami cranes decorate desks.', 'Karaoke nights with cousins.', 'Birdwatching at dawn.', 'Climbing indoor walls.', 'Knitting scarves for winter.'];
  const items = [
    mk(0, 'My name is Robin.', 'identity', 'personal'),
    ...hobbies.map((h, k) => mk(k + 1, h, 'preferences')),
    mk(20, "I'm vegetarian.", 'preferences'),
  ];
  const p = buildProfile({ items, clients: {}, settings: {} }, { lang: 'en' });
  const who = p.sections.find((s) => s.key === 'who');
  assert.equal(who.items.length, items.length, 'short sections lend their room to "who"');
  assert.equal(who.items[0].text, 'My name is Robin.');
  assert.equal(who.items[1].text, "I'm vegetarian.");
  const tight = buildProfile({ items, clients: {}, settings: {} }, { lang: 'en', maxChars: 600 });
  const w2 = tight.sections.find((s) => s.key === 'who');
  assert.ok(w2.more > 0);
  assert.match(tight.text, new RegExp(`\\(\\+${w2.more} more\\)`));
  assert.ok(tight.text.length <= 600);
  const zh = buildProfile({ items, clients: {}, settings: {} }, { lang: 'zh', maxChars: 400 });
  assert.match(zh.text, /（另有 \d+ 条）/);
  const capped = buildProfile({ items, clients: {}, settings: {} }, { lang: 'en', perSection: 1 });
  assert.match(capped.text, /\(\+\d+ more\)/); // 6 lines shared, the rest counted
});

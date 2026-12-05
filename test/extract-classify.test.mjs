import test from 'node:test';
import assert from 'node:assert/strict';
import { extractStatements, slotOf } from '../src/core/extract.mjs';
import { classify } from '../src/core/classify.mjs';

const cls = (t) => { const c = classify(t); return [c.category, c.sensitivity]; };

test('extract: keeps self statements, drops questions and small talk', () => {
  const st = extractStatements('你好！我叫林小雨。今天天气怎么样？我住在杭州。帮我写个排序函数。我喜欢喝咖啡。假如我是一只猫，我喜欢鱼。');
  assert.deepEqual(st.map((s) => s.text), ['我叫林小雨。', '我住在杭州。', '我喜欢喝咖啡。']);
  assert.equal(st[0].slot, 'identity.name');
  assert.equal(st[0].value, '林小雨');
  assert.equal(st[1].slot, 'location.home');
  assert.equal(st[1].value, '杭州');
});

test('extract: english slots', () => {
  assert.deepEqual(slotOf('I live in Lisbon now.'), { slot: 'location.home', value: 'Lisbon' });
  assert.deepEqual(slotOf("I'm a senior backend engineer."), { slot: 'work.role', value: 'senior backend engineer' });
  assert.deepEqual(slotOf('My name is Sam Rivera.'), { slot: 'identity.name', value: 'Sam Rivera' });
  assert.deepEqual(slotOf("I don't like cilantro."), { slot: 'pref:cilantro', value: 'dislike' });
  assert.deepEqual(slotOf('I like cilantro.'), { slot: 'pref:cilantro', value: 'like' });
  assert.deepEqual(slotOf('Please reply in English.'), { slot: 'communication.language', value: 'en' });
});

test('extract: english questions are not facts', () => {
  assert.equal(extractStatements('Can I use my laptop for this? What is my best option?').length, 0);
});

test('classify: categories and default sensitivity', () => {
  assert.deepEqual(cls('我住在杭州。'), ['location', 'personal']);
  assert.deepEqual(cls('我是一名前端工程师。'), ['work', 'personal']);
  assert.deepEqual(cls('我喜欢简洁的回答。'), ['communication', 'public']);
  assert.deepEqual(cls('我对花生过敏。'), ['health', 'sensitive']);
  assert.deepEqual(cls('我的月薪是两万。'), ['finance', 'sensitive']);
  assert.deepEqual(cls('我老婆是医生。'), ['others', 'sensitive']);
  assert.deepEqual(cls('I take medication for anxiety.'), ['health', 'sensitive']);
  assert.deepEqual(cls('My mortgage is huge.'), ['finance', 'sensitive']);
  assert.deepEqual(cls('I mostly write TypeScript.'), ['skills', 'public']);
  assert.deepEqual(cls('我的猫很胖。'), ['other', 'uncertain']);
});

test('classify: id numbers are secret and masked', () => {
  const c = classify('我的身份证号是110101199003071234'); // privacy-scan:allow
  assert.equal(c.category, 'ids');
  assert.equal(c.sensitivity, 'secret');
  assert.ok(!c.text.includes('1101011990')); // privacy-scan:allow
});

test('classify: contact details are sensitive', () => {
  assert.equal(classify('My email is sam@example.com').sensitivity, 'sensitive');
});

test('classify: hints can raise but never lower sensitivity', () => {
  assert.equal(classify('我对花生过敏。', { sensitivity: 'public' }).sensitivity, 'sensitive');
  assert.equal(classify('I like jazz.', { sensitivity: 'sensitive' }).sensitivity, 'sensitive');
  assert.equal(classify('Something vague', { category: 'projects' }).category, 'projects');
});

test('extract: English "… and I …" becomes two facts', () => {
  const out = extractStatements('I teach high-school chemistry in Leeds and I prefer short answers.').map((x) => x.text);
  assert.deepEqual(out, ['I teach high-school chemistry in Leeds', 'I prefer short answers.']);
});

test('extract: English requests are cut off, answer-style wishes kept', () => {
  const x = (t) => extractStatements(t).map((s) => s.text);
  assert.deepEqual(x("I'm allergic to peanuts, suggest some snacks. I love strong coffee."), ["I'm allergic to peanuts", 'I love strong coffee.']);
  assert.deepEqual(x("Hi, I'm Alex Moreno, a frontend engineer. Can you write me a quicksort?"), ["I'm Alex Moreno, a frontend engineer."]);
  assert.ok(x('Please keep answers short.').length === 1);
  assert.deepEqual(x('I just started learning guitar, I practice three times a week.'), ['I just started learning guitar; I practice three times a week.']);
  assert.equal(classify('I practice three times a week.').category, 'preferences');
});

test('extract: Chinese clauses with the subject left out become their own facts', () => {
  const out = extractStatements('我今年六十岁，退休前是语文老师，住在成都。我每天早上打太极拳。');
  assert.deepEqual(out.map((x) => x.text), ['我今年六十岁', '我退休前是语文老师', '我住在成都。', '我每天早上打太极拳。']);
  assert.equal(out[2].slot, 'location.home');
});

test('grandchildren and other family are kept as private "others" facts', async () => {
  const { extractStatements } = await import('../src/core/extract.mjs');
  const { classify } = await import('../src/core/classify.mjs');
  for (const s of ['我孙子在上小学。', '我外孙女今年五岁', 'My grandson is in first grade.']) {
    const r = extractStatements(s);
    assert.equal(r.length, 1, s);
    const c = classify(r[0].text);
    assert.equal(c.category, 'others');
    assert.equal(c.sensitivity, 'sensitive');
  }
});

test('text the user asks to translate or proofread is not about them', () => {
  assert.equal(extractStatements('帮我翻译：我是学生。').length, 0);
  assert.equal(extractStatements('Translate this into French: I am a doctor.').length, 0);
  assert.ok(extractStatements('I work as a translator.').length > 0);
  assert.ok(extractStatements('我是一名翻译。').length > 0);
});

test('drinking, addiction and gambling are health, never public', () => {
  for (const t of ['I struggle with drinking too much on weekends.', "I'm three years sober.", 'I used to gamble a lot.', '我在戒酒。', '我有赌瘾。']) {
    const c = classify(t);
    assert.equal(c.category, 'health', t);
    assert.notEqual(c.sensitivity, 'public', t);
  }
  assert.notEqual(classify('I drink a lot of coffee.').category, 'health');
});

test('passing states are not facts; "not X anymore" replaces "X"; city stops before "last month"', () => {
  for (const t of ["I'm tired.", "I'm going to bed", "I'm sorry, I meant the other file.", "I'm pretty sure it's the hoisting.", '我好累。', '我去睡了'])
    assert.equal(extractStatements(t).length, 0, t);
  assert.ok(extractStatements("I'm trying to learn Rust.").length > 0);
  assert.deepEqual(slotOf("I'm vegetarian."), { slot: 'is:vegetarian', value: 'yes' });
  assert.deepEqual(slotOf("I'm not vegetarian anymore."), { slot: 'is:vegetarian', value: 'no' });
  assert.deepEqual(slotOf('我不再吃素了。'), { slot: 'is:吃素', value: 'no' });
  assert.equal(slotOf('I moved to Denver last month.').value, 'Denver');
});

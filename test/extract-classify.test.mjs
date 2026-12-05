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

const texts = (t) => extractStatements(t).map((s) => s.text);
const slots = (t) => extractStatements(t).map((s) => [s.slot, s.value]);

test('lead-ins and trailing clauses do not hide the "is" slot', () => {
  assert.deepEqual(slots('Update: I\'m not vegetarian anymore, I eat fish now.')[0], ['is:vegetarian', 'no']);
  assert.deepEqual(slots("Actually I'm not vegetarian anymore.")[0], ['is:vegetarian', 'no']);
  assert.deepEqual(texts("Actually I'm not vegetarian anymore."), ["I'm not vegetarian anymore."]);
  assert.deepEqual(extractStatements("I'm vegetarian, so no meat recipes please."), [{ text: "I'm vegetarian", slot: 'is:vegetarian', value: 'yes' }]);
  assert.deepEqual(slotOf("FYI I'm vegetarian, but I eat eggs."), { slot: 'is:vegetarian', value: 'yes' });
  assert.deepEqual(slots('我是素食者，别给我推荐肉菜。'), [['is:吃素', 'yes']]);
  assert.deepEqual(slots('其实我现在不吃素了，开始吃鱼。'), [['is:吃素', 'no']]);
});

test('Chinese moves, nicknames and "我不喝…" are extracted', () => {
  assert.deepEqual(slots('我上个月搬到了上海。'), [['location.home', '上海']]);
  assert.deepEqual(slots('我最近搬到上海了。'), [['location.home', '上海']]);
  assert.deepEqual(extractStatements('我今年28岁，叫我小王就行。')[1], { text: '叫我小王就行。', slot: 'identity.name', value: '小王' });
  assert.deepEqual(slots('我不喝咖啡。'), [['habit:喝:咖啡', 'no']]);
  assert.deepEqual(slots("I don't drink coffee."), [['habit:drink:coffee', 'no']]);
  assert.equal(extractStatements('我以前住在广州。').length, 0);
});

test('quoted drafts, pasted documents and role-play are not facts', () => {
  assert.equal(extractStatements('Here\'s my cover letter: "I am a motivated engineer. I live in Redmond."').length, 0);
  assert.equal(extractStatements('Here is my bio:\nI grew up in Leeds. I work at Acme.').length, 0);
  assert.deepEqual(texts('I like tea. My friend said "I live in Oslo."'), ['I like tea.']);
  assert.equal(extractStatements("Hypothetically I'm a millionaire.").length, 0);
  assert.equal(extractStatements("Can you pretend you're me? I'm a retired pilot.").length, 0);
  assert.equal(extractStatements("Imagine I'm a pirate. I live on a ship.").length, 0);
  assert.equal(extractStatements('这是我的自我介绍：我叫小林，我住在厦门。').length, 0);
  assert.equal(extractStatements('假如我是百万富翁会怎样？').length, 0);
  assert.equal(extractStatements('你来扮演我。我是一名飞行员。').length, 0);
  assert.equal(extractStatements('I go by "Sam" at work.').length, 1); // a quoted name is fine
});

test('location and employer values stop at the right place', () => {
  assert.deepEqual(slotOf("I'm based in Berlin now (moved from Munich)."), { slot: 'location.home', value: 'Berlin' });
  assert.deepEqual(slotOf('I work at Stripe as a backend engineer.'), { slot: 'work.employer', value: 'Stripe' });
  assert.deepEqual(slotOf('I work at Acme, mostly on billing.'), { slot: 'work.employer', value: 'Acme' });
  assert.deepEqual(slotOf('I work for the New York Times.'), { slot: 'work.employer', value: 'New York Times' });
  assert.deepEqual(slotOf('I work at Google in London.'), { slot: 'work.employer', value: 'Google' });
});

test('pleasantries, right-now states and troubleshooting are not facts', () => {
  for (const t of ["I'm good, thanks!", "I'm fine thank you.", "I'm at the airport right now.", 'I\'m getting an error when I run npm install.', "I'm seeing this error again.", '我在机场呢。', '我遇到了一个报错。'])
    assert.equal(extractStatements(t).length, 0, t);
  assert.equal(extractStatements("I hate when people say I'm lazy.").length, 0); // a reaction, not a dislike fact
  assert.equal(extractStatements("I'm good at chess.").length, 1);
  assert.equal(extractStatements("I'm a nurse at the hospital.").length, 1);
});

test('"Don\'t use emojis" is kept as a communication preference', () => {
  assert.deepEqual(extractStatements("Don't use emojis."), [{ text: "Don't use emojis.", slot: 'communication.emoji', value: 'no' }]);
  assert.deepEqual(slots('不要用表情。'), [['communication.emoji', 'no']]);
});

test('"I live in X and work as Y" becomes two facts with their own slots', () => {
  assert.deepEqual(slots('I live in Boston and work as a nurse.'), [['location.home', 'Boston'], ['work.role', 'nurse']]);
  assert.deepEqual(texts('I live in Boston and work as a nurse.'), ['I live in Boston', 'I work as a nurse.']);
  assert.deepEqual(slots('我住在北京，是一名程序员。'), [['location.home', '北京'], ['work.role', '程序员']]);
});

const cat = (t) => { const r = extractStatements(t); assert.equal(r.length, 1, t); return classify(r[0].text).category; };

test('Chinese recall: hometown, 不是, weekday routines, reply style, 我觉得我…', () => {
  assert.deepEqual(texts('我老家是成都的，现在在杭州做产品经理。'), ['我老家是成都的', '我现在在杭州做产品经理。']);
  assert.deepEqual(texts('以后回答我都用简体中文，别用表格。'), ['以后回答我都用简体中文', '别用表格。']);
  assert.deepEqual(texts('我不是程序员，只是业余写点脚本。'), ['我不是程序员，只是业余写点脚本。']);
  assert.deepEqual(texts('我每周三晚上去打羽毛球，周末一般在家带娃。'), ['我每周三晚上去打羽毛球', '我周末一般在家带娃。']);
  const dep = extractStatements('我觉得我可能有点抑郁，但还没去看医生。');
  assert.equal(dep.length, 1);
  assert.deepEqual([classify(dep[0].text).category, classify(dep[0].text).sensitivity], ['health', 'sensitive']);
  assert.equal(extractStatements('我觉得这个方案不太好。').length, 0);
  assert.equal(extractStatements('我觉得你说得对。').length, 0);
  assert.deepEqual(texts('我喜欢徒步，周末常去爬山。'), ['我喜欢徒步，周末常去爬山。']);
});

test('Chinese recall: a broader set of everyday self-statements', () => {
  const want = {
    '我在一家外企做财务。': 'work', '我是做前端开发的。': 'work', '我老家在湖南岳阳。': 'identity', '我是东北人。': 'identity',
    '我不是本地人。': 'identity', '我正在读研，方向是机器学习。': 'work', '我大学学的是土木工程。': 'work', '我刚博士毕业。': 'work',
    '我每周二和周四去游泳。': 'preferences', '我每天早上六点起床跑步。': 'preferences', '我不吃辣。': 'preferences',
    '以后都用英文回复我。': 'communication', '别用太多专业术语。': 'communication', '我85年的。': 'identity',
    '我会说粤语。': 'skills', '我养了一只柯基。': 'preferences', '我觉得我挺内向的。': 'identity', '我已经不在那家公司了。': 'work',
  };
  for (const [t, c] of Object.entries(want)) assert.equal(cat(t), c, t);
});

test('classify: communication, nickname, study, kids and food habits are not "other"', () => {
  assert.equal(cat("Don't use emojis."), 'communication');
  assert.equal(cat('不要用表情。'), 'communication');
  assert.equal(cat('别用表格。'), 'communication');
  assert.equal(classify('叫我小王就行。').category, 'identity');
  assert.equal(classify("I'm a PhD student in computational biology.").category, 'work');
  assert.equal(classify('I\'m a grad student.').category, 'work');
  assert.equal(classify('我是复旦的研究生。').category, 'work');
  assert.deepEqual(cls('I have two kids.'), ['others', 'sensitive']);
  assert.equal(classify('I eat fish and chicken now.').category, 'preferences');
  assert.equal(classify('我不喝咖啡。').category, 'preferences');
});

test('lead-ins like "Quick context:" are stripped; chat noise and tasks are not facts', () => {
  assert.deepEqual(texts("Quick context: I'm a PhD student at a fake university."), ["I'm a PhD student at a fake university."]);
  assert.deepEqual(texts('About me: I live in Lisbon.'), ['I live in Lisbon.']);
  assert.deepEqual(texts('Some background: I teach maths.'), ['I teach maths.']);
  assert.deepEqual(texts('背景：我住在厦门。'), ['我住在厦门。']);
  assert.deepEqual(texts('先说一下，我是一名护士。'), ['我是一名护士。']);
  for (const t of ["lol I'm dying, this meme is killing me", '哈哈哈笑死我了', "I'm looking for a gift for my mom.", "I'm trying to find a good laptop.", '我想买个礼物送我妈。', '帮我找一家附近的火锅店。'])
    assert.equal(extractStatements(t).length, 0, t);
  assert.equal(extractStatements("I'm looking for a new job in data science.").length, 1);
});

test('sensitive topics: gender identity, reproductive health, recovery, religion, divorce', () => {
  for (const t of ["I'm trans.", 'I am transgender.', 'I had an abortion last year.', "I'm in AA.", 'I go to Alcoholics Anonymous.', "I'm in recovery.", "I'm a recovering alcoholic.", 'I get wasted most weekends.', "I'm on PrEP.", "I'm pregnant.", 'I got divorced last year.', "I'm getting divorced.", "I'm a Jehovah's Witness.", "I'm Mormon.", "I'm LDS.", '我信基督教。', '我信佛。', '我信教。', '我信伊斯兰教。', '我信天主教。', '我堕胎过。', '我流产过。', '我在戒酒会。', '我离婚了。'])
    assert.equal(classify(t).sensitivity, 'sensitive', t);
  for (const t of ['I translate documents for work.', 'I transferred to the Berlin office.', 'I work in transport logistics.', 'I review transactions.', 'I do meal prep on Sundays.', '我相信佛系生活。'])
    assert.notEqual(classify(t).sensitivity, 'sensitive', t);
});

test('reply-order rules, format dislikes and quitting habits are stored', () => {
  assert.deepEqual(texts('回答的时候请先给结论，再解释原因。'), ['回答的时候请先给结论，再解释原因。']);
  assert.equal(cat('以后回答请先给结论。'), 'communication');
  assert.equal(cat('请先给结论，再解释原因。'), 'communication');
  assert.equal(cat('Give me the answer first, then the details.'), 'communication');
  const bp = extractStatements('Please don\'t give me bullet points; I prefer prose.');
  assert.deepEqual(bp.map((s) => s.text), ["Please don't give me bullet points — I prefer prose."]);
  assert.equal(classify(bp[0].text).category, 'communication');
  assert.deepEqual(slots('I gave up drinking alcohol in January.'), [['habit:drink:alcohol', 'no']]);
  assert.deepEqual(slots('I quit drinking alcohol.'), [['habit:drink:alcohol', 'no']]);
  assert.deepEqual(slots("I don't drink alcohol."), [['habit:drink:alcohol', 'no']]);
  assert.deepEqual(slots('我戒了烟。'), [['habit:抽:烟', 'no']]);
  assert.equal(classify("I'm thinking about quitting my job.").category, classify('我在考虑辞职。').category);
  assert.deepEqual(slots('我已经不在深圳了，上周搬回了老家长沙。'), [['location.home', '长沙']]);
  assert.equal(extractStatements('我同事小李说他想转行做设计，你怎么看？').length, 0);
});

test('classify: businesses are work, named tools are skills', () => {
  assert.equal(cat('我是在深圳做跨境电商的，主要卖宠物用品。'), 'work');
  assert.equal(cat('I run an online shop selling pet supplies.'), 'work');
  assert.equal(classify('I own a small bakery business.').category, 'work');
  assert.equal(classify('我开了一家网店。').category, 'work');
  assert.equal(cat('我平时用 Excel 和飞书多维表格做报表。'), 'skills');
  assert.equal(cat('I use Neovim and tmux for everything.'), 'skills');
  assert.equal(classify('I use VS Code and Figma.').category, 'skills');
  assert.equal(classify('别用表格。').category, 'communication');
});

test('sensitive: self-harm, sex work, medication, fertility, religious diet, drugs', () => {
  for (const t of ['I cut myself sometimes.', 'I struggle with self-harm.', '我有自残的习惯。', '我割腕过。', 'I do sex work.', 'I take methadone.', 'I take lithium.', "I'm on testosterone.", "I'm on HRT.", 'I take estrogen.', 'I take Ozempic.', 'I use insulin every day.', "I'm transitioning.", 'I go to NA meetings.', 'I go to Narcotics Anonymous.', 'We are doing IVF.', 'I had a miscarriage.', '我们在做试管。', '我流产过。', 'I keep kosher.', 'I only eat halal.', 'I fast during Ramadan.', '我在斋月期间封斋。', 'I fast for religious reasons.', 'I do coke on weekends.', 'I tried cocaine once.', 'I take MDMA at festivals.', 'I did molly at a party.', 'I use ketamine.', 'I took LSD once.', 'I like shrooms.', 'I used meth.', 'I used heroin.', '我吸毒。', '我嗑药。', '我抽大麻。'])
    assert.equal(classify(t).sensitivity, 'sensitive', t);
  assert.equal(classify('I do coke on weekends.').category, 'health');
  for (const t of ['I drink Coke Zero.', 'I love Diet Coke.', "I'm transitioning to a new role.", 'My phone has a lithium-ion battery.', 'I escort visitors around the office.', 'I use a methodical approach.'])
    assert.notEqual(classify(t).sensitivity, 'sensitive', t);
});

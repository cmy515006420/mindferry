// Extract statements *about the user* from free text, plus attribute slots
// used for conflict detection ("newer wins").
import { sentences } from './text.mjs';

// A sentence must match one of these to count as self-disclosure.
const SELF_ZH = /(?<![帮给让替跟对叫请诉和与教问])我(?:现在|目前|一直|也|还|平时|已经|最近|刚|刚刚|上个月|上周|去年|前不久|每天|每周|每晚|周末|经常|常常|很少|从不)?(?:早上|晚上|中午|下午|上午)?(?:开始|在)?(?:搬|不(?:吃|喝|抽|再)|学|练|养|做|写|读|跑|玩|打|退休|准备|打算|计划|吃|喝|住|是|叫|在|住|喜欢|不喜欢|讨厌|习惯|平时|一般|通常|正在|最近在|会|不会|用|今年|有|没有|偏好|更喜欢|希望你|想让你|擅长|熟悉|学过|做过|从事|负责|对.{1,8}过敏)|我(?:的)?(?:老婆|老公|妻子|丈夫|爱人|孩子|儿子|女儿|爸爸|妈妈|父母|朋友|同事|老板|男朋友|女朋友|孙子|孙女|外孙|外孙女|爷爷|奶奶|姥姥|姥爷|外公|外婆|老伴|儿媳|女婿)|我的[\u4e00-\u9fff]{1,4}(?:是|叫|在|有|很|比较)|我的(?:名字|职业|工作|专业|母语|爱好|生日|老婆|妻子|丈夫|老公|孩子|儿子|女儿|父母|手机|电话|邮箱|身份证|护照|工资|收入|公司|团队|项目|城市|家)|^叫我[一-鿿A-Za-z]{1,6}(?:就行|就好|就可以|吧|[，,。.！!]|$)|^(?:请)?(?:不要|别)(?:用|加|使用|放)(?:任何)?(?:表情|emoji)|请(?:用|以).{0,4}(?:中文|英文|英语)|(?:回答|回复).{0,6}(?:简洁|简短|详细)/;
const SELF_EN = /\b(?:my (?:goal|dream|plan) (?:is|for)|i (?:hope|plan|aim|intend|dream) to|i'm (?:planning|hoping|aiming) to|i want to (?:become|be a|learn|run|get (?:a|into|better)|move|start|build|travel|finish|pass|write|launch|retire|save)\b|i am|i'm|i've been|i've|i (?:(?:\w+ly|just|also|really|still|now|currently) )*(?:work|live|like|love|prefer|hate|dislike|usually|always|never|often|use|have|don't|do not|speak|was born|moved|study|studied|drink|eat|run|play|read|write|train|own|code|teach|travel|plan|cook|wake|go|enjoy|grew up|started|learned|practice|switched|joined|quit|got|take|suffer|struggle|feel|believe|support|vote|earn|make|owe|rent|commute|drive|ride|bike|swim|hike|sleep|meditate|volunteer|graduated|majored))\b|\bmy (?:name|job|role|wife|husband|son|daughter|kids?|grandson|granddaughter|grandkids?|grandchildren|partner|mom|dad|mother|father|company|team|project|city|hometown|native|salary|income|phone|email|passport|birthday|hobby|hobbies|favorite|favourite)\b|\bcall me\b|^(?:please )?(?:don't|do not|never) (?:use|add|include|put|give me|write)(?: any| me)? (?:emojis?|emoticons|bullet(?: points|s)?|lists|tables|headers|headings|markdown|jargon|code comments)\b|^no emojis?\b|^(?:please )?(?:always )?give me (?:the )?[\w -]{2,30} first\b|\bi (?:(?:\w+ly|just|also|finally) )*(?:gave up|stopped|cut out|quit|kicked) (?:drinking|smoking|eating|alcohol|coffee|caffeine|sugar|meat|vaping|cigarettes)\b|\bplease (?:always )?(?:reply|respond|answer|write|keep (?:your |the |all )?(?:answers|replies|responses)|use (?:simple|plain|british|american)|be (?:brief|concise|direct))\b/i;
const QUESTION = /[?？]\s*$|吗[。！!]?$|^(?:what|how|why|can|could|would|is|are|do|does|did)\b|^(?:怎么|为什么|如何|能不能|可以帮)/i;
// Hypotheticals and role-play are not facts about the user.
const NOT_FACT = /(?:我是|我只是|作为)(?:一个|一款)?(?:AI|人工智能|语言模型|助手|聊天机器人)|\bas an ai\b|\bi(?:'m| am) (?:an? )?(?:ai|language model|assistant|chatbot)\b|假设|假如|如果我是|扮演|举个例子|比如说|例如|写一个.*(?:故事|小说)|\bimagine\b|\bpretend\b|\bsuppose\b|\bif i were\b|\bhypothetical(?:ly)?\b|\bwhat if\b|\bfor example\b|\brole-?play\b|\bwrite a (story|poem)\b|(?:帮我|请|把这段|下面)(?:翻译|润色|改写|校对|改一下)|翻译(?:成|为)?[:：]|\btranslate (?:this|the following|into|to)\b|\bproofread\b|\b(?:rewrite|polish) (?:this|the following)\b/i;

// Slot patterns: [slot, regex, valueGroup | fn]. Order matters (first match wins per slot).
const SLOTS = [
  ['identity.name', /我(?:叫|的名字是|的名字叫)\s*([一-鿿A-Za-z·]{1,12})/],
  ['identity.name', /^叫我\s*([一-鿿A-Za-z·]{1,6}?)(?:就行|就好|就可以|吧|[，,。.！!]|$)/],
  ['identity.name', /\b(?:my name is|call me)\s+([A-Z][\w'-]{1,20}(?: [A-Z][\w'-]{1,20})?)/i],
  ['identity.age', /我今年\s*(\d{1,3})\s*岁/],
  ['identity.age', /\bi(?:'m| am)\s+(\d{1,3})\s+years? old\b/i],
  ['location.home', /(?:我|^|[，,])(?:现在|目前|已经|最近|刚|刚刚|上个月|上周|去年|前不久)?(?:住在|定居在|生活在|搬到了?|搬去了?|搬回了?(?:老家)?)\s*([一-鿿A-Za-z ]{1,16}?)(?:[，,。.！!；;]|$|，|的|了|工作|住)/],
  ['location.home', /\bi(?: live|(?:'m| am) (?:now )?(?:based|living|located)|(?:'ve| have)? (?:just |recently )?moved) (?:in|to)\s+([A-Z][\w .'-]{1,30}?)(?:[,.;!(]|$| and | with | now| last | this | recently| a few | in \d| since | for | about | from )/i],
  ['work.employer', /我在\s*([一-鿿A-Za-z0-9 ]{1,16}?)\s*(?:工作|上班|任职)/],
  ['work.employer', /\bi work (?:at|for)\s+([A-Za-z0-9][\w&.'-]*(?: [\w&.'-]+){0,3}?)(?=\s+(?:as|on|in|at|since|for|and|but|with|now|remotely|from)\b|\s*[,.;!(]|\s*$)/i],
  ['work.role', /我(?:是一名|是一位|是个|是一个|的职业是|的工作是|从事)\s*([一-鿿A-Za-z ]{0,12}?(?:工程师|设计师|经理|程序员|开发者|研究员|老师|教师|医生|律师|会计|学生|作家|分析师|顾问|创始人|主管|编辑|记者|产品|运营|销售|工作))/],
  ['work.role', /\bi(?:'m| am) an? ((?:senior |junior |lead |staff |principal )?[\w -]{0,20}?(?:engineer|developer|designer|manager|researcher|teacher|student|writer|analyst|consultant|founder|scientist|lawyer|doctor|nurse|editor|journalist|marketer|accountant|architect))\b/i],
  ['work.role', /\bi work as an? ([\w -]{2,40}?)(?:[,.;!]|$| at | for )/i],
  ['communication.language', /请(?:用|以)\s*(中文|英文|英语|简体中文|繁体中文)/, (m) => (/英/.test(m[1]) ? 'en' : 'zh')],
  ['communication.language', /\b(?:reply|respond|answer|write)(?: to me)? in (english|chinese|mandarin)\b/i, (m) => (/english/i.test(m[1]) ? 'en' : 'zh')],
  ['communication.length', /(?:回答|回复).{0,6}(简洁|简短|详细)/, (m) => (/详细/.test(m[1]) ? 'detailed' : 'concise')],
  ['communication.length', /\b(?:be|keep (?:it|answers|replies)) (concise|brief|short|detailed)\b/i, (m) => (/detailed/i.test(m[1]) ? 'detailed' : 'concise')],
  ['communication.emoji', /^(?:please )?(?:don't|do not|never) (?:use|add|include|put)(?: any)? (?:emojis?|emoticons)\b|^no emojis?\b/i, () => 'no'],
  ['communication.emoji', /^(?:请)?(?:不要|别)(?:用|加|使用|放)(?:任何)?(?:表情|emoji)/i, () => 'no'],
  // "I'm vegetarian" / "I'm not vegetarian anymore": the newer one replaces the older.
  ['is', /^i(?:'m| am)\s+(not\s+|no longer\s+)?(?:an?\s+)?([a-z][a-z-]{2,20}(?:\s(?!any ?more\b)[a-z][a-z-]{2,20})?)(?:\s+any ?more)?\s*[.!]?$/i, (m) => ({ slot: 'is:' + m[2].toLowerCase(), value: m[1] ? 'no' : 'yes' })],
  ['is', /^我(?:已经|现在|目前)?(不再是|不是|不再|不|是)?(素食者?|吃素|单身|学生|上班族|自由职业者?|全职妈妈|全职爸爸)(?:了)?[。.!！]?$/, (m) => ({ slot: 'is:' + (/^素食/.test(m[2]) ? '吃素' : m[2].replace(/者$/, '')), value: /不/.test(m[1] || '') ? 'no' : 'yes' })],
  // "I don't drink coffee" / "我不喝咖啡": a habit, so a later "I drink coffee again" replaces it.
  ['habit', /^i (don't |do not |no longer |never )?(drink|eat|smoke)\s+([a-z][a-z -]{1,20}?)(?:\s+(?:any ?more|again|now|every \w+|daily))?\s*[,.;!]?$/i, (m) => ({ slot: `habit:${m[2].toLowerCase()}:${m[3].toLowerCase()}`, value: m[1] ? 'no' : 'yes' })],
  ['habit', /^i (?:(?:\w+ly|just|also|finally) )*(?:gave up|stopped|quit|kicked|cut out) (drinking|eating|smoking) ([a-z][a-z -]{1,20}?)(?:\s+(?:in|last|this|a|since|for|about|when)\b.*)?\s*[,.;!]?$/i, (m) => ({ slot: `habit:${m[1].slice(0, -3).replace(/k$/, 'k').replace(/smok$/, 'smoke').replace(/^eat$/, 'eat')}:${m[2].toLowerCase()}`, value: 'no' })],
  ['habit', /^我(?:已经|去年|今年|上个月|最近)?(?:戒了|戒掉了?)([一-鿿]{1,4}?)(?:了)?[，,。.！!]?$/, (m) => ({ slot: `habit:${/烟/.test(m[1]) ? '抽' : /酒|咖啡|茶|奶|可乐|饮料/.test(m[1]) ? '喝' : '吃'}:${m[1]}`, value: 'no' })],
  ['habit', /^我(?:现在|已经|平时|从来)?(不再|不|没|从不)?(喝|吃|抽)([一-鿿]{1,6}?)(?:了)?[。.!！]?$/, (m) => ({ slot: `habit:${m[2]}:${m[3]}`, value: m[1] ? 'no' : 'yes' })],
];

// Preferences: slot keyed by the object so "like X" vs "dislike X" conflict.
const PREF_ZH = /我(不喜欢|讨厌|喜欢|更喜欢|最喜欢|爱)\s*([一-鿿A-Za-z0-9 ]{1,12}?)(?:[，,。.！!；;]|$|和|，)/;
const PREF_EN = /\bi (don't like|do not like|dislike|hate|like|love|prefer|enjoy)\s+([\w -]{2,30}?)(?:[,.;!]|$| and | but | because )/i;

function cleanVal(v) {
  return String(v).trim().replace(/^(?:a|an|the)\s+/i, '').replace(/[。.,，！!；;]+$/, '').trim();
}

// Conversational lead-ins that carry no meaning: "Update: I'm …", "Actually I'm …", "其实我…".
const LEAD_IN = /^(?:(?:update|correction|edit|note|fyi|btw|by the way|actually|just so you know|just fyi|for the record|oh|well|ok(?:ay)?|so|also|anyway|heads up|(?:some |quick |a bit of |for )?(?:context|background)|about me)\b[:,!.—-]?\s*)+|^(?:(?:更新一下|更新|其实|对了|顺便说一下|顺便说|另外|说一下|先说一下|补充一下|纠正一下|背景|关于我|先介绍一下|简单介绍一下)[：:，,]?\s*)+|^现在[，,]?\s*(?=我)/i;
export function stripLeadIn(s) {
  return String(s).trim().replace(LEAD_IN, '').replace(/^[a-z]/, (c) => (c === 'i' ? 'I' : c));
}
// The bare claim without what follows it: "I'm vegetarian, so no meat please" → "I'm vegetarian".
const TRAILING = /\s*(?:[,，;；(（]|\s(?:so|but|because|since|which|though)\s|所以|但是?|不过|因为).*$/i;

/** Extract attribute slot for a single statement, or null. */
export function slotOf(sentence) {
  const core = stripLeadIn(sentence);
  const bare = core.replace(TRAILING, '');
  for (const [slot, re, fn] of SLOTS) {
    const m = (slot === 'is' ? bare : core).match(re);
    if (m) {
      const value = fn ? fn(m) : cleanVal(m[1]);
      if (value && typeof value === 'object') return value;
      if (value) return { slot, value: slot === 'identity.age' ? value : value };
    }
  }
  let m = core.match(PREF_ZH);
  if (m) {
    const neg = /不喜欢|讨厌/.test(m[1]);
    return { slot: 'pref:' + cleanVal(m[2]).toLowerCase(), value: neg ? 'dislike' : 'like' };
  }
  m = core.match(PREF_EN);
  if (m) {
    const neg = /don't|do not|dislike|hate/i.test(m[1]);
    return { slot: 'pref:' + cleanVal(m[2]).toLowerCase(), value: neg ? 'dislike' : 'like' };
  }
  return null;
}

// Passing states and chat filler ("I'm tired", "I'm sorry", "I'm pretty sure it's…") are not facts.
const TRANSIENT = /^(?:i(?:'m| am) (?:so |really |very |just |a bit |kind of |pretty )?(?:tired|sleepy|exhausted|sorry|confused|back|here|done|ready|bored|hungry|busy today|going to (?:bed|sleep)|off to|about to|heading|sure|not sure|pretty sure|fine|ok(?:ay)?|good now|glad|excited|curious|wondering|stuck|lost)\b|i (?:meant|mean|guess|forgot|just realized|think|thought|was wondering)\b|我(?:好|很|有点|太)?(?:累|困|饿|无聊|烦)了?[。.!！]?$|我(?:去|要去)睡(?:觉)?了|我(?:刚才|刚刚)(?:说错|打错|搞错)|我(?:觉得|认为)(?!我)|我猜|我想问)/i;

// Pleasantries, where-am-I-right-now and troubleshooting reports are not lasting facts.
const SMALL_TALK = /^i(?:'m| am) (?:doing )?(?:good|fine|ok(?:ay)?|great|well|alright|all right|not bad)(?:\s*[,.!-]*\s*(?:thanks|thank you|thx|ty)\b.*)?[.!]*$/i;
const RIGHT_NOW = /^i(?:'m| am) (?:currently |just |now )?(?:at|in) (?:the|a|my|work|home)\b.*\b(?:right now|at the moment|today|tonight)\b|^i(?:'m| am) (?:currently |just )?at (?:the|work|home)\b|^我(?:现在|正在)?在(?:机场|车站|路上|地铁上|公司|外面)(?:呢|了)?[。.!！]?$/i;
const TROUBLESHOOT = /\b(?:getting|got|seeing|having|hitting|hit|receiving) (?:an?|this|the|some|that|weird|strange) (?:\w+ ){0,3}(?:error|exception|warning|crash|bug|issue|problem)s?\b|\bthis error\b|\berror when\b|\b(?:keeps?|kept) (?:crashing|failing|freezing)\b|我(?:这边|这里)?(?:遇到|碰到|出现)了?(?:一个)?(?:报错|错误|问题)|报错了/i;

// Tasks ("I'm looking for a gift") and reactions to other people ("I hate when people say…").
const TASK = /^i(?:'m| am) (?:currently |just )?(?:looking|searching|shopping|hunting) for (?!(?:a |an )?(?:new )?(?:job|work|role|position|apartment|flat|house|place to live|co-?founder)\b)|\btrying to (?:find|pick|choose|buy|decide)\b|^i (?:need|want) to (?:buy|find|order|book|pick)\b|^我(?:想|要|打算)?(?:买|挑|找|订)(?:个|一个|一份|件)?[一-鿿]{0,6}(?:送|给)|^我(?:在|正在)(?:找|挑)(?:个|一个|一份)?(?:礼物|餐厅|饭店|酒店)/i;
const REACTION = /^i (?:hate|love|like|can't stand|cannot stand) (?:it )?when\b|^我(?:的)?(?:同事|朋友|同学|室友|老板|领导|邻居|亲戚)[一-鿿A-Za-z]{0,4}说(?:他|她|他们)/i;
// More Chinese self-disclosure shapes: hometown, "not X", weekly routines, birth year, studies, reply style.
const SELF_ZH2 = /^我(?:的)?老家|^我(?:觉得|认为|感觉)(?:我|自己)|^我是[一-鿿]{1,4}人[。.!！]?$|^我(?:现在|已经|目前|其实)?不(?:是|在|再)|^我(?:每(?:周|星期|个?月)[一二三四五六日天末]?(?:[和、跟到至][一二三四五六日天末])?|每天|每晚|周末|平时)[^，,。？?]{0,10}?(?:去|打|练|跑|游|上|学|做|看|玩|起床|健身|骑|写|带|陪)|^我(?:是)?(?:19|20)?\d{2}年(?:的|生的|出生)|^我(?:刚|已经|去年|今年)?(?:大学|本科|硕士|博士|研究生)?毕业|^我(?:大学|本科|研究生|硕士|博士)(?:学的|读的|专业|是)|^(?:以后|今后|之后)?(?:请)?(?:回答|回复)(?:我)?(?:的时候|时|问题)?.{0,6}(?:用|别|不要|简|详|先)|^(?:以后|今后)?(?:请)?(?:都)?先(?:给|说|讲|列)(?:出)?(?:结论|答案|重点|要点)|^我(?:已经|去年|今年|上个月|最近)?(?:戒了|戒掉了?)|^(?:以后|今后|之后)(?:都|请)?(?:用|别|不要|少).{0,8}(?:中文|英文|英语|回复|回答|表格|表情|术语|列表|markdown)|^(?:请)?(?:别|不要|少)用.{0,6}(?:表格|表情|emoji|术语|列表|markdown|英文|代码块)/i;
// Laughing and chat noise.
const NOISE = /\b(?:lol|lmao|rofl)\b|\bi'm dying\b|\bkilling me\b|笑死|哈哈哈/i;

export function isSelfStatement(s) {
  const t = stripLeadIn(s);
  if (QUESTION.test(s) || NOT_FACT.test(s) || NOISE.test(s) || TRANSIENT.test(t) || SMALL_TALK.test(t) || RIGHT_NOW.test(t) || TROUBLESHOOT.test(t) || TASK.test(t) || REACTION.test(t)) return false;
  return SELF_ZH.test(t) || SELF_ZH2.test(t) || SELF_EN.test(t);
}

/**
 * Extract self-statements from a chunk of user-authored text.
 * @returns {{text: string, slot: string|null, value: string|null}[]}
 */
// Clauses that are requests to the AI, not facts.
const REQUEST = /[\s,]please[.!]*$|^(?:别|不要|帮我|帮忙|请帮|推荐|给我|写|能不能|可以|你能|告诉我|看看|顺便|另外|谢谢|please|can you|could you|help|write|recommend|suggest|give me|show me|any\b|find|explain|make|tell me|thanks)/i;

// A Chinese clause with the subject left out ("住在成都", "在上海工作", "退休前是老师").
const IMPLICIT_ZH = /^(?:现在|目前|平时|也|还|已经|退休前|以前)?(?:住在|定居|生活在|搬到|在[一-鿿]{1,8}(?:工作|上班|上学|读书|做|当)|做|当|是|喜欢|擅长|每天|每周|周末)/;

/** Split a sentence into fact-sized pieces: each self-statement clause plus its descriptive follow-ups. */
function clauses(sentence) {
  const parts = sentence.split(/(?<=[，,；;])\s*|\s+(?=and (?:I|I'm|I've)\b)/).filter((p) => p.trim());
  if (parts.length < 2) return [sentence];
  const out = [];
  let cur = null;
  for (const p of parts) {
    if (isSelfStatement(p.replace(/[，,；;]$/, ''))) {
      if (cur) out.push(cur);
      cur = p;
    } else if (cur && /^我(?:很|也|最|特别|超)?(?:喜欢|爱|热爱)/.test(cur) && /^(?:周末|每天|每周|平时|经常|常常)/.test(p)) {
      // "我喜欢徒步，周末常去爬山": how often is part of the hobby, not a separate fact.
      cur += p;
    } else if (cur && IMPLICIT_ZH.test(p) && isSelfStatement('我' + p.replace(/[，,；;]$/, ''))) {
      // "我今年六十岁，退休前是老师，住在成都" → each clause is its own fact, subject restored.
      out.push(cur);
      cur = '我' + p;
    } else if (cur && !REQUEST.test(p.trim().replace(/^(?:but|and|so|但是?|不过|所以|然后)\s*/i, '')) && !QUESTION.test(p.trim())) {
      cur += (/^[A-Za-z0-9]/.test(p) ? ' ' : '') + p;
    } else {
      if (cur) out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out.map((c) => c.replace(/[，,；;]\s*$/, '').trim());
}

// Text the user pastes for someone else (a cover letter, an essay, a bio) or asks the AI to act out.
const PASTED_DOC = /\b(?:here(?:'s| is| are)|this is|below is|attached is|check|review|read|look at|proofread|edit|improve|fix) (?:my|the|a) (?:\w+ ){0,2}(?:cover letter|essay|bio|biography|draft|resume|résumé|cv|personal statement|statement of purpose|speech|story|post|email|letter|profile|intro(?:duction)?|application|paragraph|text)\b[^:\n]{0,40}[:：]|(?:这是|下面是|以下是|帮我看看|帮我改改?)(?:我的)?(?:求职信|简历|自我介绍|文章|草稿|作文|个人陈述|演讲稿|邮件|帖子|这段话)[^：:\n]{0,20}[：:]/i;
const ROLE_PLAY = /\bpretend (?:you(?:'re| are)|to be) me\b|\b(?:act|play|speak|respond|write) as (?:if you were )?me\b|\bimagine (?:i(?:'m| am)|you(?:'re| are) me)\b|\brole-?play\b|扮演我|假装(?:你是|成)我|你(?:来)?当我/i;
// Quoted passages that contain first-person text are someone else's words or a draft, not facts.
const QUOTED = /"[^"\n]*"|“[^”]*”|「[^」]*」|『[^』]*』/g;

/** Compound "I live in X and work as Y" → two statements, so each keeps its own slot. */
function splitCompound(c) {
  const parts = c.split(/\s+and\s+(?=(?:also\s+|now\s+|currently\s+)?(?:work|live|study|teach)\b)/i);
  return parts.map((p, i) => (i ? 'I ' + p : p).trim());
}

export function extractStatements(text) {
  let src = String(text);
  if (ROLE_PLAY.test(src)) return [];
  const doc = src.search(PASTED_DOC);
  if (doc >= 0) src = src.slice(0, doc);
  src = src.replace(/(\b(?:don't|do not|never|no)\b[^.;!?\n]{2,60});\s*(?=I (?:prefer|'d rather|would rather|like)\b)/gi, '$1 — ');
  src = src.replace(QUOTED, (q) => (/\b(?:I|I'm|I've|my|me)\b|我/i.test(q) ? ' ' : q));
  const out = [];
  for (const s of sentences(src)) {
    if (NOT_FACT.test(s) || NOISE.test(s) || (QUESTION.test(s) && !/[，,；;]/.test(s))) continue;
    for (const raw of clauses(s)) {
      for (const c of splitCompound(stripLeadIn(raw.replace(/^and\s+/i, '')))) {
        if (!isSelfStatement(c)) continue;
        // "I practice every morning" means nothing on its own: attach it to the statement before.
        const prev = out[out.length - 1];
        if (prev && FOLLOW_UP.test(c)) {
          prev.text = `${prev.text.replace(/[.。!！]$/, '')}${/[\u4e00-\u9fff]/.test(c) ? '，' : '; '}${c.replace(/^I /, 'I ')}`;
          continue;
        }
        const sv = slotOf(c);
        out.push({ text: c, slot: sv?.slot ?? null, value: sv?.value ?? null });
      }
    }
  }
  return out;
}

// A short follow-up whose object is only implied by the sentence before it.
const FOLLOW_UP = /^(?:I (?:practi[cs]e|train|study|play|do (?:it|that|this)|go|work on it|use it|love it|enjoy it)(?: (?:it|that|them))?(?:\s+(?:every|each|once|twice|three|four|five|\d+|daily|weekly|most|on|at|in|before|after|almost|usually|a lot|regularly|whenever)\b[^,;.!?]*)?|我(?:每天|每周|一周|经常|平时)?(?:都|会)?(?:练|练习|学|去|用它|玩)(?:[一两三四五六七八九十\d]+次)?)[.。!！]?$/i;

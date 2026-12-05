// Category + sensitivity classifier (rule-based, zh + en). No network, no model.
import { maskSecrets, findContacts } from './text.mjs';

export const SENSITIVITY = ['public', 'personal', 'sensitive', 'secret', 'uncertain'];
// Rank used for "most sensitive wins". uncertain ranks between sensitive and secret.
export const SENS_RANK = { public: 0, personal: 1, sensitive: 2, uncertain: 2.5, secret: 3 };

export const CATEGORIES = [
  'identity', 'work', 'skills', 'projects', 'goals', 'preferences', 'communication',
  'location', 'contact', 'health', 'finance', 'ids', 'others', 'other',
];

export const CATEGORY_DEFAULT_SENS = {
  identity: 'personal', work: 'personal', skills: 'public', projects: 'personal', goals: 'personal',
  preferences: 'public', communication: 'public', location: 'personal',
  contact: 'sensitive', health: 'sensitive', finance: 'sensitive', ids: 'secret',
  others: 'sensitive', other: 'uncertain',
};

// Order = tie-break priority (sensitive first).
const KEYWORDS = [
  ['ids', /身份证|护照|驾照|驾驶证|社保号|医保卡号|签证号|\bpassport\b|\bssn\b|social security|driver'?s licen[cs]e|national id/i],
  ['health', /病|医院|医生说|看医生|吃药|药物|抑郁|焦虑|过敏|怀孕|孕|血压|血糖|糖尿病|手术|诊断|体检|心理咨询|失眠|癌|残疾|therap(y|ist)|diagnos|allerg|medication|prescri|pregnan|depress|anxiety|diabet|surgery|hospital|blood pressure|adhd|insomnia|cancer|disabilit|mental health|酗酒|喝太多|戒酒|戒烟|戒毒|上瘾|成瘾|赌博|赌瘾|吸毒|自残|轻生|进食障碍|暴食|厌食|\bdrink(?:ing)? too much|\bdrunk\b|\balcohol|\bsober\b|\bsobriety|\brehab\b|\baddict|\bgambl|\bweed\b|\bcannabis|\bsmok(?:e|ing) (?:too much|a pack)|\bquit (?:drinking|smoking)|\bself[- ]harm|\bsuicid|\beating disorder|\bbinge|\brelapse|\bhangover|\bhung ?over|prozac|zoloft|lexapro|xanax|adderall|ritalin|\bssris?\b|antidepress|\bmeds\b|\bpills?\b|counsell?or|counsell?ing|psychiatr|psycholog|\bhiv\b|\bstd\b|\bsti\b|chemo|\bpanic attack|bipolar|ptsd|\bocd\b|\bautis|抗抑郁|安眠药|宿醉|心理医生|心理治疗|精神科|艾滋|HIV|化疗|惊恐|双相|强迫症|自闭/i],
  ['finance', /工资|薪水|收入|存款|贷款|房贷|车贷|负债|欠款|股票|基金|理财|投资|年薪|月薪|信用卡|银行卡|银行账户|资产|税|salary|income|\bdebt|\bloan|mortgage|savings|invest|bank account|credit card|net worth|\btax(es)?\b|\bpaycheck/i],
  ['others', /孙子|孙女|外孙|爷爷|奶奶|姥姥|姥爷|外公|外婆|老伴|儿媳|女婿|老婆|妻子|丈夫|老公|爱人|孩子|儿子|女儿|爸爸|妈妈|父亲|母亲|父母|哥哥|姐姐|弟弟|妹妹|朋友|同事|老板|上司|男朋友|女朋友|对象|室友|\bmy (wife|husband|son|daughter|kids?|children|mom|mum|dad|mother|father|parents?|brother|sister|friends?|boss|colleagues?|coworkers?|girlfriend|boyfriend|partner|roommate|grandson|granddaughter|grandkids?|grandchildren|grandma|grandpa|grandmother|grandfather)\b/i],
  ['contact', /手机号|电话号|微信号|邮箱是|住址|家庭地址|门牌|\bphone number|\bemail (address )?is|home address|\bmy address/i],
  ['identity', /我叫|名字|姓名|我今年|\d+\s*岁|生日|出生|母语|国籍|性别|\bmy name\b|call me|years old|\bborn\b|birthday|native (language|speaker)|nationality/i],
  ['location', /我住在|住在|定居|搬到|搬去|我在[一-鿿]{1,6}(市|省|区|生活)|所在城市|时区|\blive in\b|\bbased in\b|moved to|time ?zone|\bliving in\b/i],
  ['work', /工作|上班|公司|职业|职位|岗位|工程师|设计师|产品经理|程序员|开发者|研究员|老师|教师|律师|会计|创业|实习|团队|\bjob\b|\bwork(ing)? (at|for|as)\b|company|engineer|developer|designer|product manager|researcher|teacher|lawyer|startup|founder|career|my role|intern/i],
  ['goals', /目标|梦想|打算|计划(?!生育)|希望将来|想成为|以后想|总有一天|准备考|\bmy (?:goal|dream|plan) (?:is|for)|\bi (?:hope|plan|aim|intend|dream) to|\bi'm (?:planning|hoping|aiming) to|\bi want to (?:become|be a|learn|run|get|move|start|build|travel|finish|pass|write|launch|retire|save)|\bsomeday\b|\bone day\b|\beventually\b/i],
  ['projects', /项目|在做|正在开发|正在写|在搭|副业|开源|side project|working on|\bbuilding\b|my project|open[- ]source/i],
  ['skills', /擅长|熟悉|精通|会用|学过|在学|开始学|掌握|雅思|托福|考研|考试|备考|证书|IELTS|TOEFL|exam|certificat|python|javascript|typescript|rust|golang|\bjava\b|swift|kotlin|sql|react|\bskilled\b|proficient|fluent|experience (with|in)|learning|good at/i],
  ['communication', /回答|回复|简洁|详细|啰嗦|语气|用中文|用英文|直接说|别客套|\breply\b|\brespond\b|answers?\b|\btone\b|concise|verbose|bullet points|be direct|in english|in chinese/i],
  ['preferences', /喜欢|不喜欢|讨厌|偏好|习惯|爱好|最爱|口味|\bprefer|\blike\b|\blove\b|\bhate\b|favou?rite|hobby|hobbies|enjoy|usually|vegetarian|vegan|素食|吃素|不吃肉|周末|每周|每天|平时|练习|健身|跑步|游泳|徒步|爬山|骑行|吉他|钢琴|画画|摄影|看书|阅读|on weekends|every (day|week|morning)|\bpractice\b|times a (day|week|month)|\bplay(s|ing)? (the )?(guitar|piano|violin|tennis|football|soccer|basketball|chess|games)|\b(running|cycling|hiking|swimming|reading|photography)\b|\bblog/i],
];

/**
 * Classify one statement.
 * @param {string} text
 * @param {{category?: string, sensitivity?: string}} [hint] e.g. from an AI's memory_push.
 *   Hints may raise sensitivity but never lower it below what the rules detect.
 * @returns {{text, category, sensitivity, confidence, secrets}}
 */
// Topics that are nobody else's business by default, whatever category they land in: religion,
// politics, sexuality, criminal record, immigration status. They become "sensitive", so the
// default rule never shares them.
const SENSITIVE_TOPICS = /宗教|信仰|信教|基督徒|穆斯林|佛教徒|教会|清真|党员|政治立场|投票给|左派|右派|同性恋|双性恋|跨性别|性取向|出柜|LGBT|坐过牢|被捕|犯罪记录|缓刑|前科|签证|绿卡|移民身份|难民|黑户|\b(?:religio|christian\b|muslim\b|jewish\b|hindu\b|buddhist\b|atheist\b|church\b|mosque\b|synagogue\b|pray(?:er|ing)?\b)|\b(?:democrat|republican|liberal|conservative|socialist|communist)s?\b|\bvot(?:e|ed|ing) (?:for|against)\b|\b(?:gay|lesbian|bisexual|queer|transgender|trans woman|trans man|non-?binary|came out|coming out|sexual orientation)\b|\b(?:arrested|convicted|felony|probation|parole|criminal record|jail|prison|dui|dwi)\b|\b(?:visa|green card|undocumented|asylum|refugee|immigration status|deport)/i;

export function classify(text, hint = {}) {
  const masked = maskSecrets(text);
  const contacts = findContacts(masked.text);
  const hits = KEYWORDS.filter(([, re]) => re.test(masked.text)).map(([c]) => c);
  if (contacts.length && !hits.includes('contact')) hits.push('contact');
  if (masked.secrets.length && !hits.includes('ids')) hits.unshift('ids');

  let category = 'other';
  let sensitivity = 'uncertain';
  let confidence = 0.3;
  if (hits.length) {
    // Most sensitive category wins; ties keep keyword priority order.
    category = hits.reduce((best, c) =>
      SENS_RANK[CATEGORY_DEFAULT_SENS[c]] > SENS_RANK[CATEGORY_DEFAULT_SENS[best]] ? c : best);
    sensitivity = CATEGORY_DEFAULT_SENS[category];
    confidence = hits.length === 1 ? 0.8 : 0.7;
  }
  if (hint.category && CATEGORIES.includes(hint.category) && category === 'other') {
    category = hint.category;
    sensitivity = CATEGORY_DEFAULT_SENS[category];
    confidence = 0.6;
  }
  if (hint.sensitivity && SENSITIVITY.includes(hint.sensitivity) && SENS_RANK[hint.sensitivity] > SENS_RANK[sensitivity]) {
    sensitivity = hint.sensitivity;
  }
  if (SENSITIVE_TOPICS.test(masked.text) && sensitivity !== 'sensitive') { sensitivity = 'sensitive'; confidence = Math.min(confidence, 0.7); }
  if (masked.secrets.length) sensitivity = 'secret';
  return { text: masked.text, category, sensitivity, confidence, secrets: masked.secrets };
}

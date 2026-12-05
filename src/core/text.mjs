// Text utilities: normalization, fingerprints, sentence splitting, secret masking.
import { createHash } from 'node:crypto';

export function normalize(s) {
  return String(s)
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

export function fingerprint(s) {
  return createHash('sha256').update(normalize(s)).digest('hex').slice(0, 20);
}

export function hash(s) {
  return createHash('sha256').update(String(s)).digest('hex').slice(0, 20);
}

export function newId(prefix = 'm') {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function detectLang(s) {
  const cjk = (s.match(/[一-鿿]/g) || []).length;
  const latin = (s.match(/[A-Za-z]/g) || []).length;
  return cjk * 2 >= latin ? 'zh' : 'en';
}

// Split into sentences, keeping CJK and Latin punctuation; drops code blocks.
export function sentences(text) {
  const noCode = String(text).replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');
  return noCode
    .split(/(?<=[。！？!?；;\n])|(?<=\.)\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 3 && s.length <= 240);
}

// ---- Secret detection & masking ------------------------------------------
function luhn(d) {
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    s += n;
  }
  return s % 10 === 0;
}

const SECRET_RULES = [
  { kind: 'cn-id', re: /(?<![\dA-Za-z])\d{17}[\dXx](?![\dA-Za-z])/g },
  { kind: 'card', re: /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g, ok: (m) => luhn(m.replace(/\D/g, '')) },
  { kind: 'ssn', re: /(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)/g },
  { kind: 'passport', re: /(?<=(?:passport|护照)[^A-Za-z0-9]{0,12})[A-Z]{1,2}\d{6,9}/gi },
  { kind: 'api-key', re: /\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[abprs]-[A-Za-z0-9-]{10,})/g },
  { kind: 'password', re: /(?<=(?:password|passwd|密码|口令)\s*(?:is|是|为|:|：|=)\s*)\S{4,}/gi },
];

const CONTACT_RULES = [
  { kind: 'phone', re: /(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)|(?<!\d)\+?\d{1,3}[- (]{0,2}\d{3}[- )]{1,2}\d{3}[- ]\d{4}(?!\d)/g },
  { kind: 'email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
];

/** Mask secrets. Returns { text, secrets: [kinds] }. Original values are never kept. */
export function maskSecrets(text) {
  const secrets = [];
  let out = String(text);
  for (const { kind, re, ok } of SECRET_RULES) {
    out = out.replace(re, (m) => {
      if (ok && !ok(m)) return m;
      secrets.push(kind);
      const tail = m.replace(/[^A-Za-z0-9]/g, '').slice(-2);
      return `[${kind}:••••${kind === 'password' || kind === 'api-key' ? '' : tail}]`;
    });
  }
  return { text: out, secrets };
}

export function findContacts(text) {
  const found = [];
  for (const { kind, re } of CONTACT_RULES) if (String(text).match(re)) found.push(kind);
  return found;
}

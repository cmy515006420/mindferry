#!/usr/bin/env node
// Pre-push privacy & secret scanner. Scans every file git would push
// (tracked + staged) and the author emails of unpushed commits.
// Exit code 1 on any finding. Zero dependencies.
//
// Local-only extra words: put them in `.private-denylist` (gitignored), one per line.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });

// Files allowed to contain pattern-looking *fake* values (tests, scanner itself).
const ALLOW_FILES = [/^scripts\/privacy-scan\.mjs$/];
// Inline escape hatch for made-up sample values: put `privacy-scan:allow` on the line.
const ALLOW_MARK = 'privacy-scan:allow';

const PATTERNS = [
  ['email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => !/@(users\.noreply\.github\.com|example\.(com|org|net)|anthropic\.com)$/i.test(m)],
  ['cn-mobile', /(?<!\d)1[3-9]\d{9}(?!\d)/g],
  ['cn-id', /(?<![\dA-Za-z])\d{17}[\dXx](?![\dA-Za-z])/g],
  ['card-number', /(?<!\d)(?:\d[ -]?){15,18}\d(?!\d)/g, luhnOk],
  ['home-path', /\/(?:Users|home)\/[A-Za-z0-9._-]+/g, (m) => !/\/(Users|home)\/(you|me|user|alice|bob|example|USER|runner)$/i.test(m)],
  ['aws-key', /AKIA[0-9A-Z]{16}/g],
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['github-token', /gh[pousr]_[A-Za-z0-9]{30,}/g],
  ['openai-key', /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/g],
  ['anthropic-key', /sk-ant-[A-Za-z0-9_-]{20,}/g],
  ['google-key', /AIza[0-9A-Za-z_-]{35}/g],
  ['slack-token', /xox[abprs]-[A-Za-z0-9-]{10,}/g],
  ['generic-secret', /(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*['"][^'"\s]{12,}['"]/gi],
];

// Published test card numbers (payment providers' docs) are fine in test fixtures.
const TEST_CARDS = new Set(['4111111111111111', '4242424242424242', '5555555555554444', '378282246310005', '4000056655665556']);

function luhnOk(m) {
  const d = m.replace(/\D/g, '');
  if (TEST_CARDS.has(d)) return false;
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    s += n;
  }
  return s % 10 === 0;
}

// Exact made-up values that may appear in samples/tests (committed, reviewed).
const allowValues = existsSync('.privacy-allow')
  ? readFileSync('.privacy-allow', 'utf8').split('\n').map((s) => s.replace(/#.*/, '').trim()).filter(Boolean)
  : [];

const deny = existsSync('.private-denylist')
  ? readFileSync('.private-denylist', 'utf8').split('\n').map((s) => s.trim()).filter(Boolean)
  : [];
// Latin words match as whole words (so a short name doesn't hit "compare"); CJK words match anywhere.
const denyRe = deny.map((w) => new RegExp(/^[\w.-]+$/.test(w) ? `\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b` : w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
const hitDeny = (text) => denyRe.some((re) => re.test(text));

const files = [...new Set(git('ls-files', '-c', '--others', '--exclude-standard').split('\n').filter(Boolean))];
const findings = [];

for (const f of files) {
  if (!existsSync(f)) continue;
  let text;
  try { text = readFileSync(f, 'utf8'); } catch { continue; }
  if (text.includes('\u0000')) continue; // binary
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    {
      if (hitDeny(line)) findings.push([f, i + 1, 'denylist', '***']);
    }
    if (line.includes(ALLOW_MARK) || ALLOW_FILES.some((r) => r.test(f))) return;
    for (const [name, re, ok] of PATTERNS) {
      for (const m of line.matchAll(re)) {
        if (allowValues.includes(m[0].trim())) continue;
        if (!ok || ok(m[0])) findings.push([f, i + 1, name, m[0].slice(0, 6) + '…']);
      }
    }
  });
  if (hitDeny(f)) findings.push([f, 0, 'denylist-in-path', '***']);
}

// --history: also scan every line ever added in any commit (needed before going public).
const HISTORY = process.argv.includes('--history');
if (HISTORY) {
  const log = execFileSync('git', ['log', '--all', '-p', '--no-color', '--format=@@commit %h'], { encoding: 'utf8', maxBuffer: 1 << 30 });
  let commit = '', file = '';
  for (const line of log.split('\n')) {
    if (line.startsWith('@@commit ')) { commit = line.slice(9); continue; }
    if (line.startsWith('+++ b/')) { file = line.slice(6); continue; }
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    const body = line.slice(1);
    const where = `${commit}:${file}`;
    if (hitDeny(body)) findings.push([where, 0, 'history-denylist', '***']);
    if (body.includes(ALLOW_MARK) || ALLOW_FILES.some((r) => r.test(file))) continue;
    for (const [name, re, ok] of PATTERNS) {
      for (const m of body.matchAll(re)) {
        if (allowValues.includes(m[0].trim())) continue;
        if (!ok || ok(m[0])) findings.push([where, 0, 'history-' + name, m[0].slice(0, 6) + '…']);
      }
    }
  }
}

// Author / committer emails: unpushed commits, or every commit with --history.
let range = [];
try {
  range = (HISTORY ? git('log', '--all', '--format=%ae%n%ce') : git('log', '--branches', '--not', '--remotes', '--format=%ae%n%ce')).split('\n').filter(Boolean);
} catch {}
for (const e of new Set(range)) {
  if (!/@users\.noreply\.github\.com$/.test(e) && e !== 'noreply@anthropic.com') findings.push(['<commit>', 0, 'author-email', e.replace(/^(.).*@/, '$1***@')]);
}

if (findings.length) {
  console.error(`privacy-scan: ${findings.length} finding(s) — push blocked`);
  for (const [f, l, k, s] of findings) console.error(`  ${f}:${l}  [${k}]  ${s}`);
  process.exit(1);
}
console.log(`privacy-scan: OK (${files.length} files${HISTORY ? ' + full history' : ''}, ${deny.length} local denylist words)`);

import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../src/core/hub.mjs';
import { importFile, parseGeneric, parseCsv } from '../src/importers/index.mjs';
import { tmpDir } from './helpers.mjs';

test('generic JSON: unknown shapes (is_user flags, speaker/body, Q&A pairs) are understood', () => {
  const a = parseGeneric({ chats: [{ id: 'x1', title: 'Trip', turns: [{ is_user: true, body: 'I live in Porto.' }, { is_user: false, body: 'Nice city!' }] }] }, 'other');
  assert.equal(a.messages.length, 2);
  assert.equal(a.messages[0].role, 'user');
  assert.equal(a.messages[0].conv, 'x1');
  assert.equal(a.messages[0].title, 'Trip');
  const b = parseGeneric([{ question: 'I am a nurse. Any tips for night shifts?', answer: 'Sure…' }], null);
  assert.deepEqual(b.messages.map((m) => m.role), ['user', 'assistant']);
  const c = parseGeneric({ log: [{ speaker: 'Human', msg: 'I prefer short answers.' }, { speaker: 'system', msg: 'ignore' }] }, null);
  assert.equal(c.messages.length, 1);
});

test('CSV: speaker/text columns and prompt/response columns', () => {
  const a = parseCsv('Time,Role,Content\n2026-01-02,User,"I live in Oslo, Norway."\n2026-01-02,Assistant,Cool\n', 'kimi');
  assert.equal(a.messages.length, 2);
  assert.equal(a.messages[0].text, 'I live in Oslo, Norway.');
  const b = parseCsv('prompt,response\n"I am learning Rust","Great"\n', null);
  assert.equal(b.messages[0].role, 'user');
});

test('a CSV / JSONL file from an AI MindFerry has no importer for still imports (pick the source)', async () => {
  const hub = new Hub(tmpDir());
  const r = await importFile(hub, { name: 'export.csv', buffer: Buffer.from('role,text\nuser,I am a pharmacist in Lyon.\nassistant,ok\n') }, { client: 'other-mcp', sync: true });
  assert.equal(r.imported['other-mcp'].new, 1);
  const j = await importFile(hub, { name: 'chats.jsonl', buffer: Buffer.from('{"role":"user","content":"I play the cello."}\n{"role":"assistant","content":"Nice"}\n') }, { client: 'kimi', sync: true });
  assert.equal(j.imported.kimi.new, 1);
  await assert.rejects(importFile(hub, { name: 'x.csv', buffer: Buffer.from('role,text\nuser,I love tea.\n') }), (e) => e.code === 'FILE_UNRECOGNIZED');
});

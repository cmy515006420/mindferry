import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/core/store.mjs';
import { maskSecrets, fingerprint, sentences } from '../src/core/text.mjs';
import { tmpDir } from './helpers.mjs';

test('store: concurrent updates are serialized by the lock', async () => {
  const dir = tmpDir();
  const a = new Store(dir), b = new Store(dir);
  await Promise.all(Array.from({ length: 40 }, (_, i) =>
    (i % 2 ? a : b).update((s) => { s.items.push({ i }); })));
  assert.equal(new Store(dir).read().items.length, 40);
});

test('store: empty store reads with defaults', () => {
  const s = new Store(tmpDir()).read();
  assert.deepEqual(s.items, []);
  assert.equal(s.version, 1);
});

test('text: secrets are masked and never kept', () => {
  // made-up numbers, privacy-scan:allow
  const { text, secrets } = maskSecrets('我的身份证号是110101199003071234，卡号4111 1111 1111 1111，key sk-ant-abcdefghijklmnopqrstu'); // privacy-scan:allow
  assert.ok(!text.includes('110101199003071234')); // privacy-scan:allow
  assert.ok(!text.includes('4111 1111'));
  assert.ok(!text.includes('abcdefghijklmnop'));
  assert.deepEqual(secrets.sort(), ['api-key', 'card', 'cn-id']);
});

test('text: fingerprint ignores punctuation/case/space', () => {
  assert.equal(fingerprint('I live in Paris.'), fingerprint('i live in  paris'));
});

test('text: sentence split works for zh and en', () => {
  assert.deepEqual(sentences('我叫小林。我住在杭州！How are you? I like tea.'), ['我叫小林。', '我住在杭州！', 'How are you?', 'I like tea.']);
});

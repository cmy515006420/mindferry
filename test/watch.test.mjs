import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, utimesSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Hub } from '../src/core/hub.mjs';
import { DownloadWatcher } from '../src/watch.mjs';
import { tmpDir } from './helpers.mjs';

test('download watcher: off by default; imports only new export-looking files, once', async () => {
  const hub = new Hub(tmpDir());
  const dl = tmpDir();
  const w = new DownloadWatcher(hub);
  const old = Date.now() / 1000 - 60;
  writeFileSync(join(dl, 'conversations.json'), JSON.stringify([{ title: 't', mapping: { a: { message: { author: { role: 'user' }, content: { parts: ['I am a chef in Rome.'] }, create_time: 1 } } } }]));
  utimesSync(join(dl, 'conversations.json'), old, old);
  assert.deepEqual(await w.scan(), []); // off
  await hub.updateSettings({ watchDownloads: true, watchDir: dl });
  await hub.store.update((st) => { st.settings.watchSince = new Date(Date.now() - 30000).toISOString(); });
  assert.deepEqual(await w.scan(), []); // file existed before turning on
  writeFileSync(join(dl, 'holiday-photo.json'), '{"x":1}');
  writeFileSync(join(dl, 'chatgpt-export.json'), JSON.stringify([{ title: 't2', mapping: { b: { message: { author: { role: 'user' }, content: { parts: ['I play the violin.'] }, create_time: 2 } } } }]));
  for (const f of ['holiday-photo.json', 'chatgpt-export.json']) { const t = Date.now() / 1000 - 10; utimesSync(join(dl, f), t, t); }
  const r = await w.scan();
  assert.equal(r.length, 1);
  assert.equal(r[0].name, 'chatgpt-export.json');
  assert.equal(hub.status().items, 1);
  assert.deepEqual(await w.scan(), []); // once
});

#!/usr/bin/env node
// mindferry — sync what your AIs know about you. Run with no arguments to open the app.
const major = Number(process.versions.node.split('.')[0]);
if (major < 22) {
  const zh = /^zh/i.test(process.env.LANG || '');
  console.error(zh
    ? `需要 Node.js 22 或更新版本，你现在是 ${process.version}。下一步：到 https://nodejs.org 下载安装「LTS」版本，再重新运行。`
    : `MindFerry needs Node.js 22 or newer; you have ${process.version}. Next step: install the "LTS" version from https://nodejs.org and run it again.`);
  process.exit(1);
}

const { resolve, join, basename } = await import('node:path');
const { mkdtempSync, readFileSync } = await import('node:fs');
const { tmpdir } = await import('node:os');
// Accept both "--data dir" and "--data=dir".
const args = process.argv.slice(2).flatMap((a) => (/^--[a-z-]+=/.test(a) ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a]));
// "mindferry items | head" closes the pipe early; that is not an error.
process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; });
const KNOWN_FLAGS = new Set(['--port', '--data', '--lang', '--client', '--q', '--source', '--hours', '--no-open', '--yes', '--json', '--help', '--version', '--for-good']);
const unknownFlag = args.find((a) => a.startsWith('--') && a !== '--' && !KNOWN_FLAGS.has(a));
if (unknownFlag) {
  const zh = /^zh/i.test(process.env.LANG || '') || args.includes('zh');
  console.error(zh ? `不认识的选项：${unknownFlag}。运行 mindferry help 查看全部选项。` : `Unknown option: ${unknownFlag}. Run mindferry help to see all options.`);
  process.exit(2);
}
const flag = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : undefined; };
const has = (name) => args.includes('--' + name);
const BOOL = new Set(['--no-open', '--yes', '--json', '--help', '--version', '--for-good']);
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) { if (!BOOL.has(args[i])) i++; continue; }
  positional.push(args[i]);
}
let [cmd, ...rest] = positional;
if (!cmd) cmd = has('help') || has('version') ? (has('version') ? 'version' : 'help') : 'start';

if (flag('data')) process.env.MINDFERRY_DATA_DIR = resolve(flag('data'));
if (cmd === 'demo') {
  process.env.MINDFERRY_DATA_DIR = mkdtempSync(join(tmpdir(), 'mindferry-demo-'));
}

const { Hub } = await import('../src/core/hub.mjs');
const { CLIENTS, CLIENT_IDS } = await import('../src/core/clients.mjs');
const { toFriendly, SYSTEM_LANG } = await import('../src/core/errors.mjs');
const { VERSION } = await import('../src/version.mjs');
// Language: --lang, else the language last chosen in the window, else the system's.
let storedLang = null;
// Only read a store that already exists: "mindferry --help" must not create a data folder.
try {
  const { defaultDataDir } = await import('../src/core/store.mjs');
  const { existsSync } = await import('node:fs');
  if (existsSync(join(defaultDataDir(), 'store.json'))) storedLang = new Hub().read().settings?.uiLang || null;
} catch {}
const lang = flag('lang') === 'en' || flag('lang') === 'zh' ? flag('lang') : storedLang || SYSTEM_LANG;
const t = (z, e) => (lang === 'zh' ? z : e);

const HELP = `MindFerry ${VERSION} — ${t('同步一次，各聊各的，过段时间再同步', 'sync once, chat separately, sync again later')}

  mindferry                      ${t('打开 MindFerry（浏览器里的本地界面）', 'open MindFerry (a local page in your browser)')}
  mindferry start --port 7799    ${t('换一个端口打开（7788 被占用时）', 'open on another port (if 7788 is taken)')}
  mindferry demo                 ${t('用虚构人物的示例数据试玩，不碰你的数据', 'try it with a made-up person — your data is untouched')}
  mindferry import <file>        ${t('导入导出文件或单个对话（.zip .json .html .md .txt）', 'import an export or a single chat (.zip .json .html .md .txt)')}
  mindferry import -  --client chatgpt   ${t('从标准输入粘贴一段对话', 'paste a chat from stdin')}
  mindferry sync                 ${t('执行一次同步', 'run one sync')}
  mindferry status               ${t('每个 AI 的上次同步时间和新增条数', 'last sync time and counts per AI')}
  mindferry card <ai>            ${t('打印某个 AI 的上下文卡', "print an AI's context card")}
  mindferry profile [ai]         ${t('打印「关于我」档案（给某个 AI 时按它的权限删减）', 'print the "About me" profile (trimmed to what an AI may see)')}
  mindferry items [--json] [--q 词]  ${t('列出全部信息', 'list all facts')}
  mindferry undo                 ${t('撤回最近一次同步', 'undo the last sync')}
  mindferry forget <id> [--for-good]  ${t('删除一条（进「最近删除」；--for-good 连原句一起彻底删）', 'delete a fact (to "Recently deleted"; --for-good also erases its sentence)')}
  mindferry restore <id>         ${t('从「最近删除」找回', 'bring a fact back from "Recently deleted"')}
  mindferry lock|unlock <id>     ${t('永不分享 / 恢复分享', 'never share / share again')}
  mindferry pause|resume <ai>    ${t('暂停或恢复给某个 AI', 'pause or resume an AI')}
  mindferry rule <ai> summary|everything  ${t('设置某个 AI 能看多少', 'set how much an AI may see')}
  mindferry conflicts            ${t('列出有新说法的信息', 'list facts that changed')}
  mindferry export <dir|file.md|file.json>  ${t('导出全部数据（文件夹 = Obsidian/Logseq 笔记库）', 'export everything (a folder = an Obsidian / Logseq vault)')}
  mindferry connect <ai>         ${t('把本地 AI 接到 MindFerry（可撤销）', 'connect a local AI app (reversible)')}
  mindferry disconnect <ai>      ${t('撤销接入', 'undo connect')}
  mindferry mcp --client <ai>    ${t('MCP 服务（由 AI 应用调用）', 'MCP server (started by your AI app)')}

  --port <n>   --no-open   --data <dir>   --lang zh|en

${t('本地 AI', 'Local AIs')}: ${CLIENTS.filter((c) => c.kind === 'mcp').map((c) => c.id).join(', ')}
${t('网页 AI', 'Web AIs')}: ${CLIENTS.filter((c) => c.kind === 'web').map((c) => c.id).join(', ')}
${t('数据目录', 'Data')}: ${process.env.MINDFERRY_DATA_DIR || '~/.mindferry'}
`;

const fmt = (iso) => (iso ? new Date(iso).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US') : t('从未', 'never'));
// Accept "ChatGPT", "claude code", "Claude-Code"…; suggest the closest id on a typo.
const ALIASES = { claude: 'claude-web', 'claude.ai': 'claude-web', gemini: 'gemini-web', grok: 'grok-web', gpt: 'chatgpt', 'claude-cli': 'claude-code', ollama: 'local-llm', 'open-webui': 'local-llm' };
const needClient = (raw, kind) => {
  const pool = CLIENTS.filter((c) => !kind || c.kind === kind).map((c) => c.id);
  const eg = kind === 'web' ? 'chatgpt' : 'codex';
  if (!raw) {
    console.error(t(`请写明是哪个 AI，例如：mindferry ${cmd} ${eg}`, `Say which AI, e.g. mindferry ${cmd} ${eg}`));
    console.error(t('可以用：', 'Choose from: ') + pool.join(', '));
    process.exit(2);
  }
  let id = String(raw).trim().toLowerCase().replace(/[\s_]+/g, '-');
  id = ALIASES[id] || id;
  if (pool.includes(id)) return id;
  const dist = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const tmp = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; } } return d[b.length]; };
  // Prefer ids that share the typed start ("gemni" → gemini-web / gemini-cli), then edit distance.
  const head = id.slice(0, 3);
  const best = pool.map((p) => [p, dist(id, p.slice(0, Math.max(id.length, 3))) - (p.startsWith(head) ? 1 : 0)]).sort((a, b) => a[1] - b[1])[0];
  const why = CLIENT_IDS.includes(id) ? t(`「${raw}」是网页 AI，不能这样接入`, `"${raw}" is a web AI and can't be connected this way`) : t(`不认识「${raw}」`, `Unknown AI "${raw}"`);
  console.error('✗ ' + why + (best && best[1] <= 3 ? t(`。你是不是想写：${best[0]}`, `. Did you mean: ${best[0]}`) : ''));
  console.error(t('可以用：', 'Choose from: ') + pool.join(', '));
  process.exit(2);
};

// Find a fact by its id or the start of it (as printed by `mindferry items`).
const needItem = (raw, pool) => {
  if (!raw) { console.error(t(`请写上信息的编号，先用 mindferry items 查看。`, `Give the fact's id; see them with mindferry items.`)); process.exit(2); }
  const hits = pool.filter((i) => i.id === raw || i.id.startsWith(raw));
  if (hits.length === 1) return hits[0].id;
  console.error(hits.length ? t('有好几条以它开头，多写几个字符。', 'Several facts start with that; type a few more characters.') : t(`找不到「${raw}」。用 mindferry items 查看编号。`, `No fact "${raw}". See ids with mindferry items.`));
  process.exit(2);
};

try {
  const hub = new Hub();
  switch (cmd) {
    case 'help': console.log(HELP); break;
    case 'version': console.log(VERSION); break;
    case 'sync': {
      const r = await hub.sync();
      console.log(t(`同步完成：处理 ${r.processed} 条，新增 ${r.added}，更新 ${r.updated}，冲突 ${r.conflicts}（以新的为准）`,
        `Sync done: processed ${r.processed}, added ${r.added}, updated ${r.updated}, conflicts ${r.conflicts} (newer wins)`));
      for (const [id, c] of Object.entries(r.perClient)) console.log(`  ${id.padEnd(15)} ${t('收到', 'in')} +${c.in}  ${t('待发', 'out')} +${c.out}`);
      break;
    }
    case 'status': {
      const s = hub.status();
      if (has('json')) { console.log(JSON.stringify(s, null, 2)); break; }
      console.log(t(`事实 ${s.items} 条 · 对话消息 ${s.archive.messages} 条 · 待同步 ${s.inbox} · 未确认冲突 ${s.conflicts} · 上次同步 ${fmt(s.lastSyncAt)}`,
        `${s.items} facts · ${s.archive.messages} archived messages · ${s.inbox} waiting for sync · ${s.conflicts} open conflicts · last sync ${fmt(s.lastSyncAt)}`));
      for (const c of s.clients) {
        if (!c.enabled) continue;
        console.log(`  ${c.paused ? '⏸' : '●'} ${c.id.padEnd(15)} ${fmt(c.lastSyncAt).padEnd(24)} ${t('收到', 'in')} +${c.lastIn}  ${t('待发', 'out')} +${c.lastOut}  ${t('权限', 'access')}: ${c.rule.preset}`);
      }
      console.log(t(`数据目录：${s.dataDir}`, `Data: ${s.dataDir}`));
      break;
    }
    case 'card': process.stdout.write(hub.card(needClient(rest[0])).text); break;
    case 'profile': {
      const id = rest[0] ? needClient(rest[0]) : null;
      if (id && hub.read().clients[id]?.paused) { console.log(t(`${id} 已暂停：它现在什么都拿不到（mindferry resume ${id} 恢复）。下面是恢复后它会看到的：\n`, `${id} is paused: it gets nothing right now (mindferry resume ${id}). This is what it will see once resumed:\n`)); }
      process.stdout.write(hub.profile(id, { lang }).text);
      break;
    }
    case 'items': {
      const q = (flag('q') || '').toLowerCase();
      const items = hub.read().items.filter((i) => i.status === 'active' && (!q || i.text.toLowerCase().includes(q)));
      if (has('json')) console.log(JSON.stringify(items, null, 2));
      else for (const i of items) console.log(`${i.id}  ${i.locked ? '🔒 ' : ''}[${i.category}/${i.sensitivity}]  ${i.text}`);
      break;
    }
    case 'undo': {
      const r = await hub.undoSync();
      console.log(t(`已撤回 ${fmt(r.at)} 的同步，移除了 ${r.removed} 条。`, `Undid the sync from ${fmt(r.at)}; removed ${r.removed} fact(s).`));
      for (const f of r.facts || []) console.log('  - ' + f);
      if (r.facts?.length) console.log(t('  它们在「最近删除」里，还能找回。', '  They are in "Recently deleted" and can be brought back.'));
      break;
    }
    case 'forget':
    case 'restore':
    case 'lock':
    case 'unlock': {
      const trashed = hub.trash();
      const active = hub.read().items.filter((i) => i.status === 'active');
      const pool = cmd === 'restore' ? trashed : cmd === 'forget' && has('for-good') ? [...active, ...trashed] : active;
      const id = needItem(rest[0], pool);
      if (cmd === 'forget' && has('for-good')) {
        await hub.forgetForGood(id);
        console.log(t('已彻底删除，原句也从本机聊天存档里抹掉了。', 'Deleted for good; its sentence was erased from the local chat archive too.'));
      } else if (cmd === 'forget') {
        await hub.updateItem(id, { delete: true });
        console.log(t('已删除，在「最近删除」里还能找回：mindferry restore ' + id, 'Deleted. It is in "Recently deleted": mindferry restore ' + id));
      } else if (cmd === 'restore') {
        await hub.restoreItem(id);
        console.log(t('已找回。', 'Restored.'));
      } else {
        await hub.updateItem(id, { locked: cmd === 'lock' });
        console.log(cmd === 'lock' ? t('已锁定：任何 AI 都拿不到这条。', 'Locked: no AI gets this fact.') : t('已恢复分享（按各 AI 的规则）。', 'Shared again (following each AI\'s rule).'));
      }
      break;
    }
    case 'pause':
    case 'resume': {
      const id = needClient(rest[0]);
      await hub.setPaused(id, cmd === 'pause');
      console.log(cmd === 'pause' ? t(`已暂停：${id} 现在什么都拿不到。`, `Paused: ${id} gets nothing now.`) : t(`已恢复：${id}。`, `Resumed: ${id}.`));
      break;
    }
    case 'rule': {
      const id = needClient(rest[0]);
      const preset = String(rest[1] || '').toLowerCase();
      if (!['summary', 'everything'].includes(preset)) {
        console.error(t('写 summary（默认，只给安全的信息）或 everything（全部，含原始对话搜索）。细调请用界面里的「分享规则」。',
          'Use summary (the default: safe facts only) or everything (all, including searching raw chats). For finer control use "Sharing rules" in the app.'));
        process.exit(2);
      }
      const r = await hub.setRule(id, { preset });
      console.log(t(`${id} 现在：${preset}`, `${id} is now: ${preset}`) + (r?.categories ? `  (${r.categories.join(', ')})` : ''));
      break;
    }
    case 'conflicts': {
      const list = hub.read().items.filter((i) => i.status === 'active' && i.conflict && !i.conflict.acknowledged);
      if (has('json')) { console.log(JSON.stringify(list, null, 2)); break; }
      if (!list.length) console.log(t('没有新说法。', 'Nothing changed.'));
      for (const i of list) console.log(`${i.id}  「${i.conflict.previousText}」 → 「${i.text}」`);
      break;
    }
    case 'export': {
      const { toMarkdown, toFolder } = await import('../src/core/export.mjs');
      const { writeFileSync } = await import('node:fs');
      if (!rest[0]) { console.error(t('请写导出到哪里，例如：mindferry export ~/Desktop/mindferry-export', 'Say where, e.g. mindferry export ~/Desktop/mindferry-export')); process.exit(2); }
      const target = resolve(rest[0]);
      const data = hub.exportAll();
      if (/\.json$/i.test(target)) writeFileSync(target, JSON.stringify(data, null, 2));
      else if (/\.md$/i.test(target)) writeFileSync(target, toMarkdown(data, hub.profile(null, { lang }).text));
      else toFolder(data, target, hub.profile(null, { lang }).text);
      console.log(t(`✓ 已导出 ${data.facts.length} 条信息、${data.conversations.length} 条消息到 ${target}`, `✓ Exported ${data.facts.length} facts and ${data.conversations.length} messages to ${target}`));
      break;
    }
    case 'import': {
      const { importFile, importText } = await import('../src/importers/index.mjs');
      if (!rest[0]) { console.error(HELP); process.exit(2); }
      const { statSync, readdirSync } = await import('node:fs');
      const target = rest[0] === '-' ? null : resolve(rest[0]);
      // A folder: import every file in it that looks like a chat export; skip the rest with a note.
      if (target && statSync(target, { throwIfNoEntry: false })?.isDirectory()) {
        const files = readdirSync(target).filter((f) => !f.startsWith('.')).map((f) => join(target, f)).filter((f) => statSync(f).isFile());
        let ok = 0;
        for (const f of files) {
          try {
            const r = await importFile(hub, f, { client: flag('client') });
            ok++;
            for (const [id, v] of Object.entries(r.imported)) console.log(`${basename(f)} → ${id}: ${t(`${v.messages} 条消息，${v.new} 条新信息`, `${v.messages} message(s), ${v.new} new fact(s)`)}`);
          } catch (e) { console.log(t(`跳过 ${basename(f)}：`, `Skipped ${basename(f)}: `) + (e.message?.[lang] || e.message)); }
        }
        if (!ok) { console.error(t('这个文件夹里没有认得的聊天记录。', 'No chat exports were recognised in this folder.')); process.exit(1); }
        const s2 = await hub.sync();
        console.log(t(`已同步：新增 ${s2.added}，更新 ${s2.updated}`, `Synced: ${s2.added} added, ${s2.updated} updated`));
        break;
      }
      const r = rest[0] === '-'
        ? await importText(hub, readFileSync(0, 'utf8'), { client: flag('client'), sync: true })
        : await importFile(hub, target, { client: flag('client'), sync: true });
      for (const [id, v] of Object.entries(r.imported)) {
        console.log(t(`${id}：${v.messages} 条消息，提炼出 ${v.new} 条新信息（重复 ${v.duplicates}）`, `${id}: ${v.messages} message(s), ${v.new} new fact(s) (${v.duplicates} already known)`));
      }
      if (r.sync) console.log(t(`已同步：新增 ${r.sync.added}，更新 ${r.sync.updated}`, `Synced: ${r.sync.added} added, ${r.sync.updated} updated`));
      break;
    }
    case 'connect':
    case 'disconnect': {
      rest[0] = needClient(rest[0], 'mcp');
      const { connect, disconnect } = await import('../src/connect.mjs');
      const r = cmd === 'connect' ? connect(rest[0]) : disconnect(rest[0]);
      await hub.setConnected(rest[0], cmd === 'connect');
      if (cmd === 'connect') {
        console.log(t(`✓ 已接入 ${rest[0]}（${r.how}）`, `✓ Connected ${rest[0]} (${r.how})`));
        if (r.backup) console.log(t(`  原配置已备份：${r.backup}`, `  Previous config backed up: ${r.backup}`));
        if (r.restart) console.log(t('  请重启这个应用，让它加载 MindFerry。', '  Restart that app so it loads MindFerry.'));
        console.log(t(`  撤销：${r.undo}`, `  Undo: ${r.undo}`));
      } else {
        console.log(t(`✓ 已断开 ${rest[0]}`, `✓ Disconnected ${rest[0]}`));
      }
      break;
    }
    case 'mcp': {
      const { runMcp } = await import('../src/mcp/server.mjs');
      if (!flag('client')) {
        console.error(t('请用 --client 写明是哪个 AI 在连接，例如：mindferry mcp --client codex', 'Say which AI is connecting with --client, e.g. mindferry mcp --client codex'));
        process.exit(2);
      }
      await runMcp(hub, needClient(flag('client')));
      break;
    }
    case 'start':
    case 'demo': {
      if (cmd === 'demo') {
        const { loadDemo } = await import('../src/demo.mjs');
        await loadDemo(hub, { lang });
        console.log(t('演示模式：数据是虚构人物「林小雨」的，关掉后自动丢弃。', 'Demo mode: the data belongs to a made-up person ("Alex Moreno") and is thrown away afterwards.'));
      }
      const { startServer } = await import('../src/ui/server.mjs');
      await startServer(hub, { port: Number(flag('port')) || 7788, open: !has('no-open'), lang, demo: cmd === 'demo' });
      break;
    }
    default:
      console.error(t(`不认识的命令「${cmd}」。`, `Unknown command "${cmd}".`));
      console.log(HELP);
      process.exit(2);
  }
} catch (e) {
  console.error('✗ ' + toFriendly(e).text(lang));
  process.exit(1);
}

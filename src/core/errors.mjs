// Human-readable errors. Every error a person can see has a code, a plain-language
// explanation and a next step, in Chinese and English. No stack traces in the UI.

const CATALOG = {
  NODE_TOO_OLD: {
    zh: (p) => `需要 Node.js 22 或更新版本，你现在是 ${p.version}。下一步：到 https://nodejs.org 下载安装「LTS」版本，再重新运行。`,
    en: (p) => `MindFerry needs Node.js 22 or newer; you have ${p.version}. Next step: install the "LTS" version from https://nodejs.org and run it again.`,
  },
  PORT_IN_USE: {
    zh: (p) => `端口 ${p.port} 已被别的程序占用。下一步：如果 MindFerry 已经开着，直接打开 http://127.0.0.1:${p.port}/ ；否则换个端口：mindferry start --port ${p.port + 11}`,
    en: (p) => `Port ${p.port} is already in use. Next step: if MindFerry is already running, just open http://127.0.0.1:${p.port}/ ; otherwise pick another port: mindferry start --port ${p.port + 11}`,
  },
  STORE_BUSY: {
    zh: () => '另一个 MindFerry 进程正在写入数据，等了 10 秒还没写完。下一步：稍等几秒再试一次。',
    en: () => 'Another MindFerry process is writing data and did not finish within 10 seconds. Next step: wait a few seconds and try again.',
  },
  STORE_CORRUPT: {
    zh: (p) => `数据文件读不出来（可能被手动改坏了）。已把它备份为 ${p.backup}，并从空白重新开始。下一步：如需找回，可用文本编辑器打开备份修复后放回。`,
    en: (p) => `The data file could not be read (it may have been edited by hand). It was backed up to ${p.backup} and MindFerry started fresh. Next step: to recover, fix the backup in a text editor and put it back.`,
  },
  UNKNOWN_CLIENT: {
    zh: (p) => `不认识「${p.id}」这个 AI。下一步：运行 mindferry 不带参数查看支持的名字。`,
    en: (p) => `"${p.id}" is not a known AI. Next step: run mindferry with no arguments to see the supported names.`,
  },
  FILE_UNRECOGNIZED: {
    zh: () => '认不出这个文件来自哪个 AI。下一步：在页面上选择它来自哪个 AI，或者直接把对话文字粘贴进「粘贴对话」框。',
    en: () => "Couldn't tell which AI this file came from. Next step: choose the AI on the page, or paste the conversation text into the \"Paste a conversation\" box.",
  },
  FILE_BLANK: {
    zh: () => '这个文件是空的，里面什么都没有。下一步：重新导出一次，或者直接复制对话文字，点「粘贴一段对话」。',
    en: () => 'This file is empty. Next step: export again, or copy the conversation text and click "Paste a conversation".',
  },
  FILE_NOT_CHAT: {
    zh: (p) => `这是${p.kind === 'image' ? '一张图片' : p.kind === 'pdf' ? '一个 PDF 文件' : p.kind === 'doc' ? '一个文档' : '一个其他类型的文件'}，不是聊天记录。下一步：拖入 AI 官方导出的压缩包（.zip）；或者打开 AI 网页里的对话，全选、复制，再点「粘贴一段对话」。`,
    en: (p) => `This is ${p.kind === 'image' ? 'an image' : p.kind === 'pdf' ? 'a PDF' : p.kind === 'doc' ? 'a document' : 'another kind of file'}, not a chat. Next step: drop the AI's official export (.zip), or open the chat on the AI's website, select all, copy, and click "Paste a conversation".`,
  },
  FILE_EMPTY: {
    zh: () => '这个文件里没找到对话。下一步：拖入 AI 官方导出的压缩包（.zip）本身；单个对话可以直接复制文字，点「粘贴一段对话」。',
    en: () => 'No conversations were found in this file. Next step: drop the official export .zip (or the conversations.json / MyActivity.json inside it); for a single chat, paste its text instead.',
  },
  FILE_NOT_FOUND: {
    zh: (p) => `找不到文件：${p.path}。下一步：检查路径，或者直接把文件拖进 MindFerry 窗口。`,
    en: (p) => `File not found: ${p.path}. Next step: check the path, or just drag the file into the MindFerry window.`,
  },
  FILE_TOO_LARGE: {
    zh: () => '文件超过 512 MB。下一步：解压导出包，只拖入里面的 conversations.json。',
    en: () => 'The file is larger than 512 MB. Next step: unzip the export and drop only the conversations.json inside it.',
  },
  ZIP64: {
    zh: () => '这个压缩包太大（ZIP64 格式），暂时读不了。下一步：先解压，再把里面的 conversations.json 拖进来。',
    en: () => 'This archive uses the large ZIP64 format, which is not supported yet. Next step: unzip it and drop the conversations.json inside.',
  },
  ZIP_BAD: {
    zh: () => '压缩包损坏或不完整（可能没下载完）。下一步：重新下载导出文件再试。',
    en: () => 'The zip file is damaged or incomplete (maybe the download did not finish). Next step: download the export again.',
  },
  PASTE_EMPTY: {
    zh: () => '没有粘贴任何内容。下一步：在 AI 网页里全选对话（⌘A / Ctrl+A），复制，再粘贴到这里。',
    en: () => 'Nothing was pasted. Next step: in the AI\'s web page select the conversation (⌘A / Ctrl+A), copy, and paste it here.',
  },
  ITEM_NOT_FOUND: {
    zh: () => '这条记忆已经不存在了（可能刚被删掉）。下一步：刷新页面。',
    en: () => 'This memory no longer exists (it may have just been deleted). Next step: refresh the page.',
  },
  BAD_REQUEST: {
    zh: () => '请求格式不对。下一步：刷新页面再试。',
    en: () => 'The request was malformed. Next step: refresh the page and try again.',
  },
  BAD_TOKEN: {
    zh: () => '页面已过期（MindFerry 重启过）。下一步：刷新页面。',
    en: () => 'This page is out of date (MindFerry was restarted). Next step: refresh the page.',
  },
  ACCESS_FACTS_ONLY: {
    zh: (p) => `用户只允许 ${p.client} 读取整理好的摘要，不能搜索原始对话。如需更多，请用户在 MindFerry 的「规则」页把这个 AI 设为「全部」。`,
    en: (p) => `The user lets ${p.client} read the summarized profile only, not raw conversations. To allow more, the user can set this AI to "Everything" on MindFerry's Rules page.`,
  },
  PAUSED: {
    zh: (p) => `用户已暂停向 ${p.client} 分享信息。需要时请用户在 MindFerry 里点「恢复分享」。`,
    en: (p) => `The user has paused sharing with ${p.client}. They can click "Resume sharing" in MindFerry.`,
  },
  DEMO_NO_CONNECT: {
    zh: () => '演示模式下不能接入 AI（演示数据关掉就没了）。下一步：关掉演示，直接运行 mindferry，再来接入。',
    en: () => 'Connecting is off in demo mode (the demo data disappears when it closes). Next step: close the demo, run mindferry normally, then connect.',
  },
  SAMPLE_LOADED: {
    zh: () => '现在里面是示例数据。下一步：点页面顶部的「清除示例，开始用我自己的」，或直接拖入你自己的聊天记录（示例会自动清除），然后再接入。',
    en: () => 'Sample data is loaded right now. Next step: click "Clear samples and start" at the top, or drop in your own chats (samples are cleared automatically), then connect.',
  },
  ORGANIZE_OFF: {
    zh: (p) => `用户没有让 ${p.client} 帮忙整理记忆。需要时请用户在 MindFerry 的「设置 → 更聪明的整理」里选择这个 AI。`,
    en: (p) => `The user has not asked ${p.client} to tidy up their memory. They can choose this AI in MindFerry under Settings → Smarter tidying.`,
  },
  NO_LOCAL_MODEL: {
    zh: () => '没找到本机模型。下一步：安装 Ollama（ollama.com）或 LM Studio，下载一个聊天模型后再试；不装也没关系，内置规则一直在工作。',
    en: () => 'No local model found. Next step: install Ollama (ollama.com) or LM Studio and download a chat model, then try again. You don\'t need one: the built-in rules always work.',
  },
  NO_CHAT_MODEL: {
    zh: () => '本机模型服务里只有嵌入模型，没有聊天模型。下一步：例如运行 ollama pull qwen2.5:3b，再试一次。',
    en: () => 'Your local model server only has embedding models. Next step: download a chat model (for example `ollama pull qwen2.5:3b`) and try again.',
  },
  NOTHING_TO_UNDO: {
    zh: () => '没有可以撤回的内容了。',
    en: () => 'There is nothing to undo.',
  },
  CONNECT_NO_CLI: {
    zh: (p) => `没找到 ${p.cli} 命令，所以没法自动接入。下一步：把「接入」页里的配置片段复制到 ${p.name} 的设置里。`,
    en: (p) => `The ${p.cli} command was not found, so MindFerry can't connect automatically. Next step: copy the snippet from the Connect page into ${p.name}'s settings.`,
  },
  CONNECT_FAILED: {
    zh: (p) => `接入 ${p.name} 没成功：${p.detail}。下一步：把「接入」页里的配置片段手动复制过去。`,
    en: (p) => `Connecting ${p.name} failed: ${p.detail}. Next step: copy the snippet from the Connect page by hand.`,
  },
  INTERNAL: {
    zh: (p) => `出了点意外问题（${p.detail || '未知'}）。你的数据没有丢。下一步：刷新页面重试；还不行就到 GitHub 提 issue，附上这句话。`,
    en: (p) => `Something unexpected went wrong (${p.detail || 'unknown'}). Your data is safe. Next step: refresh and retry; if it persists, open a GitHub issue with this message.`,
  },
};

export class FriendlyError extends Error {
  constructor(code, params = {}, status = 400) {
    super(code);
    this.code = code;
    this.params = params;
    this.status = status;
  }
  text(lang = 'en') {
    return messageFor(this.code, this.params, lang);
  }
  toJSON() {
    return { error: this.code, message: { zh: this.text('zh'), en: this.text('en') } };
  }
}

export function messageFor(code, params = {}, lang = 'en') {
  const c = CATALOG[code] || CATALOG.INTERNAL;
  return (c[lang] || c.en)(params);
}

/** Normalize anything thrown into a FriendlyError (never leaks a stack). */
export function toFriendly(e) {
  if (e instanceof FriendlyError) return e;
  if (e?.code === 'EADDRINUSE') return new FriendlyError('PORT_IN_USE', { port: e.port }, 409);
  return new FriendlyError('INTERNAL', { detail: String(e?.message || e).slice(0, 120) }, 500);
}

export const SYSTEM_LANG = (process.env.LANG || process.env.LC_ALL || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';

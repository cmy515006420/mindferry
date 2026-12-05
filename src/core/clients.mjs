// The AIs MindFerry knows. Adding one is a small PR: see docs/en/ADAPTERS.md.
//   kind 'mcp' — local app that speaks MCP (pulls/pushes automatically)
//   kind 'web' — chat website: import its export / pasted chats, copy a context card back
//   detect     — regex used to guess the source of a pasted chat or saved page
import { FriendlyError } from './errors.mjs';

export const CLIENTS = [
  // Local apps (MCP)
  { id: 'claude-code', kind: 'mcp', name: { zh: 'Claude Code', en: 'Claude Code' } },
  { id: 'codex', kind: 'mcp', name: { zh: 'Codex', en: 'Codex' } },
  { id: 'claude-desktop', kind: 'mcp', name: { zh: 'Claude 桌面版', en: 'Claude Desktop' } },
  { id: 'gemini-cli', kind: 'mcp', name: { zh: 'Gemini CLI', en: 'Gemini CLI' } },
  { id: 'cursor', kind: 'mcp', name: { zh: 'Cursor', en: 'Cursor' } },
  { id: 'grok-bot', kind: 'mcp', name: { zh: 'Grok bot', en: 'Grok bot' } },
  { id: 'other-mcp', kind: 'mcp', name: { zh: '其他 MCP 应用', en: 'Other MCP app' }, note: { zh: 'Cline、Continue、Goose、OpenHands、Windsurf…', en: 'Cline, Continue, Goose, OpenHands, Windsurf…' } },
  // Chat websites
  { id: 'chatgpt', kind: 'web', name: { zh: 'ChatGPT', en: 'ChatGPT' }, detect: /chatgpt|openai|chat\.com/i },
  { id: 'claude-web', kind: 'web', name: { zh: 'Claude 网页版', en: 'Claude (web)' }, detect: /claude|anthropic/i },
  { id: 'gemini-web', kind: 'web', name: { zh: 'Gemini', en: 'Gemini' }, detect: /gemini|bard/i },
  { id: 'grok-web', kind: 'web', name: { zh: 'Grok', en: 'Grok' }, detect: /grok|x\.ai/i },
  { id: 'deepseek', kind: 'web', name: { zh: 'DeepSeek', en: 'DeepSeek' }, detect: /deepseek/i },
  { id: 'kimi', kind: 'web', name: { zh: 'Kimi', en: 'Kimi' }, detect: /kimi|moonshot/i },
  { id: 'doubao', kind: 'web', name: { zh: '豆包', en: 'Doubao' }, detect: /豆包|doubao/i },
  { id: 'qwen', kind: 'web', name: { zh: '通义千问', en: 'Qwen' }, detect: /通义|千问|qwen|tongyi/i },
  { id: 'local-llm', kind: 'web', name: { zh: '本地模型', en: 'Local models' }, note: { zh: 'Open WebUI、LM Studio、Ollama', en: 'Open WebUI, LM Studio, Ollama' }, detect: /open ?webui|lm ?studio|ollama/i },
];

export const CLIENT_IDS = CLIENTS.map((c) => c.id);
export const clientInfo = (id) => CLIENTS.find((c) => c.id === id);
export const clientName = (id, lang = 'en') => clientInfo(id)?.name[lang] || id;

/** Guess which web AI a pasted chat / saved page came from. Returns an id or null. */
export function detectVendor(text) {
  const head = String(text).slice(0, 4000);
  // Speaker labels are the strongest signal ("ChatGPT said:", "Claude:" …).
  for (const c of CLIENTS) {
    if (c.kind !== 'web' || !c.detect) continue;
    const label = new RegExp(`^\\s*(?:${c.detect.source})[^\\n:：]{0,12}(?:said)?\\s*[:：]`, 'im');
    if (label.test(head)) return c.id;
  }
  for (const c of CLIENTS) if (c.kind === 'web' && c.detect?.test(head)) return c.id;
  return null;
}

/** Ensure state.clients[id] exists; returns it. */
export function ensureClient(state, id) {
  if (!clientInfo(id)) throw new FriendlyError('UNKNOWN_CLIENT', { id });
  if (!state.clients[id]) {
    state.clients[id] = {
      id,
      enabled: false,
      paused: false,
      rule: null, // null = default rule
      lastSyncAt: null,
      lastIn: 0,
      lastOut: 0,
      pendingOut: 0,
      lastSeenAt: null,
      delivered: {}, // itemId -> item.updatedAt delivered
    };
  }
  return state.clients[id];
}

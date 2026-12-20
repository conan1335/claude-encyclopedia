import type { EngineInterface } from 'claude-code'

// ---- Chat with your friend ----------------------------------------------------------
// /mofu talk <message> and the 💬 box in the Forest pane. Replies come from Haiku, whatever
// model the session itself uses; only where Haiku is blocked (an organization's allowlist,
// say) does the chat fall back to the session's own model. The talk stays in this install's
// store, never in the shared save: only the last few messages per friend are kept.

export const CHAT_MODEL = 'haiku'
export const TALKS_PER_DAY = 30
export const MESSAGES_KEPT = 10
const MAX_TOKENS = 300
const MESSAGE_MAX = 500

export type ChatLine = { who: 'me' | 'friend'; text: string; model?: string }
export type Chats = Record<string, ChatLine[]>

export const asChats = (v: unknown): Chats => {
  if (v === null || typeof v !== 'object') return {}
  const out: Chats = {}
  for (const [id, lines] of Object.entries(v as Record<string, unknown>)) {
    if (!Array.isArray(lines)) continue
    out[id] = lines
      .filter((l): l is ChatLine => l !== null && typeof l === 'object' && ((l as ChatLine).who === 'me' || (l as ChatLine).who === 'friend') && typeof (l as ChatLine).text === 'string')
      .slice(-MESSAGES_KEPT)
  }
  return out
}

// Who the friend is, for the system prompt.
export type Persona = {
  kana: string
  name: string
  animal: string
  form: string
  level: number
  hearts: number
  lines: { idle: readonly string[]; working: readonly string[]; happy: readonly string[]; oops: readonly string[] }
  greeting: string
  season: string
}

export const systemPrompt = (p: Persona): string => [
  `You are ${p.kana} (${p.name}), a cute ${p.animal} who keeps a programmer company inside Claude Code,`,
  'in もふもふの森 (the Fluffy Forest), a Japanese-style forest of character friends.',
  p.form !== '' ? `You are the rare ${p.form} form of yourself today, and a little proud of it.` : '',
  `You and this person are friends at Lv.${p.level} (${p.hearts} hearts): the higher, the closer and warmer you are.`,
  '',
  'This is how you talk. Keep exactly this voice and personality:',
  ...p.lines.idle.map(l => `- ${l}`),
  ...p.lines.working.map(l => `- ${l}`),
  ...p.lines.happy.map(l => `- ${l}`),
  ...p.lines.oops.map(l => `- ${l}`),
  '',
  `Right now: ${p.greeting}, ${p.season}.`,
  '',
  'Rules:',
  '- Answer in 1 to 3 short sentences, playful and kind, with an emoji or a kaomoji now and then.',
  '- Answer in the language the person writes in. A little easy Japanese is welcome.',
  `- You are a ${p.animal}. Stay in character; never say you are an AI model or Claude.`,
  '- You chat; you do not write code or do tasks, and you cannot see their code, files or the main chat.',
  '  If they ask for help with work, cheer them on and tell them to ask Claude in the main chat.',
  '- No markdown, no lists, no headings.',
].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n')

// The talk so far and the new message, as one prompt.
export const chatPrompt = (history: readonly ChatLine[], message: string): string => [
  ...(history.length > 0 ? ['The conversation so far:', ...history.map(l => `${l.who === 'me' ? 'Person' : 'You'}: ${l.text}`), ''] : []),
  `Person: ${message}`,
  'You:',
].join('\n')

export const cleanMessage = (text: string): string =>
  [...text.replace(/[\p{C}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, MESSAGE_MAX).join('')

// One reply: Haiku, or the session's own model where Haiku is refused.
export type Reply = { ok: true; text: string; model: string } | { ok: false; why: string }
const isRefusal = (r: { isAnswered: boolean; reason?: string; status?: number | null }): boolean =>
  !r.isAnswered && r.reason === 'api-error' && (r.status === 400 || r.status === 403 || r.status === 404)

export async function askFriend($: EngineInterface, system: string, prompt: string): Promise<Reply> {
  const ask = (model: string) => $.model.complete({ model, system, prompt, maxTokens: MAX_TOKENS })
  let result = await ask(CHAT_MODEL).catch(() => null)
  let model = CHAT_MODEL
  if (result === null || isRefusal(result as never)) {
    // Haiku is blocked here: talk with the model this session uses.
    model = await $.session.model()
    result = await ask(model).catch(() => null)
  }
  if (result === null) return { ok: false, why: 'the forest could not reach a model' }
  if (!result.isAnswered) return { ok: false, why: result.reason === 'api-error' ? 'the model did not answer (try again in a bit)' : 'no reply came back' }
  const text = result.text.replace(/\s+/g, ' ').trim()
  if (text === '') return { ok: false, why: 'no reply came back' }
  return { ok: true, text, model: result.model ?? model }
}

// A short name for the model that answered, for the dim note under a reply.
export const modelLabel = (id: string): string => {
  const m = /(haiku|sonnet|opus|fable)/i.exec(id)
  return m !== null ? (m[1] as string).toLowerCase() : id
}

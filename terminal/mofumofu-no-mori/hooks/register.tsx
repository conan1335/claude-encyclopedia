import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Friend, Helper, Mood } from '../types'

// ---- The bears (sealed data) --------------------------------------------------
// Every bear, its words and the duos live in config/*.json, which is kept out of the
// repository. scripts/seal-forest.mjs checks them and seals them into forest.gen.ts,
// scrambled so the bears (the rare ones above all) are not read by accident; they are
// unscrambled here when the plugin loads. Change the bears in config/, then run the script.

import { FOREST } from './forest.gen'

type ActKind = 'search' | 'read' | 'edit' | 'shell' | 'web' | 'memory' | 'plan' | 'service' | 'ask'

type Bear = {
  id: string
  name: string
  kana: string
  face: string
  color: string
  // Rare-only bears: they appear only from an SR (1) or SSR (2) pull.
  tier?: 1 | 2
  // Other names /kuma <name> answers to, and the name /kuma shows when it is not the id.
  aliases?: readonly string[]
  cmd?: string
  // Hours of the day (from, to; it may wrap past midnight) when the bear comes three times as often.
  favor?: { from: number; to: number }
  lines: Record<Mood, readonly string[]>
  // What it says while working ("Grinding herbs… ʕ•ᴥ•ʔ") and when done ("Brewed for 12s").
  spin: readonly string[]
  done: readonly string[]
  // How it says what Claude is doing; the rest use the plain verb.
  verbs?: Partial<Record<ActKind, string>>
}

type Duo = { a: string; b: string; title: string; lines: Readonly<Record<string, string>> }
type Forest = { bears: Bear[]; duos: Duo[]; gacha: { sr: number; ssr: number; royalShare: number } }

// The other half of scripts/seal-forest.mjs: base64, then XOR with the same xorshift32 stream.
const FOREST_KEY = 'くまの森 · the bears hide in the trees 🌲'
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const openForest = (blob: string): Forest => {
  let seed = 2166136261
  for (let i = 0; i < FOREST_KEY.length; i += 1) seed = Math.imul(seed ^ FOREST_KEY.charCodeAt(i), 16777619) >>> 0
  let x = seed || 1
  let text = ''
  let bits = 0
  let buffer = 0
  for (const ch of blob) {
    const v = B64.indexOf(ch)
    if (v < 0) continue
    buffer = (buffer << 6) | v
    bits += 6
    if (bits >= 8) {
      bits -= 8
      const byte = (buffer >> bits) & 255
      x ^= x << 13; x >>>= 0
      x ^= x >>> 17
      x ^= x << 5; x >>>= 0
      text += String.fromCharCode(byte ^ (x & 255))
    }
  }
  return JSON.parse(text) as Forest
}

const FOREST_DATA = openForest(FOREST)

// ---- Animals ------------------------------------------------------------------
// The characters are written as bears; /kuma animal turns all of them into another animal.
// Only the look changes (face, name, wording): the collection, hearts and nicknames stay.

export type AnimalId = 'bear' | 'dog' | 'cat' | 'bird' | 'rabbit'
type Animal = {
  id: AnimalId
  icon: string
  kana: string
  en: string
  word: string
  words: string
  open: string
  close: string
  mouth: string
  aliases: readonly string[]
  // Its own slash command (/mofu always works too).
  cmd: string
  // What fills its context meter in the status line, and what it says when the context is compacted.
  food: { icon: string; noun: string; holder: string; emptied: string }
  extra?: ReadonlyArray<readonly [RegExp, string]>
}
export const ANIMALS: readonly Animal[] = [
  {
    id: 'bear', icon: '🐻', kana: 'くま', en: 'Kuma', word: 'bear', words: 'bears', open: 'ʕ', close: 'ʔ', mouth: 'ᴥ', aliases: ['kuma', 'bears'], cmd: 'kuma',
    food: { icon: '🍯', noun: 'honey', holder: 'honey jar', emptied: 'Shared the honey with everyone~ the jar is empty again' },
  },
  {
    id: 'dog', icon: '🐶', kana: 'いぬ', en: 'Inu', word: 'dog', words: 'dogs', open: 'U', close: 'U', mouth: 'ᴥ', aliases: ['inu', 'dogs', 'puppy', 'wanko'], cmd: 'inu',
    food: { icon: '🦴', noun: 'bones', holder: 'bone bowl', emptied: 'Buried all the bones in the garden~ the bowl is empty again' },
  },
  {
    id: 'cat', icon: '🐱', kana: 'ねこ', en: 'Neko', word: 'cat', words: 'cats', open: '(=', close: '=)', mouth: 'ω', aliases: ['neko', 'cats', 'kitty', 'nyanko'], cmd: 'neko',
    food: { icon: '🐟', noun: 'fish', holder: 'fish plate', emptied: 'Ate every last fish~ the plate is clean again' },
  },
  {
    id: 'bird', icon: '🐦', kana: 'とり', en: 'Tori', word: 'bird', words: 'birds', open: '(', close: ')', mouth: 'ө', aliases: ['tori', 'birds', 'piyo'], cmd: 'tori',
    food: { icon: '🌾', noun: 'seeds', holder: 'seed feeder', emptied: 'Pecked up all the seeds~ the feeder is empty again' },
    extra: [[/\bpaws\b/g, 'wings'], [/\bpaw\b/g, 'wing'], [/🐾/g, '🪶']],
  },
  {
    id: 'rabbit', icon: '🐰', kana: 'うさぎ', en: 'Usagi', word: 'rabbit', words: 'rabbits', open: '૮', close: 'ა', mouth: 'ㅅ', aliases: ['usagi', 'rabbits', 'bunny', 'usa'], cmd: 'usagi',
    food: { icon: '🥕', noun: 'carrots', holder: 'carrot basket', emptied: 'Munched all the carrots~ the basket is empty again' },
  },
]
// The command that always works, whatever the animal, and every name the plugin answers to.
const COMMON_CMD = 'mofu'
const animalOf = (id: unknown): Animal => ANIMALS.find(a => a.id === id) ?? (ANIMALS[0] as Animal)
const findAnimal = (word: string): Animal | undefined => ANIMALS.find(a => a.id === word || a.aliases.includes(word))

// Bear wording in any text, turned into the animal's: its face, name, command and food.
// "/kuma bears" becomes "/neko cats" (both are answered); the "Claude Kuma" folder name stays.
const animalize = (animal: Animal, text: string): string => {
  if (animal.id === 'bear') return text
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
  let out = text
    .replace(/\/kuma\b/g, `/${animal.cmd}`)
    .replace(/🍯/g, animal.food.icon)
    .replace(/honey jar/g, animal.food.holder)
    .replace(/\bhoney\b/g, animal.food.noun)
    .replace(/ʕ/g, animal.open)
    .replace(/ʔ/g, animal.close)
    .replace(/ᴥ/g, animal.mouth)
    .replace(/くま/g, animal.kana)
    .replace(/(?<!Claude )Kuma/g, animal.en)
    .replace(/🐻/g, animal.icon)
    .replace(/\bbears\b/g, animal.words)
    .replace(/\bbear\b/g, animal.word)
    .replace(/\bBears\b/g, cap(animal.words))
    .replace(/\bBear\b/g, cap(animal.word))
  for (const [from, to] of animal.extra ?? []) out = out.replace(from, to)
  return out
}

let ANIMAL: Animal = animalOf('bear')
// Text shown to the person, in the chosen animal's words.
const T = (text: string): string => animalize(ANIMAL, text)

type View = {
  bears: Bear[]
  duos: Duo[]
}
const viewOf = (animal: Animal): View =>
  animal.id === 'bear'
    ? { bears: FOREST_DATA.bears, duos: FOREST_DATA.duos }
    : (() => {
        // An array, not an object: the wording swap would rename a key such as "bears".
        const [bears, duos] = JSON.parse(animalize(animal, JSON.stringify([FOREST_DATA.bears, FOREST_DATA.duos]))) as [Bear[], Duo[]]
        return { bears, duos }
      })()

export let BEARS: readonly Bear[] = FOREST_DATA.bears
let DUOS: readonly Duo[] = FOREST_DATA.duos
let BEAR_WORDS: Record<string, { spin: readonly string[]; done: readonly string[] }> = {}
let BEAR_VERBS: Record<string, Partial<Record<ActKind, string>>> = {}
const applyAnimal = (animal: Animal): void => {
  const view = viewOf(animal)
  ANIMAL = animal
  BEARS = view.bears
  DUOS = view.duos
  BEAR_WORDS = Object.fromEntries(BEARS.map(b => [b.id, { spin: b.spin, done: b.done }]))
  BEAR_VERBS = Object.fromEntries(BEARS.filter(b => b.verbs !== undefined).map(b => [b.id, b.verbs ?? {}]))
}
applyAnimal(ANIMAL)

// ---- Nicknames ------------------------------------------------------------------
// A name you give a character you have, shown with it everywhere: 「Mochi」忍者くま.

const NICK_MAX = 16
let NICKNAMES: Record<string, string> = {}
const asNicknames = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {}
  if (v === null || typeof v !== 'object') return out
  for (const [id, name] of Object.entries(v as Record<string, unknown>)) {
    const clean = typeof name === 'string' ? cleanNickname(name) : ''
    if (clean !== '' && FOREST_DATA.bears.some(b => b.id === id)) out[id] = clean
  }
  return out
}
// Letters, digits, spaces, emoji: no control characters, colour codes or brackets that would
// break a line; at most 16 characters.
const cleanNickname = (name: string): string =>
  [...name.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/[\p{C}「」<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NICK_MAX).join('').trim()
const nameOf = (bear: Bear): string => {
  const nick = NICKNAMES[bear.id]
  return nick !== undefined ? `「${nick}」${nameOf(bear)}` : bear.kana
}

// The animal and the nicknames are kept in the store; every session reads them again at its
// start, before each /kuma command and on its heartbeat, so a change shows in all sessions.
const loadLook = async ($: EngineInterface): Promise<void> => {
  const animal = animalOf(await $.store.get('animal'))
  if (animal.id !== ANIMAL.id) applyAnimal(animal)
  NICKNAMES = asNicknames(await $.store.get('nicknames'))
}
// /mofu always; the animal's own command (/kuma, /inu, /neko, /tori, /usagi) next to it,
// swapped when the animal changes.
const COMMAND_NAMES = [COMMON_CMD, ...ANIMALS.map(a => a.cmd)] as const
const commandHelp = (name: string): string =>
  T(`${ANIMAL.icon} Forest friends: /${name} (your friends & levels) · bears · next · <name> · animal · nickname · kanji · update · omikuji · word · holiday · badges · sessions · stats · collection · pin · random`)
let animalCommand: { name: string; dispose: () => Promise<void> } | null = null
const registerCommands = async ($: EngineInterface): Promise<void> => {
  if (animalCommand?.name === ANIMAL.cmd) return
  const before = animalCommand
  const made = await $.command.register({ name: ANIMAL.cmd, description: commandHelp(ANIMAL.cmd) })
  animalCommand = { name: ANIMAL.cmd, dispose: made.dispose }
  await $.command.register({
    name: COMMON_CMD,
    description: T(`${ANIMAL.icon} Switch animal: /mofu bear · dog · cat · bird · rabbit. Anything else works as /kuma does`),
    argumentHint: '[bear|dog|cat|bird|rabbit]',
  })
  if (before !== null) await before.dispose().catch(() => undefined)
}

const toast = ($: EngineInterface, text: string, options?: { timeoutMs?: number }) => $.ui.toast(T(text), options)
const notify = ($: EngineInterface, text: string, options: { title: string }) => $.ui.notify(T(text), { ...options, title: T(options.title) })

const BEAR_ARGS: Record<string, string> =
  Object.fromEntries(BEARS.flatMap(b => [b.id, ...(b.aliases ?? [])].map(word => [word, b.id])))
// The name /kuma shows for each bear, where it differs from the bear's id.
const CMD_NAME: Record<string, string> = Object.fromEntries(BEARS.filter(b => b.cmd !== undefined).map(b => [b.id, b.cmd as string]))
const isFavored = (bear: Bear, hour: number): boolean =>
  bear.favor !== undefined &&
  (bear.favor.from <= bear.favor.to ? hour >= bear.favor.from && hour < bear.favor.to : hour >= bear.favor.from || hour < bear.favor.to)

const SPINNER = [
  'Brewing matcha', 'Folding origami', 'Grinding herbs', 'Reading by lantern',
  'Chasing the moon', 'Counting sakura', 'Steaming dango', 'Writing haiku',
  'Polishing a monocle', 'Sweeping the shrine', 'Ringing wind chimes', 'Hugging the honey jar',
  'Lighting lanterns', 'Feeding the koi', 'Pouring sencha', 'Sketching in ink',
] as const

const DONE = ['Steeped', 'Folded', 'Brewed', 'Blossomed', 'Napped', 'Stitched', 'Simmered', 'Bloomed'] as const

// ---- State this session's drawings read ------------------------------------

const companion = atom({ plugin: 'mofumofu-no-mori', key: 'companion' } as const, 0)
const mood = atom({ plugin: 'mofumofu-no-mori', key: 'mood' } as const, 'idle' as Mood)
const rarity = atom({ plugin: 'mofumofu-no-mori', key: 'rarity' } as const, 0)
const fortune = atom({ plugin: 'mofumofu-no-mori', key: 'fortune' } as const, null as string | null)
const partner = atom({ plugin: 'mofumofu-no-mori', key: 'partner' } as const, -1)
const friend = atom({ plugin: 'mofumofu-no-mori', key: 'friend' } as const, { tasks: 0, level: 1 } as Friend)
const activity = atom({ plugin: 'mofumofu-no-mori', key: 'activity' } as const, null as string | null)
const helpers = atom({ plugin: 'mofumofu-no-mori', key: 'helpers' } as const, [] as Helper[])
const waiting = atom({ plugin: 'mofumofu-no-mori', key: 'waiting' } as const, null as string | null)

// ---- Small helpers ----------------------------------------------------------

const pick = <T,>(list: readonly T[], n: number): T => list[Math.abs(Math.floor(n)) % list.length] as T

const hash = (text: string): number => {
  let h = 0
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

const findBear = (word: string): number =>
  word === '' ? -1 : BEARS.findIndex(b => b.id === (BEAR_ARGS[word] ?? word) || b.name.toLowerCase().includes(word))

const home = (path: string): string => path.replace(/^\/Users\/[^/]+/, '~')

const ago = (ms: number): string => {
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m ago`
}

// ---- Rare bears (gacha) -----------------------------------------------------

const RARE = [
  { tag: '', kana: '', wrap: (face: string) => face },
  { tag: 'SR', kana: '桜', wrap: (face: string) => `✨🌸${face}🌸✨` },
  { tag: 'SSR', kana: '金', wrap: (face: string) => `👑✨${face}✨👑` },
] as const
const SR_CHANCE = FOREST_DATA.gacha.sr
const SSR_CHANCE = FOREST_DATA.gacha.ssr
// The share of rare pulls that bring a royal bear of that tier instead of a sakura/golden one.
const ROYAL_SHARE = FOREST_DATA.gacha.royalShare

const isRoyal = (bear: Bear): boolean => bear.tier !== undefined
const REGULAR: readonly number[] = BEARS.map((_, i) => i).filter(i => !isRoyal(BEARS[i] as Bear))
const ROYALS: readonly number[] = BEARS.map((_, i) => i).filter(i => isRoyal(BEARS[i] as Bear))

const rollRarity = (): number => {
  const r = Math.random()
  return r < SSR_CHANCE ? 2 : r < SSR_CHANCE + SR_CHANCE ? 1 : 0
}
const faceOf = (bear: Bear, r: number): string => (isRoyal(bear) ? bear.face : pick(RARE, r).wrap(bear.face))
const kanaOf = (bear: Bear, r: number): string => {
  const kana = isRoyal(bear) ? bear.kana : `${pick(RARE, r).kana}${bear.kana}`
  const nick = NICKNAMES[bear.id]
  return nick !== undefined ? `「${nick}」${kana}` : kana
}
const tagOf = (r: number): string => (r > 0 ? ` ${pick(RARE, r).tag}` : '')

// ---- Time of day and seasons ------------------------------------------------

type Greeting = { jp: string; icon: string; isLate: boolean }

const greetingAt = (d: Date): Greeting => {
  const h = d.getHours()
  if (h >= 5 && h < 11) return { jp: 'おはよう', icon: '☀', isLate: false }
  if (h >= 11 && h < 18) return { jp: 'こんにちは', icon: '🌤', isLate: false }
  if (h >= 18) return { jp: 'こんばんは', icon: '🌙', isLate: false }
  return { jp: 'まだ起きてる?', icon: '💤', isLate: true }
}

type Season = { name: string; icons: string; color: string; note: string | null }

const daysUntilNewYear = (d: Date): number => {
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const newYear = new Date(d.getFullYear() + 1, 0, 1)
  return Math.round((newYear.getTime() - today.getTime()) / 86400000)
}

const seasonAt = (d: Date): Season => {
  const m = d.getMonth() + 1
  const day = d.getDate()
  if (m === 12 && day >= 26) {
    return { name: 'お正月', icons: '🎍 🎌 🍊', color: '#ff6b6b', note: `🎍 お正月まであと ${daysUntilNewYear(d)} 日` }
  }
  if (m === 1 && day <= 7) {
    return { name: 'お正月', icons: '🎍 🎌 🍊', color: '#ff6b6b', note: '🎍 あけましておめでとう!' }
  }
  if (m === 12 && day >= 18) {
    return { name: 'クリスマス', icons: '🎄 ❄ 🎁', color: '#a6e3a1', note: `🎍 お正月まであと ${daysUntilNewYear(d)} 日` }
  }
  if (m === 12 || m === 1 || m === 2) return { name: '冬', icons: '❄ ⛄ 🍵', color: '#89dceb', note: null }
  if (m === 3 || m === 4) return { name: '春', icons: '🌸 🍡 🌸', color: '#f5a9c8', note: null }
  if (m === 5) return { name: '初夏', icons: '🎏 🍃 🌿', color: '#a6e3a1', note: null }
  if (m === 6) return { name: '梅雨', icons: '☔ 🐸 💠', color: '#89b4fa', note: null }
  if (m === 7 || m === 8) return { name: '夏祭り', icons: '🎐 🎆 🍉', color: '#fab387', note: null }
  if (m === 9) return { name: 'お月見', icons: '🌕 🍡 🎑', color: '#f9e2af', note: null }
  return { name: '秋', icons: '🍁 🍠 🍂', color: '#fab387', note: null }
}

// ---- Friendship (好感度) ----------------------------------------------------

// Tasks needed for each level, Lv.1 to Lv.100. The first ten are the original ones;
// after Lv.10 each level needs a little more than the one before (70, 75, 80, ...).
const LEVELS: readonly number[] = (() => {
  const list = [0, 5, 15, 30, 50, 80, 120, 170, 230, 300]
  for (let lvl = 11; lvl <= 100; lvl += 1) {
    list.push((list[list.length - 1] ?? 0) + 70 + 5 * (lvl - 11))
  }
  return list
})()
const levelFor = (tasks: number): number => LEVELS.filter(t => tasks >= t).length
// Plain hearts, five to a row: Lv.1-5 fill the pink row, then Lv.6-10 start again
// at one heart in the next color and fill that row.
const heartsBar = (lvl: number): string => {
  const full = lvl <= 0 ? 0 : ((lvl - 1) % 5) + 1
  return `${'♥'.repeat(full)}${'♡'.repeat(5 - full)}`
}
// One color per row of five levels: 20 rows for Lv.1-100. The last row is a rainbow.
const HEART_ROWS: ReadonlyArray<{ name: string; color: string }> = [
  { name: 'pink', color: '#f38ba8' },
  { name: 'rose red', color: '#ff5c7a' },
  { name: 'orange', color: '#fe8019' },
  { name: 'gold', color: '#f9c74f' },
  { name: 'purple', color: '#c678dd' },
  { name: 'lime', color: '#a6e3a1' },
  { name: 'mint', color: '#94e2d5' },
  { name: 'sky', color: '#89dceb' },
  { name: 'blue', color: '#74a7fc' },
  { name: 'lavender', color: '#b4befe' },
  { name: 'sakura', color: '#ffb7c5' },
  { name: 'coral', color: '#ff8f6b' },
  { name: 'amber', color: '#ffb347' },
  { name: 'lemon', color: '#fff275' },
  { name: 'emerald', color: '#50c878' },
  { name: 'teal', color: '#2ec4b6' },
  { name: 'indigo', color: '#6c7cff' },
  { name: 'violet', color: '#9d4edd' },
  { name: 'silver', color: '#c0c0d0' },
  { name: 'rainbow', color: '#ffffff' },
]
const RAINBOW = ['#ff5c7a', '#fe8019', '#f9c74f', '#50c878', '#74a7fc'] as const
const rowOf = (lvl: number): number => Math.min(HEART_ROWS.length - 1, Math.floor((Math.max(1, lvl) - 1) / 5))
const heartColor = (lvl: number): string => pick(HEART_ROWS, rowOf(lvl)).color
// Each heart with its own color: the rainbow row gives every heart a different one.
const heartCells = (lvl: number): Array<{ ch: string; color: string }> =>
  [...heartsBar(lvl)].map((ch, i) => ({
    ch,
    color: rowOf(lvl) === HEART_ROWS.length - 1 ? pick(RAINBOW, i) : heartColor(lvl),
  }))
const progressOf = (f: Friend): string => {
  const nextAt = LEVELS[f.level]
  return nextAt === undefined ? 'MAX' : `${f.tasks}/${nextAt}`
}
const friendLines = (f: Friend): string[] => [
  ...(f.level >= 3 ? [`We have done ${f.tasks} tasks together~ ♥`, 'I am glad it is you today ♥'] : []),
  ...(f.level >= 6 ? ['You are my best friend, you know? 💖', 'Partners forever~ 🤝'] : []),
  ...(f.level >= 20 ? ['We have been through so much together ♥', 'I would follow you to any codebase~'] : []),
  ...(f.level >= 50 ? ['Half of a hundred levels… and I still smile when you log in ♥', 'Our bond is legendary now ✨'] : []),
  ...(f.level >= 100 ? ['Lv.100… thank you for every single task together 🌈', 'Forever your bear 🌈'] : []),
]

const asCounts = (value: unknown): Record<string, number> =>
  value !== null && typeof value === 'object' ? (value as Record<string, number>) : {}
const asList = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : [])

// Read, change and write one shared store key, retrying when another session wrote first.
// ---- Anti-cheat seal ---------------------------------------------------------
// Progress (hearts, met bears, rare finds, badges, visit days, kanji count) carries a seal:
// a checksum the mod writes along with every change. Edited by hand, the store no longer
// matches its seal, and it is restored from the signed backups at the next session start.
// Backups carry a signature the same way, and one that does not match is ignored.
// The files are on your own Mac, so this stops casual editing, not someone who reads this code.

// The salt keeps its first wording, so progress sealed and backups signed before the rename stay valid.
const SEAL_SALT = 'kuma-no-mori · 🐻🌲 · the forest remembers'
const cyrb53 = (text: string, seed: number): number => {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}
const digest = (text: string): string =>
  cyrb53(`${SEAL_SALT}|${text}`, 1).toString(16).padStart(14, '0') + cyrb53(`${text}|${SEAL_SALT}`, 7).toString(16).padStart(14, '0')

export type Progress = {
  hearts: Record<string, number>
  met: string[]
  found: string[]
  badges: string[]
  days: string[]
  kanjiSolved: number
}
const SEALED = ['hearts', 'met', 'found', 'badges', 'days', 'kanjiSolved'] as const
const asCount = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const canonical = (p: Progress): string =>
  JSON.stringify([
    Object.keys(p.hearts).sort().map(k => [k, p.hearts[k]]),
    [...p.met].sort(),
    [...p.found].sort(),
    [...p.badges].sort(),
    [...p.days].sort(),
    p.kanjiSolved,
  ])
export const sealOf = (p: Progress): string => digest(`store:${canonical(p)}`)

// Drop what the mod could never have written: unknown bears, royals marked as met without
// being found, rare forms that do not exist, unknown badges, odd heart counts.
const cleanProgress = (p: Progress): Progress => {
  const ids = new Map(BEARS.map(b => [b.id, b] as const))
  const hearts: Record<string, number> = {}
  for (const [id, n] of Object.entries(p.hearts)) if (ids.has(id) && asCount(n) > 0) hearts[id] = asCount(n)
  const found = p.found.filter(key => {
    const [id, tag] = key.split(':')
    const bear = ids.get(id ?? '')
    const r = RARE.findIndex(x => x.tag === tag)
    return bear !== undefined && r > 0 && (bear.tier === undefined || bear.tier === r)
  })
  return {
    hearts,
    // A royal bear counts as met only when one of its forms was really found.
    met: p.met.filter(id => ids.has(id) && (ids.get(id)?.tier === undefined || found.some(key => key.startsWith(`${id}:`)))),
    found,
    badges: p.badges.filter(id => BADGES.some(b => b.id === id)),
    days: p.days.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    kanjiSolved: asCount(p.kanjiSolved),
  }
}

const readProgress = async ($: EngineInterface): Promise<Progress> => ({
  hearts: asCounts(await $.store.get('hearts')),
  met: asList(await $.store.get('met')),
  found: asList(await $.store.get('found')),
  badges: asList(await $.store.get('badges')),
  days: asList(await $.store.get('days')),
  kanjiSolved: asCount(await $.store.get('kanjiSolved')),
})

const reseal = async ($: EngineInterface): Promise<void> => {
  await $.store.set('seal', sealOf(await readProgress($)))
}

// At session start: a store whose seal does not match was edited by hand, so its progress is
// cleared here and the signed backups put the real progress back. An empty store needs no seal.
// A store with no seal at all is from before seals existed: it is trusted once (cleaned and
// sealed), unless a signed backup already exists, which means the seal was removed by hand.
const verifyStore = async ($: EngineInterface): Promise<boolean> => {
  const p = await readProgress($)
  const isEmpty = Object.keys(p.hearts).length + p.met.length + p.found.length + p.badges.length + p.days.length + p.kanjiSolved === 0
  const seal = await $.store.get('seal')
  if (isEmpty || seal === sealOf(p)) return true
  if (seal === undefined || seal === null) {
    let isSignedBefore = false
    for (const file of await backupFiles($)) {
      if ((await readBackup($, file.path).catch(() => null)) !== null) isSignedBefore = true
    }
    if (!isSignedBefore) {
      const clean = cleanProgress(p)
      for (const key of SEALED) await $.store.set(key, clean[key])
      await reseal($)
      return true
    }
  }
  for (const key of SEALED) await $.store.delete(key)
  await $.store.delete('seal')
  return false
}

const editStore = async <T,>(
  $: EngineInterface,
  key: string,
  parse: (value: unknown) => T,
  fn: (value: T, now: number) => T,
): Promise<T | null> => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { value, version } = await $.store.get(key, { isVersioned: true })
    const now: number = await $.clock.now()
    const next = fn(parse(value), now)
    const result = await $.store.set(key, next, { ifVersion: version })
    if (result.isSet) {
      if ((SEALED as readonly string[]).includes(key)) await reseal($)
      return next
    }
  }
  return null
}

const loadFriend = async ($: EngineInterface, bear: Bear): Promise<Friend> => {
  const tasks = asCounts(await $.store.get('hearts'))[bear.id] ?? 0
  return { tasks, level: levelFor(tasks) }
}

// ---- Omikuji (daily fortune) ------------------------------------------------

type Fortune = { rank: string; reading: string; weight: number; color: string }

const FORTUNES: readonly Fortune[] = [
  { rank: '大吉', reading: 'daikichi · great blessing', weight: 15, color: '#f9c74f' },
  { rank: '中吉', reading: 'chūkichi · middle blessing', weight: 20, color: '#f5a9c8' },
  { rank: '小吉', reading: 'shōkichi · small blessing', weight: 20, color: '#a6e3a1' },
  { rank: '吉', reading: 'kichi · blessing', weight: 20, color: '#94e2d5' },
  { rank: '末吉', reading: 'suekichi · future blessing', weight: 15, color: '#b4befe' },
  { rank: '凶', reading: 'kyō · bad luck', weight: 10, color: '#9399b2' },
]

const OMIKUJI_TOPICS: Record<string, readonly string[]> = {
  '大吉': ['Your code will compile on the first try ✨', 'Every test you touch turns green today 📈', 'A tricky bug will reveal itself quickly 🔍'],
  '中吉': ['A good day to refactor something small 🧹', 'Your pull request will be reviewed kindly 🤝', 'An old TODO is ready to be finished ✅'],
  '小吉': ['Small, steady commits bring luck 🌱', 'Read the logs carefully, the answer is there 📜', 'A short walk will bring a good idea 🚶'],
  '吉': ['Write one more test than you planned 🧪', 'Ask a teammate, they know the answer 💬', 'Today favors clear variable names ✏'],
  '末吉': ['Luck arrives in the afternoon, be patient ⏳', 'Save your work often today 💾', 'A slow start, but a good finish 🐢'],
  '凶': ['Double-check before you push to master 🚦', 'Avoid deploying on Friday evening 🙅', 'Tie this paper to the shrine tree and start fresh 🎋'],
}

const LUCKY_ITEMS = ['a cup of matcha 🍵', 'dango 🍡', 'a wind chime 🎐', 'a red pen 🖍', 'onigiri 🍙', 'a cat sticker 🐱',
  'a fresh notebook 📓', 'warm socks 🧦', 'a mechanical keyboard ⌨', 'a lucky coin 🪙', 'a paper crane 🕊', 'taiyaki 🐟'] as const

const todayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

type Drawn = { date: string; rank: string; topic: number; item: number }

const asDrawn = (value: unknown): Drawn | null =>
  value !== null && typeof value === 'object' && typeof (value as Drawn).date === 'string' ? (value as Drawn) : null

const drawFortune = (date: string): Drawn => {
  const total = FORTUNES.reduce((sum, f) => sum + f.weight, 0)
  let roll = Math.random() * total
  let rank = FORTUNES[0]?.rank ?? '吉'
  for (const f of FORTUNES) {
    roll -= f.weight
    if (roll < 0) {
      rank = f.rank
      break
    }
  }
  return { date, rank, topic: Math.floor(Math.random() * 3), item: Math.floor(Math.random() * LUCKY_ITEMS.length) }
}

const fortuneText = (drawn: Drawn, isNew: boolean): string => {
  const miko = BEARS.find(b => b.id === 'miko')
  const face = miko?.face ?? '⛩ʕ˘ᴥ˘ʔ'
  const fortune = FORTUNES.find(f => f.rank === drawn.rank)
  const topic = pick(OMIKUJI_TOPICS[drawn.rank] ?? [''], drawn.topic)
  const item = pick(LUCKY_ITEMS, drawn.item)
  const line = drawn.rank === '凶'
    ? `${face} 「Do not worry~ tie it to the tree and the bad luck stays at the shrine 🎋」`
    : `${face} 「May the kami bless your work today ⛩」`
  return [
    isNew ? '🎋 *shake shake*… a stick falls out of the box!' : `🎋 You already drew today's omikuji (${drawn.date}). Come back tomorrow~`,
    '',
    `   ┏━━━━━━━━┓`,
    `   ┃ 御神籤  ┃`,
    `   ┃  ${drawn.rank.padEnd(3, '　')} ┃`,
    `   ┗━━━━━━━━┛`,
    `   ${drawn.rank}  ${fortune?.reading ?? ''}`,
    '',
    `   💻 Coding: ${topic}`,
    `   🍀 Lucky item: ${item}`,
    '',
    line,
  ].join('\n')
}

// ---- Open sessions ----------------------------------------------------------

type SessionInfo = { bear: number; rarity?: number; cwd: string; startedAt: number; seen: number }
type Sessions = Record<string, SessionInfo>

const ALIVE_MS = 3 * 60 * 1000
const FORGET_MS = 24 * 60 * 60 * 1000
const HEARTBEAT_MS = 60 * 1000
const NOTIFY_AFTER_S = 60

const asSessions = (value: unknown): Sessions =>
  value !== null && typeof value === 'object' ? (value as Sessions) : {}

const editSessions = async ($: EngineInterface, fn: (all: Sessions, now: number) => Sessions): Promise<Sessions> =>
  (await editStore($, 'sessions', asSessions, (all, now) => {
    const kept: Sessions = {}
    for (const [id, info] of Object.entries(all)) {
      if (now - info.seen < FORGET_MS) {
        kept[id] = info
      }
    }
    return fn(kept, now)
  })) ?? {}

const setMine = ($: EngineInterface, me: string, change: Partial<SessionInfo>) =>
  editSessions($, (all, now) => {
    const mine = all[me]
    return mine === undefined ? all : { ...all, [me]: { ...mine, ...change, seen: now } }
  })

// ---- Holidays (Japan 🇯🇵 and Thailand 🇹🇭) -----------------------------------

type Holiday = { name: string; en: string; icon: string; flag: string }

const JP = '🇯🇵'
const TH = '🇹🇭'

// Every year, same day.
const FIXED: ReadonlyArray<Holiday & { m: number; d: number }> = [
  { m: 1, d: 1, name: '元日 · วันขึ้นปีใหม่', en: 'New Year\'s Day', icon: '🎍', flag: `${JP}${TH}` },
  { m: 2, d: 3, name: '節分', en: 'Setsubun (bean throwing)', icon: '👹', flag: JP },
  { m: 2, d: 11, name: '建国記念の日', en: 'National Foundation Day', icon: '🗾', flag: JP },
  { m: 2, d: 14, name: 'バレンタイン', en: 'Valentine\'s Day', icon: '🍫', flag: JP },
  { m: 2, d: 23, name: '天皇誕生日', en: 'Emperor\'s Birthday', icon: '🎌', flag: JP },
  { m: 3, d: 3, name: 'ひな祭り', en: 'Hinamatsuri (Doll Festival)', icon: '🎎', flag: JP },
  { m: 4, d: 6, name: 'วันจักรี', en: 'Chakri Memorial Day', icon: '👑', flag: TH },
  { m: 4, d: 13, name: 'สงกรานต์', en: 'Songkran', icon: '💦', flag: TH },
  { m: 4, d: 14, name: 'สงกรานต์', en: 'Songkran', icon: '💦', flag: TH },
  { m: 4, d: 15, name: 'สงกรานต์', en: 'Songkran', icon: '💦', flag: TH },
  { m: 4, d: 29, name: '昭和の日', en: 'Showa Day', icon: '🎌', flag: JP },
  { m: 5, d: 1, name: 'วันแรงงาน', en: 'Labour Day', icon: '🛠', flag: TH },
  { m: 5, d: 3, name: '憲法記念日', en: 'Constitution Memorial Day', icon: '📜', flag: JP },
  { m: 5, d: 4, name: 'みどりの日 · วันฉัตรมงคล', en: 'Greenery Day · Coronation Day', icon: '🌿', flag: `${JP}${TH}` },
  { m: 5, d: 5, name: 'こどもの日', en: 'Children\'s Day', icon: '🎏', flag: JP },
  { m: 6, d: 3, name: 'วันเฉลิมพระชนมพรรษา พระราชินี', en: 'Queen Suthida\'s Birthday', icon: '👑', flag: TH },
  { m: 7, d: 7, name: '七夕', en: 'Tanabata (Star Festival)', icon: '🎋', flag: JP },
  { m: 7, d: 28, name: 'วันเฉลิมพระชนมพรรษา ร.10', en: 'King\'s Birthday', icon: '👑', flag: TH },
  { m: 8, d: 11, name: '山の日', en: 'Mountain Day', icon: '⛰', flag: JP },
  { m: 8, d: 12, name: 'วันแม่', en: 'Mother\'s Day (Thailand)', icon: '💙', flag: TH },
  { m: 8, d: 13, name: 'お盆', en: 'Obon', icon: '🏮', flag: JP },
  { m: 8, d: 14, name: 'お盆', en: 'Obon', icon: '🏮', flag: JP },
  { m: 8, d: 15, name: 'お盆', en: 'Obon', icon: '🏮', flag: JP },
  { m: 10, d: 13, name: 'วันนวมินทรมหาราช', en: 'King Bhumibol Memorial Day', icon: '🕯', flag: TH },
  { m: 10, d: 23, name: 'วันปิยมหาราช', en: 'Chulalongkorn Day', icon: '🌼', flag: TH },
  { m: 10, d: 31, name: 'ハロウィン', en: 'Halloween', icon: '🎃', flag: JP },
  { m: 11, d: 3, name: '文化の日', en: 'Culture Day', icon: '🎨', flag: JP },
  { m: 11, d: 15, name: '七五三', en: 'Shichi-Go-San', icon: '👘', flag: JP },
  { m: 11, d: 23, name: '勤労感謝の日', en: 'Labor Thanksgiving Day', icon: '🙇', flag: JP },
  { m: 12, d: 5, name: 'วันพ่อ', en: 'Father\'s Day (Thailand)', icon: '💛', flag: TH },
  { m: 12, d: 10, name: 'วันรัฐธรรมนูญ', en: 'Constitution Day (Thailand)', icon: '📜', flag: TH },
  { m: 12, d: 25, name: 'クリスマス', en: 'Christmas', icon: '🎄', flag: JP },
  { m: 12, d: 31, name: '大晦日 · วันสิ้นปี', en: 'New Year\'s Eve', icon: '🔔', flag: `${JP}${TH}` },
]

// Lunar or astronomical dates, looked up for each year (Thai Buddhist days, equinoxes).
const DATED: Readonly<Record<string, Holiday>> = {
  '2027-02-06': { name: '春節 · ตรุษจีน', en: 'Chinese New Year', icon: '🧧', flag: TH },
  '2027-02-21': { name: 'วันมาฆบูชา', en: 'Makha Bucha', icon: '🪷', flag: TH },
  '2027-03-21': { name: '春分の日', en: 'Vernal Equinox Day', icon: '🌸', flag: JP },
  '2027-05-20': { name: 'วันวิสาขบูชา', en: 'Visakha Bucha', icon: '🪷', flag: TH },
  '2027-07-18': { name: 'วันอาสาฬหบูชา', en: 'Asahna Bucha', icon: '🪷', flag: TH },
  '2027-09-23': { name: '秋分の日', en: 'Autumnal Equinox Day', icon: '🍁', flag: JP },
  '2027-11-14': { name: 'ลอยกระทง', en: 'Loy Krathong', icon: '🪔', flag: TH },
}

// "The nth Monday of a month" holidays in Japan.
const MONDAYS: ReadonlyArray<Holiday & { m: number; n: number }> = [
  { m: 1, n: 2, name: '成人の日', en: 'Coming of Age Day', icon: '👘', flag: JP },
  { m: 7, n: 3, name: '海の日', en: 'Marine Day', icon: '🌊', flag: JP },
  { m: 9, n: 3, name: '敬老の日', en: 'Respect for the Aged Day', icon: '🍵', flag: JP },
  { m: 10, n: 2, name: 'スポーツの日', en: 'Sports Day', icon: '🏃', flag: JP },
]

const nthMonday = (year: number, month: number, n: number): number => {
  const weekday = new Date(year, month - 1, 1).getDay()
  return 1 + ((8 - weekday) % 7) + 7 * (n - 1)
}

const holidayAt = (d: Date): Holiday | null => {
  const m = d.getMonth() + 1
  const day = d.getDate()
  const dated = DATED[todayKey(d)]
  if (dated !== undefined) return dated
  const monday = MONDAYS.find(h => h.m === m && nthMonday(d.getFullYear(), m, h.n) === day)
  if (monday !== undefined) return monday
  return FIXED.find(h => h.m === m && h.d === day) ?? null
}

const nextHoliday = (d: Date): { holiday: Holiday; days: number } | null => {
  for (let days = 1; days <= 60; days += 1) {
    const later = new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
    const holiday = holidayAt(later)
    if (holiday !== null) return { holiday, days }
  }
  return null
}

// ---- Japanese word of the day (今日の言葉) ------------------------------------

const WORDS: ReadonlyArray<{ jp: string; romaji: string; en: string }> = [
  { jp: '頑張って', romaji: 'ganbatte', en: 'do your best!' },
  { jp: 'お疲れさま', romaji: 'otsukaresama', en: 'thanks for your hard work' },
  { jp: '一期一会', romaji: 'ichigo ichie', en: 'one time, one meeting: treasure this moment' },
  { jp: '改善', romaji: 'kaizen', en: 'continuous improvement' },
  { jp: '七転び八起き', romaji: 'nana korobi ya oki', en: 'fall seven times, stand up eight' },
  { jp: '木漏れ日', romaji: 'komorebi', en: 'sunlight filtering through leaves' },
  { jp: '生き甲斐', romaji: 'ikigai', en: 'a reason for being' },
  { jp: '侘び寂び', romaji: 'wabi-sabi', en: 'beauty in imperfection' },
  { jp: '物の哀れ', romaji: 'mono no aware', en: 'the gentle sadness of passing things' },
  { jp: '猫の手も借りたい', romaji: 'neko no te mo karitai', en: 'so busy I would borrow a cat\'s paw' },
  { jp: '大丈夫', romaji: 'daijōbu', en: 'it\'s okay / all right' },
  { jp: '少しずつ', romaji: 'sukoshi zutsu', en: 'little by little' },
  { jp: '根性', romaji: 'konjō', en: 'guts, grit' },
  { jp: '花より団子', romaji: 'hana yori dango', en: 'dumplings over flowers: substance over style' },
  { jp: '石の上にも三年', romaji: 'ishi no ue ni mo sannen', en: 'three years on a stone: patience wins' },
  { jp: '猿も木から落ちる', romaji: 'saru mo ki kara ochiru', en: 'even monkeys fall from trees' },
  { jp: '継続は力なり', romaji: 'keizoku wa chikara nari', en: 'persistence is power' },
  { jp: '初心', romaji: 'shoshin', en: 'beginner\'s mind' },
  { jp: '積ん読', romaji: 'tsundoku', en: 'buying books and never reading them' },
  { jp: '森林浴', romaji: 'shinrin-yoku', en: 'forest bathing' },
  { jp: '月見', romaji: 'tsukimi', en: 'moon viewing' },
  { jp: '花見', romaji: 'hanami', en: 'flower viewing' },
  { jp: '試行錯誤', romaji: 'shikō sakugo', en: 'trial and error' },
  { jp: '十人十色', romaji: 'jūnin toiro', en: 'ten people, ten colors: everyone is different' },
  { jp: '一石二鳥', romaji: 'isseki nichō', en: 'one stone, two birds' },
  { jp: '急がば回れ', romaji: 'isogaba maware', en: 'if in a hurry, take the long way' },
  { jp: '塵も積もれば山となる', romaji: 'chiri mo tsumoreba yama to naru', en: 'dust piles up into a mountain' },
  { jp: '笑う門には福来る', romaji: 'warau kado ni wa fuku kitaru', en: 'fortune comes to a smiling home' },
  { jp: 'よろしくお願いします', romaji: 'yoroshiku onegaishimasu', en: 'please treat me well / I\'m counting on you' },
  { jp: 'いただきます', romaji: 'itadakimasu', en: 'I humbly receive (before eating)' },
  { jp: '懐かしい', romaji: 'natsukashii', en: 'nostalgic, fondly remembered' },
  { jp: '可愛い', romaji: 'kawaii', en: 'cute' },
  { jp: '熊', romaji: 'kuma', en: 'bear 🐻' },
  { jp: '仲間', romaji: 'nakama', en: 'comrades, friends' },
  { jp: '本気', romaji: 'honki', en: 'seriously, for real' },
  { jp: '油断大敵', romaji: 'yudan taiteki', en: 'carelessness is the great enemy' },
  { jp: '温故知新', romaji: 'onko chishin', en: 'learn the new by studying the old' },
  { jp: '以心伝心', romaji: 'ishin denshin', en: 'heart-to-heart understanding' },
  { jp: '切磋琢磨', romaji: 'sessa takuma', en: 'friendly rivals polishing each other' },
  { jp: '一生懸命', romaji: 'isshōkenmei', en: 'with all one\'s might' },
]

const dayNumber = (d: Date): number => Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000)
const wordOfDay = (d: Date) => pick(WORDS, dayNumber(d) * 7 + 3)

// ---- Kanji of the day quiz (漢字クイズ) --------------------------------------

type Kanji = { k: string; hint: string; en: string; readings: readonly string[] }

// Each reading in romaji, followed by the same in hiragana; any one of them is a right answer.
const KANJI: readonly Kanji[] = [
  { k: '山', hint: '⛰', en: 'mountain', readings: ['yama', 'san', 'やま', 'さん'] },
  { k: '川', hint: '🏞', en: 'river', readings: ['kawa', 'sen', 'かわ', 'せん'] },
  { k: '花', hint: '🌼', en: 'flower', readings: ['hana', 'ka', 'はな', 'か'] },
  { k: '空', hint: '☁', en: 'sky', readings: ['sora', 'kuu', 'そら', 'くう'] },
  { k: '月', hint: '🌙', en: 'moon, month', readings: ['tsuki', 'getsu', 'gatsu', 'つき', 'げつ', 'がつ'] },
  { k: '日', hint: '☀', en: 'sun, day', readings: ['hi', 'nichi', 'jitsu', 'ひ', 'にち', 'じつ'] },
  { k: '火', hint: '🔥', en: 'fire', readings: ['hi', 'ka', 'ひ', 'か'] },
  { k: '水', hint: '💧', en: 'water', readings: ['mizu', 'sui', 'みず', 'すい'] },
  { k: '木', hint: '🌳', en: 'tree', readings: ['ki', 'moku', 'boku', 'き', 'もく', 'ぼく'] },
  { k: '金', hint: '🪙', en: 'gold, money', readings: ['kane', 'kin', 'かね', 'きん'] },
  { k: '雨', hint: '🌧', en: 'rain', readings: ['ame', 'u', 'あめ', 'う'] },
  { k: '雪', hint: '❄', en: 'snow', readings: ['yuki', 'setsu', 'ゆき', 'せつ'] },
  { k: '風', hint: '🌬', en: 'wind', readings: ['kaze', 'fuu', 'かぜ', 'ふう'] },
  { k: '桜', hint: '🌸', en: 'cherry blossom', readings: ['sakura', 'ou', 'さくら', 'おう'] },
  { k: '熊', hint: '🐻', en: 'bear', readings: ['kuma', 'yuu', 'くま', 'ゆう'] },
  { k: '犬', hint: '🐕', en: 'dog', readings: ['inu', 'ken', 'いぬ', 'けん'] },
  { k: '猫', hint: '🐈', en: 'cat', readings: ['neko', 'byou', 'ねこ', 'びょう'] },
  { k: '魚', hint: '🐟', en: 'fish', readings: ['sakana', 'uo', 'gyo', 'さかな', 'うお', 'ぎょ'] },
  { k: '鳥', hint: '🐦', en: 'bird', readings: ['tori', 'chou', 'とり', 'ちょう'] },
  { k: '海', hint: '🌊', en: 'sea', readings: ['umi', 'kai', 'うみ', 'かい'] },
  { k: '森', hint: '🌲', en: 'forest', readings: ['mori', 'shin', 'もり', 'しん'] },
  { k: '石', hint: '🪨', en: 'stone', readings: ['ishi', 'seki', 'いし', 'せき'] },
  { k: '星', hint: '⭐', en: 'star', readings: ['hoshi', 'sei', 'ほし', 'せい'] },
  { k: '夢', hint: '💭', en: 'dream', readings: ['yume', 'mu', 'ゆめ', 'む'] },
  { k: '愛', hint: '💗', en: 'love', readings: ['ai', 'あい'] },
  { k: '友', hint: '🤝', en: 'friend', readings: ['tomo', 'yuu', 'とも', 'ゆう'] },
  { k: '心', hint: '❤', en: 'heart, mind', readings: ['kokoro', 'shin', 'こころ', 'しん'] },
  { k: '力', hint: '💪', en: 'power', readings: ['chikara', 'ryoku', 'riki', 'ちから', 'りょく', 'りき'] },
  { k: '光', hint: '✨', en: 'light', readings: ['hikari', 'kou', 'ひかり', 'こう'] },
  { k: '春', hint: '🌷', en: 'spring', readings: ['haru', 'shun', 'はる', 'しゅん'] },
  { k: '夏', hint: '🍉', en: 'summer', readings: ['natsu', 'ka', 'なつ', 'か'] },
  { k: '秋', hint: '🍁', en: 'autumn', readings: ['aki', 'shuu', 'あき', 'しゅう'] },
  { k: '冬', hint: '⛄', en: 'winter', readings: ['fuyu', 'tou', 'ふゆ', 'とう'] },
  { k: '茶', hint: '🍵', en: 'tea', readings: ['cha', 'sa', 'ちゃ', 'さ'] },
  { k: '米', hint: '🍚', en: 'rice', readings: ['kome', 'bei', 'mai', 'こめ', 'べい', 'まい'] },
  { k: '本', hint: '📕', en: 'book, origin', readings: ['hon', 'moto', 'ほん', 'もと'] },
  { k: '車', hint: '🚗', en: 'car', readings: ['kuruma', 'sha', 'くるま', 'しゃ'] },
  { k: '駅', hint: '🚉', en: 'station', readings: ['eki', 'えき'] },
  { k: '神', hint: '⛩', en: 'god', readings: ['kami', 'shin', 'jin', 'かみ', 'しん', 'じん'] },
  { k: '王', hint: '👑', en: 'king', readings: ['ou', 'おう'] },
  { k: '姫', hint: '👸', en: 'princess', readings: ['hime', 'ki', 'ひめ', 'き'] },
  { k: '侍', hint: '⚔', en: 'samurai', readings: ['samurai', 'ji', 'さむらい', 'じ'] },
  { k: '雲', hint: '☁', en: 'cloud', readings: ['kumo', 'un', 'くも', 'うん'] },
  { k: '口', hint: '👄', en: 'mouth', readings: ['kuchi', 'kou', 'ku', 'くち', 'こう', 'く'] },
  { k: '手', hint: '✋', en: 'hand', readings: ['te', 'shu', 'て', 'しゅ'] },
]

const KANJI_TRIES = 3
const kanjiOfDay = (d: Date): Kanji => pick(KANJI, dayNumber(d) * 11 + 5)

// Long vowels typed any way (ō, ou, oo, o) count as the same answer.
const normalReading = (text: string): string =>
  text.trim().toLowerCase()
    .replace(/[āâ]/g, 'a').replace(/[ūû]/g, 'u').replace(/[ōô]/g, 'o').replace(/[ēê]/g, 'e').replace(/[īî]/g, 'i')
    .replace(/ou|oo/g, 'o').replace(/uu/g, 'u').replace(/ー/g, '')

type KanjiDay = { date: string; tries: number; solved: boolean }
const asKanjiDay = (v: unknown): KanjiDay | null =>
  v !== null && typeof v === 'object' && typeof (v as { date: unknown }).date === 'string'
    ? (v as KanjiDay)
    : null

// ---- What the bear is doing right now (tool reactions) ----------------------

const ACTS: Record<ActKind, { icon: string; verb: string }> = {
  search: { icon: '🔍', verb: 'searching for' },
  read: { icon: '📖', verb: 'reading' },
  edit: { icon: '⌨', verb: 'editing' },
  shell: { icon: '🖥', verb: 'running' },
  web: { icon: '🌐', verb: 'looking up' },
  memory: { icon: '🍯', verb: 'saving a memory note' },
  plan: { icon: '📝', verb: 'planning the next steps' },
  service: { icon: '🔌', verb: 'asking' },
  ask: { icon: '❓', verb: 'asking you something' },
}

const SEARCH_CMD = /^(rg|grep|egrep|fgrep|find|fd|ls|tree|ag|ack|locate)\b/
const READ_CMD = /^(cat|head|tail|less|more|jq|wc|bat|sed -n|nl)\b/
const baseName = (path: string): string => path.split('/').filter(Boolean).pop() ?? path
const clip = (text: string, n = 32): string => (text.length > n ? `${text.slice(0, n - 1)}…` : text)

// What a tool call is about: a kind and a short "what". Null for calls the bear does not show (Agent).
const classify = (input: Readonly<Record<string, unknown>>): { kind: ActKind; what: string } | null => {
  const tool = String(input.tool ?? '')
  const str = (key: string): string => (typeof input[key] === 'string' ? (input[key] as string) : '')
  const path = str('file_path') || str('notebook_path') || str('path')
  if (tool === 'Agent' || tool === 'Task') return null
  if (tool === 'AskUserQuestion') return { kind: 'ask', what: '' }
  if (tool === 'TodoWrite' || tool === 'ExitPlanMode') return { kind: 'plan', what: '' }
  if ((tool === 'Write' || tool === 'Edit') && path.includes('/memory/')) return { kind: 'memory', what: '' }
  if (tool === 'Grep' || tool === 'Glob') return { kind: 'search', what: `"${clip(str('pattern'), 24)}"` }
  if (tool === 'Read' || tool === 'Skill') return { kind: 'read', what: clip(path !== '' ? baseName(path) : str('skill')) }
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit' || tool === 'MultiEdit') return { kind: 'edit', what: clip(baseName(path)) }
  if (tool === 'WebFetch') return { kind: 'web', what: clip(str('url').replace(/^https?:\/\//, '').split('/')[0] ?? '') }
  if (tool === 'WebSearch') return { kind: 'web', what: `"${clip(str('query'), 24)}"` }
  if (tool === 'Bash') {
    const cmd = str('command').trim()
    if (SEARCH_CMD.test(cmd)) return { kind: 'search', what: clip(cmd, 28) }
    if (READ_CMD.test(cmd)) return { kind: 'read', what: clip(cmd, 28) }
    return { kind: 'shell', what: clip(cmd.split('\n')[0] ?? '', 28) }
  }
  if (tool.startsWith('mcp__claude-in-chrome__')) return { kind: 'web', what: 'in the browser' }
  if (tool.startsWith('mcp__')) return { kind: 'service', what: (tool.split('__')[1] ?? '').replace(/[_-]+/g, ' ') }
  return { kind: 'shell', what: tool }
}

// "🔍 tracking clues for "foo"" for this bear.
const actText = (bear: Bear, act: { kind: ActKind; what: string }): string => {
  const verb = BEAR_VERBS[bear.id]?.[act.kind] ?? ACTS[act.kind].verb
  return `${ACTS[act.kind].icon} ${verb}${act.what !== '' ? ` ${act.what}` : ''}`
}

// ---- Helper bears for subagents ---------------------------------------------

const REST_MS = 2 * 60 * 1000
const MAX_HELPERS_SHOWN = 3

// A met bear to help: the current bear's duo partner when you have met one, else any other met bear.
const pickHelper = async ($: EngineInterface, main: number, busy: readonly number[]): Promise<number> => {
  const met = asList(await $.store.get('met'))
  const counts = asCounts(await $.store.get('hearts'))
  const known = REGULAR.filter(i => {
    const id = (BEARS[i] as Bear).id
    return i !== main && !busy.includes(i) && (met.includes(id) || (counts[id] ?? 0) > 0)
  })
  const bear = pick(BEARS, main)
  const partners = known.filter(i => duoOf(bear, BEARS[i] as Bear) !== undefined)
  const pool = partners.length > 0 ? partners : known
  return pool.length > 0 ? pick(pool, Math.random() * pool.length) : main
}

const addHelper = async ($: EngineInterface, agentId: string, task: string): Promise<void> => {
  const main = await read($, companion)
  const now = await $.clock.now()
  const busy = (await read($, helpers)).filter(h => h.done === 0).map(h => h.bear)
  const index = await pickHelper($, main, busy)
  const bear = pick(BEARS, index)
  const mainBear = pick(BEARS, main)
  await update($, helpers, list => [
    ...list.filter(h => h.done === 0 || now - h.done < REST_MS),
    { agentId, bear: index, task: clip(task, 40), doing: '🚪 coming in', done: 0, ok: true },
  ])
  const duo = index !== main ? duoOf(mainBear, bear) : undefined
  const words = duo !== undefined ? `${duo.title} · 「${duo.lines[bear.id] ?? ''}」` : '「Leave it to me~」'
  const who = index === main ? `a shadow clone of ${nameOf(bear)}` : nameOf(bear)
  toast($, `🤝 ${nameOf(mainBear)} calls in ${who} ${bear.face} for "${clip(task, 40)}" ${words}`, { timeoutMs: 8000 })
  if (duo !== undefined) await award($, 'duo')
}

const helperDoing = async ($: EngineInterface, agentId: string, doing: string): Promise<void> => {
  await update($, helpers, list => list.map(h => (h.agentId === agentId && h.done === 0 ? { ...h, doing } : h)))
}

const finishHelper = async ($: EngineInterface, agentId: string, ok: boolean): Promise<void> => {
  const list = await read($, helpers)
  const helper = list.find(h => h.agentId === agentId && h.done === 0)
  if (helper === undefined) return
  const now = await $.clock.now()
  await update($, helpers, all => all.map(h => (h.agentId === agentId ? { ...h, done: now, ok, doing: ok ? '🍵 resting' : '💦 needs a break' } : h)))
  const bear = pick(BEARS, helper.bear)
  if (ok && helper.bear !== (await read($, companion))) {
    await editStore($, 'hearts', asCounts, c => ({ ...c, [bear.id]: (c[bear.id] ?? 0) + 1 }))
  }
  toast($, ok
    ? `🍵 ${bear.face} ${nameOf(bear)} finished "${helper.task}" and is having tea ♥+1`
    : `💦 ${bear.face} ${nameOf(bear)} could not finish "${helper.task}"…`, { timeoutMs: 6000 })
}

const pruneHelpers = async ($: EngineInterface): Promise<void> => {
  const now = await $.clock.now()
  const list = await read($, helpers)
  if (list.some(h => h.done > 0 && now - h.done >= REST_MS)) {
    await update($, helpers, all => all.filter(h => h.done === 0 || now - h.done < REST_MS))
  }
}

// ---- Waiting for you ---------------------------------------------------------

const WAIT_NOTIFY_MS = 30 * 1000

// ---- Context meter: the honey jar (and the other animals' food) ------------------

// 🍯▰▰▰▱▱ 58% for bears, 🦴 for dogs, 🐟 for cats, 🌾 for birds, 🥕 for rabbits. The GSD
// status line's scale and colours: green below 50%, yellow from 50%, orange from 65%, red from
// 80%; segments are counted down (floor), as GSD counts its bar.
const honeyJar = (percent: number | undefined): string => {
  const p = Math.max(0, Math.min(100, Math.round(percent ?? 0)))
  const filled = Math.min(5, Math.floor(p / 20))
  const color = p >= 80 ? '\x1b[31m' : p >= 65 ? '\x1b[38;5;208m' : p >= 50 ? '\x1b[33m' : '\x1b[32m'
  const note = p >= 80 ? ' almost full!' : ''
  return `${ANIMAL.food.icon}${color}${'▰'.repeat(filled)}${'▱'.repeat(5 - filled)} ${p}%${note}\x1b[0m`
}

// GSD writes its context figure for this session to $TMPDIR/claude-ctx-<session>.json (used_pct).
const gsdBridge = async ($: EngineInterface): Promise<number | undefined> => {
  try {
    const id = await $.session.id()
    const tmp = (await $.env.get('TMPDIR')) ?? '/tmp'
    const path = `${tmp.replace(/\/$/, '')}/claude-ctx-${id}.json`
    if (!(await $.fs.exists(path))) return undefined
    const used = (JSON.parse(await $.fs.read(path)) as { used_pct?: unknown }).used_pct
    return typeof used === 'number' ? used : undefined
  } catch {
    return undefined
  }
}

// Another status line's own context bar (the GSD status line's "██████░░░░ 58%"): its percentage, and the line without it.
const OTHER_METER = /\s?\x1b\[[0-9;]*m(?:💀 )?[█░]{10} (\d{1,3})%[^\x1b]*\x1b\[0m/
const takeMeter = (text: string): { text: string; percent: number | undefined } => {
  const found = OTHER_METER.exec(text)
  return found === null
    ? { text, percent: undefined }
    : { text: text.replace(OTHER_METER, ''), percent: Number.parseInt(found[1] ?? '', 10) }
}

const waitLine = (bear: Bear, why: string): string =>
  why === 'permission prompt'
    ? `🙋 May I? Please check the permission prompt~`
    : why === 'input needed'
      ? `❓ Your turn~ ${nameOf(bear)} is waiting for your answer`
      : `👀 Waiting for you (${why})`

// ---- Claude Code update check -----------------------------------------------

type UpdateCheck = { checkedAt: number; latest: string; how: string; channel: string }
const UPDATE_EVERY_MS = 6 * 60 * 60 * 1000

const asUpdate = (v: unknown): UpdateCheck | null =>
  v !== null && typeof v === 'object' && typeof (v as { latest: unknown }).latest === 'string'
    ? (v as UpdateCheck)
    : null

// 2.1.352 > 2.1.345, number by number.
const isNewer = (latest: string, current: string): boolean => {
  const a = latest.split(/[.-]/).map(n => Number.parseInt(n, 10))
  const b = current.split(/[.-]/).map(n => Number.parseInt(n, 10))
  for (let i = 0; i < 3; i += 1) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (Number.isNaN(x) || Number.isNaN(y)) return false
    if (x !== y) return x > y
  }
  return false
}

// Which way Claude Code was installed decides where to look and what to run.
const updateSource = async ($: EngineInterface): Promise<{ url: string; how: string; channel: string; read: (text: string) => string }> => {
  for (const root of ['/opt/homebrew/Caskroom', '/usr/local/Caskroom']) {
    for (const cask of ['claude-code@latest', 'claude-code']) {
      if (await $.fs.exists(`${root}/${cask}`).catch(() => false)) {
        return {
          url: `https://formulae.brew.sh/api/cask/${cask}.json`,
          how: `brew upgrade --cask ${cask}`,
          channel: `Homebrew ${cask}`,
          read: text => String((JSON.parse(text) as { version?: unknown }).version ?? ''),
        }
      }
    }
  }
  return {
    url: 'https://registry.npmjs.org/@anthropic-ai/claude-code',
    how: 'claude update',
    channel: 'npm latest',
    read: text => String((JSON.parse(text) as { 'dist-tags'?: { latest?: unknown } })['dist-tags']?.latest ?? ''),
  }
}

// Look up the newest Claude Code (at most every 6 hours) and say whether this one is behind.
const checkUpdate = async ($: EngineInterface, force = false): Promise<{ current: string; check: UpdateCheck | null; isBehind: boolean }> => {
  const current = (await $.session.version()).base?.replace(/-dev$/, '') ?? ''
  let check = asUpdate(await $.store.get('update'))
  const now = await $.clock.now()
  if (force || check === null || now - check.checkedAt > UPDATE_EVERY_MS) {
    try {
      const source = await updateSource($)
      const res = await $.http.fetch(source.url, { timeoutMs: 10000 })
      const latest = res.ok ? source.read(res.text) : ''
      if (/^\d+\.\d+\.\d+/.test(latest)) {
        check = { checkedAt: now, latest, how: source.how, channel: source.channel }
        await $.store.set('update', check)
      }
    } catch {
      // Offline or refused: try again next session.
    }
  }
  return { current, check, isBehind: check !== null && current !== '' && isNewer(check.latest, current) }
}

// ---- Bear duos --------------------------------------------------------------

const duoOf = (a: Bear, b: Bear): Duo | undefined =>
  DUOS.find(d => (d.a === a.id && d.b === b.id) || (d.a === b.id && d.b === a.id))

// ---- Achievements (実績) ----------------------------------------------------

type Badge = { id: string; icon: string; jp: string; en: string; how: string }

const BADGES: readonly Badge[] = [
  { id: 'first_task', icon: '🐾', jp: '初めの一歩', en: 'First Step', how: 'Finish your first task with a bear' },
  { id: 'tasks_100', icon: '💯', jp: '百人力', en: 'Hundred Tasks', how: 'Finish 100 tasks in total' },
  { id: 'best_friends', icon: '💖', jp: '親友', en: 'Best Friends', how: 'Finish 100 tasks with one bear' },
  { id: 'family', icon: '🐻', jp: 'くまの仲間', en: 'Bear Family', how: 'Get every bear to Lv.3' },
  { id: 'lv_50', icon: '🏅', jp: '絆の証', en: 'Proof of Bond', how: 'Reach Lv.50 with one bear' },
  { id: 'lv_100', icon: '🌈', jp: '虹の絆', en: 'Rainbow Bond', how: 'Reach Lv.100 with one bear' },
  { id: 'all_bears', icon: '🎪', jp: '全員集合', en: 'Everyone Gathered', how: 'Work with every bear at least once' },
  { id: 'first_sr', icon: '🌸', jp: '桜吹雪', en: 'Sakura Storm', how: 'Find an SR bear' },
  { id: 'first_ssr', icon: '👑', jp: '金の熊', en: 'Golden Bear', how: 'Find an SSR bear' },
  { id: 'duo', icon: '🤝', jp: '名コンビ', en: 'Great Duo', how: 'Have a bear duo open at the same time' },
  { id: 'streak_7', icon: '🔥', jp: '七日連続', en: '7-Day Streak', how: 'Open Claude Code 7 days in a row' },
  { id: 'night_owl', icon: '🦉', jp: '夜更かし', en: 'Midnight Coder', how: 'Finish a task between 2:00 and 5:00' },
  { id: 'early_bird', icon: '🐓', jp: '早起き', en: 'Early Bird', how: 'Finish a task between 5:00 and 7:00' },
  { id: 'marathon', icon: '🏃', jp: 'マラソン', en: 'Marathon', how: 'Finish one task that took 10 minutes or more' },
  { id: 'holiday', icon: '🎌', jp: '祝日出勤', en: 'Holiday Worker', how: 'Finish a task on a Japanese or Thai holiday' },
  { id: 'daikichi', icon: '🎋', jp: '大吉', en: 'Lucky Day', how: 'Draw 大吉 from the omikuji' },
  { id: 'kyo', icon: '🌧', jp: '凶でも笑顔', en: 'Smile Through Bad Luck', how: 'Draw 凶 from the omikuji' },
  { id: 'triple', icon: '🌈', jp: '三連大吉', en: 'Triple Blessing', how: 'Draw 大吉 three days in a row' },
  { id: 'kanji_1', icon: '✏', jp: '漢字デビュー', en: 'Kanji Debut', how: 'Answer the kanji quiz right' },
  { id: 'kanji_10', icon: '🎓', jp: '漢字博士', en: 'Kanji Scholar', how: 'Answer the kanji quiz right 10 times' },
]

const award = async ($: EngineInterface, id: string): Promise<void> => {
  const badge = BADGES.find(b => b.id === id)
  if (badge === undefined) return
  let isNew = false
  await editStore($, 'badges', asList, have => {
    isNew = !have.includes(id)
    return isNew ? [...have, id] : have
  })
  if (isNew) {
    toast($, `🏆 実績解除! ${badge.icon} ${badge.jp} · ${badge.en}`, { timeoutMs: 8000 })
  }
}

// Remember a bear this person has worked with, for "Everyone Gathered".
const meet = async ($: EngineInterface, bear: Bear): Promise<void> => {
  const met = await editStore($, 'met', asList, list => (list.includes(bear.id) ? list : [...list, bear.id]))
  if (met !== null && BEARS.filter(b => !isRoyal(b)).every(b => met.includes(b.id))) {
    await award($, 'all_bears')
  }
}

// Record today's visit and award the streak.
const visit = async ($: EngineInterface): Promise<number> => {
  const today = new Date()
  const days = await editStore($, 'days', asList, list =>
    list.includes(todayKey(today)) ? list : [...list, todayKey(today)].slice(-90),
  )
  let streak = 0
  for (let back = 0; back < 90; back += 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back)
    if (days !== null && days.includes(todayKey(day))) streak += 1
    else break
  }
  if (streak >= 7) await award($, 'streak_7')
  return streak
}

// Find a duo partner among the other open sessions.
const partnerIn = (all: Sessions, me: string, mine: number, now: number): number => {
  const myBear = pick(BEARS, mine)
  for (const [id, info] of Object.entries(all)) {
    if (id !== me && now - info.seen < ALIVE_MS && duoOf(myBear, pick(BEARS, info.bear)) !== undefined) {
      return info.bear
    }
  }
  return -1
}

// ---- Automatic backup (iCloud Drive) ------------------------------------------
// Progress lives in the plugin store on this Mac. A copy is kept in iCloud Drive and
// merged back at every session start, so a new laptop, a reinstall or a moved mod
// folder picks up where it left off. Merging only ever adds: the higher heart count
// per bear, and the union of badges, met bears, days and rare finds.

export type Backup = {
  savedAt: number
  hearts: Record<string, number>
  badges: string[]
  met: string[]
  days: string[]
  found: string[]
  kichi: { date: string; streak: number } | null
  omikuji: Drawn | null
  pinned: number | null
  kanjiSolved: number
  // The look: the chosen animal and the nicknames (left out while they are the defaults).
  animal?: AnimalId
  nicknames?: Record<string, string>
  sig?: string
}

// The animal and nicknames are signed only when there are any, so a backup from before
// they existed keeps its signature.
export const signBackup = (b: Backup): string => {
  const nicks = Object.entries(b.nicknames ?? {}).sort(([x], [y]) => (x < y ? -1 : 1))
  const look = (b.animal !== undefined && b.animal !== 'bear') || nicks.length > 0 ? `|${JSON.stringify([b.animal ?? 'bear', nicks])}` : ''
  return digest(`backup:${canonical(b)}|${JSON.stringify([b.savedAt, b.kichi, b.omikuji, b.pinned])}${look}`)
}

const LOCAL_WHERE = '~/.mofumofu-no-mori (this Mac only)'
const ICLOUD_WHERE = 'iCloud Drive › Claude Mofumofu'
const OLD_WHERE = 'the kuma-no-mori backup (before the rename)'

// Where the backup lives: iCloud Drive when this Mac has it, and always a local copy as well,
// so a refused iCloud write (macOS privacy settings, or iCloud busy syncing) never loses progress.
// The backups from when the plugin was called kuma-no-mori are read (never written), so that
// progress carries over to mofumofu-no-mori.
type BackupFile = { path: string; where: string; old?: boolean }
const backupFiles = async ($: EngineInterface): Promise<BackupFile[]> => {
  const home = await $.env.get('HOME')
  if (home === undefined || home === '') return []
  const files: BackupFile[] = []
  const icloud = `${home}/Library/Mobile Documents/com~apple~CloudDocs`
  if (await $.fs.exists(icloud).catch(() => false)) {
    files.push({ path: `${icloud}/Claude Mofumofu/mofumofu-no-mori-backup.json`, where: ICLOUD_WHERE })
    files.push({ path: `${icloud}/Claude Kuma/kuma-no-mori-backup.json`, where: OLD_WHERE, old: true })
  }
  files.push({ path: `${home}/.mofumofu-no-mori/backup.json`, where: LOCAL_WHERE })
  files.push({ path: `${home}/.kuma-no-mori/backup.json`, where: OLD_WHERE, old: true })
  return files
}

const asKichi = (v: unknown): { date: string; streak: number } | null =>
  v !== null && typeof v === 'object' && typeof (v as { date: unknown }).date === 'string'
    ? (v as { date: string; streak: number })
    : null

const union = (a: string[], b: string[]): string[] => [...new Set([...a, ...b])]
const later = <T extends { date: string },>(a: T | null, b: T | null): T | null =>
  a === null ? b : b === null ? a : a.date >= b.date ? a : b

const readBackup = async ($: EngineInterface, path: string): Promise<Backup | null> => {
  try {
    if (!(await $.fs.exists(path))) return null
    const raw = JSON.parse(await $.fs.read(path)) as Partial<Backup>
    const backup: Backup = {
      savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : 0,
      hearts: asCounts(raw.hearts),
      badges: asList(raw.badges),
      met: asList(raw.met),
      days: asList(raw.days),
      found: asList(raw.found),
      kichi: asKichi(raw.kichi),
      omikuji: asDrawn(raw.omikuji),
      pinned: typeof raw.pinned === 'number' ? raw.pinned : null,
      kanjiSolved: typeof raw.kanjiSolved === 'number' ? raw.kanjiSolved : 0,
      ...(raw.animal !== undefined ? { animal: animalOf(raw.animal).id } : {}),
      ...(raw.nicknames !== undefined ? { nicknames: asNicknames(raw.nicknames) } : {}),
    }
    // A backup without a matching signature was edited by hand (or is not ours): ignore it.
    if (typeof raw.sig !== 'string' || raw.sig !== signBackup(backup)) return null
    return { ...backup, ...cleanProgress(backup) }
  } catch {
    return null
  }
}

// Paths whose write already failed in this session, so the warning shows once and not every turn.
const warned = new Set<string>()

// Merge each backup into the store, then write the merged result back to every backup.
const syncBackup = async ($: EngineInterface): Promise<Map<string, string>> => {
  const failed = new Map<string, string>()
  try {
    const files = await backupFiles($)
    if (files.length === 0) return failed
    for (const file of files) {
      const saved = await readBackup($, file.path).catch(() => null)
      if (saved === null) continue
      await editStore($, 'hearts', asCounts, mine => {
        const merged = { ...mine }
        for (const [bear, n] of Object.entries(saved.hearts)) merged[bear] = Math.max(merged[bear] ?? 0, n)
        return merged
      })
      await editStore($, 'badges', asList, mine => union(mine, saved.badges))
      await editStore($, 'met', asList, mine => union(mine, saved.met))
      await editStore($, 'days', asList, mine => union(mine, saved.days).sort().slice(-90))
      await editStore($, 'found', asList, mine => union(mine, saved.found))
      await editStore($, 'kichi', asKichi, mine => later(mine, saved.kichi))
      await editStore($, 'omikuji', asDrawn, mine => later(mine, saved.omikuji))
      await editStore($, 'kanjiSolved', v => (typeof v === 'number' ? v : 0), mine => Math.max(mine, saved.kanjiSolved))
      // A pin comes back only from the current backups: /kuma random never rewrites the old ones.
      if (file.old !== true && typeof (await $.store.get('pinned')) !== 'number' && saved.pinned !== null && saved.savedAt > 0) {
        await $.store.set('pinned', saved.pinned)
      }
      // The look comes from a backup only into a store that has none yet (a new Mac, a
      // reinstall): after that the store decides, so a removed nickname stays removed.
      if (saved.nicknames !== undefined && (await $.store.get('nicknames')) === undefined) await $.store.set('nicknames', saved.nicknames)
      if (saved.animal !== undefined && (await $.store.get('animal')) === undefined) await $.store.set('animal', saved.animal)
    }
    const hearts = asCounts(await $.store.get('hearts'))
    const badges = asList(await $.store.get('badges'))
    const met = asList(await $.store.get('met'))
    const days = asList(await $.store.get('days'))
    const found = asList(await $.store.get('found'))
    const kichi = asKichi(await $.store.get('kichi'))
    const omikuji = asDrawn(await $.store.get('omikuji'))
    const pinnedRaw = await $.store.get('pinned')
    const pinned = typeof pinnedRaw === 'number' ? pinnedRaw : null
    const solvedRaw = await $.store.get('kanjiSolved')
    const animal = animalOf(await $.store.get('animal')).id
    const nicknames = asNicknames(await $.store.get('nicknames'))

    const backup: Backup = {
      savedAt: await $.clock.now(),
      hearts: hearts ?? {},
      badges: badges ?? [],
      met: met ?? [],
      days: days ?? [],
      found: found ?? [],
      kichi: kichi ?? null,
      omikuji: omikuji ?? null,
      pinned,
      kanjiSolved: typeof solvedRaw === 'number' ? solvedRaw : 0,
      ...(animal !== 'bear' ? { animal } : {}),
      ...(Object.keys(nicknames).length > 0 ? { nicknames } : {}),
    }
    const text = JSON.stringify({ ...backup, sig: signBackup(backup) }, null, 2)
    for (const file of files.filter(f => f.old !== true)) {
      try {
        await $.fs.write(file.path, text)
        warned.delete(file.path)
      } catch (error) {
        failed.set(file.path, String(error))
        if (!warned.has(file.path)) {
          warned.add(file.path)
          const more = file.where === ICLOUD_WHERE ? ' (the local copy in ~/.mofumofu-no-mori is still saved)' : ''
          $.ui.log(`mofumofu-no-mori: could not write the backup to ${file.where}${more}: ${String(error)}`)
        }
      }
    }
  } catch (error) {
    $.ui.log(`mofumofu-no-mori backup skipped: ${String(error)}`)
  }
  return failed
}

const switchTo = async ($: EngineInterface, index: number, rare?: number) => {
  const bear = pick(BEARS, index)
  const r = bear.tier ?? rare ?? 0
  await update($, companion, () => index)
  await update($, rarity, () => r)
  await update($, mood, () => 'idle')
  const f = await loadFriend($, bear)
  await update($, friend, () => f)
  const me = await $.session.id()
  const all = await setMine($, me, { bear: index, rarity: r })
  const now = await $.clock.now()
  await update($, partner, () => partnerIn(all, me, index, now))
  await meet($, bear)
  return bear
}

// Has this regular bear been met (by chance in a session start) already?
const hasMet = async ($: EngineInterface, bear: Bear): Promise<boolean> =>
  asList(await $.store.get('met')).includes(bear.id) || (asCounts(await $.store.get('hearts'))[bear.id] ?? 0) > 0

// A random bear you already have, other than the one you have now: a met regular bear
// in its normal form, or any SR/SSR form (royals included) you have found. Never a new bear:
// new bears only appear by chance when a session starts.
const randomOwned = async ($: EngineInterface, index: number, rare: number): Promise<{ index: number; rare: number }> => {
  const met = asList(await $.store.get('met'))
  const counts = asCounts(await $.store.get('hearts'))
  const found = asList(await $.store.get('found'))
  const pool: { index: number; rare: number }[] = []
  BEARS.forEach((b, i) => {
    if (!isRoyal(b) && (met.includes(b.id) || (counts[b.id] ?? 0) > 0)) pool.push({ index: i, rare: 0 })
    RARE.forEach((form, r) => {
      if (r > 0 && found.includes(`${b.id}:${form.tag}`) && (!isRoyal(b) || (b.tier ?? 0) === r)) pool.push({ index: i, rare: r })
    })
  })
  const others = pool.filter(o => !(o.index === index && o.rare === rare))
  if (others.length === 0) return { index, rare }
  return pick(others, Math.random() * others.length)
}

// ---- The mod ----------------------------------------------------------------

export const register: Register = on => {
  let tick = 0
  let hadError = false
  // The newer Claude Code version this one is behind, once the update check found one.
  let behind: UpdateCheck | null = null
  const noteUpdate = (result: { current: string; check: UpdateCheck | null; isBehind: boolean }) => {
    const wasBehind = behind !== null && behind.latest === result.check?.latest
    behind = result.isBehind ? result.check : null
    return result.isBehind && !wasBehind
  }
  let startedAt = 0

  on('session.start', async ($, e, next) => {
    if (!(await verifyStore($))) {
      toast($, '🌲 Your bear progress was edited outside the forest, so it was put back from your last backup ʕ•ᴥ•ʔ', { timeoutMs: 10000 })
    }
    await syncBackup($)
    await reseal($)
    await loadLook($)
    await registerCommands($)
    const me = await $.session.id()
    const cwd = await $.session.cwd()
    const pinnedRaw = await $.store.get('pinned')
    const pinned = typeof pinnedRaw === 'number' ? pinnedRaw : -1
    const lastRaw = await $.store.get('last')
    const last = typeof lastRaw === 'number' ? lastRaw : -1
    const hour = new Date().getHours()
    await $.store.delete('companion')

    let chosen = -1
    let rare = 0
    let isNew = false
    await editSessions($, (all, now) => {
      const mine = all[me]
      if (mine !== undefined) {
        // A reload of this same session keeps its bear.
        chosen = mine.bear
        rare = mine.rarity ?? 0
        return { ...all, [me]: { ...mine, seen: now } }
      }
      isNew = true
      if (pinned >= 0) {
        chosen = pinned
      } else {
        const busy = new Set(
          Object.entries(all)
            .filter(([id, info]) => id !== me && now - info.seen < ALIVE_MS)
            .map(([, info]) => info.bear),
        )
        const every = [...REGULAR]
        const tiers = [every.filter(i => i !== last && !busy.has(i)), every.filter(i => i !== last), every]
        const pool = [...(tiers.find(t => t.length > 0) ?? every)]
        // Some bears like a time of day (their "favor" hours): they come three times as often then.
        for (const i of [...pool]) {
          if (isFavored(BEARS[i] as Bear, hour)) pool.push(i, i)
        }
        chosen = pick(pool, Math.random() * pool.length)
      }
      rare = rollRarity()
      if (rare > 0 && Math.random() < ROYAL_SHARE) {
        // A royal bear of this tier steps in.
        const royals = ROYALS.filter(i => (BEARS[i] as Bear).tier === rare)
        if (royals.length > 0) chosen = pick(royals, Math.random() * royals.length)
      }
      return { ...all, [me]: { bear: chosen, rarity: rare, cwd, startedAt: now, seen: now } }
    })
    if (chosen < 0) {
      chosen = pick(REGULAR, Math.random() * REGULAR.length)
    }
    const bear = pick(BEARS, chosen)
    await $.store.set('last', chosen)
    await update($, companion, () => chosen)
    await update($, rarity, () => rare)
    await update($, mood, () => 'idle')
    const f = await loadFriend($, bear)
    await update($, friend, () => f)
    const drawn = asDrawn(await $.store.get('omikuji'))
    await update($, fortune, () => (drawn !== null && drawn.date === todayKey(new Date()) ? drawn.rank : null))

    if (isNew && rare > 0) {
      const key = `${bear.id}:${pick(RARE, rare).tag}`
      await editStore($, 'found', asList, found => (found.includes(key) ? found : [...found, key]))
      toast($, `✨ ${pick(RARE, rare).tag}! ${kanaOf(bear, rare)} ${faceOf(bear, rare)} appeared! ✨`, { timeoutMs: 8000 })
      await award($, rare === 2 ? 'first_ssr' : 'first_sr')
    }
    await meet($, bear)
    await visit($)

    // A duo partner open in another session?
    const checkPartner = async (all: Sessions, isFirst: boolean) => {
      const mine = await read($, companion)
      const before = await read($, partner)
      const found = partnerIn(all, me, mine, await $.clock.now())
      await update($, partner, () => found)
      if (found >= 0 && (found !== before || isFirst)) {
        const duo = duoOf(pick(BEARS, mine), pick(BEARS, found))
        if (duo !== undefined) {
          const other = pick(BEARS, found)
          toast($, `${duo.title} · ${other.face} ${nameOf(other)}: 「${duo.lines[other.id] ?? ''}」`, { timeoutMs: 8000 })
          await award($, 'duo')
        }
      }
    }
    await checkPartner(asSessions(await $.store.get('sessions')), true)

    // Claude Code update: checked in the background, at most every 6 hours.
    void checkUpdate($).then(result => {
      if (noteUpdate(result) && result.check !== null) {
        toast($, `🆙 Claude Code ${result.check.latest} is out (you have ${result.current}) · run: ${result.check.how}`, { timeoutMs: 12000 })
      }
    }).catch(() => undefined)

    // Check in every minute so other sessions can list this one.
    $.clock.every(HEARTBEAT_MS, () => {
      void loadLook($).then(() => registerCommands($)).catch(() => undefined)
      void setMine($, me, {}).then(all => checkPartner(all, false))
      void pruneHelpers($).catch(() => undefined)
      void checkUpdate($).then(result => {
        if (noteUpdate(result) && result.check !== null) {
          toast($, `🆙 Claude Code ${result.check.latest} is out (you have ${result.current}) · run: ${result.check.how}`, { timeoutMs: 12000 })
        }
      }).catch(() => undefined)
    })

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    await editSessions($, all => {
      const { [e.sessionId]: _gone, ...rest } = all
      return rest
    })

    return next(e)
  }).catch(($, e, next) => next(e))

  // One answer for every name: /mofu, and each animal's own command.
  for (const name of COMMAND_NAMES) on('command.run', { command: name }, async ($, e) => {
    const words = e.args.trim().toLowerCase().split(/\s+/)
    // /mofu cat: the quick way to switch animals (the same as /kuma animal cat).
    // The plurals (/mofu bears, /mofu cats) still list your friends.
    const one = words[0] ?? ''
    const isQuickSwitch = e.command === COMMON_CMD && words.length === 1 && findAnimal(one) !== undefined && !ANIMALS.some(a => a.words === one)
    const [verb = '', arg = ''] = isQuickSwitch ? ['animal', words[0] ?? ''] : words
    const me = await $.session.id()
    await loadLook($)
    await registerCommands($)
    const say = (text: string) => ({ text: T(text), isTextDisplayOnly: true as const })

    // /kuma animal [bear|dog|cat|bird|rabbit]: what every character looks like. Only the look:
    // the collection, hearts and nicknames stay the same.
    if (verb === 'animal' || verb === 'animals') {
      const bear = pick(BEARS, await read($, companion))
      const base = FOREST_DATA.bears.find(b => b.id === bear.id) ?? bear
      if (arg === '') {
        const rows = ANIMALS.map(a =>
          `  ${a.id === ANIMAL.id ? '▸' : ' '} ${a.icon} ${a.id.padEnd(7)} ${animalize(a, base.face)}  ${animalize(a, base.kana)}   /kuma animal ${a.id}`)
        return { text: [`🐾 Choose your animal (now ${ANIMAL.icon} ${ANIMAL.word})`, ...rows, '', '  Quick: /mofu cat · /mofu dog · …   Only the look changes: your collection, hearts and nicknames stay.'].join('\n'), isTextDisplayOnly: true as const }
      }
      const animal = findAnimal(arg)
      if (animal === undefined) {
        return { text: `Which animal? ${ANIMALS.map(a => `${a.icon} ${a.id}`).join(' · ')}`, isTextDisplayOnly: true as const }
      }
      await $.store.set('animal', animal.id)
      applyAnimal(animal)
      await registerCommands($)
      await syncBackup($)
      const now = pick(BEARS, await read($, companion))
      const r = await read($, rarity)
      return say(`${animal.icon} Everyone in the forest is a ${animal.word} now! ${faceOf(now, r)} ${kanaOf(now, r)}\n   Your command is /kuma now (/mofu always works too) · the context meter fills with ${animal.food.icon} ${animal.food.noun}`)
    }

    // /kuma nickname <name> <nickname>: name a character you have (- to remove it).
    // /kuma nicknames: the names you gave.
    if (verb === 'nickname' || verb === 'nick' || verb === 'nicknames') {
      const raw = e.args.trim().split(/\s+/).slice(2).join(' ')
      const counts = asCounts(await $.store.get('hearts'))
      const met = asList(await $.store.get('met'))
      const found = asList(await $.store.get('found'))
      if (verb === 'nicknames' || arg === '') {
        const rows = Object.entries(NICKNAMES).map(([id, nick]) => {
          const bear = BEARS.find(b => b.id === id) as Bear
          return `  🏷 「${nick}」  ${bear.face}  ${bear.kana}`
        })
        return say([
          `🏷 Nicknames ${rows.length > 0 ? `(${rows.length})` : ''}`,
          ...(rows.length > 0 ? rows : ['  none yet']),
          '',
          '  /kuma nickname <name> <nickname> · give one   /kuma nickname <name> - · remove it',
        ].join('\n'))
      }
      const index = findBear(arg)
      if (index < 0) return say(`There is no "${arg}" in the forest. See the names with /kuma bears`)
      const bear = pick(BEARS, index)
      const isGot = isRoyal(bear)
        ? found.some(k => k.startsWith(`${bear.id}:`))
        : met.includes(bear.id) || (counts[bear.id] ?? 0) > 0
      if (!isGot) return say(`🔒 Meet this one first: only characters you have can get a nickname~ ʕ•ᴥ•ʔ`)
      if (raw === '-' || raw === '') {
        if (raw === '' ) return say(`What should ${nameOf(bear)} be called? /kuma nickname ${arg} <nickname>`)
        await editStore($, 'nicknames', asNicknames, mine => Object.fromEntries(Object.entries(mine).filter(([id]) => id !== bear.id)))
        await loadLook($)
        await syncBackup($)
        return say(`🏷 ${bear.face} ${bear.kana} has no nickname now.`)
      }
      const nick = cleanNickname(raw)
      if (nick === '') return say(`That nickname has nothing left after removing special characters. Try letters, numbers or emoji.`)
      await editStore($, 'nicknames', asNicknames, mine => ({ ...mine, [bear.id]: nick }))
      await loadLook($)
      await syncBackup($)
      return say(`🏷 ${bear.face} ${bear.kana} is now called 「${nick}」~ ${nick.length >= NICK_MAX ? '(cut to 16 characters)' : '♪'}`)
    }

    if (verb === 'sessions' || verb === 'list') {
      const now = await $.clock.now()
      const all = asSessions(await $.store.get('sessions'))
      const open = Object.entries(all)
        .filter(([id, info]) => id === me || now - info.seen < ALIVE_MS)
        .sort(([, a], [, b]) => a.startedAt - b.startedAt)
      const rows = open.map(([id, info]) => {
        const bear = pick(BEARS, info.bear)
        const r = info.rarity ?? 0
        const mark = id === me ? '▸' : ' '
        const tag = id === me ? '  ← this session' : ''
        return `${mark} ${faceOf(bear, r)}  ${kanaOf(bear, r)}${tagOf(r)}  ${home(info.cwd)}  · started ${ago(now - info.startedAt)} · ${id.slice(0, 8)}${tag}`
      })
      const talk: string[] = []
      open.forEach(([, a], i) => {
        open.slice(i + 1).forEach(([, b]) => {
          const bearA = pick(BEARS, a.bear)
          const bearB = pick(BEARS, b.bear)
          const duo = duoOf(bearA, bearB)
          if (duo !== undefined) {
            talk.push('', `💬 ${duo.title}`, `   ${bearA.face} 「${duo.lines[bearA.id] ?? ''}」`, `   ${bearB.face} 「${duo.lines[bearB.id] ?? ''}」`)
          }
        })
      })
      return say([`🏯 Open kuma sessions (${open.length}):`, ...rows, ...talk].join('\n'))
    }

    // /kuma bears: the bears you have met, with every form you can call.
    if (verb === 'names' || verb === 'help' || verb === 'friends' || ANIMALS.some(a => a.words === verb)) {
      const counts = asCounts(await $.store.get('hearts'))
      const met = asList(await $.store.get('met'))
      const found = asList(await $.store.get('found'))
      const current = await read($, companion)
      const currentRare = await read($, rarity)
      const name = (bear: Bear) => CMD_NAME[bear.id] ?? bear.id
      const aliases = (bear: Bear) => {
        const names = Object.entries(BEAR_ARGS).filter(([n, id]) => id === bear.id && n !== name(bear)).map(([n]) => n)
        return names.length > 0 ? `  (also: ${names.join(', ')})` : ''
      }
      const got = (bear: Bear) => isRoyal(bear)
        ? found.includes(`${bear.id}:${pick(RARE, bear.tier ?? 0).tag}`)
        : met.includes(bear.id) || (counts[bear.id] ?? 0) > 0
      const rows = (list: { bear: Bear; i: number }[]) => list.flatMap(({ bear, i }) => {
        const here = (r: number) => (i === current && (isRoyal(bear) || r === currentRare) ? '▸' : ' ')
        const out = [`${here(0)} /kuma ${name(bear).padEnd(11)} ${bear.face}  ${nameOf(bear)}${aliases(bear)}`]
        if (!isRoyal(bear)) {
          for (const r of [1, 2]) {
            const tag = pick(RARE, r).tag
            if (found.includes(`${bear.id}:${tag}`)) {
              out.push(`${here(r)} /kuma ${`${name(bear)} ${tag.toLowerCase()}`.padEnd(11)} ${faceOf(bear, r)}  ${kanaOf(bear, r)}${tagOf(r)}`)
            }
          }
        }
        return out
      })
      const all = BEARS.map((bear, i) => ({ bear, i }))
      const regular = all.filter(({ bear }) => !isRoyal(bear))
      const royal = all.filter(({ bear }) => isRoyal(bear))
      const haveRegular = regular.filter(({ bear }) => got(bear))
      const haveRoyal = royal.filter(({ bear }) => got(bear))
      const hidden = all.length - haveRegular.length - haveRoyal.length
      return say([
        `🐻 Your bears for /kuma <bear>  ${haveRegular.length + haveRoyal.length}/${all.length}`,
        ...rows(haveRegular),
        ...(haveRoyal.length > 0 ? ['', '🏰 Royal bears', ...rows(haveRoyal)] : []),
        ...(hidden > 0 ? ['', `  ❓ ${hidden} more bears are waiting to be met by chance when a session starts`] : []),
        '',
        '  /kuma <bear> sr · /kuma <bear> ssr call a sakura/gold version you have found',
        '  /kuma next · random bear you have   /kuma pin <bear> · every session   /kuma random · back to random',
        '  /kuma animal <bear|dog|cat|bird|rabbit> · change the look   /kuma nickname <name> <nickname> · name a friend',
      ].join('\n'))
    }

    // /kuma alone: every bear you have, with its rank and friendship level.
    if (verb === '' || verb === 'mine' || verb === 'me') {
      const counts = asCounts(await $.store.get('hearts'))
      const met = asList(await $.store.get('met'))
      const found = asList(await $.store.get('found'))
      const current = await read($, companion)
      const tierTag = (b: Bear) => pick(RARE, b.tier ?? 0).tag
      const got = (b: Bear) => isRoyal(b)
        ? found.includes(`${b.id}:${tierTag(b)}`) || (counts[b.id] ?? 0) > 0
        : met.includes(b.id) || (counts[b.id] ?? 0) > 0
      const line = (bear: Bear, i: number) => {
        const tasks = counts[bear.id] ?? 0
        const lvl = levelFor(tasks)
        const color = pick(HEART_ROWS, rowOf(lvl)).name
        const forms = isRoyal(bear)
          ? ''
          : `${found.includes(`${bear.id}:SR`) ? ' 🌸' : ''}${found.includes(`${bear.id}:SSR`) ? ' 👑' : ''}`
        return `${i === current ? '▸' : ' '} ${bear.face}  ${nameOf(bear)}${forms}   ${heartsBar(lvl)} Lv.${lvl} ${color} · ${progressOf({ tasks, level: lvl })}`
      }
      const section = (title: string, list: { bear: Bear; i: number }[]) => {
        const have = list.filter(({ bear }) => got(bear))
          .sort((a, b) => (counts[b.bear.id] ?? 0) - (counts[a.bear.id] ?? 0))
        const missing = list.length - have.length
        return [
          `${title}  ${have.length}/${list.length}`,
          ...have.map(({ bear, i }) => line(bear, i)),
          ...(missing > 0 ? [`  ❓ ×${missing} not met yet`] : []),
        ]
      }
      const all = BEARS.map((bear, i) => ({ bear, i }))
      const total = Object.values(counts).reduce((sum, n) => sum + n, 0)
      const owned = all.filter(({ bear }) => got(bear)).length
      return say([
        `🐻 My bears ${owned}/${BEARS.length} · ${total} tasks together`,
        '',
        ...section('👑 SSR', all.filter(({ bear }) => bear.tier === 2)),
        '',
        ...section('🌸 SR', all.filter(({ bear }) => bear.tier === 1)),
        '',
        ...section('🐻 Bears', all.filter(({ bear }) => !isRoyal(bear))),
        '',
        '  🌸/👑 after a name = its sakura/gold version found · ▸ = this session',
        '  /kuma next · /kuma <bear> · /kuma collection · /kuma badges',
      ].join('\n'))
    }

    if (verb === 'stats' || verb === 'friends') {
      const counts = asCounts(await $.store.get('hearts'))
      const current = await read($, companion)
      const found = asList(await $.store.get('found'))
      const rows = BEARS.map((bear, i) => ({ bear, i, tasks: counts[bear.id] ?? 0 }))
        .filter(({ bear, tasks }) => !isRoyal(bear) || tasks > 0 || found.some(k => k.startsWith(`${bear.id}:`)))
        .sort((a, b) => b.tasks - a.tasks)
        .map(({ bear, i, tasks }) => {
          const lvl = levelFor(tasks)
          const nextAt = LEVELS[lvl]
          const toNext = nextAt === undefined ? 'max' : `${nextAt - tasks} to Lv.${lvl + 1}`
          return `${i === current ? '▸' : ' '} ${bear.face}  ${nameOf(bear)}  ${heartsBar(lvl)} Lv.${lvl} · ${tasks} tasks (${toNext})`
        })
      return say(['💕 Friendship 好感度', ...rows].join('\n'))
    }

    if (verb === 'collection' || verb === 'gacha') {
      const found = asList(await $.store.get('found'))
      const sr = found.filter(k => k.endsWith(':SR')).length
      const ssr = found.filter(k => k.endsWith(':SSR')).length
      const regular = BEARS.filter(b => !isRoyal(b))
      const royal = BEARS.filter(b => isRoyal(b))
      const tierTag = (b: Bear) => pick(RARE, b.tier ?? 0).tag
      const rows = regular.map(bear => {
        const hasSr = found.includes(`${bear.id}:SR`)
        const hasSsr = found.includes(`${bear.id}:SSR`)
        return `  ${bear.face}  ${nameOf(bear)}   SR ${hasSr ? '🌸' : '·'}   SSR ${hasSsr ? '👑' : '·'}`
      })
      const royalRows = royal.map(bear => {
        const has = found.includes(`${bear.id}:${tierTag(bear)}`)
        return has ? `  ${bear.face}  ${nameOf(bear)} (${bear.name})  ${tierTag(bear)} ✓` : `  ❓  ??? ${tierTag(bear)}  (not met yet)`
      })
      const royalFound = royal.filter(b => found.includes(`${b.id}:${tierTag(b)}`)).length
      const royalSr = found.filter(k => royal.some(b => k === `${b.id}:SR`)).length
      const royalSsr = found.filter(k => royal.some(b => k === `${b.id}:SSR`)).length
      return say([
        `✨ Rare bear collection: SR ${sr - royalSr}/${regular.length} · SSR ${ssr - royalSsr}/${regular.length}`,
        `   (each new session: SR 🌸 ${(SR_CHANCE * 100).toFixed(1)}% · SSR 👑 ${(SSR_CHANCE * 100).toFixed(1)}%, and half of those pulls bring a royal bear)`,
        ...rows,
        '',
        `🏰 Royal bears (rare pulls only): ${royalFound}/${royal.length}`,
        ...royalRows,
      ].join('\n'))
    }

    if (verb === 'omikuji' || verb === 'fortune') {
      const today = todayKey(new Date())
      const before = asDrawn(await $.store.get('omikuji'))
      if (before !== null && before.date === today) {
        await update($, fortune, () => before.rank)
        return say(fortuneText(before, false))
      }
      const drawn = drawFortune(today)
      await $.store.set('omikuji', drawn)
      await update($, fortune, () => drawn.rank)
      if (drawn.rank === '凶') await award($, 'kyo')
      const yesterday = (() => {
        const d = new Date()
        return todayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))
      })()
      const lucky = await editStore($, 'kichi', v => (v !== null && typeof v === 'object' ? (v as { date: string; streak: number }) : { date: '', streak: 0 }), k =>
        drawn.rank !== '大吉' ? { date: today, streak: 0 } : { date: today, streak: k.date === yesterday ? k.streak + 1 : 1 })
      if (drawn.rank === '大吉') await award($, 'daikichi')
      if (lucky !== null && lucky.streak >= 3) await award($, 'triple')
      await syncBackup($)
      return say(fortuneText(drawn, true))
    }

    if (verb === 'badges' || verb === 'achievements') {
      const have = asList(await $.store.get('badges'))
      const rows = BADGES.map(b =>
        have.includes(b.id) ? `  ${b.icon} ${b.jp} · ${b.en}  ✓` : `  🔒 ${b.jp} · ${b.en}  (${b.how})`)
      return say([`🏆 実績 Achievements: ${have.length}/${BADGES.length}`, ...rows].join('\n'))
    }

    if (verb === 'backup' || verb === 'sync') {
      const failed = await syncBackup($)
      const files = await backupFiles($)
      if (files.length === 0) return say('💾 Backup is not available (no home folder found).')
      const rows: string[] = ['💾 Auto-backup']
      for (const file of files.filter(f => f.old !== true)) {
        const error = failed.get(file.path)
        if (error !== undefined) {
          rows.push(`   ✗ ${file.where}: could not write`)
          if (file.where === ICLOUD_WHERE && error.includes('EPERM')) {
            rows.push('     macOS blocked it: System Settings › Privacy & Security › Files & Folders,')
            rows.push('     allow iCloud Drive for your terminal app (e.g. IntelliJ IDEA), then run /kuma backup again')
          }
          continue
        }
        const saved = await readBackup($, file.path).catch(() => null)
        const total = Object.values(saved?.hearts ?? {}).reduce((sum, n) => sum + n, 0)
        rows.push(`   ✓ ${file.where}`)
        rows.push(`     ${file.path}`)
        rows.push(`     ${total} tasks · ${saved?.badges.length ?? 0} badges · ${saved?.found.length ?? 0} rare bears saved`)
      }
      rows.push('   Saved after every task and merged back at every session start. Nothing to do by hand~ ʕ•ᴥ•ʔ')
      return say(rows.join('\n'))
    }

    // /kuma kanji: today's kanji quiz. /kuma kanji <reading> answers it (3 tries a day).
    if (verb === 'kanji' || verb === 'quiz') {
      const d = new Date()
      const q = kanjiOfDay(d)
      const today = todayKey(d)
      const raw = e.args.trim().split(/\s+/).slice(1).join('')
      const saved = asKanjiDay(await $.store.get('kanji'))
      const day: KanjiDay = saved !== null && saved.date === today ? saved : { date: today, tries: 0, solved: false }
      const answer = `${q.readings.filter(r => /^[a-z]/.test(r)).join(' / ')}  (${q.readings.filter(r => !/^[a-z]/.test(r)).join(' / ')})`
      const bear = pick(BEARS, await read($, companion))
      const r = await read($, rarity)
      const who = `${faceOf(bear, r)} ${kanaOf(bear, r)}`

      if (day.solved) {
        return say(`✏ 今日の漢字 ${q.k} ${q.hint} is already solved today: ${answer} · ${q.en}\n   Come back tomorrow for a new one~ ${who}`)
      }
      if (day.tries >= KANJI_TRIES) {
        return say(`✏ 今日の漢字 ${q.k} ${q.hint}: the answer was ${answer} · ${q.en}\n   Try again with tomorrow's kanji~ ${who}`)
      }
      if (raw === '') {
        const left = KANJI_TRIES - day.tries
        return say([
          `✏ 今日の漢字クイズ  ${q.k}   hint: ${q.hint}`,
          '   How do you read it? Answer with /kuma kanji <reading>, in romaji or hiragana.',
          `   ${left} ${left === 1 ? 'try' : 'tries'} left today · a right answer gives ${nameOf(bear)} a heart ♥`,
        ].join('\n'))
      }

      const right = q.readings.some(reading => normalReading(reading) === normalReading(raw))
      const next: KanjiDay = { date: today, tries: day.tries + 1, solved: right }
      await $.store.set('kanji', next)
      if (!right) {
        const left = KANJI_TRIES - next.tries
        return say(left > 0
          ? `✏ ${q.k} is not read "${raw}"… ${left} ${left === 1 ? 'try' : 'tries'} left (hint: ${q.hint}) ${who}`
          : `✏ Not quite! ${q.k} is read ${answer} · ${q.en}\n   Tomorrow's kanji will be yours~ ${who}`)
      }

      await editStore($, 'hearts', asCounts, c => ({ ...c, [bear.id]: (c[bear.id] ?? 0) + 1 }))
      const f = await loadFriend($, bear)
      await update($, friend, () => f)
      const solved = await editStore($, 'kanjiSolved', v => (typeof v === 'number' ? v : 0), n => n + 1)
      await award($, 'kanji_1')
      if ((solved ?? 0) >= 10) await award($, 'kanji_10')
      await syncBackup($)
      return say([
        `⭕ 正解! ${q.k} ${q.hint} = ${answer} · ${q.en}`,
        `   ${who}: "Sugoi! You are so smart~" ♥ +1 (Lv.${f.level} · ${progressOf(f)})`,
        `   Kanji solved: ${solved ?? 1}`,
      ].join('\n'))
    }

    if (verb === 'update' || verb === 'upgrade' || verb === 'version') {
      const result = await checkUpdate($, true)
      noteUpdate(result)
      if (result.check === null) return say(`🆙 Could not check for a Claude Code update right now (you have ${result.current}). Try again later~`)
      return say(result.isBehind
        ? `🆙 Claude Code ${result.check.latest} is out! You have ${result.current}.\n   Update with: ${result.check.how}\n   (then restart Claude Code) · checked on ${result.check.channel}`
        : `✅ Claude Code ${result.current} is up to date (${result.check.channel}: ${result.check.latest}) ʕ•ᴥ•ʔ`)
    }

    if (verb === 'word') {
      const w = wordOfDay(new Date())
      return say(`🔤 今日の言葉: ${w.jp}  (${w.romaji})\n   ${w.en}`)
    }

    if (verb === 'holiday' || verb === 'holidays') {
      const d = new Date()
      const today = holidayAt(d)
      const rows: string[] = []
      for (let days = 0, shown = 0; days <= 120 && shown < 8; days += 1) {
        const later = new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
        const h = holidayAt(later)
        if (h !== null) {
          shown += 1
          const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
          rows.push(`  ${h.flag} ${todayKey(later)}  ${h.icon} ${h.name} · ${h.en}  (${when})`)
        }
      }
      return say([today !== null ? `🎌 Today: ${today.icon} ${today.name} · ${today.en}` : '🎌 Upcoming holidays', ...rows].join('\n'))
    }

    if (verb === 'random') {
      await $.store.delete('pinned')
      for (const file of (await backupFiles($)).filter(f => f.old !== true)) {
        const saved = await readBackup($, file.path).catch(() => null)
        if (saved === null) continue
        const unpinned: Backup = { ...saved, pinned: null, savedAt: await $.clock.now() }
        delete unpinned.sig
        await $.fs.write(file.path, JSON.stringify({ ...unpinned, sig: signBackup(unpinned) }, null, 2)).catch(() => undefined)
      }
      return say('🎲 Each new session will now get a random bear.')
    }

    if (verb === 'pin') {
      const found = findBear(arg)
      if (found < 0) {
        return say('Which bear? /kuma pin <bear> · see the names with /kuma bears')
      }
      const target = pick(BEARS, found)
      if (isRoyal(target) && !asList(await $.store.get('found')).includes(`${target.id}:${pick(RARE, target.tier ?? 0).tag}`)) {
        return say(`🔒 ${nameOf(target)} is a royal bear. Meet it in a rare pull first~ 🏰`)
      }
      if (!isRoyal(target) && !(await hasMet($, target))) {
        return say(`🔒 You have not met ${nameOf(target)} yet. Meet it in a new session first~ ʕ•ᴥ•ʔ`)
      }
      await $.store.set('pinned', found)
      await syncBackup($)
      const bear = pick(BEARS, found)
      return say(`📌 ${bear.face}  ${nameOf(bear)} will greet you in every new session. (/kuma random to undo)`)
    }

    // /kuma or /kuma <bear>: change this session's bear only.
    const current = await read($, companion)
    const found = findBear(verb)
    const FORMS: Record<string, number> = { sr: 1, sakura: 1, ssr: 2, gold: 2, kin: 2 }
    const want = FORMS[arg] ?? 0
    if (found >= 0) {
      const target = pick(BEARS, found)
      const have = asList(await $.store.get('found'))
      const unlocked = have.includes(`${target.id}:${pick(RARE, target.tier ?? 0).tag}`)
      if (isRoyal(target) && !unlocked) {
        return say(`🔒 ${nameOf(target)} is a royal bear. It only appears from a rare pull (SR or SSR)… keep starting sessions~ 🏰`)
      }
      if (!isRoyal(target) && !(await hasMet($, target))) {
        return say(`🔒 You have not met ${nameOf(target)} yet. New bears only appear by chance when a session starts~ ʕ•ᴥ•ʔ`)
      }
      if (!isRoyal(target) && want > 0 && !have.includes(`${target.id}:${pick(RARE, want).tag}`)) {
        const what = want === 1 ? 'sakura SR 🌸' : 'gold SSR 👑'
        return say(`🔒 You have not found the ${what} ${nameOf(target)} yet. It appears from a rare pull in a new session~`)
      }
    }
    const roll = found >= 0 ? { index: found, rare: want } : await randomOwned($, current, await read($, rarity))
    const bear = await switchTo($, roll.index, roll.rare)
    const r = await read($, rarity)

    return say(`${faceOf(bear, r)}  ${kanaOf(bear, r)}${tagOf(r)} (${bear.name}) is your companion for this session!`)
  }).catch(() => ({ text: T('🐾 Something got tangled in the forest… please try that /kuma command again ʕ;ᴥ;ʔ'), isTextDisplayOnly: true as const }))

  on('prompt.submit', async ($, e, next) => {
    hadError = false
    startedAt = await $.clock.now()
    await update($, mood, () => 'working')
    await update($, activity, () => null)

    return next(e)
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    // Show what the bear (or a helper bear, for a subagent's call) is doing.
    const act = classify(e as unknown as Readonly<Record<string, unknown>>)
    if (act !== null) {
      if (e.agentId === undefined) {
        const text = actText(pick(BEARS, await read($, companion)), act)
        await update($, activity, () => text)
      } else {
        const helper = (await read($, helpers)).find(h => h.agentId === e.agentId && h.done === 0)
        if (helper !== undefined) await helperDoing($, helper.agentId, actText(pick(BEARS, helper.bear), act))
      }
    }
    const ran = await next(e)
    if (ran.deny === undefined && ran.isError === true) {
      hadError = true
      await update($, mood, () => 'oops')
    }

    return ran
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const now = hadError ? 'oops' : 'happy'
    await update($, mood, () => now)
    await update($, activity, () => null)
    const bear = pick(BEARS, await read($, companion))
    const r = await read($, rarity)

    // Friendship: every finished task without errors is a heart.
    if (!hadError && startedAt > 0) {
      const counts = await editStore($, 'hearts', asCounts, c => ({ ...c, [bear.id]: (c[bear.id] ?? 0) + 1 }))
      if (counts !== null) {
        const before = await read($, friend)
        const tasks = counts[bear.id] ?? 0
        const lvl = levelFor(tasks)
        await update($, friend, () => ({ tasks, level: lvl }))
        if (lvl > before.level) {
          const newRow = rowOf(lvl) > rowOf(before.level)
          const color = newRow ? ` · new heart color: ${pick(HEART_ROWS, rowOf(lvl)).name}!` : ''
          toast($, `💕 ${kanaOf(bear, r)} reached Lv.${lvl}! ${heartsBar(lvl)}${color}`, { timeoutMs: 8000 })
        }
        if (lvl >= 50) await award($, 'lv_50')
        if (lvl >= 100) await award($, 'lv_100')
      }
    }

    // A long task: tell the person, even when they are in another window.
    const seconds = Math.round(((await $.clock.now()) - startedAt) / 1000)
    if (!hadError && startedAt > 0) {
      const counts = asCounts(await $.store.get('hearts'))
      const total = Object.values(counts).reduce((sum, n) => sum + n, 0)
      const hour = new Date().getHours()
      await award($, 'first_task')
      if (total >= 100) await award($, 'tasks_100')
      if ((counts[bear.id] ?? 0) >= 100) await award($, 'best_friends')
      if (BEARS.filter(b => !isRoyal(b)).every(b => levelFor(counts[b.id] ?? 0) >= 3)) await award($, 'family')
      if (hour >= 2 && hour < 5) await award($, 'night_owl')
      if (hour >= 5 && hour < 7) await award($, 'early_bird')
      if (seconds >= 600) await award($, 'marathon')
      if (holidayAt(new Date()) !== null) await award($, 'holiday')
    }
    if (startedAt > 0 && seconds >= NOTIFY_AFTER_S) {
      const line = pick(bear.lines[now], hash(`${seconds}`))
      toast($, `お疲れさま! ${faceOf(bear, r)}🍵  (${seconds}s)`)
      void notify($, `${bear.face} ${line}`, { title: `${kanaOf(bear, r)} · くまのお茶屋` })
    }
    await syncBackup($)

    return next(e)
  })

  // Welcome logo: the Bear Forest sign with the greeting and the season.
  on('ui.render', { component: 'Welcome' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const bear = pick(BEARS, await read($, companion))
    const r = await read($, rarity)
    const f = await read($, friend)
    const luck = await read($, fortune)
    const d = new Date()
    const greet = greetingAt(d)
    const season = seasonAt(d)
    const today = holidayAt(d)
    const upcoming = nextHoliday(d)
    const word = wordOfDay(d)

    return (
      <Box flexDirection="column" borderStyle="round" borderColor={season.color} paddingX={1}>
        <Text>
          <Text color={season.color}>{season.icons.split(' ')[0]} </Text>
          <Text bold color={bear.color}>{faceOf(bear, r)}</Text>
          <Text bold color="#7bc47f">  もふもふの森  </Text>
          <Text color="#7bc47f">Fluffy Forest 🌲</Text>
        </Text>
        <Text>
          <Text bold>{greet.icon} {greet.jp}!</Text>
          <Text color={bear.color}>  {kanaOf(bear, r)}{tagOf(r)}</Text>
          <Text>  </Text>
          {heartCells(f.level).map((c, i) => (
            <Text key={`h${i}`} color={c.color} bold={f.level >= 6}>{c.ch}</Text>
          ))}
          <Text color={heartColor(f.level)} bold={f.level >= 6}> Lv.{f.level}</Text>
        </Text>
        <Text color={season.color}>
          {season.icons}  {season.name}{season.note !== null ? `  ·  ${season.note}` : ''}
        </Text>
        <Text color={luck === null ? undefined : FORTUNES.find(x => x.rank === luck)?.color} dimColor={luck === null}>
          {luck === null ? T('🎋 今日のおみくじ: not drawn yet (/kuma omikuji)') : `🎋 今日のおみくじ: ${luck}`}
        </Text>
        {today !== null ? (
          <Text bold color="#f9c74f">
            {today.flag} 今日は {today.icon} {today.name} · {today.en}
          </Text>
        ) : upcoming !== null ? (
          <Text dimColor>
            {upcoming.holiday.flag} next: {upcoming.holiday.icon} {upcoming.holiday.name} · {upcoming.holiday.en} (in {upcoming.days} days)
          </Text>
        ) : null}
        <Text>
          <Text color="#f5a9c8">✏ 漢字クイズ: </Text>
          <Text bold>{kanjiOfDay(d).k}</Text>
          <Text dimColor> {kanjiOfDay(d).hint} · {T('/kuma kanji')}</Text>
        </Text>
        <Text>
          <Text color="#cba6f7">🔤 今日の言葉: </Text>
          <Text bold>{word.jp}</Text>
          <Text dimColor> ({word.romaji}) · {word.en}</Text>
        </Text>
        <Text dimColor>
          v{e.props.version}{e.props.model !== '' ? ` · ${e.props.model}` : ''}
        </Text>
        {e.props.cwd !== '' && <Text dimColor>🏯 {e.props.cwd}</Text>}
      </Box>
    )
  })

  // "Sauteing..." becomes something the current bear would be doing.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    tick += 1
    const own = BEAR_WORDS[pick(BEARS, await read($, companion)).id]
    const word = pick(own?.spin ?? SPINNER, hash(e.props.word))

    return next({ ...e, props: { ...e.props, word, suffix: T('… ʕ•ᴥ•ʔ') } })
  })

  // "Baked for 3s" becomes the current bear's own word, e.g. "Deduced for 3s".
  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    const own = BEAR_WORDS[pick(BEARS, await read($, companion)).id]
    return next({ ...e, props: { ...e.props, word: pick(own?.done ?? DONE, hash(e.props.word) + tick) } })
  })

  on('ui.render', { component: 'Placeholder' }, ($, e, next) => {
    const greet = greetingAt(new Date())
    const text = greet.isLate
      ? T('ʕ-ᴥ-ʔ💤 still awake? one last task, then sleep~')
      : T(`ʕ•ᴥ•ʔ ${greet.icon} ${greet.jp}! what shall we brew today?`)

    return next({ ...e, props: { ...e.props, text } })
  })

  // Keep any status line the person already has, and add the bear and the season.
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    if (e.props.isManaged) {
      return next(e)
    }
    const bear = pick(BEARS, await read($, companion))
    const r = await read($, rarity)
    const f = await read($, friend)
    const season = seasonAt(new Date())
    const luck = await read($, fortune)
    const holiday = holidayAt(new Date())
    const tag = `${kanaOf(bear, r)}${tagOf(r)} ${faceOf(bear, r)} ♥Lv.${f.level}${luck === null ? '' : ` 🎋${luck}`}${holiday === null ? '' : ` ${holiday.flag}${holiday.icon}`}`
    // The honey jar replaces the other status line's context bar, on its scale (100% = where auto-compact starts).
    const other = e.props.text === null ? null : takeMeter(e.props.text)
    // GSD's figure first (its bar, then its bridge file); Claude Code's own only when GSD has none.
    const percent = other?.percent ?? (await gsdBridge($)) ?? (await $.session.usage().catch(() => null))?.context.percent
    const jar = `  ${honeyJar(percent)}`
    const base = other?.text ?? null
    const up = behind === null ? '' : `  🆙 ${behind.latest}: ${behind.how}`
    const text = (base === null ? `${tag}  ${season.icons}` : `${base}  ${tag} ${season.icons.split(' ')[0]}`) + jar + up

    return next({ ...e, props: { ...e.props, text } })
  })

  // The companion row above the prompt.
  // C. After the context is compacted, the honey jar (or bowl, plate, feeder, basket) is empty again.
  on('session.compact', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) {
      const bear = pick(BEARS, await read($, companion))
      // Straight to $.ui.toast: the line is already in the animal's words.
      $.ui.toast(`${ANIMAL.food.icon} ${bear.face} ${nameOf(bear)}: 「${ANIMAL.food.emptied}」`, { timeoutMs: 6000 })
    }
    return done
  }).catch(($, e, next) => next(e))

  // B. A subagent starts: a helper bear comes in to do it.
  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny === undefined && started.agentId !== undefined) {
      await addHelper($, started.agentId, e.description !== '' ? e.description : e.subagentType).catch(() => undefined)
    }
    return started
  }).catch(($, e, next) => next(e))

  // ...and finishes: the helper has tea, then goes home after two minutes.
  on('agent.report', async ($, e, next) => {
    const reported = await next(e)
    await finishHelper($, e.agentId, e.status === 'completed').catch(() => undefined)
    return reported
  }).catch(($, e, next) => next(e))

  // D. The session waits on you: the bear holds up a sign, and after 30 s sends a notification.
  let waitToken = 0
  on('session.state', async ($, e, next) => {
    const why = e.status === 'waiting' ? (e.waitingFor ?? 'input needed') : null
    const before = await read($, waiting)
    await update($, waiting, () => why)
    if (why !== null && why !== before && (why === 'permission prompt' || why === 'input needed')) {
      waitToken += 1
      const mine = waitToken
      void $.clock.sleep(WAIT_NOTIFY_MS).then(async () => {
        if (mine !== waitToken || (await read($, waiting)) !== why) return
        const bear = pick(BEARS, await read($, companion))
        notify($, waitLine(bear, why), { title: `${nameOf(bear)} is waiting for you` })
      }).catch(() => undefined)
    }
    if (why === null) waitToken += 1
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }
    const { Box, Button, Text } = $.ui.resolve(e)
    const index = await read($, companion)
    const now = await read($, mood)
    const r = await read($, rarity)
    const f = await read($, friend)
    const bear = pick(BEARS, index)
    const greet = greetingAt(new Date())
    const buddy = await read($, partner)
    const duo = buddy >= 0 ? duoOf(bear, pick(BEARS, buddy)) : undefined
    const holiday = holidayAt(new Date())
    const pool =
      now === 'idle'
        ? [
            ...bear.lines.idle,
            ...friendLines(f),
            ...(greet.isLate ? ['It is late~ get some sleep soon 💤'] : []),
            ...(duo !== undefined ? [duo.lines[bear.id] ?? ''] : []),
            ...(holiday !== null ? [`Today is ${holiday.en}! ${holiday.icon} ${holiday.flag}`] : []),
          ]
        : bear.lines[now]
    const doing = await read($, activity)
    const why = await read($, waiting)
    const line = why !== null ? waitLine(bear, why) : now === 'working' && doing !== null ? `${doing}…` : pick(pool, hash(`${now}${tick}`))
    const clock = await $.clock.now()
    const team = (await read($, helpers)).filter(h => h.done === 0 || clock - h.done < REST_MS)
    const shown = team.slice(-MAX_HELPERS_SHOWN)

    return (
      <Box flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Text bold color={bear.color}>{faceOf(bear, r)}</Text>
        <Text color={bear.color}>{kanaOf(bear, r)}{tagOf(r)}</Text>
        <Text>
          {heartCells(f.level).map((c, i) => (
            <Text key={`h${i}`} color={c.color} bold={f.level >= 6}>{c.ch}</Text>
          ))}
        </Text>
        <Text dimColor>Lv.{f.level} ({progressOf(f)})</Text>
        <Text italic>「{line}」</Text>
        <Button key="next-bear" label={T('next bear')} onPress={() => void read($, rarity).then(r => randomOwned($, index, r)).then(o => switchTo($, o.index, o.rare))} />
      </Box>
      {shown.map(h => {
        const helper = pick(BEARS, h.bear)
        return (
          <Text key={`helper-${h.agentId}`} dimColor={h.done > 0}>
            {'  ↳ '}<Text color={helper.color}>{helper.face} {nameOf(helper)}</Text> {h.doing}{h.done === 0 ? '…' : ''} <Text dimColor>· {h.task}</Text>
          </Text>
        )
      })}
      {team.length > shown.length && <Text dimColor>{T(`  ↳ +${team.length - shown.length} more helper bears`)}</Text>}
      </Box>
    )
  })
}

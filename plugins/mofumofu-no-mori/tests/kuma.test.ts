import { expect, mock, test } from 'claude-code/testing'
import type { Helper } from '../types'
import { BEARS, type Backup, sealOf, type Shared, signBackup, signShared } from '../hooks/register'

// The shared save: each install writes <its id>.json into these folders.
const REPLICAS = '/Users/me/.mofumofu-no-mori/replicas/'
const ICLOUD_REPLICAS = '/Users/me/Library/Mobile Documents/com~apple~CloudDocs/Claude Mofumofu/replicas/'
// This install's own file in a folder (the only one there unless a test puts others in).
const ownFile = (files: Record<string, string>, dir: string, replica?: unknown): Shared | undefined => {
  const key = Object.keys(files).find(k => k.startsWith(dir) && (replica === undefined || k === `${dir}${String(replica)}.json`))
  return key === undefined ? undefined : (JSON.parse(files[key] ?? '{}') as Shared)
}
const isSigned = (shared: Shared | undefined): boolean => {
  if (shared === undefined) return false
  const { sig, ...rest } = shared
  return sig === signShared(rest)
}

// The royal bears come from the sealed data, so the tests never name them.
const ROYAL_IDS = BEARS.filter(b => b.tier !== undefined).map(b => b.id)
const SSR_ROYAL = BEARS.find(b => b.tier === 2) as (typeof BEARS)[number]
// An SSR-only royal: it is never met without being found, and never comes as SR.
const ssrRoyal = SSR_ROYAL.id

// A store seeded the way the mod itself would have left it: with a matching seal.
type Seed = { hearts?: Record<string, number>; met?: string[]; found?: string[]; badges?: string[]; days?: string[]; kanjiSolved?: number }
const sealed = (seed: Seed): Record<string, unknown> => ({
  ...seed,
  seal: sealOf({
    hearts: seed.hearts ?? {}, met: seed.met ?? [], found: seed.found ?? [],
    badges: seed.badges ?? [], days: seed.days ?? [], kanjiSolved: seed.kanjiSolved ?? 0,
  }),
})
// A backup file the way the mod writes it: with its signature.
const signed = (b: Backup): string => JSON.stringify({ ...b, sig: signBackup(b) })

// Bear ids in the mod's order, to check which bear a helper is.
const BEAR_IDS = ['thief', 'poet', 'noble', 'herbalist', 'ninja', 'samurai', 'salaryman', 'miko', 'sun', 'moon', 'ekiin', 'kashu', 'police', 'magician', 'tantei', 'isha', 'sensei', 'programmer', 'chef', 'sushi', 'ikemen', 'hannin']

test('a session starts with a bear and the commands answer', async ($, on) => {
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, sealed({ hearts: { poet: 16 }, found: ['poet:SR'] }))
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })

  const run = (args: string) =>
    $.command.run({ command: 'kuma', args } as never) as Promise<{ text?: string }>

  const poet = await run('poet')
  expect(poet.text ?? '').toContain('文学くま')

  const stats = await run('stats')
  expect(stats.text ?? '').toContain('Lv.3')
  expect(stats.text ?? '').toContain('プログラマーくま')

  const collection = await run('collection')
  expect(collection.text ?? '').toMatch(/SR [12]\/38 · SSR [01]\/38/)
  // The session start may roll a royal bear (a rare pull), so allow 0 or 1 met.
  expect(collection.text ?? '').toMatch(/Royal bears \(rare pulls only\): [01]\/13/)
  const mine = await run('')
  expect(mine.text ?? '').toContain('🐻 My bears')
  expect(mine.text ?? '').toContain('文学くま')
  expect(mine.text ?? '').toContain('Lv.3')
  const names = await run('bears')
  expect(names.text ?? '').toContain('/mofu poet ')
  expect(names.text ?? '').toContain('/mofu poet sr')
  // Unmet royals are not listed; the session start may have pulled one royal at most.
  expect(ROYAL_IDS.filter(id => (names.text ?? '').includes(`/mofu ${id} `)).length).toBeLessThanOrEqual(1)
  const sakura = await run('poet sr')
  expect(sakura.text ?? '').toContain('桜文学くま SR')
  // Regular bears you have not met are locked too (one of these two may be this session's bear).
  const ninja = await run('ninja')
  const samurai = await run('samurai')
  expect([ninja.text ?? '', samurai.text ?? ''].some(t => t.includes('🔒 You have not met'))).toBe(true)
  const notYet = await run('ninja ssr')
  expect(notYet.text ?? '').toContain('🔒')
  const locked = await run(ssrRoyal)
  if (!(collection.text ?? '').includes(SSR_ROYAL.kana)) expect(locked.text ?? '').toContain('🔒')

  const sessions = await run('sessions')
  expect(sessions.text ?? '').toContain('this session')
})

test('omikuji draws once a day', async ($, on) => {
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, {})
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })

  const run = (args: string) =>
    $.command.run({ command: 'kuma', args } as never) as Promise<{ text?: string }>
  const first = await run('omikuji')
  expect(first.text ?? '').toContain('shake shake')
  expect(first.text ?? '').toContain('Lucky item')
  const second = await run('omikuji')
  expect(second.text ?? '').toContain('already drew')
})

test('badges, word and holiday commands answer', async ($, on) => {
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, sealed({ badges: ['first_task'] }))
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })

  const run = (args: string) =>
    $.command.run({ command: 'kuma', args } as never) as Promise<{ text?: string }>
  const badges = await run('badges')
  expect(badges.text ?? '').toContain('初めの一歩')
  expect(badges.text ?? '').toContain('🔒')
  const word = await run('word')
  expect(word.text ?? '').toContain('今日の言葉')
  const holiday = await run('holiday')
  expect(holiday.text ?? '').toContain('🇹🇭')
})

test('levels go to 100 and the stats show them', async ($, on) => {
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, sealed({ hearts: { miko: 6, poet: 999999 } }))
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })
  const stats = (await ($.command.run({ command: 'kuma', args: 'stats' } as never) as Promise<{ text?: string }>)).text ?? ''
  expect(stats).toContain('Lv.100')
  expect(stats).toContain('♥♥♡♡♡ Lv.2')
})

test('progress in the iCloud backup is merged into a fresh store, and saved locally too', async ($, on) => {
  const icloud = '/Users/me/Library/Mobile Documents/com~apple~CloudDocs/Claude Mofumofu/mofumofu-no-mori-backup.json'
  const files: Record<string, string> = {
    [icloud]: signed({
      savedAt: 1, hearts: { miko: 40 }, badges: ['first_task'], met: ['miko'], days: [], found: ['miko:SR'],
      kichi: null, omikuji: null, pinned: null, kanjiSolved: 7,
    }),
  }
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, {})
  mock.session(on)
  mock.env(on, { HOME: '/Users/me' })
  on('fs.exists', (_, e) => ({ value: e.path in files || e.path.endsWith('CloudDocs') }))
  on('fs.read', (_, e) => ({ value: files[e.path] ?? '' }))
  on('fs.write', (_, e) => {
    files[e.path] = e.text
    return { value: undefined }
  })
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })

  const stats = (await ($.command.run({ command: 'kuma', args: 'stats' } as never) as Promise<{ text?: string }>)).text ?? ''
  expect(stats).toContain('40 tasks')
  const badges = (await ($.command.run({ command: 'kuma', args: 'badges' } as never) as Promise<{ text?: string }>)).text ?? ''
  expect(badges).toContain('初めの一歩 · First Step  ✓')
  // This install's shared file holds it now, signed, as the base carried over.
  const local = ownFile(files, REPLICAS)
  expect(local?.base.hearts.miko).toBe(40)
  expect(local?.base.kanji).toBe(7)
  expect(isSigned(local)).toBe(true)
})

test('a refused iCloud write still saves the local copy and warns once', async ($, on) => {
  const icloud = '/Users/me/Library/Mobile Documents/com~apple~CloudDocs/Claude Mofumofu/mofumofu-no-mori-backup.json'
  const files: Record<string, string> = {
    [icloud]: signed({
      savedAt: 1, hearts: { miko: 40 }, badges: [], met: ['miko'], days: [], found: [], kichi: null, omikuji: null, pinned: null, kanjiSolved: 0,
    }),
  }
  const logs: string[] = []
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, {})
  mock.session(on)
  mock.env(on, { HOME: '/Users/me' })
  on('fs.exists', (_, e) => ({ value: e.path in files || e.path.endsWith('CloudDocs') }))
  on('fs.read', (_, e) => ({ value: files[e.path] ?? '' }))
  on('fs.write', (_, e) => {
    if (e.path.startsWith(ICLOUD_REPLICAS)) throw new Error('EPERM')
    files[e.path] = e.text
    return { value: undefined }
  })
  on('ui.log', (_, e) => {
    logs.push(String((e as { text?: unknown }).text ?? JSON.stringify(e)))
    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })

  // The iCloud progress was still read, and the local copy now holds it.
  expect(ownFile(files, REPLICAS)?.base.hearts.miko).toBe(40)
  const backup = (await ($.command.run({ command: 'kuma', args: 'backup' } as never) as Promise<{ text?: string }>)).text ?? ''
  expect(backup).toContain('✗ iCloud Drive')
  expect(backup).toContain('✓ ~/.mofumofu-no-mori')
  expect(logs.filter(l => l.includes('iCloud')).length).toBe(1)
})

// The kanji quiz: the second test answers with the reading the first one revealed (same day, same kanji).
let revealed = ''

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
const quizSetup = async ($: Parameters<Body>[0], on: Parameters<Body>[1]) => {
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, {})
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })
  return (args: string) =>
    ($.command.run({ command: 'kuma', args } as never) as Promise<{ text?: string }>).then(r => r.text ?? '')
}

test('the kanji quiz gives three tries and then the answer', async ($, on) => {
  const run = await quizSetup($, on)
  expect(await run('kanji')).toContain('今日の漢字クイズ')
  expect(await run('kanji zzz')).toContain('2 tries left')
  expect(await run('kanji zzz')).toContain('1 try left')
  const last = await run('kanji zzz')
  expect(last).toContain('Not quite!')
  revealed = /is read ([a-z]+)/.exec(last)?.[1] ?? ''
  expect(revealed).not.toBe('')
  expect(await run('kanji ' + revealed)).toContain('the answer was')
})

test('a right kanji answer gives a heart and a badge', async ($, on) => {
  const run = await quizSetup($, on)
  const right = await run('kanji ' + revealed.toUpperCase())
  expect(right).toContain('正解!')
  expect(right).toContain('♥ +1')
  expect(await run('kanji')).toContain('already solved today')
  expect(await run('badges')).toContain('漢字デビュー · Kanji Debut  ✓')
})

test('an older Claude Code gets an update warning with the Homebrew command', async ($, on) => {
  const toasts: string[] = []
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, {})
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('session.version', () => ({ value: { version: '2.1.345', base: '2.1.345' } }))
  on('fs.exists', (_, e) => ({ value: e.path === '/opt/homebrew/Caskroom/claude-code' }))
  on('http.fetch', (_, e) => ({
    value: { status: 200, ok: true, headers: {}, text: e.url.endsWith('/claude-code.json') ? '{"version":"2.1.352"}' : '{}' },
  }))
  on('ui.toast', (_, e) => {
    toasts.push(String((e as { text?: unknown }).text ?? ''))
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })

  const update = (await ($.command.run({ command: 'kuma', args: 'update' } as never) as Promise<{ text?: string }>)).text ?? ''
  expect(update).toContain('2.1.352 is out')
  expect(update).toContain('brew upgrade --cask claude-code')
})

test('tool calls, helper bears for subagents and waiting show above the prompt', async ($, on) => {
  const toasts: string[] = []
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, sealed({ met: ['tantei', 'hannin', 'police'], hearts: { tantei: 3 } }))
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', (_, e) => {
    toasts.push(String((e as { text?: unknown }).text ?? ''))
    return { value: undefined }
  })
  on('tool.call', () => ({ result: {}, text: '' }) as never)
  on('agent.spawn', () => ({ model: 'haiku', agentId: 'agent-1' }))
  on('agent.report', (_, e) => ({ text: e.text }))
  on('session.state', (_, e) => ({ status: e.status }))
  // Watch what the mod keeps in its session state.
  const state: Record<string, unknown> = {}
  on('state.set', (_, e, next) => {
    const { key, value } = e as unknown as { key: string; value: unknown }
    state[String(key).split(/[.:/]/).pop() ?? ''] = value
    return next(e)
  })
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'kuma', args: 'tantei' } as never)

  // A. The detective bear searches its own way.
  await $.tool.call({ tool: 'Grep', pattern: 'findUser' } as never)
  expect(state.activity).toBe('🔍 tracking clues for "findUser"')

  // B. A subagent brings in a helper bear: one of the detective's duo partners you have met
  // (hannin or keiji, or the thief when the session happened to start with it), who works and then rests.
  await $.agent.spawn({ prompt: 'look around', description: 'Find the login code' } as never)
  const [helper] = state.helpers as Helper[]
  expect(['hannin', 'police', 'thief'].map(id => BEAR_IDS.indexOf(id))).toContain(helper?.bear)
  expect(toasts.some(t => t.includes('calls in') && t.includes('Find the login code'))).toBe(true)
  await $.tool.call({ tool: 'Read', file_path: '/Users/me/project/src/login.ts', agentId: 'agent-1' } as never)
  expect((state.helpers as Helper[])[0]?.doing).toContain('login.ts')
  await $.agent.report({ agentId: 'agent-1', subagentType: 'Explore', status: 'completed', text: 'done' } as never)
  expect((state.helpers as Helper[])[0]?.doing).toBe('🍵 resting')
  expect(toasts.some(t => t.includes('having tea'))).toBe(true)

  // D. Waiting on a permission prompt.
  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' } as never)
  expect(state.waiting).toBe('permission prompt')
  await $.session.state({ status: 'busy' } as never)
  expect(state.waiting).toBe(null)
})

test('next bear picks randomly from the bears you have, never a new one', async ($, on) => {
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, sealed({ met: ['poet', 'miko'], found: ['ekiin:SR'] }))
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })
  const run = (args: string) =>
    $.command.run({ command: 'kuma', args } as never) as Promise<{ text?: string }>

  // The bear this session started with: matched against what it says when chosen again.
  const nameOf = (text: string) => /\s(\S+くま(?: S?SR)?) \(/.exec(text)?.[1] ?? text
  // Using the SR 駅員くま also counts as meeting 駅員くま, so its normal form joins the pool.
  const owned = ['文学くま', '巫女くま', '桜駅員くま SR', '駅員くま']
  const seen = new Set<string>()
  let last = ''
  for (let i = 0; i < 30; i++) {
    const got = nameOf((await run('next')).text ?? '')
    expect(got).not.toBe(last)
    seen.add(got)
    last = got
  }
  // Only the owned bears, plus at most the one this session started with (in its normal and rare form).
  const base = (n: string) => n.replace(/ S?SR$/, '').replace(/^[桜金]/, '')
  const extra = new Set([...seen].filter(n => !owned.includes(n)).map(base))
  expect(extra.size).toBeLessThanOrEqual(1)
  expect(owned.filter(n => seen.has(n)).length).toBeGreaterThanOrEqual(2)
})

// ---- Anti-cheat ----------------------------------------------------------------

const startWithFiles = async (
  $: Parameters<Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>>[0],
  on: Parameters<Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>>[1],
  store: Record<string, unknown>,
  files: Record<string, string>,
  toasts: string[],
): Promise<Record<string, unknown>> => {
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  // A store in memory the test can read back, answering $.store as the engine would.
  const kept: Record<string, unknown> = { ...store }
  const versions: Record<string, number> = {}
  on('store.get', (_, e) => ({ value: kept[e.key], version: versions[e.key] ?? 0 }))
  on('store.set', (_, e) => {
    const at = versions[e.key] ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== at) return { value: { isSet: false, version: at } }
    kept[e.key] = e.value
    versions[e.key] = at + 1
    return { value: { isSet: true, version: at + 1 } }
  })
  on('store.delete', (_, e) => {
    const at = versions[e.key] ?? 0
    delete kept[e.key]
    versions[e.key] = at + 1
    return { value: { isDeleted: true, version: at + 1 } }
  })
  on('store.keys', () => ({ value: Object.keys(kept) }))
  mock.session(on)
  mock.env(on, { HOME: '/Users/me' })
  on('fs.exists', (_, e) => ({ value: e.path in files || e.path.endsWith('CloudDocs') }))
  on('fs.read', (_, e) => ({ value: files[e.path] ?? '' }))
  on('fs.list', (_, e) => ({
    value: Object.keys(files)
      .filter(k => k.startsWith(`${e.path ?? ''}/`) && !k.slice((e.path ?? '').length + 1).includes('/'))
      .map(k => ({ name: k.slice((e.path ?? '').length + 1), kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.write', (_, e) => {
    files[e.path] = e.text
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    toasts.push(String((e as { text?: unknown }).text ?? ''))
    return { value: undefined }
  })
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })
  return kept
}

const LOCAL = '/Users/me/.mofumofu-no-mori/backup.json'
const honest: Backup = {
  savedAt: 1, hearts: { miko: 5 }, badges: [], met: ['miko'], days: [], found: [],
  kichi: null, omikuji: null, pinned: null, kanjiSolved: 0,
}

test('a store edited by hand is put back from the signed backup', async ($, on) => {
  const toasts: string[] = []
  // The seal is for 5 hearts and miko only; the file was then edited to 500 hearts and a royal.
  const store = { ...sealed({ hearts: { miko: 5 }, met: ['miko'] }), hearts: { miko: 500 }, met: ['miko', ssrRoyal], found: [`${ssrRoyal}:SSR`] }
  const kept = await startWithFiles($, on, store, { [LOCAL]: signed(honest) }, toasts)
  expect(toasts.some(t => t.includes('edited outside the forest'))).toBe(true)
  const hearts = (kept['hearts'] ?? {}) as Record<string, number>
  expect(hearts.miko).toBe(5)
  // Unless this session's own start really pulled that royal (a 0.2% chance).
  const found = (kept['found'] ?? []) as string[]
  if (!found.includes(`${ssrRoyal}:SSR`)) expect((kept['met'] ?? []) as string[]).not.toContain(ssrRoyal)
})

test('the edited-store warning is said once a day, however many sessions start', async ($, on) => {
  const toasts: string[] = []
  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const store = { ...sealed({ hearts: { miko: 5 }, met: ['miko'] }), hearts: { miko: 500 }, restoredOn: today }
  const kept = await startWithFiles($, on, store, { [LOCAL]: signed(honest) }, toasts)
  // Still put back, but not said again today.
  expect(((kept['hearts'] ?? {}) as Record<string, number>).miko).toBe(5)
  expect(toasts.some(t => t.includes('edited outside the forest'))).toBe(false)
})

test('a badge given back after a restore is not announced again', async ($, on) => {
  const toasts: string[] = []
  // The store lost its nickname badge (a restore from an older backup), but it was announced before.
  const kept = await startWithFiles($, on, { ...sealed({ hearts: { miko: 5 }, met: ['miko'] }), announced: ['nickname'] }, {}, toasts)
  await $.command.run({ command: 'kuma', args: 'nickname miko Mimi' } as never)
  expect((kept['badges'] ?? []) as string[]).toContain('nickname')
  expect(toasts.some(t => t.includes('名付け親'))).toBe(false)
  // A badge never announced is still announced, once.
  await $.command.run({ command: 'kuma', args: 'pin miko' } as never)
  await $.command.run({ command: 'kuma', args: 'random' } as never)
  await $.command.run({ command: 'kuma', args: 'pin miko' } as never)
  expect(toasts.filter(t => t.includes('推し')).length).toBe(1)
})

test('a backup edited by hand is ignored', async ($, on) => {
  const toasts: string[] = []
  // Signed for 5 hearts, then edited to 400 and a found SSR royal.
  const edited = JSON.stringify({ ...JSON.parse(signed(honest)), hearts: { miko: 400 }, kanjiSolved: 99 })
  const files: Record<string, string> = { [LOCAL]: edited }
  const kept = await startWithFiles($, on, {}, files, toasts)
  const hearts = (kept['hearts'] ?? {}) as Record<string, number>
  expect(hearts.miko ?? 0).toBeLessThan(400)
  expect(kept['kanjiSolved'] ?? 0).toBe(0)
  // The shared file holds what the store really holds, signed.
  const after = ownFile(files, REPLICAS)
  expect(after?.base.hearts.miko ?? 0).toBeLessThan(400)
  expect(isSigned(after)).toBe(true)
})

test('impossible values in a signed backup are dropped', async ($, on) => {
  const toasts: string[] = []
  // Royal bears are never "met" without being found, and an SSR royal never comes as SR.
  const odd: Backup = { ...honest, met: ['miko', ssrRoyal, 'nobody'], found: [`${ssrRoyal}:SR`, 'miko:SR', 'ghost:SSR'], badges: ['first_task', 'made_up'] }
  const kept = await startWithFiles($, on, {}, { [LOCAL]: signed(odd) }, toasts)
  expect((kept['met'] ?? []) as string[]).toContain('miko')
  const found = (kept['found'] ?? []) as string[]
  if (!found.includes(`${ssrRoyal}:SSR`)) expect((kept['met'] ?? []) as string[]).not.toContain(ssrRoyal)
  expect((kept['met'] ?? []) as string[]).not.toContain('nobody')
  expect(found).toContain('miko:SR')
  expect(found).not.toContain(`${ssrRoyal}:SR`)
  expect(found).not.toContain('ghost:SSR')
  expect((kept['badges'] ?? []) as string[]).not.toContain('made_up')
})

test('a store from before seals keeps its progress, and is sealed', async ($, on) => {
  const toasts: string[] = []
  // Progress saved by an older version: no seal and no signed backup yet.
  const kept = await startWithFiles($, on, { hearts: { miko: 25, ekiin: 37 }, met: ['miko', 'ekiin'], found: ['ekiin:SR'], kanjiSolved: 1 }, {}, toasts)
  expect(toasts.some(t => t.includes('edited outside the forest'))).toBe(false)
  const hearts = (kept['hearts'] ?? {}) as Record<string, number>
  expect(hearts.miko).toBe(25)
  expect(hearts.ekiin).toBe(37)
  expect(kept['found'] as string[]).toContain('ekiin:SR')
  expect(typeof kept['seal']).toBe('string')
})

test('removing the seal by hand does not help once a signed backup exists', async ($, on) => {
  const toasts: string[] = []
  const kept = await startWithFiles($, on, { hearts: { miko: 900 }, met: ['miko'] }, { [LOCAL]: signed(honest) }, toasts)
  expect(toasts.some(t => t.includes('edited outside the forest'))).toBe(true)
  expect(((kept['hearts'] ?? {}) as Record<string, number>).miko).toBe(5)
})

// ---- The rename, animals and nicknames ---------------------------------------------

const OLD_LOCAL = '/Users/me/.kuma-no-mori/backup.json'
const run = ($: Parameters<typeof startWithFiles>[0], args: string, command = 'kuma') =>
  $.command.run({ command, args } as never) as Promise<{ text?: string }>

test('progress in the kuma-no-mori backup carries over, and the old file is left alone', async ($, on) => {
  const toasts: string[] = []
  const oldText = signed({ ...honest, hearts: { miko: 25, ekiin: 37 }, met: ['miko', 'ekiin'], found: ['ekiin:SR'], kanjiSolved: 2 })
  const files: Record<string, string> = { [OLD_LOCAL]: oldText }
  const kept = await startWithFiles($, on, {}, files, toasts)
  expect(((kept['hearts'] ?? {}) as Record<string, number>).ekiin).toBe(37)
  expect(kept['found'] as string[]).toContain('ekiin:SR')
  expect(ownFile(files, REPLICAS)?.base.hearts.ekiin).toBe(37)
  expect(files[OLD_LOCAL]).toBe(oldText)
})

test('/kuma animal turns every character into the chosen animal, and only the look changes', async ($, on) => {
  const toasts: string[] = []
  const files: Record<string, string> = { [LOCAL]: signed({ ...honest, met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 } }) }
  const kept = await startWithFiles($, on, {}, files, toasts)
  await run($, 'poet')

  const menu = (await run($, 'animal')).text ?? ''
  for (const id of ['bear', 'dog', 'cat', 'bird', 'rabbit']) expect(menu).toContain(`/mofu animal ${id}`)

  const cat = (await run($, 'animal neko')).text ?? ''
  expect(cat).toContain('a cat now')
  // The command and the context meter follow the animal.
  expect(cat).toContain('/neko is the cats\' own shortcut')
  expect(cat).toContain('🐟 fish')
  expect(cat).toContain('文学ねこ')
  expect(cat).toContain('(=')
  expect(cat).not.toContain('ʕ')
  expect(kept['animal']).toBe('cat')
  // The wording and the commands follow: /neko cats lists them, and /mofu always answers.
  const names = (await run($, 'cats', 'neko')).text ?? ''
  expect(names).toContain('ねこ')
  expect(names).not.toContain('くま')
  expect(names).toContain('/mofu <cat>')
  expect(names).not.toContain('/kuma')
  expect(((await run($, 'bears', 'mofu')).text ?? '')).toContain('/mofu <cat>')
  // Hearts are the same as before.
  const stats = (await run($, 'stats')).text ?? ''
  expect(stats).toContain('文学ねこ')
  // The shared save keeps the choice, stamped and signed.
  const saved = ownFile(files, REPLICAS)
  expect(saved?.animal.value).toBe('cat')
  expect(saved?.animal.at ?? 0).toBeGreaterThan(0)
  expect(isSigned(saved)).toBe(true)

  // The quick way: /mofu <animal>, aliases too; other words still work as before.
  const dog = (await run($, 'dog', 'mofu')).text ?? ''
  expect(dog).toContain('a dog now')
  expect(kept['animal']).toBe('dog')
  expect(((await run($, 'bunny', 'mofu')).text ?? '')).toContain('a rabbit now')
  expect(((await run($, 'stats', 'mofu')).text ?? '')).toContain('文学うさぎ')
  const rabbit = (await run($, 'animal rabbit')).text ?? ''
  expect(rabbit).toContain('文学うさぎ')
  const back = (await run($, 'animal bear')).text ?? ''
  expect(back).toContain('文学くま')
  expect(back).toContain('ʕ')
  expect(((await run($, 'animal dragon')).text ?? '')).toContain('Which animal?')
})

test('/kuma nickname names a character you have, everywhere it shows', async ($, on) => {
  const toasts: string[] = []
  const files: Record<string, string> = { [LOCAL]: signed({ ...honest, met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 } }) }
  const kept = await startWithFiles($, on, {}, files, toasts)

  const named = (await run($, 'nickname poet Mochi 🍡')).text ?? ''
  expect(named).toContain('「Mochi 🍡」')
  expect((kept['nicknames'] as Record<string, string>).poet).toBe('Mochi 🍡')
  const now = (await run($, 'poet')).text ?? ''
  expect(now).toContain('「Mochi 🍡」文学くま')
  expect(((await run($, 'nicknames')).text ?? '')).toContain('「Mochi 🍡」')
  // Kept in the shared save, signed.
  const saved = ownFile(files, REPLICAS)
  expect(saved?.nicknames.poet?.value).toBe('Mochi 🍡')
  expect(isSigned(saved)).toBe(true)

  // Nicknames follow the animal.
  expect(((await run($, 'animal cat')).text ?? '')).toContain('「Mochi 🍡」文学ねこ')
  // Not for characters you have not met, and cleaned of what would break a line.
  expect(((await run($, 'nickname samurai Ken')).text ?? '') + ((await run($, 'nickname ninja Ken')).text ?? '')).toContain('🔒')
  const odd = (await run($, 'nickname miko \x1b[31mRed「x」Name that is far too long')).text ?? ''
  expect(odd).not.toContain('\x1b')
  expect((kept['nicknames'] as Record<string, string>).miko?.length).toBeLessThanOrEqual(16)
  // And removed with -.
  expect(((await run($, 'nickname poet -')).text ?? '')).toContain('no nickname now')
  expect((kept['nicknames'] as Record<string, string>).poet).toBeUndefined()
})

// ---- Terminal and desktop: two installs, one shared save ----------------------------

const other = (over: Partial<Shared>): string => {
  const shared: Shared = {
    v: 2, replica: 'desktop-install', savedAt: 1,
    base: { hearts: { miko: 5 }, kanji: 0 }, gains: { hearts: {}, kanji: 0 },
    met: ['miko'], found: [], badges: [], days: [], kichi: null, omikuji: null,
    pinned: { value: null, at: 0 }, animal: { value: 'bear', at: 0 }, nicknames: {},
    ...over,
  }
  return JSON.stringify({ ...shared, sig: signShared(shared) })
}

test('two installs share hearts, found characters, the animal and nicknames', async ($, on) => {
  const toasts: string[] = []
  // Changed on the desktop an hour before this session's clock.
  const later = Date.UTC(2026, 11, 18, 3, 0, 0)
  const files: Record<string, string> = {
    [LOCAL]: signed({ ...honest, met: ['miko', 'poet'], hearts: { miko: 5, poet: 1 } }),
    // The desktop app's install earned 3 hearts with miko, found ekiin SR, chose cats and named poet.
    [`${REPLICAS}desktop-install.json`]: other({
      gains: { hearts: { miko: 3 }, kanji: 1 },
      met: ['miko', 'poet', 'ekiin'], found: ['ekiin:SR'],
      animal: { value: 'cat', at: later }, nicknames: { poet: { value: 'Mochi', at: later } },
    }),
  }
  const kept = await startWithFiles($, on, {}, files, toasts)
  const hearts = kept['hearts'] as Record<string, number>
  // The base (5) and the desktop's own 3: nothing counted twice.
  expect(hearts.miko).toBe(8)
  expect(kept['kanjiSolved']).toBe(1)
  expect(kept['found'] as string[]).toContain('ekiin:SR')
  expect(kept['met'] as string[]).toContain('ekiin')
  expect(kept['animal']).toBe('cat')
  expect((kept['nicknames'] as Record<string, string>).poet).toBe('Mochi')

  // This install's own file, signed, under its own name.
  const mine = ownFile(files, REPLICAS, kept['replica'])
  expect(isSigned(mine)).toBe(true)
  expect(mine?.replica).toBe(kept['replica'])
  expect(mine?.replica).not.toBe('desktop-install')

  // A nickname removed here later stays removed, even though the desktop's file still has it.
  await run($, 'nickname poet -')
  expect((kept['nicknames'] as Record<string, string>).poet).toBeUndefined()
  await run($, 'backup')
  expect((kept['nicknames'] as Record<string, string>).poet).toBeUndefined()
  expect(ownFile(files, REPLICAS, kept['replica'])?.nicknames.poet?.value).toBeNull()
  // And the other install's file is never written by this one.
  expect(JSON.parse(files[`${REPLICAS}desktop-install.json`] ?? '{}').nicknames.poet.value).toBe('Mochi')
})

test('a shared file edited by hand is ignored', async ($, on) => {
  const toasts: string[] = []
  const forged = JSON.stringify({ ...JSON.parse(other({ gains: { hearts: { miko: 3 }, kanji: 0 } })), gains: { hearts: { miko: 999 }, kanji: 0 } })
  const files: Record<string, string> = { [LOCAL]: signed(honest), [`${REPLICAS}desktop-install.json`]: forged }
  const kept = await startWithFiles($, on, {}, files, toasts)
  expect((kept['hearts'] as Record<string, number>).miko).toBe(5)
})

// ---- Windows ------------------------------------------------------------------------

test('on Windows: the home folder, iCloud for Windows and the wording fall back', async ($, on) => {
  const files: Record<string, string> = { 'C:/Users/me/iCloudDrive': '' }
  const fetched: string[] = []
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, { met: ['miko'], hearts: { miko: 2 } })
  mock.session(on)
  // No HOME on Windows: USERPROFILE, with backslashes.
  mock.env(on, { USERPROFILE: 'C:\\Users\\me', TEMP: 'C:\\Users\\me\\AppData\\Local\\Temp' })
  on('session.info', () => ({ value: { platform: 'windows' } }))
  // This test runs on macOS, where the engine reads C:/… as a relative path and puts the
  // working folder in front: compare by the end. On Windows it is the absolute path itself.
  on('fs.exists', (_, e) => ({ value: Object.keys(files).some(k => e.path.endsWith(k)) }))
  on('fs.read', (_, e) => ({ value: files[e.path] ?? '' }))
  on('fs.write', (_, e) => {
    files[e.path] = e.text
    return { value: undefined }
  })
  on('fs.list', () => ({ value: [] }))
  on('http.fetch', (_, e) => {
    fetched.push(e.url)
    return { value: { ok: true, status: 200, text: JSON.stringify({ 'dist-tags': { latest: '9.9.9' } }) } }
  })
  on('session.version', () => ({ value: { version: '2.1.345', base: '2.1.345' } }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: 'C:/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: 'C:/Users/me/project', surface: 'terminal', isInteractive: true })

  // The shared save goes to the user's folder and to iCloud for Windows, with forward slashes.
  const written = Object.keys(files)
  expect(written.some(k => k.includes('C:/Users/me/.mofumofu-no-mori/replicas/'))).toBe(true)
  expect(written.some(k => k.includes('C:/Users/me/iCloudDrive/Claude Mofumofu/replicas/'))).toBe(true)
  expect(written.some(k => k.includes('\\'))).toBe(false)

  const backup = (await $.command.run({ command: 'kuma', args: 'backup' } as never) as { text?: string }).text ?? ''
  expect(backup).toContain('other computers')
  expect(backup).toContain('this computer only')
  expect(backup).not.toContain('Mac')

  // No Homebrew on Windows: the update check asks npm and says `claude update`.
  const update = (await $.command.run({ command: 'kuma', args: 'update' } as never) as { text?: string }).text ?? ''
  expect(fetched.some(u => u.includes('registry.npmjs.org'))).toBe(true)
  expect(fetched.some(u => u.includes('formulae.brew.sh'))).toBe(false)
  expect(update).toContain('claude update')
})

// The daily pull limit: after 10 new sessions in a day, the last friend comes back with no pull.
const todayLocal = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const startWithPulls = async ($: Helper, on: Parameters<Parameters<typeof test>[1]>[1], pulls: unknown) => {
  const toasts: string[] = []
  const poet = BEARS.findIndex(b => b.id === 'poet')
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, { ...sealed({ met: ['poet', 'miko'], hearts: { poet: 3, miko: 2 } }), last: poet, pulls })
  mock.session(on)
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', (_, e) => {
    toasts.push(String((e as { text?: unknown }).text ?? ''))
    return { value: undefined }
  })
  await $.session.start({ cwd: '/Users/me/project', surface: 'terminal', isInteractive: true })
  const run = (args: string) => $.command.run({ command: 'kuma', args } as never) as Promise<{ text?: string }>
  return { toasts, run }
}

test('after the daily pulls are used up, a new session brings back the last friend', async ($, on) => {
  const { toasts, run } = await startWithPulls($, on, { date: todayLocal(), count: 10 })
  expect(toasts.some(t => t.includes('random pulls are used up') && t.includes('文学くま'))).toBe(true)
  expect(toasts.some(t => t.includes('appeared!'))).toBe(false)
  expect((await run('collection')).text ?? '').toMatch(/Random pulls today: 10\/10/)
})

test('the pull count starts again on a new day', async ($, on) => {
  const { toasts, run } = await startWithPulls($, on, { date: '2000-01-01', count: 10 })
  expect(toasts.some(t => t.includes('used up'))).toBe(false)
  expect((await run('collection')).text ?? '').toMatch(/Random pulls today: 1\/10/)
})

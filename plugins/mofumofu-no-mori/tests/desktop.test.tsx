import { expect, mock, test } from 'claude-code/testing'

// The desktop app: the card beside the prompt and the Forest pane.

type Start = Parameters<Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>>
const start = async ($: Start[0], on: Start[1], store: Record<string, unknown>) => {
  const files: Record<string, string> = {}
  mock.clock(on, { now: Date.UTC(2026, 11, 18, 4, 0, 0) })
  mock.store(on, store)
  mock.session(on)
  mock.env(on, { HOME: '/Users/me' })
  on('fs.exists', (_, e) => ({ value: e.path in files }))
  on('fs.read', (_, e) => ({ value: files[e.path] ?? '' }))
  on('fs.write', (_, e) => {
    files[e.path] = e.text
    return { value: undefined }
  })
  on('fs.list', () => ({ value: [] }))
  on('ui.toast', () => ({ value: undefined }))
  const opened: string[] = []
  on('ui.open', (_, e) => {
    opened.push((e as { id?: string }).id ?? '')
    return { value: { isPlaced: true } }
  })
  on('session.id', () => ({ value: 'abcdef12-session' }))
  on('session.cwd', () => ({ value: '/Users/me/project' }))
  on('command.register', () => ({ value: { command: 'kuma' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/Users/me/project', surface: 'desktop', isInteractive: true })
  const run = (args: string) => $.command.run({ command: 'kuma', args } as never) as Promise<{ text?: string }>
  return { files, run, opened }
}

const BESIDE = {
  plugin: 'mofumofu-no-mori',
  component: 'BesidePrompt',
  props: { maxColumns: 60, floatRows: 0, floatColumns: 0, isWorking: false, view: {} },
} as const

const FOREST = {
  plugin: 'mofumofu-no-mori',
  component: 'Pane',
  requestId: 'forest',
  props: { title: 'Forest', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

test('the desktop gets a card beside the prompt; the terminal keeps its status line', async ($, on) => {
  const { run } = await start($, on, {})
  await run('poet').catch(() => undefined)
  // A fresh store has met only this session's bear, so call whoever it is through /kuma.
  const desk = await $.ui.mount({ ...BESIDE, surface: 'desktop' } as never)
  const level = await desk.find({ type: 'Text', text: /♥Lv\.\d+/ })
  expect(level?.text).toMatch(/♥Lv\.1/)
  const meter = await desk.find({ type: 'Text', text: /%$/ })
  expect(meter?.text).toMatch(/^🍯▱▱▱▱▱ \d+%$|^🍯▰*▱* \d+%$/)
  await desk.unmount()

  const term = await $.ui.mount({ ...BESIDE, surface: 'terminal' } as never)
  expect(await term.find({ type: 'Text', text: /♥Lv/ })).toBeUndefined()
  await term.unmount()
})

test('the Forest pane shows your friends, and its buttons switch the animal and the friend', async ($, on) => {
  const { run } = await start($, on, { met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 } })
  await run('poet')
  const ui = await $.ui.mount({ ...FOREST, surface: 'desktop' } as never)
  expect((await ui.find({ type: 'Text', text: /Your friends/ }))?.text).toMatch(/Your friends [23]\//)
  expect(await ui.find({ type: 'Text', text: /巫女くま/ })).toBeDefined()

  // An animal button: everyone becomes a cat, in the pane and in /kuma's answers.
  await ui.press({ key: 'animal-cat' })
  expect(await ui.find({ type: 'Text', text: /巫女ねこ/ })).toBeDefined()
  expect((await run('animal')).text ?? '').toContain('now 🐱 cat')

  // A friend's call button: that friend is the companion now.
  await ui.press({ key: 'call-miko' })
  expect((await run('')).text ?? '').toMatch(/▸ ⛩/)
  await ui.unmount()
})

test('/kuma forest opens the Forest pane', async ($, on) => {
  const { run, opened } = await start($, on, {})
  expect((await run('forest')).text ?? '').toContain('forest is open')
  expect(opened).toContain('forest')
})

const ABOVE = {
  plugin: 'mofumofu-no-mori',
  component: 'AbovePrompt',
  props: { bodyColumns: 100, hasSurvey: false, view: {} },
} as const

test('the desktop draws the friend as a picture, in the chosen animal; the terminal keeps the text face', async ($, on) => {
  const { run } = await start($, on, { met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 } })
  await run('poet')
  const desk = await $.ui.mount({ ...ABOVE, surface: 'desktop' } as never)
  const pic = (await desk.find({ type: 'Svg' })) as { props?: { source?: string; alt?: string } } | undefined
  expect(pic).toBeDefined()
  expect(pic?.props?.alt).toContain('文学くま')
  expect(pic?.props?.source).toContain('<svg')
  await desk.unmount()

  // A cat: the picture is a cat (pointed ears and whiskers), with the same character's badge.
  await run('animal cat')
  const cat = await $.ui.mount({ ...ABOVE, surface: 'desktop' } as never)
  const catPic = (await cat.find({ type: 'Svg' })) as { props?: { source?: string; alt?: string } } | undefined
  expect(catPic?.props?.alt).toContain('文学ねこ')
  expect(catPic?.props?.source).toContain('M40 78 L50 22')
  await cat.unmount()

  const term = await $.ui.mount({ ...ABOVE, surface: 'terminal' } as never)
  expect(await term.find({ type: 'Svg' })).toBeUndefined()
  expect(await term.find({ type: 'Text', text: /文学ねこ/ })).toBeDefined()
  await term.unmount()

  // The Forest pane on the desktop: the friend's big picture and a small one per friend.
  const pane = await $.ui.mount({ ...FOREST, surface: 'desktop' } as never)
  expect(await pane.find({ type: 'Svg' })).toBeDefined()
  await pane.unmount()
})

test('the Forest pane calls a rare form you have found, and only those', async ($, on) => {
  const { run } = await start($, on, { met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 }, found: ['miko:SR'] })
  await run('poet')
  const ui = await $.ui.mount({ ...FOREST, surface: 'desktop' } as never)
  expect(await ui.find({ key: 'call-miko-SR' } as never)).toBeDefined()
  expect(await ui.find({ key: 'call-miko-SSR' } as never)).toBeUndefined()
  expect(await ui.find({ key: 'call-poet-SR' } as never)).toBeUndefined()

  await ui.press({ key: 'call-miko-SR' })
  const card = await $.ui.mount({ ...BESIDE, surface: 'desktop' } as never)
  expect(await card.find({ type: 'Text', text: /桜巫女くま SR/ })).toBeDefined()
  await card.unmount()
  // The SR form is with you now: its button goes, and the normal form can be called back.
  expect(await ui.find({ key: 'call-miko-SR' } as never)).toBeUndefined()
  expect(await ui.find({ key: 'call-miko' } as never)).toBeDefined()
  await ui.unmount()
})

test('the tester and the barista answer to their names and aliases', async ($, on) => {
  const { run } = await start($, on, { met: ['tester', 'barista'], hearts: { tester: 1, barista: 1 } })
  expect((await run('qa')).text ?? '').toContain('テスターくま')
  expect((await run('coffee')).text ?? '').toContain('喫茶店くま')
  expect((await run('tester')).text ?? '').toContain('テスターくま')
})

test('けちんぼうくま answers to its names', async ($, on) => {
  const { run } = await start($, on, { met: ['kechinbo'], hearts: { kechinbo: 1 } })
  expect((await run('kechi')).text ?? '').toContain('けちんぼうくま')
  expect((await run('miser')).text ?? '').toContain('けちんぼうくま')
})

test('the Forest pane has a badge shelf: earned badges in colour, locked ones dimmed, and what is next', async ($, on) => {
  const { run } = await start($, on, { met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 }, badges: ['first_task', 'duo'] })
  await run('poet')
  const ui = await $.ui.mount({ ...FOREST, surface: 'desktop' } as never)
  expect((await ui.find({ type: 'Text', text: /実績 Badges/ }))?.text).toMatch(/Badges 2\/30/)
  expect(await ui.find({ type: 'Text', text: /^🐾$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^🤝$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^🏃$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^🔒$/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /next: 💯 百人力/ }))).toBeDefined()
  await ui.unmount()
})

test('naming and pinning a friend earn their badges', async ($, on) => {
  const { run } = await start($, on, { met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 } })
  await run('nickname miko Mi-chan')
  await run('pin miko')
  const list = (await run('badges')).text ?? ''
  expect(list).toMatch(/🏷 名付け親 · Name Giver {2}✓/)
  expect(list).toMatch(/📌 推し · My Favourite {2}✓/)
  expect(list).toContain('/30')
})

test('pressing an animal in the Forest pane redraws the picture above the prompt, with the same friend', async ($, on) => {
  const { run } = await start($, on, { met: ['miko', 'poet'], hearts: { miko: 5, poet: 3 } })
  await run('poet')
  const above = await $.ui.mount({ ...ABOVE, surface: 'desktop' } as never)
  const before = (await above.find({ type: 'Svg' })) as { props?: { alt?: string } } | undefined
  expect(before?.props?.alt).toContain('文学くま')

  const pane = await $.ui.mount({ ...FOREST, surface: 'desktop' } as never)
  await pane.press({ key: 'animal-rabbit' })
  const after = (await above.find({ type: 'Svg' })) as { props?: { alt?: string; source?: string } } | undefined
  expect(after?.props?.alt).toContain('文学うさぎ')
  await pane.unmount()
  await above.unmount()
})

test('the Forest pane shows friends as cards, the rarest first, a page at a time, with filters', async ($, on) => {
  const many = ['miko', 'poet', 'ninja', 'samurai', 'salaryman', 'sun', 'moon', 'ekiin', 'kashu', 'police', 'magician', 'tantei', 'isha', 'sensei', 'chef']
  const { run } = await start($, on, { met: many, hearts: { miko: 9, poet: 1 }, found: ['poet:SSR', 'chef:SR'] })
  await run('miko')
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...FOREST, surface } as never)
    const cards = async () => (await ui.findAll({ type: 'Text', text: /^♥ \d+$/ })).length
    // A page holds 12 cards; the rest are on the next page.
    expect(await cards()).toBe(12)
    expect(await ui.find({ type: 'Text', text: /^page 1\/2$/ })).toBeDefined()
    // The SSR card comes before the SR card, and the most-loved normal friend after both.
    const tags = (await ui.findAll({ type: 'Text', text: /^(👑 SSR|🌸 SR)$/ })).map(t => t.text)
    expect(tags.indexOf('👑 SSR')).toBeLessThan(tags.indexOf('🌸 SR'))
    const names = (await ui.findAll({ type: 'Text', text: /くま$/ })).map(t => t.text ?? '')
    // The last match is the card (the friend with you is also named at the top).
    const at = (re: RegExp) => names.map(n => re.test(n)).lastIndexOf(true)
    expect(at(/文学/)).toBeLessThan(at(/巫女/))
    expect(await ui.find({ key: 'call-poet-SSR' } as never)).toBeDefined()

    await ui.press({ key: 'page-next' })
    expect(await cards()).toBeGreaterThanOrEqual(many.length - 12)
    expect(await ui.find({ type: 'Text', text: /^page 2\/2$/ })).toBeDefined()
    await ui.press({ key: 'page-next' })
    expect(await ui.find({ type: 'Text', text: /^page 2\/2$/ })).toBeDefined()

    // The SSR chip: only friends with an SSR form, back on page one.
    await ui.press({ key: 'filter-SSR' })
    expect(await cards()).toBeGreaterThanOrEqual(1)
    expect(await ui.find({ key: 'call-poet-SSR' } as never)).toBeDefined()
    expect(await ui.find({ key: 'call-miko' } as never)).toBeUndefined()
    expect(await ui.find({ key: 'page-next' } as never)).toBeUndefined()
    await ui.press({ key: 'filter-SR' })
    expect(await ui.find({ key: 'call-chef-SR' } as never)).toBeDefined()
    expect(await ui.find({ key: 'call-poet-SSR' } as never)).toBeUndefined()
    // The N chip: friends with no rare form yet.
    await ui.press({ key: 'filter-N' })
    expect(await ui.find({ key: 'filter-N' } as never)).toBeDefined()
    expect(await cards()).toBe(12)
    expect(await ui.find({ key: 'call-chef-SR' } as never)).toBeUndefined()
    expect(await ui.find({ key: 'call-poet-SSR' } as never)).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^(👑 SSR|🌸 SR)$/ })).toBeUndefined()
    await ui.press({ key: 'filter-all' })
    expect(await cards()).toBe(12)

    // On the terminal the body is a scroll box, so it scrolls to the end (desktop scrolls the whole pane).
    if (surface === 'terminal') expect(JSON.stringify(await ui.drawn())).toContain('"overflowY":"scroll"')
    await ui.unmount()
  }
})

import type { EngineInterface } from 'claude-code'

// ---- The desktop app ---------------------------------------------------------------
// The same plugin runs in the terminal and in the desktop app's Code tab, with one store and
// the shared save, so the friends, hearts, nicknames and finds are the same in both. The
// desktop draws no welcome sign and no status line, so it gets their parts its own way:
//   - a card beside the prompt: the friend, its level and the context meter;
//   - the Forest pane (/mofu forest, or the 🌲 forest button above the prompt): the welcome
//     sign's greeting, omikuji and kanji, the animals, and your friends to call.
// This file draws them from plain data; register.tsx's hooks gather the data and the presses.
// The band above the prompt and the spinner are drawn by register.tsx on every surface.

export const FOREST_PANE = 'forest'
// A friend card's width in columns, border included; the pane fits as many in a row as it can.
export const CARD_COLUMNS = 28
// Cards on one page of the shelf: few enough pictures that the pane scrolls smoothly.
export const CARDS_PER_PAGE = 12
const RARITY_LOOK = [
  { tag: '', color: undefined },
  { tag: '🌸 SR', color: '#f4a7c0' },
  { tag: '👑 SSR', color: '#f9c74f' },
] as const

type Elements = ReturnType<EngineInterface['ui']['resolve']>

// A friend's picture (art.ts), where the surface draws SVG (the desktop app); nothing on the
// terminal, which keeps its text faces.
export type Picture = { source: string; alt: string; width: number; height: number }
export const friendPicture = (els: Elements, p: Picture | null) =>
  p !== null && 'Svg' in els ? <els.Svg source={p.source} alt={p.alt} width={p.width} height={p.height} /> : null

export type Meter = { icon: string; bar: string; percent: number; color: string; note: string }
export type CardData = {
  face: string
  name: string
  color: string
  level: number
  levelColor: string
  meter: Meter
  isRoomy: boolean
}

// The card beside the prompt, in place of the terminal's status line.
export const besideCard = ({ Box, Text }: Elements, d: CardData) => (
  <Box flexDirection="row" gap={1}>
    <Text bold color={d.color}>{d.face}</Text>
    {d.isRoomy && <Text color={d.color}>{d.name}</Text>}
    <Text color={d.levelColor}>♥Lv.{d.level}</Text>
    <Text color={d.meter.color}>{d.meter.icon}{d.meter.bar} {d.meter.percent}%</Text>
  </Box>
)

export type ForestData = {
  sign: { line: string; color: string; holiday: string | null; omikuji: string; isDrawn: boolean; word: string; kanji: string }
  friend: { face: string; name: string; color: string; hearts: ReadonlyArray<{ ch: string; color: string }>; level: number; progress: string; picture: Picture | null }
  meter: Meter
  meterHint: string
  animals: ReadonlyArray<{ id: string; label: string }>
  friendsTitle: string
  // Every friend, as a card, the rarest first. `rarity` is the best form you have (0 normal,
  // 1 SR, 2 SSR); `here` is the form that is with you, or null; `forms` are the rare forms
  // you have found, each with its own call button.
  friends: ReadonlyArray<{
    id: string; index: number; face: string; name: string; color: string; hearts: number; rarity: number; here: number | null; picture: Picture | null
    forms: ReadonlyArray<{ rare: number; tag: string; label: string }>
  }>
  // The pane's width, to fit the cards in rows.
  columns: number
  // The chat with the friend with you: the last lines, a note (which model answered, talks
  // left, or why there is no reply) and the box to type in.
  chat: {
    title: string
    lines: ReadonlyArray<{ id: string; who: string; text: string; color: string | null }>
    waiting: string | null
    note: string | null
    placeholder: string
  }
  // The filter chips and the page of cards shown (`friends` is that page alone).
  shelf: { filters: ReadonlyArray<{ id: string; label: string; isOn: boolean }>; page: number; pages: number }
  // The badge shelf: every badge, earned ones in colour and locked ones dimmed, in rows; and
  // a few locked ones with how to earn them.
  badges: { title: string; rows: ReadonlyArray<ReadonlyArray<{ id: string; icon: string; isGot: boolean }>>; next: ReadonlyArray<string> }
  footer: string
}
export type ForestActions = {
  onAnimal: (id: string) => void
  onCall: (index: number, rare: number) => void
  onTalk: (text: string) => void
  onFilter: (id: string) => void
  onPage: (by: number) => void
}

// The Forest pane.
export const forestPane = (els: Elements, d: ForestData, act: ForestActions) => {
  const { Box, Button, Text } = els
  // The body scrolls (the terminal's wheel and keys reach the end); other surfaces scroll the
  // whole pane themselves.
  return (
  <Box flexDirection="column">
  <Box overflowY="scroll" flexDirection="column" gap={1} paddingRight={3}>
    {friendPicture(els, d.friend.picture)}
    <Box flexDirection="column">
      <Text bold color={d.sign.color}>{d.sign.line}</Text>
      {d.sign.holiday !== null && <Text color="#f9c74f">{d.sign.holiday}</Text>}
      <Text dimColor={!d.sign.isDrawn}>{d.sign.omikuji}</Text>
      <Text>{d.sign.word}</Text>
      <Text>{d.sign.kanji}</Text>
    </Box>

    <Box flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Text bold color={d.friend.color}>{d.friend.face}</Text>
        <Text color={d.friend.color}>{d.friend.name}</Text>
        <Text>
          {d.friend.hearts.map((c, i) => (
            <Text key={`h${i}`} color={c.color}>{c.ch}</Text>
          ))}
        </Text>
        <Text dimColor>Lv.{d.friend.level} ({d.friend.progress})</Text>
      </Box>
      <Text color={d.meter.color}>{d.meter.icon}{d.meter.bar} {d.meter.percent}%{d.meter.note}  <Text dimColor>{d.meterHint}</Text></Text>
    </Box>

    <Box flexDirection="column">
      <Text bold>{d.chat.title}</Text>
      {d.chat.lines.map(l => (
        <Text key={`talk-${l.id}`} wrap="wrap">
          <Text bold color={l.color ?? undefined} dimColor={l.color === null}>{l.who}: </Text>
          <Text color={l.color ?? undefined} dimColor={l.color === null}>{l.text}</Text>
        </Text>
      ))}
      {d.chat.waiting !== null && <Text dimColor>{d.chat.waiting}</Text>}
      <els.Input key="chat-input" placeholder={d.chat.placeholder} submitLabel="send" onSubmit={text => act.onTalk(text)} />
      {d.chat.note !== null && <Text dimColor>{d.chat.note}</Text>}
    </Box>

    <Box flexDirection="column">
      <Text bold>🐾 Animal</Text>
      <Box flexDirection="row" gap={1}>
        {d.animals.map(a => (
          <Button key={`animal-${a.id}`} label={a.label} onPress={() => act.onAnimal(a.id)} />
        ))}
      </Box>
    </Box>

    <Box flexDirection="column">
      <Text bold>{d.friendsTitle}</Text>
      <Box flexDirection="row" gap={1}>
        {d.shelf.filters.map(c => (
          <Button key={`filter-${c.id}`} label={`${c.isOn ? '▸ ' : ''}${c.label}`} onPress={() => act.onFilter(c.id)} />
        ))}
      </Box>
      {d.friends.length === 0 && <Text dimColor>No friends here yet · rare forms come from rare pulls in new sessions~</Text>}
      {cardRows(d.friends, d.columns).map((row, n) => (
        <Box key={`cards-${n}`} flexDirection="row" gap={1}>
          {row.map(f => friendCard(els, f, act))}
        </Box>
      ))}
      {d.shelf.pages > 1 && (
        <Box flexDirection="row" gap={1} alignItems="center">
          <Button key="page-prev" label="◀ prev" onPress={() => act.onPage(-1)} />
          <Text dimColor>page {d.shelf.page + 1}/{d.shelf.pages}</Text>
          <Button key="page-next" label="next ▶" onPress={() => act.onPage(1)} />
        </Box>
      )}
    </Box>

    <Box flexDirection="column">
      <Text bold>{d.badges.title}</Text>
      {d.badges.rows.map((row, i) => (
        <Box key={`badges-${i}`} flexDirection="row" gap={1}>
          {row.map(b => (
            <Text key={`badge-${b.id}`} dimColor={!b.isGot}>{b.isGot ? b.icon : '🔒'}</Text>
          ))}
        </Box>
      ))}
      {d.badges.next.map((line, i) => (
        <Text key={`next-${i}`} dimColor>{line}</Text>
      ))}
    </Box>

    <Text dimColor>{d.footer}</Text>
  </Box>
  </Box>
  )
}

type Friend = ForestData['friends'][number]

// The cards in rows of as many as the pane's width holds.
const cardRows = (friends: ReadonlyArray<Friend>, columns: number): Friend[][] => {
  const per = Math.max(1, Math.floor((columns - 3 + 1) / (CARD_COLUMNS + 1)))
  const rows: Friend[][] = []
  for (let i = 0; i < friends.length; i += per) rows.push(friends.slice(i, i + per))
  return rows
}

// One friend's card: its rarity, picture or face, name, hearts and call buttons.
const friendCard = (els: Elements, f: Friend, act: ForestActions) => {
  const { Box, Button, Text } = els
  const look = RARITY_LOOK[f.rarity] ?? RARITY_LOOK[0]
  return (
    <Box key={`friend-${f.id}`} flexDirection="column" width={CARD_COLUMNS} borderStyle="round"
      borderColor={f.here !== null ? f.color : look.color} paddingX={1}>
      <Box flexDirection="row" gap={1}>
        {look.tag !== '' && <Text bold color={look.color}>{look.tag}</Text>}
        {f.here !== null && <Text color={f.color}>▸ with you</Text>}
      </Box>
      {f.picture !== null && 'Svg' in els ? friendPicture(els, f.picture) : <Text bold color={f.color}>{f.face}</Text>}
      <Text color={f.color} wrap="truncate-end">{f.name}</Text>
      <Text dimColor>♥ {f.hearts}</Text>
      <Box flexDirection="row" gap={1}>
        {f.here !== 0 && <Button key={`call-${f.id}`} label="call" onPress={() => act.onCall(f.index, 0)} />}
        {f.forms.filter(m => m.rare !== f.here).map(m => (
          <Button key={`call-${f.id}-${m.tag}`} label={m.label} onPress={() => act.onCall(f.index, m.rare)} />
        ))}
      </Box>
    </Box>
  )
}

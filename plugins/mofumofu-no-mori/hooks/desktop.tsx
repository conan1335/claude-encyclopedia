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
export const MAX_FRIENDS_SHOWN = 12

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
  // `here` is the form of this friend that is with you (0 normal, 1 SR, 2 SSR), or null; `forms`
  // are the rare forms you have found, each with its own call button.
  friends: ReadonlyArray<{
    id: string; index: number; face: string; name: string; color: string; hearts: number; here: number | null; picture: Picture | null
    forms: ReadonlyArray<{ rare: number; tag: string; label: string }>
  }>
  more: string | null
  // The badge shelf: every badge, earned ones in colour and locked ones dimmed, in rows; and
  // a few locked ones with how to earn them.
  badges: { title: string; rows: ReadonlyArray<ReadonlyArray<{ id: string; icon: string; isGot: boolean }>>; next: ReadonlyArray<string> }
  footer: string
}
export type ForestActions = {
  onAnimal: (id: string) => void
  onCall: (index: number, rare: number) => void
}

// The Forest pane.
export const forestPane = (els: Elements, d: ForestData, act: ForestActions) => {
  const { Box, Button, Text } = els
  return (
  <Box flexDirection="column" gap={1}>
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
      <Text bold>🐾 Animal</Text>
      <Box flexDirection="row" gap={1}>
        {d.animals.map(a => (
          <Button key={`animal-${a.id}`} label={a.label} onPress={() => act.onAnimal(a.id)} />
        ))}
      </Box>
    </Box>

    <Box flexDirection="column">
      <Text bold>{d.friendsTitle}</Text>
      {d.friends.map(f => (
        <Box key={`friend-${f.id}`} flexDirection="row" gap={1}>
          <Text color={f.color}>{f.here !== null ? '▸' : ' '}</Text>
          {f.picture !== null && 'Svg' in els ? friendPicture(els, f.picture) : <Text color={f.color}>{f.face}</Text>}
          <Text color={f.color}>{f.name}</Text>
          <Text dimColor>♥ {f.hearts}</Text>
          {f.here !== 0 && <Button key={`call-${f.id}`} label="call" onPress={() => act.onCall(f.index, 0)} />}
          {f.forms.filter(m => m.rare !== f.here).map(m => (
            <Button key={`call-${f.id}-${m.tag}`} label={m.label} onPress={() => act.onCall(f.index, m.rare)} />
          ))}
        </Box>
      ))}
      {d.more !== null && <Text dimColor>{d.more}</Text>}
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
  )
}

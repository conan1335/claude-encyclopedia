// ---- Pictures of the friends (the desktop app) ------------------------------------
// Original drawings, made here as SVG: a hand-drawn sticker look (a soft thick outline, a
// round face, pink cheeks, a bold word beside them). Each animal has its own head; each
// character dresses up from the parts below (a hat, an outfit, what it wears and holds, how
// it acts), as its `look` in the sealed character data says. The mood sets the face and the
// pose: a singer sings into its microphone, a station master salutes. The terminal cannot
// draw SVG and keeps its text faces.

export type ArtAnimal = 'bear' | 'dog' | 'cat' | 'bird' | 'rabbit'
export type ArtMood = 'idle' | 'working' | 'happy' | 'oops'
// What a character wears and does. Every part is optional; a character with no costume shows
// its item (an emoji) as a badge instead.
export type Look = {
  hat?: string
  outfit?: string
  wear?: readonly string[]
  hold?: string
  act?: 'sing' | 'salute' | 'thumbs' | 'sleepy'
  // The character's own expression in a mood, where it is not the usual one (a reaper smirks
  // when happy, a strict reviewer stays stern).
  face?: Partial<Record<ArtMood, Expr>>
  fx?: readonly string[]
  words?: Partial<Record<ArtMood, readonly [string, string]>>
}
export type Expr = 'smirk' | 'sly' | 'stern' | 'serious' | 'calm' | 'proud' | 'cool' | 'tired' | 'shy'
export type ArtInput = { animal: ArtAnimal; mood: ArtMood; badge: string; rare: number; seed: string; word?: boolean; look?: Look }

const INK = '#5b3a29'
const GOLD = '#e7b938'
const NAVY = '#24395f'

type Coat = { fur: string; inner: string; muzzle: string | null; shade: string }
const COATS: Record<ArtAnimal, Coat> = {
  bear: { fur: '#b0773f', inner: '#8a5a2e', muzzle: '#fff7ee', shade: '#9a6634' },
  dog: { fur: '#ecc791', inner: '#a96f3c', muzzle: '#fffaf2', shade: '#d6ad74' },
  cat: { fur: '#f4b66e', inner: '#f7b6c2', muzzle: null, shade: '#dc8e3e' },
  bird: { fur: '#ffd84d', inner: '#f2c230', muzzle: null, shade: '#efbf22' },
  rabbit: { fur: '#fbf3ee', inner: '#f7b6c2', muzzle: null, shade: '#eaded7' },
}

const WORDS: Record<ArtMood, readonly [string, string]> = {
  idle: ['のんびり', '〜'],
  working: ['カタ', 'カタ'],
  happy: ['やった', 'ー!'],
  oops: ['えーん', '…'],
}

// A small, steady wobble, so the lines look drawn by hand but each friend always looks the same.
const noise = (seed: string) => {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0
  return () => {
    h ^= h << 13; h >>>= 0
    h ^= h >>> 17
    h ^= h << 5; h >>>= 0
    return (h % 1000) / 1000 - 0.5
  }
}
const n1 = (v: number) => Math.round(v * 10) / 10

// A closed, slightly uneven round shape through points around an ellipse.
const blob = (cx: number, cy: number, rx: number, ry: number, wobble: number, rand: () => number, points = 12): string => {
  const pts = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2
    const k = 1 + rand() * wobble
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as const
  })
  let d = ''
  for (let i = 0; i < points; i += 1) {
    const p0 = pts[(i - 1 + points) % points] as readonly [number, number]
    const p1 = pts[i] as readonly [number, number]
    const p2 = pts[(i + 1) % points] as readonly [number, number]
    const p3 = pts[(i + 2) % points] as readonly [number, number]
    if (i === 0) d += `M${n1(p1[0])} ${n1(p1[1])}`
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += `C${n1(c1x)} ${n1(c1y)} ${n1(c2x)} ${n1(c2y)} ${n1(p2[0])} ${n1(p2[1])}`
  }
  return `${d}Z`
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const stroke = (color: string, width: number) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`
const line = stroke(INK, 5)
const fill = (color: string, width = 6) => `fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"`

// ---- The animals' heads --------------------------------------------------------------

const ears = (animal: ArtAnimal, c: Coat, rand: () => number): string => {
  switch (animal) {
    case 'bear':
      return `<path d="${blob(48, 52, 26, 25, 0.06, rand)}" ${fill(c.fur)}/><path d="${blob(152, 52, 26, 25, 0.06, rand)}" ${fill(c.fur)}/>` +
        `<ellipse cx="50" cy="55" rx="12" ry="11" fill="${c.inner}"/><ellipse cx="150" cy="55" rx="12" ry="11" fill="${c.inner}"/>`
    case 'dog':
      return ''
    case 'cat':
      return `<path d="M40 78 L50 22 L88 52 Z" ${fill(c.fur)}/><path d="M160 78 L150 22 L112 52 Z" ${fill(c.fur)}/>` +
        `<path d="M52 64 L56 38 L74 54 Z" fill="${c.inner}"/><path d="M148 64 L144 38 L126 54 Z" fill="${c.inner}"/>`
    case 'rabbit':
      return `<path d="${blob(72, 22, 17, 46, 0.04, rand)}" ${fill(c.fur)}/><path d="${blob(128, 22, 17, 46, 0.04, rand)}" ${fill(c.fur)}/>` +
        `<ellipse cx="72" cy="26" rx="7" ry="32" fill="${c.inner}"/><ellipse cx="128" cy="26" rx="7" ry="32" fill="${c.inner}"/>`
    case 'bird':
      return `<path d="M96 46 C90 26 100 18 104 30 C108 18 120 24 110 46" ${fill(c.shade)}/>`
  }
}

// What sits on the head itself: a dog's floppy ears, a cat's stripes.
const onHead = (animal: ArtAnimal, c: Coat): string =>
  animal === 'dog'
    ? `<path d="M50 54 C22 56 10 104 22 132 C32 150 52 136 56 112 C60 92 64 70 50 54 Z" ${fill(c.inner)}/>` +
      `<path d="M150 54 C178 56 190 104 178 132 C168 150 148 136 144 112 C140 92 136 70 150 54 Z" ${fill(c.inner)}/>`
    : animal === 'cat'
      ? `<path d="M90 56 L92 70 M100 52 L100 68 M110 56 L108 70" ${stroke(c.shade, 5)}/>`
      : ''

const drop = (x: number, y: number) =>
  `<path d="M${x} ${y} C${x - 6} ${y + 12} ${x - 4} ${y + 20} ${x + 2} ${y + 20} C${x + 8} ${y + 20} ${x + 10} ${y + 12} ${x} ${y} Z" fill="#7cc7f2" stroke="${INK}" stroke-width="3"/>`

const eyes = (mood: ArtMood, look: Look): string => {
  const expr = look.face?.[mood]
  if (expr !== undefined && !isSinging(look, mood)) return EXPR[expr].eyes + (mood === 'working' ? drop(162, 70) : mood === 'oops' ? drop(66, 114) : '')
  if (look.act === 'sleepy' && mood !== 'oops') {
    return `<path d="M62 102 Q74 110 86 102" ${line}/><path d="M114 102 Q126 110 138 102" ${line}/>`
  }
  switch (mood) {
    case 'idle':
      return `<circle cx="74" cy="100" r="6" fill="${INK}"/><circle cx="126" cy="100" r="6" fill="${INK}"/>`
    case 'working':
      return `<circle cx="74" cy="102" r="6" fill="${INK}"/><circle cx="126" cy="102" r="6" fill="${INK}"/>` +
        `<path d="M62 86 L84 92" ${line}/><path d="M138 86 L116 92" ${line}/>${drop(162, 70)}`
    case 'happy':
      return `<path d="M62 104 Q74 88 86 104" ${line}/><path d="M114 104 Q126 88 138 104" ${line}/>`
    case 'oops':
      return `<path d="M64 92 L80 100 L64 108" ${line}/><path d="M136 92 L120 100 L136 108" ${line}/>${drop(66, 114)}${drop(134, 114)}`
  }
}

// Eyes and a mouth for each expression (the mouth on the muzzle; a bird keeps its beak).
const EXPR: Record<Expr, { eyes: string; mouth: string }> = {
  smirk: {
    eyes: `<path d="M62 100 L86 100" ${line}/><path d="M114 100 L138 100" ${line}/><circle cx="76" cy="104" r="4" fill="${INK}"/><circle cx="128" cy="104" r="4" fill="${INK}"/>`,
    mouth: `<path d="M88 136 Q104 142 116 128" ${line}/>`,
  },
  sly: {
    eyes: `<path d="M62 96 L86 102" ${line}/><path d="M138 96 L114 102" ${line}/><circle cx="80" cy="106" r="4" fill="${INK}"/><circle cx="132" cy="106" r="4" fill="${INK}"/>`,
    mouth: `<path d="M86 134 Q100 140 114 132" ${line}/>`,
  },
  stern: {
    eyes: `<path d="M60 86 L86 96" ${line}/><path d="M140 86 L114 96" ${line}/><circle cx="76" cy="104" r="5" fill="${INK}"/><circle cx="124" cy="104" r="5" fill="${INK}"/>`,
    mouth: `<path d="M88 140 Q100 132 112 140" ${line}/>`,
  },
  serious: {
    eyes: `<path d="M62 88 L86 90" ${line}/><path d="M138 88 L114 90" ${line}/><circle cx="74" cy="102" r="5" fill="${INK}"/><circle cx="126" cy="102" r="5" fill="${INK}"/>`,
    mouth: `<path d="M90 136 L110 136" ${line}/>`,
  },
  calm: {
    eyes: `<path d="M62 100 Q74 108 86 100" ${line}/><path d="M114 100 Q126 108 138 100" ${line}/>`,
    mouth: `<path d="M90 132 Q100 140 110 132" ${line}/>`,
  },
  proud: {
    eyes: `<path d="M62 102 Q74 92 86 102" ${line}/><path d="M114 102 Q126 92 138 102" ${line}/><path d="M60 86 L84 82 M140 86 L116 82" ${line}/>`,
    mouth: `<path d="M86 130 Q100 144 114 130" ${line}/>`,
  },
  cool: {
    eyes: `<path d="M62 100 L86 100" ${line}/><path d="M114 100 L138 100" ${line}/>`,
    mouth: `<path d="M92 134 Q104 138 112 130" ${line}/>`,
  },
  tired: {
    eyes: `<path d="M62 98 L86 98" ${line}/><path d="M114 98 L138 98" ${line}/><circle cx="74" cy="104" r="4" fill="${INK}"/><circle cx="126" cy="104" r="4" fill="${INK}"/><path d="M64 112 Q74 116 84 112 M116 112 Q126 116 136 112" ${stroke('#8a6a8a', 3)}/>`,
    mouth: `<path d="M88 140 Q94 134 100 140 Q106 146 112 140" ${line}/>`,
  },
  shy: {
    eyes: `<circle cx="74" cy="102" r="5" fill="${INK}"/><circle cx="126" cy="102" r="5" fill="${INK}"/><path d="M50 124 L60 120 M56 128 L66 124 M134 120 L144 124 M140 124 L150 128" ${stroke('#e5739f', 3)}/>`,
    mouth: `<path d="M92 136 Q96 132 100 136 Q104 140 108 136" ${line}/>`,
  },
}

const isSinging = (look: Look, mood: ArtMood) => look.act === 'sing' && (mood === 'happy' || mood === 'working')

const mouth = (animal: ArtAnimal, mood: ArtMood, c: Coat, look: Look): string => {
  const sing = isSinging(look, mood)
  if (animal === 'bird') {
    if (sing) {
      return `<path d="M84 116 L100 104 L116 116 Z" ${fill('#f08a24', 5)}/><path d="M88 124 L100 140 L112 124 Z" ${fill('#f08a24', 5)}/>`
    }
    const beak = `<path d="M86 118 L100 108 L114 118 L100 128 Z" ${fill('#f08a24', 5)}/>`
    return mood === 'happy' ? `${beak}<path d="M92 128 Q100 138 108 128" ${line}/>`
      : mood === 'oops' ? `${beak}<path d="M90 140 Q95 134 100 140 Q105 146 110 140" ${line}/>` : beak
  }
  const muzzle = c.muzzle === null ? '' : `<path d="${blob(100, 134, 46, 34, 0.03, noise(animal), 12)}" fill="${c.muzzle}"/>`
  const nose = animal === 'cat' || animal === 'rabbit'
    ? `<path d="M93 116 L107 116 L100 124 Z" fill="#f28aa0" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
    : `<ellipse cx="100" cy="116" rx="10" ry="7" fill="${INK}"/>`
  const whiskers = animal === 'cat' ? `<path d="M52 118 L30 112 M52 126 L28 128 M148 118 L170 112 M148 126 L172 128" ${stroke(INK, 3)}/>` : ''
  if (sing) {
    // A round, open mouth: singing.
    return `${muzzle}${whiskers}<ellipse cx="100" cy="140" rx="12" ry="15" ${fill('#7a3b2e', 5)}/><ellipse cx="100" cy="148" rx="6" ry="4" fill="#f28aa0"/>${nose}`
  }
  const expr = look.face?.[mood]
  if (expr !== undefined) return `${muzzle}${whiskers}${EXPR[expr].mouth}${nose}`
  const shape = {
    idle: animal === 'rabbit' ? 'M100 124 L92 134 M100 124 L108 134' : 'M100 123 L100 130 M86 130 Q93 138 100 130 Q107 138 114 130',
    working: 'M100 123 L100 131 M92 136 L108 136',
    happy: 'M84 130 Q100 156 116 130 Z',
    oops: 'M86 140 Q93 132 100 140 Q107 148 114 140',
  }[mood]
  const tongue = mood === 'happy' ? `<path d="M92 141 Q100 152 108 141 Q100 136 92 141 Z" fill="#f28aa0"/>` : ''
  const open = mood === 'happy' ? `<path d="${shape}" ${fill('#7a3b2e', 5)}/>${tongue}` : `<path d="${shape}" ${line}/>`
  return `${muzzle}${whiskers}${open}${nose}`
}

// ---- Hats ------------------------------------------------------------------------------

const crown = (x: number, y: number, w: number, h: number, color: string, gem: string) =>
  `<path d="M${x} ${y + h} L${x} ${y + h * 0.35} L${x + w * 0.25} ${y + h * 0.7} L${x + w / 2} ${y} L${x + w * 0.75} ${y + h * 0.7} L${x + w} ${y + h * 0.35} L${x + w} ${y + h} Z" ${fill(color, 4)}/>` +
  `<circle cx="${x + w / 2}" cy="${y + h * 0.66}" r="${Math.max(3, w / 14)}" fill="${gem}" stroke="${INK}" stroke-width="2"/>`

const HATS: Record<string, string> = {
  // A railway conductor's cap: navy, a gold band, a winged wheel badge, a black visor.
  conductor:
    `<path d="M50 56 C52 30 148 30 150 56 L148 70 L52 70 Z" ${fill(NAVY, 5)}/><rect x="53" y="58" width="94" height="9" fill="${GOLD}"/>` +
    `<path d="M48 70 C80 86 120 86 152 70 C120 78 80 78 48 70 Z" ${fill('#141b2b', 4)}/>` +
    `<path d="M86 46 L74 40 M114 46 L126 40" ${stroke(GOLD, 5)}/><circle cx="100" cy="46" r="10" ${fill(GOLD, 3)}/>` +
    `<path d="M100 38 L100 54 M92 46 L108 46 M94 40 L106 52 M106 40 L94 52" ${stroke(INK, 2)}/>`,
  toque:
    `<path d="M64 62 L64 42 C46 40 48 12 70 16 C74 -2 98 -4 102 10 C110 -4 134 0 132 18 C154 16 152 42 136 42 L136 62 Z" ${fill('#ffffff', 5)}/>` +
    `<path d="M64 52 L136 52" ${stroke('#e6e0d8', 4)}/>`,
  hachimaki:
    `<path d="M30 74 C70 62 130 62 170 74 L170 86 C130 76 70 76 30 86 Z" ${fill('#ffffff', 4)}/>` +
    `<path d="M40 78 L56 72 M64 74 L80 70 M88 72 L104 70 M112 70 L128 72 M136 72 L152 76" ${stroke('#2f6fb3', 4)}/>` +
    `<path d="M168 78 L186 66 M168 82 L190 86" ${stroke(INK, 5)}/>`,
  'nurse-cap': `<path d="M66 54 L72 28 L128 28 L134 54 C112 46 88 46 66 54 Z" ${fill('#ffffff', 5)}/><path d="M100 32 L100 46 M93 39 L107 39" ${stroke('#e5534b', 5)}/>`,
  deerstalker:
    `<path d="M46 66 C46 22 154 22 154 66 Z" ${fill('#a77a4a', 5)}/>` +
    `<path d="M60 40 L140 40 M54 52 L146 52 M80 28 L76 66 M100 26 L100 66 M120 28 L124 66" ${stroke('#7d5732', 3)}/>` +
    `<path d="M44 66 C70 80 130 80 156 66 C130 72 70 72 44 66 Z" ${fill('#8d633b', 4)}/><circle cx="100" cy="26" r="5" ${fill('#8d633b', 3)}/>`,
  fedora:
    `<path d="M30 62 C60 72 140 72 170 62 C150 56 50 56 30 62 Z" ${fill('#6d5a4a', 5)}/>` +
    `<path d="M58 60 C56 30 72 22 100 30 C128 22 144 30 142 60 Z" ${fill('#7d6857', 5)}/><path d="M58 52 L142 52" ${stroke('#3b2f27', 7)}/>`,
  'tophat-black': `<path d="M48 56 C70 66 130 66 152 56 C130 50 70 50 48 56 Z" ${fill('#2a2a33', 5)}/><path d="M68 56 L70 8 L130 8 L132 56 Z" ${fill('#2a2a33', 5)}/><path d="M69 44 L131 44" ${stroke('#c0392b', 7)}/>`,
  'tophat-white': `<path d="M48 56 C70 66 130 66 152 56 C130 50 70 50 48 56 Z" ${fill('#ffffff', 5)}/><path d="M68 56 L70 8 L130 8 L132 56 Z" ${fill('#ffffff', 5)}/><path d="M69 44 L131 44" ${stroke('#5b7bd5', 7)}/>`,
  eboshi: `<path d="M70 58 C66 30 80 2 112 0 C112 20 128 40 132 58 Z" ${fill('#1f1f26', 5)}/><path d="M70 50 L132 50" ${stroke('#5a5a66', 3)}/>`,
  beret: `<path d="M42 62 C40 34 100 22 150 40 C164 46 160 60 150 62 Z" ${fill('#8e3b4f', 5)}/><path d="M98 26 L102 16" ${stroke(INK, 5)}/>`,
  kasa: `<path d="M14 68 L100 8 L186 68 C130 76 70 76 14 68 Z" ${fill('#dcb46e', 5)}/><path d="M100 8 L56 70 M100 8 L100 74 M100 8 L144 70" ${stroke('#b58e48', 3)}/>`,
  'ninja-hood':
    `<path d="M28 98 C22 40 60 30 100 30 C140 30 178 40 172 98 C160 74 140 70 100 70 C60 70 40 74 28 98 Z" ${fill('#2c3550', 5)}/>` +
    `<path d="M168 72 L190 58 M170 80 L194 82" ${stroke('#2c3550', 6)}/>`,
  topknot: `<path d="M92 50 C90 34 110 34 108 50 Z" ${fill('#2a2a33', 4)}/><path d="M84 30 C96 24 112 26 120 34 C110 38 94 38 84 30 Z" ${fill('#2a2a33', 4)}/>`,
  'miko-bow':
    `<path d="M140 40 C120 22 112 46 136 50 Z" ${fill('#e5534b', 4)}/><path d="M144 40 C164 22 172 46 148 50 Z" ${fill('#e5534b', 4)}/>` +
    `<circle cx="142" cy="44" r="6" ${fill('#ffffff', 3)}/><path d="M138 50 L130 70 M146 50 L154 70" ${stroke('#ffffff', 5)}/>`,
  nightcap:
    `<path d="M50 64 C46 26 90 10 132 24 C160 34 176 64 186 86 C168 62 150 54 150 64 Z" ${fill('#5b7bd5', 5)}/>` +
    `<path d="M48 62 C80 54 120 54 152 62" ${stroke('#ffffff', 8)}/><circle cx="188" cy="90" r="9" ${fill('#ffffff', 4)}/>` +
    `<path d="M102 32 C94 36 94 48 104 50 C98 46 98 38 102 32 Z" fill="${GOLD}"/>`,
  'head-mirror': `<path d="M34 78 C60 58 140 58 166 78" ${stroke('#e8e8ec', 8)}/><circle cx="100" cy="58" r="16" ${fill('#dfe7ef', 4)}/><circle cx="100" cy="58" r="6" fill="#a9b8c7"/>`,
  mortarboard:
    `<path d="M66 50 L66 62 C90 70 110 70 134 62 L134 50 Z" ${fill('#2a2a33', 4)}/><path d="M40 40 L100 22 L160 40 L100 58 Z" ${fill('#2a2a33', 4)}/>` +
    `<path d="M100 40 L150 50 L150 70" ${stroke(GOLD, 3)}/><circle cx="150" cy="72" r="4" fill="${GOLD}"/>`,
  headphones: `<path d="M34 100 C30 34 170 34 166 100" ${stroke('#3a3a44', 9)}/><rect x="18" y="88" width="22" height="36" rx="9" ${fill('#5a5a66', 4)}/><rect x="160" y="88" width="22" height="36" rx="9" ${fill('#5a5a66', 4)}/>`,
  beanie:
    `<path d="M40 66 C36 22 164 22 160 66 Z" ${fill('#3b3b46', 5)}/><path d="M38 62 L162 62" ${stroke('#2a2a33', 10)}/>` +
    `<path d="M70 34 L70 56 M90 28 L90 56 M110 28 L110 56 M130 34 L130 56" ${stroke('#4c4c58', 3)}/>`,
  'bun-gray':
    `<path d="M40 74 C40 40 70 34 100 34 C130 34 160 40 160 74 C140 56 60 56 40 74 Z" ${fill('#c9c9cf', 5)}/>` +
    `<circle cx="100" cy="28" r="16" ${fill('#c9c9cf', 5)}/><path d="M86 22 L120 14" ${stroke('#8e3b4f', 4)}/>`,
  'helmet-green':
    `<path d="M32 74 C30 22 170 22 168 74 C140 66 60 66 32 74 Z" ${fill('#6b7d4a', 5)}/><path d="M32 74 L168 74" ${stroke('#55643a', 6)}/>`,
  kanzashi:
    `<path d="M34 78 C26 32 70 18 100 20 C130 18 174 32 166 78 C150 52 50 52 34 78 Z" ${fill('#1f1f26', 5)}/><path d="M70 22 C80 6 120 6 130 22 Z" ${fill('#1f1f26', 4)}/>` +
    `<circle cx="146" cy="40" r="10" ${fill('#e5534b', 3)}/><circle cx="146" cy="40" r="4" fill="${GOLD}"/><path d="M132 24 L162 10 M60 30 L38 16" ${stroke(GOLD, 3)}/>`,
  'bow-pink':
    `<path d="M100 34 C70 6 54 30 70 46 C80 54 94 46 100 40 Z" ${fill('#ff7fb3', 4)}/><path d="M100 34 C130 6 146 30 130 46 C120 54 106 46 100 40 Z" ${fill('#ff7fb3', 4)}/>` +
    `<circle cx="100" cy="40" r="8" ${fill('#ff5c9d', 4)}/>`,
  'ice-bag': `<path d="M62 50 C60 22 140 22 138 50 C120 58 80 58 62 50 Z" ${fill('#9fd4f2', 5)}/><path d="M100 24 L100 12 M92 12 L108 12" ${stroke(INK, 4)}/>`,
  'star-hat': `<path d="M100 2 L110 26 L136 28 L116 44 L122 70 L100 56 L78 70 L84 44 L64 28 L90 26 Z" ${fill('#ffd34d', 5)}/>`,
  'cloud-hat': `<path d="M50 62 C34 60 34 36 54 36 C56 16 86 12 96 26 C104 10 136 12 140 32 C164 30 168 60 150 62 Z" ${fill('#ffffff', 5)}/>`,
  kabuto:
    `<path d="M30 80 C26 26 174 26 170 80 C146 66 54 66 30 80 Z" ${fill('#2f2f3a', 5)}/><path d="M30 80 L16 96 L44 92 Z M170 80 L184 96 L156 92 Z" ${fill('#2f2f3a', 4)}/>` +
    `<path d="M70 38 C66 6 86 2 100 30 C114 2 134 6 130 38 C118 26 82 26 70 38 Z" ${fill(GOLD, 4)}/>`,
  halo: `<ellipse cx="100" cy="16" rx="40" ry="10" fill="none" stroke="${INK}" stroke-width="10"/><ellipse cx="100" cy="16" rx="40" ry="10" fill="none" stroke="${GOLD}" stroke-width="6"/>`,
  'hood-black': `<path d="M20 120 C12 40 60 14 100 14 C140 14 188 40 180 120 C168 80 146 66 100 66 C54 66 32 80 20 120 Z" ${fill('#26222e', 5)}/>`,
  'military-cap':
    `<path d="M46 58 C46 30 154 30 154 58 L150 70 L50 70 Z" ${fill('#5b6b45', 5)}/><path d="M50 62 L150 62" ${stroke(GOLD, 5)}/>` +
    `<path d="M46 70 C80 86 120 86 154 70 C120 78 80 78 46 70 Z" ${fill('#1f241a', 4)}/>` +
    `<path d="M100 36 L104 46 L114 46 L106 52 L109 62 L100 56 L91 62 L94 52 L86 46 L96 46 Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>`,
  'knight-helmet':
    `<path d="M30 96 C24 30 176 30 170 96 C160 74 140 64 100 64 C60 64 40 74 30 96 Z" ${fill('#c9d2dc', 5)}/>` +
    `<path d="M100 32 L100 64" ${stroke('#9aa6b2', 4)}/><path d="M104 30 C120 6 150 8 154 22 C140 18 122 22 110 34 Z" ${fill('#e5534b', 4)}/>`,
  'crown-small': crown(76, 18, 48, 30, GOLD, '#5b9bd5'),
  tiara: `<path d="M58 54 C70 30 130 30 142 54" ${stroke(GOLD, 6)}/><path d="M92 36 L100 18 L108 36 Z" ${fill(GOLD, 3)}/><circle cx="100" cy="30" r="5" fill="#ff7fb3"/>`,
  'crown-queen': crown(68, 8, 64, 40, GOLD, '#b05bd5'),
  'crown-big': crown(58, 0, 84, 50, GOLD, '#e5534b'),
  'cap-back':
    `<path d="M46 66 C44 26 156 26 154 66 Z" ${fill('#e5534b', 5)}/><path d="M40 62 C24 60 14 66 18 72 C30 74 42 70 46 66 Z" ${fill('#c0392b', 4)}/>`,
  'hair-swoop': `<path d="M40 80 C30 40 70 22 110 26 C150 28 170 50 160 74 C150 54 120 46 98 58 C86 50 62 54 40 80 Z" ${fill('#3b2a24', 5)}/>`,
  // A wizard's tall pointed hat, bent at the tip, with a wide brim and stars.
  'wizard-hat':
    `<path d="M58 60 L94 6 C100 -2 112 -2 120 8 C114 6 108 8 106 14 L142 60 Z" ${fill('#3b4bb0', 5)}/>` +
    `<path d="M30 66 C60 50 140 50 170 66 C140 76 60 76 30 66 Z" ${fill('#2e3a8c', 5)}/>` +
    `<path d="M62 56 C86 48 114 48 138 56" ${stroke(GOLD, 5)}/>` +
    `<path d="M96 26 L99 33 L106 34 L101 39 L102 46 L96 42 L90 46 L91 39 L86 34 L93 33 Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>` +
    `<circle cx="116" cy="44" r="3" fill="#fff3a8"/><circle cx="80" cy="46" r="2.5" fill="#fff3a8"/>`,
  // A barista's flat cap, coffee brown, with a little bean badge.
  'barista-cap':
    `<path d="M48 64 C44 30 156 30 152 64 Z" ${fill('#6b4a33', 5)}/><path d="M44 64 C80 74 120 74 156 64 C120 68 80 68 44 64 Z" ${fill('#4a3222', 4)}/>` +
    `<ellipse cx="100" cy="46" rx="8" ry="11" ${fill('#c58b54', 3)}/><path d="M100 36 C96 44 104 48 100 56" ${stroke(INK, 2)}/>`,
}

// ---- Outfits and what they wear ----------------------------------------------------------

// The shoulders in an outfit's colour, with its collar.
const OUTFITS: Record<string, { color: string; collar: string }> = {
  'uniform-navy': { color: NAVY, collar: `<path d="M80 162 L100 186 L120 162" ${stroke(GOLD, 4)}/><circle cx="100" cy="192" r="3.5" fill="${GOLD}"/><path d="M52 180 L70 174" ${stroke(GOLD, 4)}/>` },
  suit: { color: '#33343d', collar: `<path d="M84 160 L100 196 L116 160 Z" fill="#ffffff" stroke="${INK}" stroke-width="3"/>` },
  'lab-coat': { color: '#f6f7f9', collar: `<path d="M84 160 L100 190 L116 160" ${stroke('#c9d0d8', 4)}/>` },
  'kimono-miko': { color: '#ffffff', collar: `<path d="M78 160 L100 190 L122 160" ${stroke('#e5534b', 7)}/>` },
  'kimono-dark': { color: '#2c3550', collar: `<path d="M78 160 L100 190 L122 160" ${stroke('#ffffff', 6)}/>` },
  'kimono-geisha': { color: '#c0392b', collar: `<path d="M78 160 L100 190 L122 160" ${stroke('#ffffff', 7)}/><path d="M62 196 L138 196" ${stroke(GOLD, 6)}/>` },
  apron: { color: '#ffffff', collar: `<path d="M80 166 L80 200 M120 166 L120 200" ${stroke('#e6e0d8', 3)}/>` },
  trench: { color: '#c9a978', collar: `<path d="M80 160 L96 186 M120 160 L104 186" ${stroke('#a3865a', 5)}/>` },
  military: { color: '#5b6b45', collar: `<circle cx="100" cy="182" r="3.5" fill="${GOLD}"/><circle cx="100" cy="194" r="3.5" fill="${GOLD}"/>` },
  armor: { color: '#c9d2dc', collar: `<path d="M70 176 C90 168 110 168 130 176" ${stroke('#9aa6b2', 4)}/>` },
  'robe-black': { color: '#26222e', collar: '' },
  'robe-white': { color: '#ffffff', collar: `<path d="M84 162 L100 184 L116 162" ${stroke(GOLD, 3)}/>` },
  hoodie: { color: '#6c7a89', collar: `<path d="M86 162 L86 178 M114 162 L114 178" ${stroke('#ffffff', 3)}/>` },
  cardigan: { color: '#9a7bb5', collar: `<circle cx="100" cy="178" r="3" fill="#ffffff"/><circle cx="100" cy="192" r="3" fill="#ffffff"/>` },
  pajamas: { color: '#9fc6e6', collar: `<path d="M70 172 L70 200 M90 168 L90 200 M110 168 L110 200 M130 172 L130 200" ${stroke('#ffffff', 4)}/>` },
  blazer: { color: '#2f4870', collar: `<path d="M84 160 L100 188 L116 160 Z" fill="#ffffff" stroke="${INK}" stroke-width="3"/>` },
  'idol-dress': { color: '#ff9cc8', collar: `<path d="M70 168 C80 176 90 170 100 176 C110 170 120 176 130 168" ${stroke('#ffffff', 5)}/>` },
  'jacket-red': { color: '#c0392b', collar: `<path d="M84 160 L100 186 L116 160" ${stroke('#ffffff', 4)}/>` },
  // A tester's green polo with a checkmark badge.
  'qa-polo': { color: '#5fae6a', collar: `<path d="M86 160 L100 176 L114 160" ${stroke('#ffffff', 5)}/><circle cx="124" cy="184" r="9" ${fill('#ffffff', 3)}/><path d="M119 184 L123 189 L130 179" ${stroke('#3f8a3a', 3)}/>` },
  // A café apron, deep green over a white shirt.
  'apron-cafe': { color: '#2f6b4f', collar: `<path d="M84 160 L100 178 L116 160" fill="#ffffff" stroke="${INK}" stroke-width="3"/><path d="M78 168 L78 200 M122 168 L122 200" ${stroke('#f4efe6', 4)}/>` },
  // A wizard's starry robe with a gold clasp.
  'robe-star': { color: '#3b4bb0', collar: `<path d="M80 160 L100 184 L120 160" ${stroke(GOLD, 5)}/><circle cx="100" cy="186" r="5" ${fill(GOLD, 2)}/><circle cx="72" cy="188" r="2.5" fill="#fff3a8"/><circle cx="132" cy="182" r="2.5" fill="#fff3a8"/>` },
  // An old, much-mended brown haori: patches sewn on, never replaced.
  patched: { color: '#8a6a4a', collar: `<path d="M80 160 L100 186 L120 160" ${stroke('#5e4632', 5)}/><rect x="62" y="178" width="16" height="14" fill="#c9a978" stroke="${INK}" stroke-width="2" transform="rotate(-8 70 185)"/><path d="M64 180 L76 190 M76 180 L64 190" ${stroke('#5e4632', 1.5)}/><rect x="124" y="184" width="14" height="12" fill="#6c7a89" stroke="${INK}" stroke-width="2" transform="rotate(10 131 190)"/>` },
}

const FACE_WEAR = new Set(['glasses', 'sunglasses', 'monocle', 'mustache', 'thermometer', 'ninja-mask', 'headset', 'vein', 'blush', 'bandage', 'brows-white'])
const WEAR: Record<string, string> = {
  'tie-red': `<path d="M96 168 L104 168 L108 196 L100 202 L92 196 Z" ${fill('#e5534b', 3)}/>`,
  'tie-blue': `<path d="M96 168 L104 168 L108 196 L100 202 L92 196 Z" ${fill('#3f6fd8', 3)}/>`,
  bowtie: `<path d="M100 172 L84 164 L84 182 Z M100 172 L116 164 L116 182 Z" ${fill('#2a2a33', 3)}/>`,
  medal: `<path d="M120 166 L126 182 L132 166" ${fill('#3f6fd8', 2)}/><circle cx="126" cy="188" r="8" ${fill(GOLD, 3)}/>`,
  beginner: `<path d="M118 172 L130 180 L130 198 L118 190 Z" fill="#f2c230" stroke="${INK}" stroke-width="2"/><path d="M130 180 L142 172 L142 190 L130 198 Z" fill="#3fa35b" stroke="${INK}" stroke-width="2"/>`,
  stethoscope: `<path d="M74 162 C70 190 90 196 100 184 C110 196 130 190 126 162" ${stroke('#5a6470', 4)}/><circle cx="100" cy="188" r="7" ${fill('#c9d0d8', 3)}/>`,
  necklace: `<path d="M76 164 C86 182 114 182 124 164" ${stroke('#ffffff', 6)}/><circle cx="100" cy="180" r="5" ${fill('#b05bd5', 2)}/>`,
  glasses: `<circle cx="74" cy="100" r="15" ${stroke(INK, 4)}/><circle cx="126" cy="100" r="15" ${stroke(INK, 4)}/><path d="M89 100 L111 100" ${stroke(INK, 4)}/>`,
  sunglasses: `<path d="M54 90 L94 90 L90 110 C80 116 62 116 58 108 Z M106 90 L146 90 L142 108 C138 116 120 116 110 110 Z" fill="#1f1f26" stroke="${INK}" stroke-width="3"/><path d="M94 94 L106 94" ${stroke(INK, 4)}/><path d="M62 96 L72 96" ${stroke('#8a8a99', 3)}/>`,
  monocle: `<circle cx="126" cy="100" r="15" fill="#dff3ff" fill-opacity="0.35" stroke="${GOLD}" stroke-width="4"/><path d="M140 108 C150 130 146 150 136 160" ${stroke(GOLD, 2)}/>`,
  mustache: `<path d="M100 126 C90 118 74 124 70 134 C82 130 92 134 100 130 C108 134 118 130 130 134 C126 124 110 118 100 126 Z" fill="#ffffff" stroke="${INK}" stroke-width="2"/>`,
  'brows-white': `<path d="M58 86 C66 78 82 80 88 88 M112 88 C118 80 134 78 142 86" ${stroke('#ffffff', 7)}/>`,
  thermometer: `<path d="M106 134 L140 152" ${stroke('#ffffff', 7)}/><path d="M106 134 L140 152" ${stroke('#9aa6b2', 2)}/><circle cx="140" cy="152" r="5" fill="#e5534b"/>`,
  'ninja-mask': `<path d="M34 112 C60 122 140 122 166 112 L162 146 C130 158 70 158 38 146 Z" ${fill('#2c3550', 5)}/>`,
  headset: `<path d="M166 108 C166 134 150 142 128 142" ${stroke('#3a3a44', 4)}/><circle cx="126" cy="142" r="5" fill="#3a3a44"/>`,
  vein: `<path d="M150 64 L160 74 M160 64 L150 74" ${stroke('#e5534b', 5)}/>`,
  blush: `<ellipse cx="58" cy="124" rx="16" ry="10" fill="#f28aa0" opacity="0.8"/><ellipse cx="142" cy="124" rx="16" ry="10" fill="#f28aa0" opacity="0.8"/>`,
  bandage: `<path d="M120 76 L150 94" ${stroke('#ffffff', 10)}/><path d="M128 80 L132 86 M138 86 L142 92" ${stroke('#d9c8b8', 2)}/>`,
}

// ---- What they hold, at the paw (x, y) ------------------------------------------------------

const HOLD: Record<string, (x: number, y: number) => string> = {
  mic: (x, y) => `<path d="M${x} ${y} L${x - 14} ${y - 30}" ${stroke('#3a3a44', 8)}/><circle cx="${x - 18}" cy="${y - 38}" r="12" ${fill('#c9d0d8', 4)}/><path d="M${x - 26} ${y - 40} L${x - 10} ${y - 36} M${x - 22} ${y - 48} L${x - 14} ${y - 28}" ${stroke('#8a96a3', 2)}/>`,
  magnifier: (x, y) => `<path d="M${x} ${y} L${x + 12} ${y - 22}" ${stroke('#6d4c33', 7)}/><circle cx="${x + 20}" cy="${y - 38}" r="16" fill="#dff3ff" fill-opacity="0.6" stroke="${INK}" stroke-width="5"/>`,
  book: (x, y) => `<path d="M${x - 22} ${y - 26} L${x} ${y - 20} L${x + 22} ${y - 26} L${x + 22} ${y + 2} L${x} ${y + 8} L${x - 22} ${y + 2} Z" ${fill('#ffffff', 4)}/><path d="M${x} ${y - 20} L${x} ${y + 8}" ${stroke(INK, 3)}/>`,
  leaf: (x, y) => `<path d="M${x} ${y} C${x - 10} ${y - 30} ${x + 8} ${y - 54} ${x + 26} ${y - 52} C${x + 30} ${y - 30} ${x + 16} ${y - 8} ${x} ${y} Z" ${fill('#6cbf5b', 4)}/><path d="M${x} ${y} L${x + 20} ${y - 46}" ${stroke('#3f8a3a', 3)}/>`,
  katana: (x, y) => `<path d="M${x - 6} ${y + 8} L${x + 30} ${y - 64}" ${stroke(INK, 10)}/><path d="M${x - 6} ${y + 8} L${x + 30} ${y - 64}" ${stroke('#d6dde5', 6)}/><path d="M${x - 8} ${y - 6} L${x + 12} ${y + 4}" ${stroke(GOLD, 6)}/>`,
  briefcase: (x, y) => `<rect x="${x - 18}" y="${y - 6}" width="38" height="28" rx="4" ${fill('#7d5732', 4)}/><path d="M${x - 6} ${y - 6} L${x - 6} ${y - 12} L${x + 8} ${y - 12} L${x + 8} ${y - 6}" ${stroke(INK, 4)}/>`,
  gohei: (x, y) => `<path d="M${x} ${y + 6} L${x + 8} ${y - 54}" ${stroke('#d9b26f', 5)}/><path d="M${x + 8} ${y - 54} L${x + 18} ${y - 44} L${x + 10} ${y - 36} L${x + 20} ${y - 28} L${x + 12} ${y - 20}" ${stroke('#ffffff', 6)}/><path d="M${x + 8} ${y - 54} L${x - 2} ${y - 44} L${x + 6} ${y - 36} L${x - 4} ${y - 28}" ${stroke('#ffffff', 6)}/>`,
  'magic-wand': (x, y) => `<path d="M${x} ${y} L${x + 22} ${y - 44}" ${stroke('#1f1f26', 7)}/><path d="M${x + 18} ${y - 36} L${x + 24} ${y - 48}" ${stroke('#ffffff', 7)}/><path d="M${x + 34} ${y - 60} L${x + 30} ${y - 50} M${x + 40} ${y - 52} L${x + 32} ${y - 48}" ${stroke(GOLD, 3)}/>`,
  pointer: (x, y) => `<path d="M${x} ${y} L${x + 34} ${y - 60}" ${stroke('#a77a4a', 5)}/><circle cx="${x + 34}" cy="${y - 60}" r="4" fill="#e5534b"/>`,
  laptop: (x, y) => `<path d="M${x - 70} ${y + 2} L${x - 62} ${y - 26} L${x - 10} ${y - 26} L${x - 2} ${y + 2} Z" ${fill('#b9c2cc', 4)}/><path d="M${x - 74} ${y + 2} L${x + 2} ${y + 2}" ${stroke(INK, 5)}/><circle cx="${x - 36}" cy="${y - 12}" r="4" fill="#ffffff"/>`,
  pan: (x, y) => `<path d="M${x} ${y} L${x + 20} ${y - 10}" ${stroke('#3a3a44', 7)}/><ellipse cx="${x + 38}" cy="${y - 20}" rx="20" ry="11" ${fill('#2a2a33', 4)}/><ellipse cx="${x + 38}" cy="${y - 23}" rx="8" ry="5" fill="#ffd84d" stroke="#ffffff" stroke-width="3"/>`,
  nigiri: (x, y) => `<ellipse cx="${x}" cy="${y - 14}" rx="18" ry="10" ${fill('#ffffff', 4)}/><path d="M${x - 20} ${y - 18} C${x - 10} ${y - 34} ${x + 12} ${y - 34} ${x + 22} ${y - 18} C${x + 10} ${y - 24} ${x - 10} ${y - 24} ${x - 20} ${y - 18} Z" ${fill('#ff7a59', 3)}/>`,
  rose: (x, y) => `<path d="M${x} ${y} L${x + 6} ${y - 40}" ${stroke('#3f8a3a', 4)}/><circle cx="${x + 8}" cy="${y - 48}" r="11" ${fill('#e5534b', 4)}/><path d="M${x + 2} ${y - 50} C${x + 8} ${y - 44} ${x + 14} ${y - 50} ${x + 8} ${y - 54}" ${stroke('#a8282e', 2)}/>`,
  key: (x, y) => `<circle cx="${x + 4}" cy="${y - 34}" r="10" fill="none" stroke="${GOLD}" stroke-width="6"/><path d="M${x + 4} ${y - 24} L${x + 4} ${y + 6} M${x + 4} ${y - 4} L${x + 12} ${y - 4} M${x + 4} ${y + 4} L${x + 12} ${y + 4}" ${stroke(GOLD, 5)}/>`,
  cane: (x, y) => `<path d="M${x + 4} ${y + 22} L${x + 4} ${y - 34} C${x + 4} ${y - 52} ${x + 30} ${y - 52} ${x + 30} ${y - 36}" ${stroke('#7d5732', 7)}/>`,
  yarn: (x, y) => `<circle cx="${x}" cy="${y - 14}" r="16" ${fill('#ff9cc8', 4)}/><path d="M${x - 12} ${y - 22} C${x} ${y - 14} ${x + 8} ${y - 26} ${x + 14} ${y - 10}" ${stroke('#e5739f', 2)}/><path d="M${x + 4} ${y - 30} L${x + 24} ${y - 52} M${x + 10} ${y - 28} L${x + 32} ${y - 46}" ${stroke('#a77a4a', 3)}/>`,
  'money-bag': (x, y) => `<path d="M${x - 16} ${y - 34} L${x + 16} ${y - 34} L${x + 8} ${y - 26} C${x + 28} ${y - 16} ${x + 24} ${y + 8} ${x} ${y + 8} C${x - 24} ${y + 8} ${x - 28} ${y - 16} ${x - 8} ${y - 26} Z" ${fill('#d9b26f', 4)}/><path d="M${x - 6} ${y - 14} L${x} ${y - 6} L${x + 6} ${y - 14} M${x} ${y - 6} L${x} ${y + 2} M${x - 6} ${y - 4} L${x + 6} ${y - 4}" ${stroke(INK, 3)}/>`,
  pencil: (x, y) => `<path d="M${x} ${y} L${x + 18} ${y - 46}" ${stroke(INK, 12)}/><path d="M${x} ${y} L${x + 18} ${y - 46}" ${stroke('#f2c230', 7)}/><path d="M${x + 15} ${y - 40} L${x + 21} ${y - 56} L${x + 26} ${y - 42} Z" ${fill('#f4d5a6', 2)}/>`,
  ruler: (x, y) => `<path d="M${x - 4} ${y + 8} L${x + 26} ${y - 58}" ${stroke(INK, 15)}/><path d="M${x - 4} ${y + 8} L${x + 26} ${y - 58}" ${stroke('#f2c230', 10)}/><path d="M${x + 2} ${y - 6} L${x + 8} ${y - 4} M${x + 8} ${y - 20} L${x + 14} ${y - 18} M${x + 14} ${y - 34} L${x + 20} ${y - 32}" ${stroke(INK, 2)}/>`,
  fan: (x, y) => `<path d="M${x} ${y} L${x - 30} ${y - 40} C${x - 14} ${y - 54} ${x + 14} ${y - 54} ${x + 30} ${y - 40} Z" ${fill('#e5534b', 4)}/><path d="M${x} ${y} L${x - 14} ${y - 48} M${x} ${y} L${x} ${y - 50} M${x} ${y} L${x + 14} ${y - 48}" ${stroke(GOLD, 2)}/>`,
  syringe: (x, y) => `<rect x="${x - 4}" y="${y - 40}" width="12" height="32" rx="3" ${fill('#dff3ff', 3)}/><path d="M${x + 2} ${y - 40} L${x + 2} ${y - 54} M${x - 6} ${y - 8} L${x + 10} ${y - 8}" ${stroke(INK, 3)}/><rect x="${x - 2}" y="${y - 30}" width="8" height="14" fill="#ff9cc8"/>`,
  'star-wand': (x, y) => `<path d="M${x} ${y} L${x + 16} ${y - 44}" ${stroke('#ff9cc8', 5)}/><path d="M${x + 18} ${y - 66} L${x + 23} ${y - 54} L${x + 36} ${y - 53} L${x + 26} ${y - 45} L${x + 29} ${y - 32} L${x + 18} ${y - 39} L${x + 7} ${y - 32} L${x + 10} ${y - 45} L${x} ${y - 53} L${x + 13} ${y - 54} Z" ${fill('#ffd34d', 3)}/>`,
  scepter: (x, y) => `<path d="M${x} ${y + 6} L${x + 14} ${y - 50}" ${stroke(INK, 10)}/><path d="M${x} ${y + 6} L${x + 14} ${y - 50}" ${stroke(GOLD, 6)}/><circle cx="${x + 16}" cy="${y - 58}" r="10" ${fill('#e5534b', 4)}/>`,
  sword: (x, y) => `<path d="M${x} ${y} L${x + 26} ${y - 66}" ${stroke(INK, 12)}/><path d="M${x} ${y} L${x + 26} ${y - 66}" ${stroke('#d6dde5', 8)}/><path d="M${x - 12} ${y - 10} L${x + 14} ${y + 2}" ${stroke(GOLD, 7)}/>`,
  scythe: (x, y) => `<path d="M${x} ${y + 20} L${x + 10} ${y - 70}" ${stroke('#5a4a3a', 7)}/><path d="M${x + 10} ${y - 70} C${x - 20} ${y - 86} ${x - 56} ${y - 74} ${x - 64} ${y - 50} C${x - 40} ${y - 66} ${x - 14} ${y - 66} ${x + 8} ${y - 58} Z" ${fill('#c9d2dc', 4)}/>`,
  gunbai: (x, y) => `<path d="M${x} ${y} L${x + 6} ${y - 24}" ${stroke('#7d5732', 6)}/><path d="M${x + 6} ${y - 24} C${x - 20} ${y - 40} ${x - 10} ${y - 72} ${x + 10} ${y - 72} C${x + 32} ${y - 72} ${x + 38} ${y - 40} ${x + 6} ${y - 24} Z" ${fill('#2a2a33', 4)}/><circle cx="${x + 10}" cy="${y - 48}" r="9" fill="#e5534b"/>`,
  baton: (x, y) => `<path d="M${x} ${y} L${x + 22} ${y - 40}" ${stroke('#7d5732', 7)}/><path d="M${x + 18} ${y - 32} L${x + 24} ${y - 44}" ${stroke(GOLD, 8)}/>`,
  clipboard: (x, y) => `<rect x="${x - 20}" y="${y - 40}" width="34" height="44" rx="4" ${fill('#c9a978', 4)}/><rect x="${x - 14}" y="${y - 32}" width="22" height="30" fill="#ffffff"/><path d="M${x - 10} ${y - 24} L${x + 4} ${y - 24} M${x - 10} ${y - 16} L${x + 4} ${y - 16} M${x - 10} ${y - 8} L${x} ${y - 8}" ${stroke('#9aa6b2', 2)}/>`,
  cards: (x, y) => `<rect x="${x - 18}" y="${y - 44}" width="24" height="34" rx="3" ${fill('#ffffff', 3)} transform="rotate(-14 ${x} ${y})"/><rect x="${x - 4}" y="${y - 46}" width="24" height="34" rx="3" ${fill('#ffffff', 3)} transform="rotate(12 ${x} ${y})"/><text x="${x + 8}" y="${y - 22}" font-size="16" text-anchor="middle" fill="#e5534b">♥</text>`,
  candle: (x, y) => `<rect x="${x - 6}" y="${y - 30}" width="14" height="30" ${fill('#f4efe6', 3)}/><path d="M${x + 1} ${y - 32} C${x - 6} ${y - 42} ${x + 2} ${y - 52} ${x + 1} ${y - 56} C${x + 10} ${y - 46} ${x + 8} ${y - 38} ${x + 1} ${y - 32} Z" fill="#ffb347" stroke="${INK}" stroke-width="2"/>`,
  heart: (x, y) => `<path d="M${x} ${y - 4} C${x - 26} ${y - 22} ${x - 14} ${y - 46} ${x} ${y - 32} C${x + 14} ${y - 46} ${x + 26} ${y - 22} ${x} ${y - 4} Z" ${fill('#ff7fb3', 4)}/>`,
  flag: (x, y) => `<path d="M${x} ${y + 6} L${x + 4} ${y - 60}" ${stroke('#7d5732', 4)}/><path d="M${x + 4} ${y - 60} L${x + 44} ${y - 52} L${x + 4} ${y - 40} Z" ${fill('#e5534b', 3)}/>`,
  // A bug net with a little ladybug caught in it.
  'bug-net': (x, y) => `<path d="M${x} ${y + 4} L${x + 16} ${y - 40}" ${stroke('#a77a4a', 5)}/><ellipse cx="${x + 24}" cy="${y - 56}" rx="18" ry="15" fill="#ffffff" fill-opacity="0.55" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M${x + 10} ${y - 60} L${x + 38} ${y - 52} M${x + 14} ${y - 48} L${x + 34} ${y - 66}" ${stroke('#c9d0d8', 2)}/><circle cx="${x + 26}" cy="${y - 56}" r="6" ${fill('#e5534b', 2)}/><path d="M${x + 26} ${y - 62} L${x + 26} ${y - 50}" ${stroke(INK, 2)}/>`,
  // A latte cup with heart art and steam.
  'coffee-cup': (x, y) => `<path d="M${x - 16} ${y - 30} L${x + 16} ${y - 30} L${x + 12} ${y} L${x - 12} ${y} Z" ${fill('#ffffff', 4)}/><path d="M${x + 15} ${y - 24} C${x + 26} ${y - 24} ${x + 26} ${y - 8} ${x + 13} ${y - 8}" ${stroke(INK, 4)}/>` +
    `<ellipse cx="${x}" cy="${y - 30}" rx="16" ry="5" ${fill('#c58b54', 3)}/><path d="M${x} ${y - 28} C${x - 6} ${y - 32} ${x - 4} ${y - 36} ${x} ${y - 32} C${x + 4} ${y - 36} ${x + 6} ${y - 32} ${x} ${y - 28} Z" fill="#ffffff"/>` +
    `<path d="M${x - 6} ${y - 40} C${x - 10} ${y - 48} ${x - 2} ${y - 52} ${x - 6} ${y - 60} M${x + 6} ${y - 40} C${x + 2} ${y - 48} ${x + 10} ${y - 52} ${x + 6} ${y - 60}" ${stroke('#c9d0d8', 3)}/>`,
  // A wizard's wooden staff with a glowing orb.
  staff: (x, y) => `<path d="M${x - 2} ${y + 24} L${x + 12} ${y - 58}" ${stroke('#7d5732', 8)}/><path d="M${x + 12} ${y - 58} C${x + 2} ${y - 66} ${x + 6} ${y - 80} ${x + 16} ${y - 78}" ${stroke('#7d5732', 6)}/>` +
    `<circle cx="${x + 16}" cy="${y - 70}" r="11" fill="#9fe7ff" stroke="${INK}" stroke-width="4"/><circle cx="${x + 12}" cy="${y - 74}" r="3" fill="#ffffff"/>`,
  // A soroban (abacus): a wooden frame, a bar, and beads counted very carefully.
  soroban: (x, y) => `<rect x="${x - 28}" y="${y - 34}" width="56" height="34" rx="3" ${fill('#7d5732', 4)}/><rect x="${x - 23}" y="${y - 29}" width="46" height="24" fill="#f4e7cf"/>` +
    `<path d="M${x - 23} ${y - 21} L${x + 23} ${y - 21}" ${stroke('#5e4632', 3)}/>` +
    [-16, -6, 4, 14].map((dx, i) => `<path d="M${x + dx} ${y - 29} L${x + dx} ${y - 5}" ${stroke('#a3865a', 1.5)}/><circle cx="${x + dx}" cy="${y - 25}" r="3.2" fill="#3b2a24"/><circle cx="${x + dx}" cy="${y - (i % 2 === 0 ? 16 : 12)}" r="3.2" fill="#3b2a24"/><circle cx="${x + dx}" cy="${y - (i % 2 === 0 ? 10 : 8)}" r="3.2" fill="#3b2a24"/>`).join(''),
}

// ---- Effects around them ---------------------------------------------------------------------

type Fx = { back?: string; front?: string }
const FX: Record<string, Fx> = {
  notes: { front: `<text x="20" y="60" font-size="32" fill="#ffffff" stroke="${INK}" stroke-width="3" paint-order="stroke">♪</text><text x="168" y="96" font-size="26" fill="#ffffff" stroke="${INK}" stroke-width="3" paint-order="stroke">♫</text>` },
  sparkles: { front: `<path d="M24 40 L28 50 L38 54 L28 58 L24 68 L20 58 L10 54 L20 50 Z M176 120 L179 127 L186 130 L179 133 L176 140 L173 133 L166 130 L173 127 Z" fill="#fff3a8" stroke="${INK}" stroke-width="2"/>` },
  rays: { back: Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `<path d="M${n1(100 + Math.cos(a) * 84)} ${n1(108 + Math.sin(a) * 76)} L${n1(100 + Math.cos(a) * 100)} ${n1(108 + Math.sin(a) * 92)}" ${stroke('#ffb020', 8)}/>` }).join('') },
  zzz: { front: `<text x="150" y="42" font-size="22" font-weight="900" fill="#ffffff" stroke="${INK}" stroke-width="4" paint-order="stroke">Z</text><text x="170" y="22" font-size="16" font-weight="900" fill="#ffffff" stroke="${INK}" stroke-width="3" paint-order="stroke">z</text>` },
  wings: { back: `<path d="M44 168 C8 160 0 120 14 104 C24 124 36 132 56 146 Z" ${fill('#ffffff', 4)}/><path d="M156 168 C192 160 200 120 186 104 C176 124 164 132 144 146 Z" ${fill('#ffffff', 4)}/>` },
  glow: { back: `<circle cx="100" cy="108" r="98" fill="#fff3a8" opacity="0.55"/>` },
  'cape-red': { back: `<path d="M34 200 C30 168 52 150 70 150 L130 150 C148 150 170 168 166 200 Z" ${fill('#c0392b', 5)}/>` },
  'cape-purple': { back: `<path d="M30 200 C26 166 50 148 70 148 L130 148 C150 148 174 166 170 200 Z" ${fill('#7b3fa0', 5)}/>` },
  hearts: { front: `<path d="M26 60 C16 52 22 40 30 48 C38 40 44 52 34 60 L30 64 Z M170 130 C162 124 166 114 173 121 C180 114 184 124 176 130 L173 133 Z" fill="#ff7fb3" stroke="${INK}" stroke-width="2"/>` },
  gloom: { back: `<circle cx="100" cy="108" r="98" fill="#3a3548" opacity="0.5"/>` },
}

// ---- Rarity ------------------------------------------------------------------------------------

const rarity = (rare: number, rand: () => number): string => {
  if (rare === 1) {
    return [[22, 40], [182, 150], [30, 168], [176, 28]]
      .map(([x = 0, y = 0]) => `<ellipse cx="${n1(x + rand() * 6)}" cy="${n1(y + rand() * 6)}" rx="7" ry="4.5" fill="#ffb7c5" stroke="#e88aa0" stroke-width="1.5" transform="rotate(${Math.round(rand() * 90)} ${x} ${y})"/>`)
      .join('')
  }
  if (rare === 2) {
    const star = (x: number, y: number, r: number) =>
      `<path d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z" fill="#ffd34d" stroke="#c99a1e" stroke-width="1.5"/>`
    return star(24, 36, 11) + star(180, 152, 9) + star(28, 166, 7) + star(178, 26, 8)
  }
  return ''
}

// ---- The whole friend ---------------------------------------------------------------------------

const paw = (x: number, y: number, c: Coat) => `<circle cx="${x}" cy="${y}" r="13" ${fill(c.fur, 5)}/>`

// One friend, as an SVG document: about 205×207, plus the word beside it when `word` is on.
export const friendArt = ({ animal, mood, badge, rare, seed, word = true, look = {} }: ArtInput): string => {
  const c = COATS[animal]
  const rand = noise(`${seed}:${animal}`)
  const sing = isSinging(look, mood)
  const effects: Fx[] = [
    ...(look.fx ?? []).map(f => FX[f]).filter((f): f is Fx => f !== undefined),
    // The mood's own: a singer's notes, a sleeper's snore.
    ...(sing && FX.notes !== undefined ? [FX.notes] : []),
    ...(look.act === 'sleepy' && mood === 'idle' && FX.zzz !== undefined ? [FX.zzz] : []),
  ]
  const outfit = look.outfit !== undefined ? OUTFITS[look.outfit] : undefined
  const sleeve = outfit?.color ?? c.fur
  const body = `<path d="M30 200 C34 172 60 160 100 160 C140 160 166 172 170 200 Z" ${fill(sleeve)}/>${outfit?.collar ?? ''}`
  const wings = animal === 'bird' && outfit === undefined
    ? `<path d="M28 196 C16 178 26 160 44 168 Z" ${fill(c.inner)}/><path d="M172 196 C184 178 174 160 156 168 Z" ${fill(c.inner)}/>`
    : ''
  const head = blob(100, 108, 74, 64, 0.035, rand, 14)
  const cheeks = `<ellipse cx="58" cy="124" rx="13" ry="8" fill="#f7a8b8" opacity="0.75"/><ellipse cx="142" cy="124" rx="13" ry="8" fill="#f7a8b8" opacity="0.75"/>`
  const wear = look.wear ?? []
  const wearBody = wear.filter(w => !FACE_WEAR.has(w)).map(w => WEAR[w] ?? '').join('')
  const wearFace = wear.filter(w => FACE_WEAR.has(w)).map(w => WEAR[w] ?? '').join('')
  const hat = look.hat !== undefined ? (HATS[look.hat] ?? '') : ''

  // The paw: a salute to the cap, a thumbs-up, or holding the character's thing (up to the
  // mouth when singing, raised when happy, dropped low when something went wrong).
  let hand = ''
  if (look.act === 'salute' && mood !== 'oops') {
    // The arm goes up outside the head, the paw at the cap's brim.
    hand = `<path d="M150 182 C176 168 192 128 178 90" ${stroke(INK, 24)}/><path d="M150 182 C176 168 192 128 178 90" ${stroke(sleeve, 16)}/>${paw(170, 80, c)}`
  } else if (look.act === 'thumbs' && mood !== 'oops') {
    hand = `<ellipse cx="150" cy="140" rx="7" ry="13" ${fill(c.fur, 4)}/>${paw(150, 164, c)}`
  } else if (look.hold !== undefined) {
    const [x, y] = sing ? [136, 172] : mood === 'happy' ? [152, 160] : mood === 'oops' ? [150, 188] : [150, 178]
    hand = `${HOLD[look.hold]?.(x, y) ?? ''}${paw(x, y, c)}`
  }

  const [w1, w2] = look.words?.[mood] ?? WORDS[mood]
  const text = (t: string, y: number) =>
    `<text x="270" y="${y}" text-anchor="middle" font-family="'Hiragino Maru Gothic ProN','Yu Gothic','Noto Sans JP',sans-serif" font-size="30" font-weight="900" fill="#ffffff" stroke="${INK}" stroke-width="7" paint-order="stroke" stroke-linejoin="round">${esc(t)}</text>`
  const words = word ? text(w1, 86) + text(w2, 130) : ''
  // With no costume, the character's item shows as a badge.
  const hasCostume = look.hat !== undefined || look.hold !== undefined || look.outfit !== undefined
  const badgeSvg = hasCostume || badge === ''
    ? ''
    : `<circle cx="184" cy="34" r="21" fill="#ffffff" stroke="${INK}" stroke-width="4"/><text x="184" y="44" text-anchor="middle" font-size="25">${esc(badge)}</text>`
  const width = word ? 338 : 207
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${width} 214" width="${width}" height="214">` +
    effects.map(f => f.back ?? '').join('') + rarity(rare, rand) + body + wearBody + wings + ears(animal, c, rand) +
    `<path d="${head}" ${fill(c.fur)}/>` + onHead(animal, c) + cheeks + eyes(mood, look) + mouth(animal, mood, c, look) +
    wearFace + hat + hand + badgeSvg + effects.map(f => f.front ?? '').join('') + words + `</svg>`
}

// The character's own item: the emoji written before (else after) the face in its data.
export const badgeOf = (face: string): string => {
  const [before = '', after = ''] = face.split(/ʕ[^ʔ]*ʔ/)
  const pick = (s: string) => [...s.replace(/[✨🌸👑]/gu, '').trim()][0] ?? ''
  return pick(before) || pick(after)
}

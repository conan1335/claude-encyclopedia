# 🐾🌲 もふもふの森 Fluffy Forest (mofumofu-no-mori)

A cute Japanese companion plugin for Claude Code, in the terminal and in the Claude desktop
app. A friend keeps you company
while you code (a bear, dog, cat, bird or rabbit, your choice): it greets you, reacts to what
Claude is doing, cheers when a task is done, and slowly becomes your friend.

<img src="docs/welcome.svg" alt="The もふもふの森 Fluffy Forest welcome sign in the terminal: 巫女くま at Lv.3, the season, today's omikuji, kanji quiz and word of the day" width="720">

## Install

At the prompt of a Claude Code session in a terminal:

```
/plugin install mofumofu-no-mori --marketplace conan1335/claude-encyclopedia
```

In the desktop app: **+** next to the prompt box → **Plugins** → **Add marketplace**
(`conan1335/claude-encyclopedia`) → **Add plugin**. Installed once at the user scope, it runs in
both.

## macOS, Windows and Linux

It runs wherever Claude Code does. The save lives in `~/.mofumofu-no-mori` (on Windows
`%USERPROFILE%\.mofumofu-no-mori`), with a copy in iCloud Drive when there is one: macOS's, or
iCloud for Windows' `%USERPROFILE%\iCloudDrive`. The update reminder uses Homebrew where Claude
Code came from Homebrew, and `claude update` everywhere else.

## Terminal and desktop app

The same friends, hearts, levels, nicknames, animal and found characters in both: every install
(the terminal, the desktop app, another computer) shares one save (see Backup below).

| | Terminal | Desktop app (Code tab) |
|---|---|---|
| Welcome | The sign at the top | The 🌲 Forest pane: `/mofu forest`, or the 🌲 forest button |
| Friend, level, context meter | The status line | A card beside the prompt |
| Friend row, helpers, waiting line | Above the prompt | Above the prompt |
| Spinner words | ✓ | ✓ |
| Switch animal or friend | `/mofu cat`, `/kuma next` | The same, or the buttons in the Forest pane |

## What it does

- **A bear for every session.** 35+ original bears (ninja, samurai, miko, detective, nurse, idol,
  soldier, sun, moon, star, cloud…), each with its own face, colour, lines, spinner words and
  "done" words. Some bears like a time of day: the sun bear comes more often in the morning,
  the moon bear at night…
- **Choose your animal.** `/kuma animal cat` turns every character into a cat: 忍者くま
  `🥷ʕ •̀ᴥ•́ ʔ🌙` becomes 忍者ねこ `🥷(= •̀ω•́ =)🌙`. Bear 🐻, dog 🐶, cat 🐱, bird 🐦 or rabbit 🐰.
  Only the look changes: your collection, hearts and nicknames stay.
- **Nicknames.** `/kuma nickname poet Mochi` and your 文学くま is 「Mochi」文学くま everywhere.
- **Rare pulls.** Each new session rolls 🌸 SR (8%) or 👑 SSR (2%). Half of those bring a
  secret royal bear instead of a sakura or golden version of the regular bear. Who they are
  is for you to find out 🔒
- **Collecting.** New bears are only met by chance when a session starts. `/kuma` shows the
  bears you have, their hearts and level; bears you have not met stay locked.
- **Duos.** Open two sessions with bears that know each other (detective and culprit, sun and
  moon, nurse and patient…) and they talk to each other.
- **Helper bears.** When Claude starts a subagent, another of your bears goes to help, shown
  above the prompt with what it is doing.
- **Tool reactions.** Each bear says what Claude is doing in its own way ("searching the crowd
  for…", "patrolling for…").
- **Waiting for you.** A gentle line and a notification when Claude waits for a permission
  prompt or your answer.
- **Context meter in the status line.** It fills with your animal's food as the context grows,
  coloured green, yellow, orange and red: 🍯▰▰▰▱▱ 58% honey for bears, 🦴 bones for dogs,
  🐟 fish for cats, 🌾 seeds for birds, 🥕 carrots for rabbits. After the context is compacted,
  your friend empties it again.
- **Daily things.** Omikuji fortune, Japanese word of the day, a kanji quiz, Japanese and Thai
  holidays, seasons, and badges.
- **Update reminder.** A heads-up when a newer Claude Code is out (Homebrew or npm installs).
- **Backup and the shared save.** Each install writes its own signed file to
  `~/.mofumofu-no-mori/replicas/` and, when available, to iCloud Drive (`Claude Mofumofu/replicas/`),
  and reads everyone's at every session start and after every task. Hearts add up across installs
  (each counts only what it earned, so nothing is lost or counted twice); met and found characters
  and badges are combined; the latest change to the animal, a nickname or the pin wins. Progress
  and the files are sealed and signed, so hand-edited progress is put back from the real save.

## Commands

`/mofu` always works, and `/mofu cat` (or `dog`, `bird`, `rabbit`, `bear`) is the quick way to
switch animals. Your animal also has its own command, which the help text uses:
🐻 `/kuma` · 🐶 `/inu` · 🐱 `/neko` · 🐦 `/tori` · 🐰 `/usagi`. The examples below use `/kuma`.

| Command | What it does |
|---|---|
| `/kuma` | Your bears, with rank, hearts and level |
| `/kuma bears` | The bear names you can call |
| `/kuma <bear>` | Switch to a bear you have met, for this session |
| `/kuma <bear> sr` · `ssr` | Call a sakura SR or golden SSR version you have found |
| `/kuma next` | A random bear you already have |
| `/kuma animal <bear\|dog\|cat\|bird\|rabbit>` | Change what every character looks like |
| `/kuma nickname <name> <nickname>` · `/kuma nicknames` | Name a character you have (`-` removes it) · list them |
| `/kuma pin <bear>` · `/kuma random` | The same bear every session · back to random |
| `/kuma collection` · `stats` · `badges` | Collection, levels and achievements |
| `/kuma omikuji` · `word` · `holiday` · `kanji` | Fortune, word of the day, holidays, kanji quiz |
| `/kuma sessions` | Bears in your other open sessions |
| `/kuma update` | Check for a newer Claude Code |
| `/kuma talk <message>` · `/kuma talk` | Chat with the bear with you · the talk so far |
| `/kuma forest` | The Forest pane: today's sign, a 💬 talk box, your friends, the animals |
| `/kuma backup` | Where your progress is saved, and how many installs share it |

## Notes

- The status line works with any status line, and reads the context percentage from the
  GSD status line when it is there.
- All bears are original characters built on Japanese archetypes.
- **Chat** (`/kuma talk` and the 💬 box in the Forest pane): replies always come from Haiku,
  whatever model your session uses. Only where Haiku is blocked (for example by an
  organization's model allowlist) does the chat use your session's current model. Each reply
  is a model call that counts toward `/cost`; there are 30 talks a day, and the first talk of a
  day gives a heart. The last 10 messages with each character stay in this install's own
  store: they are not written to the shared save.

## Development

```
claude --plugin-dir ./plugins/mofumofu-no-mori   # run it from this folder
claude plugin validate ./plugins/mofumofu-no-mori
claude plugin test ./plugins/mofumofu-no-mori
```

The bears, their words, the duos and the pull rates are data, not code. Their readable source
is `config/bears.json`, `config/duos.json` and `config/gacha.json`, which are kept out of the
repository so the secret bears stay secret. `node scripts/seal-forest.mjs` checks them and seals
them, scrambled, into `hooks/forest.gen.ts`, which the plugin unscrambles when it loads. Run it
after every change to `config/`, then restart Claude Code. New bears go at the end of
`bears.json`: saved progress refers to a bear by its place in the list.

## License

[MIT](../../LICENSE)

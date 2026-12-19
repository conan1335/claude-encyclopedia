# claude-encyclopedia

A collection of plugins for [Claude Code](https://claude.com/claude-code).

| Plugin | For | What it is |
|---|---|---|
| [🐾🌲 mofumofu-no-mori](plugins/mofumofu-no-mori) | Terminal and desktop app | もふもふの森 Fluffy Forest: cute Japanese companions (bears, dogs, cats, birds or rabbits). Collect 35+ characters, give them nicknames, pull SR/SSR royals, form duos, and watch your context fill a honey jar 🍯 |

Each plugin is one folder in `plugins/`. A plugin runs wherever Claude Code does: in a
terminal and in the Claude desktop app's Code tab, drawing itself the way each one can.

## Install

At the prompt of a Claude Code session in a terminal:

```
/plugin install mofumofu-no-mori --marketplace conan1335/claude-encyclopedia
```

Answer `y` to add the marketplace, then pick a scope (the user scope loads it in every session,
in the terminal and in the desktop app).

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then
**Plugins**, **Add marketplace** with `conan1335/claude-encyclopedia`, then **Add plugin**.

From a shell:

```
claude plugin install mofumofu-no-mori --marketplace conan1335/claude-encyclopedia
```

## License

[MIT](LICENSE)

<div align="center">

# 🃏 VibeLife

**Life tracker for Magic: The Gathering Commander nights – phones count, the TV shows the table.**

[![Release](https://img.shields.io/github/v/release/bjoernbraeutigam/VibeLife?color=d4a943&label=release)](https://github.com/bjoernbraeutigam/VibeLife/releases/latest)
[![License: GPL-3.0](https://img.shields.io/github/license/bjoernbraeutigam/VibeLife?color=2f6fb0)](LICENSE)
[![Container](https://img.shields.io/badge/container-ghcr.io-6b4fb3?logo=docker&logoColor=white)](docs/container.md)
[![Desktop](https://img.shields.io/badge/desktop-untested-c0392b)](docs/desktop.md)

Up to 8 players join by scanning a QR code, track life and commander damage on their own phone,
and everyone follows the game on the big screen. Nothing to install (it can be added to the home
screen as an app), no account, no internet – just your local network.

<img src="docs/img/dashboard.webp" alt="Dashboard on the TV: four players with life totals and commander damage" width="820">

<img src="docs/img/phone-join.webp" alt="Joining on the phone: name, colour and avatar" width="220">&nbsp;&nbsp;<img src="docs/img/phone-game.webp" alt="Phone during the game: life buttons and commander damage" width="220">

</div>

> This is slopware: code, design and documentation were vibecoded and written by [Claude Code](https://claude.com/claude-code).

## How it works

| 📺 | 📱 | ⚔️ |
|:---:|:---:|:---:|
| **Start** VibeLife on a laptop or server and open the dashboard on the TV | **Scan** the QR code – pick a name, colour and avatar | **Play:** tap ±1/±5, the whole table sees it instantly |

## Features

- 📱 **Join in seconds:** scan the QR code, pick a name, one of 16 colours and one of 16 avatars
- ❤️ **Life and commander damage:** ±1/±5 steps, damage per opponent (also for partner commanders), out at 0 life or 21 commander damage
- 📺 **The table on the TV:** life totals, commander damage, starting player and winner, with animations
- 👥 **Teams:** up to 4 teams (2 vs 2, 3 vs 3, …); team mates share a frame on the TV, the last team standing wins
- 🎲 **Game master console:** random starting player, teams, seating, turn timer, corrections, reset – protected by a PIN
- 📜 **Formats:** Commander 40, Pauper Commander 30, Brawl 25, 20-life formats, Two-Headed Giant 30/60, custom
- 🤝 **Shared phone:** up to 4 players on one screen, one panel each – best installed as an app (full screen)
- 🔌 **Robust:** reconnects by itself, device switch via one-time QR code, the game survives restarts; after an update every device loads the new version
- 📝 **Action log:** every action with time, IP address and player, rotated (10 files × 5 MB)
- 🖥️ **Runs anywhere:** Node.js, desktop app (macOS, Windows, Linux AppImage – untested) or container; English and German

## Game master

Run the evening from the laptop: start the game, draw the starting player, fix a miscount, set the format
and the turn timer. Seat everyone around the virtual table – the turn order and the dashboard layout follow it.

<p align="center">
<img src="docs/img/console.webp" alt="Game master console: dashboard address, QR code, game controls and settings" width="42%">&nbsp;<img src="docs/img/table.webp" alt="Table and turn order: four players seated clockwise around a round table" width="56%">
</p>

## Teams

Playing 2 vs 2 or 3 vs 3? Give each player a team (1–4) in the game master console. The dashboard
groups team mates in one frame, each player keeps their own life and commander damage, a team is out
when all its players are out, and the last team with a player left wins. Players without a team play
for themselves.

**Two-Headed Giant** (formats *Two-Headed Giant* 30 and *Two-Headed Giant Commander* 60, or the switch
in the game settings): team mates share one life total – a hit on one player costs the whole team, the
TV shows the team's life next to its name, and when one player loses (e.g. 21 commander damage) the
whole team loses.

<p align="center">
<img src="docs/img/teams.webp" alt="Dashboard with two teams: Morgana and Elara in team 1, Thorin and Grimbold in team 2" width="640">
</p>

## One phone, several players

Not everyone brought a phone? Allow it in the console (*Players per phone*, default 1), then tap
**+ Add another player on this device**: each player joins on
their own page, then the phone becomes a table with one panel per player – life buttons, commander
damage and turn in each panel, **⟲** turns a panel for the player sitting opposite. Works best with
VibeLife installed as an app (**📲 Install as app**, on iPhone *Share → Add to Home Screen*), as it
then runs in full screen.

<p align="center">
<img src="docs/img/shared.webp" alt="One phone, four players: a panel per player, the top two turned around" width="260">
</p>

## Quick start

Requires [Node.js](https://nodejs.org) 18+.

```bash
npm install
npm start
```

1. The game master console opens at `http://localhost:3000/admin`. Set the admin PIN on first start.
2. Open the dashboard address shown there (`http://<IP>:3000/dash`) on the TV.
3. Players scan the QR code. All devices must be on the same network.
4. Click **Start game**.

| Address | View |
|---------|------|
| `/admin` | Game master console |
| `/dash` | Dashboard (TV) |
| `/` | Dashboard with game master access (one device) |
| `/play` | Phones |

Without Node.js: use the [desktop app](docs/desktop.md) (macOS, Windows, Linux AppImage) from **Releases**,
or run it permanently on a server as a [container](docs/container.md) (`docker compose up -d`).

> [!WARNING]
> **The desktop builds are untested.** The macOS, Windows and Linux packages are built automatically and
> have not been tried on real machines. If one does not start, please open an issue – or run VibeLife
> with Node.js or as a container instead.

## Documentation

- [Setup](docs/setup.md): installation, settings, network, data, security
- [Usage](docs/usage.md): game master console, phones, dashboard
- [Desktop app](docs/desktop.md): download, use, build, release
- [Container](docs/container.md): Docker / Compose on a server, update, reverse proxy
- [Development](docs/development.md): structure, events, translations, CSS, tests (`npm test`)

## License

[GPL-3.0](LICENSE)

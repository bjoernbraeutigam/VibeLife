<div align="center">

# 🃏 VibeLife

**Life tracker for Magic: The Gathering Commander nights – phones count, the TV shows the table.**

[![Release](https://img.shields.io/github/v/release/braeubjoern/VibeLife?color=d4a943&label=release)](https://github.com/braeubjoern/VibeLife/releases/latest)
[![License: GPL-3.0](https://img.shields.io/github/license/braeubjoern/VibeLife?color=2f6fb0)](LICENSE)
[![Container](https://img.shields.io/badge/container-ghcr.io-6b4fb3?logo=docker&logoColor=white)](docs/container.md)
[![Desktop](https://img.shields.io/badge/desktop-untested-c0392b)](docs/desktop.md)



Up to 8 players join by scanning a QR code, track life and commander damage on their own phone,
and everyone follows the game on the big screen. Nothing to install (it can be added to the home
screen as an app), no account, no internet – just your local network.

> This is slopware: code, design and documentation were vibecoded and written by [Claude Code](https://claude.com/claude-code). It was vibed with best intentions but use at one's own risk without any warrantys.

<img src="docs/img/dashboard.webp" alt="Dashboard on the TV: four players with life totals and commander damage" width="820">

<img src="docs/img/phone-join.webp" alt="Joining on the phone: name, colour and avatar" width="220">&nbsp;&nbsp;<img src="docs/img/phone-game.webp" alt="Phone during the game: life buttons and commander damage" width="220">

</div>



## How it works

| 📺 | 📱 | ⚔️ |
|:---:|:---:|:---:|
| **Start** VibeLife on a laptop or server and open the dashboard on the TV | **Scan** the QR code – pick a name, colour and avatar | **Play:** tap ±1/±5, the whole table sees it instantly |

## Features

- 📱 **Join in seconds:** scan the QR code, pick a name, one of 16 colours and one of 16 avatars
- ❤️ **Life and commander damage:** per opponent, also for partner commanders
- 📺 **The table on the TV:** life totals, commander damage, starting player and winner
- 👥 **Teams and Two-Headed Giant**
- 🎲 **Game master console:** starting player, seating, turn timer, corrections – protected by a PIN
- 📜 **Formats:** Commander, Brawl, Two-Headed Giant, 20-life formats or a custom life total
- 🤝 **Shared phone:** several players on one screen
- 🔌 **Robust:** reconnects by itself, device switch via QR code, the game survives restarts
- 📝 **Action log** of every player action, viewable in the console
- 🖥️ **Runs anywhere:** Node.js, desktop app, container or Android TV; English and German

## Game master

Run the evening from the laptop: start the game, draw the starting player, fix a miscount, set the format
and the turn timer. Seat everyone around the virtual table – the turn order and the dashboard layout follow it.

<p align="center">
<img src="docs/img/console.webp" alt="Game master console: dashboard address, QR code, game controls and settings" width="42%">&nbsp;<img src="docs/img/table.webp" alt="Table and turn order: four players seated clockwise around a round table" width="56%">
</p>

## Teams

Give each player a team in the game master console; the dashboard groups team mates and the last
team standing wins. In **Two-Headed Giant** team mates share one life total.

<p align="center">
<img src="docs/img/teams.webp" alt="Dashboard with two teams: Morgana and Elara in team 1, Thorin and Grimbold in team 2" width="640">
</p>

## One phone, several players

Not everyone brought a phone? Add more players right on the phone; it then shows one
panel per player. Works best with VibeLife installed as an app (full screen).

<p align="center">
<img src="docs/img/shared.webp" alt="One phone, four players: a panel per player, the top two turned around" width="260">
</p>

## Quick start

Requires [Node.js](https://nodejs.org) 18+.

```bash
npm install
npm start
```

1. The game master console opens at `http://localhost:3000/admin`; set the PIN.
2. Open the dashboard address shown there on the TV.
3. Players scan the QR code (same network) or open `http://vibelife.local:3000/play` – then **Start game**.

Without Node.js: the [desktop app](docs/desktop.md) from **Releases**, or a [container](docs/container.md)
on a server. For the TV there is an [Android TV app](docs/android-tv.md) that finds the server by itself,
or runs it on the TV.

> [!WARNING]
> **The desktop builds are untested** on real devices.

> [!IMPORTANT]
> **Local network only.** Run VibeLife only in a local network (at home, at the club). Do not make it reachable from the internet: no port forwarding, no reverse proxy, no public server. It has no HTTPS, and players join without an account.

## Documentation

- [Setup](docs/setup.md): installation, settings, network, data, security
- [Usage](docs/usage.md): game master console, phones, dashboard
- [Desktop app](docs/desktop.md): download, use, build, release
- [Android TV app](docs/android-tv.md): install, find servers, server on the TV, build
- [Container](docs/container.md): Docker / Compose on a server in your network, update
- [Development](docs/development.md): structure, events, translations, CSS, tests (`npm test`)

## License

[GPL-3.0](LICENSE)

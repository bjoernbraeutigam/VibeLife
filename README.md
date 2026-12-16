<div align="center">

# 🃏 VibeLife

**A life tracker for Magic: The Gathering Commander nights. Everyone counts on their phone, and the TV shows the whole table.**

[![Release](https://img.shields.io/github/v/release/braeubjoern/VibeLife?color=d4a943&label=release)](https://github.com/braeubjoern/VibeLife/releases/latest)
[![License: GPL-3.0](https://img.shields.io/github/license/braeubjoern/VibeLife?color=2f6fb0)](LICENSE)
[![Container](https://img.shields.io/badge/container-ghcr.io-6b4fb3?logo=docker&logoColor=white)](docs/container.md)
[![Desktop](https://img.shields.io/badge/desktop-untested-c0392b)](docs/desktop.md)

<img src="docs/img/dashboard.webp" alt="The dashboard on the TV: four players with their life totals and commander damage" width="820">

</div>

VibeLife runs on one computer in your home network. Up to eight players scan a QR code with their
phone and are in the game a few seconds later. Nobody needs an account or an app from a store, and
nothing goes over the internet.

> This is slopware. Code, design and documentation were written with [Claude Code](https://claude.com/claude-code).
> It was made with good intentions, but you use it at your own risk and without any warranty.

## Joining from the phone

Scan the code, keep the suggested name or type your own, pick a colour and an avatar, and you're in.
The 🎲 next to the name field rolls a new silly name if you don't like the first one.

During the game your own life total sits big in the middle. Tap ±1 or ±5, and the TV shows the change
straight away. Below that you track commander damage from each opponent.

<p align="center">
<img src="docs/img/phone-join.webp" alt="Joining on the phone: a suggested name with a dice button, colours and avatars" width="240">&nbsp;&nbsp;&nbsp;<img src="docs/img/phone-game.webp" alt="The phone during a game: life total, buttons and commander damage" width="240">
</p>

## The game master console

One person runs the evening from a laptop or phone at `/admin`, protected by a PIN. From there you
start the game, draw the starting player, fix a miscount and choose the format: Commander, Brawl,
Two-Headed Giant, a 20-life format or your own starting life. You can also seat players around the
table, put them in teams and switch on a turn timer.

<p align="center">
<img src="docs/img/console.webp" alt="The game master console with the dashboard address, the QR code for players and the game settings" width="720">
</p>

## What else it does

- Several players can share one phone if not everyone brought theirs.
- If a phone loses the connection, it finds its way back by itself. A player can also move to another phone with a QR code.
- The game survives a restart of the server.
- Every player action is written to a log you can read in the console.
- It speaks English and German.

## Getting started

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
```

```bash
npm start
```

1. The console opens at `http://localhost:3000/admin`. Choose a PIN there.
2. Open the dashboard address shown in the console on your TV.
3. Players scan the QR code, or open `http://vibelife.local:3000/play`. Then press **Start game**.

Don't want to install Node.js? Grab the [desktop app](docs/desktop.md) from Releases or run the
[container](docs/container.md) on a server at home. For the TV there is an [Android TV app](docs/android-tv.md)
that finds the server on its own and can even run the server itself.

> [!WARNING]
> **The desktop builds haven't been tested** on real devices yet.

> [!IMPORTANT]
> **Only use VibeLife in your local network**, at home or at your club. Please don't make it reachable
> from the internet with port forwarding, a reverse proxy or a public server. It has no HTTPS, and
> players join without an account.

## Documentation

- [Setup](docs/setup.md): installation, settings, network, data and security
- [Usage](docs/usage.md): console, phones and dashboard in detail
- [Desktop app](docs/desktop.md): download, use, build and release
- [Android TV app](docs/android-tv.md): install, finding servers, the server on the TV, build
- [Container](docs/container.md): Docker and Compose on a server in your network
- [Development](docs/development.md): project structure, events, translations, styles and tests

## License

[GPL-3.0](LICENSE)

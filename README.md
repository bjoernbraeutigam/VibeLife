<div align="center">

# VibeLife

**Life tracker for Magic: The Gathering Commander nights – phones count, the TV shows the table.**

Up to 8 players join by scanning a QR code, track life and commander damage on their own phone,
and everyone follows the game on the big screen. No app to install, no account, no internet –
just your local network.

<img src="docs/img/dashboard.webp" alt="Dashboard on the TV: four players with life totals and commander damage" width="820">

<img src="docs/img/phone-join.webp" alt="Joining on the phone: name, colour and avatar" width="220">&nbsp;&nbsp;<img src="docs/img/phone-game.webp" alt="Phone during the game: life buttons and commander damage" width="220">

</div>

> Fully vibecoded: code, design and documentation were written by [Claude Code](https://claude.com/claude-code).

## Features

- **Join in seconds:** scan the QR code, pick a name (max. 28 characters), one of 16 colours and one of 16 avatars
- **Life and commander damage:** ±1/±5 steps, damage per opponent (also for partner commanders), out at 0 life or 21 commander damage
- **The table on the TV:** life totals, commander damage, starting player and winner, with animations
- **Game master console:** random starting player, teams, seating, turn timer, corrections, reset – protected by a PIN
- **Formats:** Commander 40, Pauper Commander 30, Brawl 25, 20-life formats, custom
- **Shared phone:** up to 4 players on one screen
- **Robust:** reconnects by itself, device switch via one-time QR code, the game survives restarts
- **Runs anywhere:** Node.js, desktop app (macOS, Windows, Linux AppImage) or container; English and German

<details>
<summary><b>Game master console</b></summary>
<br>
<img src="docs/img/console.webp" alt="Game master console with dashboard address, QR code, game controls and settings" width="820">
</details>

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

## Documentation

- [Setup](docs/setup.md): installation, settings, network, data, security
- [Usage](docs/usage.md): game master console, phones, dashboard
- [Desktop app](docs/desktop.md): download, use, build, release
- [Container](docs/container.md): Docker / Compose on a server, update, reverse proxy
- [Development](docs/development.md): structure, events, translations, CSS, tests (`npm test`)

## License

[GPL-3.0](LICENSE)

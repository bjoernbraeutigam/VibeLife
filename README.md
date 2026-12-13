# VibeLife

Life tracker for Magic: The Gathering with up to 8 players. Each player counts life and commander
damage on their phone, a TV shows the table, the game master runs the game from a laptop. Runs on the
local network; no app on the phones, no internet needed.

> Fully vibecoded: code, design and documentation were written by [Claude Code](https://claude.com/claude-code).

## Features

- Join via QR code: name (max. 28 characters), one of 16 colours, one of 16 avatars
- Life in ±1/±5 steps, commander damage per opponent (also for two commanders), elimination at 0 life or 21 commander damage
- Random starting player, teams, table seating, optional turn timer
- Formats: Commander 40, Pauper Commander 30, Brawl 25, 20-life formats, custom
- Several players can share one phone (up to 4)
- Device switch via one-time QR code, game state survives restarts
- English and German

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

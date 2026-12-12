# VibeLife

Life tracker for Magic games with up to 8 players. Every player counts life and commander damage on
their phone, a TV shows all players in a fantasy look, and the game master runs the game from a
laptop. Everything runs locally on your Wi-Fi, with no app and no internet.

> 🤖 **Fully vibecoded:** VibeLife was written entirely by [Claude](https://claude.com/claude-code)
> (Anthropic). Code, design, desktop app and documentation came out of conversations with
> Claude Code, not written by hand.

## Features

- Join by QR code with name, colour and one of 16 commander avatars
- Life and commander damage per opponent, automatic elimination and winner, teams
- Formats from Commander (40) to Limited (20), or a custom life total
- TV dashboard with blood and healing effects and connection status
- Table editor, turn order confirmed on the phones, and an optional turn timer
- English and German, selectable in the game master console
- The game survives restarts, players can switch devices

## Quick start

Requirement: [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm start
```

1. The **game master console** opens automatically. On first start you set an **admin PIN** there.
2. On the TV, open the address shown, `http://<IP>:3000/dash`.
3. The players scan the QR code. All devices must be on the **same Wi-Fi**.
4. Click **Start game** in the console.

| Address | View |
|---------|------|
| `http://localhost:3000/admin` | Game master console |
| `http://<IP>:3000/dash` | Dashboard (TV) |
| `http://<IP>:3000/` | Dashboard with game master access, everything on one device |
| `http://<IP>:3000/play` | Phones |

Key settings via environment variables: `PORT`, `ADMIN_PIN`, `PUBLIC_URL`, `OPEN_BROWSER=0`.
**Forgot the PIN?** Delete `data/admin.json` and restart.

**Without Node.js:** a [desktop app](docs/desktop.md) for macOS (DMG), Windows (portable, unpack and start) and Linux (AppImage) is available under
**Releases**. It contains the server and shows the game master console in its own window.

## Documentation

- [Installation & operation](docs/installation.md): admin PIN, network, settings, data, restart, update
- [Game master console](docs/game-master.md): game, formats, language, teams, table, turn timer, managing players
- [Phone](docs/players.md): guide for the players
- [Dashboard](docs/dashboard.md): display, fullscreen, animations
- [Desktop app](docs/desktop.md): installation, tray menu, data folder, building it yourself
- [Development](docs/development.md): structure, socket events, translations, design system, CSS build (`npm run build:css`)

## License

[GPL-3.0](LICENSE)

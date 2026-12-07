# VibeLife – Documentation

VibeLife counts life and commander damage for Magic games with up to 8 players. One computer on the
local network is the server. The players use their phones, a big screen shows the dashboard, and the
game master controls everything from the game master console.

| Chapter | For | Contents |
|---------|-----|----------|
| [Installation & operation](installation.md) | Host | Install, start, admin PIN, network, settings, data, restart |
| [Game master console](game-master.md) | Game master | Run the game, formats, language, teams, table & turn order, turn timer, manage players |
| [Phone](players.md) | Players | Join, count life and commander damage, end your turn |
| [Dashboard](dashboard.md) | Host | TV display, fullscreen, animations, teams, winner |
| [Desktop app](desktop.md) | Host | Native app for macOS, Windows, Linux: installation, tray, data, building it yourself |
| [Development](development.md) | Developers | Code structure, socket events, game state, translations, design system, CSS build |

## The four views

| Address | View | Device |
|---------|------|--------|
| `http://localhost:3000/admin` | Game master console | Game master's computer (opens automatically on start) |
| `http://<IP>:3000/dash` | Dashboard, display only | TV or second screen |
| `http://<IP>:3000/` | Dashboard with game master access (**⚙ Game master**) | when everything runs on one device |
| `http://<IP>:3000/play` | Player view | Phones (via QR code) |

`<IP>` is the server computer's address on the Wi-Fi. The server prints it on start.

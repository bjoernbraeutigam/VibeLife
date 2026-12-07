# Installation & operation

## Requirements

- [Node.js](https://nodejs.org) 18 or newer (20 or newer to build the CSS, see [Development](development.md))
- One computer as the server (a laptop is enough), plus phones and optionally a TV on the **same Wi-Fi**
- Internet is only needed for `npm install`. After that everything runs locally, including fonts and QR codes.

## Install and start

```bash
npm install
npm start
```

On start the server prints the addresses:

```
VibeLife is running.
  Game master (laptop):  http://localhost:3000/admin
  Dashboard (display):   http://192.168.1.20:3000/dash
  All on one device:     http://192.168.1.20:3000/
  Players:               http://192.168.1.20:3000/play
  Admin PIN:             set (forgot it? delete …/data/admin.json and restart)
  Opening the game master console in the browser (turn off with OPEN_BROWSER=0).
```

The game master console opens automatically in the default browser. Stop the server with `Ctrl+C` in the terminal.

## First start: set the admin PIN

If there is no PIN yet, the console shows **Set the admin PIN**:

1. Enter a PIN (at least 4 characters) and repeat it.
2. Click **Set PIN**. The game master is logged in right away.

- **Only on the server computer:** the PIN can only be set via `http://localhost:…/admin`, so that
  nobody on the Wi-Fi can beat the game master to it. Other devices see "No admin PIN yet" until then.
- **Storage:** the PIN is stored only as a hash (scrypt with salt) in `data/admin.json`. It survives
  restarts, new sessions and "Reset everything".
- **Forgot the PIN:** delete `data/admin.json` and restart the server. You will be asked again.
  In the [desktop app](desktop.md#data) the file is in the data folder (tray menu **Open data folder**).
- **Fixed PIN:** if the environment variable `ADMIN_PIN` is set, that PIN applies. The setup is skipped
  and a stored PIN is ignored.

## Language

VibeLife speaks **English** and **German**. The game master picks the language in the console under
**Settings → Language**. It applies to the dashboard and all phones at once and is saved with the game.
New installations start in English; games saved by an older version without this setting stay German.

## Setting up at the table

### Laptop + TV (recommended)

- **Laptop:** game master console at `http://localhost:3000/admin`. It shows the dashboard address,
  whether a dashboard is connected, the game status and all game master functions.
- **TV:** open the `…/dash` address shown in the TV's browser. A TV connected to the laptop via HDMI
  works too: drag the browser window with `/dash` onto the TV.
- **Phones:** scan the QR code on the dashboard or in the console.

### Everything on one device

`http://<IP>:3000/` shows the dashboard with a **⚙ Game master** button that opens the console as a window.

## Settings (environment variables)

| Variable | Default | Meaning |
|----------|---------|---------|
| `PORT` | `3000` | Server port |
| `ADMIN_PIN` | – | Fixed PIN for the game master. Replaces the PIN setup and any stored PIN |
| `PUBLIC_URL` | – | Fixed address for the QR code and links if the detected IP is wrong, e.g. `http://192.168.1.20:3000` |
| `STATE_FILE` | `data/state.json` | Where the game state is stored |
| `PIN_FILE` | `admin.json` in the folder of `STATE_FILE` | Where the admin PIN is stored (hash only) |
| `OPEN_BROWSER` | on | `0` keeps the console from opening on start. On Linux without a desktop nothing is opened anyway |

Example:

```bash
PORT=8080 OPEN_BROWSER=0 npm start
```

## Network

- **Same network:** server, TV and phones must be on the same Wi-Fi. Guest networks often isolate
  devices from each other, and then the phones cannot reach the server.
- **Firewall:** on first start macOS and Windows ask whether Node.js may accept incoming connections.
  **Allow** it, otherwise only requests from the server computer itself work.
- **Wrong address in the QR code:** if the computer has several networks (e.g. VPN, Docker), the
  detected IP may be wrong. Set `PUBLIC_URL` then.

## Data

| File | Contents |
|------|----------|
| `data/state.json` | Players, life, commander damage, settings, table, turn order. Saved on every change |
| `data/admin.json` | Hash of the admin PIN |

The `data/` folder is not in the Git repository. To back it up, just copy it.

## Server restart

If the server restarts and the saved game contained players, the game master console asks (after
logging in with the PIN):

- **Restore last session:** everyone is back in their seat with their points. The phones reconnect
  by themselves.
- **Start new session:** all players are logged out and join again.

Until you decide, the dashboard and phones show a notice. Settings such as format, turn timer, table
shape and language are kept either way.

## Updating

```bash
git pull
npm install
npm start
```

`npm install` is needed after every update in case new packages were added (e.g. the fonts).

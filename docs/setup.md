# Setup

## Install and start

Requires Node.js 18+ (20+ to rebuild the CSS). Internet is only needed for `npm install`.

```bash
npm install
npm start          # Ctrl+C stops the server
```

The server prints its addresses and opens the game master console in the default browser.

Update: `git pull && npm install`, then restart. Permanently on a server: see [Container](container.md).

## Admin PIN

- On first start the console asks for a PIN (min. 4 characters). It can only be set on the server
  computer itself (`http://localhost:…`).
- Stored as a salted scrypt hash in `admin.json` next to the game state.
- Forgot it: delete `admin.json` and restart.
- `ADMIN_PIN` sets a fixed PIN; setup and `admin.json` are then ignored.
- After 5 wrong PINs from one address, logins from it are blocked for 30 s, doubling up to 15 min.

## Settings

| Variable | Default | Meaning |
|----------|---------|---------|
| `PORT` | `3000` | Server port |
| `ADMIN_PIN` | – | Fixed admin PIN |
| `PUBLIC_URL` | – | Address for QR codes and links, e.g. `http://192.168.1.20:3000` (if the detected one is wrong) |
| `ALLOWED_HOSTS` | – | More names the server may be reached by, comma-separated: `game.example.net` or `.myhome` (every name ending in `.myhome`). Needed only for names outside the local network endings, see [Security](#security) |
| `STATE_FILE` | `data/state.json` | Game state |
| `PIN_FILE` | `admin.json` next to `STATE_FILE` | PIN hash |
| `LOG_DIR` | `logs/` next to `STATE_FILE` | Action log |
| `OPEN_BROWSER` | on | `0` = don't open the console on start |
| `MDNS_NAME` | `vibelife` (off in a container) | Local name in the network: `http://<name>.local:<port>`; `0` = off. A name set in the console wins. See [Local name](#local-name-vibelifelocal) |
| `GAMEMODES_DIR` | `gamemodes/` | Folder with the game modes, see [Game modes](#game-modes) |

## Game modes

The formats offered in the console (life total, shared life) are JSON files in `gamemodes/`,
one per mode, read at start. Change or add a file and restart the server:

```json
{ "name": "Archenemy", "life": 40, "sharedLife": false, "order": 70 }
```

- The **file name** is the id (`archenemy.json` → `archenemy`): lowercase letters, digits, `-`.
  A saved game refers to it, so keep it when you change a mode.
- `name` and `life` (1–999) are required; `sharedLife` (team mates share one life total) and
  `order` (position in the list) are optional.
- A file that is not valid is skipped; the server output says why. "Custom life total" is
  always offered and needs no file.

To keep your own modes across updates, put them in a folder of your own and set `GAMEMODES_DIR`
(in a container: mount it, see [container.md](container.md#settings)). Details: `gamemodes/README.md`.

## Network

VibeLife should only run in a local network; see [Security](#security).
Server, TV and phones must be on the same network (not a guest Wi-Fi). The QR code uses the address
of the network interface with the default route; VM bridges, Docker and VPN interfaces are skipped.

If phones cannot load the page while the computer can:

1. Check the address in the QR code; set `PUBLIC_URL` if it is wrong.
2. Allow incoming connections on the port:
   - Ubuntu/Mint/Debian (ufw): `sudo ufw allow 3000/tcp`
   - Fedora (firewalld): `sudo firewall-cmd --add-port=3000/tcp --permanent && sudo firewall-cmd --reload`
   - macOS/Windows: allow Node.js or VibeLife when asked.

The console shows the same help under **Phones can't connect?**.

### Local name (`vibelife.local`)

Besides the IP address, the server is reachable as **`http://vibelife.local:3000`** (`/play` for
phones, `/dash` for the TV), without any setup on the router: the server answers name queries in the
local network itself (multicast DNS, also known as Bonjour/Zeroconf). The console shows this
address below the QR code; the QR code keeps the IP, which works on every device.

- Works on iPhone/iPad, macOS, Windows 10/11, Linux with Avahi (usually preinstalled) and Android 12
  or newer. Older Android devices may not resolve `.local` names: use the QR code or the IP there.
- Needs UDP port 5353 in the firewall, e.g. `sudo ufw allow 5353/udp` or
  `sudo firewall-cmd --add-service=mdns --permanent && sudo firewall-cmd --reload`. Some routers
  block it in guest networks or with client isolation.
- If another device already uses the name (e.g. a second VibeLife server in Docker), the server takes
  the next free one (`vibelife-2.local`, …) and shows it in the console and the server output. It asks
  three times before using a name and checks again a few seconds later, so a lost Wi-Fi packet does
  not lead to two servers with the same name. The server that had the name first keeps it.
- The server also announces itself as the service `_vibelife._tcp` (DNS-SD, with port and version),
  so apps find every VibeLife server in the network without typing an address. `/healthz` answers
  with the version and the local name as well.
- On macOS the server only sees the other devices' answers with the permission *Privacy & Security →
  Local Network* (for the VibeLife app, or for Terminal when started with `npm start`).
- **Change the name** in the console under *System settings → Network name* (e.g. `spieleabend` →
  `http://spieleabend.local:3000`; empty = off). It takes effect at once and is kept across restarts
  and updates. The hint below the field shows the address or why the name is not available.
- Or with the environment variable `MDNS_NAME=spieleabend` (`MDNS_NAME=0` = off). That is only the
  default: a name set in the console wins.
- The port stays part of the address. Without it (`http://vibelife.local`) only with `PORT=80`, which
  needs admin rights on Linux and macOS.
- mDNS only works for names ending in `.local`; devices look up every other name (such as
  `vibe.life`) with normal DNS on the internet. For a name without `.local`, use the router instead:
  many routers know their devices by host name (Fritz!Box: name the server computer `vibelife`, then
  `http://vibelife.fritz.box:3000`), or add a local DNS entry (Fritz!Box, Pi-hole, OpenWrt).

## Data and restart

| File | Contents |
|------|----------|
| `data/state.json` | Players, points, settings, table, turns (also the players' login tokens) |
| `data/admin.json` | PIN hash |

Both files are written with owner-only permissions. Back up by copying `data/`.

## Action log

Every action of every device is printed in the server console and written to `data/logs/vibelife.log`:
time, IP address, who (player with name and id, `admin`, `dashboard` or `guest`), event, its data,
the result and, for life changes, the new life total. Connects are logged with the client's version
(the files the browser loaded) and the server's, disconnects too; the server logs its start and every
new or restored session with its version and the Node.js version. In the console, **View log** (at
the bottom) shows the last 200 KB of the current file.

```
2026-12-13T19:00:01.004Z server started, new session (server v0.2.2, Node v22.12.0)
2026-12-13T19:03:58.120Z 192.168.178.23 connected (client v0.2.2, server v0.2.2; Mozilla/5.0 (iPhone; …)
2026-12-13T19:04:12.331Z 192.168.178.23 player "Anna" (dc3b84b7) player:life {"delta":-5} → ok → life 35
2026-12-13T19:04:15.902Z 192.168.178.10 admin admin:kick {"id":"a81f02c4 \"Ben\""} → ok
```

- PINs, login tokens and reconnect codes are replaced by `***`.
- At 5 MB the file is renamed to `vibelife.1.log` (older ones move up); at most 10 files
  (`vibelife.log` … `vibelife.9.log`), so the log never takes more than 50 MB. The oldest file is deleted.
- Files are owner-only. They contain IP addresses and player names: personal data, keep them local.

After a restart with saved players, the console asks: **restore last session** (everyone back in
their seat) or **start new session** (players join again). Settings are kept either way.

**After an update** (another version in `package.json`) a new session always starts; settings and table
shape are kept, players join again. Open pages notice the new version on their next connection, fetch
their files again past the browser cache and reload once. Pages, scripts and styles are sent with
`Cache-Control: no-cache`, so every load checks for a newer file.

## Security

**VibeLife should only run in a local network** that you trust (at home, at the club). Do not make it
reachable from the internet: no port forwarding on the router, no reverse proxy, no public server.
It has no HTTPS, and anyone who can reach the server can join as a player before the start; game
master actions need the PIN. Built-in protection against mistakes and misbehaving devices in the
local network:

- Only addresses of the local network are answered: IP addresses, `localhost`, names without a dot
  (e.g. `vibelife` from the router), names ending in `.local`, `.lan`, `.home`, `.home.arpa`,
  `.internal`, `.localdomain` or `.fritz.box`, the computer's own name, `PUBLIC_URL` and
  `ALLOWED_HOSTS`. Other names get `403`: a web page on the internet that points its own domain at
  the server (DNS rebinding) cannot reach it through a visitor's browser. The server output names
  each refused address once.
- PIN attempts are rate-limited per address (see above).
- Sockets are only accepted from the app's own origin (or `PUBLIC_URL`), so other web pages cannot
  connect through a visitor's browser.
- The first PIN can only be set on the server itself (local address and `localhost` Host header).
- Content Security Policy (scripts only from the app), `nosniff`, framing only by the app itself.
- Max. 20 socket events per second per connection, messages up to 64 KB; invalid input is rejected
  without stopping the server.

Keep the network itself trusted, too: no guest Wi-Fi shared with strangers, and a PIN that is not
easy to guess.

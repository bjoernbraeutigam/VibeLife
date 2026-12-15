# Changelog

Release notes are taken from the section of the version being released.

## 0.3.0

All changes since 0.2.0.

**Phones**
- Players add fellow players on the same phone themselves (up to 4); a shared phone shows one area per player (table view), each can be rotated.
- New players get a random default name, an animal with an everyday object ("Teapot Badger", "Dachs mit Teekanne"); tapping the field clears it, 🎲 picks another one.
- Version, **About** and **Console** (opens the game master console in a new tab) at the bottom of the page.
- "Install as app" only on phones and tablets, once per screen; the game master button is visible in portrait.

**Game and console**
- **Game modes** are JSON files in `gamemodes/` (name, starting life, shared life, order); own modes there or in `GAMEMODES_DIR`. New: Two-Headed Giant and Two-Headed Giant Commander with shared team life.
- Turn timer can be paused for combat.
- **Change PIN** in the console (System settings); needs the current PIN and logs out other consoles.
- **Action log** of every action in the server output and in rotating files, viewable in the console.
- Console fits narrow screens: fields move below their labels.

**Network**
- Server reachable as `http://vibelife.local:3000`; the name can be changed in the console and with `MDNS_NAME`. A second server takes `vibelife-2.local`.
- Servers announce themselves as `_vibelife._tcp`; `/healthz` reports app, version and local name.
- **Security:** the server only answers to addresses of the local network (IP addresses, `.local`, router names …), so web pages on the internet cannot reach it through a visitor's browser (DNS rebinding). Own names: `ALLOWED_HOSTS`.

**Android TV app (new)**
- Finds VibeLife servers in the network, address entry with the TV keyboard, dashboard full screen with a reload button and lighter effects for smoother animations.
- **Server on the TV:** runs the VibeLife server itself (Node.js 24 LTS built for Android, 64- and 32-bit ARM); asks for the admin PIN before the first start. The APK is about 45 MB.
- Release APKs are signed with a private key; the dashboard view has no access to files on the TV.

**Desktop and container**
- Desktop app identifier `io.github.braeubjoern.vibelife`; browser favicon.
- `deploy/docker-compose.yml` runs the published image hardened, with the PIN from `.env`.

## 0.2.8

- **Android TV app:** release APKs are signed with a private release key. Coming from 0.2.7, uninstall the app once before installing.

## 0.2.7

- **Android TV app (new, pre-release):** finds VibeLife servers in the network, lets you enter an address with the TV keyboard and shows the dashboard full screen. Install the APK by sideloading, see [docs/android-tv.md](https://github.com/braeubjoern/VibeLife/blob/main/docs/android-tv.md).
- **Server discovery:** servers announce themselves as `_vibelife._tcp` in the local network; `/healthz` now also reports app, version and local name.
- **Local name:** conflicts are detected reliably; a second server in the network takes `vibelife-2.local`.
- **Dashboard on the TV:** reload button in the top bar, no fullscreen button, addresses shown as plain text.

## 0.2.6

- Server reachable as `http://vibelife.local:3000`; the name can be changed in the console and with `MDNS_NAME`.
- Game master button visible on phones in portrait; "About" link next to the version.
- "Install as app" only on phones and tablets, once per screen.

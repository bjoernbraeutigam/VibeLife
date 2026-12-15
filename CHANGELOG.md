# Changelog

Release notes are taken from the section of the version being released.

## Unreleased

- **Game modes** are JSON files in `gamemodes/`, one per mode (name, starting life, shared life, order). Own modes can be added there or in a folder set with `GAMEMODES_DIR`.
- **Security:** the server only answers to addresses of the local network (IP addresses, `.local`, router names …), so web pages on the internet cannot reach it through a visitor's browser (DNS rebinding). Own names: `ALLOWED_HOSTS`.
- **Android TV app:** the dashboard view has no access to files on the TV.
- **Server on Android TV:** the TV app can run the VibeLife server itself (Node.js 24 LTS built for Android, 64- and 32-bit ARM); no computer needed. The APK grows to about 50 MB.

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

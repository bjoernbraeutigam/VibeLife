# Desktop app

Native app with the complete server; no Node.js needed. Built with [Electrobun](https://docs.electrobun.dev)
(own Bun runtime, system web view). No installer.

> [!WARNING]
> The desktop builds are untested: they are built automatically and have not been tried on real machines.

## Download and start

Packages are under **Releases** on GitHub.

| System | File | Start |
|--------|------|-------|
| macOS 14+ (Apple Silicon) | `VibeLife-<version>-macos-arm64.dmg` | Drag VibeLife to **Applications** |
| Windows 11 (x64) | `VibeLife-<version>-windows-x64.zip` | Unzip, run `VibeLife\VibeLife.cmd` |
| Linux (x64, glibc 2.39+) | `VibeLife-<version>-linux-x64.AppImage` | `chmod +x VibeLife-*.AppImage`, then start it |

- The packages are not signed. macOS: **System Settings → Privacy & Security → Open Anyway**, or
  `xattr -dr com.apple.quarantine /Applications/VibeLife.app`. Windows SmartScreen: **More info → Run anyway**.
- The AppImage contains WebKitGTK, GTK and all other libraries; only glibc, graphics drivers,
  X11/Wayland and fontconfig come from the system. If one is missing, it names it on start.
  Without FUSE: start with `--appimage-extract-and-run`.
- Update: replace the app/AppImage. Remove: delete it (and the data folder).

## Use

The window shows the game master console. Closing it asks first and then stops the app and the server
(the game state is saved). While that question is open the server pauses.

Tray / menu bar icon: open console, open dashboard in browser, copy player address, open data
folder, quit.

- Port 3000; if taken, the next free one up to 3009.
- Allow incoming connections in the firewall, see [Setup → Network](setup.md#network).
- Also reachable as `http://vibelife.local:3000`, see [Setup → Local name](setup.md#local-name-vibelifelocal).
- Menu language follows the console language from the next start.

| System | Data folder (`state.json`, `admin.json`, `logs/`) |
|--------|------------------------------------------|
| macOS | `~/Library/Application Support/io.github.braeubjoern.vibelife/stable` |
| Windows | `%LOCALAPPDATA%\io.github.braeubjoern.vibelife\stable` |
| Linux | `~/.local/share/io.github.braeubjoern.vibelife/stable` |

Forgot the PIN: tray → **Open data folder**, delete `admin.json`, restart.

## Build

Needs Node.js 20+ and [Hutch](https://docs.electrobun.dev/electrobun/guides/hutch/)
(`curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh`). Linux also needs `zstd`,
`patchelf`, [appimagetool](https://github.com/AppImage/appimagetool) and the WebKitGTK 4.1 / GTK 3 /
Ayatana AppIndicator development packages.

```bash
npm run desktop:build   # result in desktop/portable/
npm run desktop:dev     # developer build with console output, own data folder …/dev
```

A build targets the system it runs on. Steps: `stage.mjs` copies the server and the dependency files
it really uses (`scripts/prune-deps.mjs`), Hutch builds the app, `mac-sign.sh` signs it ad hoc
(macOS), `portable.mjs` packs DMG /
ZIP / AppImage. For the AppImage, `bundle-linux-libs.mjs` copies the needed libraries (except the
AppImage exclude list) into the app, sets their RUNPATH and points WebKit to its bundled helper
processes. It also writes `licenses/linux-libraries/` into the app: the copyright file of every
package a bundled library comes from, with versions and where to get the sources (needs `dpkg`).
Build on the oldest system it should run on (CI: Ubuntu 24.04).

| File | Purpose |
|------|---------|
| `desktop/src/bun/index.ts` | Port, server start, window, close dialog, tray, menu |
| `desktop/electrobun.config.ts` | Name, identifier, version (from `package.json`), icons |
| `desktop/scripts/` | `stage.mjs`, `mac-sign.sh`, `portable.mjs`, `bundle-linux-libs.mjs` |
| `desktop/hutch.config.ts`, `hutch.lock` | Pinned Hutch and Electrobun versions |

## Release

The workflow `.github/workflows/desktop.yml` only runs when started by hand.

1. Raise the version (`npm version X.Y.Z --no-git-tag-version`) and merge it into `main`.
2. **Actions → Desktop app → Run workflow** on `main` with **Create release** ticked.

It stops early if release `v<version>` already exists, creates it as a draft, lets each build upload
its package into the draft and publishes it when all three succeeded (creating the tag). A draft left
by a failed run is replaced on the next run. Release files don't count against the Actions artifact
storage. The release text is the version's section in `CHANGELOG.md`; the release also gets the
Android TV APK ([android-tv.md](android-tv.md#build)); its Node.js comes from the cached
`android-node.yml`, so the first run after changing `android-tv/node/node.env` takes 2–3 hours longer. **Pre-release** publishes it without marking
it as latest. Without the tick it only builds; the packages are kept as run artifacts for 7 days.

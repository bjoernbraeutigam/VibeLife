# Desktop app

VibeLife is available as a native app for **macOS, Windows and Linux**. It contains the complete server
and needs neither Node.js nor npm. It is built with [Electrobun](https://docs.electrobun.dev): the app
ships its own Bun runtime and shows the game master console in the operating system's web view
(WebKit or WebView2). That is why, at around 40 MB, it is much smaller than an Electron app.

## Download and start

There is no installer: on Windows you unpack the ZIP and start it, on Linux the app is a single
AppImage file, on macOS it comes as a DMG as usual. The finished packages are under
**Releases** on GitHub (for releases built from a version tag `v*`). Individual builds are also
available as artifacts of the **Desktop app** workflow under **Actions**.

| System | File | Start |
|--------|------|-------|
| macOS 14+ (Apple Silicon) | `VibeLife-<version>-macos-arm64.dmg` | Open the DMG, drag VibeLife to **Applications** |
| Windows 11 (x64) | `VibeLife-<version>-windows-x64.zip` | Unzip, open the `VibeLife` folder, double-click `VibeLife.cmd` |
| Linux (Ubuntu 24.04+, x64) | `VibeLife-<version>-linux-x64.AppImage` | Make it executable (`chmod +x VibeLife-*.AppImage`, or in the file manager: Properties → Allow executing as program), then double-click it |

To update, replace the unpacked folder (Windows) or the AppImage file (Linux) with the new version;
to remove VibeLife, delete it (and the [data folder](#data) if you want). There are no Start menu
entries or shortcuts. On Windows the app unpacks its files into the user folder on the first
start, so that start takes a little longer.

If the AppImage does not start because FUSE is missing, start it with
`./VibeLife-<version>-linux-x64.AppImage --appimage-extract-and-run` (or install FUSE:
`sudo apt install fuse3`).

The AppImage brings everything it needs, including WebKitGTK, GTK and the tray icon library. From the
system it only uses the basics every desktop has: glibc 2.39 or newer (Ubuntu 24.04+, Debian 13+,
Fedora 40+, current Arch), the graphics drivers, X11/Wayland and fontconfig. If one of them is
missing, the AppImage says which library and how to install it.

Up to v0.1.0 the AppImage needed WebKitGTK from the system and stopped with
`Failed to open native wrapper … libNativeWrapper.so: FileNotFound` without it. For those versions:
`sudo apt install libgtk-3-0 libwebkit2gtk-4.1-0 libayatana-appindicator3-1 librsvg2-2`.

> **Not notarized:** the packages are not signed with an Apple or Microsoft certificate.
>
> - **macOS:** on first start macOS reports that VibeLife could not be opened because Apple cannot
>   check it. Click **Done**, then open **System Settings → Privacy & Security** and choose
>   **Open Anyway** for VibeLife at the bottom. Alternatively, in the terminal:
>   `xattr -dr com.apple.quarantine /Applications/VibeLife.app`
> - **Windows:** SmartScreen reports an unknown publisher: **More info** → **Run anyway**.
>
> If macOS says the app is **damaged**, it comes from a build before v0.0.2. The terminal command
> above helps there too.
>
> Up to v0.0.4, Windows and Linux got installers (Setup), up to v0.0.5 Linux got a tar.gz archive.
> The data folder is the same, so newer packages pick up the game state and PIN.

## Usage

On start the server runs right away and the window **VibeLife – Game Master** shows the game master
console. On the very first start you set the admin PIN there. TV and phones connect as usual via the
addresses and the QR code in the console.

**Closing the window quits VibeLife, server included.** VibeLife asks first: **Close and stop
server** stops it (phones and dashboard lose the connection; the game state is saved and restored at
the next start), **Cancel** keeps everything running. While the question is open the server pauses,
so answer it soon.

More functions are in the icon in the menu bar (macOS) or the notification area of the taskbar
(Windows/Linux):

| Menu item | Effect |
|-----------|--------|
| Open game master console | Opens the window again (on macOS also by clicking the Dock icon) |
| Open dashboard in browser | Opens `/dash` in the default browser |
| Copy player address | Copies the `/play` address for chat or email |
| Open data folder | Shows the folder with game state and PIN |
| Quit VibeLife | Stops the server and quits the app |

The window title and menus use the language selected in the console. A language change applies to
them from the next start of the app.

**Port:** the app uses port 3000. If it is taken (e.g. because `npm start` is running as well), it
uses the next free port up to 3009. The addresses in the console adjust automatically.

**Firewall:** on first start macOS and Windows ask whether VibeLife may accept incoming connections.
Allow it, otherwise the TV and phones cannot reach the server.

## Phones cannot connect

If the console and dashboard work on the computer but phones do not load the page:

- **Check the address** in the QR code / under "Players". It must be the computer's address in the
  home network (e.g. `192.168.178.42`). VibeLife picks the network interface of the default route and
  skips VM bridges (`virbr0`, `192.168.122.x`), docker and VPN interfaces; up to v0.1.0 it could pick
  a VM bridge by mistake.
- **Same network:** the phone must be in the same Wi-Fi, not a guest network.
- **Firewall:** allow incoming connections on port 3000 (or the port shown):
  Ubuntu `sudo ufw allow 3000/tcp`, Fedora `sudo firewall-cmd --add-port=3000/tcp --permanent && sudo firewall-cmd --reload`.
  macOS and Windows ask on first start whether VibeLife may accept connections; answer **Allow**.

## Data

The game state (`state.json`) and admin PIN (`admin.json`) are not stored in the app but in the user
folder. They are kept across updates.

| System | Data folder |
|--------|-------------|
| macOS | `~/Library/Application Support/io.github.bjoernbraeutigam.vibelife/stable` |
| Windows | `%LOCALAPPDATA%\io.github.bjoernbraeutigam.vibelife\stable` |
| Linux | `~/.local/share/io.github.bjoernbraeutigam.vibelife/stable` |

**Forgot the PIN?** In the tray menu choose **Open data folder**, delete `admin.json` and restart VibeLife.

## Building it yourself

Requirements: Node.js 20+ and [Hutch](https://docs.electrobun.dev/electrobun/guides/hutch/),
Electrobun's tool. Hutch downloads Bun and the Electrobun runtime by itself.

```bash
curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh
```

Then in the project folder:

```bash
npm run desktop:build
```

This copies the server with its dependencies to `desktop/stage/server` and builds the app into
`desktop/build/stable-…/`. On macOS `desktop/scripts/mac-sign.sh` then signs the app ad hoc; without
this signature macOS considers the downloaded app damaged. Finally `desktop/scripts/portable.mjs`
packs the release package into `desktop/portable/`: the DMG on macOS, the portable ZIP on Windows,
the AppImage on Linux (needs `zstd`, `patchelf` and [appimagetool](https://github.com/AppImage/appimagetool) on
the `PATH` or in `APPIMAGETOOL`). On Linux Electrobun's build is a self-extractor that would install
the app into the user folder; the AppImage contains the unpacked app instead and runs directly.
`desktop/scripts/bundle-linux-libs.mjs` copies WebKitGTK, GTK and their libraries from the build
machine into the app (without the libraries on the AppImage exclude list) and points WebKit to its
bundled helper processes, so the AppImage needs no extra packages. Build it on the oldest system it
should run on (CI: Ubuntu 24.04, glibc 2.39). (Electrobun's own packages in `desktop/artifacts/` are not used.)
`npm run desktop:dev` builds a developer version (`VibeLife-dev`, its own data folder `…/dev`) with
console output.

A build always targets the system it runs on. For all three systems the GitHub workflow
[`.github/workflows/desktop.yml`](../.github/workflows/desktop.yml) takes care of it. It only runs
when started by hand: **Actions → Desktop app → Run workflow**.

**Publishing a release:**

1. Raise the version in `package.json` (and `package-lock.json`, e.g. `npm version 0.2.0 --no-git-tag-version`)
   and merge it into `main`.
2. **Actions → Desktop app → Run workflow**, branch `main`, tick **Create release**.

The workflow checks first that the version has no release yet (otherwise it stops before building),
builds the three packages and publishes them as release `v<version>`; it creates the tag itself on
the built commit. Without the tick it only builds (packages as artifacts of the run). Started on an
existing tag `v*` (choose it under **Use workflow from**), it publishes that tag.

### Structure

| File | Contents |
|------|----------|
| `desktop/src/bun/index.ts` | Main program: pick a port, start the server, window, tray, menu |
| `desktop/electrobun.config.ts` | Name, identifier, version (from the `package.json` in the project folder), icons |
| `desktop/scripts/stage.mjs` | Copies `server.js`, `public/` and the production dependencies |
| `desktop/scripts/mac-sign.sh` | Signs the macOS app ad hoc |
| `desktop/scripts/portable.mjs` | Packs the built app: DMG on macOS, portable ZIP with a start script on Windows, AppImage on Linux |
| `desktop/hutch.config.ts`, `hutch.lock` | Pinned versions of Hutch and Electrobun |
| `desktop/assets/` | App icon (`icon.svg` is the source) and tray icons |

The main program sets `STATE_FILE` to the data folder and `OPEN_BROWSER=0`, then loads the unchanged
`server.js`. Server and desktop app share the same code.

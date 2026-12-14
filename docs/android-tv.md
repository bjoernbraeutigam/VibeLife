# Android TV app

A small app for Android TV boxes and TVs (Android 7 and later) that finds VibeLife servers
in the network and shows the **dashboard** full screen. Players keep using their phones as usual.

> [!WARNING]
> **Untested on real TVs.** The app is built and lint-checked automatically, but not yet tried on a device.

## Download

`VibeLife-<version>-android-tv.apk` is attached to every release on the **Releases** page.

## Install (sideload)

The app is not in the Play Store. Two ways onto the TV:

**With the Downloader app** (from the Play Store on the TV):

1. On the TV: *Settings → Device preferences → Security & restrictions → Unknown sources*, allow *Downloader*.
2. In Downloader enter the APK's download address from the release page.

**With adb from a computer** in the same network:

1. On the TV: *Settings → Device preferences → About*, press *Build* seven times (developer mode).
2. *Developer options*: turn on *USB debugging* / *Network debugging*.
3. On the computer:

```bash
adb connect <tv-address>:5555
adb install -r VibeLife-<version>-android-tv.apk
```

On Android 11+ (wireless debugging) the TV shows its own address and port, and first asks for pairing:
`adb pair <address>:<pairing-port>`, then `adb connect <address>:<port>`.

Updating works the same way; `-r` keeps the app's settings.

## Use

- On start the app searches the network and lists every VibeLife server it finds
  (name, address, version). Choose one with the remote.
- **Enter address** connects by hand, e.g. `192.168.178.20` or `vibelife.local:3000`
  (port 3000 if left out). The TV's own keyboard opens for it; the field starts with the TV's
  own network, e.g. `192.168.178.`, so usually only the last number is missing.
  **Back** closes the keyboard, a second **Back** the entry.
- The last server is remembered and opened directly next time, as long as it answers.
- **Back** on the remote returns from the dashboard to the server list.
- **↻** in the dashboard's top bar reloads it; it is always selected, so **OK** on the remote is enough.
  (Servers before 0.2.7 do not have it; the app then shows its own one top right.)
- The dashboard has no fullscreen button in the app (it is full screen already), and its
  addresses and links are plain text: the TV only shows the dashboard.
- If the connection drops the app keeps retrying every few seconds.

## How servers are found

1. **Service announcement:** servers announce themselves as `_vibelife._tcp` (DNS-SD over mDNS).
   This needs the local name to be on (see [Setup](setup.md#local-name-vibelifelocal));
   in a container only with host networking.
2. **Fallback scan:** if routers block multicast, the app also checks the addresses of its own
   network on ports 3000–3002 for `/healthz`. This also finds servers before 0.2.7, which do not
   announce the service yet.

A server on another port or in another subnet can always be entered by hand.

## Build

Needs JDK 17+ and the Android SDK (`ANDROID_HOME`), with platform 36 and build tools.

```bash
cd android-tv
./gradlew assembleRelease
```

The APK is in `app/build/outputs/apk/release/`. Version name and code come from `package.json`.

**Signing:** without anything set, the APK is signed with the debug key in `android-tv/debug.keystore`.
That key is public, so the APK proves nothing about who built it; it only keeps updates installable.
For an own key set `VIBELIFE_KEYSTORE` (path), `VIBELIFE_KEYSTORE_PASSWORD` and `VIBELIFE_KEY_ALIAS`.
In GitHub Actions the same comes from the repository secrets `VIBELIFE_KEYSTORE_BASE64`,
`VIBELIFE_KEYSTORE_PASSWORD` and `VIBELIFE_KEY_ALIAS`. Changing the key later means
uninstalling the old app once.

The release workflow (`desktop.yml`) builds the APK together with the desktop packages.

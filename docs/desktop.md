# Desktop-App

VibeLife gibt es als native App für **macOS, Windows und Linux**. Sie enthält den kompletten Server und
braucht weder Node.js noch npm. Gebaut wird sie mit [Electrobun](https://docs.electrobun.dev): Die App
bringt ihre eigene Bun-Laufzeit mit und zeigt die Spielleiter-Konsole in der Web-Ansicht des
Betriebssystems (WebKit bzw. WebView2). Daher ist sie mit rund 40 MB deutlich kleiner als eine
Electron-App.

## Herunterladen und installieren

Die fertigen Pakete liegen unter **Releases** auf GitHub (bei jedem Versions-Tag `v*`). Einzelne
Builds gibt es auch als Artefakte des Workflows **Desktop-App** unter **Actions**.

| System | Datei | Installation |
|--------|-------|--------------|
| macOS 14+ (Apple Silicon) | `…VibeLife.dmg` | DMG öffnen, VibeLife in **Programme** ziehen |
| Windows 11 (x64) | `…VibeLife-Setup.zip` | ZIP entpacken, Setup starten |
| Linux (Ubuntu 24.04+, x64) | `…VibeLife-Setup.tar.gz` | Entpacken, Installer starten |

Linux braucht diese Systembibliotheken:

```bash
sudo apt install libgtk-3-0 libwebkit2gtk-4.1-0 libayatana-appindicator3-1 librsvg2-2
```

> **Nicht signiert:** Die Pakete sind (noch) nicht mit einem Apple- oder Microsoft-Zertifikat
> signiert. macOS meldet beim ersten Start, dass der Entwickler nicht verifiziert werden kann:
> Rechtsklick auf VibeLife → **Öffnen** → **Öffnen**, oder in **Systemeinstellungen → Datenschutz &
> Sicherheit** auf **Dennoch öffnen** klicken. Windows SmartScreen: **Weitere Informationen** →
> **Trotzdem ausführen**.

## Bedienung

Beim Start läuft der Server sofort und das Fenster **VibeLife – Spielleiter** zeigt die
Spielleiter-Konsole. Beim allerersten Start legst du dort die Admin-PIN fest. Fernseher und
Smartphones verbinden sich wie gewohnt über die Adressen und den QR-Code in der Konsole.

**Das Fenster schließen beendet VibeLife nicht.** Der Server läuft weiter, damit Dashboard und
Smartphones verbunden bleiben. Über das Symbol in der Menüleiste (macOS) bzw. im Infobereich der
Taskleiste (Windows/Linux):

| Menüpunkt | Wirkung |
|-----------|---------|
| Spielleiter-Konsole öffnen | Öffnet das Fenster wieder (auf macOS auch per Klick aufs Dock-Symbol) |
| Dashboard im Browser öffnen | Öffnet `/dash` im Standardbrowser |
| Spieler-Adresse kopieren | Kopiert die `/play`-Adresse für Chat oder E-Mail |
| Datenordner öffnen | Zeigt den Ordner mit Spielstand und PIN |
| VibeLife beenden | Stoppt den Server und beendet die App |

**Port:** Die App nutzt Port 3000. Ist er belegt (z. B. weil zusätzlich `npm start` läuft), nimmt sie
den nächsten freien Port bis 3009. Die Adressen in der Konsole stimmen dann automatisch.

**Firewall:** Beim ersten Start fragen macOS und Windows, ob VibeLife eingehende Verbindungen
annehmen darf. Erlauben, sonst erreichen Fernseher und Smartphones den Server nicht.

## Daten

Spielstand (`state.json`) und Admin-PIN (`admin.json`) liegen nicht in der App, sondern im
Benutzerordner. Sie bleiben bei Updates erhalten.

| System | Datenordner |
|--------|-------------|
| macOS | `~/Library/Application Support/io.github.bjoernbraeutigam.vibelife/stable` |
| Windows | `%LOCALAPPDATA%\io.github.bjoernbraeutigam.vibelife\stable` |
| Linux | `~/.local/share/io.github.bjoernbraeutigam.vibelife/stable` |

**PIN vergessen?** Im Tray-Menü **Datenordner öffnen**, `admin.json` löschen und VibeLife neu starten.

## Selbst bauen

Voraussetzungen: Node.js 20+ und [Hutch](https://docs.electrobun.dev/electrobun/guides/hutch/), das
Werkzeug von Electrobun. Hutch lädt Bun und die Electrobun-Laufzeit selbst herunter.

```bash
curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh
```

Dann im Projektordner:

```bash
npm run desktop:build
```

Das kopiert den Server samt Abhängigkeiten nach `desktop/stage/server` und baut die App. Das Ergebnis
liegt in `desktop/build/stable-…/`, die Installationspakete in `desktop/artifacts/`.
`npm run desktop:dev` baut eine Entwicklerversion (`VibeLife-dev`, eigener Datenordner `…/dev`) mit
Konsolenausgabe.

Gebaut wird immer für das System, auf dem der Build läuft. Für alle drei Systeme übernimmt das der
GitHub-Workflow [`.github/workflows/desktop.yml`](../.github/workflows/desktop.yml): Er läuft bei
Pull-Requests, die Server oder App ändern, per Hand (**Run workflow**) und bei Tags `v*`. Bei Tags legt
er zusätzlich ein GitHub-Release mit den Paketen an:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

### Aufbau

| Datei | Inhalt |
|-------|--------|
| `desktop/src/bun/index.ts` | Hauptprogramm: Port wählen, Server starten, Fenster, Tray, Menü |
| `desktop/electrobun.config.ts` | Name, Kennung, Version (aus der `package.json` im Projektordner), Icons |
| `desktop/scripts/stage.mjs` | Kopiert `server.js`, `public/` und die Produktions-Abhängigkeiten |
| `desktop/hutch.config.ts`, `hutch.lock` | Fixierte Versionen von Hutch und Electrobun |
| `desktop/assets/` | App-Icon (`icon.svg` ist die Vorlage) und Tray-Symbole |

Das Hauptprogramm setzt `STATE_FILE` auf den Datenordner und `OPEN_BROWSER=0` und lädt dann das
unveränderte `server.js`. Server und Desktop-App teilen sich also denselben Code.

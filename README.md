# VibeLife

Lebenspunkte-Tracker für Magic-Partien mit bis zu 8 Spielern. Jeder Spieler zählt Lebenspunkte und
Commander-Schaden auf seinem Smartphone, ein Fernseher zeigt alle Spieler im Fantasy-Look, und der
Spielleiter steuert die Partie vom Laptop aus. Alles läuft lokal im WLAN, ohne App und ohne Internet.

> 🤖 **Komplett vibecoded:** VibeLife wurde vollständig von [Claude](https://claude.com/claude-code)
> (Anthropic) programmiert. Code, Design, Desktop-App und Dokumentation stammen aus Gesprächen mit
> Claude Code, nicht von Hand geschrieben.

## Funktionen

- Anmeldung per QR-Code mit Name, Farbe und einem von 16 Commander-Avataren
- Lebenspunkte und Commander-Schaden pro Gegner, automatisches Ausscheiden und Sieger, Teams
- Formate von Commander (40) bis Limited (20) oder eigene Lebenszahl
- Dashboard für den Fernseher mit Blut- und Heilungseffekten und Verbindungsanzeige
- Tisch-Editor, Zugreihenfolge mit Bestätigung auf dem Handy und optionaler Rundentimer
- Spielstand übersteht Neustarts, Spieler können das Gerät wechseln

## Schnellstart

Voraussetzung: [Node.js](https://nodejs.org) ab Version 18.

```bash
npm install
npm start
```

1. Die **Spielleiter-Konsole** öffnet sich automatisch. Beim ersten Start legst du dort eine
   **Admin-PIN** fest.
2. Auf dem Fernseher die angezeigte Adresse `http://<IP>:3000/dash` öffnen.
3. Die Spieler scannen den QR-Code. Alle Geräte müssen im **selben WLAN** sein.
4. In der Konsole **Spiel starten**.

| Adresse | Ansicht |
|---------|---------|
| `http://localhost:3000/admin` | Spielleiter-Konsole |
| `http://<IP>:3000/dash` | Dashboard (Fernseher) |
| `http://<IP>:3000/` | Dashboard mit Spielleiter-Zugang, alles auf einem Gerät |
| `http://<IP>:3000/play` | Smartphones |

Wichtige Einstellungen per Umgebungsvariable: `PORT`, `ADMIN_PIN`, `PUBLIC_URL`, `OPEN_BROWSER=0`.
**PIN vergessen?** `data/admin.json` löschen und neu starten.

**Ohne Node.js:** Für macOS, Windows und Linux gibt es eine [Desktop-App](docs/desktop.md) unter
**Releases**. Sie enthält den Server und zeigt die Spielleiter-Konsole in einem eigenen Fenster.

## Dokumentation

- [Installation & Betrieb](docs/installation.md): Admin-PIN, Netzwerk, Einstellungen, Daten, Neustart, Update
- [Spielleiter-Konsole](docs/spielleiter.md): Partie, Formate, Teams, Tisch, Rundentimer, Spieler verwalten
- [Smartphone](docs/spieler.md): Anleitung für die Spieler
- [Dashboard](docs/dashboard.md): Anzeige, Vollbild, Animationen
- [Desktop-App](docs/desktop.md): Installation, Tray-Menü, Datenordner, selbst bauen
- [Entwicklung](docs/entwicklung.md): Aufbau, Socket-Events, Design-System, CSS-Build (`npm run build:css`)

## Lizenz

[GPL-3.0](LICENSE)

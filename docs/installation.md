# Installation & Betrieb

## Voraussetzungen

- [Node.js](https://nodejs.org) ab Version 18 (zum Bauen des CSS ab Version 20, siehe [Entwicklung](entwicklung.md))
- Ein Rechner als Server (Laptop genügt), dazu Smartphones und optional ein Fernseher im **selben WLAN**
- Internet braucht es nur für `npm install`. Danach läuft alles lokal, auch Schriften und QR-Codes.

## Installieren und starten

```bash
npm install
npm start
```

Beim Start gibt der Server die Adressen aus:

```
VibeLife läuft.
  Spielleiter (Laptop):  http://localhost:3000/admin
  Dashboard (Anzeige):   http://192.168.1.20:3000/dash
  Alles auf einem Gerät: http://192.168.1.20:3000/
  Spieler:               http://192.168.1.20:3000/play
  Admin-PIN:             festgelegt (vergessen? …/data/admin.json löschen und neu starten)
  Spielleiter-Konsole wird im Browser geöffnet (abschalten mit OPEN_BROWSER=0).
```

Die Spielleiter-Konsole öffnet sich automatisch im Standardbrowser. Beenden mit `Strg+C` im Terminal.

## Erster Start: Admin-PIN festlegen

Gibt es noch keine PIN, zeigt die Konsole **Admin-PIN festlegen**:

1. PIN eingeben (mindestens 4 Zeichen) und wiederholen.
2. **PIN festlegen** klicken. Der Spielleiter ist danach sofort angemeldet.

- **Nur am Server-Rechner:** Die PIN lässt sich nur über `http://localhost:…/admin` festlegen, damit
  niemand im WLAN dem Spielleiter zuvorkommt. Andere Geräte sehen bis dahin „Noch keine Admin-PIN“.
- **Speicherung:** Die PIN wird nur als Hash (scrypt mit Salt) in `data/admin.json` gespeichert. Sie
  übersteht Neustarts, neue Sessions und „Alles zurücksetzen“.
- **PIN vergessen:** `data/admin.json` löschen und den Server neu starten. Dann wird erneut gefragt.
  In der [Desktop-App](desktop.md#daten) liegt die Datei im Datenordner (Tray-Menü **Datenordner öffnen**).
- **Feste PIN:** Ist die Umgebungsvariable `ADMIN_PIN` gesetzt, gilt diese PIN. Die Einrichtung entfällt,
  und eine gespeicherte PIN wird ignoriert.

## Aufbau am Spieltisch

### Laptop + Fernseher (empfohlen)

- **Laptop:** Spielleiter-Konsole unter `http://localhost:3000/admin`. Sie zeigt die Dashboard-Adresse,
  ob ein Dashboard verbunden ist, den Spielstand und alle Spielleiter-Funktionen.
- **Fernseher:** Im Browser des Fernsehers die angezeigte `…/dash`-Adresse öffnen. Ein Fernseher, der per
  HDMI am Laptop hängt, geht genauso: das Browserfenster mit `/dash` auf den Fernseher ziehen.
- **Smartphones:** scannen den QR-Code auf dem Dashboard oder in der Konsole.

### Alles auf einem Gerät

`http://<IP>:3000/` zeigt das Dashboard mit einem Knopf **⚙ Spielleiter**, der die Konsole als Fenster öffnet.

## Einstellungen (Umgebungsvariablen)

| Variable | Standard | Bedeutung |
|----------|----------|-----------|
| `PORT` | `3000` | Port des Servers |
| `ADMIN_PIN` | – | Feste PIN für den Spielleiter. Ersetzt die PIN-Einrichtung und eine gespeicherte PIN |
| `PUBLIC_URL` | – | Feste Adresse für QR-Code und Links, falls die erkannte IP nicht passt, z. B. `http://192.168.1.20:3000` |
| `STATE_FILE` | `data/state.json` | Speicherort des Spielstands |
| `PIN_FILE` | `admin.json` im Ordner von `STATE_FILE` | Speicherort der Admin-PIN (nur als Hash) |
| `OPEN_BROWSER` | an | `0` verhindert, dass sich die Konsole beim Start öffnet. Unter Linux ohne Desktop wird ohnehin nichts geöffnet |

Beispiel:

```bash
PORT=8080 OPEN_BROWSER=0 npm start
```

## Netzwerk

- **Gleiches Netz:** Server, Fernseher und Smartphones müssen im selben WLAN sein. Gäste-WLANs trennen
  Geräte oft voneinander, dann erreichen die Handys den Server nicht.
- **Firewall:** Beim ersten Start fragen macOS und Windows, ob Node.js eingehende Verbindungen annehmen
  darf. Hier **erlauben**, sonst funktionieren nur Aufrufe auf dem Server-Rechner selbst.
- **Falsche Adresse im QR-Code:** Hat der Rechner mehrere Netzwerke (z. B. VPN, Docker), kann die
  automatisch erkannte IP falsch sein. Dann `PUBLIC_URL` setzen.

## Daten

| Datei | Inhalt |
|-------|--------|
| `data/state.json` | Spieler, Lebenspunkte, Commander-Schaden, Einstellungen, Tisch, Zugreihenfolge. Wird bei jeder Änderung gespeichert |
| `data/admin.json` | Hash der Admin-PIN |

Der Ordner `data/` ist nicht im Git-Repository. Zum Sichern genügt es, ihn zu kopieren.

## Serverneustart

Startet der Server neu und enthielt der gespeicherte Spielstand Spieler, fragt die Spielleiter-Konsole
(nach der PIN-Anmeldung):

- **Letzte Session wiederherstellen:** Alle landen mit ihren Punkten wieder auf ihrem Platz. Die
  Smartphones verbinden sich von selbst.
- **Neue Session starten:** Alle Spieler werden abgemeldet und melden sich neu an.

Bis zur Entscheidung zeigen Dashboard und Smartphones einen Hinweis. Einstellungen wie Format,
Rundentimer und Tischform bleiben in beiden Fällen erhalten.

## Aktualisieren

```bash
git pull
npm install
npm start
```

`npm install` ist nach jedem Update nötig, falls neue Pakete dazugekommen sind (z. B. die Schriften).

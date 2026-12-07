# Entwicklung

## Überblick

VibeLife ist ein einzelner Node.js-Server (Express 5 + Socket.io 4) ohne Datenbank und ohne
Frontend-Framework. Die Seiten sind statisches HTML mit Vanilla-JavaScript. Der Server hält den
gesamten Spielstand im Speicher, schickt ihn bei jeder Änderung an alle Clients und speichert ihn als JSON.

```
server.js            Server: HTTP-Routen, Socket-Events, Spiellogik, Speichern/Laden
public/
  index.html         Dashboard (/dash), Konsole (/admin) und beides zusammen (/)
  display.js         Logik für Dashboard und Konsole (Modus über den Pfad)
  play.html, play.js Smartphone-Seite (/play)
  common.js          Gemeinsame Helfer (Farben, Sieger, Teams, Tisch-Layout, Timer), auch vom Server genutzt
  avatars.js         16 Avatare als SVG, auch vom Server genutzt (gültige IDs)
  dialog.js          Bestätigungsdialog vlConfirm() statt window.confirm()
  keepawake.js       Bildschirm anlassen: Wake Lock, über http ein stummes Video (keep-awake.mp4)
  css/               gebautes CSS (aus styles/, nicht von Hand ändern)
  img/               Zierrahmen und Hintergrund-Körnung (SVG)
styles/              Tailwind-Quellen (Design-System und Ansichten)
data/                Spielstand und Admin-PIN (nicht im Repository)
```

`common.js` und `avatars.js` sind so geschrieben, dass sie im Browser (`window.VL`, `window.VLAvatars`)
und in Node (`require`) funktionieren.

## Routen

| Route | Inhalt |
|-------|--------|
| `/`, `/dash`, `/admin` | `index.html`, der Modus ergibt sich aus dem Pfad |
| `/play` | `play.html` |
| `/tv` | Weiterleitung auf `/dash` |
| `/api/join-info` | Beitritts-URL, QR-Code als SVG und Dashboard-URL |
| `/fonts/…` | Schriften aus `node_modules/@fontsource` |
| alles andere | statische Dateien aus `public/` |

## Spielstand

- Der Server schickt nach jeder Änderung `state` an alle Clients (`publicState()`). Darin stehen
  Spieler (ohne Tokens), Einstellungen, Tisch, Zug, Formate, Palette, Avatare, die Serverzeit
  (für den Timer), ein laufender Wiederherstellungs-Dialog und `pinSetup`.
- Gespeichert wird verzögert in `STATE_FILE`, aber nicht, solange nach einem Neustart die Entscheidung
  „wiederherstellen oder neu“ aussteht.
- Jeder Spieler hat ein geheimes `token`, das sein Handy im `localStorage` speichert. Damit meldet es
  sich nach Neuladen oder Verbindungsabbruch wieder an (`player:hello`).

## Socket-Events

Alle Events vom Client antworten per Callback mit `{ ok: true, … }` oder `{ error: '…' }`.

**Spieler (Smartphone)**

| Event | Zweck |
|-------|-------|
| `player:hello` | Mit gespeichertem Token wieder anmelden |
| `player:join` | Neu anmelden (Name, Farbe, Avatar) |
| `player:update` | Name, Farbe oder Avatar in der Lobby ändern |
| `player:leave` | Lobby verlassen |
| `player:life` | Lebenspunkte ändern |
| `player:cmd` | Commander-Schaden ändern |
| `player:confirmOrder` | Sitzordnung bestätigen oder ablehnen |
| `player:endTurn` | Zug beenden |
| `player:claim` | Platz mit einem Neu-verbinden-Code übernehmen |

**Dashboard:** `display:hello` meldet ein Dashboard an, damit die Konsole „Dashboard verbunden“ zeigen kann.

**Spielleiter:** `admin:auth` meldet mit der PIN an, `admin:setupPin` legt beim ersten Start die PIN fest
(nur von localhost). Alle weiteren `admin:*`-Events erfordern eine Anmeldung:

| Event | Zweck |
|-------|-------|
| `admin:start`, `admin:restart`, `admin:rerollStart`, `admin:toLobby`, `admin:resetAll` | Partie steuern |
| `admin:restore` | Nach Neustart: Session wiederherstellen oder neu starten |
| `admin:settings` | Format, Startleben, Commander-Schaden, Animationen, Rundentimer |
| `admin:edit`, `admin:team`, `admin:kick` | Spieler bearbeiten, Team zuweisen, entfernen |
| `admin:life`, `admin:cmd` | Lebenspunkte und Commander-Schaden korrigieren |
| `admin:seat`, `admin:seatPos`, `admin:table` | Plätze zuweisen, verschieben, Tischform und Tisch-Aktionen |
| `admin:turn` | Reihenfolge festlegen, Bestätigung überspringen, Züge schalten, Timer neu starten |
| `admin:claimCode` | QR-Code zum Neu verbinden erzeugen |

**Vom Server:** `state` (Spielstand), `claimed` (Platz wurde übernommen), `replaced` (dieses Gerät wurde
abgelöst), `kicked` (abgemeldet), `resession` (nach Wiederherstellen neu anmelden).

## Admin-PIN

Die PIN liegt als scrypt-Hash mit Salt in `PIN_FILE`. Der Vergleich läuft in konstanter Zeit.
`admin:setupPin` wird nur angenommen, solange keine PIN existiert, kein `ADMIN_PIN` gesetzt ist und die
Verbindung von localhost kommt.

## Design-System und CSS

Das Design ist mit [Tailwind CSS](https://tailwindcss.com) v4 umgesetzt:

| Datei | Inhalt |
|-------|--------|
| `styles/theme.css` | Tokens in `@theme`: Farben `abyss` (Hintergrund), `mist` (Text), `gold` (Akzente), `blood` (Schaden), `verdant` (Heilung), `arcane`, dazu Schriften `display`/`heading`/`sans`, Schatten und Animationen. Außerdem die Utilities `frame` (goldener Zierrahmen), `plate` (Steinplatte), `gilded` (Goldschrift), `rune-heading` sowie Knöpfe (`btn`, `primary`, `danger`, `ghost`) und Formularfelder |
| `styles/display.css` | Komponenten für Dashboard und Konsole |
| `styles/play.css` | Komponenten für die Smartphones |

Die Tokens stehen als Utilities (`bg-abyss-900`, `text-gold-300`, `font-heading`) und als CSS-Variablen
(`var(--color-gold-300)`) zur Verfügung. Klassen, die JavaScript erzeugt, sind als Komponenten mit `@apply`
definiert. Die Spielerfarbe kommt als CSS-Variable `--c` ins Markup.

```bash
npm run build:css   # baut public/css/display.css und public/css/play.css (minifiziert)
npm run watch:css   # baut display.css bei jeder Änderung neu
```

Der Build braucht Node.js ab Version 20. Das gebaute CSS ist eingecheckt, damit `npm start` ohne Build
funktioniert. Nach Änderungen an `styles/` oder an Klassen in HTML/JS deshalb neu bauen und mit committen.

Die Schriften (Cinzel, Cinzel Decorative, Alegreya Sans) kommen aus den `@fontsource`-Paketen und werden
lokal ausgeliefert. Der Zierrahmen `public/img/frame.svg` wird per `border-image` (Slice 24) genutzt und
braucht feste `width`/`height`, sonst skalieren die Ecken falsch.

## Lokal testen

```bash
PORT=3917 STATE_FILE=/tmp/vibelife-test/state.json OPEN_BROWSER=0 npm start
```

Ein eigener `STATE_FILE` hält Testdaten vom echten Spielstand fern. Die PIN-Datei landet daneben.
Mehrere Spieler lassen sich mit mehreren Browser-Tabs oder privaten Fenstern simulieren.

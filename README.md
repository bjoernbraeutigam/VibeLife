# VibeLife

Ein Lebenspunkte-Tracker für Magic-Commander-Partien mit bis zu 8 Spielern.
Jeder Spieler meldet sich per QR-Code mit seinem Smartphone an und zählt dort seine
Lebenspunkte und den erhaltenen Commander-Schaden. Das **Dashboard** auf einem großen Bildschirm
(z. B. Fernseher) zeigt die Übersicht aller Spieler; der Spielleiter steuert alles vom Laptop aus.

## Starten

Voraussetzung: [Node.js](https://nodejs.org) ab Version 18.

```bash
npm install
npm start
```

Die Konsole zeigt die Adressen an, z. B.:

```
Spielleiter (Laptop):  http://localhost:3000/admin
Dashboard (Anzeige):   http://192.168.1.20:3000/dash
Alles auf einem Gerät: http://192.168.1.20:3000/
Spieler:               http://192.168.1.20:3000/play
Admin-PIN:             1234
```

Die Spielleiter-Konsole öffnet sich beim Start automatisch im Standardbrowser.
Dashboard-Bildschirm und Smartphones müssen im **selben WLAN/Netzwerk** wie der Laptop sein.

### Aufbau mit Laptop + Dashboard (empfohlen)

- **Laptop:** `http://localhost:3000/admin` öffnen – die **Spielleiter-Konsole**. Sie zeigt die
  Adresse für das Dashboard, ob es verbunden ist, den Spielstand und alle Spielleiter-Funktionen.
- **Dashboard** (kurz *dash*): Im Browser des Fernsehers die angezeigte `…/dash`-Adresse öffnen. Das ist
  die reine Anzeige ohne Spielleiter-Knopf: QR-Code und Spielerliste vor dem Start, danach die Lebenspunkte
  aller Spieler. Mit **⛶ Vollbild** lässt sie sich bildschirmfüllend schalten; Mauszeiger und Knopf
  blenden sich nach 3 Sekunden aus. Ein Fernseher, der per HDMI am Laptop hängt, funktioniert genauso
  (Browserfenster mit `/dash` auf den Fernseher ziehen). Die alte Adresse `/tv` leitet auf `/dash` weiter.
- **Smartphones:** scannen den QR-Code auf dem Dashboard (oder in der Konsole).

### Alles auf einem Gerät

`http://<adresse>:3000/` zeigt Dashboard und Spielleiter-Zugang (**⚙ Spielleiter**) zusammen.

### Einstellungen (Umgebungsvariablen)

| Variable     | Standard | Bedeutung |
|--------------|----------|-----------|
| `PORT`       | `3000`   | Port des Servers |
| `ADMIN_PIN`  | `1234`   | PIN für den Spielleiter-Zugang |
| `PUBLIC_URL` | –        | Feste Adresse für den QR-Code, falls die automatisch erkannte IP nicht passt (z. B. `http://192.168.1.20:3000`) |
| `STATE_FILE` | `data/state.json` | Hier wird der Spielstand gespeichert, damit er einen Neustart übersteht |
| `OPEN_BROWSER` | `1` | `0` verhindert, dass sich die Spielleiter-Konsole beim Start im Browser öffnet (z. B. auf einem Server ohne Bildschirm). Unter Linux ohne Desktop wird ohnehin nichts geöffnet. |

Beispiel: `ADMIN_PIN=4711 PORT=8080 npm start`

## Ablauf einer Partie

1. **Anmelden:** Jeder Spieler scannt den QR-Code, gibt einen Namen (max. 28 Zeichen) ein
   und wählt eine von 16 Farben sowie einen von 16 Avataren (Cartoon-Gesichter, angelehnt an bekannte
   Commander wie Edgar Markov, Krenko oder The Ur-Dragon). Farbe und Avatar kann es nur einmal geben.
2. **Starten:** Der Spielleiter gibt in der Konsole (oder auf der Anzeige unter **⚙ Spielleiter**)
   die PIN ein und klickt **Spiel starten**. Der Startspieler wird per Zufall ausgelost und auf dem Dashboard
   animiert angezeigt; auf den Smartphones erscheint „★ Du beginnst!“ bzw. der Name des Startspielers.
3. **Spielen:** Jeder Spieler ändert seine Lebenspunkte mit −5 / −1 / +1 / +5 und trägt
   Commander-Schaden pro Gegner ein. Commander-Schaden wird (abschaltbar) auch von den
   Lebenspunkten abgezogen. Bei 0 Lebenspunkten oder 21 Commander-Schaden von einem Gegner
   wird der Spieler als „Ausgeschieden“ markiert.
4. **Gewinnen:** Sind alle Spieler bis auf einen ausgeschieden, hat dieser gewonnen. Dashboard und
   Smartphones zeigen den Gewinner an.

### Teams

Der Spielleiter kann Spieler in der Konsole einem Team (Team 1–4) zuordnen. Das Dashboard zeigt die
Mitglieder eines Teams dann gemeinsam in einem Rahmen, auf den Smartphones stehen Teammitglieder in der
Übersicht nebeneinander. Spieler ohne Team spielen für sich allein. Ein Team gewinnt, sobald noch
mindestens ein Mitglied im Spiel ist und alle gegnerischen Teams und Einzelspieler ausgeschieden sind.

Die Anmeldung bleibt auf dem Smartphone gespeichert – nach einem Neuladen oder Verbindungsabbruch
ist man automatisch wieder im Spiel.

## Spielleiter-Funktionen

- Spiel starten / **Neue Partie** mit denselben Spielern (Lebenspunkte zurück, neue Auslosung)
- Startspieler neu auslosen
- Zurück zur Lobby (Spieler bleiben, neue Spieler können beitreten)
- **Alles zurücksetzen** (alle Spieler werden abgemeldet)
- Format wählen (Commander 40, Pauper Commander 30, Brawl 25, Duel Commander, Oathbreaker, Standard,
  Pioneer, Modern, Legacy, Vintage, Pauper und Limited je 20) – setzt die Startlebenspunkte; oder eine
  eigene Lebenszahl eintragen (Standard: Commander, 40)
- **Animationen aktiviert** (Standard: an): ein Schalter für alle Dashboard-Animationen – Blutspritzer bei Schaden, aufsteigende
  grüne Funken bei Lebensgewinn. Damit das Dashboard flüssig bleibt, sind höchstens 6 Effekte je Art
  gleichzeitig zu sehen (2 pro Spieler, höchstens einer alle 250 ms); ältere werden dafür entfernt.
- Pro Spieler: Name, Farbe, Avatar und Team ändern, Lebenspunkte und Commander-Schaden korrigieren, Spieler entfernen
- Pro Spieler: **📱 Neu verbinden** (siehe unten)
- **Tisch & Zugreihenfolge** festlegen und den optionalen **Rundentimer** einstellen (siehe unten)

Das gewählte Format steht in der Titelleiste von Dashboard und Konsole.

## Tisch, Zugreihenfolge & Rundentimer

- **Tisch:** In der Konsole ist ein Tisch mit so vielen leeren Plätzen wie Spielern zu sehen. Spieler
  anklicken, dann einen Platz (ein besetzter Platz wird getauscht). Die Tischform (rund, rechteckig,
  quadratisch) ist wählbar, und die Plätze lassen sich mit der Maus an ihre echte Position ziehen.
  Gespielt wird im Uhrzeigersinn; die Nummern an den Plätzen zeigen die Reihenfolge.
- **Dashboard:** Sobald Plätze vergeben sind, ordnet das Dashboard die Kacheln so an, wie die Spieler
  am Tisch sitzen (mit Teams bleibt die Team-Gruppierung).
- **Rundentimer** (optional, Standard: aus): 1–15 Minuten pro Zug oder „Zugwechsel ohne Zeitlimit“.
  Ist er an, wird nach der Auslosung des Startspielers die Reihenfolge festgelegt: Ab dem Startspieler
  bestätigt jeder Spieler nacheinander auf seinem Handy, dass er direkt nach seinem Vorgänger dran ist.
  Meldet jemand „Stimmt nicht“, sieht der Spielleiter einen Hinweis, korrigiert den Tisch und legt die
  Reihenfolge erneut fest (oder überspringt die Bestätigung).
- **Züge:** Wer am Zug ist, hat auf dem Handy einen Knopf **Zug beenden**; dann ist der nächste noch
  lebende Spieler dran. Dashboard und Handys zeigen, wer am Zug ist, und die verbleibende Zeit. Läuft
  die Zeit ab, zählt der Timer rot blinkend weiter – der Zug wird nicht automatisch beendet. In der
  Konsole kann der Spielleiter Züge vor- und zurückschalten, den Timer neu starten und die Reihenfolge
  mitten im Spiel neu bestätigen lassen.

## Serverneustart

Der Spielstand wird laufend gespeichert. Startet der Server neu und gab es in der gespeicherten Session
Spieler, fragt die Spielleiter-Konsole (nach der PIN), ob die **letzte Session wiederhergestellt** oder
eine **neue Session gestartet** werden soll. Bis dahin zeigen Dashboard und Handys einen Hinweis und
warten; die Handys bleiben angemeldet. Beim Wiederherstellen landet jeder automatisch wieder auf seinem
Platz mit allen Punkten, bei einer neuen Session melden sich alle neu an. Einstellungen wie Format,
Rundentimer und Tischform bleiben in beiden Fällen erhalten.

## Verbindungsabbruch & Gerätewechsel

- Bricht die Verbindung ab, bleibt der Spieler mit allen Punkten im Spiel; auf dem Dashboard
  wechselt der Rahmen um seinen Avatar von grün (verbunden) auf rot (nicht verbunden). Sein Smartphone verbindet sich automatisch neu und landet wieder auf seinem Platz.
- Kommt ein Spieler mit einem **neuen Gerät** zurück (oder wurden die Browserdaten gelöscht),
  klickt der Spielleiter beim Spieler auf **📱 Neu verbinden**. Es erscheint ein QR-Code: Wer ihn
  scannt, übernimmt den Platz mit allen Lebenspunkten und Commander-Schaden. Das bisherige Gerät
  wird dabei abgemeldet. Der Code gilt einmal und 10 Minuten lang; ein neuer Code macht den
  vorherigen ungültig. Bei getrennten Spielern ist der Knopf gelb hervorgehoben.

## Design anpassen

Das Fantasy-Design ist mit [Tailwind CSS](https://tailwindcss.com) (v4) umgesetzt. Die Quellen liegen in `styles/`:

| Datei | Inhalt |
|-------|--------|
| `styles/theme.css` | Design-System für alle Ansichten: Farben (`abyss`, `mist`, `gold`, `blood`, `verdant`, `arcane`), Schriften, Schatten sowie gemeinsame Bausteine wie den goldenen Zierrahmen (`frame`), Steinplatten (`plate`), Goldschrift (`gilded`), Knöpfe und Formularfelder |
| `styles/display.css` | Dashboard und Spielleiter-Konsole |
| `styles/play.css` | Smartphones |

Nach einer Änderung an diesen Dateien das CSS neu bauen:

```bash
npm run build:css
```

Das Ergebnis landet in `public/css/` und ist im Repository enthalten. `npm start` funktioniert deshalb
auch ohne Build. Die Schriften (Cinzel, Cinzel Decorative, Alegreya Sans) liefert der Server lokal aus,
das Spiel braucht also kein Internet.

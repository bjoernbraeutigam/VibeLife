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

Beispiel: `ADMIN_PIN=4711 PORT=8080 npm start`

## Ablauf einer Partie

1. **Anmelden:** Jeder Spieler scannt den QR-Code, gibt einen Namen (max. 28 Zeichen) ein
   und wählt eine von 16 Farben. Jede Farbe kann nur einmal vergeben werden.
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
- Startlebenspunkte festlegen (Standard 40)
- Blut-Animation auf dem Dashboard ein-/ausschalten (Standard: an)
- Pro Spieler: Name, Farbe und Team ändern, Lebenspunkte und Commander-Schaden korrigieren, Spieler entfernen
- Pro Spieler: **📱 Neu verbinden** (siehe unten)

## Verbindungsabbruch & Gerätewechsel

- Bricht die Verbindung ab, bleibt der Spieler mit allen Punkten im Spiel; das Dashboard markiert ihn
  als „offline“. Sein Smartphone verbindet sich automatisch neu und landet wieder auf seinem Platz.
- Kommt ein Spieler mit einem **neuen Gerät** zurück (oder wurden die Browserdaten gelöscht),
  klickt der Spielleiter beim Spieler auf **📱 Neu verbinden**. Es erscheint ein QR-Code: Wer ihn
  scannt, übernimmt den Platz mit allen Lebenspunkten und Commander-Schaden. Das bisherige Gerät
  wird dabei abgemeldet. Der Code gilt einmal und 10 Minuten lang; ein neuer Code macht den
  vorherigen ungültig. Bei getrennten Spielern ist der Knopf gelb hervorgehoben.

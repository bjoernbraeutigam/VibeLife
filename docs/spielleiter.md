# Spielleiter-Konsole

Die Konsole läuft unter `http://localhost:3000/admin` auf dem Server-Rechner. Von anderen Geräten ist sie
unter `http://<IP>:3000/admin` erreichbar, oder auf dem Dashboard unter `/` über **⚙ Spielleiter**.
Angemeldet wird mit der Admin-PIN (siehe [Installation](installation.md#erster-start-admin-pin-festlegen)).
Die Anmeldung gilt, bis der Browser-Tab geschlossen oder **Abmelden** geklickt wird.

## Aufbau

Nur unter `/admin` steht ganz oben eine Übersicht: Dashboard-Adresse mit Verbindungsstatus,
Spieler-QR-Code und der aktuelle Spielstand. Darunter folgt die eigentliche Konsole:

1. **Partie:** Spiel starten und steuern
2. **Einstellungen:** Format, Startlebenspunkte, Rundentimer, Commander-Schaden, Animationen
3. **Tisch & Zugreihenfolge:** Sitzplätze und Züge
4. **Spieler:** einzelne Spieler bearbeiten
5. **Alles zurücksetzen:** abgesetzt ganz unten

## Partie

| In der Lobby | Während der Partie |
|--------------|--------------------|
| **Spiel starten** (ab einem Spieler) | **Neue Partie (gleiche Spieler):** Lebenspunkte zurück, neuer Startspieler |
| | **Startspieler neu auslosen** |
| | **Zurück zur Lobby:** Punkte zurücksetzen, Spieler bleiben, neue können beitreten |

Beim Start wird der Startspieler zufällig ausgelost und auf dem Dashboard animiert gezeigt.

**Alles zurücksetzen** beendet die Partie und meldet alle Spieler ab. Einstellungen und die Admin-PIN
bleiben erhalten.

## Einstellungen

- **Format:** setzt die Startlebenspunkte und steht in der Titelleiste.

  | Format | Leben |
  |--------|-------|
  | Commander (EDH) | 40 |
  | Pauper Commander (PDH) | 30 |
  | Brawl | 25 |
  | Duel Commander, Oathbreaker, Standard, Pioneer, Modern, Legacy, Vintage, Pauper, Limited | 20 |

- **Startlebenspunkte:** eigene Zahl eintragen, das Format wechselt dann auf „Eigene Lebenszahl“.
  Gilt ab der nächsten Partie.
- **Rundentimer:** aus, Zugwechsel ohne Zeitlimit oder 1–15 Minuten pro Zug (siehe unten).
- **Commander-Schaden zieht auch Lebenspunkte ab** (Standard: an).
- **Animationen aktiviert** (Standard: an): Blutspritzer bei Schaden und grüne Funken bei Lebensgewinn
  auf dem Dashboard.

## Teams

Jedem Spieler lässt sich in der Spielerliste ein Team (1–4) zuordnen. Teammitglieder stehen auf dem
Dashboard gemeinsam in einem Rahmen. Spieler ohne Team spielen für sich.

**Gewinnen:** Ein Team gewinnt, sobald noch mindestens ein Mitglied im Spiel ist und alle gegnerischen
Teams und Einzelspieler ausgeschieden sind. Ohne Teams gewinnt der letzte Spieler mit Lebenspunkten.
Ausgeschieden ist, wer 0 oder weniger Lebenspunkte oder 21 Commander-Schaden von einem Gegner hat.

## Tisch & Zugreihenfolge

Der Tisch zeigt so viele Plätze, wie Spieler angemeldet sind.

- **Platz zuweisen:** Spieler anklicken, dann einen Platz. Ein besetzter Platz wird getauscht.
- **Tischform:** rund, rechteckig (lange Seiten) oder quadratisch.
- **Plätze verschieben:** Plätze mit der Maus an die echte Position am Tisch ziehen.
- **Knöpfe:** Freie Plätze automatisch besetzen, Alle Plätze leeren, Plätze neu verteilen.

Gespielt wird im Uhrzeigersinn, die Nummern an den Plätzen zeigen die Reihenfolge. Das Dashboard ordnet
die Spieler so an, wie sie am Tisch sitzen.

## Rundentimer und Züge

Ist der Rundentimer an, läuft eine Partie so:

1. **Plätze festlegen:** Am besten schon vor dem Start.
2. **Reihenfolge festlegen:** Nach der Auslosung bestätigt jeder Spieler ab dem Startspieler nacheinander
   auf seinem Handy die Sitzordnung. Meldet jemand „Stimmt nicht“, erscheint in der Konsole ein Hinweis:
   Tisch korrigieren und **Reihenfolge festlegen** erneut klicken. Mit **Bestätigung überspringen** geht
   es ohne Bestätigung weiter.
3. **Spielen:** Wer am Zug ist, beendet seinen Zug auf dem Handy. Dann ist der nächste lebende Spieler
   dran. Dashboard und Handys zeigen, wer am Zug ist, und die Restzeit.

Läuft die Zeit ab, zählt der Timer rot blinkend weiter, der Zug endet nicht automatisch.
In der Konsole gibt es dazu:
- **◀ Zurück** und **Zug beenden ▶:** Züge zurück- und vorschalten
- **Timer neu starten**
- **Reihenfolge neu bestätigen:** mitten in der Partie, danach geht es beim aktuellen Spieler weiter

## Spieler verwalten

Jede Spielerkarte zeigt Avatar mit Verbindungsrahmen (grün: verbunden, rot: getrennt) und:

- Name, Farbe, Avatar und Team ändern
- Lebenspunkte mit −5/−1/+1/+5 oder direkt eintragen
- **Commander ▼:** Commander-Schaden pro Gegner korrigieren
- **Neu verbinden:** siehe unten
- **✕:** Spieler entfernen

## Neu verbinden (Gerätewechsel)

Bricht die Verbindung ab, bleibt der Spieler mit allen Punkten im Spiel, und sein Handy verbindet sich
von selbst wieder. Kommt er mit einem **neuen Gerät** zurück, oder hat er die Browserdaten gelöscht:

1. Beim Spieler auf **Neu verbinden** klicken. Bei getrennten Spielern ist der Knopf gold hervorgehoben.
2. Der Spieler scannt den angezeigten QR-Code und übernimmt seinen Platz mit allen Punkten.

Das bisherige Gerät wird dabei abgemeldet. Der Code gilt einmal und 10 Minuten lang, ein neuer Code macht
den alten ungültig. Ein Serverneustart macht offene Codes ebenfalls ungültig.

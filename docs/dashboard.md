# Dashboard

Das Dashboard ist die große Anzeige für alle am Tisch, gedacht für einen Fernseher oder zweiten Bildschirm.
Adresse: `http://<IP>:3000/dash` (die alte Adresse `/tv` leitet weiter). Unter `/` gibt es das Dashboard
zusätzlich mit dem Knopf **⚙ Spielleiter**.

## Vollbild

**⛶ Vollbild** schaltet die Anzeige bildschirmfüllend. Mauszeiger und Knopf blenden sich nach 3 Sekunden
ohne Bewegung aus. Solange das Dashboard offen ist, bleibt der Bildschirm an (bei manchen Fernsehern
erst nach einem Klick oder Tastendruck auf der Fernbedienung).

## Titelleiste

- **VibeLife** und das gewählte **Format**, z. B. „Commander (EDH)“
- mit Rundentimer: **Runde**, wer am Zug ist, und die Restzeit

## Lobby

Vor dem Start zeigt das Dashboard den QR-Code zum Mitspielen und die Liste der angemeldeten Spieler mit
freien Plätzen (bis 8).

## Spielfeld

Jeder Spieler hat eine Kachel in seiner Farbe mit goldenem Rahmen:

- **Avatar mit Verbindungsrahmen:** grün = Handy verbunden, rot = getrennt
- **Name**, Hinweis **Startspieler** bzw. **▶ Am Zug** mit Restzeit
- **Lebenspunkte** groß in der Mitte
- **Commander-Schaden** pro Gegner am unteren Rand, rot ab 21

Die Kacheln sind so angeordnet, wie die Spieler am Tisch sitzen (siehe
[Tisch & Zugreihenfolge](spielleiter.md#tisch--zugreihenfolge)). Der Spieler am Zug hat einen pulsierenden
Goldrand. Ausgeschiedene Spieler werden grau mit dem Schriftzug **Ausgeschieden**.

Mit **Teams** stehen die Mitglieder eines Teams gemeinsam in einem Rahmen mit Teamnamen. Ein Team, das
komplett raus ist, wird als „raus“ markiert.

## Animationen

Mit **Animationen aktiviert** in der Konsole (Standard: an) zeigt das Dashboard:

- **Blutspritzer**, wenn ein Spieler Leben verliert
- **Aufsteigende grüne Funken**, wenn ein Spieler Leben gewinnt

Damit das Dashboard auch bei vielen schnellen Änderungen flüssig bleibt, sind höchstens 6 Effekte je Art
gleichzeitig zu sehen, höchstens 2 pro Spieler und höchstens einer alle 250 ms pro Spieler. Ältere Effekte
werden dafür entfernt.

## Startspieler und Gewinner

- **Start:** Eine Animation lost den Startspieler aus („Wer beginnt?“ → „Es beginnt:“).
- **Gewinner:** Steht der Gewinner fest, erscheint **Gewonnen** mit Name und Avatar, bei Teams mit allen
  Mitgliedern des Siegerteams.

Geht der Spielleiter zurück in die Lobby, verschwinden Gewinneranzeige und Effekte.

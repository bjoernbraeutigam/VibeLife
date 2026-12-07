# VibeLife – Dokumentation

VibeLife zählt Lebenspunkte und Commander-Schaden für Magic-Partien mit bis zu 8 Spielern. Ein Rechner
im lokalen Netzwerk ist der Server. Die Spieler nutzen ihr Smartphone, ein großer Bildschirm zeigt das
Dashboard, und der Spielleiter steuert alles über die Spielleiter-Konsole.

| Kapitel | Für wen | Inhalt |
|---------|---------|--------|
| [Installation & Betrieb](installation.md) | Gastgeber | Installieren, starten, Admin-PIN, Netzwerk, Einstellungen, Daten, Neustart |
| [Spielleiter-Konsole](spielleiter.md) | Spielleiter | Partie steuern, Formate, Teams, Tisch & Zugreihenfolge, Rundentimer, Spieler verwalten |
| [Smartphone](spieler.md) | Spieler | Anmelden, Lebenspunkte und Commander-Schaden zählen, Zug beenden |
| [Dashboard](dashboard.md) | Gastgeber | Anzeige auf dem Fernseher, Vollbild, Animationen, Teams, Gewinner |
| [Desktop-App](desktop.md) | Gastgeber | Native App für macOS, Windows, Linux: Installation, Tray, Daten, selbst bauen |
| [Entwicklung](entwicklung.md) | Entwickler | Aufbau des Codes, Socket-Events, Spielstand, Design-System, CSS-Build |

## Die vier Ansichten

| Adresse | Ansicht | Gerät |
|---------|---------|-------|
| `http://localhost:3000/admin` | Spielleiter-Konsole | Rechner des Spielleiters (öffnet sich beim Start automatisch) |
| `http://<IP>:3000/dash` | Dashboard, reine Anzeige | Fernseher oder zweiter Bildschirm |
| `http://<IP>:3000/` | Dashboard mit Spielleiter-Zugang (**⚙ Spielleiter**) | wenn alles auf einem Gerät läuft |
| `http://<IP>:3000/play` | Spieleransicht | Smartphones (per QR-Code) |

`<IP>` ist die Adresse des Server-Rechners im WLAN. Der Server zeigt sie beim Start an.

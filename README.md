# Plotfolio

Companion-App für RPG-Foren: Charaktere, Szenen und Postingpartner im Blick.
Läuft als **PWA** (Web-App) auf Android, iOS und am PC. Alle Daten bleiben lokal auf dem Gerät.

## Funktionen (Version 0.1)
- Personen mit eigener Farbe; eine davon bist du („Das bin ich“)
- Foren mit aktueller Ingame-Zeit und Postingfrist
- Charaktere: Spieler, Forum, Ort, Gruppe/Rolle, Status, Avatar-Link, Profil-Link, Notizen
- Szenen mit Postreihenfolge: „Gepostet ✓“ gibt die Reihe an den nächsten Charakter weiter (mit Rückgängig)
- Startseite: Ich bin dran / Warte / Offen, pro Charakter und pro Postingpartner, Fristwarnungen
- Listen filtern, gruppieren und sortieren (Spieler, Forum, Ort, Postingpartner, Status …)
- Eigene Felder für Charaktere und Szenen (Text, Zahl, Datum, Link, Auswahl)
- Export/Import als JSON: komplette Sicherung oder nur Charaktere; Import führt zusammen (neuere Änderung gewinnt)

## Lokal starten
```
python -m http.server 8765 --directory .
```
Dann http://localhost:8765 öffnen.

## Aufbau
Kein Build-Schritt, reines HTML/CSS/JavaScript.
- `index.html`: Grundgerüst
- `js/app.js`: Oberfläche, Formulare, Export/Import
- `js/model.js`: Datenmodell, wer ist dran, Fristen, Zusammenführen
- `js/db.js`: Speichern in IndexedDB
- `sw.js`: Offline-Fähigkeit. **Bei jeder neuen Version `CACHE` in `sw.js` und `VERSION` in `app.js` erhöhen.**
- `tools/make_icons.py`: erzeugt die Icons in `icons/`

# Plotfolio

Companion-App für RPG-Foren: Charaktere, Szenen und Postingpartner im Blick.
Läuft als **PWA** (Web-App) auf Android, iOS und am PC. Alle Daten bleiben lokal auf dem Gerät.

## Neu in Version 0.2
- Avatare an jeder Szene, in Postreihenfolge – wer dran ist, steht vorne (mit Ring)
- Avatar-Bild direkt vom Gerät wählbar (wird auf 192 px verkleinert gespeichert)
- Posts-Bereich: **Entwürfe** (offline schreiben, automatisch gespeichert, Text kopieren),
  **Archiv** (Posts aller Beteiligten, nach Szene/Monat/Charakter), **Leseansicht** pro Szene
- Nach „Gepostet ✓“: Nachfrage, ob der Post archiviert wird (Entwurf übernehmen, Text einfügen oder nur Zeichenzahl)
- **Statistik**: Posts, Zeichen, Ø Zeichen (letzte 10/25/50/100), Verlauf pro Tag/Woche/Monat/Quartal/Jahr,
  pro Charakter, Wochentage, Ø Antwortzeit, Serien, Rekorde
- Einstellungen: Nachfrage an/aus, BBCode-/HTML-Tags beim Zählen ignorieren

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
- `js/model.js`: Datenmodell, wer ist dran, Fristen, Zeichen zählen, Zusammenführen
- `js/stats.js`: Statistik-Berechnungen (Zeiträume, Durchschnitte, Serien)
- `js/db.js`: Speichern in IndexedDB
- `sw.js`: Offline-Fähigkeit. **Bei jeder neuen Version `CACHE` in `sw.js` und `VERSION` in `app.js` erhöhen.**
- `tools/make_icons.py`: erzeugt die Icons in `icons/`

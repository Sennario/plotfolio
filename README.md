# Plotfolio

Companion-App für RPG-Foren: Charaktere, Szenen und Postingpartner im Blick.
Läuft als **PWA** (Web-App) auf Android, iOS und am PC. Alle Daten bleiben lokal auf dem Gerät.

## Neu in Version 0.3
- Zeichen werden standardmäßig **ohne BBCode/HTML** gezählt (bestehende Daten werden einmalig umgestellt)
- Posts werden formatiert angezeigt (BBCode und HTML: fett, kursiv, Farben, Größen, Zitate, Listen, Links, Bilder, Spoiler).
  Der Text wird dabei gereinigt (`js/bbcode.js`): keine Skripte, Event-Handler, iframes oder `javascript:`-Links.
- Editor mit Umschalter **Text / Vorschau**
- Designs: Automatisch, Hell, Dunkel, Mitternacht, Einhornkotze 🦄 – plus frei wählbare Grundfarbe (gilt pro Gerät)
- Neuigkeiten (Changelog) unter Mehr, nach jedem Update einmal automatisch angezeigt (abschaltbar); Versionsnummer unten auf der Startseite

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
- `sw.js`: Offline-Fähigkeit. **Bei jeder neuen Version oben in `js/changelog.js` einen Eintrag ergänzen (daraus kommt die Versionsnummer) und `CACHE` in `sw.js` erhöhen.**
- `tools/make_icons.py`: erzeugt die Icons in `icons/`

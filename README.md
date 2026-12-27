# Plotfolio

Companion-App für RPG-Foren: Charaktere, Szenen und Postingpartner im Blick.
Läuft als **PWA** (Web-App) auf Android, iOS und am PC. Alle Daten bleiben lokal auf dem Gerät.

**👉 App öffnen: https://sennario.github.io/plotfolio/**

## Installieren

Plotfolio kommt nicht aus dem Play Store oder App Store. Du öffnest die Seite oben im Browser und legst sie
auf den Startbildschirm. Danach startet sie wie eine normale App: mit eigenem Symbol, im Vollbild und auch offline.

> ⚠️ Achte darauf, dass du auf **sennario.github.io/plotfolio** bist und nicht auf github.com.
> Sonst installierst du die GitHub-Seite statt Plotfolio.

### Android (Chrome)
1. Den Link oben in **Chrome** öffnen.
2. Oben rechts auf das Menü **⋮** tippen.
3. **„App installieren“** wählen. Bei manchen Handys heißt der Punkt **„Zum Startbildschirm hinzufügen“** und danach **„Installieren“**.
   Nicht „Verknüpfung erstellen“ wählen, denn damit öffnet sich nur ein Browser-Tab.
4. Bestätigen. Plotfolio liegt jetzt bei deinen Apps bzw. auf dem Startbildschirm.

Samsung Internet geht auch: Menü **☰** → **„Seite hinzufügen zu“** → **„Startbildschirm“**.

### iPhone / iPad (Safari)
1. Den Link oben in **Safari** öffnen. Ab iOS 16.4 geht es auch in Chrome oder Edge, in Safari klappt es aber am zuverlässigsten.
2. Unten bzw. oben auf das **Teilen-Symbol** tippen (Quadrat mit Pfeil nach oben ⬆️).
3. Nach unten scrollen und **„Zum Home-Bildschirm“** wählen.
   Fehlt der Punkt, ganz unten auf **„Aktionen bearbeiten …“** tippen und ihn hinzufügen.
4. Oben rechts auf **„Hinzufügen“** tippen.

Kein Apple-Konto und keine Freigabe nötig.

### PC (Chrome oder Edge)
In der Adressleiste rechts auf das Symbol **„App installieren“** klicken (Bildschirm mit Pfeil).

### Updates
Updates kommen automatisch. App öffnen, ganz schließen und wieder öffnen, dann läuft die neue Version.
Unten auf der Startseite steht die Versionsnummer, und nach einem Update erscheinen die Neuigkeiten.

### Wichtig zu deinen Daten
- Alles wird **nur auf deinem Gerät** gespeichert. Es gibt keinen Server und kein Konto.
- **Sichere regelmäßig** unter *Mehr → Sichern, Export & Import*. Wer die App löscht oder die Website-Daten
  im Browser leert, löscht auch die Daten in Plotfolio.
- **iPhone:** Die installierte App und Safari haben **getrennte Speicher**. Nutze also immer die App vom Home-Bildschirm.
  Daten, die du vorher in Safari angelegt hast, bringst du per Export und Import hinüber.
- Zwischen Geräten oder mit Freunden tauschst du Daten per Export-Datei aus (z. B. per Messenger). Beim Import wird
  zusammengeführt, und die jeweils neuere Änderung gewinnt.

## Neu in Version 0.6.5
- Szenen nach kürzester Wartezeit sortieren; „neueste zuerst“ heißt jetzt „zuletzt angelegt“

## Neu in Version 0.6.4
- Tipp auf den Szenentitel öffnet den hinterlegten Thread im Browser; ohne Link öffnet er wie bisher das Bearbeiten

## Neu in Version 0.6.3
- Bei „… hat gepostet“ lässt sich der Tag des Posts angeben (abschaltbar), damit Wartezeit und Frist stimmen

## Neu in Version 0.6.2
- Avatare in der Postreihenfolge wieder in alter Größe neben dem Titel, weiterhin mit Namen darunter

## Neu in Version 0.6.1
- Größere Avatare in der Postreihenfolge mit Vor- oder Nachname darunter (Einstellungen)
- Ziele: Länge pro Post mindestens, höchstens oder zwischen zwei Werten

## Neu in Version 0.6
- Persönliche Ziele (Posts oder Zeichen pro Woche/Monat/Jahr oder einmalig, optional je Charakter, Szene und mit Mindestzeichen) mit Fortschritt auf der Startseite
- Hinweise zu fehlenden Angaben stehen direkt im Formular

## Neu in Version 0.5
- Zeitstrahl: Szenen nach Ingame-Zeit je Forum, mit Hinweis, wenn ein Charakter am selben Ingame-Tag in zwei Szenen ist
- Avatare an den Szenen bleiben in fester Postreihenfolge; wer dran ist, wird größer

## Neu in Version 0.3.3
- Android: Sicherungen werden als .txt geteilt (Chrome teilt keine .json-Dateien); der Import nimmt .txt an

## Neu in Version 0.3.2
- Sichern: Schlägt „Teilen …“ fehl, wird die Datei automatisch heruntergeladen; die Meldung nennt den genauen Fehler

## Neu in Version 0.3.1
- Zählen: Erzähltext in eckigen Klammern („[leise]“) bleibt stehen, nur echter BBCode wird entfernt
- Code in Module aufgeteilt, automatische Tests (`tests/`)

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
Kein Build-Schritt, reines HTML/CSS/JavaScript (ES-Module).
- `index.html`: Grundgerüst
- `js/app.js`: Einstieg – trägt Ansichten und Aktionen ein, startet die App
- `js/core.js`: Zustand, Anzeige-Einstellungen, Hilfsfunktionen, Zeichnen (importiert keine Ansichten)
- `js/views/*.js`: eine Datei pro Bereich (Start, Szenen, Charaktere, Posts, Statistik, Einstellungen, Mehr, Daten, Zeitstrahl, Ziele)
- `js/forms.js`: Dialoge und Formulare
- `js/model.js`: Datenmodell, wer ist dran, Fristen, Zeichen zählen, Zusammenführen
- `js/stats.js`: Statistik-Berechnungen (Zeiträume, Durchschnitte, Serien)
- `js/goals.js`: persönliche Ziele berechnen und beschriften
- `js/bbcode.js`: BBCode/HTML sicher darstellen
- `js/changelog.js`: Neuigkeiten; der oberste Eintrag ist die Versionsnummer
- `js/db.js`: Speichern in IndexedDB
- `sw.js`: Offline-Fähigkeit. **Bei jeder neuen Version oben in `js/changelog.js` einen Eintrag ergänzen und `CACHE` in `sw.js` erhöhen.** Neue JS-Dateien in `ASSETS` eintragen.
- `tools/make_icons.py`: erzeugt die Icons in `icons/`

## Tests
`tests/index.html` im Browser öffnen (lokal: http://localhost:8765/tests/). Geprüft werden Datenmodell,
Zusammenführen, Zählen, Statistik und die Reinigung von Posts. Vor jedem Hochladen laufen lassen.

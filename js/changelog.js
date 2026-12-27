// Changelog: neueste Version zuerst. Der erste Eintrag bestimmt die Versionsnummer der App.
// Bei einem Update: hier oben einen Eintrag ergänzen und in sw.js CACHE hochzählen.

export const CHANGELOG = [
  {
    version: '0.6.5',
    date: '2026-12-27',
    title: 'Szenen sortieren',
    items: [
      'Szenen lassen sich jetzt auch nach „kürzeste Wartezeit“ sortieren. Dann steht oben, wo zuletzt gepostet wurde.',
      '„Neueste zuerst“ heißt bei den Szenen jetzt „zuletzt angelegt“.',
    ],
  },
  {
    version: '0.6.4',
    date: '2026-12-26',
    title: 'Direkt ins Forum',
    items: [
      'Ist bei einer Szene ein Link hinterlegt, öffnet ein Tipp auf den Titel den Thread im Browser. Bearbeiten geht dann über ⋯ → Bearbeiten.',
      'Links funktionieren auch, wenn das https:// am Anfang fehlt.',
    ],
  },
  {
    version: '0.6.3',
    date: '2026-12-25',
    title: 'Wann wurde gepostet?',
    items: [
      'Tippst du z. B. auf „Taren hat gepostet“, fragt Plotfolio jetzt nach dem Tag. Vorausgewählt ist heute. So stimmen Wartezeit und Frist auch, wenn du später nachträgst.',
      'Die Nachfrage lässt sich im Fenster oder unter Mehr → Einstellungen abschalten.',
    ],
  },
  {
    version: '0.6.2',
    date: '2026-12-23',
    title: 'Avatare wieder wie vorher',
    items: [
      'Die Avatare in der Postreihenfolge haben wieder ihre alte Größe und stehen neben dem Titel. Die Namen darunter bleiben.',
    ],
  },
  {
    version: '0.6.1',
    date: '2026-12-23',
    title: 'Größere Avatare & Höchstzeichen',
    items: [
      'Die Avatare in der Postreihenfolge sind größer, und unter jedem steht der Name. Ob Vor- oder Nachname, stellst du unter Mehr → Einstellungen ein.',
      'Ziele: Bei der Länge pro Post kannst du jetzt „mindestens“, „höchstens“ oder „zwischen“ wählen.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-23',
    title: 'Persönliche Ziele',
    items: [
      'Neu: persönliche Ziele (Mehr → Persönliche Ziele), z. B. 5 Posts pro Monat, 3 Posts pro Woche mit einem Charakter oder 2 Posts ab 4.000 Zeichen in einer Szene.',
      'Die Startseite zeigt den Fortschritt und wie viel Zeit noch bleibt.',
      'Ziele gehen pro Woche, Monat oder Jahr oder einmalig mit Start- und Enddatum. Gezählt werden deine Posts im Archiv.',
      'Fehlt in einem Formular eine Angabe, steht der Hinweis jetzt sichtbar im Formular.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-12-20',
    title: 'Zeitstrahl & feste Postreihenfolge',
    items: [
      'Neu: Zeitstrahl (Mehr → Zeitstrahl oder beim Charakter). Er zeigt die Szenen nach Ingame-Zeit, getrennt nach Forum, für alle eigenen Charaktere oder einen einzelnen.',
      'Erkannt werden z. B. „12. März 1890“, „12.03.1890“, „März 1890“, „Ende Mai 1890“, „Herbst 1213“ und „Winter, Jahr 3“. Fehlt das Jahr, gilt das Jahr des Forums.',
      'Ist ein Charakter am selben Ingame-Tag in zwei Szenen, weist der Zeitstrahl darauf hin.',
      'Die Avatare an den Szenen bleiben in ihrer Postreihenfolge stehen. Wer dran ist, wird nur größer angezeigt.',
    ],
  },
  {
    version: '0.3.3',
    date: '2026-12-19',
    title: 'Teilen auf Android',
    items: [
      'Auf Android wird die Sicherung jetzt als .txt-Datei geteilt. Chrome lehnt .json-Dateien beim Teilen ab.',
      'Der Import nimmt deshalb auch .txt-Sicherungen an. Der Inhalt ist derselbe.',
    ],
  },
  {
    version: '0.3.2',
    date: '2026-12-19',
    title: 'Sichern klappt immer',
    items: [
      'Klappt „Teilen …“ beim Sichern nicht (z. B. auf manchen Android-Handys), wird die Datei automatisch heruntergeladen.',
      'Die Meldung nennt dann den genauen Fehler. Bitte schickt ihn weiter, damit sich das Teilen gezielt reparieren lässt.',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-12-19',
    title: 'Aufgeräumt',
    items: [
      'Eckige Klammern im Erzähltext wie „[leise]“ werden jetzt mitgezählt. Nur echter BBCode fällt aus der Zählung.',
      'Unter der Haube: Code aufgeräumt und automatische Tests ergänzt. Sonst ändert sich nichts.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-18',
    title: 'Formatierte Posts & Designs',
    items: [
      'Zeichen werden jetzt standardmäßig ohne BBCode und HTML gezählt. Abschaltbar unter Mehr → Einstellungen.',
      'Posts werden formatiert angezeigt: fett, kursiv, Farben, Größen, Zitate, Listen, Links, Bilder und Spoiler.',
      'Der Editor hat einen Umschalter „Text / Vorschau“.',
      'Neue Designs: Hell, Dunkel, Mitternacht und Einhornkotze 🦄. Dazu eine frei wählbare Grundfarbe.',
      'Neuigkeiten wie diese erscheinen nach jedem Update einmal. Abschaltbar in den Einstellungen.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-18',
    title: 'Posts, Archiv & Statistik',
    items: [
      'Avatare an jeder Szene, in Postreihenfolge. Wer dran ist, steht vorne.',
      'Avatar-Bilder lassen sich direkt vom Handy auswählen.',
      'Neuer Bereich „Posts“: Entwürfe schreiben (auch offline), Archiv und Leseansicht pro Szene.',
      'Nach „Gepostet ✓“ kann der Post gleich archiviert werden: Entwurf übernehmen, Text einfügen oder nur die Zeichenzahl.',
      'Statistik: Posts, Zeichen, Durchschnitte, Verlauf pro Tag bis Jahr, pro Charakter, Wochentage, Antwortzeit und Rekorde.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-18',
    title: 'Erste Version',
    items: [
      'Personen mit eigener Farbe, Foren mit Ingame-Zeit und Postingfrist.',
      'Charaktere und Szenen mit Postreihenfolge: „Gepostet ✓“ gibt die Reihe weiter.',
      'Startseite mit „Ich bin dran“, Fristwarnungen und Übersicht pro Charakter und Partner.',
      'Filtern, gruppieren und sortieren, eigene Felder, Export und Import.',
    ],
  },
];

export const VERSION = CHANGELOG[0].version;

/** Vergleicht Versionsnummern wie "0.10.2" > "0.9.0". */
export function compareVersions(a, b) {
  const pa = String(a || '0').split('.').map(Number);
  const pb = String(b || '0').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Alle Einträge, die neuer sind als die zuletzt gesehene Version. */
export function entriesSince(lastSeen) {
  return CHANGELOG.filter((e) => compareVersions(e.version, lastSeen) > 0);
}

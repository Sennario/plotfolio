// Automatische Tests für die Logik (ohne Oberfläche). Aufruf: /tests/ im Browser öffnen.
// Kleines eigenes Testgerüst, damit kein Node.js und keine Bibliothek nötig ist.
import * as M from '../js/model.js';
import * as ST from '../js/stats.js';
import * as G from '../js/goals.js';
import { renderPost } from '../js/bbcode.js';

const groups = [];
let current = null;
const group = (name, fn) => { current = { name, tests: [] }; groups.push(current); fn(); };
const test = (name, fn) => current.tests.push({ name, fn });

class Fail extends Error {}
const show = (v) => JSON.stringify(v);
function eq(actual, expected, msg = '') {
  if (show(actual) !== show(expected)) throw new Fail(`${msg}\n  erwartet: ${show(expected)}\n  erhalten: ${show(actual)}`);
}
function ok(cond, msg = 'Bedingung nicht erfüllt') { if (!cond) throw new Fail(msg); }

// ---------- Testdaten ----------
const iso = (daysAgo) => new Date(Date.now() - daysAgo * 864e5).toISOString();
const T1 = '2026-01-01T10:00:00.000Z', T2 = '2026-02-01T10:00:00.000Z', T3 = '2026-03-01T10:00:00.000Z';

/** Kleiner Datenstand: ich (Anna) + Partner (Ben), je ein Charakter, eine Szene. */
function fixture() {
  const S = M.emptyState();
  S.people.push({ id: 'me', name: 'Anna', isMe: true, createdAt: T1, updatedAt: T1 });
  S.people.push({ id: 'ben', name: 'Ben', createdAt: T1, updatedAt: T1 });
  S.forums.push({ id: 'f1', name: 'Nebelstadt', deadlineDays: 7, createdAt: T1, updatedAt: T1 });
  S.characters.push({ id: 'c1', name: 'Ilsa', playerId: 'me', forumId: 'f1', createdAt: T1, updatedAt: T1 });
  S.characters.push({ id: 'c2', name: 'Corvin', playerId: 'ben', forumId: 'f1', createdAt: T1, updatedAt: T1 });
  S.scenes.push({ id: 's1', title: 'Kai', forumId: 'f1', participants: ['c1', 'c2'], turnId: 'c1', status: 'open', lastPostAt: iso(2), createdAt: T1, updatedAt: T1 });
  return S;
}

// ---------- Datenmodell ----------
group('Datenmodell', () => {
  test('normalize: leere Eingabe ergibt leeren Zustand', () => {
    const s = M.normalize(null);
    eq(s.schema, M.SCHEMA);
    for (const c of M.COLLECTIONS) eq(s[c], []);
    eq(s.settings.ignoreTags, true);
  });
  test('normalize: Einträge ohne ID fliegen raus, Teilnehmer werden ergänzt', () => {
    const s = M.normalize({ schema: 3, people: [{ name: 'ohne id' }, { id: 'p' }], scenes: [{ id: 's' }] });
    eq(s.people.length, 1);
    eq(s.scenes[0].participants, []);
  });
  test('normalize: alte Daten (Schema < 3) zählen künftig ohne Tags', () => {
    eq(M.normalize({ schema: 2, settings: { ignoreTags: false } }).settings.ignoreTags, true);
  });
  test('normalize: bewusste Wahl in Schema 3 bleibt erhalten', () => {
    eq(M.normalize({ schema: 3, settings: { ignoreTags: false } }).settings.ignoreTags, false);
  });
  test('upsert legt an und aktualisiert', () => {
    const S = M.emptyState();
    const a = M.upsert(S, 'people', { name: 'X' });
    ok(a.id && a.createdAt && a.updatedAt, 'id/createdAt/updatedAt fehlen');
    M.upsert(S, 'people', { id: a.id, color: '#fff' });
    eq(S.people.length, 1);
    eq([S.people[0].name, S.people[0].color], ['X', '#fff']);
  });
  test('remove hinterlässt einen Grabstein ohne Inhalt', () => {
    const S = fixture();
    M.remove(S, 'characters', 'c1');
    const c = S.characters.find((x) => x.id === 'c1');
    eq(Object.keys(c).sort(), ['createdAt', 'deletedAt', 'id', 'updatedAt']);
    eq(M.live(S.characters).map((x) => x.id), ['c2']);
  });
  test('daysSince zählt Kalendertage', () => {
    eq(M.daysSince(new Date().toISOString()), 0);
    eq(M.daysSince(iso(3)), 3);
    eq(M.daysSince(null), null);
  });
});

// ---------- Szenen ----------
group('Szenen: wer ist dran', () => {
  test('ich bin dran / warte / erledigt', () => {
    const S = fixture(); const L = M.index(S); const sc = S.scenes[0];
    eq(M.sceneInfo(sc, L).state, 'mine');
    sc.turnId = 'c2'; eq(M.sceneInfo(sc, L).state, 'waiting');
    sc.status = 'done'; eq(M.sceneInfo(sc, L).state, 'done');
  });
  test('Fristen: bald fällig und überfällig', () => {
    const S = fixture(); const L = M.index(S); const sc = S.scenes[0];
    sc.lastPostAt = iso(2); eq(M.sceneInfo(sc, L).urgency, null);
    sc.lastPostAt = iso(5); eq(M.sceneInfo(sc, L).urgency, 'soon');
    sc.lastPostAt = iso(8); eq(M.sceneInfo(sc, L).urgency, 'over');
  });
  test('advance gibt die Reihe weiter und beginnt wieder vorne', () => {
    const S = fixture(); const L = M.index(S); const sc = S.scenes[0];
    M.advance(sc, L); eq(sc.turnId, 'c2');
    M.advance(sc, L); eq(sc.turnId, 'c1');
    eq(M.daysSince(sc.lastPostAt), 0);
  });
  test('advance übernimmt ein angegebenes Datum für Wartezeit und Frist', () => {
    const S = fixture(); const L = M.index(S); const sc = S.scenes[0];
    sc.turnId = 'c2';
    M.advance(sc, L, iso(6));
    const I = M.sceneInfo(sc, L);
    eq([sc.turnId, I.state, I.days, I.urgency], ['c1', 'mine', 6, 'soon']);
  });
  test('Datumsabfrage ist auch bei älteren Daten eingeschaltet, Abschalten bleibt erhalten', () => {
    eq(M.normalize({ schema: 3, settings: {} }).settings.askTurnDate, true);
    eq(M.normalize({ schema: 3, settings: { askTurnDate: false } }).settings.askTurnDate, false);
  });
  test('Partner sind die Spieler der fremden Charaktere', () => {
    const S = fixture(); const L = M.index(S);
    eq(M.sceneInfo(S.scenes[0], L).partners.map((p) => p.id), ['ben']);
  });
  test('gelöschte Teilnehmer werden übersprungen', () => {
    const S = fixture(); M.remove(S, 'characters', 'c2');
    eq(M.sceneInfo(S.scenes[0], M.index(S)).parts.map((c) => c.id), ['c1']);
  });
});

// ---------- Zählen ----------
group('Zeichen zählen', () => {
  test('BBCode und HTML werden auf Wunsch ignoriert', () => {
    eq(M.countText('[i]Warum ausgerechnet heute?[/i]', true).chars, 25);
    eq(M.countText('[i]Warum ausgerechnet heute?[/i]', false).chars, 32);
    eq(M.countText('<b>Hallo</b> [color=#f00]Welt[/color]', true).chars, 10);
  });
  test('Wörter, Leerzeichen und Umlaute', () => {
    eq(M.countText('  Grüße aus  dem Nebel ', false), { chars: 23, words: 4 });
    eq(M.countText('', true), { chars: 0, words: 0 });
  });
  test('Emoji zählt als ein Zeichen', () => eq(M.countText('🦄', false).chars, 1));
  test('Eckige Klammern im Erzähltext bleiben stehen', () => {
    eq(M.stripTags('Sie flüsterte [leise] etwas'), 'Sie flüsterte [leise] etwas');
    eq(M.stripTags('[Rückblende] Damals … [b]fett[/b]'), '[Rückblende] Damals … fett');
  });
  test('Spitze Klammern im Text bleiben stehen', () => {
    eq(M.stripTags('3 < 5 und 7 > 2, <i>kursiv</i>'), '3 < 5 und 7 > 2, kursiv');
  });
  test('Tags mit Wert, Listen und Linien werden entfernt', () => {
    eq(M.stripTags('[color=#f00]rot[/color][list][*]a[*]b[/list][hr][quote="Ben"]x[/quote]'), 'rotabx');
  });
  test('Text vor Handeingabe, sonst Handeingabe', () => {
    const S = M.emptyState();
    eq(M.postCount({ text: 'abc', manualChars: 999 }, S).chars, 3);
    eq(M.postCount({ text: '  ', manualChars: '1200' }, S), { chars: 1200, words: null });
  });
});

// ---------- Zusammenführen ----------
group('Zusammenführen (Import/Sync)', () => {
  test('neue Einträge kommen dazu', () => {
    const S = fixture(); const inc = M.emptyState();
    inc.characters.push({ id: 'c9', name: 'Neu', playerId: 'ben', createdAt: T2, updatedAt: T2 });
    eq(M.mergeInto(S, inc), { added: 1, updated: 0 });
    ok(S.characters.some((c) => c.id === 'c9'));
  });
  test('neuere Änderung gewinnt', () => {
    const S = fixture(); const inc = M.emptyState();
    inc.characters.push({ id: 'c2', name: 'Corvin Hale', playerId: 'ben', createdAt: T1, updatedAt: T2 });
    eq(M.mergeInto(S, inc).updated, 1);
    eq(S.characters.find((c) => c.id === 'c2').name, 'Corvin Hale');
  });
  test('ältere Änderung wird ignoriert', () => {
    const S = fixture(); S.characters[1].name = 'Lokal neu'; S.characters[1].updatedAt = T3;
    const inc = M.emptyState();
    inc.characters.push({ id: 'c2', name: 'Alt', createdAt: T1, updatedAt: T2 });
    eq(M.mergeInto(S, inc).updated, 0);
    eq(S.characters[1].name, 'Lokal neu');
  });
  test('Felder, die in der neueren Fassung fehlen, verschwinden', () => {
    const S = fixture(); S.characters[1].notes = 'alt';
    const inc = M.emptyState();
    inc.characters.push({ id: 'c2', name: 'Corvin', createdAt: T1, updatedAt: T2 });
    M.mergeInto(S, inc);
    eq(S.characters[1].notes, undefined);
  });
  test('Löschung (Grabstein) wird übernommen', () => {
    const S = fixture(); const other = fixture();
    M.remove(other, 'characters', 'c2');
    M.mergeInto(S, other);
    eq(M.live(S.characters).map((c) => c.id), ['c1']);
  });
  test('spätere lokale Änderung schlägt ältere Löschung', () => {
    const S = fixture(); const inc = M.emptyState();
    inc.characters.push({ id: 'c2', createdAt: T1, updatedAt: T2, deletedAt: T2 });
    S.characters[1].updatedAt = T3;
    M.mergeInto(S, inc);
    eq(M.live(S.characters).length, 2);
  });
  test('Grabstein für Unbekanntes zählt nicht als „neu“', () => {
    const S = fixture(); const inc = M.emptyState();
    inc.posts.push({ id: 'pX', createdAt: T1, updatedAt: T2, deletedAt: T2 });
    eq(M.mergeInto(S, inc).added, 0);
  });
  test('„Das bin ich“ wird aus fremden Dateien nicht übernommen', () => {
    const S = fixture(); const inc = M.emptyState();
    inc.people.push({ id: 'ben2', name: 'Ben (bei ihm: ich)', isMe: true, createdAt: T2, updatedAt: T2 });
    inc.people.push({ id: 'me', name: 'Anna', isMe: false, createdAt: T1, updatedAt: T3 });
    M.mergeInto(S, inc);
    eq(S.people.find((p) => p.id === 'ben2').isMe, false);
    eq(S.people.find((p) => p.id === 'me').isMe, true, 'lokales isMe muss bleiben');
    eq(M.index(S).me.id, 'me');
  });
  test('Wiederherstellen in leere App übernimmt „Das bin ich“ (keepMe)', () => {
    const S = M.emptyState();
    M.mergeInto(S, fixture(), { keepMe: true });
    eq(M.index(S).me?.id, 'me');
  });
  test('erneuter Import derselben Datei ändert nichts', () => {
    const S = fixture(); const inc = structuredClone(S);
    inc.characters.push({ id: 'c9', name: 'Neu', createdAt: T2, updatedAt: T2 });
    M.mergeInto(S, inc);
    const before = JSON.stringify(S);
    eq(M.mergeInto(S, inc), { added: 0, updated: 0 });
    eq(JSON.stringify(S), before);
  });
  test('Ergebnis hängt nicht an der Eingabe (Kopie statt Verweis)', () => {
    const S = fixture(); const inc = M.emptyState();
    inc.characters.push({ id: 'c9', name: 'Neu', createdAt: T2, updatedAt: T2 });
    M.mergeInto(S, inc);
    inc.characters[0].name = 'nachträglich geändert';
    eq(S.characters.find((c) => c.id === 'c9').name, 'Neu');
  });
  test('eigene Felder werden ergänzt, nicht verdoppelt', () => {
    const S = fixture(); S.settings.fields.characters.push({ id: 'fa', name: 'Alter', type: 'number' });
    const inc = M.emptyState();
    inc.settings.fields.characters.push({ id: 'fa', name: 'Alter', type: 'number' }, { id: 'fb', name: 'Haus', type: 'text' });
    M.mergeInto(S, inc);
    eq(S.settings.fields.characters.map((f) => f.id), ['fa', 'fb']);
  });
  test('zwei Geräte laufen auseinander und wieder zusammen', () => {
    const A = fixture(); const B = structuredClone(A);
    const later = (o) => { o.updatedAt = new Date(Date.parse(o.updatedAt) + 1000).toISOString(); };
    A.characters[0].name = 'Ilsa (A)'; later(A.characters[0]);
    B.scenes[0].title = 'Kai (B)'; later(B.scenes[0]);
    B.posts.push({ id: 'p1', sceneId: 's1', characterId: 'c1', status: 'posted', text: 'x', createdAt: T3, updatedAt: T3 });
    M.mergeInto(A, B); M.mergeInto(B, A);
    eq(JSON.stringify(A), JSON.stringify(B), 'beide Stände müssen gleich sein');
    eq([A.characters[0].name, A.scenes[0].title, A.posts.length], ['Ilsa (A)', 'Kai (B)', 1]);
  });
});

// ---------- Export / Import ----------
group('Export und Import', () => {
  test('Komplettsicherung lässt sich wieder einlesen', () => {
    const S = fixture(); const L = M.index(S);
    const back = M.parseImport(JSON.parse(JSON.stringify(M.buildExport(S, L, 'all'))));
    eq(back.kind, 'full');
    eq(back.data.characters.length, 2);
    eq(back.data.people.find((p) => p.id === 'me').isMe, true);
  });
  test('„Meine Charaktere“ enthält weder isMe noch Szenen oder Posts', () => {
    const S = fixture(); S.posts.push({ id: 'p1', sceneId: 's1', createdAt: T1, updatedAt: T1 });
    const ex = M.buildExport(S, M.index(S), 'chars-mine');
    eq(ex.kind, 'characters');
    eq(ex.data.characters.map((c) => c.id), ['c1']);
    eq(ex.data.people.map((p) => p.id), ['me']);
    ok(!('isMe' in ex.data.people[0]), 'isMe darf nicht exportiert werden');
    eq([ex.data.scenes.length, ex.data.posts.length], [0, 0]);
  });
  test('ungültige Dateien werden abgelehnt', () => {
    eq(M.parseImport(null), null);
    eq(M.parseImport({ foo: 1 }), null);
    eq(M.parseImport({ app: 'anders' }), null);
  });
  test('Datei ohne Kopf (nur Listen) wird akzeptiert', () => {
    eq(M.parseImport({ people: [{ id: 'x', name: 'X' }] }).data.people.length, 1);
  });
});

// ---------- Statistik ----------
group('Statistik', () => {
  const item = (daysAgo, chars, extra = {}) => ({ p: { ...extra }, date: new Date(Date.now() - daysAgo * 864e5), chars, words: chars ? Math.round(chars / 6) : 0 });
  test('niceMax rundet auf glatte Werte', () => {
    eq([0, 1, 3, 7, 12, 99, 101, 4500].map(ST.niceMax), [1, 1, 5, 10, 20, 100, 200, 5000]);
  });
  test('Verlauf: Anzahl Zeiträume und Zuordnung', () => {
    const items = [item(40, 100), item(1, 200), item(0, 300)];
    const days = ST.timeline(items, 'day');
    eq(days.length, 30);
    eq(days.at(-1).posts, 1);
    eq(days.reduce((a, b) => a + b.posts, 0), 2, 'der Post vor 40 Tagen liegt außerhalb');
    eq(ST.timeline(items, 'month').length, 12);
  });
  test('Zusammenfassung: Summen, Durchschnitt, Ohne-Zeichen-Posts', () => {
    const s = ST.summary([item(5, 1000), item(3, 0), item(1, 2000, { responseDays: 2 }), item(0, 3000, { responseDays: 4 })]);
    eq([s.posts, s.chars, s.withChars, s.avg, s.avgResponse], [4, 6000, 3, 2000, 3]);
    eq([s.longest.chars, s.shortest.chars], [3000, 1000]);
  });
  test('Serien: aufeinanderfolgende Tage', () => {
    const s = ST.summary([item(10, 1), item(2, 1), item(1, 1), item(1, 1), item(0, 1)]);
    eq([s.bestStreak, s.currentStreak], [3, 3]);
  });
  test('letzte N: nur über Posts mit Zeichen', () => {
    const items = Array.from({ length: 12 }, (_, i) => item(12 - i, (i + 1) * 100));
    const s = ST.summary(items);
    eq(s.lastN.find((x) => x.k === 10), { k: 10, n: 10, avg: 750 });
  });
});

// ---------- Darstellung von Posts ----------
group('Posts formatiert anzeigen (Sicherheit)', () => {
  test('BBCode wird umgesetzt', () => {
    eq(renderPost('[i]Warum ausgerechnet heute?[/i]'), '<i>Warum ausgerechnet heute?</i>');
    eq(renderPost('[b]fett [i]und kursiv[/i][/b]'), '<b>fett <i>und kursiv</i></b>');
  });
  test('Skripte und Event-Handler werden entfernt', () => {
    const out = renderPost('<img src=x onerror="alert(1)"><script>alert(2)</script><b onclick="x()">ok</b>');
    ok(!/script|onerror|onclick|alert/i.test(out), out);
    ok(out.includes('<b>ok</b>'), out);
  });
  test('javascript:-Links und CSS-url() werden entfernt', () => {
    const out = renderPost('[url=javascript:alert(1)]a[/url]<a href="JaVaScRiPt:x">b</a><span style="background:url(x);color:red">c</span>');
    ok(!/javascript|url\(/i.test(out), out);
    ok(out.includes('color:red'), out);
  });
  test('iframes, Formulare und Stylesheets fliegen raus', () => {
    const out = renderPost('<iframe src="https://x"></iframe><form><input></form><style>body{}</style>Text');
    eq(out, 'Text');
  });
  test('Inhalt von [code] bleibt Text', () => {
    eq(renderPost('[code][b]x[/b][/code]'), '<code>[b]x[/b]</code>');
  });
  test('Links öffnen sicher in neuem Tab', () => {
    ok(renderPost('[url=https://example.org]x[/url]').includes('rel="noopener noreferrer"'));
  });
});

group('Zeitstrahl', () => {
  const k = (t, fy) => M.ingameKey(t, fy);
  test('Tag, Monat und Jahr in verschiedenen Schreibweisen', () => {
    eq(k('12. März 1890'), { key: 18900312, prec: 'day', year: 1890 });
    eq(k('12.03.1890').key, 18900312);
    eq(k('3. Mrz 1890').key, 18900303);
    eq(k('März 1890'), { key: 18900300, prec: 'month', year: 1890 });
    eq(k('1890'), { key: 18900000, prec: 'year', year: 1890 });
  });
  test('Jahreszeiten, Monatsteile und eigene Kalender', () => {
    eq(k('Herbst 1213').key, 12131000);
    eq(k('Ende Mai 1890').key, 18900525);
    eq(k('Winter, Jahr 3').key, 31200);
    eq(k('44 v. Chr.').year, -44);
  });
  test('ohne Jahr gilt das Jahr des Forums, ohne beides kein Datum', () => {
    eq(k('12. März', 1890).key, 18900312);
    eq(k('12. März'), null);
    eq(k('irgendwann nachts'), null);
    eq(k(''), null);
  });
  test('sortiert nach Ingame-Zeit und erkennt Überschneidungen', () => {
    const forum = { id: 'f', name: 'Nebel', ingameDate: 'März 1890' };
    const L = { forums: new Map([['f', forum]]) };
    const sc = (id, ingameDate, participants) => ({ id, ingameDate, participants, forumId: 'f', createdAt: id });
    const [g] = M.timeline([sc('a', '20. März', ['c1']), sc('b', '2. März 1890', ['c1']), sc('c', '20.03.1890', ['c1', 'c2']), sc('d', 'irgendwann', ['c2'])], L);
    eq(g.dated.map((x) => x.sc.id), ['b', 'a', 'c']);
    eq(g.undated.map((x) => x.sc.id), ['d']);
    eq(g.dated[1].clashes.map((x) => x.scene.id), ['c']);
    eq(g.dated[0].clashes.length, 0);
  });
});

group('Ziele', () => {
  const today = new Date(2026, 11, 23, 15); // Mittwoch
  const at = (m, d, hh = 12) => new Date(2026, m - 1, d, hh).toISOString();
  const setup = () => {
    const S = fixture();
    const post = (id, writtenAt, manualChars, extra = {}) => S.posts.push({ id, status: 'posted', characterId: 'c1', sceneId: 's1', text: '', manualChars, writtenAt, createdAt: T1, updatedAt: T1, ...extra });
    post('nov', at(11, 30, 23), 5000);
    post('dez1', at(12, 1, 0), 4000);
    post('so', at(12, 20, 23), 1000);
    post('mo', at(12, 21, 0), 3999);
    post('mi', at(12, 23), 6000, { sceneId: 's2' });
    post('entwurf', at(12, 22), 9000, { status: 'draft' });
    post('partner', at(12, 22), 9000, { characterId: 'c2' });
    post('weg', at(12, 22), 9000, { deletedAt: T2 });
    return { S, L: M.index(S) };
  };
  const run = (g) => { const { S, L } = setup(); return G.goalProgress(g, S, L, today); };
  test('Posts pro Monat: nur eigene, archivierte Posts ab dem Ersten', () => {
    const P = run({ unit: 'posts', target: 5, period: 'month' });
    eq([P.value, P.percent, P.state, P.daysLeft], [4, 80, 'open', 9]);
  });
  test('Posts pro Woche beginnen am Montag', () => {
    const P = run({ unit: 'posts', target: 2, period: 'week', characterId: 'c1' });
    eq([P.value, P.state, P.daysLeft], [2, 'done', 5]);
  });
  test('Mindestzeichen, Szene und Startdatum', () => {
    const g = { unit: 'posts', target: 2, minChars: 4000, period: 'once', sceneId: 's1', startAt: at(11, 1) };
    eq([run(g).value, run(g).state, run(g).daysLeft], [2, 'done', null]);
    eq(run({ ...g, startAt: at(12, 1) }).value, 1);
  });
  test('Höchstzeichen und Spanne schließen die Grenzen ein', () => {
    const g = { unit: 'posts', target: 9, period: 'month' };
    eq(run({ ...g, maxChars: 3999 }).value, 2);
    eq(run({ ...g, minChars: 3999, maxChars: 4000 }).value, 2);
    eq(run({ ...g, unit: 'chars', maxChars: 1 }).value, 14999);
  });
  test('Höchstzeichen: Posts ohne bekannte Länge zählen nicht', () => {
    const { S, L } = setup();
    S.posts.push({ id: 'leer', status: 'posted', characterId: 'c1', sceneId: 's1', text: '', writtenAt: at(12, 22) });
    eq(G.goalProgress({ unit: 'posts', target: 9, period: 'month', maxChars: 3999 }, S, L, today).value, 2);
  });
  test('Zeichenziel zählt Zeichen, über 100 % wird gekappt', () => {
    const P = run({ unit: 'chars', target: 9000, period: 'week' });
    eq([P.value, P.percent, P.state], [9999, 100, 'done']);
  });
  test('Enddatum zählt noch mit, danach ist das Ziel abgelaufen', () => {
    const g = { unit: 'posts', target: 99, period: 'once', startAt: at(12, 1) };
    eq([run({ ...g, endAt: at(12, 23) }).state, run({ ...g, endAt: at(12, 23) }).daysLeft], ['open', 1]);
    eq(run({ ...g, endAt: at(12, 22) }).state, 'expired');
    eq(run({ ...g, startAt: at(12, 24) }).state, 'future');
  });
  test('Einmalige Ziele verlassen die Startseite nach einer Woche', () => {
    const on = (g) => G.goalOnStart(g, run(g), today);
    const g = { unit: 'posts', target: 1, period: 'once', startAt: at(12, 1) };
    eq(on(g), false);
    eq(on({ ...g, startAt: at(12, 20) }), true);
    eq(on({ unit: 'posts', target: 1, period: 'month' }), true);
  });
  test('Beschreibung', () => {
    const { S, L } = setup();
    eq(G.goalText({ unit: 'posts', target: 3, period: 'week', characterId: 'c1' }, S, L), '3 Posts pro Woche mit Ilsa');
    eq(G.goalText({ unit: 'posts', target: 2, minChars: 4000, period: 'once', sceneId: 's1' }, S, L), '2 Posts ab 4.000 Zeichen in „Kai“');
    eq(G.goalText({ unit: 'posts', target: 2, maxChars: 1500, period: 'month' }, S, L), '2 Posts bis 1.500 Zeichen pro Monat');
    eq(G.goalText({ unit: 'posts', target: 1, minChars: 500, maxChars: 1500, period: 'once' }, S, L), '1 Post mit 500 bis 1.500 Zeichen');
  });
  test('Ziele stehen in der Sicherung, aber nicht in weitergegebenen Charakteren', () => {
    const { S, L } = setup();
    M.upsert(S, 'goals', { id: 'g', unit: 'posts', target: 5, period: 'month' });
    eq(M.parseImport(M.buildExport(S, L, 'all')).data.goals.length, 1);
    eq(M.buildExport(S, L, 'chars-all').data.goals, []);
    eq(M.normalize({ schema: 3, people: [] }).goals, []);
  });
});

group('Kurze Namen', () => {
  test('Vor- und Nachname', () => {
    const both = (n) => [M.shortName(n, 'first'), M.shortName(n, 'last')];
    eq(both('Ilsa Brandt'), ['Ilsa', 'Brandt']);
    eq(both('Sera vom Hof'), ['Sera', 'vom Hof']);
    eq(both('Mia Jo van der Berg'), ['Mia', 'van der Berg']);
    eq(both('Sara Lena Mancini'), ['Sara', 'Mancini']);
    eq(both('Dr. Anna Kern'), ['Anna', 'Kern']);
    eq(both('Taren'), ['Taren', 'Taren']);
    eq(both(''), ['?', '?']);
  });
  test('gleiche Namen in einer Szene werden ausgeschrieben', () => {
    const cs = [{ name: 'Nora Shaw' }, { name: 'Caleb Shaw' }, { name: 'Taren' }];
    eq(M.castNames(cs, 'last'), ['Nora Shaw', 'Caleb Shaw', 'Taren']);
    eq(M.castNames(cs, 'first'), ['Nora', 'Caleb', 'Taren']);
  });
});

// ---------- Ausführen ----------
let pass = 0, fail = 0;
const out = document.getElementById('out');
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
for (const g of groups) {
  let html = `<h2>${esc(g.name)}</h2><ul>`;
  for (const t of g.tests) {
    try { await t.fn(); pass++; html += `<li>✓ ${esc(t.name)}</li>`; }
    catch (e) { fail++; html += `<li class="fail">✗ ${esc(t.name)}</li><pre>${esc(e instanceof Fail ? e.message : e.stack || e)}</pre>`; }
  }
  out.insertAdjacentHTML('beforeend', html + '</ul>');
}
const sum = document.getElementById('sum');
sum.textContent = fail ? `${fail} von ${pass + fail} Tests fehlgeschlagen` : `Alle ${pass} Tests bestanden`;
sum.className = fail ? 'fail' : 'ok';
document.title = `${fail ? '✗' : '✓'} ${pass}/${pass + fail} – Plotfolio-Tests`;
window.testResult = { pass, fail };

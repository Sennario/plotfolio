// Datenmodell, Hilfsfunktionen und abgeleitete Werte (wer ist dran, Fristen, Zusammenführen).
//
// Jeder Eintrag hat: id, createdAt, updatedAt und ggf. deletedAt (gelöschte Einträge bleiben
// als "Grabstein" erhalten, damit das Zusammenführen von Importen Löschungen kennt).
// Eigene Felder stehen in eintrag.extra[feldId].

export const SCHEMA = 3;
export const COLLECTIONS = ['people', 'forums', 'characters', 'scenes', 'posts', 'goals'];
// Post: { sceneId, characterId, writtenAt, text, manualChars, status: 'draft'|'posted', responseDays }
// Ziel: siehe goals.js

export const CHAR_STATUS = { active: 'Aktiv', paused: 'Pausiert', inactive: 'Inaktiv' };
export const SCENE_STATE = { mine: 'Ich bin dran', waiting: 'Warte', done: 'Erledigt' };
export const FIELD_TYPES = { text: 'Text', textarea: 'Langer Text', number: 'Zahl', date: 'Datum', url: 'Link', select: 'Auswahl' };
export const PALETTE = ['#8b6cff', '#e5484d', '#f5a524', '#30a46c', '#0091ff', '#d6409f', '#12a594', '#ff8b3e', '#7c66dc', '#978365'];

export function emptyState() {
  return { schema: SCHEMA, people: [], forums: [], characters: [], scenes: [], posts: [], goals: [], settings: { fields: { characters: [], scenes: [] }, askOnPost: true, askTurnDate: true, ignoreTags: true } };
}

/** Bringt geladene/importierte Daten in die aktuelle Form (auch für spätere Schema-Änderungen). */
export function normalize(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;
  for (const c of COLLECTIONS) s[c] = Array.isArray(raw[c]) ? raw[c].filter((x) => x && x.id) : [];
  const f = raw.settings?.fields || {};
  s.settings = { ...s.settings, ...(raw.settings || {}), fields: { characters: f.characters || [], scenes: f.scenes || [] } };
  for (const sc of s.scenes) if (!Array.isArray(sc.participants)) sc.participants = [];
  // Ab Schema 3 wird standardmäßig ohne BBCode/HTML gezählt (Wunsch der Nutzer) – ältere Daten einmalig umstellen
  if ((Number(raw.schema) || 1) < 3) s.settings.ignoreTags = true;
  s.schema = SCHEMA;
  return s;
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
export const now = () => new Date().toISOString();
export const live = (list) => list.filter((x) => !x.deletedAt);

export function upsert(S, coll, data) {
  const t = now();
  let obj = data.id && S[coll].find((x) => x.id === data.id);
  if (obj) Object.assign(obj, data, { updatedAt: t });
  else {
    obj = { ...data, id: data.id || uid(), createdAt: t, updatedAt: t };
    S[coll].push(obj);
  }
  return obj;
}

export function remove(S, coll, id) {
  const o = S[coll].find((x) => x.id === id);
  if (!o) return;
  for (const k of Object.keys(o)) if (k !== 'id' && k !== 'createdAt') delete o[k];
  o.deletedAt = o.updatedAt = now();
}

/** Nachschlagetabellen für eine Darstellung. */
export function index(S) {
  const people = new Map(live(S.people).map((p) => [p.id, p]));
  const forums = new Map(live(S.forums).map((f) => [f.id, f]));
  const chars = new Map(live(S.characters).map((c) => [c.id, c]));
  const player = (c) => (c ? people.get(c.playerId) : undefined);
  const isMineChar = (c) => !!player(c)?.isMe;
  const me = [...people.values()].find((p) => p.isMe);
  const scenePosts = new Map();
  for (const p of live(S.posts || [])) if (p.status === 'posted' && p.sceneId) scenePosts.set(p.sceneId, (scenePosts.get(p.sceneId) || 0) + 1);
  return { people, forums, chars, player, isMineChar, me, scenePosts };
}

/** Ganze Kalendertage zwischen einem ISO-Datum und heute. */
export function daysSince(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const n = new Date();
  const b = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((b - a) / 864e5);
}

/** Abgeleiteter Zustand einer Szene. */
export function sceneInfo(sc, L) {
  const parts = (sc.participants || []).map((id) => L.chars.get(id)).filter(Boolean);
  let idx = parts.findIndex((c) => c.id === sc.turnId);
  if (idx < 0) idx = 0;
  const current = parts[idx] || null;
  let state;
  if (sc.status === 'done') state = 'done';
  else if (current && L.isMineChar(current)) state = 'mine';
  else state = 'waiting';
  const days = daysSince(sc.lastPostAt);
  const forum = L.forums.get(sc.forumId);
  const deadline = Number(forum?.deadlineDays) || null;
  let urgency = null;
  if (state === 'mine' && deadline && days != null) {
    if (days >= deadline) urgency = 'over';
    else if (deadline - days <= 3) urgency = 'soon';
  }
  const mine = parts.filter((c) => L.isMineChar(c));
  const partnerIds = [...new Set(parts.filter((c) => !L.isMineChar(c)).map((c) => c.playerId))];
  const partners = partnerIds.map((id) => L.people.get(id)).filter(Boolean);
  return { parts, idx, current, state, days, forum, deadline, urgency, mine, partners };
}

// ---------- Kurze Namen (unter den Avataren) ----------

/** Vor- oder Nachname: „Sera vom Hof“ → „Sera“ bzw. „vom Hof“. Ein einzelner Name bleibt, wie er ist. */
export function shortName(name, mode = 'first') {
  let w = String(name || '').trim().split(/\s+/).filter(Boolean);
  while (w.length > 1 && /^.{2,}\.$/.test(w[0])) w = w.slice(1); // Titel wie „Dr.“
  if (w.length < 2) return w[0] || '?';
  if (mode !== 'last') return w[0];
  let i = w.length - 1;
  while (i > 1 && /^\p{Ll}/u.test(w[i - 1])) i--; // „vom“, „van der“ gehören zum Nachnamen
  return w.slice(i).join(' ');
}

/** Kurze Namen für die Beteiligten einer Szene. Heißen zwei gleich, steht bei ihnen der ganze Name. */
export function castNames(chars, mode) {
  const short = chars.map((c) => shortName(c.name, mode));
  return short.map((n, i) => (short.filter((x) => x === n).length > 1 ? chars[i].name || n : n));
}

// ---------- Zeitstrahl (Ingame-Zeit) ----------

const MONTHS = [
  ['jan', 'jän'], ['feb'], ['mär', 'mrz', 'maer', 'mar'], ['apr'], ['mai'], ['jun'],
  ['jul'], ['aug'], ['sep'], ['okt'], ['nov'], ['dez'],
];
const SEASONS = { frühling: 4, fruehling: 4, frühjahr: 4, lenz: 4, sommer: 7, herbst: 10, winter: 12 };
const PART = { anfang: 5, anfangs: 5, früh: 5, mitte: 15, ende: 25, spät: 25 };

function monthOf(word) {
  const w = word.toLowerCase();
  const i = MONTHS.findIndex((alts) => alts.some((a) => w.startsWith(a)));
  return i < 0 ? null : i + 1;
}

/**
 * Liest ein frei geschriebenes Ingame-Datum, z. B. „12. März 1890“, „12.03.1890“, „März 1890“,
 * „Herbst 1213“, „Ende Mai 1890“, „Winter, Jahr 3“ oder „1890“.
 * Fehlt das Jahr, wird fallbackYear genommen (aus der Ingame-Zeit des Forums).
 * Ergebnis: { key, prec: 'day'|'month'|'year' } zum Sortieren, oder null, wenn nichts erkennbar ist.
 */
export function ingameKey(text, fallbackYear = null) {
  const t = String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const bc = /v\.\s?chr|vor christus|v\.\s?u\.\s?z/.test(t);
  let y = null, m = null, d = null, prec = null;

  const num = t.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{1,5})?/); // 12.03.1890 oder 12.03.
  if (num && +num[2] >= 1 && +num[2] <= 12) {
    d = +num[1]; m = +num[2]; if (num[3]) y = +num[3]; prec = 'day';
  } else {
    const words = [...t.matchAll(/[a-zäöüß]+/g)].map((x) => x[0]);
    const mw = words.find((w) => w.length >= 3 && monthOf(w));
    if (mw) {
      m = monthOf(mw); prec = 'month';
      const day = t.match(new RegExp('(\\d{1,2})\\.?\\s?' + mw));
      if (day && +day[1] >= 1 && +day[1] <= 31) { d = +day[1]; prec = 'day'; }
      else { const pw = words.find((w) => PART[w]); if (pw) d = PART[pw]; }
    } else {
      const sw = words.find((w) => SEASONS[w]);
      if (sw) { m = SEASONS[sw]; prec = 'month'; }
    }
    // Jahr: die letzte Zahl, die kein Tag ist (auch „Jahr 3“)
    const nums = [...t.matchAll(/\d+/g)].map((x) => +x[0]);
    if (d && prec === 'day' && nums[0] === d) nums.shift();
    if (nums.length) y = nums[nums.length - 1];
    if (!prec && y != null) prec = 'year';
  }
  if (y == null) y = fallbackYear;
  if (y == null || !prec) return null;
  if (bc) y = -y;
  return { key: y * 10000 + (m || 0) * 100 + (d || 0), prec, year: y };
}

/** Jahr aus der Ingame-Zeit eines Forums (für Szenen ohne Jahresangabe). */
export function forumYear(forum) {
  return ingameKey(forum?.ingameDate)?.year ?? null;
}

/**
 * Zeitstrahl: Szenen nach Ingame-Zeit, getrennt nach Forum (jedes Forum hat seinen eigenen Kalender).
 * Szenen ohne erkennbares Datum landen in `undated`. Treffen sich zwei Szenen eines Charakters
 * am selben Ingame-Tag, bekommen beide einen Hinweis in `clashes`.
 */
export function timeline(scenes, L) {
  const byForum = new Map();
  for (const sc of scenes) {
    const forum = L.forums.get(sc.forumId) || null;
    const fid = forum?.id || '';
    if (!byForum.has(fid)) byForum.set(fid, { forum, dated: [], undated: [] });
    const g = byForum.get(fid);
    const k = ingameKey(sc.ingameDate, forumYear(forum));
    const item = { sc, k, clashes: [] };
    (k ? g.dated : g.undated).push(item);
  }
  for (const g of byForum.values()) {
    g.dated.sort((a, b) => a.k.key - b.k.key || String(a.sc.ingameDate).localeCompare(String(b.sc.ingameDate)));
    g.undated.sort((a, b) => String(a.sc.createdAt).localeCompare(String(b.sc.createdAt)));
    const days = g.dated.filter((x) => x.k.prec === 'day');
    for (const a of days) for (const b of days) {
      if (a === b || a.k.key !== b.k.key) continue;
      for (const cid of a.sc.participants || []) {
        if ((b.sc.participants || []).includes(cid)) a.clashes.push({ charId: cid, scene: b.sc });
      }
    }
  }
  return [...byForum.values()].sort((a, b) => (a.forum ? 0 : 1) - (b.forum ? 0 : 1) || String(a.forum?.name).localeCompare(String(b.forum?.name), 'de'));
}

// ---------- Posts ----------

/**
 * Entfernt BBCode- und HTML-Tags (für Zählung und Vorschautexte).
 * Ein BBCode-Tag ist: ein Ende-Tag [/x], ein Tag mit Wert [x=…], ein Einzel-Tag ([*], [hr], [br])
 * oder ein Start-Tag, zu dem es ein Ende-Tag gibt. So bleibt Erzähltext wie „[leise]“ stehen.
 */
export function stripTags(text) {
  const t = text || '';
  const closed = new Set([...t.matchAll(/\[\/([a-z][a-z0-9]*)\s*\]/gi)].map((m) => m[1].toLowerCase()));
  return t
    .replace(/\[(\/?)([a-z][a-z0-9]*|\*)(=[^\]]*)?\]/gi, (m, slash, name, val) =>
      slash || val || /^(\*|hr|br)$/i.test(name) || closed.has(name.toLowerCase()) ? '' : m)
    .replace(/<\/?[a-z!][^>]*>/gi, '');
}

/** Zeichen (inkl. Leerzeichen) und Wörter eines Textes. Optional ohne BBCode-/HTML-Tags. */
export function countText(text, ignoreTags) {
  let t = text || '';
  if (ignoreTags) t = stripTags(t);
  const chars = [...t].length;
  const trimmed = t.trim();
  return { chars, words: trimmed ? trimmed.split(/\s+/).length : 0 };
}

/** Zeichenzahl eines Posts: aus dem Text, sonst die von Hand eingetragene Zahl. */
export function postCount(p, S) {
  if (p.text && p.text.trim()) return countText(p.text, S.settings.ignoreTags);
  return { chars: Number(p.manualChars) || 0, words: null };
}

/** Reihe geht an den nächsten Charakter; letzter Post = postedAt (ISO), ohne Angabe jetzt. */
export function advance(sc, L, postedAt) {
  const I = sceneInfo(sc, L);
  if (!I.parts.length) return;
  sc.turnId = I.parts[(I.idx + 1) % I.parts.length].id;
  sc.lastPostAt = postedAt || now();
  sc.updatedAt = now();
}

// ---------- Export / Import ----------

export function buildExport(S, L, mode) {
  const head = { app: 'plotfolio', schema: SCHEMA, exportedAt: now() };
  if (mode === 'all') return { ...head, kind: 'full', data: S };
  const chars = live(S.characters).filter((c) => (mode === 'chars-mine' ? L.isMineChar(c) : true));
  const pids = new Set(chars.map((c) => c.playerId));
  const fids = new Set(chars.map((c) => c.forumId));
  return {
    ...head,
    kind: 'characters',
    data: {
      people: live(S.people).filter((p) => pids.has(p.id)).map(({ isMe, ...p }) => p),
      forums: live(S.forums).filter((f) => fids.has(f.id)),
      characters: chars,
      scenes: [],
      posts: [],
      goals: [],
      settings: { fields: { characters: S.settings.fields.characters, scenes: [] } },
    },
  };
}

/** Prüft eine importierte Datei. Gibt { kind, data } oder null zurück. */
export function parseImport(json) {
  if (!json || typeof json !== 'object') return null;
  if (json.app === 'plotfolio' && json.data) return { kind: json.kind || 'full', data: normalize(json.data) };
  if (COLLECTIONS.some((c) => Array.isArray(json[c]))) return { kind: 'full', data: normalize(json) };
  return null;
}

/**
 * Führt importierte Daten mit den vorhandenen zusammen.
 * Neue Einträge kommen dazu, bei gleicher ID gewinnt die neuere Änderung.
 * "Das bin ich" wird nie aus einer fremden Datei übernommen.
 */
export function mergeInto(S, inc, { keepMe = false } = {}) {
  let added = 0, updated = 0;
  for (const coll of COLLECTIONS) {
    for (const item of inc[coll] || []) {
      if (!item?.id) continue;
      const cur = S[coll].find((x) => x.id === item.id);
      if (!cur) {
        const copy = structuredClone(item);
        if (coll === 'people' && !keepMe) copy.isMe = false;
        S[coll].push(copy);
        if (!item.deletedAt) added++;
      } else if ((item.updatedAt || '') > (cur.updatedAt || '')) {
        const isMe = !!cur.isMe;
        for (const k of Object.keys(cur)) delete cur[k];
        Object.assign(cur, structuredClone(item));
        if (coll === 'people') cur.isMe = isMe;
        updated++;
      }
    }
  }
  for (const coll of ['characters', 'scenes']) {
    const mine = S.settings.fields[coll];
    for (const f of inc.settings?.fields?.[coll] || []) if (f?.id && !mine.some((x) => x.id === f.id)) mine.push(f);
  }
  return { added, updated };
}

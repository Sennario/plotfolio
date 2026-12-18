// Datenmodell, Hilfsfunktionen und abgeleitete Werte (wer ist dran, Fristen, Zusammenführen).
//
// Jeder Eintrag hat: id, createdAt, updatedAt und ggf. deletedAt (gelöschte Einträge bleiben
// als "Grabstein" erhalten, damit das Zusammenführen von Importen Löschungen kennt).
// Eigene Felder stehen in eintrag.extra[feldId].

export const SCHEMA = 3;
export const COLLECTIONS = ['people', 'forums', 'characters', 'scenes', 'posts'];
// Post: { sceneId, characterId, writtenAt, text, manualChars, status: 'draft'|'posted', responseDays }

export const CHAR_STATUS = { active: 'Aktiv', paused: 'Pausiert', inactive: 'Inaktiv' };
export const SCENE_STATE = { mine: 'Ich bin dran', waiting: 'Warte', done: 'Erledigt' };
export const FIELD_TYPES = { text: 'Text', textarea: 'Langer Text', number: 'Zahl', date: 'Datum', url: 'Link', select: 'Auswahl' };
export const PALETTE = ['#8b6cff', '#e5484d', '#f5a524', '#30a46c', '#0091ff', '#d6409f', '#12a594', '#ff8b3e', '#7c66dc', '#978365'];

export function emptyState() {
  return { schema: SCHEMA, people: [], forums: [], characters: [], scenes: [], posts: [], settings: { fields: { characters: [], scenes: [] }, askOnPost: true, ignoreTags: true } };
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

/** Teilnehmer in Postreihenfolge, beginnend mit dem, der dran ist. */
export function turnOrder(I) {
  if (I.state === 'done' || !I.parts.length) return I.parts;
  return [...I.parts.slice(I.idx), ...I.parts.slice(0, I.idx)];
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

/** Mindestzeichen für einen Post: aus dem Forum der Szene, sonst aus dem des Charakters. null = keine Vorgabe. */
export function minCharsFor(p, S, L) {
  const sc = p.sceneId && S.scenes.find((x) => x.id === p.sceneId && !x.deletedAt);
  const forumId = sc?.forumId || L.chars.get(p.characterId)?.forumId;
  return Number(L.forums.get(forumId)?.minChars) || null;
}

/** Reihe geht an den nächsten Charakter; letzter Post = jetzt. */
export function advance(sc, L) {
  const I = sceneInfo(sc, L);
  if (!I.parts.length) return;
  sc.turnId = I.parts[(I.idx + 1) % I.parts.length].id;
  sc.lastPostAt = now();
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

// Persönliche Ziele: Berechnung und Beschriftung (ohne Oberfläche).
//
// Ziel: { unit: 'posts'|'chars', target, minChars, maxChars, period: 'week'|'month'|'year'|'once',
//         characterId, sceneId, startAt, endAt, title }
// Gezählt werden archivierte Posts der eigenen Charaktere. startAt/endAt gelten nur bei 'once'.
import * as M from './model.js';
import { startOf, step } from './stats.js';

export const GOAL_PERIODS = { week: 'pro Woche', month: 'pro Monat', year: 'pro Jahr', once: 'einmalig' };
const KEEP_DAYS = 7; // so lange bleiben erledigte/abgelaufene einmalige Ziele auf der Startseite
const num = (n) => Number(n).toLocaleString('de-DE');

/** Zeitraum des Ziels: { start, end }, end ist ausgeschlossen und kann null sein (kein Enddatum). */
export function goalRange(g, today = new Date()) {
  if (g.period !== 'once') {
    const start = startOf(today, g.period);
    return { start, end: step(start, g.period, 1) };
  }
  return {
    start: startOf(new Date(g.startAt || g.createdAt || 0), 'day'),
    end: g.endAt ? step(startOf(new Date(g.endAt), 'day'), 'day', 1) : null,
  };
}

/** Vorgabe zur Postlänge: { min, max }, 0 = keine. Gilt nur für Ziele, die Posts zählen. */
export function goalLength(g) {
  if (g.unit !== 'posts') return { min: 0, max: 0 };
  return { min: Number(g.minChars) || 0, max: Number(g.maxChars) || 0 };
}

/**
 * Fortschritt eines Ziels.
 * state: 'done' (erreicht), 'open' (läuft), 'expired' (Enddatum vorbei), 'future' (noch nicht begonnen)
 * daysLeft: verbleibende Tage einschließlich heute, null ohne Enddatum.
 */
export function goalProgress(g, S, L, today = new Date()) {
  const { start, end } = goalRange(g, today);
  const target = Math.max(1, Number(g.target) || 1);
  const { min, max } = goalLength(g);
  const posts = M.live(S.posts)
    .filter((p) => {
      if (p.status !== 'posted') return false;
      if (g.sceneId && p.sceneId !== g.sceneId) return false;
      if (g.characterId ? p.characterId !== g.characterId : !L.isMineChar(L.chars.get(p.characterId))) return false;
      const d = new Date(p.writtenAt || p.createdAt);
      return d >= start && (!end || d < end); // ungültiges Datum fällt hier heraus
    })
    .map((p) => ({ date: new Date(p.writtenAt || p.createdAt), chars: M.postCount(p, S).chars }))
    // Bei einer Höchstlänge zählen Posts ohne bekannte Länge (0 Zeichen) nicht mit
    .filter((x) => (!min || x.chars >= min) && (!max || (x.chars > 0 && x.chars <= max)))
    .sort((a, b) => a.date - b.date);

  let value = 0, doneAt = null;
  for (const p of posts) {
    value += g.unit === 'chars' ? p.chars : 1;
    if (!doneAt && value >= target) doneAt = p.date;
  }
  const day = startOf(today, 'day');
  const daysLeft = end ? Math.round((end - day) / 864e5) : null;
  const state = doneAt ? 'done' : end && end <= day ? 'expired' : start > today ? 'future' : 'open';
  return { value, target, percent: Math.min(100, Math.floor((value / target) * 100)), state, doneAt, start, end, daysLeft };
}

/** Gehört das Ziel gerade auf die Startseite? Einmalige verschwinden eine Woche nach Abschluss oder Ablauf. */
export function goalOnStart(g, P, today = new Date()) {
  if (g.period !== 'once' || P.state === 'open') return true;
  if (P.state === 'future') return false;
  return startOf(today, 'day') < step(startOf(P.state === 'done' ? P.doneAt : P.end, 'day'), 'day', KEEP_DAYS);
}

/** Beschreibung wie „3 Posts ab 4.000 Zeichen pro Woche mit Ilsa in „Kai““. */
export function goalText(g, S, L) {
  const t = Number(g.target) || 1;
  const parts = [g.unit === 'chars' ? `${num(t)} Zeichen` : `${num(t)} ${t === 1 ? 'Post' : 'Posts'}`];
  const { min, max } = goalLength(g);
  if (min && max) parts.push(`mit ${num(min)} bis ${num(max)} Zeichen`);
  else if (min) parts.push(`ab ${num(min)} Zeichen`);
  else if (max) parts.push(`bis ${num(max)} Zeichen`);
  if (g.period !== 'once') parts.push(GOAL_PERIODS[g.period]);
  if (g.characterId) parts.push(`mit ${L.chars.get(g.characterId)?.name || 'gelöschtem Charakter'}`);
  if (g.sceneId) {
    const sc = S.scenes.find((x) => x.id === g.sceneId && !x.deletedAt);
    parts.push(sc ? `in „${sc.title || 'Ohne Titel'}“` : 'in gelöschter Szene');
  }
  return parts.join(' ');
}

/** Kurzer Stand, z. B. „noch 2 Posts · noch 9 Tage“. */
export function goalStatus(g, P) {
  if (P.state === 'done') return 'erreicht 🎉';
  if (P.state === 'future') return `startet am ${P.start.toLocaleDateString('de-DE')}`;
  const rest = P.target - P.value;
  const missing = `${num(rest)} ${g.unit === 'chars' ? 'Zeichen' : rest === 1 ? 'Post' : 'Posts'}`;
  if (P.state === 'expired') return `abgelaufen, ${missing} haben gefehlt`.replace('1 Post haben', '1 Post hat');
  const time = P.daysLeft == null ? '' : P.daysLeft <= 1 ? ' · letzter Tag' : ` · noch ${P.daysLeft} Tage`;
  return `noch ${missing}${time}`;
}

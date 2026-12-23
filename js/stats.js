// Statistik-Berechnungen (ohne Oberfläche).
// Eingabe: items = [{ p, date: Date, chars, words }], aufsteigend nach Datum sortiert.

export const PERIODS = { day: 'Tag', week: 'Woche', month: 'Monat', quarter: 'Quartal', year: 'Jahr' };
export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONTHS_LONG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const BUCKETS = { day: 30, week: 26, month: 12, quarter: 8, year: 6 };

export function startOf(d, period) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (period === 'week') x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  if (period === 'month') x.setDate(1);
  if (period === 'quarter') { x.setDate(1); x.setMonth(Math.floor(x.getMonth() / 3) * 3); }
  if (period === 'year') x.setMonth(0, 1);
  return x;
}
export function step(d, period, n) {
  const x = new Date(d);
  if (period === 'day') x.setDate(x.getDate() + n);
  else if (period === 'week') x.setDate(x.getDate() + 7 * n);
  else if (period === 'month') x.setMonth(x.getMonth() + n);
  else if (period === 'quarter') x.setMonth(x.getMonth() + 3 * n);
  else x.setFullYear(x.getFullYear() + n);
  return x;
}
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y) / 864e5 + 1) / 7);
}
function bucketLabel(d, period) {
  const yy = String(d.getFullYear()).slice(2);
  switch (period) {
    case 'day': return `${d.getDate()}.${d.getMonth() + 1}.`;
    case 'week': return `KW ${isoWeek(d)}`;
    case 'month': return `${MONTHS[d.getMonth()]} ${yy}`;
    case 'quarter': return `Q${Math.floor(d.getMonth() / 3) + 1} ${yy}`;
    default: return String(d.getFullYear());
  }
}
function bucketLong(d, period) {
  switch (period) {
    case 'day': return d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
    case 'week': return `KW ${isoWeek(d)} (ab ${d.toLocaleDateString('de-DE')})`;
    case 'month': return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
    case 'quarter': return `${Math.floor(d.getMonth() / 3) + 1}. Quartal ${d.getFullYear()}`;
    default: return String(d.getFullYear());
  }
}

/** Posts und Zeichen pro Zeitraum, die letzten N Zeiträume bis heute. */
export function timeline(items, period) {
  const now = startOf(new Date(), period);
  let n = BUCKETS[period];
  if (period === 'year' && items.length) n = Math.max(1, Math.min(10, now.getFullYear() - items[0].date.getFullYear() + 1));
  const buckets = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = step(now, period, -i);
    buckets.push({ start, end: step(start, period, 1), label: bucketLabel(start, period), long: bucketLong(start, period), posts: 0, chars: 0 });
  }
  for (const it of items) {
    const b = buckets.find((x) => it.date >= x.start && it.date < x.end);
    if (b) { b.posts++; b.chars += it.chars; }
  }
  return buckets;
}

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function diffDays(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 864e5);
}
const avgChars = (arr) => (arr.length ? Math.round(arr.reduce((a, i) => a + i.chars, 0) / arr.length) : null);

export function summary(items) {
  const withChars = items.filter((i) => i.chars > 0);
  const wordsItems = items.filter((i) => i.words > 0);
  const resp = items.filter((i) => typeof i.p.responseDays === 'number');

  const lastN = [10, 25, 50, 100].map((k) => ({ k, n: Math.min(k, withChars.length), avg: avgChars(withChars.slice(-k)) }));

  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  for (const i of items) weekdays[(i.date.getDay() + 6) % 7]++;

  const longest = withChars.reduce((m, i) => (!m || i.chars > m.chars ? i : m), null);
  const shortest = withChars.reduce((m, i) => (!m || i.chars < m.chars ? i : m), null);

  // Serien: aufeinanderfolgende Tage mit mindestens einem Post
  const days = [...new Set(items.map((i) => dayKey(i.date)))].sort();
  let best = 0, cur = 0, prev = null;
  for (const d of days) { cur = prev && diffDays(prev, d) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; }
  const current = days.length && diffDays(days[days.length - 1], dayKey(new Date())) <= 1 ? cur : 0;

  const months = new Map();
  for (const i of items) {
    const k = `${MONTHS_LONG[i.date.getMonth()]} ${i.date.getFullYear()}`;
    months.set(k, (months.get(k) || 0) + 1);
  }
  let busiest = null;
  for (const [label, count] of months) if (!busiest || count > busiest.count) busiest = { label, count };

  return {
    posts: items.length,
    chars: items.reduce((a, i) => a + i.chars, 0),
    withChars: withChars.length,
    avg: avgChars(withChars),
    withWords: wordsItems.length,
    avgWords: wordsItems.length ? Math.round(wordsItems.reduce((a, i) => a + i.words, 0) / wordsItems.length) : null,
    avgResponse: resp.length ? resp.reduce((a, i) => a + i.p.responseDays, 0) / resp.length : null,
    lastN, weekdays, longest, shortest, bestStreak: best, currentStreak: current, busiest,
    first: items[0]?.date || null,
  };
}

/** Rundet ein Maximum auf eine glatte Achsenzahl (1, 2, 5, 10, 20, 50 …). */
export function niceMax(v) {
  if (v <= 0) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 5, 10]) if (m * e >= v) return m * e;
  return 10 * e;
}

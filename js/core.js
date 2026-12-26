// Kern: Zustand, Anzeige-Einstellungen, Hilfsfunktionen, Zeichnen und Ereignis-Verteilung.
// Importiert keine Ansichten. Die tragen sich in app.js in `views` und `actions` ein.
import { saveState } from './db.js';
import * as M from './model.js';

export let S = null; // gesamter Zustand
/** Ersetzt den gesamten Zustand (Start, Wiederherstellen). */
export function setState(next) { S = next; }
export let L = null; // Nachschlagetabellen (pro Darstellung neu)

export const main = document.getElementById('main');
export const titleEl = document.getElementById('title');
export const topActions = document.getElementById('top-actions');
export const dlg = document.getElementById('dlg');

// Werden in app.js befüllt, damit core.js keine Ansichten importieren muss (keine Kreisbezüge)
export const views = {};
export const actions = {};
/** Funktionen, die nach jedem Zeichnen laufen. */
export const afterRender = [];

// ---------- Anzeige-Einstellungen (nur dieses Gerät, nicht im Export) ----------
export const UI_KEY = 'plotfolio-ui';
export const ui = Object.assign(
  {
    sceneFilter: 'open', sceneGroup: 'none', sceneSort: 'lastPost', sceneChar: '', scenePartner: '', sceneForum: '',
    charGroup: 'player', charSort: 'name', charStatus: 'active', charPlayer: '', charSearch: '', lastExport: null,
    postsTab: 'drafts', arcWho: 'me', arcChar: '', arcGroup: 'scene',
    statWho: 'me', statChar: '', statRange: 'all', statPeriod: 'month', statMetric: 'posts',
    theme: 'auto', accent: null, avatarName: 'first',
    lastSeenVersion: null, showChangelog: true,
  },
  safeJson(localStorage.getItem(UI_KEY)),
  { charSearch: '' } // Suche gilt nur bis zum nächsten Start
);
export function safeJson(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }
export function saveUi() { localStorage.setItem(UI_KEY, JSON.stringify(ui)); }
export function setUi(patch) {
  // Wechselt "Wessen", passt die Charakterauswahl nicht mehr: zurücksetzen
  if ('arcWho' in patch) patch.arcChar = '';
  if ('statWho' in patch) patch.statChar = '';
  Object.assign(ui, patch);
  saveUi();
  render();
}

export async function commit(msg, undo) {
  await saveState(S);
  render();
  if (msg) toast(msg, undo);
}

// ---------- kleine Helfer ----------
export const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'de', { numeric: true });
export const cmp = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'de', { numeric: true });
/** Nur http(s)-Adressen. „www.forum.de/…“ ohne https:// wird ergänzt. */
export function safeUrl(u) { if (/^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(u)) u = 'https://' + u; try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } }
export function initials(name) { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase(); }
export function colorOf(person) { return person?.color || '#888888'; }
export function daysLabel(d) { return d === 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`; }
export function fmtDate(iso) { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('de-DE'); }
export function toDateInput(iso) { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function fromDateInput(v) { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12).toISOString(); }
export const find = (coll, id) => S[coll].find((x) => x.id === id && !x.deletedAt);

export let toastTimer;
/** Kurze Meldung unten. undo: Rückgängig-Knopf, ms: Anzeigedauer (sonst 2,5 s bzw. 5 s mit Rückgängig). */
export function toast(msg, undo, ms) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span>${h(msg)}</span>${undo ? '<button type="button">Rückgängig</button>' : ''}`;
  if (undo) t.querySelector('button').onclick = () => { t.classList.remove('show'); undo(); };
  t.classList.toggle('long', String(msg).length > 45);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms || (undo ? 5000 : 2500));
}

export function charChip(c, active) {
  return `<span class="chip ${active ? 'active' : ''}" style="--c:${h(colorOf(L.player(c)))}">${h(c.name)}</span>`;
}
export function avatarSrc(c) {
  if (typeof c?.avatarData === 'string' && c.avatarData.startsWith('data:image/')) return c.avatarData;
  return (c?.avatar && safeUrl(c.avatar)) || '';
}
/** size: '' (44px), 'big' (72px), 'mini' (30px), 'cur' (40px mit Ring, wer dran ist) */
export function avatar(c, size = '') {
  const url = avatarSrc(c);
  const cls = size ? ' ' + size : '';
  const style = `style="--c:${h(colorOf(L.player(c)))}"`;
  return url
    ? `<img class="avatar${cls}" ${style} src="${h(url)}" alt="${h(c.name)}" title="${h(c.name)}" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="avatar ph${cls}" ${style} title="${h(c.name)}">${h(initials(c.name))}</span>`;
}
export const fmtNum = (n) => (n == null ? '–' : Number(n).toLocaleString('de-DE'));
export function snippet(text, n = 120) { const t = M.stripTags(text).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + ' …' : t; }
export function fmtDateTime(iso) { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
export function toDateTimeInput(iso) { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return `${toDateInput(iso)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
export function fromDateTimeInput(v) { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d.toISOString(); }
export function select(uiKey, options, value) {
  return `<select data-ui="${uiKey}">${options.map(([v, l]) => `<option value="${h(v)}" ${String(v) === String(value) ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>`;
}
export function seg(uiKey, options, value) {
  return `<div class="seg">${options.map(([v, l]) => `<button type="button" class="${v === value ? 'on' : ''}" data-act="setUi" data-key="${uiKey}" data-val="${h(v)}">${h(l)}</button>`).join('')}</div>`;
}

/** Gruppiert Einträge; keysFn liefert pro Eintrag eine Liste von {key,label,color,rank,sub}. */
export function renderGroups(items, keysFn, cardFn) {
  const groups = new Map();
  for (const it of items) {
    for (const k of keysFn(it)) {
      if (!groups.has(k.key)) groups.set(k.key, { ...k, items: [] });
      groups.get(k.key).items.push(it);
    }
  }
  const arr = [...groups.values()].sort((a, b) => (a.rank ?? 1) - (b.rank ?? 1) || cmp(a.label, b.label));
  return arr.map((g) => `
    <section class="group">
      <h2 class="ghead" ${g.color ? `style="--c:${h(g.color)}"` : ''}>${g.color ? '<i class="dot"></i>' : ''}${g.href ? `<a href="${h(g.href)}">${h(g.label)} ›</a>` : h(g.label)} <span class="count">${g.items.length}</span>${g.sub ? `<small>${h(g.sub)}</small>` : ''}</h2>
      ${g.items.map(cardFn).join('')}
    </section>`).join('');
}

// ---------- Router ----------
export function route() {
  const [name, id] = (location.hash.replace(/^#\/?/, '') || 'start').split('/');
  return { name, id: id && decodeURIComponent(id) };
}
export function render() {
  L = M.index(S);
  const r = route();
  const out = !L.me ? views.welcome() : (views[r.name] || views.start)(r);
  titleEl.textContent = out.title;
  topActions.innerHTML = out.actions || '';
  const focused = document.activeElement?.dataset?.uiInput;
  const caret = document.activeElement?.selectionStart;
  main.innerHTML = out.html;
  if (focused) {
    const el = main.querySelector(`[data-ui-input="${focused}"]`);
    if (el) { el.focus(); el.setSelectionRange(caret, caret); }
  }
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === (out.tab || r.name)));
  for (const fn of afterRender) fn();
  out.after?.();
}

// ---------- Ereignisse ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el.dataset, el); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-ui]');
  if (el) setUi({ [el.dataset.ui]: el.value });
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-ui-input]');
  if (el) setUi({ [el.dataset.uiInput]: el.value });
});
dlg.addEventListener('click', (e) => {
  const sw = e.target.closest('[data-swatch]');
  if (sw) sw.closest('.colorrow').querySelector('input[type=color]').value = sw.dataset.swatch;
  if (e.target === dlg) dlg.close(); // Klick auf den Hintergrund
});

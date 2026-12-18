import { loadState, saveState, requestPersist, isPersisted } from './db.js';
import * as M from './model.js';
import * as ST from './stats.js';
import { renderPost } from './bbcode.js';
import { VERSION, CHANGELOG, compareVersions, entriesSince } from './changelog.js';

let S = null; // gesamter Zustand
let L = null; // Nachschlagetabellen (pro Darstellung neu)

const main = document.getElementById('main');
const titleEl = document.getElementById('title');
const topActions = document.getElementById('top-actions');
const dlg = document.getElementById('dlg');

// ---------- Anzeige-Einstellungen (nur dieses Gerät, nicht im Export) ----------
const UI_KEY = 'plotfolio-ui';
const ui = Object.assign(
  {
    sceneFilter: 'open', sceneGroup: 'none', sceneSort: 'lastPost', sceneChar: '', scenePartner: '', sceneForum: '',
    charGroup: 'player', charSort: 'name', charStatus: 'active', charPlayer: '', charSearch: '', lastExport: null,
    postsTab: 'drafts', arcWho: 'me', arcChar: '', arcGroup: 'scene',
    statWho: 'me', statChar: '', statRange: 'all', statPeriod: 'month', statMetric: 'posts',
    theme: 'auto', accent: null,
    lastSeenVersion: null, showChangelog: true,
  },
  safeJson(localStorage.getItem(UI_KEY)),
  { charSearch: '' } // Suche gilt nur bis zum nächsten Start
);
function safeJson(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }
function saveUi() { localStorage.setItem(UI_KEY, JSON.stringify(ui)); }
function setUi(patch) {
  // Wechselt "Wessen", passt die Charakterauswahl nicht mehr: zurücksetzen
  if ('arcWho' in patch) patch.arcChar = '';
  if ('statWho' in patch) patch.statChar = '';
  Object.assign(ui, patch);
  saveUi();
  render();
}

async function commit(msg, undo) {
  await saveState(S);
  render();
  if (msg) toast(msg, undo);
}

// ---------- kleine Helfer ----------
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'de', { numeric: true });
const cmp = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'de', { numeric: true });
function safeUrl(u) { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } }
function initials(name) { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase(); }
function colorOf(person) { return person?.color || '#888888'; }
function daysLabel(d) { return d === 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`; }
function fmtDate(iso) { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('de-DE'); }
function toDateInput(iso) { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function fromDateInput(v) { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12).toISOString(); }
const find = (coll, id) => S[coll].find((x) => x.id === id && !x.deletedAt);

let toastTimer;
function toast(msg, undo) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span>${h(msg)}</span>${undo ? '<button type="button">Rückgängig</button>' : ''}`;
  if (undo) t.querySelector('button').onclick = () => { t.classList.remove('show'); undo(); };
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), undo ? 5000 : 2500);
}

function charChip(c, active) {
  return `<span class="chip ${active ? 'active' : ''}" style="--c:${h(colorOf(L.player(c)))}">${h(c.name)}</span>`;
}
function avatarSrc(c) {
  if (typeof c?.avatarData === 'string' && c.avatarData.startsWith('data:image/')) return c.avatarData;
  return (c?.avatar && safeUrl(c.avatar)) || '';
}
/** size: '' (44px), 'big' (72px), 'mini' (30px), 'cur' (40px mit Ring) */
function avatar(c, size = '') {
  const url = avatarSrc(c);
  const cls = size ? ' ' + size : '';
  const style = `style="--c:${h(colorOf(L.player(c)))}"`;
  return url
    ? `<img class="avatar${cls}" ${style} src="${h(url)}" alt="${h(c.name)}" title="${h(c.name)}" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="avatar ph${cls}" ${style} title="${h(c.name)}">${h(initials(c.name))}</span>`;
}
const fmtNum = (n) => (n == null ? '–' : Number(n).toLocaleString('de-DE'));
function snippet(text, n = 120) { const t = M.stripTags(text).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + ' …' : t; }
function fmtDateTime(iso) { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function toDateTimeInput(iso) { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return `${toDateInput(iso)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function fromDateTimeInput(v) { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d.toISOString(); }
function select(uiKey, options, value) {
  return `<select data-ui="${uiKey}">${options.map(([v, l]) => `<option value="${h(v)}" ${String(v) === String(value) ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>`;
}
function seg(uiKey, options, value) {
  return `<div class="seg">${options.map(([v, l]) => `<button type="button" class="${v === value ? 'on' : ''}" data-act="setUi" data-key="${uiKey}" data-val="${h(v)}">${h(l)}</button>`).join('')}</div>`;
}

/** Gruppiert Einträge; keysFn liefert pro Eintrag eine Liste von {key,label,color,rank,sub}. */
function renderGroups(items, keysFn, cardFn) {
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
function route() {
  const [name, id] = (location.hash.replace(/^#\/?/, '') || 'start').split('/');
  return { name, id: id && decodeURIComponent(id) };
}
const views = {
  start: (r) => { const o = viewStart(r); o.html += versionFooter(); return o; }, szenen: viewScenes, charaktere: viewChars, charakter: viewCharDetail,
  mehr: viewMore, personen: viewPeople, foren: viewForums, felder: viewFields, daten: viewData,
  posts: viewPosts, post: viewPostEditor, thread: viewThread, einstellungen: viewSettings,
  changelog: viewChangelog,
};
function render() {
  L = M.index(S);
  const r = route();
  const out = !L.me ? viewWelcome() : (views[r.name] || viewStart)(r);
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
  if (document.getElementById('persistInfo')) updatePersistInfo();
  out.after?.();
}
window.addEventListener('hashchange', async () => {
  if (dlg.open) dlg.close();
  await flushPostSave();
  // leere Entwürfe, die man nur geöffnet und wieder verlassen hat, verschwinden spurlos
  const keep = route().name === 'post' ? route().id : null;
  const before = S.posts.length;
  S.posts = S.posts.filter((p) => p.deletedAt || p.id === keep || (p.text || '').trim() || p.manualChars);
  if (S.posts.length !== before) await saveState(S);
  render();
  window.scrollTo(0, 0);
});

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

const actions = {
  setUi: (d) => setUi({ [d.key]: d.val }),
  go: (d) => { if (d.patch) Object.assign(ui, JSON.parse(d.patch)), saveUi(); location.hash = d.to; render(); },
  advance: (d) => advanceScene(d.id),
  editScene: (d) => openSceneForm(find('scenes', d.id)),
  newScene: (d) => openSceneForm(null, d.char ? { participants: [d.char], turnId: d.char } : {}),
  sceneMenu: (d) => sceneMenu(d.id),
  newChar: () => openCharForm(null),
  editChar: (d) => openCharForm(find('characters', d.id)),
  newPerson: () => openPersonForm(null),
  editPerson: (d) => openPersonForm(find('people', d.id)),
  newForum: () => openForumForm(null),
  editForum: (d) => openForumForm(find('forums', d.id)),
  newField: (d) => openFieldForm(d.coll, null),
  editField: (d) => openFieldForm(d.coll, S.settings.fields[d.coll].find((f) => f.id === d.id)),
  exportData: (d) => exportData(d.mode, d.how),
  importData: () => document.getElementById('importFile').click(),
  newPost: (d) => newPost(d),
  markPosted: (d) => markPosted(d.id),
  copyPost: async (d) => {
    const p = find('posts', d.id);
    if (!p?.text) return toast('Kein Text zum Kopieren');
    try { await navigator.clipboard.writeText(p.text); toast('Text kopiert'); } catch { toast('Kopieren nicht möglich'); }
  },
  deletePost: async (d) => {
    if (!confirm('Post wirklich löschen?')) return;
    M.remove(S, 'posts', d.id);
    location.hash = '#/posts';
    await commit('Post gelöscht');
  },
  setTheme: (d) => { ui.theme = d.val; saveUi(); applyTheme(); render(); },
  persist: async () => { const ok = await requestPersist(); toast(ok ? 'Speicher ist dauerhaft' : 'Browser hat abgelehnt'); render(); },
  onboard: () => onboard(),
};

// ---------- Willkommen ----------
function viewWelcome() {
  return {
    title: 'Plotfolio',
    html: `
    <div class="welcome card">
      <img src="icons/icon-192.png" alt="">
      <h2>Willkommen bei Plotfolio</h2>
      <p class="muted">Deine Charaktere, Szenen und Postingpartner an einem Ort. Alles bleibt auf diesem Gerät.</p>
      <div class="field"><label for="ob_name">Wie heißt du in den Foren? *</label><input id="ob_name" placeholder="z. B. Nickname"></div>
      <div class="field"><label>Deine Farbe</label><div class="colorrow">
        <input type="color" id="ob_color" value="${M.PALETTE[0]}">
        ${M.PALETTE.map((c) => `<button type="button" class="swatch" style="background:${c}" onclick="document.getElementById('ob_color').value='${c}'"></button>`).join('')}
      </div></div>
      <div class="field"><label for="ob_forum">Dein Forum (optional)</label><input id="ob_forum" placeholder="Name des Forums"></div>
      <div class="field"><label for="ob_deadline">Postingfrist in Tagen (optional)</label><input id="ob_deadline" type="number" min="1" inputmode="numeric"></div>
      <button class="btn primary" data-act="onboard">Los geht's</button>
      <p><small>Schon Daten von einem anderen Gerät? <a href="#" data-act="importData">Sicherung importieren</a></small></p>
      <input type="file" id="importFile" accept=".json,application/json" hidden>
    </div>`,
  };
}
async function onboard() {
  const name = document.getElementById('ob_name').value.trim();
  if (!name) return toast('Bitte einen Namen eingeben');
  M.upsert(S, 'people', { name, color: document.getElementById('ob_color').value, isMe: true });
  const forum = document.getElementById('ob_forum').value.trim();
  if (forum) M.upsert(S, 'forums', { name: forum, deadlineDays: Number(document.getElementById('ob_deadline').value) || null });
  location.hash = '#/start';
  await commit('Willkommen!');
  requestPersist();
}

// ---------- Start ----------
function viewStart() {
  const all = M.live(S.scenes).map((sc) => ({ sc, I: M.sceneInfo(sc, L) }));
  const open = all.filter((x) => x.I.state !== 'done');
  const mine = open.filter((x) => x.I.state === 'mine');
  const wait = open.filter((x) => x.I.state === 'waiting');
  const go = (patch) => `data-act="go" data-to="#/szenen" data-patch='${h(JSON.stringify(patch))}'`;
  const reset = { sceneChar: '', scenePartner: '', sceneForum: '' };

  let html = `
  <div class="stats">
    <a class="stat mine" ${go({ ...reset, sceneFilter: 'mine' })}><b>${mine.length}</b><span>Ich bin dran</span></a>
    <a class="stat wait" ${go({ ...reset, sceneFilter: 'waiting' })}><b>${wait.length}</b><span>Warte</span></a>
    <a class="stat" ${go({ ...reset, sceneFilter: 'open' })}><b>${open.length}</b><span>Offen gesamt</span></a>
  </div>`;

  const backupDays = ui.lastExport ? M.daysSince(ui.lastExport) : null;
  if (S.characters.length && (backupDays == null || backupDays >= 14)) {
    html += `<div class="hint warn" style="margin-top:12px">${backupDays == null ? 'Du hast noch keine Sicherung erstellt.' : `Letzte Sicherung ${daysLabel(backupDays)}.`} <a href="#/daten">Jetzt sichern</a></div>`;
  }

  if (!S.characters.filter((c) => !c.deletedAt).length) {
    html += `<div class="empty">Noch keine Charaktere.<br><br><button class="btn primary" data-act="newChar">Ersten Charakter anlegen</button></div>`;
    return { title: 'Plotfolio', html };
  }

  html += `<h2 class="section-title">Ich bin dran</h2>`;
  if (mine.length) {
    mine.sort((a, b) => (b.I.days ?? -1) - (a.I.days ?? -1));
    html += mine.map((x) => sceneCard(x.sc)).join('');
  } else html += `<div class="empty">Du bist gerade nirgends dran. 🎉</div>`;

  // pro eigenem Charakter
  const myChars = [...L.chars.values()].filter(L.isMineChar).sort(byName);
  const rowsChar = myChars.map((c) => {
    const o = open.filter((x) => x.I.parts.includes(c));
    const t = o.filter((x) => x.I.current === c);
    if (!o.length && c.status && c.status !== 'active') return '';
    return `<a class="tr" ${go({ ...reset, sceneFilter: 'open', sceneChar: c.id })}><span class="grow">${h(c.name)}</span><span class="num">${o.length}</span><span class="num ${t.length ? 'mine' : ''}">${t.length}</span></a>`;
  }).join('');
  if (rowsChar) html += `<h2 class="section-title">Pro Charakter</h2><div class="table"><div class="tr head"><span class="grow">Charakter</span><span class="num">offen</span><span class="num">dran</span></div>${rowsChar}</div>`;

  // pro Postingpartner
  const partners = [...L.people.values()].filter((p) => !p.isMe).sort(byName);
  const rowsP = partners.map((p) => {
    const o = open.filter((x) => x.I.partners.includes(p));
    if (!o.length) return '';
    const w = o.filter((x) => x.I.state === 'waiting' && x.I.current?.playerId === p.id);
    return `<a class="tr" ${go({ ...reset, sceneFilter: 'open', scenePartner: p.id })}><i class="dot" style="--c:${h(colorOf(p))}"></i><span class="grow">${h(p.name)}</span><span class="num">${o.length}</span><span class="num ${w.length ? 'wait' : ''}">${w.length}</span></a>`;
  }).join('');
  if (rowsP) html += `<h2 class="section-title">Pro Postingpartner</h2><div class="table"><div class="tr head"><span class="grow">Person</span><span class="num">offen</span><span class="num">wartet</span></div>${rowsP}</div>`;

  return { title: 'Plotfolio', html };
}

// ---------- Szenen ----------
function sceneCard(sc) {
  const I = M.sceneInfo(sc, L);
  const badge = I.state === 'mine' ? '<span class="badge mine">Ich bin dran</span>'
    : I.state === 'done' ? '<span class="badge done">Erledigt</span>'
    : I.current ? `<span class="badge wait">Warte auf ${h(I.current.name)}</span>` : '<span class="badge wait">Keine Beteiligten</span>';
  const meta = [I.forum?.name, sc.location, sc.ingameDate].filter(Boolean).map(h).join(' · ');
  const order = M.turnOrder(I); // wer dran ist, steht vorne
  const chips = order.map((c) => charChip(c, I.state !== 'done' && c === I.current)).join('');
  const avs = order.length ? `<div class="avstack">${order.map((c, i) => avatar(c, i === 0 && I.state !== 'done' ? 'cur' : 'mini')).join('')}</div>` : '';
  const np = L.scenePosts.get(sc.id) || 0;
  const days = I.days == null || I.state === 'done' ? ''
    : `<span class="days ${I.urgency || ''}" title="Letzter Post ${fmtDate(sc.lastPostAt)}">${daysLabel(I.days)}${I.state === 'mine' && I.deadline ? ` · Frist ${I.deadline} T` : ''}</span>`;
  let btn = '';
  if (I.state === 'mine') btn = `<button class="btn primary small" data-act="advance" data-id="${sc.id}">Gepostet ✓</button>`;
  else if (I.state === 'waiting' && I.current) btn = `<button class="btn small" data-act="advance" data-id="${sc.id}">${h(I.current.name)} hat gepostet</button>`;
  const url = sc.url && safeUrl(sc.url);
  return `
  <article class="card scene ${I.state} ${I.urgency || ''}">
    <div class="row nowrap">${avs}<h3 data-act="editScene" data-id="${sc.id}">${h(sc.title || 'Ohne Titel')}</h3>
      ${url ? `<a class="icon-btn" href="${h(url)}" target="_blank" rel="noopener noreferrer" title="Thread öffnen">↗</a>` : ''}
      <button class="icon-btn" data-act="sceneMenu" data-id="${sc.id}" title="Mehr">⋯</button></div>
    ${meta ? `<div class="meta">${meta}</div>` : ''}
    ${chips ? `<div class="chips">${chips}</div>` : ''}
    <div class="row foot">${badge}${days}${np ? `<a class="tag" href="#/thread/${encodeURIComponent(sc.id)}" title="Archivierte Posts lesen">📖 ${np}</a>` : ''}<span class="spacer"></span>${btn}</div>
  </article>`;
}

function viewScenes() {
  let items = M.live(S.scenes).map((sc) => ({ sc, I: M.sceneInfo(sc, L) }));
  const f = ui.sceneFilter;
  items = items.filter((x) => f === 'all' || (f === 'open' ? x.I.state !== 'done' : x.I.state === f));
  if (ui.sceneChar) items = items.filter((x) => x.I.parts.some((c) => c.id === ui.sceneChar));
  if (ui.scenePartner) items = items.filter((x) => x.I.partners.some((p) => p.id === ui.scenePartner));
  if (ui.sceneForum) items = items.filter((x) => x.sc.forumId === ui.sceneForum);

  const sorts = {
    lastPost: (a, b) => (b.I.days ?? -1) - (a.I.days ?? -1),
    title: (a, b) => cmp(a.sc.title, b.sc.title),
    ingame: (a, b) => cmp(a.sc.ingameDate, b.sc.ingameDate),
    created: (a, b) => cmp(b.sc.createdAt, a.sc.createdAt),
  };
  items.sort(sorts[ui.sceneSort] || sorts.lastPost);

  const NONE = (label) => [{ key: '_', label, rank: 9 }];
  const groupers = {
    char: (x) => x.I.mine.length ? x.I.mine.map((c) => ({ key: c.id, label: c.name, color: colorOf(L.player(c)) })) : NONE('Ohne eigenen Charakter'),
    partner: (x) => x.I.partners.length ? x.I.partners.map((p) => ({ key: p.id, label: p.name, color: colorOf(p) })) : NONE('Ohne Partner'),
    forum: (x) => x.I.forum ? [{ key: x.I.forum.id, label: x.I.forum.name, sub: x.I.forum.ingameDate ? `Ingame: ${x.I.forum.ingameDate}` : '' }] : NONE('Ohne Forum'),
    location: (x) => x.sc.location ? [{ key: x.sc.location, label: x.sc.location }] : NONE('Ohne Ort'),
    state: (x) => [{ key: x.I.state, label: M.SCENE_STATE[x.I.state], rank: { mine: 0, waiting: 1, done: 2 }[x.I.state] }],
  };

  const myChars = [...L.chars.values()].filter(L.isMineChar).sort(byName);
  const partners = [...L.people.values()].filter((p) => !p.isMe).sort(byName);
  const forums = [...L.forums.values()].sort(byName);
  const activeFilters = [ui.sceneChar, ui.scenePartner, ui.sceneForum].filter(Boolean).length;

  const toolbar = `
  <div class="toolbar">
    ${seg('sceneFilter', [['open', 'Offen'], ['mine', 'Ich dran'], ['waiting', 'Warte'], ['done', 'Erledigt'], ['all', 'Alle']], f)}
    <details class="filters" ${activeFilters ? 'open' : ''}>
      <summary>Filter, Gruppierung & Sortierung${activeFilters ? ` (${activeFilters} Filter aktiv)` : ''}</summary>
      <div class="filtergrid">
        <label>Gruppieren nach ${select('sceneGroup', [['none', 'nicht gruppieren'], ['char', 'meinem Charakter'], ['partner', 'Postingpartner'], ['forum', 'Forum'], ['location', 'Ort'], ['state', 'Status']], ui.sceneGroup)}</label>
        <label>Sortieren nach ${select('sceneSort', [['lastPost', 'längste Wartezeit'], ['title', 'Titel'], ['ingame', 'Ingame-Datum'], ['created', 'neueste zuerst']], ui.sceneSort)}</label>
        <label>Mein Charakter ${select('sceneChar', [['', 'alle'], ...myChars.map((c) => [c.id, c.name])], ui.sceneChar)}</label>
        <label>Postingpartner ${select('scenePartner', [['', 'alle'], ...partners.map((p) => [p.id, p.name])], ui.scenePartner)}</label>
        ${forums.length > 1 ? `<label>Forum ${select('sceneForum', [['', 'alle'], ...forums.map((x) => [x.id, x.name])], ui.sceneForum)}</label>` : ''}
      </div>
    </details>
  </div>`;

  const list = !items.length ? `<div class="empty">Keine Szenen ${f === 'all' && !activeFilters ? 'vorhanden' : 'mit diesen Filtern'}.</div>`
    : ui.sceneGroup !== 'none' && groupers[ui.sceneGroup] ? renderGroups(items, groupers[ui.sceneGroup], (x) => sceneCard(x.sc))
    : items.map((x) => sceneCard(x.sc)).join('');

  return { title: `Szenen (${items.length})`, html: toolbar + list + `<button class="fab" data-act="newScene" title="Neue Szene">+</button>` };
}

async function advanceScene(id) {
  const sc = find('scenes', id);
  if (!sc) return;
  const before = M.sceneInfo(sc, L);
  const prev = { turnId: sc.turnId, lastPostAt: sc.lastPostAt };
  let post = null, draftBefore = null;

  // Eigener Post: nachfragen, ob er archiviert werden soll
  if (before.state === 'mine' && S.settings.askOnPost !== false) {
    const res = await postedDialog(sc, before);
    if (!res) return; // abgebrochen
    const responseDays = M.daysSince(sc.lastPostAt);
    if (res.draftId) {
      post = find('posts', res.draftId);
      draftBefore = { ...post };
      Object.assign(post, { status: 'posted', writtenAt: M.now(), characterId: before.current.id, responseDays, updatedAt: M.now() });
    } else if (res.text || res.chars) {
      post = M.upsert(S, 'posts', { status: 'posted', sceneId: sc.id, characterId: before.current.id, writtenAt: M.now(), text: res.text || '', manualChars: res.text?.trim() ? null : res.chars, responseDays });
    }
  }

  M.advance(sc, L);
  const I = M.sceneInfo(sc, M.index(S));
  let msg = I.state === 'mine' ? `Du bist dran (${I.current.name})` : `Jetzt dran: ${I.current?.name}`;
  if (post) msg = 'Archiviert · ' + msg;
  await commit(msg, async () => {
    Object.assign(sc, prev, { updatedAt: M.now() });
    if (draftBefore) Object.assign(post, draftBefore, { updatedAt: M.now() });
    else if (post) S.posts = S.posts.filter((p) => p !== post);
    await commit('Rückgängig gemacht');
  });
}

function sceneMenu(id) {
  const sc = find('scenes', id);
  if (!sc) return;
  const url = sc.url && safeUrl(sc.url);
  openSheet(sc.title || 'Szene', [
    { label: 'Bearbeiten', fn: () => openSceneForm(sc) },
    url && { label: 'Thread im Forum öffnen ↗', fn: () => window.open(url, '_blank', 'noopener') },
    { label: `Archivierte Posts lesen (${L.scenePosts.get(id) || 0})`, fn: () => { location.hash = `#/thread/${encodeURIComponent(id)}`; } },
    { label: 'Entwurf für diese Szene schreiben', fn: () => newPost({ status: 'draft', scene: id }) },
    { label: 'Post nachtragen (Archiv)', fn: () => newPost({ status: 'posted', scene: id }) },
    sc.status === 'done'
      ? { label: 'Wieder öffnen', fn: () => { M.upsert(S, 'scenes', { id, status: 'open' }); commit('Szene wieder offen'); } }
      : { label: 'Als erledigt markieren', fn: () => { M.upsert(S, 'scenes', { id, status: 'done' }); commit('Szene erledigt', () => { M.upsert(S, 'scenes', { id, status: 'open' }); commit(); }); } },
    { label: 'Löschen', danger: true, fn: () => { if (confirm('Szene wirklich löschen?')) { M.remove(S, 'scenes', id); commit('Szene gelöscht'); } } },
  ]);
}

// ---------- Charaktere ----------
function charStats() {
  const m = new Map();
  for (const sc of M.live(S.scenes)) {
    const I = M.sceneInfo(sc, L);
    if (I.state === 'done') continue;
    for (const c of I.parts) {
      const s = m.get(c.id) || { open: 0, turn: 0 };
      s.open++;
      if (I.current === c) s.turn++;
      m.set(c.id, s);
    }
  }
  return m;
}

function charCard(c, stats) {
  const p = L.player(c);
  const f = L.forums.get(c.forumId);
  const st = stats.get(c.id) || { open: 0, turn: 0 };
  return `
  <a class="card char" href="#/charakter/${encodeURIComponent(c.id)}" style="--c:${h(colorOf(p))}">
    ${avatar(c)}
    <div class="grow">
      <div class="name">${h(c.name)} ${c.status && c.status !== 'active' ? `<span class="tag">${h(M.CHAR_STATUS[c.status])}</span>` : ''}</div>
      <div class="meta">${[p?.name, f?.name, c.location].filter(Boolean).map(h).join(' · ')}</div>
    </div>
    <div class="counts">${st.open ? `<span>${st.open} offen</span>` : ''}${st.turn && L.isMineChar(c) ? `<span class="mine">${st.turn} dran</span>` : ''}</div>
  </a>`;
}

function viewChars() {
  const stats = charStats();
  const q = ui.charSearch.trim().toLowerCase();
  let items = [...L.chars.values()];
  if (ui.charStatus !== 'all') items = items.filter((c) => (c.status || 'active') === ui.charStatus);
  if (ui.charPlayer === 'me') items = items.filter(L.isMineChar);
  else if (ui.charPlayer === 'others') items = items.filter((c) => !L.isMineChar(c));
  else if (ui.charPlayer) items = items.filter((c) => c.playerId === ui.charPlayer);
  if (q) items = items.filter((c) => [c.name, c.location, c.group, c.notes, L.player(c)?.name, ...Object.values(c.extra || {})].some((v) => String(v ?? '').toLowerCase().includes(q)));

  const sorts = {
    name: byName,
    location: (a, b) => cmp(a.location, b.location) || byName(a, b),
    player: (a, b) => cmp(L.player(a)?.name, L.player(b)?.name) || byName(a, b),
    open: (a, b) => (stats.get(b.id)?.open || 0) - (stats.get(a.id)?.open || 0) || byName(a, b),
    created: (a, b) => cmp(b.createdAt, a.createdAt),
  };
  items.sort(sorts[ui.charSort] || byName);

  const extraFields = S.settings.fields.characters;
  const NONE = (label) => [{ key: '_', label, rank: 9 }];
  const groupers = {
    player: (c) => { const p = L.player(c); return p ? [{ key: p.id, label: p.name, color: colorOf(p), rank: p.isMe ? 0 : 1 }] : NONE('Ohne Spieler'); },
    forum: (c) => { const f = L.forums.get(c.forumId); return f ? [{ key: f.id, label: f.name, sub: f.ingameDate ? `Ingame: ${f.ingameDate}` : '' }] : NONE('Ohne Forum'); },
    location: (c) => c.location ? [{ key: c.location, label: c.location }] : NONE('Ohne Ort'),
    group: (c) => c.group ? [{ key: c.group, label: c.group }] : NONE('Ohne Gruppe'),
    status: (c) => [{ key: c.status || 'active', label: M.CHAR_STATUS[c.status || 'active'], rank: ['active', 'paused', 'inactive'].indexOf(c.status || 'active') }],
  };
  for (const fd of extraFields) {
    groupers['x:' + fd.id] = (c) => { const v = c.extra?.[fd.id]; return v !== undefined && v !== null && v !== '' ? [{ key: String(v), label: String(v) }] : NONE(`Ohne ${fd.label}`); };
  }

  const people = [...L.people.values()].sort((a, b) => (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || byName(a, b));
  const toolbar = `
  <div class="toolbar">
    <input class="search" type="search" placeholder="Suchen …" value="${h(ui.charSearch)}" data-ui-input="charSearch">
    <details class="filters">
      <summary>Filter, Gruppierung & Sortierung</summary>
      <div class="filtergrid">
        <label>Gruppieren nach ${select('charGroup', [['none', 'nicht gruppieren'], ['player', 'Spieler'], ['forum', 'Forum'], ['location', 'Ort'], ['group', 'Gruppe/Rolle'], ['status', 'Status'], ...extraFields.map((x) => ['x:' + x.id, x.label])], ui.charGroup)}</label>
        <label>Sortieren nach ${select('charSort', [['name', 'Name'], ['player', 'Spieler'], ['location', 'Ort'], ['open', 'offene Szenen'], ['created', 'neueste zuerst']], ui.charSort)}</label>
        <label>Spieler ${select('charPlayer', [['', 'alle'], ['me', 'nur meine'], ['others', 'nur andere'], ...people.filter((p) => !p.isMe).map((p) => [p.id, p.name])], ui.charPlayer)}</label>
        <label>Status ${select('charStatus', [['active', 'aktiv'], ['paused', 'pausiert'], ['inactive', 'inaktiv'], ['all', 'alle']], ui.charStatus)}</label>
      </div>
    </details>
  </div>`;

  const card = (c) => charCard(c, stats);
  const list = !items.length ? `<div class="empty">${L.chars.size ? 'Keine Treffer.' : 'Noch keine Charaktere.'}</div>`
    : ui.charGroup !== 'none' && groupers[ui.charGroup] ? renderGroups(items, groupers[ui.charGroup], card)
    : items.map(card).join('');

  return { title: `Charaktere (${items.length})`, html: toolbar + list + `<button class="fab" data-act="newChar" title="Neuer Charakter">+</button>` };
}

function viewCharDetail(r) {
  const c = L.chars.get(r.id);
  if (!c) return { title: 'Nicht gefunden', tab: 'charaktere', html: `<div class="empty">Charakter nicht gefunden. <a href="#/charaktere">Zur Liste</a></div>` };
  const p = L.player(c);
  const f = L.forums.get(c.forumId);
  const rows = [
    ['Spieler', p ? `<i class="dot" style="--c:${h(colorOf(p))}"></i> ${h(p.name)}` : '—'],
    ['Forum', f ? h(f.name) + (f.ingameDate ? ` <span class="muted">(Ingame: ${h(f.ingameDate)})</span>` : '') : ''],
    ['Ort', h(c.location)],
    ['Gruppe/Rolle', h(c.group)],
    ['Status', h(M.CHAR_STATUS[c.status || 'active'])],
    ...S.settings.fields.characters.map((fd) => [h(fd.label), extraValueHtml(fd, c.extra?.[fd.id])]),
    ['Posts', (() => {
      const ps = livePosts().filter((p) => p.status === 'posted' && p.characterId === c.id).map(postItem);
      if (!ps.length) return '';
      const wc = ps.filter((i) => i.chars > 0);
      const avg = wc.length ? Math.round(wc.reduce((a, i) => a + i.chars, 0) / wc.length) : null;
      return `<a href="#/posts" data-act="go" data-to="#/posts" data-patch='${h(JSON.stringify({ postsTab: 'stats', statWho: 'all', statChar: c.id }))}'>${ps.length} archiviert · Ø ${fmtNum(avg)} Zeichen ›</a>`;
    })()],
    ['Profil', c.profileUrl && safeUrl(c.profileUrl) ? `<a href="${h(safeUrl(c.profileUrl))}" target="_blank" rel="noopener noreferrer">Im Forum öffnen ↗</a>` : ''],
    ['Notizen', h(c.notes)],
  ].filter(([, v]) => v);

  const scenes = M.live(S.scenes).filter((sc) => (sc.participants || []).includes(c.id)).map((sc) => ({ sc, I: M.sceneInfo(sc, L) }));
  const open = scenes.filter((x) => x.I.state !== 'done').sort((a, b) => (a.I.state === 'mine' ? 0 : 1) - (b.I.state === 'mine' ? 0 : 1) || (b.I.days ?? -1) - (a.I.days ?? -1));
  const done = scenes.filter((x) => x.I.state === 'done');

  return {
    title: c.name, tab: 'charaktere',
    actions: `<button class="btn small" data-act="editChar" data-id="${c.id}">Bearbeiten</button>`,
    html: `
    <div class="card char" style="--c:${h(colorOf(p))}">${avatar(c, 'big')}<div class="grow"><div class="name" style="font-size:20px">${h(c.name)}</div><div class="meta">${h(p?.name || '')}</div></div></div>
    <div class="card"><dl class="fields">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>
    <div class="row"><h2 class="section-title grow">Offene Szenen (${open.length})</h2><button class="btn small" data-act="newScene" data-char="${c.id}">+ Szene</button></div>
    ${open.map((x) => sceneCard(x.sc)).join('') || '<div class="empty">Keine offenen Szenen.</div>'}
    ${done.length ? `<details><summary class="section-title" style="cursor:pointer">Erledigte Szenen (${done.length})</summary>${done.map((x) => sceneCard(x.sc)).join('')}</details>` : ''}
    <p><a href="#/charaktere">← Alle Charaktere</a></p>`,
  };
}

function extraValueHtml(fd, v) {
  if (v === undefined || v === null || v === '') return '';
  if (fd.type === 'url') { const u = safeUrl(v); return u ? `<a href="${h(u)}" target="_blank" rel="noopener noreferrer">${h(v)}</a>` : h(v); }
  if (fd.type === 'date') return h(new Date(v).toLocaleDateString('de-DE'));
  return h(v);
}

// ---------- Posts: Entwürfe, Archiv, Leseansicht ----------
const livePosts = () => M.live(S.posts);
function postItem(p) { const n = M.postCount(p, S); return { p, date: new Date(p.writtenAt || p.createdAt), chars: n.chars, words: n.words }; }
const sceneTitle = (id) => { const sc = find('scenes', id); return sc ? sc.title || 'Ohne Titel' : 'Ohne Szene'; };
function countLabel(p) { const n = M.postCount(p, S); return `${fmtNum(n.chars)} Zeichen${n.words != null ? ` · ${fmtNum(n.words)} Wörter` : ''}`; }
const posts_ = (n) => `${fmtNum(n)} ${n === 1 ? 'Post' : 'Posts'}`;
function compact(n) { return n >= 10000 ? `${(n / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })}k` : fmtNum(n); }
function fmtDays(d) { return d < 1 ? '< 1 Tag' : `${d.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Tage`; }

function whoOptions() {
  return [['me', 'meine Posts'], ['all', 'alle Posts'], ...[...L.people.values()].filter((p) => !p.isMe).sort(byName).map((p) => [p.id, `Posts von ${p.name}`])];
}
function charOptionsFor(who) {
  let cs = [...L.chars.values()];
  if (who === 'me') cs = cs.filter(L.isMineChar);
  else if (who !== 'all') cs = cs.filter((c) => c.playerId === who);
  return [['', 'alle Charaktere'], ...cs.sort(byName).map((c) => [c.id, c.name])];
}
function filterWho(posts, who, charId) {
  return posts.filter((p) => {
    if (charId) return p.characterId === charId;
    const c = L.chars.get(p.characterId);
    if (who === 'me') return !!c && L.isMineChar(c);
    if (who === 'all') return true;
    return c?.playerId === who;
  });
}

function viewPosts() {
  const tab = ui.postsTab;
  let body = '', fab = '';
  if (tab === 'archive') { body = archiveList(); fab = '<button class="fab" data-act="newPost" data-status="posted" title="Post nachtragen">+</button>'; }
  else if (tab === 'stats') body = statsView();
  else { body = draftsList(); fab = '<button class="fab" data-act="newPost" data-status="draft" title="Neuer Entwurf">+</button>'; }
  return { title: 'Posts', html: `<div class="toolbar">${seg('postsTab', [['drafts', 'Entwürfe'], ['archive', 'Archiv'], ['stats', 'Statistik']], tab)}</div>${body}${fab}` };
}

function draftsList() {
  const drafts = livePosts().filter((p) => p.status === 'draft').sort((a, b) => cmp(b.updatedAt, a.updatedAt));
  if (!drafts.length) return `<div class="empty">Keine Entwürfe.<br><small>Hier schreibst du Posts, auch offline, und kopierst sie später ins Forum.</small><br><br><button class="btn primary" data-act="newPost" data-status="draft">Neuen Entwurf beginnen</button></div>`;
  return drafts.map((p) => {
    const c = L.chars.get(p.characterId);
    return `<a class="card postcard" href="#/post/${encodeURIComponent(p.id)}">
      <div class="row nowrap">${c ? avatar(c, 'mini') : ''}<div class="grow"><b>${h(sceneTitle(p.sceneId))}</b>
      <div class="meta">${h(c?.name || '—')} · ${countLabel(p)}</div></div></div>
      ${p.text ? `<div class="preview">${h(snippet(p.text))}</div>` : ''}
      <small>zuletzt bearbeitet ${fmtDateTime(p.updatedAt)}</small></a>`;
  }).join('');
}

function postRow(p) {
  const c = L.chars.get(p.characterId);
  return `<a class="card postrow" href="#/post/${encodeURIComponent(p.id)}">
    ${c ? avatar(c, 'mini') : '<span class="avatar ph mini">?</span>'}
    <div class="grow"><div><b>${h(c?.name || 'Unbekannt')}</b> <span class="muted">· ${fmtDateTime(p.writtenAt)}</span></div>
    <div class="preview one ${p.text ? '' : 'muted'}">${p.text ? h(snippet(p.text, 90)) : 'nur Zeichenanzahl'}</div></div>
    <span class="num">${fmtNum(M.postCount(p, S).chars)}</span></a>`;
}

function archiveList() {
  const posts = filterWho(livePosts().filter((p) => p.status === 'posted'), ui.arcWho, ui.arcChar).sort((a, b) => cmp(b.writtenAt, a.writtenAt));
  const toolbar = `<details class="filters" ${ui.arcChar || ui.arcWho !== 'me' ? 'open' : ''}><summary>Filter & Gruppierung</summary><div class="filtergrid">
    <label>Wessen ${select('arcWho', whoOptions(), ui.arcWho)}</label>
    <label>Charakter ${select('arcChar', charOptionsFor(ui.arcWho), ui.arcChar)}</label>
    <label>Gruppieren nach ${select('arcGroup', [['scene', 'Szene'], ['month', 'Monat'], ['char', 'Charakter'], ['none', 'nicht gruppieren']], ui.arcGroup)}</label>
  </div></details>`;
  if (!posts.length) return toolbar + `<div class="empty">Keine archivierten Posts${ui.arcWho === 'me' && !ui.arcChar ? '' : ' für diese Auswahl'}.<br><small>Posts landen hier, wenn du bei „Gepostet ✓“ Text oder Zeichenzahl angibst, einen Entwurf als gepostet markierst oder über + einen Post nachträgst. Auch Posts deiner Partner kannst du so archivieren.</small></div>`;
  const NONE = (label) => [{ key: '_', label, rank: 9 }];
  const groupers = {
    scene: (p) => { const sc = find('scenes', p.sceneId); return sc ? [{ key: sc.id, label: sc.title || 'Ohne Titel', href: `#/thread/${encodeURIComponent(sc.id)}` }] : NONE('Ohne Szene'); },
    month: (p) => { const d = new Date(p.writtenAt); return [{ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), rank: -(d.getFullYear() * 12 + d.getMonth()) }]; },
    char: (p) => { const c = L.chars.get(p.characterId); return c ? [{ key: c.id, label: c.name, color: colorOf(L.player(c)) }] : NONE('Unbekannt'); },
  };
  const list = groupers[ui.arcGroup] ? renderGroups(posts, groupers[ui.arcGroup], postRow) : posts.map(postRow).join('');
  return `${toolbar}<p class="muted"><small>${posts.length} Posts · ${fmtNum(posts.reduce((a, p) => a + M.postCount(p, S).chars, 0))} Zeichen</small></p>${list}`;
}

// Speichern beim Tippen: verzögert, damit nicht bei jedem Buchstaben geschrieben wird
let saveTimer = null;
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = null; saveState(S); }, 500); }
async function flushPostSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; await saveState(S); } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPostSave(); });

function charSelectOptions(sceneId, selected) {
  const sc = find('scenes', sceneId);
  const inScene = sc ? (sc.participants || []).map((id) => L.chars.get(id)).filter(Boolean) : [];
  const rest = [...L.chars.values()].filter((c) => !inScene.includes(c)).sort((a, b) => (L.isMineChar(b) ? 1 : 0) - (L.isMineChar(a) ? 1 : 0) || byName(a, b));
  const o = (c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${h(c.name)}${L.isMineChar(c) ? '' : ` (${h(L.player(c)?.name || '?')})`}</option>`;
  return (!selected || !L.chars.has(selected) ? '<option value="" selected>— Charakter wählen —</option>' : '')
    + (inScene.length ? `<optgroup label="In der Szene">${inScene.map(o).join('')}</optgroup>` : '')
    + (rest.length ? `<optgroup label="${inScene.length ? 'Andere' : 'Charaktere'}">${rest.map(o).join('')}</optgroup>` : '');
}

function viewPostEditor(r) {
  const p = S.posts.find((x) => x.id === r.id && !x.deletedAt);
  if (!p) return { title: 'Nicht gefunden', tab: 'posts', html: '<div class="empty">Post nicht gefunden. <a href="#/posts">Zurück</a></div>' };
  const scenes = M.live(S.scenes).map((sc) => ({ sc, I: M.sceneInfo(sc, L) }));
  const open = scenes.filter((x) => x.I.state !== 'done').sort((a, b) => cmp(a.sc.title, b.sc.title));
  const done = scenes.filter((x) => x.I.state === 'done').sort((a, b) => cmp(a.sc.title, b.sc.title));
  const opt = (x) => `<option value="${x.sc.id}" ${x.sc.id === p.sceneId ? 'selected' : ''}>${h(x.sc.title || 'Ohne Titel')}</option>`;
  const isDraft = p.status === 'draft';
  return {
    title: isDraft ? 'Entwurf' : 'Archivierter Post', tab: 'posts',
    actions: `<button class="btn small" data-act="copyPost" data-id="${p.id}">Text kopieren</button>`,
    html: `
    <div class="editor">
      <div class="filtergrid">
        <label>Szene <select id="pe_scene"><option value="">— ohne Szene —</option>
          ${open.length ? `<optgroup label="Offen">${open.map(opt).join('')}</optgroup>` : ''}
          ${done.length ? `<optgroup label="Erledigt">${done.map(opt).join('')}</optgroup>` : ''}</select></label>
        <label>Charakter <select id="pe_char">${charSelectOptions(p.sceneId, p.characterId)}</select></label>
        <label>${isDraft ? 'Begonnen am' : 'Gepostet am'} <input type="datetime-local" id="pe_date" value="${toDateTimeInput(p.writtenAt)}"></label>
        <label>Status <select id="pe_status"><option value="draft" ${isDraft ? 'selected' : ''}>Entwurf</option><option value="posted" ${isDraft ? '' : 'selected'}>Gepostet (Archiv)</option></select></label>
      </div>
      <div class="seg" style="margin-top:10px"><button type="button" class="on" id="pe_tab_write">Text</button><button type="button" id="pe_tab_preview">Vorschau</button></div>
      <textarea id="pe_text" placeholder="${isDraft ? 'Hier schreiben …' : 'Post hier einfügen …'}">${h(p.text || '')}</textarea>
      <div class="card posttext preview-box" id="pe_preview" hidden></div>
      <div class="row counter"><span id="pe_count">${countLabel(p)}</span><span class="spacer"></span><small id="pe_saved"></small></div>
      <label class="manual" id="pe_manualbox" ${(p.text || '').trim() ? 'hidden' : ''}>Ohne Text: Zeichenanzahl direkt eintragen
        <input type="number" id="pe_manual" min="0" inputmode="numeric" value="${h(p.manualChars ?? '')}"></label>
      <div class="row" style="margin-top:12px">
        ${isDraft ? `<button class="btn primary" data-act="markPosted" data-id="${p.id}">Als gepostet markieren</button>` : ''}
        ${p.sceneId && find('scenes', p.sceneId) ? `<a class="btn" href="#/thread/${encodeURIComponent(p.sceneId)}">Szene lesen</a>` : ''}
        <span class="spacer"></span><button class="btn danger" data-act="deletePost" data-id="${p.id}">Löschen</button>
      </div>
      <p><a href="#/posts">← Zu den Posts</a></p>
    </div>`,
    after: () => bindEditor(p),
  };
}

function bindEditor(p) {
  const $ = (id) => document.getElementById(id);
  const touch = () => { p.updatedAt = M.now(); scheduleSave(); $('pe_saved').textContent = 'gespeichert'; };
  const showPreview = (on) => {
    $('pe_tab_write').classList.toggle('on', !on);
    $('pe_tab_preview').classList.toggle('on', on);
    $('pe_text').hidden = on;
    $('pe_preview').hidden = !on;
    if (on) $('pe_preview').innerHTML = p.text?.trim() ? renderPost(p.text) : '<span class="muted">Noch kein Text.</span>';
  };
  $('pe_tab_write').addEventListener('click', () => showPreview(false));
  $('pe_tab_preview').addEventListener('click', () => showPreview(true));
  $('pe_text').addEventListener('input', (e) => {
    p.text = e.target.value;
    $('pe_count').textContent = countLabel(p);
    $('pe_manualbox').hidden = !!p.text.trim();
    touch();
  });
  $('pe_manual').addEventListener('input', (e) => { p.manualChars = e.target.value === '' ? null : Number(e.target.value); $('pe_count').textContent = countLabel(p); touch(); });
  $('pe_scene').addEventListener('change', (e) => { p.sceneId = e.target.value; $('pe_char').innerHTML = charSelectOptions(p.sceneId, p.characterId); touch(); });
  $('pe_char').addEventListener('change', (e) => { p.characterId = e.target.value; touch(); });
  $('pe_date').addEventListener('change', (e) => { p.writtenAt = fromDateTimeInput(e.target.value) || p.writtenAt; touch(); });
  $('pe_status').addEventListener('change', async (e) => { p.status = e.target.value; touch(); await flushPostSave(); render(); });
}

function newPost(d) {
  const sc = d.scene && find('scenes', d.scene);
  let charId = d.char || '';
  if (!charId && sc) { const I = M.sceneInfo(sc, L); charId = (I.mine[0] || I.current)?.id || ''; }
  if (!charId) charId = [...L.chars.values()].filter(L.isMineChar).sort(byName)[0]?.id || '';
  const p = M.upsert(S, 'posts', { status: d.status || 'draft', sceneId: d.scene || '', characterId: charId, writtenAt: M.now(), text: '', manualChars: null });
  location.hash = `#/post/${encodeURIComponent(p.id)}`;
}

async function markPosted(id) {
  const p = find('posts', id);
  if (!p) return;
  if (!(p.text || '').trim() && !p.manualChars) return toast('Der Entwurf ist noch leer');
  await flushPostSave();
  Object.assign(p, { status: 'posted', writtenAt: M.now(), updatedAt: M.now() });
  let msg = 'Im Archiv gespeichert';
  const sc = find('scenes', p.sceneId);
  if (sc && sc.status !== 'done') {
    const I = M.sceneInfo(sc, L);
    if (I.current?.id === p.characterId) {
      p.responseDays = M.daysSince(sc.lastPostAt);
      M.advance(sc, L);
      msg += ` · jetzt dran: ${M.sceneInfo(sc, M.index(S)).current?.name}`;
    }
  }
  ui.postsTab = 'archive';
  saveUi();
  location.hash = '#/posts';
  await commit(msg);
}

function viewThread(r) {
  const sc = find('scenes', r.id);
  if (!sc) return { title: 'Nicht gefunden', tab: 'szenen', html: '<div class="empty">Szene nicht gefunden.</div>' };
  const I = M.sceneInfo(sc, L);
  const posts = livePosts().filter((p) => p.sceneId === sc.id && p.status === 'posted').sort((a, b) => cmp(a.writtenAt, b.writtenAt));
  const total = posts.reduce((a, p) => a + M.postCount(p, S).chars, 0);
  const url = sc.url && safeUrl(sc.url);
  return {
    title: sc.title || 'Szene', tab: 'szenen',
    actions: `<button class="btn small" data-act="newPost" data-status="posted" data-scene="${sc.id}">+ Post</button>`,
    html: `
    <div class="card">
      <div class="meta">${[I.forum?.name, sc.location, sc.ingameDate].filter(Boolean).map(h).join(' · ')}</div>
      <div class="chips">${I.parts.map((c) => charChip(c, false)).join('')}</div>
      <div class="meta">${posts.length} Posts · ${fmtNum(total)} Zeichen${url ? ` · <a href="${h(url)}" target="_blank" rel="noopener noreferrer">Thread im Forum ↗</a>` : ''}</div>
    </div>
    ${posts.map((p) => {
      const c = L.chars.get(p.characterId);
      return `<article class="card threadpost" style="--c:${h(colorOf(L.player(c)))}">
        <div class="row nowrap">${c ? avatar(c, 'mini') : ''}<div class="grow"><b>${h(c?.name || 'Unbekannt')}</b>
          <div class="meta">${fmtDateTime(p.writtenAt)} · ${countLabel(p)}</div></div>
          <a class="icon-btn" href="#/post/${encodeURIComponent(p.id)}" title="Bearbeiten">✎</a></div>
        ${p.text ? `<div class="posttext">${renderPost(p.text)}</div>` : '<p class="muted"><small>Nur die Zeichenanzahl ist erfasst.</small></p>'}
      </article>`;
    }).join('') || '<div class="empty">Für diese Szene sind noch keine Posts archiviert.</div>'}`,
  };
}

// ---------- Statistik ----------
function barChart(data, every = 1) {
  const max = ST.niceMax(Math.max(0, ...data.map((d) => d.value)));
  const half = max / 2;
  return `
  <div class="chart">
    <div class="chart-tip" aria-live="polite">Für Details auf einen Balken tippen</div>
    <div class="plot">
      <div class="grid" style="bottom:100%"><span>${compact(max)}</span></div>
      ${Number.isInteger(half) ? `<div class="grid" style="bottom:50%"><span>${compact(half)}</span></div>` : ''}
      <div class="grid base" style="bottom:0"></div>
      <div class="bars">${data.map((d) => `<button type="button" class="bar" data-tip="${h(d.tip)}" aria-label="${h(d.tip)}"><i style="height:${((d.value / max) * 100).toFixed(2)}%"></i></button>`).join('')}</div>
    </div>
    <div class="xlabels">${data.map((d, i) => `<span>${i % every === 0 ? h(d.label) : ''}</span>`).join('')}</div>
  </div>`;
}
function dataTable(head, rows) {
  return `<details class="tableview"><summary>Als Tabelle anzeigen</summary><table><thead><tr>${head.map((x) => `<th>${h(x)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
}

function statsView() {
  const who = ui.statWho, ch = ui.statChar;
  const now = new Date();
  const from = { all: null, '30d': new Date(now - 30 * 864e5), '12m': new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()), year: new Date(now.getFullYear(), 0, 1) }[ui.statRange];
  const items = filterWho(livePosts().filter((p) => p.status === 'posted'), who, ch)
    .map(postItem).filter((i) => !isNaN(i.date) && (!from || i.date >= from)).sort((a, b) => a.date - b.date);

  const filters = `<details class="filters" ${who !== 'me' || ch || ui.statRange !== 'all' ? 'open' : ''}><summary>Auswahl: ${h(whoOptions().find((o) => o[0] === who)?.[1] || '')}${ch ? ` · ${h(L.chars.get(ch)?.name || '')}` : ''}</summary><div class="filtergrid">
    <label>Wessen ${select('statWho', whoOptions(), who)}</label>
    <label>Charakter ${select('statChar', charOptionsFor(who), ch)}</label>
    <label>Zeitraum ${select('statRange', [['all', 'gesamt'], ['30d', 'letzte 30 Tage'], ['12m', 'letzte 12 Monate'], ['year', 'dieses Jahr']], ui.statRange)}</label>
  </div></details>`;
  if (!items.length) return filters + `<div class="empty">Noch keine Daten für diese Auswahl.<br><small>Die Statistik zählt archivierte Posts. Gib bei „Gepostet ✓“ den Text oder die Zeichenanzahl an, oder trage alte Posts unter Archiv → + nach.</small></div>`;

  const s = ST.summary(items);
  let html = filters + `
  <div class="stats four">
    <div class="stat"><b>${fmtNum(s.posts)}</b><span>Posts</span></div>
    <div class="stat"><b>${compact(s.chars)}</b><span>Zeichen gesamt</span></div>
    <div class="stat"><b>${fmtNum(s.avg)}</b><span>Ø Zeichen pro Post</span></div>
    <div class="stat"><b>${s.avgResponse == null ? '–' : fmtDays(s.avgResponse)}</b><span>Ø Antwortzeit</span></div>
  </div>`;

  // Durchschnitt über die letzten N Posts
  const rows = s.lastN.filter((x) => s.withChars > x.k); // "letzte N" nur, wenn es mehr als N gibt (sonst = alle)
  html += `<h2 class="section-title">Durchschnittliche Zeichen</h2><div class="table">
    <div class="tr head"><span class="grow">Posts</span><span class="num">Ø Zeichen</span></div>
    ${rows.map((x) => `<div class="tr"><span class="grow">letzte ${x.k}</span><span class="num">${fmtNum(x.avg)}</span></div>`).join('')}
    <div class="tr"><span class="grow">alle (${fmtNum(s.withChars)})</span><span class="num">${fmtNum(s.avg)}</span></div>
    ${s.avgWords != null ? `<div class="tr"><span class="grow">Ø Wörter pro Post<br><small>aus ${posts_(s.withWords)} mit gespeichertem Text</small></span><span class="num">${fmtNum(s.avgWords)}</span></div>` : ''}
  </div>`;

  // Verlauf
  const tl = ST.timeline(items, ui.statPeriod);
  const metric = ui.statMetric;
  const data = tl.map((b) => ({ label: b.label, value: metric === 'chars' ? b.chars : b.posts, tip: `${b.long}: ${posts_(b.posts)} · ${fmtNum(b.chars)} Zeichen` }));
  html += `<h2 class="section-title">Verlauf</h2>
    ${seg('statPeriod', Object.entries(ST.PERIODS), ui.statPeriod)}
    <div class="row" style="margin:8px 0">${seg('statMetric', [['posts', 'Anzahl Posts'], ['chars', 'Zeichen']], metric)}</div>
    <div class="card">${barChart(data, Math.ceil(data.length / 6))}
    ${dataTable(['Zeitraum', 'Posts', 'Zeichen'], tl.slice().reverse().map((b) => [b.long, fmtNum(b.posts), fmtNum(b.chars)]))}</div>`;

  // pro Charakter
  if (!ch) {
    const per = new Map();
    for (const i of items) {
      const e = per.get(i.p.characterId) || { posts: 0, chars: 0, withChars: 0, last: null };
      e.posts++; e.chars += i.chars; if (i.chars > 0) e.withChars++; e.last = i.date;
      per.set(i.p.characterId, e);
    }
    const list = [...per.entries()].sort((a, b) => b[1].posts - a[1].posts);
    html += `<h2 class="section-title">Pro Charakter</h2><div class="table">
      <div class="tr head"><span class="grow">Charakter</span><span class="num">Posts</span><span class="num">Ø Zeichen</span></div>
      ${list.map(([id, e]) => { const c = L.chars.get(id); return `<a class="tr" data-act="setUi" data-key="statChar" data-val="${h(id)}">
        ${c ? `<i class="dot" style="--c:${h(colorOf(L.player(c)))}"></i>` : ''}<span class="grow">${h(c?.name || 'Unbekannt')}<br><small>zuletzt ${e.last.toLocaleDateString('de-DE')}</small></span>
        <span class="num">${fmtNum(e.posts)}</span><span class="num">${fmtNum(e.withChars ? Math.round(e.chars / e.withChars) : null)}</span></a>`; }).join('')}
    </div>`;
  }

  // Wochentage
  html += `<h2 class="section-title">Wochentage</h2><div class="card">
    ${barChart(s.weekdays.map((v, i) => ({ label: ST.WEEKDAYS[i], value: v, tip: `${ST.WEEKDAYS[i]}: ${posts_(v)}` })))}
    ${dataTable(['Tag', 'Posts'], s.weekdays.map((v, i) => [ST.WEEKDAYS[i], fmtNum(v)]))}</div>`;

  // Fakten
  const sceneCounts = new Map();
  const partnerCounts = new Map();
  for (const i of items) {
    if (!i.p.sceneId) continue;
    sceneCounts.set(i.p.sceneId, (sceneCounts.get(i.p.sceneId) || 0) + 1);
    const sc = find('scenes', i.p.sceneId);
    if (sc) for (const p of M.sceneInfo(sc, L).partners) partnerCounts.set(p.id, (partnerCounts.get(p.id) || 0) + 1);
  }
  const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  const topScene = top(sceneCounts), topPartner = top(partnerCounts);
  const postLink = (i) => `<a href="#/post/${encodeURIComponent(i.p.id)}">${fmtNum(i.chars)} Zeichen</a> <small>(${h(L.chars.get(i.p.characterId)?.name || '?')}, ${i.date.toLocaleDateString('de-DE')})</small>`;
  const facts = [
    s.longest && ['Längster Post', postLink(s.longest)],
    s.shortest && s.withChars > 1 && ['Kürzester Post', postLink(s.shortest)],
    s.busiest && ['Aktivster Monat', `${h(s.busiest.label)} <small>(${s.busiest.count} Posts)</small>`],
    ['Längste Serie', `${s.bestStreak} ${s.bestStreak === 1 ? 'Tag' : 'Tage'} am Stück`],
    ['Aktuelle Serie', `${s.currentStreak} ${s.currentStreak === 1 ? 'Tag' : 'Tage'}`],
    topScene && ['Meiste Posts in', `<a href="#/thread/${encodeURIComponent(topScene[0])}">${h(sceneTitle(topScene[0]))}</a> <small>(${topScene[1]})</small>`],
    topPartner && who === 'me' && ['Häufigster Partner', `<i class="dot" style="--c:${h(colorOf(L.people.get(topPartner[0])))}"></i> ${h(L.people.get(topPartner[0])?.name)} <small>(${topPartner[1]} Posts)</small>`],
    s.first && ['Erster Post', s.first.toLocaleDateString('de-DE')],
  ].filter(Boolean);
  html += `<h2 class="section-title">Rekorde & Fakten</h2><div class="card"><dl class="fields">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
  return html;
}

// Balken antippen bzw. mit der Maus darüberfahren zeigt den Wert
function showBarTip(bar) {
  const chart = bar.closest('.chart');
  chart.querySelectorAll('.bar.on').forEach((b) => b.classList.remove('on'));
  bar.classList.add('on');
  chart.querySelector('.chart-tip').textContent = bar.dataset.tip;
}
document.addEventListener('click', (e) => { const b = e.target.closest('.chart .bar'); if (b) showBarTip(b); });
document.addEventListener('mouseover', (e) => { const b = e.target.closest('.chart .bar'); if (b) showBarTip(b); });

// ---------- Nachfrage nach „Gepostet ✓“ ----------
function postedDialog(sc, I) {
  return new Promise((resolve) => {
    const ch = I.current;
    const drafts = livePosts().filter((p) => p.status === 'draft' && p.sceneId === sc.id && (!p.characterId || p.characterId === ch.id));
    dlg.innerHTML = `
    <form class="form" novalidate>
      <header><h2>Gepostet mit ${h(ch.name)}</h2><button type="button" class="icon-btn" data-x title="Abbrechen">✕</button></header>
      <div class="body">
        <p class="meta">„${h(sc.title || 'Szene')}“: Möchtest du den Post fürs Archiv und die Statistik festhalten?</p>
        ${drafts.length ? `<div class="field"><label for="pd_draft">Entwurf übernehmen</label><select id="pd_draft">
          <option value="">— keinen Entwurf —</option>${drafts.map((d, i) => `<option value="${d.id}" ${i === 0 ? 'selected' : ''}>${h(snippet(d.text, 50) || 'leer')} (${fmtNum(M.postCount(d, S).chars)} Z.)</option>`).join('')}</select></div>` : ''}
        <div id="pd_new" ${drafts.length ? 'hidden' : ''}>
          <div class="field"><label for="pd_text">Post einfügen</label><textarea id="pd_text" rows="6" placeholder="Text hier einfügen …"></textarea><small id="pd_count"></small></div>
          <div class="field"><label for="pd_chars">… oder nur die Zeichenanzahl</label><input type="number" id="pd_chars" min="0" inputmode="numeric"></div>
        </div>
        <label class="check" style="margin-bottom:2px"><input type="checkbox" id="pd_never"> Nicht mehr nachfragen</label>
        <small>Wieder einschaltbar unter Mehr → Einstellungen.</small>
      </div>
      <footer><span class="spacer"></span><button type="button" class="btn" data-skip>Nur weitergeben</button><button type="submit" class="btn primary">Speichern</button></footer>
    </form>`;
    const $ = (id) => dlg.querySelector('#' + id);
    const finish = (val) => { if ($('pd_never').checked) S.settings.askOnPost = false; dlg.close(); resolve(val); };
    $('pd_draft')?.addEventListener('change', (e) => { $('pd_new').hidden = !!e.target.value; });
    $('pd_text').addEventListener('input', (e) => { const n = M.countText(e.target.value, S.settings.ignoreTags); $('pd_count').textContent = e.target.value ? `${fmtNum(n.chars)} Zeichen · ${fmtNum(n.words)} Wörter` : ''; });
    dlg.querySelector('[data-x]').onclick = () => { dlg.close(); resolve(null); };
    dlg.querySelector('[data-skip]').onclick = () => finish({});
    dlg.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const draftId = $('pd_draft')?.value;
      if (draftId) return finish({ draftId });
      const text = $('pd_text').value;
      const chars = $('pd_chars').value === '' ? null : Number($('pd_chars').value);
      finish(text.trim() || chars ? { text, chars } : {});
    };
    dlg.oncancel = () => resolve(null); // Esc / Zurück
    dlg.showModal();
  });
}

// ---------- Changelog & Version ----------
function versionFooter() {
  return `<p class="version-footer"><a href="#/changelog">Plotfolio ${VERSION} · Neuigkeiten</a></p>`;
}
function fmtIsoDay(d) { const [y, m, t] = d.split('-'); return `${Number(t)}.${Number(m)}.${y}`; }
function changelogEntry(e) {
  return `<article class="card changelog">
    <div class="row"><h3 class="grow">Version ${h(e.version)}${e.version === VERSION ? ' <span class="tag">aktuell</span>' : ''}</h3><small>${fmtIsoDay(e.date)}</small></div>
    ${e.title ? `<div class="meta">${h(e.title)}</div>` : ''}
    <ul>${e.items.map((i) => `<li>${h(i)}</li>`).join('')}</ul>
  </article>`;
}
function viewChangelog() {
  return { title: 'Neuigkeiten', tab: 'mehr', html: CHANGELOG.map(changelogEntry).join('') + versionFooter() };
}
function showWhatsNew(entries) {
  dlg.innerHTML = `
  <div class="form">
    <header><h2>Neu in Plotfolio ${VERSION} ✨</h2><button type="button" class="icon-btn" data-x title="Schließen">✕</button></header>
    <div class="body">
      ${entries.map(changelogEntry).join('')}
      <label class="check" style="margin-bottom:2px"><input type="checkbox" id="cl_off"> Nach Updates nicht mehr anzeigen</label>
      <small>Wieder einschaltbar unter Mehr → Einstellungen.</small>
    </div>
    <footer><a class="btn" href="#/changelog">Alle Neuigkeiten</a><span class="spacer"></span><button type="button" class="btn primary" data-x>Los geht's</button></footer>
  </div>`;
  dlg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => dlg.close()));
  // Beim Schließen (Knopf, Esc, Zurück oder Link) die Auswahl übernehmen
  dlg.onclose = () => {
    if (dlg.querySelector('#cl_off')?.checked) { ui.showChangelog = false; saveUi(); }
    dlg.onclose = null;
  };
  dlg.showModal();
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'cl_show') { ui.showChangelog = e.target.checked; saveUi(); toast('Gespeichert'); }
});

// ---------- Designs ----------
const THEMES = [
  { id: 'auto', label: 'Automatisch', pv: ['linear-gradient(135deg,#f6f4fb 50%,#17122b 50%)', '#8b6cff', '#e5484d', '#f5a524'] },
  { id: 'light', label: 'Hell', pv: ['#f6f4fb', '#6d4cff', '#e5484d', '#d68a00'] },
  { id: 'dark', label: 'Dunkel', pv: ['#17122b', '#8b6cff', '#ff6b6f', '#f5b43c'] },
  { id: 'midnight', label: 'Mitternacht', pv: ['#000000', '#8b6cff', '#ff6b6f', '#f5b43c'] },
  { id: 'unicorn', label: 'Einhornkotze 🦄', pv: ['linear-gradient(120deg,#ff9ad5,#ffd36e,#b6ff8a,#7fe3ff,#b28dff)', '#ff2fb3', '#ffe66d', '#7cf29c'] },
];
const ACCENTS = ['#8b6cff', '#0091ff', '#12a594', '#30a46c', '#f5a524', '#ff8b3e', '#e5484d', '#d6409f', '#ff2fb3', '#978365'];

/** Hell oder dunkel? Für lesbare Schrift auf der Akzentfarbe. */
function isLight(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.4;
}

function applyTheme() {
  const root = document.documentElement;
  if (ui.theme && ui.theme !== 'auto') root.dataset.theme = ui.theme; else delete root.dataset.theme;
  if (ui.accent) {
    root.style.setProperty('--accent', ui.accent);
    root.style.setProperty('--accent-text', isLight(ui.accent) ? '#1d1830' : '#ffffff');
  } else { root.style.removeProperty('--accent'); root.style.removeProperty('--accent-text'); }
  const bg = ui.theme === 'unicorn' ? '#ff5fc8' : getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg || '#17122b');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function themeSection() {
  return `
  <h2 class="section-title">Design</h2>
  <div class="card">
    <div class="themes">${THEMES.map((t) => `
      <button type="button" class="theme-tile ${ui.theme === t.id ? 'on' : ''}" data-act="setTheme" data-val="${t.id}">
        <div class="pv" style="background:${t.pv[0]}">${t.pv.slice(1).map((c) => `<i style="background:${c}"></i>`).join('')}</div>${h(t.label)}</button>`).join('')}
    </div>
    <label class="check" style="margin:14px 0 6px"><input type="checkbox" id="acc_on" ${ui.accent ? 'checked' : ''}> Eigene Grundfarbe</label>
    <div class="colorrow" id="acc_row" ${ui.accent ? '' : 'hidden'}>
      <input type="color" id="acc_color" value="${h(ui.accent || '#8b6cff')}">
      ${ACCENTS.map((c) => `<button type="button" class="swatch" style="background:${c}" data-accent="${c}" title="${c}"></button>`).join('')}
    </div>
    <small>Die Grundfarbe färbt Knöpfe, Markierungen und Diagramme. Das Design gilt nur auf diesem Gerät.</small>
  </div>`;
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'acc_on') { ui.accent = e.target.checked ? document.getElementById('acc_color').value : null; saveUi(); applyTheme(); render(); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'acc_color') { ui.accent = e.target.value; saveUi(); applyTheme(); }
});
document.addEventListener('click', (e) => {
  const sw = e.target.closest('[data-accent]');
  if (sw) { ui.accent = sw.dataset.accent; document.getElementById('acc_color').value = sw.dataset.accent; saveUi(); applyTheme(); }
});

function viewSettings() {
  const box = (key, label, hint, on) => `<div class="card"><label class="check" style="margin:0"><input type="checkbox" data-setting="${key}" ${on ? 'checked' : ''}> ${label}</label>${hint ? `<small>${hint}</small>` : ''}</div>`;
  return {
    title: 'Einstellungen', tab: 'mehr',
    html: themeSection() + '<h2 class="section-title">Posts</h2>' + box('askOnPost', 'Nach „Gepostet ✓“ fragen, ob der Post archiviert werden soll', 'Dann kannst du den Text einfügen, einen Entwurf übernehmen oder nur die Zeichenanzahl angeben.', S.settings.askOnPost !== false)
      + box('ignoreTags', 'BBCode- und HTML-Tags beim Zählen nicht mitzählen', 'z. B. [b]…[/b], [color=red] oder &lt;i&gt;. Gilt auch rückwirkend für alle gespeicherten Texte.', !!S.settings.ignoreTags)
      + `<h2 class="section-title">App</h2>
      <div class="card"><label class="check" style="margin:0"><input type="checkbox" id="cl_show" ${ui.showChangelog !== false ? 'checked' : ''}> Nach einem Update die Neuigkeiten anzeigen</label>
        <small>Gilt nur auf diesem Gerät. <a href="#/changelog">Alle Neuigkeiten ansehen</a></small></div>
      ${versionFooter()}`,
  };
}
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-setting]');
  if (el) { S.settings[el.dataset.setting] = el.checked; commit('Gespeichert'); }
});

// ---------- Mehr ----------
function viewMore() {
  const n = (c) => M.live(S[c]).length;
  return {
    title: 'Mehr',
    html: `
    <div class="list">
      <a href="#/personen">👥 Personen & Farben <span class="chev">${n('people')} ›</span></a>
      <a href="#/foren">🏰 Foren <span class="chev">${n('forums')} ›</span></a>
      <a href="#/felder">🧩 Eigene Felder <span class="chev">›</span></a>
      <a href="#/daten">💾 Sichern, Export & Import <span class="chev">›</span></a>
      <a href="#/einstellungen">⚙️ Einstellungen <span class="chev">›</span></a>
      <a href="#/changelog">✨ Neuigkeiten (Changelog) <span class="chev">${VERSION} ›</span></a>
    </div>
    <p class="muted" style="text-align:center"><small>Plotfolio ${VERSION} · Daten liegen nur auf diesem Gerät</small></p>`,
  };
}

function viewPeople() {
  const people = [...L.people.values()].sort((a, b) => (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || byName(a, b));
  const counts = new Map();
  for (const c of L.chars.values()) counts.set(c.playerId, (counts.get(c.playerId) || 0) + 1);
  return {
    title: 'Personen', tab: 'mehr',
    html: `
    <p class="muted"><small>Jede Person bekommt eine Farbe. Ihre Charaktere werden überall in dieser Farbe angezeigt.</small></p>
    <div class="list">${people.map((p) => `
      <button class="li" data-act="editPerson" data-id="${p.id}"><i class="dot" style="--c:${h(colorOf(p))}"></i>
        <span class="grow">${h(p.name)}${p.isMe ? ' <span class="tag">ich</span>' : ''}${p.nick ? ` <span class="muted">(${h(p.nick)})</span>` : ''}</span>
        <span class="chev">${counts.get(p.id) || 0} Char. ›</span></button>`).join('')}</div>
    <button class="fab" data-act="newPerson" title="Neue Person">+</button>`,
  };
}

function viewForums() {
  const forums = [...L.forums.values()].sort(byName);
  return {
    title: 'Foren', tab: 'mehr',
    html: `
    <p class="muted"><small>Pro Forum: aktuelle Ingame-Zeit und Postingfrist. Ist die Frist fast um, wird die Szene gelb, danach rot.</small></p>
    ${forums.length ? `<div class="list">${forums.map((f) => `
      <button class="li" data-act="editForum" data-id="${f.id}"><span class="grow">${h(f.name)}<br>
        <small>${[f.ingameDate && `Ingame: ${f.ingameDate}`, f.deadlineDays && `Frist: ${f.deadlineDays} Tage`].filter(Boolean).map(h).join(' · ') || 'keine Angaben'}</small></span><span class="chev">›</span></button>`).join('')}</div>`
      : '<div class="empty">Noch kein Forum angelegt.</div>'}
    <button class="fab" data-act="newForum" title="Neues Forum">+</button>`,
  };
}

function viewFields() {
  const block = (coll, label) => `
    <h2 class="section-title">${label}</h2>
    <div class="list">${S.settings.fields[coll].map((f) => `
      <button class="li" data-act="editField" data-coll="${coll}" data-id="${f.id}"><span class="grow">${h(f.label)}</span>
      <span class="chev">${h(M.FIELD_TYPES[f.type] || f.type)} ›</span></button>`).join('') || '<div class="empty" style="padding:14px">Keine eigenen Felder</div>'}</div>
    <button class="btn" data-act="newField" data-coll="${coll}">+ Feld für ${label}</button>`;
  return {
    title: 'Eigene Felder', tab: 'mehr',
    html: `<p class="muted"><small>Eigene Felder erscheinen im Formular und in der Detailansicht. Bei Charakteren kann man auch danach gruppieren.</small></p>
      ${block('characters', 'Charaktere')}${block('scenes', 'Szenen')}`,
  };
}

// ---------- Export / Import ----------
function viewData() {
  const canShare = !!navigator.canShare;
  const btns = (mode) => `
    ${canShare ? `<button class="btn primary" data-act="exportData" data-mode="${mode}" data-how="share">Teilen …</button>` : ''}
    <button class="btn ${canShare ? '' : 'primary'}" data-act="exportData" data-mode="${mode}" data-how="download">Herunterladen</button>`;
  return {
    title: 'Daten', tab: 'mehr',
    html: `
    <div class="card">
      <h3>Komplette Sicherung</h3>
      <p class="meta">Alle Personen, Foren, Charaktere, Szenen und eigenen Felder als eine Datei. ${ui.lastExport ? `Letzte Sicherung: ${fmtDate(ui.lastExport)}.` : 'Noch keine Sicherung.'}</p>
      <div class="row">${btns('all')}</div>
    </div>
    <div class="card">
      <h3>Charaktere weitergeben</h3>
      <p class="meta">Für Freunde: nur Charaktere mit Spieler und Forum, ohne Szenen.</p>
      <div class="row">${btns('chars-mine').replaceAll('Teilen …', 'Meine teilen …').replaceAll('Herunterladen', 'Meine herunterladen')}</div>
      <div class="row" style="margin-top:8px">${btns('chars-all').replaceAll('Teilen …', 'Alle teilen …').replaceAll('Herunterladen', 'Alle herunterladen')}</div>
    </div>
    <div class="card">
      <h3>Importieren</h3>
      <p class="meta"><b>Zusammenführen</b> ergänzt neue Einträge und übernimmt neuere Änderungen. <b>Ersetzen</b> stellt eine komplette Sicherung wieder her.</p>
      <button class="btn primary" data-act="importData">Datei wählen …</button>
      <input type="file" id="importFile" accept=".json,application/json" hidden>
    </div>
    <div class="card">
      <h3>Speicher</h3>
      <p class="meta" id="persistInfo">Wird geprüft …</p>
      <button class="btn" data-act="persist">Dauerhaften Speicher anfordern</button>
    </div>`,
  };
}

async function exportData(mode, how) {
  const payload = M.buildExport(S, L, mode);
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const name = mode === 'all' ? `plotfolio-sicherung-${stamp}.json` : `plotfolio-charaktere-${stamp}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  if (how === 'share') {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); }
      catch (e) { if (e.name !== 'AbortError') toast('Teilen fehlgeschlagen'); return; }
    } else return toast('Teilen wird hier nicht unterstützt');
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  if (mode === 'all') setUi({ lastExport: M.now() });
  toast('Export erstellt');
}

document.addEventListener('change', async (e) => {
  if (e.target.id !== 'importFile') return;
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let parsed = null;
  try { parsed = M.parseImport(JSON.parse(await file.text())); } catch { /* unten behandelt */ }
  if (!parsed) return toast('Keine gültige Plotfolio-Datei');
  const n = (c) => M.live(parsed.data[c]).length;
  const desc = `${n('characters')} Charaktere, ${n('scenes')} Szenen, ${n('posts')} Posts, ${n('people')} Personen, ${n('forums')} Foren`;
  const items = [
    { label: 'Zusammenführen (empfohlen)', fn: async () => {
      const r = M.mergeInto(S, parsed.data, { keepMe: !L.me });
      location.hash = '#/start';
      await commit(`${r.added} neu, ${r.updated} aktualisiert`);
    } },
  ];
  if (parsed.kind === 'full') items.push({ label: 'Alles ersetzen', danger: true, fn: async () => {
    if (!confirm('Alle Daten auf diesem Gerät werden durch die Datei ersetzt. Fortfahren?')) return;
    S = parsed.data;
    location.hash = '#/start';
    await commit('Daten wiederhergestellt');
  } });
  openSheet(`Import: ${desc}`, items);
});

// ---------- Dialoge ----------
function openSheet(title, items) {
  items = items.filter(Boolean);
  dlg.innerHTML = `<div class="sheet"><h2>${h(title)}</h2>${items.map((it, i) => `<button type="button" data-i="${i}" class="${it.danger ? 'danger' : ''}">${h(it.label)}</button>`).join('')}<button type="button" data-i="-1">Abbrechen</button></div>`;
  dlg.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { dlg.close(); const it = items[+b.dataset.i]; if (it) it.fn(); }));
  dlg.showModal();
}

function fieldHtml(f, values) {
  const val = values[f.key] ?? f.default ?? '';
  const id = 'f_' + f.key.replace(/\W/g, '_');
  const label = `<label for="${id}">${h(f.label)}${f.required ? ' *' : ''}</label>`;
  const hint = f.hint ? `<small>${h(f.hint)}</small>` : '';
  let input;
  switch (f.type) {
    case 'textarea': input = `<textarea id="${id}" name="${h(f.key)}" rows="4">${h(val)}</textarea>`; break;
    case 'select': input = `<select id="${id}" name="${h(f.key)}">${f.options.map((o) => `<option value="${h(o.value)}" ${String(o.value) === String(val) ? 'selected' : ''}>${h(o.label)}</option>`).join('')}</select>`; break;
    case 'checkbox': return `<label class="check"><input type="checkbox" name="${h(f.key)}" ${val ? 'checked' : ''}> ${h(f.label)}</label>${hint}`;
    case 'color': input = `<div class="colorrow"><input type="color" id="${id}" name="${h(f.key)}" value="${h(val || M.PALETTE[0])}">${M.PALETTE.map((c) => `<button type="button" class="swatch" style="background:${c}" data-swatch="${c}" title="${c}"></button>`).join('')}</div>`; break;
    case 'custom': return `<div class="field" data-field="${h(f.key)}"><label>${h(f.label)}</label><div class="custom"></div>${hint}</div>`;
    case 'date': input = `<input type="date" id="${id}" name="${h(f.key)}" value="${h(toDateInput(val))}">`; break;
    default: input = `<input type="${f.type || 'text'}" id="${id}" name="${h(f.key)}" value="${h(val)}" ${f.placeholder ? `placeholder="${h(f.placeholder)}"` : ''} ${f.type === 'number' ? 'inputmode="numeric"' : ''} ${f.type === 'url' ? 'inputmode="url"' : ''}>`;
  }
  return `<div class="field">${label}${input}${hint}</div>`;
}

function readField(form, f) {
  const el = form.elements.namedItem(f.key);
  if (!el) return undefined;
  if (f.type === 'checkbox') return el.checked;
  if (f.type === 'number') return el.value === '' ? null : Number(el.value);
  if (f.type === 'date') return fromDateInput(el.value);
  return el.value.trim();
}

function openForm({ title, fields, values = {}, onSave, onDelete, deleteText }) {
  dlg.innerHTML = `
  <form class="form" novalidate>
    <header><h2>${h(title)}</h2><button type="button" class="icon-btn" data-close title="Schließen">✕</button></header>
    <div class="body">${fields.map((f) => fieldHtml(f, values)).join('')}</div>
    <footer>${onDelete ? '<button type="button" class="btn danger" data-del>Löschen</button>' : ''}<span class="spacer"></span>
      <button type="button" class="btn" data-close>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer>
  </form>`;
  const form = dlg.querySelector('form');
  for (const f of fields) if (f.mount) f.mount(form.querySelector(`[data-field="${f.key}"] .custom`));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) out[f.key] = f.read ? f.read() : readField(form, f);
    const missing = fields.find((f) => f.required && !String(out[f.key] ?? '').trim());
    if (missing) { toast(`Bitte „${missing.label}“ ausfüllen`); return; }
    dlg.close();
    await onSave(out);
  };
  dlg.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => dlg.close()));
  if (onDelete) dlg.querySelector('[data-del]').onclick = async () => {
    if (confirm(deleteText || 'Wirklich löschen?')) { dlg.close(); await onDelete(); }
  };
  dlg.showModal();
  // Am PC gleich ins erste Feld; am Handy nicht, sonst springt sofort die Tastatur auf.
  if (matchMedia('(pointer: fine)').matches) form.querySelector('input:not([type=color]), select, textarea')?.focus({ preventScroll: true });
  else form.querySelector('.body').scrollTop = 0;
}

// eigene Felder ins Formular einbinden
function extraFieldDefs(coll) {
  return S.settings.fields[coll].map((f) => ({
    key: 'x:' + f.id, label: f.label, type: f.type === 'select' ? 'select' : f.type,
    options: f.type === 'select' ? [{ value: '', label: '—' }, ...(f.options || []).map((o) => ({ value: o, label: o }))] : undefined,
  }));
}
function withExtras(obj) { const v = { ...obj }; for (const [k, val] of Object.entries(obj?.extra || {})) v['x:' + k] = val; return v; }
function splitExtras(out, old) {
  const extra = { ...(old?.extra || {}) };
  for (const k of Object.keys(out)) if (k.startsWith('x:')) { extra[k.slice(2)] = out[k]; delete out[k]; }
  out.extra = extra;
  return out;
}

const personOptions = () => [...L.people.values()].sort((a, b) => (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || byName(a, b)).map((p) => ({ value: p.id, label: p.name + (p.isMe ? ' (ich)' : '') }));
const forumOptions = () => [{ value: '', label: '—' }, ...[...L.forums.values()].sort(byName).map((f) => ({ value: f.id, label: f.name }))];
const defaultForum = () => (L.forums.size === 1 ? [...L.forums.keys()][0] : '');

function openPersonForm(p) {
  const fields = [
    { key: 'name', label: 'Name', required: true },
    { key: 'nick', label: 'Weitere Namen / Nicks', placeholder: 'z. B. Name im Discord' },
    { key: 'color', label: 'Farbe', type: 'color' },
    { key: 'isMe', label: 'Das bin ich', type: 'checkbox', hint: 'Charaktere dieser Person zählen als „meine“.' },
    { key: 'notes', label: 'Notizen', type: 'textarea' },
  ];
  const used = new Set([...L.people.values()].map((x) => x.color));
  openForm({
    title: p ? 'Person bearbeiten' : 'Neue Person', fields,
    values: p || { color: M.PALETTE.find((c) => !used.has(c)) || M.PALETTE[1] },
    onSave: async (v) => {
      const saved = M.upsert(S, 'people', { ...(p ? { id: p.id } : {}), ...v });
      if (v.isMe) for (const o of S.people) if (o !== saved && o.isMe) M.upsert(S, 'people', { id: o.id, isMe: false });
      if (!M.live(S.people).some((x) => x.isMe)) M.upsert(S, 'people', { id: saved.id, isMe: true });
      await commit('Gespeichert');
    },
    onDelete: p && !p.isMe ? async () => { M.remove(S, 'people', p.id); await commit('Person gelöscht'); } : null,
    deleteText: 'Person löschen? Ihre Charaktere bleiben erhalten, haben dann aber keinen Spieler mehr.',
  });
}

function openForumForm(f) {
  openForm({
    title: f ? 'Forum bearbeiten' : 'Neues Forum',
    fields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'url', label: 'Link', type: 'url', placeholder: 'https://…' },
      { key: 'ingameDate', label: 'Aktuelle Ingame-Zeit', placeholder: 'z. B. März 1890 oder Winter, Jahr 3' },
      { key: 'deadlineDays', label: 'Postingfrist (Tage)', type: 'number' },
      { key: 'notes', label: 'Notizen', type: 'textarea' },
    ],
    values: f || {},
    onSave: async (v) => { M.upsert(S, 'forums', { ...(f ? { id: f.id } : {}), ...v }); await commit('Gespeichert'); },
    onDelete: f ? async () => { M.remove(S, 'forums', f.id); await commit('Forum gelöscht'); } : null,
  });
}

function openCharForm(c) {
  openForm({
    title: c ? 'Charakter bearbeiten' : 'Neuer Charakter',
    fields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'playerId', label: 'Gespielt von', type: 'select', options: personOptions(), hint: 'Neue Spieler unter Mehr → Personen anlegen.' },
      { key: 'forumId', label: 'Forum', type: 'select', options: forumOptions() },
      { key: 'location', label: 'Ort', placeholder: 'Wo hält sich der Charakter auf?' },
      { key: 'group', label: 'Gruppe / Rolle' },
      { key: 'status', label: 'Status', type: 'select', options: Object.entries(M.CHAR_STATUS).map(([value, label]) => ({ value, label })) },
      avatarField(c),
      { key: 'profileUrl', label: 'Profil / Steckbrief (Link)', type: 'url', placeholder: 'https://…' },
      ...extraFieldDefs('characters'),
      { key: 'notes', label: 'Notizen', type: 'textarea' },
    ],
    values: c ? withExtras(c) : { playerId: L.me?.id, forumId: defaultForum(), status: 'active' },
    onSave: async (v) => {
      const av = v.avatarBox;
      delete v.avatarBox;
      v.avatar = av.url;
      v.avatarData = av.data;
      const saved = M.upsert(S, 'characters', { ...(c ? { id: c.id } : {}), ...splitExtras(v, c) });
      if (!c) location.hash = `#/charakter/${encodeURIComponent(saved.id)}`;
      await commit('Gespeichert');
    },
    onDelete: c ? async () => { M.remove(S, 'characters', c.id); location.hash = '#/charaktere'; await commit('Charakter gelöscht'); } : null,
    deleteText: 'Charakter löschen? Er verschwindet auch aus allen Szenen.',
  });
}

/** Avatar: Bild vom Gerät (verkleinert, im Datensatz gespeichert) oder Link. */
function avatarField(c) {
  let url = c?.avatar || '';
  let data = c?.avatarData || '';
  let box;
  function draw() {
    const src = (data.startsWith('data:image/') && data) || safeUrl(url);
    box.innerHTML = `
      <div class="row nowrap">
        ${src ? `<img class="avatar big" src="${h(src)}" alt="" referrerpolicy="no-referrer">` : '<span class="avatar ph big">?</span>'}
        <div class="grow stack">
          <label class="btn small center">Bild vom Gerät wählen<input type="file" accept="image/*" hidden data-av-file></label>
          ${src ? '<button type="button" class="btn small danger" data-av-rm>Bild entfernen</button>' : ''}
        </div>
      </div>
      <input type="url" inputmode="url" data-av-url placeholder="oder Bild-Link: https://…" value="${h(data ? '' : url)}" style="margin-top:6px">`;
  }
  return {
    key: 'avatarBox', label: 'Avatar', type: 'custom',
    mount(el) {
      box = el;
      draw();
      box.addEventListener('change', async (e) => {
        if (e.target.matches('[data-av-file]') && e.target.files[0]) {
          try { data = await resizeImage(e.target.files[0], 192); url = ''; draw(); }
          catch { toast('Bild konnte nicht gelesen werden'); }
        }
        if (e.target.matches('[data-av-url]')) { url = e.target.value.trim(); if (url) data = ''; draw(); }
      });
      box.addEventListener('input', (e) => { if (e.target.matches('[data-av-url]')) url = e.target.value.trim(); });
      box.addEventListener('click', (e) => { if (e.target.closest('[data-av-rm]')) { url = ''; data = ''; draw(); } });
    },
    read: () => ({ url: data ? '' : url, data }),
  };
}

/** Verkleinert ein Bild quadratisch (mittig zugeschnitten) und gibt eine JPEG-Data-URL zurück. */
function resizeImage(file, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const src = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(src);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(src); reject(new Error('Bild')); };
    img.src = src;
  });
}

function participantsField(scene) {
  let ids = (scene.participants || []).filter((id) => L.chars.has(id));
  let turn = scene.turnId;
  const pending = [];
  const pendingPeople = [];
  let pnOpen = false;
  const charOf = (id) => L.chars.get(id) || pending.find((p) => p.id === id);
  const personOf = (id) => L.people.get(id) || pendingPeople.find((p) => p.id === id);
  let box;

  function draw() {
    if (!ids.includes(turn)) turn = ids[0];
    const avail = [...L.chars.values()].filter((c) => !ids.includes(c.id)).sort(byName);
    const mine = avail.filter(L.isMineChar);
    const other = avail.filter((c) => !L.isMineChar(c));
    const playerOpts = [
      ...personOptions().filter((o) => o.value !== L.me?.id),
      ...pendingPeople.map((p) => ({ value: p.id, label: p.name })),
      { value: '__new', label: '+ neue Person …' },
      ...personOptions().filter((o) => o.value === L.me?.id),
    ];
    box.innerHTML = `
      <ol class="plist">${ids.map((id, i) => {
        const c = charOf(id);
        return `<li style="--c:${h(colorOf(personOf(c.playerId)))}">
          <label class="turn" title="ist dran"><input type="radio" name="__turn" value="${id}" ${id === turn ? 'checked' : ''}></label>
          <span class="pname">${h(c.name)}${id === turn ? ' <small>ist dran</small>' : ''}</span>
          <button type="button" class="icon-btn" data-p="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="nach oben">↑</button>
          <button type="button" class="icon-btn" data-p="down" data-i="${i}" ${i === ids.length - 1 ? 'disabled' : ''} title="nach unten">↓</button>
          <button type="button" class="icon-btn" data-p="rm" data-i="${i}" title="entfernen">✕</button></li>`;
      }).join('') || '<li class="empty">Noch niemand dabei</li>'}</ol>
      <small>Reihenfolge = Postreihenfolge. Der Punkt links markiert, wer gerade dran ist.</small>
      <div class="padd"><select data-p-add>
        <option value="">+ Charakter hinzufügen …</option>
        ${mine.length ? `<optgroup label="Meine">${mine.map((c) => `<option value="${c.id}">${h(c.name)}</option>`).join('')}</optgroup>` : ''}
        ${other.length ? `<optgroup label="Andere">${other.map((c) => `<option value="${c.id}">${h(c.name)} (${h(L.player(c)?.name || '?')})</option>`).join('')}</optgroup>` : ''}
      </select></div>
      <details class="pnew" ${pnOpen ? 'open' : ''}><summary>Charakter fehlt? Hier neu anlegen</summary>
        <div class="pnew-body">
          <input data-pn-name placeholder="Name des Charakters">
          <select data-pn-player aria-label="Gespielt von">${playerOpts.map((o) => `<option value="${h(o.value)}">gespielt von: ${h(o.label)}</option>`).join('')}</select>
          <input data-pn-person placeholder="Name der neuen Person" hidden>
          <button type="button" class="btn" data-pn-add>Charakter dazunehmen</button>
        </div></details>`;
    syncNewPerson();
  }

  function syncNewPerson() {
    box.querySelector('[data-pn-person]').hidden = box.querySelector('[data-pn-player]').value !== '__new';
  }

  function addNew() {
    const name = box.querySelector('[data-pn-name]').value.trim();
    if (!name) return toast('Bitte einen Namen für den Charakter eingeben');
    let playerId = box.querySelector('[data-pn-player]').value;
    if (playerId === '__new') {
      const pname = box.querySelector('[data-pn-person]').value.trim();
      if (!pname) return toast('Bitte den Namen der Person eingeben');
      const used = new Set([...L.people.values(), ...pendingPeople].map((x) => x.color));
      const p = { id: M.uid(), name: pname, color: M.PALETTE.find((c) => !used.has(c)) || M.PALETTE[pendingPeople.length % M.PALETTE.length], isMe: false };
      pendingPeople.push(p);
      playerId = p.id;
    }
    const c = { id: M.uid(), name, playerId };
    pending.push(c);
    ids.push(c.id);
    pnOpen = true;
    draw();
  }

  return {
    key: 'participants', label: 'Beteiligte Charaktere', type: 'custom',
    mount(el) {
      box = el;
      draw();
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-p]');
        if (b) {
          const i = +b.dataset.i;
          if (b.dataset.p === 'rm') ids.splice(i, 1);
          if (b.dataset.p === 'up' && i > 0) [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
          if (b.dataset.p === 'down' && i < ids.length - 1) [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]];
          draw();
        }
        if (e.target.closest('[data-pn-add]')) addNew();
      });
      box.addEventListener('change', (e) => {
        if (e.target.name === '__turn') { turn = e.target.value; draw(); }
        if (e.target.matches('[data-p-add]') && e.target.value) { ids.push(e.target.value); draw(); }
        if (e.target.matches('[data-pn-player]')) syncNewPerson();
      });
      box.addEventListener('toggle', (e) => { if (e.target.matches('details.pnew')) pnOpen = e.target.open; }, true);
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-pn-name], [data-pn-person]')) { e.preventDefault(); addNew(); } });
    },
    read: () => ({ ids: [...ids], turn, pending, pendingPeople }),
  };
}

function openSceneForm(sc, preset = {}) {
  const base = sc || { forumId: defaultForum(), status: 'open', lastPostAt: M.now(), ...preset };
  const parts = participantsField(base);
  openForm({
    title: sc ? 'Szene bearbeiten' : 'Neue Szene',
    fields: [
      { key: 'title', label: 'Titel', required: true },
      { key: 'url', label: 'Link zum Thread', type: 'url', placeholder: 'https://…' },
      parts,
      { key: 'forumId', label: 'Forum', type: 'select', options: forumOptions() },
      { key: 'location', label: 'Ort' },
      { key: 'ingameDate', label: 'Ingame-Datum', placeholder: 'z. B. 12. März 1890' },
      { key: 'lastPostAt', label: 'Letzter Post', type: 'date', hint: 'Wird beim Tippen auf „Gepostet“ automatisch gesetzt.' },
      { key: 'status', label: 'Status', type: 'select', options: [{ value: 'open', label: 'Offen' }, { value: 'done', label: 'Erledigt / beendet' }] },
      ...extraFieldDefs('scenes'),
      { key: 'notes', label: 'Notizen', type: 'textarea' },
    ],
    values: withExtras(base),
    onSave: async (v) => {
      const p = v.participants;
      delete v.participants;
      const usedPlayers = new Set(p.pending.filter((c) => p.ids.includes(c.id)).map((c) => c.playerId));
      for (const pp of p.pendingPeople) if (usedPlayers.has(pp.id)) M.upsert(S, 'people', pp);
      for (const c of p.pending) if (p.ids.includes(c.id)) M.upsert(S, 'characters', { ...c, forumId: v.forumId || '', status: 'active' });
      M.upsert(S, 'scenes', { ...(sc ? { id: sc.id } : {}), ...splitExtras(v, sc), participants: p.ids, turnId: p.turn || null });
      await commit('Gespeichert');
    },
    onDelete: sc ? async () => { M.remove(S, 'scenes', sc.id); await commit('Szene gelöscht'); } : null,
  });
}

function openFieldForm(coll, f) {
  openForm({
    title: f ? 'Feld bearbeiten' : 'Neues Feld',
    fields: [
      { key: 'label', label: 'Bezeichnung', required: true, placeholder: 'z. B. Alter, Beruf, Triggerwarnung' },
      { key: 'type', label: 'Art', type: 'select', options: Object.entries(M.FIELD_TYPES).map(([value, label]) => ({ value, label })) },
      { key: 'options', label: 'Auswahlmöglichkeiten', hint: 'Nur für „Auswahl“: durch Komma getrennt.' },
    ],
    values: f ? { ...f, options: (f.options || []).join(', ') } : { type: 'text' },
    onSave: async (v) => {
      const def = { id: f?.id || M.uid(), label: v.label, type: v.type, options: v.options.split(',').map((s) => s.trim()).filter(Boolean) };
      const list = S.settings.fields[coll];
      const i = list.findIndex((x) => x.id === def.id);
      if (i >= 0) list[i] = def; else list.push(def);
      await commit('Gespeichert');
    },
    onDelete: f ? async () => { S.settings.fields[coll] = S.settings.fields[coll].filter((x) => x.id !== f.id); await commit('Feld entfernt (Werte bleiben gespeichert)'); } : null,
  });
}

// ---------- Start ----------
async function init() {
  const raw = await loadState();
  S = M.normalize(raw);
  if (raw && raw.schema !== S.schema) await saveState(S); // Umstellung (z. B. Zählweise) gleich speichern
  applyTheme();
  render();

  // Nach einem Update einmal die Neuigkeiten zeigen (neue Installationen nicht)
  if (!raw) { ui.lastSeenVersion = VERSION; saveUi(); }
  else if (compareVersions(VERSION, ui.lastSeenVersion) > 0) {
    // Vor 0.3 wurde die Version nicht gemerkt: dann nur den neuesten Eintrag zeigen
    const entries = ui.lastSeenVersion ? entriesSince(ui.lastSeenVersion) : [CHANGELOG[0]];
    ui.lastSeenVersion = VERSION;
    saveUi();
    if (ui.showChangelog !== false && L.me && entries.length) showWhatsNew(entries);
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
async function updatePersistInfo() {
  const el = document.getElementById('persistInfo');
  if (!el) return;
  const p = await isPersisted();
  el.textContent = p === true ? 'Dauerhaft: Der Browser löscht die Daten nicht von selbst.'
    : p === false ? 'Nicht dauerhaft: Bei Speichermangel könnte der Browser Daten löschen. Regelmäßig sichern!'
    : 'Unbekannt (vom Browser nicht unterstützt). Regelmäßig sichern!';
}
init();

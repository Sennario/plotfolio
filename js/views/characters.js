// Charaktere: Liste und Detailansicht.
import * as M from '../model.js';
import { L, S, actions, avatar, byName, cmp, colorOf, fmtNum, h, renderGroups, safeUrl, select, ui } from '../core.js';
import { livePosts, postItem } from './posts.js';
import { sceneCard } from './scenes.js';

// ---------- Charaktere ----------
export function charStats() {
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

export function charCard(c, stats) {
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

export function viewChars() {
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

export function viewCharDetail(r) {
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
    <div class="row"><h2 class="section-title grow">Offene Szenen (${open.length})</h2>${scenes.length ? `<button class="btn small" data-act="go" data-to="#/zeitstrahl" data-patch='${h(JSON.stringify({ tlChar: c.id }))}'>🕰️ Zeitstrahl</button>` : ''}<button class="btn small" data-act="newScene" data-char="${c.id}">+ Szene</button></div>
    ${open.map((x) => sceneCard(x.sc)).join('') || '<div class="empty">Keine offenen Szenen.</div>'}
    ${done.length ? `<details><summary class="section-title" style="cursor:pointer">Erledigte Szenen (${done.length})</summary>${done.map((x) => sceneCard(x.sc)).join('')}</details>` : ''}
    <p><a href="#/charaktere">← Alle Charaktere</a></p>`,
  };
}

export function extraValueHtml(fd, v) {
  if (v === undefined || v === null || v === '') return '';
  if (fd.type === 'url') { const u = safeUrl(v); return u ? `<a href="${h(u)}" target="_blank" rel="noopener noreferrer">${h(v)}</a>` : h(v); }
  if (fd.type === 'date') return h(new Date(v).toLocaleDateString('de-DE'));
  return h(v);
}

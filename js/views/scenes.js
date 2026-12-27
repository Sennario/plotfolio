// Szenen: Karten, Liste, „Gepostet ✓“ und Szenenmenü.
import * as M from '../model.js';
import { L, S, avatar, byName, charChip, cmp, colorOf, commit, daysLabel, dlg, find, fmtDate, fromDateInput, h, renderGroups, safeUrl, seg, select, toDateInput, ui } from '../core.js';
import { openSceneForm, openSheet } from '../forms.js';
import { newPost, postedDialog } from './posts.js';

// ---------- Szenen ----------
export function sceneCard(sc) {
  const I = M.sceneInfo(sc, L);
  const badge = I.state === 'mine' ? '<span class="badge mine">Ich bin dran</span>'
    : I.state === 'done' ? '<span class="badge done">Erledigt</span>'
    : I.current ? `<span class="badge wait">Warte auf ${h(I.current.name)}</span>` : '<span class="badge wait">Keine Beteiligten</span>';
  const meta = [I.forum?.name, sc.location, sc.ingameDate].filter(Boolean).map(h).join(' · ');
  // Feste Postreihenfolge: Die Avatare bleiben an ihrem Platz, nur wer dran ist, wird größer.
  const order = I.parts;
  const isCur = (c) => I.state !== 'done' && c === I.current;
  const names = M.castNames(order, ui.avatarName);
  const chips = order.map((c) => charChip(c, isCur(c))).join('');
  const avs = order.length ? `<div class="avstack named">${order.map((c, i) => `<span class="av-item${isCur(c) ? ' active' : ''}">${avatar(c, isCur(c) ? 'cur' : 'mini')}<span class="av-name" title="${h(c.name)}">${h(names[i])}</span></span>`).join('')}</div>` : '';
  const np = L.scenePosts.get(sc.id) || 0;
  const days = I.days == null || I.state === 'done' ? ''
    : `<span class="days ${I.urgency || ''}" title="Letzter Post ${fmtDate(sc.lastPostAt)}">${daysLabel(I.days)}${I.state === 'mine' && I.deadline ? ` · Frist ${I.deadline} T` : ''}</span>`;
  let btn = '';
  if (I.state === 'mine') btn = `<button class="btn primary small" data-act="advance" data-id="${sc.id}">Gepostet ✓</button>`;
  else if (I.state === 'waiting' && I.current) btn = `<button class="btn small" data-act="advance" data-id="${sc.id}">${h(I.current.name)} hat gepostet</button>`;
  const url = sc.url && safeUrl(sc.url);
  // Mit Link führt der Titel ins Forum, sonst öffnet er wie bisher das Bearbeiten (mit Link: ⋯ → Bearbeiten)
  const name = h(sc.title || 'Ohne Titel');
  const title = url
    ? `<h3><a href="${h(url)}" target="_blank" rel="noopener noreferrer" title="Thread im Forum öffnen">${name}</a></h3>`
    : `<h3 data-act="editScene" data-id="${sc.id}">${name}</h3>`;
  return `
  <article class="card scene ${I.state} ${I.urgency || ''}">
    <div class="row nowrap">${avs}${title}
      ${url ? `<a class="icon-btn" href="${h(url)}" target="_blank" rel="noopener noreferrer" title="Thread öffnen">↗</a>` : ''}
      <button class="icon-btn" data-act="sceneMenu" data-id="${sc.id}" title="Mehr">⋯</button></div>
    ${meta ? `<div class="meta">${meta}</div>` : ''}
    ${chips ? `<div class="chips">${chips}</div>` : ''}
    <div class="row foot">${badge}${days}${np ? `<a class="tag" href="#/thread/${encodeURIComponent(sc.id)}" title="Archivierte Posts lesen">📖 ${np}</a>` : ''}<span class="spacer"></span>${btn}</div>
  </article>`;
}

export function viewScenes() {
  let items = M.live(S.scenes).map((sc) => ({ sc, I: M.sceneInfo(sc, L) }));
  const f = ui.sceneFilter;
  items = items.filter((x) => f === 'all' || (f === 'open' ? x.I.state !== 'done' : x.I.state === f));
  if (ui.sceneChar) items = items.filter((x) => x.I.parts.some((c) => c.id === ui.sceneChar));
  if (ui.scenePartner) items = items.filter((x) => x.I.partners.some((p) => p.id === ui.scenePartner));
  if (ui.sceneForum) items = items.filter((x) => x.sc.forumId === ui.sceneForum);

  const sorts = {
    lastPost: (a, b) => (b.I.days ?? -1) - (a.I.days ?? -1),
    // Szenen ohne Datum stehen in beiden Richtungen am Ende
    shortWait: (a, b) => (a.I.days ?? 1e9) - (b.I.days ?? 1e9) || cmp(b.sc.lastPostAt, a.sc.lastPostAt),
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
        <label>Sortieren nach ${select('sceneSort', [['lastPost', 'längste Wartezeit'], ['shortWait', 'kürzeste Wartezeit'], ['title', 'Titel'], ['ingame', 'Ingame-Datum'], ['created', 'zuletzt angelegt']], ui.sceneSort)}</label>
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

export async function advanceScene(id) {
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

  // Fremder Post: nachfragen, wann er kam, damit Wartezeit und Frist stimmen
  let postedAt = null;
  if (before.state === 'waiting' && before.current && S.settings.askTurnDate !== false) {
    postedAt = await turnDateDialog(sc, before);
    if (!postedAt) return; // abgebrochen
  }

  M.advance(sc, L, postedAt);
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

/** Fragt, an welchem Tag der Partner gepostet hat (vorbelegt: heute). Ergebnis: ISO-Datum oder null bei Abbruch. */
function turnDateDialog(sc, I) {
  return new Promise((resolve) => {
    const day = (ago) => { const d = new Date(); d.setDate(d.getDate() - ago); return toDateInput(d); };
    const today = day(0);
    dlg.innerHTML = `
    <form class="form" novalidate>
      <header><h2>${h(I.current.name)} hat gepostet</h2><button type="button" class="icon-btn" data-x title="Abbrechen">✕</button></header>
      <div class="body">
        <p class="meta">„${h(sc.title || 'Szene')}“: Wann kam der Post? Danach richten sich Wartezeit und Frist.</p>
        <div class="seg">${['Heute', 'Gestern', 'Vorgestern'].map((l, i) => `<button type="button" data-day="${day(i)}">${l}</button>`).join('')}</div>
        <div class="field" style="margin-top:12px"><label for="td_date">Oder anderes Datum</label><input type="date" id="td_date" max="${today}" value="${today}"></div>
        <label class="check" style="margin-bottom:2px"><input type="checkbox" id="td_never"> Nicht mehr nachfragen</label>
        <small>Dann gilt immer der aktuelle Tag. Wieder einschaltbar unter Mehr → Einstellungen.</small>
      </div>
      <p class="form-error" role="alert" hidden></p>
      <footer><span class="spacer"></span><button type="button" class="btn" data-x>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer>
    </form>`;
    const input = dlg.querySelector('#td_date'), error = dlg.querySelector('.form-error');
    const sync = () => {
      error.hidden = true;
      dlg.querySelectorAll('[data-day]').forEach((b) => b.classList.toggle('on', b.dataset.day === input.value));
    };
    dlg.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => { input.value = b.dataset.day; sync(); }));
    input.addEventListener('input', sync);
    dlg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => { dlg.close(); resolve(null); }));
    dlg.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const v = input.value;
      if (!v || v > today) {
        error.textContent = v ? 'Das Datum liegt in der Zukunft' : 'Bitte ein Datum wählen';
        error.hidden = false;
        return;
      }
      if (dlg.querySelector('#td_never').checked) S.settings.askTurnDate = false;
      dlg.close();
      resolve(v === today ? M.now() : fromDateInput(v));
    };
    dlg.oncancel = () => resolve(null); // Esc / Zurück
    sync();
    dlg.showModal();
  });
}

export function sceneMenu(id) {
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

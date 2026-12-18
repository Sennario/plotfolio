// Posts: Entwürfe, Archiv, Editor, Leseansicht und die Nachfrage nach „Gepostet ✓“.
import { saveState } from '../db.js';
import * as M from '../model.js';
import { renderPost } from '../bbcode.js';
import { L, S, actions, avatar, byName, charChip, cmp, colorOf, commit, dlg, find, fmtDateTime, fmtNum, fromDateTimeInput, h, render, renderGroups, safeUrl, saveUi, seg, select, snippet, toDateTimeInput, toast, ui } from '../core.js';
import { statsView } from './statistics.js';

// ---------- Posts: Entwürfe, Archiv, Leseansicht ----------
export const livePosts = () => M.live(S.posts);
export function postItem(p) { const n = M.postCount(p, S); return { p, date: new Date(p.writtenAt || p.createdAt), chars: n.chars, words: n.words }; }
export const sceneTitle = (id) => { const sc = find('scenes', id); return sc ? sc.title || 'Ohne Titel' : 'Ohne Szene'; };
export function countLabel(p) { const n = M.postCount(p, S); return `${fmtNum(n.chars)} Zeichen${n.words != null ? ` · ${fmtNum(n.words)} Wörter` : ''}`; }
/** Fortschritt zur Mindestlänge des Forums (leer, wenn das Forum keine vorgibt). */
export function minProgress(p) {
  const min = M.minCharsFor(p, S, L);
  if (!min) return '';
  const n = M.postCount(p, S).chars;
  const pct = Math.min(100, Math.round((n / min) * 100));
  const ok = n >= min;
  return `<div class="minprog ${ok ? 'ok' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="${min}" aria-valuenow="${n}">
    <div class="minbar"><i style="width:${pct}%"></i></div>
    <small>${ok ? `✓ Mindestlänge erreicht (${fmtNum(min)} Zeichen)` : `Noch ${fmtNum(min - n)} Zeichen bis zur Mindestlänge von ${fmtNum(min)}`}</small></div>`;
}
/** Kurzer Hinweis für Listen: „zu kurz“, wenn die Mindestlänge fehlt. */
export function minTag(p) {
  const min = M.minCharsFor(p, S, L);
  if (!min) return '';
  return M.postCount(p, S).chars >= min ? ' <span class="mintag ok">✓</span>' : ` <span class="mintag">zu kurz (${fmtNum(min)})</span>`;
}
export const posts_ = (n) => `${fmtNum(n)} ${n === 1 ? 'Post' : 'Posts'}`;
export function compact(n) { return n >= 10000 ? `${(n / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })}k` : fmtNum(n); }
export function fmtDays(d) { return d < 1 ? '< 1 Tag' : `${d.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Tage`; }

export function whoOptions() {
  return [['me', 'meine Posts'], ['all', 'alle Posts'], ...[...L.people.values()].filter((p) => !p.isMe).sort(byName).map((p) => [p.id, `Posts von ${p.name}`])];
}
export function charOptionsFor(who) {
  let cs = [...L.chars.values()];
  if (who === 'me') cs = cs.filter(L.isMineChar);
  else if (who !== 'all') cs = cs.filter((c) => c.playerId === who);
  return [['', 'alle Charaktere'], ...cs.sort(byName).map((c) => [c.id, c.name])];
}
export function filterWho(posts, who, charId) {
  return posts.filter((p) => {
    if (charId) return p.characterId === charId;
    const c = L.chars.get(p.characterId);
    if (who === 'me') return !!c && L.isMineChar(c);
    if (who === 'all') return true;
    return c?.playerId === who;
  });
}

export function viewPosts() {
  const tab = ui.postsTab;
  let body = '', fab = '';
  if (tab === 'archive') { body = archiveList(); fab = '<button class="fab" data-act="newPost" data-status="posted" title="Post nachtragen">+</button>'; }
  else if (tab === 'stats') body = statsView();
  else { body = draftsList(); fab = '<button class="fab" data-act="newPost" data-status="draft" title="Neuer Entwurf">+</button>'; }
  return { title: 'Posts', html: `<div class="toolbar">${seg('postsTab', [['drafts', 'Entwürfe'], ['archive', 'Archiv'], ['stats', 'Statistik']], tab)}</div>${body}${fab}` };
}

export function draftsList() {
  const drafts = livePosts().filter((p) => p.status === 'draft').sort((a, b) => cmp(b.updatedAt, a.updatedAt));
  if (!drafts.length) return `<div class="empty">Keine Entwürfe.<br><small>Hier schreibst du Posts, auch offline, und kopierst sie später ins Forum.</small><br><br><button class="btn primary" data-act="newPost" data-status="draft">Neuen Entwurf beginnen</button></div>`;
  return drafts.map((p) => {
    const c = L.chars.get(p.characterId);
    return `<a class="card postcard" href="#/post/${encodeURIComponent(p.id)}">
      <div class="row nowrap">${c ? avatar(c, 'mini') : ''}<div class="grow"><b>${h(sceneTitle(p.sceneId))}</b>
      <div class="meta">${h(c?.name || '—')} · ${countLabel(p)}${minTag(p)}</div></div></div>
      ${p.text ? `<div class="preview">${h(snippet(p.text))}</div>` : ''}
      <small>zuletzt bearbeitet ${fmtDateTime(p.updatedAt)}</small></a>`;
  }).join('');
}

export function postRow(p) {
  const c = L.chars.get(p.characterId);
  return `<a class="card postrow" href="#/post/${encodeURIComponent(p.id)}">
    ${c ? avatar(c, 'mini') : '<span class="avatar ph mini">?</span>'}
    <div class="grow"><div><b>${h(c?.name || 'Unbekannt')}</b> <span class="muted">· ${fmtDateTime(p.writtenAt)}</span></div>
    <div class="preview one ${p.text ? '' : 'muted'}">${p.text ? h(snippet(p.text, 90)) : 'nur Zeichenanzahl'}</div></div>
    <span class="num">${fmtNum(M.postCount(p, S).chars)}</span></a>`;
}

export function archiveList() {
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
export let saveTimer = null;
export function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = null; saveState(S); }, 500); }
export async function flushPostSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; await saveState(S); } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPostSave(); });

export function charSelectOptions(sceneId, selected) {
  const sc = find('scenes', sceneId);
  const inScene = sc ? (sc.participants || []).map((id) => L.chars.get(id)).filter(Boolean) : [];
  const rest = [...L.chars.values()].filter((c) => !inScene.includes(c)).sort((a, b) => (L.isMineChar(b) ? 1 : 0) - (L.isMineChar(a) ? 1 : 0) || byName(a, b));
  const o = (c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${h(c.name)}${L.isMineChar(c) ? '' : ` (${h(L.player(c)?.name || '?')})`}</option>`;
  return (!selected || !L.chars.has(selected) ? '<option value="" selected>— Charakter wählen —</option>' : '')
    + (inScene.length ? `<optgroup label="In der Szene">${inScene.map(o).join('')}</optgroup>` : '')
    + (rest.length ? `<optgroup label="${inScene.length ? 'Andere' : 'Charaktere'}">${rest.map(o).join('')}</optgroup>` : '');
}

export function viewPostEditor(r) {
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
      <div id="pe_min">${minProgress(p)}</div>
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

export function bindEditor(p) {
  const $ = (id) => document.getElementById(id);
  const touch = () => {
    p.updatedAt = M.now();
    scheduleSave();
    $('pe_saved').textContent = 'gespeichert';
    $('pe_count').textContent = countLabel(p);
    $('pe_min').innerHTML = minProgress(p);
  };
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
    $('pe_manualbox').hidden = !!p.text.trim();
    touch();
  });
  $('pe_manual').addEventListener('input', (e) => { p.manualChars = e.target.value === '' ? null : Number(e.target.value); touch(); });
  $('pe_scene').addEventListener('change', (e) => { p.sceneId = e.target.value; $('pe_char').innerHTML = charSelectOptions(p.sceneId, p.characterId); touch(); });
  $('pe_char').addEventListener('change', (e) => { p.characterId = e.target.value; touch(); });
  $('pe_date').addEventListener('change', (e) => { p.writtenAt = fromDateTimeInput(e.target.value) || p.writtenAt; touch(); });
  $('pe_status').addEventListener('change', async (e) => { p.status = e.target.value; touch(); await flushPostSave(); render(); });
}

export function newPost(d) {
  const sc = d.scene && find('scenes', d.scene);
  let charId = d.char || '';
  if (!charId && sc) { const I = M.sceneInfo(sc, L); charId = (I.mine[0] || I.current)?.id || ''; }
  if (!charId) charId = [...L.chars.values()].filter(L.isMineChar).sort(byName)[0]?.id || '';
  const p = M.upsert(S, 'posts', { status: d.status || 'draft', sceneId: d.scene || '', characterId: charId, writtenAt: M.now(), text: '', manualChars: null });
  location.hash = `#/post/${encodeURIComponent(p.id)}`;
}

export async function markPosted(id) {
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

export function viewThread(r) {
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

// ---------- Nachfrage nach „Gepostet ✓“ ----------
export function postedDialog(sc, I) {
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

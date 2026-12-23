// Dialoge und Formulare (Personen, Foren, Charaktere, Szenen, Felder).
import * as M from './model.js';
import { L, S, avatar, byName, colorOf, commit, dlg, fromDateInput, h, safeUrl, select, toDateInput } from './core.js';

// ---------- Dialoge ----------
export function openSheet(title, items) {
  items = items.filter(Boolean);
  dlg.innerHTML = `<div class="sheet"><h2>${h(title)}</h2>${items.map((it, i) => `<button type="button" data-i="${i}" class="${it.danger ? 'danger' : ''}">${h(it.label)}</button>`).join('')}<button type="button" data-i="-1">Abbrechen</button></div>`;
  dlg.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { dlg.close(); const it = items[+b.dataset.i]; if (it) it.fn(); }));
  dlg.showModal();
}

export function fieldHtml(f, values) {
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

export function readField(form, f) {
  const el = form.elements.namedItem(f.key);
  if (!el) return undefined;
  if (f.type === 'checkbox') return el.checked;
  if (f.type === 'number') return el.value === '' ? null : Number(el.value);
  if (f.type === 'date') return fromDateInput(el.value);
  return el.value.trim();
}

/** Fehlermeldung im offenen Formular. Ein Toast läge unsichtbar hinter dem Dialog. */
function formError(msg) {
  const el = dlg.querySelector('.form-error');
  el.textContent = msg;
  el.hidden = false;
}

export function openForm({ title, fields, values = {}, validate, onSave, onDelete, deleteText }) {
  dlg.innerHTML = `
  <form class="form" novalidate>
    <header><h2>${h(title)}</h2><button type="button" class="icon-btn" data-close title="Schließen">✕</button></header>
    <div class="body">${fields.map((f) => fieldHtml(f, values)).join('')}</div>
    <p class="form-error" role="alert" hidden></p>
    <footer>${onDelete ? '<button type="button" class="btn danger" data-del>Löschen</button>' : ''}<span class="spacer"></span>
      <button type="button" class="btn" data-close>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer>
  </form>`;
  const form = dlg.querySelector('form');
  for (const f of fields) if (f.mount) f.mount(form.querySelector(`[data-field="${f.key}"] .custom`));
  form.addEventListener('input', () => { form.querySelector('.form-error').hidden = true; });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) out[f.key] = f.read ? f.read() : readField(form, f);
    const missing = fields.find((f) => f.required && !String(out[f.key] ?? '').trim());
    if (missing) { formError(`Bitte „${missing.label.replace(/\?$/, '')}“ ausfüllen`); return; }
    const problem = validate?.(out);
    if (problem) { formError(problem); return; }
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
export function extraFieldDefs(coll) {
  return S.settings.fields[coll].map((f) => ({
    key: 'x:' + f.id, label: f.label, type: f.type === 'select' ? 'select' : f.type,
    options: f.type === 'select' ? [{ value: '', label: '—' }, ...(f.options || []).map((o) => ({ value: o, label: o }))] : undefined,
  }));
}
export function withExtras(obj) { const v = { ...obj }; for (const [k, val] of Object.entries(obj?.extra || {})) v['x:' + k] = val; return v; }
export function splitExtras(out, old) {
  const extra = { ...(old?.extra || {}) };
  for (const k of Object.keys(out)) if (k.startsWith('x:')) { extra[k.slice(2)] = out[k]; delete out[k]; }
  out.extra = extra;
  return out;
}

export const personOptions = () => [...L.people.values()].sort((a, b) => (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || byName(a, b)).map((p) => ({ value: p.id, label: p.name + (p.isMe ? ' (ich)' : '') }));
export const forumOptions = () => [{ value: '', label: '—' }, ...[...L.forums.values()].sort(byName).map((f) => ({ value: f.id, label: f.name }))];
export const defaultForum = () => (L.forums.size === 1 ? [...L.forums.keys()][0] : '');

export function openPersonForm(p) {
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

export function openForumForm(f) {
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

export function openCharForm(c) {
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
export function avatarField(c) {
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
          catch { formError('Bild konnte nicht gelesen werden'); }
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
export function resizeImage(file, size) {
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

export function participantsField(scene) {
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
    if (!name) return formError('Bitte einen Namen für den Charakter eingeben');
    let playerId = box.querySelector('[data-pn-player]').value;
    if (playerId === '__new') {
      const pname = box.querySelector('[data-pn-person]').value.trim();
      if (!pname) return formError('Bitte den Namen der Person eingeben');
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

export function openSceneForm(sc, preset = {}) {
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
      { key: 'ingameDate', label: 'Ingame-Datum', placeholder: 'z. B. 12. März 1890', hint: 'Für den Zeitstrahl. Ohne Jahr gilt das Jahr des Forums.' },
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

export function openFieldForm(coll, f) {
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

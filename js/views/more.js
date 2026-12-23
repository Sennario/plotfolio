// Mehr: Übersicht, Personen, Foren und eigene Felder.
import * as M from '../model.js';
import { VERSION } from '../changelog.js';
import { L, S, byName, colorOf, h } from '../core.js';

// ---------- Mehr ----------
export function viewMore() {
  const n = (c) => M.live(S[c]).length;
  return {
    title: 'Mehr',
    html: `
    <div class="list">
      <a href="#/personen">👥 Personen & Farben <span class="chev">${n('people')} ›</span></a>
      <a href="#/ziele">🎯 Persönliche Ziele <span class="chev">${n('goals')} ›</span></a>
      <a href="#/zeitstrahl">🕰️ Zeitstrahl (Ingame-Zeit) <span class="chev">›</span></a>
      <a href="#/foren">🏰 Foren <span class="chev">${n('forums')} ›</span></a>
      <a href="#/felder">🧩 Eigene Felder <span class="chev">›</span></a>
      <a href="#/daten">💾 Sichern, Export & Import <span class="chev">›</span></a>
      <a href="#/einstellungen">⚙️ Einstellungen <span class="chev">›</span></a>
      <a href="#/changelog">✨ Neuigkeiten (Changelog) <span class="chev">${VERSION} ›</span></a>
    </div>
    <p class="muted" style="text-align:center"><small>Plotfolio ${VERSION} · Daten liegen nur auf diesem Gerät</small></p>`,
  };
}

export function viewPeople() {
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

export function viewForums() {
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

export function viewFields() {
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

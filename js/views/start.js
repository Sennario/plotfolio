// Willkommen (Ersteinrichtung) und Startseite.
import { requestPersist } from '../db.js';
import * as M from '../model.js';
import { L, S, byName, colorOf, commit, daysLabel, h, toast, ui } from '../core.js';
import { goalsBlock } from './goals.js';
import { sceneCard } from './scenes.js';

// ---------- Willkommen ----------
export function viewWelcome() {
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
      <input type="file" id="importFile" accept=".json,.txt,application/json,text/plain" hidden>
    </div>`,
  };
}
export async function onboard() {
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
export function viewStart() {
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

  html += goalsBlock();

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

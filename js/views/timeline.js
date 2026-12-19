// Zeitstrahl: Szenen in Ingame-Reihenfolge, je Forum, mit Hinweis auf Überschneidungen.
import * as M from '../model.js';
import { L, S, avatar, byName, h, select, ui } from '../core.js';

export function viewTimeline() {
  const chars = [...L.chars.values()].sort((a, b) => (L.isMineChar(b) ? 1 : 0) - (L.isMineChar(a) ? 1 : 0) || byName(a, b));
  const who = ui.tlChar || 'mine';
  const sel = L.chars.get(who);
  const scenes = M.live(S.scenes).filter((sc) => {
    const parts = sc.participants || [];
    if (who === 'all') return true;
    if (who === 'mine') return parts.some((id) => L.isMineChar(L.chars.get(id)));
    return parts.includes(who);
  });
  const groups = M.timeline(scenes, L);

  const entry = (x) => {
    const sc = x.sc;
    const parts = (sc.participants || []).map((id) => L.chars.get(id)).filter(Boolean);
    const I = M.sceneInfo(sc, L);
    const clash = x.clashes
      .filter((c) => !sel || c.charId === sel.id)
      .map((c) => `⚠ ${h(L.chars.get(c.charId)?.name || '?')} ist am selben Tag auch in „${h(c.scene.title || 'Ohne Titel')}“`);
    return `
      <li class="tl-item ${I.state}${clash.length ? ' clash' : ''}">
        <div class="tl-date">${h(sc.ingameDate || 'ohne Datum')}</div>
        <div class="tl-body">
          <button class="tl-title" data-act="editScene" data-id="${sc.id}">${h(sc.title || 'Ohne Titel')}</button>
          <div class="tl-meta">${parts.length ? `<span class="avstack">${parts.map((c) => avatar(c, 'mini')).join('')}</span>` : ''}
            <span class="muted">${[sc.location, I.state === 'done' ? 'erledigt' : 'offen'].filter(Boolean).map(h).join(' · ')}</span></div>
          ${clash.map((c) => `<div class="tl-clash">${c}</div>`).join('')}
        </div>
      </li>`;
  };
  const withYears = (items) => {
    let last = null;
    return items.map((x) => {
      const y = x.k.year;
      const head = y !== last ? `<li class="tl-year">${y < 0 ? `${-y} v. Chr.` : y}</li>` : '';
      last = y;
      return head + entry(x);
    }).join('');
  };

  const body = !scenes.length
    ? `<div class="empty">Keine Szenen${sel ? ` mit ${h(sel.name)}` : ''}.</div>`
    : groups.map((g) => `
      ${groups.length > 1 || g.forum ? `<h2 class="section-title">${h(g.forum?.name || 'Ohne Forum')}${g.forum?.ingameDate ? ` <span class="muted">· jetzt: ${h(g.forum.ingameDate)}</span>` : ''}</h2>` : ''}
      ${g.dated.length ? `<ol class="timeline">${withYears(g.dated)}</ol>` : ''}
      ${g.undated.length ? `
        <details class="tl-undated"${g.dated.length ? '' : ' open'}><summary>Ohne erkennbares Ingame-Datum (${g.undated.length})</summary>
          <ol class="timeline">${g.undated.map(entry).join('')}</ol>
          <p class="muted"><small>Trag in der Szene ein Datum wie „12. März 1890“, „März 1890“ oder „Herbst 1213“ ein, dann wird sie eingeordnet.</small></p>
        </details>` : ''}`).join('');

  return {
    title: 'Zeitstrahl', tab: 'mehr',
    html: `
    <div class="toolbar"><label>Zeigen ${select('tlChar', [['mine', 'Alle meine Charaktere'], ['all', 'Alle Szenen'], ...chars.map((c) => [c.id, c.name])], who)}</label></div>
    <p class="muted"><small>Szenen nach Ingame-Zeit, je Forum. Fehlt in einer Szene das Jahr, gilt das Jahr aus der Ingame-Zeit des Forums.</small></p>
    ${body}`,
  };
}

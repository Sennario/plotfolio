// Statistik: Kennzahlen, Verlauf und Diagramme.
import * as M from '../model.js';
import * as ST from '../stats.js';
import { L, colorOf, find, fmtNum, h, seg, select, setUi, ui } from '../core.js';
import { charOptionsFor, compact, filterWho, fmtDays, livePosts, postItem, posts_, sceneTitle, whoOptions } from './posts.js';

// ---------- Statistik ----------
export function barChart(data, every = 1) {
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
export function dataTable(head, rows) {
  return `<details class="tableview"><summary>Als Tabelle anzeigen</summary><table><thead><tr>${head.map((x) => `<th>${h(x)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
}

export function statsView() {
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
export function showBarTip(bar) {
  const chart = bar.closest('.chart');
  chart.querySelectorAll('.bar.on').forEach((b) => b.classList.remove('on'));
  bar.classList.add('on');
  chart.querySelector('.chart-tip').textContent = bar.dataset.tip;
}
document.addEventListener('click', (e) => { const b = e.target.closest('.chart .bar'); if (b) showBarTip(b); });
document.addEventListener('mouseover', (e) => { const b = e.target.closest('.chart .bar'); if (b) showBarTip(b); });

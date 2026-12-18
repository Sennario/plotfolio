// Einstellungen, Designs und Changelog.
import { VERSION, CHANGELOG } from '../changelog.js';
import * as M from '../model.js';
import { S, afterRender, commit, dlg, h, render, saveUi, toast, ui } from '../core.js';

// ---------- Changelog & Version ----------
export function versionFooter() {
  return `<p class="version-footer"><a href="#/changelog">Plotfolio ${VERSION} · Neuigkeiten</a></p>`;
}
export function fmtIsoDay(d) { const [y, m, t] = d.split('-'); return `${Number(t)}.${Number(m)}.${y}`; }
export function changelogEntry(e) {
  return `<article class="card changelog">
    <div class="row"><h3 class="grow">Version ${h(e.version)}${e.version === VERSION ? ' <span class="tag">aktuell</span>' : ''}</h3><small>${fmtIsoDay(e.date)}</small></div>
    ${e.title ? `<div class="meta">${h(e.title)}</div>` : ''}
    <ul>${e.items.map((i) => `<li>${h(i)}</li>`).join('')}</ul>
  </article>`;
}
export function viewChangelog() {
  return { title: 'Neuigkeiten', tab: 'mehr', html: CHANGELOG.map(changelogEntry).join('') + versionFooter() };
}
export function showWhatsNew(entries) {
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
export const THEMES = [
  { id: 'auto', label: 'Automatisch', pv: ['linear-gradient(135deg,#f6f4fb 50%,#17122b 50%)', '#8b6cff', '#e5484d', '#f5a524'] },
  { id: 'light', label: 'Hell', pv: ['#f6f4fb', '#6d4cff', '#e5484d', '#d68a00'] },
  { id: 'dark', label: 'Dunkel', pv: ['#17122b', '#8b6cff', '#ff6b6f', '#f5b43c'] },
  { id: 'midnight', label: 'Mitternacht', pv: ['#000000', '#8b6cff', '#ff6b6f', '#f5b43c'] },
  { id: 'unicorn', label: 'Einhornkotze 🦄', pv: ['linear-gradient(120deg,#ff9ad5,#ffd36e,#b6ff8a,#7fe3ff,#b28dff)', '#ff2fb3', '#ffe66d', '#7cf29c'] },
];
export const ACCENTS = ['#8b6cff', '#0091ff', '#12a594', '#30a46c', '#f5a524', '#ff8b3e', '#e5484d', '#d6409f', '#ff2fb3', '#978365'];

/** Hell oder dunkel? Für lesbare Schrift auf der Akzentfarbe. */
export function isLight(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.4;
}

export function applyTheme() {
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

export function themeSection() {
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

export function viewSettings() {
  const box = (key, label, hint, on) => `<div class="card"><label class="check" style="margin:0"><input type="checkbox" data-setting="${key}" ${on ? 'checked' : ''}> ${label}</label>${hint ? `<small>${hint}</small>` : ''}</div>`;
  return {
    title: 'Einstellungen', tab: 'mehr',
    html: themeSection() + '<h2 class="section-title">Posts</h2>' + box('askOnPost', 'Nach „Gepostet ✓“ fragen, ob der Post archiviert werden soll', 'Dann kannst du den Text einfügen, einen Entwurf übernehmen oder nur die Zeichenanzahl angeben.', S.settings.askOnPost !== false)
      + box('ignoreTags', 'BBCode- und HTML-Tags beim Zählen nicht mitzählen', 'z. B. [b]…[/b], [color=red] oder &lt;i&gt;. Gilt auch rückwirkend für alle gespeicherten Texte.', !!S.settings.ignoreTags)
      + `<h2 class="section-title">App</h2>
      ${badgeSetting()}
      <div class="card"><label class="check" style="margin:0"><input type="checkbox" id="cl_show" ${ui.showChangelog !== false ? 'checked' : ''}> Nach einem Update die Neuigkeiten anzeigen</label>
        <small>Gilt nur auf diesem Gerät. <a href="#/changelog">Alle Neuigkeiten ansehen</a></small></div>
      ${versionFooter()}`,
  };
}
// ---------- Zahl am App-Symbol ----------
const badgeSupported = () => 'setAppBadge' in navigator;
// iPhone/iPad zeigen die Zahl nur, wenn die App Mitteilungen senden darf
const needsPermission = () => 'Notification' in window && Notification.permission !== 'granted';

/** Setzt die Zahl am App-Symbol auf die Szenen, in denen ich dran bin. */
export function updateAppBadge() {
  if (!badgeSupported() || !S) return;
  const L = M.index(S);
  const n = ui.appBadge === false ? 0 : M.live(S.scenes).filter((sc) => M.sceneInfo(sc, L).state === 'mine').length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}
afterRender.push(updateAppBadge);

function badgeSetting() {
  if (!badgeSupported()) {
    return `<div class="card"><b>Zahl am App-Symbol</b><small>Wird von diesem Gerät nicht unterstützt. Das klappt auf dem iPhone/iPad
      (App über „Zum Home-Bildschirm“ installiert, ab iOS 16.4) und am PC mit Chrome oder Edge, auf Android leider nicht.</small></div>`;
  }
  const blocked = 'Notification' in window && Notification.permission === 'denied';
  return `<div class="card"><label class="check" style="margin:0"><input type="checkbox" id="badge_on" ${ui.appBadge !== false ? 'checked' : ''}>
    Zahl am App-Symbol: in wie vielen Szenen ich dran bin</label>
    <small>${blocked ? 'Mitteilungen sind für Plotfolio blockiert. Erlaube sie in den Einstellungen des Geräts, damit die Zahl erscheint.'
      : 'Auf dem iPhone fragt die App beim Einschalten, ob sie Mitteilungen senden darf. Ohne diese Erlaubnis zeigt iOS keine Zahl an. Plotfolio verschickt selbst keine Mitteilungen.'}</small></div>`;
}
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'badge_on') return;
  ui.appBadge = e.target.checked;
  saveUi();
  if (ui.appBadge && needsPermission() && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch { /* ältere Browser */ }
  }
  updateAppBadge();
  render();
  toast(ui.appBadge ? 'Zahl am App-Symbol eingeschaltet' : 'Zahl am App-Symbol ausgeschaltet');
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-setting]');
  if (el) { S.settings[el.dataset.setting] = el.checked; commit('Gespeichert'); }
});

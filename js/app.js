// Einstieg: verbindet Ansichten und Aktionen mit dem Kern und startet die App.
// Aufbau: core.js (Zustand, Zeichnen, Helfer), views/*.js (eine Datei pro Bereich), forms.js (Dialoge).
import { loadState, saveState, requestPersist } from './db.js';
import * as M from './model.js';
import { VERSION, CHANGELOG, compareVersions, entriesSince } from './changelog.js';
import { L, S, actions, commit, dlg, find, render, route, saveUi, setState, setUi, toast, ui, views } from './core.js';
import { openCharForm, openFieldForm, openForumForm, openPersonForm, openSceneForm } from './forms.js';
import { viewCharDetail, viewChars } from './views/characters.js';
import { exportData, viewData } from './views/data.js';
import { openGoalForm, viewGoals } from './views/goals.js';
import { viewFields, viewForums, viewMore, viewPeople } from './views/more.js';
import { flushPostSave, markPosted, newPost, viewPostEditor, viewPosts, viewThread } from './views/posts.js';
import { advanceScene, sceneMenu, viewScenes } from './views/scenes.js';
import { applyTheme, showWhatsNew, versionFooter, viewChangelog, viewSettings } from './views/settings.js';
import { onboard, viewStart, viewWelcome } from './views/start.js';
import { viewTimeline } from './views/timeline.js';

// ---------- Ansichten und Aktionen eintragen ----------
Object.assign(views, {
  welcome: viewWelcome,
  start: (r) => { const o = viewStart(r); o.html += versionFooter(); return o; }, szenen: viewScenes, charaktere: viewChars, charakter: viewCharDetail,
  mehr: viewMore, personen: viewPeople, foren: viewForums, felder: viewFields, daten: viewData,
  posts: viewPosts, post: viewPostEditor, thread: viewThread, einstellungen: viewSettings,
  changelog: viewChangelog, zeitstrahl: viewTimeline, ziele: viewGoals,
});

Object.assign(actions, {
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
  newGoal: () => openGoalForm(null),
  editGoal: (d) => openGoalForm(find('goals', d.id)),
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
});

// ---------- Navigation ----------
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

// ---------- Start ----------
async function init() {
  const raw = await loadState();
  setState(M.normalize(raw));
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

init();

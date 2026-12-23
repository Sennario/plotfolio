// Persönliche Ziele: Übersicht, Block für die Startseite und Formular.
import * as M from '../model.js';
import * as G from '../goals.js';
import { L, S, byName, cmp, commit, dlg, fmtNum, h } from '../core.js';
import { openForm } from '../forms.js';

const ORDER = { open: 0, future: 1, done: 2, expired: 3 };

function goalItems() {
  return M.live(S.goals)
    .map((g) => ({ g, P: G.goalProgress(g, S, L) }))
    .sort((a, b) => ORDER[a.P.state] - ORDER[b.P.state] || (a.P.end ?? Infinity) - (b.P.end ?? Infinity) || cmp(a.g.createdAt, b.g.createdAt));
}

function goalRow({ g, P }, attrs, tag) {
  const text = G.goalText(g, S, L);
  return `<${tag} class="goal ${P.state}" ${attrs}>
    <span class="goal-head"><b>${h(g.title || text)}</b><span class="goal-num">${fmtNum(P.value)} / ${fmtNum(P.target)}</span></span>
    ${g.title ? `<small>${h(text)}</small>` : ''}
    <span class="goal-bar" role="progressbar" aria-label="${h(g.title || text)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${P.percent}"><i style="width:${P.percent}%"></i></span>
    <small>${h(G.goalStatus(g, P))}</small></${tag}>`;
}

/** Block „Meine Ziele“ für die Startseite. */
export function goalsBlock() {
  const items = goalItems().filter((x) => G.goalOnStart(x.g, x.P));
  if (!items.length) return M.live(S.goals).length ? '' : '<p class="goal-invite"><a href="#/ziele">🎯 Persönliches Ziel setzen</a></p>';
  return `<h2 class="section-title">Meine Ziele</h2>
    <div class="card goals">${items.map((x) => goalRow(x, 'href="#/ziele"', 'a')).join('')}</div>`;
}

export function viewGoals() {
  const items = goalItems();
  return {
    title: 'Ziele', tab: 'mehr',
    html: `
    <p class="muted"><small>Gezählt werden deine Posts im Archiv. Tippst du bei „Gepostet ✓“ auf „Nur weitergeben“, landet der Post nicht im Archiv und zählt nicht mit.</small></p>
    ${items.length ? `<div class="card goals">${items.map((x) => goalRow(x, `type="button" data-act="editGoal" data-id="${h(x.g.id)}"`, 'button')).join('')}</div>`
      : '<div class="empty">Noch keine Ziele.<br><small>Zum Beispiel: 5 Posts pro Monat, 3 Posts pro Woche mit einem Charakter oder 2 Posts ab 4.000 Zeichen in einer Szene.</small><br><br><button class="btn primary" data-act="newGoal">Erstes Ziel anlegen</button></div>'}
    <button class="fab" data-act="newGoal" title="Neues Ziel">+</button>`,
  };
}

export function openGoalForm(g) {
  const chars = [...L.chars.values()].filter(L.isMineChar).sort(byName).map((c) => ({ value: c.id, label: c.name }));
  const scenes = M.live(S.scenes)
    .sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || cmp(a.title, b.title))
    .map((sc) => ({ value: sc.id, label: (sc.title || 'Ohne Titel') + (sc.status === 'done' ? ' (erledigt)' : '') }));
  // Eine nicht mehr wählbare Auswahl erhalten, damit das Ziel beim Speichern nicht unbemerkt „alle“ meint
  const keep = (list, id, label) => { if (id && !list.some((o) => o.value === id)) list.push({ value: id, label }); };
  keep(chars, g?.characterId, L.chars.get(g?.characterId)?.name || '(gelöschter Charakter)');
  keep(scenes, g?.sceneId, '(gelöschte Szene)');

  const len = G.goalLength(g || {});
  const lenMode = len.min && len.max ? 'between' : len.min ? 'min' : len.max ? 'max' : '';
  const usesMin = (m) => m === 'min' || m === 'between';
  const usesMax = (m) => m === 'max' || m === 'between';

  openForm({
    title: g ? 'Ziel bearbeiten' : 'Neues Ziel',
    fields: [
      { key: 'target', label: 'Wie viel?', type: 'number', required: true },
      { key: 'unit', label: 'Was zählt?', type: 'select', options: [{ value: 'posts', label: 'Posts' }, { value: 'chars', label: 'Zeichen insgesamt' }] },
      { key: 'lenMode', label: 'Länge pro Post', type: 'select', options: [{ value: '', label: 'egal, jeder Post zählt' }, { value: 'min', label: 'mindestens …' }, { value: 'max', label: 'höchstens …' }, { value: 'between', label: 'zwischen … und …' }] },
      { key: 'minChars', label: 'Mindestzeichen', type: 'number', placeholder: 'z. B. 4000' },
      { key: 'maxChars', label: 'Höchstzeichen', type: 'number', placeholder: 'z. B. 1500' },
      { key: 'period', label: 'Zeitraum', type: 'select', options: Object.entries(G.GOAL_PERIODS).map(([value, label]) => ({ value, label })), hint: 'Wochen beginnen am Montag. Wiederkehrende Ziele starten jedes Mal wieder bei 0.' },
      { key: 'startAt', label: 'Zählt ab', type: 'date' },
      { key: 'endAt', label: 'Bis (optional)', type: 'date' },
      { key: 'characterId', label: 'Charakter', type: 'select', options: [{ value: '', label: 'alle meine Charaktere' }, ...chars] },
      { key: 'sceneId', label: 'Szene', type: 'select', options: [{ value: '', label: 'alle Szenen' }, ...scenes] },
      { key: 'title', label: 'Eigener Name (optional)', placeholder: 'z. B. Winter-Challenge' },
    ],
    values: { unit: 'posts', period: 'month', ...(g || {}), lenMode, startAt: g?.startAt || M.now() },
    validate: (v) => {
      if (!(Number.isInteger(v.target) && v.target > 0)) return 'Bitte bei „Wie viel?“ eine ganze Zahl ab 1 eintragen';
      if (v.unit === 'posts') {
        const bad = (n) => !(Number.isInteger(n) && n > 0);
        if (usesMin(v.lenMode) && bad(v.minChars)) return 'Bitte bei „Mindestzeichen“ eine ganze Zahl ab 1 eintragen';
        if (usesMax(v.lenMode) && bad(v.maxChars)) return 'Bitte bei „Höchstzeichen“ eine ganze Zahl ab 1 eintragen';
        if (v.lenMode === 'between' && v.maxChars < v.minChars) return '„Höchstzeichen“ ist kleiner als „Mindestzeichen“';
      }
      if (v.period === 'once' && v.startAt && v.endAt && v.endAt < v.startAt) return '„Bis“ liegt vor „Zählt ab“';
      return null;
    },
    onSave: async (v) => {
      const mode = v.unit === 'posts' ? v.lenMode : '';
      delete v.lenMode;
      if (!usesMin(mode)) v.minChars = null;
      if (!usesMax(mode)) v.maxChars = null;
      if (v.period !== 'once') v.startAt = v.endAt = null;
      M.upsert(S, 'goals', { ...(g ? { id: g.id } : {}), ...v });
      await commit('Ziel gespeichert');
    },
    onDelete: g ? async () => { M.remove(S, 'goals', g.id); await commit('Ziel gelöscht'); } : null,
    deleteText: 'Ziel löschen? Deine Posts bleiben erhalten.',
  });

  // Nur passende Felder zeigen
  const form = dlg.querySelector('form');
  const el = (k) => form.elements.namedItem(k);
  const sync = () => {
    const posts = el('unit').value === 'posts', mode = el('lenMode').value;
    el('lenMode').closest('.field').hidden = !posts;
    el('minChars').closest('.field').hidden = !posts || !usesMin(mode);
    el('maxChars').closest('.field').hidden = !posts || !usesMax(mode);
    for (const k of ['startAt', 'endAt']) el(k).closest('.field').hidden = el('period').value !== 'once';
  };
  for (const k of ['unit', 'period', 'lenMode']) el(k).addEventListener('change', sync);
  sync();
}

// Sichern, Export und Import.
import { isPersisted } from '../db.js';
import * as M from '../model.js';
import { L, S, afterRender, commit, fmtDate, setState, setUi, toast, ui } from '../core.js';
import { openSheet } from '../forms.js';

// ---------- Export / Import ----------
export function viewData() {
  const canShare = !!navigator.canShare;
  const btns = (mode) => `
    ${canShare ? `<button class="btn primary" data-act="exportData" data-mode="${mode}" data-how="share">Teilen …</button>` : ''}
    <button class="btn ${canShare ? '' : 'primary'}" data-act="exportData" data-mode="${mode}" data-how="download">Herunterladen</button>`;
  return {
    title: 'Daten', tab: 'mehr',
    html: `
    <div class="card">
      <h3>Komplette Sicherung</h3>
      <p class="meta">Alle Personen, Foren, Charaktere, Szenen, Posts, Ziele und eigenen Felder als eine Datei. ${ui.lastExport ? `Letzte Sicherung: ${fmtDate(ui.lastExport)}.` : 'Noch keine Sicherung.'}</p>
      <div class="row">${btns('all')}</div>
    </div>
    <div class="card">
      <h3>Charaktere weitergeben</h3>
      <p class="meta">Für Freunde: nur Charaktere mit Spieler und Forum, ohne Szenen, Posts und Ziele.</p>
      <div class="row">${btns('chars-mine').replaceAll('Teilen …', 'Meine teilen …').replaceAll('Herunterladen', 'Meine herunterladen')}</div>
      <div class="row" style="margin-top:8px">${btns('chars-all').replaceAll('Teilen …', 'Alle teilen …').replaceAll('Herunterladen', 'Alle herunterladen')}</div>
    </div>
    <div class="card">
      <h3>Importieren</h3>
      <p class="meta"><b>Zusammenführen</b> ergänzt neue Einträge und übernimmt neuere Änderungen. <b>Ersetzen</b> stellt eine komplette Sicherung wieder her.</p>
      <button class="btn primary" data-act="importData">Datei wählen …</button>
      <input type="file" id="importFile" accept=".json,.txt,application/json,text/plain" hidden>
    </div>
    <div class="card">
      <h3>Speicher</h3>
      <p class="meta" id="persistInfo">Wird geprüft …</p>
      <button class="btn" data-act="persist">Dauerhaften Speicher anfordern</button>
    </div>`,
  };
}

export async function exportData(mode, how) {
  const payload = M.buildExport(S, L, mode);
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const name = mode === 'all' ? `plotfolio-sicherung-${stamp}.json` : `plotfolio-charaktere-${stamp}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  let note = 'Export erstellt';
  if (how === 'share') {
    // Klappt das Teilen nicht, wird die Datei stattdessen heruntergeladen. Die Meldung nennt den
    // genauen Fehler, damit sich das Problem auf dem jeweiligen Gerät gezielt beheben lässt.
    // Chrome auf Android teilt nur bestimmte Endungen und lehnt .json mit „NotAllowedError:
    // Permission denied“ ab, obwohl canShare zustimmt. Dort deshalb als .txt teilen (Inhalt gleich).
    const android = /Android/i.test(navigator.userAgent);
    const file = android
      ? new File([blob], name.replace(/\.json$/, '.txt'), { type: 'text/plain' })
      : new File([blob], name, { type: 'application/json' });
    if (!navigator.canShare?.({ files: [file] })) {
      how = 'download';
      note = 'Teilen geht hier nicht, die Datei wurde heruntergeladen';
    } else {
      try { await navigator.share({ files: [file], title: name }); }
      catch (e) {
        if (e.name === 'AbortError') return; // selbst abgebrochen
        console.warn('Teilen fehlgeschlagen', e);
        how = 'download';
        note = `Teilen fehlgeschlagen (${e.name || 'Fehler'}${e.message ? `: ${e.message}` : ''}). Die Datei wurde heruntergeladen.`;
      }
    }
  }
  if (how === 'download') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  if (mode === 'all') setUi({ lastExport: M.now() });
  toast(note, null, note.length > 60 ? 10000 : undefined);
}

document.addEventListener('change', async (e) => {
  if (e.target.id !== 'importFile') return;
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let parsed = null;
  try { parsed = M.parseImport(JSON.parse(await file.text())); } catch { /* unten behandelt */ }
  if (!parsed) return toast('Keine gültige Plotfolio-Datei');
  const n = (c) => M.live(parsed.data[c]).length;
  const desc = `${n('characters')} Charaktere, ${n('scenes')} Szenen, ${n('posts')} Posts, ${n('goals')} Ziele, ${n('people')} Personen, ${n('forums')} Foren`;
  const items = [
    { label: 'Zusammenführen (empfohlen)', fn: async () => {
      const r = M.mergeInto(S, parsed.data, { keepMe: !L.me });
      location.hash = '#/start';
      await commit(`${r.added} neu, ${r.updated} aktualisiert`);
    } },
  ];
  if (parsed.kind === 'full') items.push({ label: 'Alles ersetzen', danger: true, fn: async () => {
    if (!confirm('Alle Daten auf diesem Gerät werden durch die Datei ersetzt. Fortfahren?')) return;
    setState(parsed.data);
    location.hash = '#/start';
    await commit('Daten wiederhergestellt');
  } });
  openSheet(`Import: ${desc}`, items);
});

export async function updatePersistInfo() {
  const el = document.getElementById('persistInfo');
  if (!el) return;
  const p = await isPersisted();
  el.textContent = p === true ? 'Dauerhaft: Der Browser löscht die Daten nicht von selbst.'
    : p === false ? 'Nicht dauerhaft: Bei Speichermangel könnte der Browser Daten löschen. Regelmäßig sichern!'
    : 'Unbekannt (vom Browser nicht unterstützt). Regelmäßig sichern!';
}
afterRender.push(() => { if (document.getElementById('persistInfo')) updatePersistInfo(); });

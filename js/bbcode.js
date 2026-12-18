// Stellt Forenposts formatiert dar: BBCode und HTML werden in sicheres HTML umgewandelt.
//
// Ablauf: 1. BBCode → HTML (per Regeln unten)  2. Das Ergebnis wird "gereinigt": Nur erlaubte
// Tags, Attribute und CSS-Eigenschaften bleiben übrig. Skripte, Event-Handler (onclick …),
// iframes usw. fliegen raus. So kann ein eingefügter fremder Post keinen Schaden anrichten.

const SIZES = [10, 13, 16, 18, 24, 32, 48]; // [size=1] … [size=7] bzw. <font size>
const clean = (v) => String(v).trim().replace(/^["']|["']$/g, '').replace(/["<>]/g, '');

function sizeCss(v) {
  v = clean(v);
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    return n <= 7 ? `${SIZES[Math.max(1, n) - 1]}px` : `${Math.min(48, Math.max(8, n))}px`;
  }
  return /^\d+(\.\d+)?(px|pt|em|rem|%)$/.test(v) ? v : null;
}

const BLOCK = 'list|\\*|quote|center|left|right|justify|align|code|spoiler|hr';
const SIMPLE = { b: 'b', i: 'i', u: 'u', s: 's', strike: 's', sup: 'sup', sub: 'sub' };
const RULES = [
  [/\[code\]([\s\S]*?)\[\/code\]/gi, (m, x) => `<code>${x.replace(/</g, '&lt;').replace(/\[/g, '&#91;')}</code>`],
  [/\[(b|i|u|s|strike|sup|sub)\]([\s\S]*?)\[\/\1\]/gi, (m, t, x) => { const g = SIMPLE[t.toLowerCase()]; return `<${g}>${x}</${g}>`; }],
  [/\[colou?r=([^\]]+)\]([\s\S]*?)\[\/colou?r\]/gi, (m, c, x) => `<span style="color:${clean(c)}">${x}</span>`],
  [/\[size=([^\]]+)\]([\s\S]*?)\[\/size\]/gi, (m, v, x) => { const c = sizeCss(v); return c ? `<span style="font-size:${c}">${x}</span>` : x; }],
  [/\[font=([^\]]+)\]([\s\S]*?)\[\/font\]/gi, (m, f, x) => `<span style="font-family:${clean(f)}">${x}</span>`],
  [/\[(center|left|right|justify)\]([\s\S]*?)\[\/\1\]/gi, (m, a, x) => `<div style="text-align:${a.toLowerCase()}">${x}</div>`],
  [/\[align=["']?(center|left|right|justify)["']?\]([\s\S]*?)\[\/align\]/gi, (m, a, x) => `<div style="text-align:${a.toLowerCase()}">${x}</div>`],
  [/\[url\]([\s\S]*?)\[\/url\]/gi, (m, u) => `<a href="${clean(u)}">${u}</a>`],
  [/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, (m, u, x) => `<a href="${clean(u)}">${x}</a>`],
  [/\[img(?:=[^\]]*)?\]([\s\S]*?)\[\/img\]/gi, (m, u) => `<img src="${clean(u)}" alt="">`],
  [/\[quote(?:=([^\]]*))?\]([\s\S]*?)\[\/quote\]/gi, (m, n, x) => `<blockquote>${n ? `<cite>${clean(n)}</cite>` : ''}${x}</blockquote>`],
  [/\[spoiler(?:=([^\]]*))?\]([\s\S]*?)\[\/spoiler\]/gi, (m, n, x) => `<details><summary>${n ? clean(n) : 'Spoiler'}</summary>${x}</details>`],
  [/\[list(?:=([^\]]*))?\]([\s\S]*?)\[\/list\]/gi, (m, t, x) => {
    const tag = t ? 'ol' : 'ul';
    return `<${tag}>${x.split(/\[\*\]/).slice(1).map((i) => `<li>${i}</li>`).join('')}</${tag}>`;
  }],
  [/\[hr\]/gi, () => '<hr>'],
];

export function bbcodeToHtml(src) {
  let s = String(src || '').replace(/\r\n?/g, '\n');
  // Zeilenumbrüche direkt an Block-Tags würden sonst als Leerzeilen erscheinen
  s = s.replace(new RegExp(`\\n?(\\[\\/?(?:${BLOCK})(?:=[^\\]]*)?\\])\\n?`, 'gi'), '$1');
  // mehrfach, damit verschachtelte Tags ([b][i]…[/i][/b]) aufgelöst werden
  for (let pass = 0; pass < 6; pass++) {
    const before = s;
    for (const [re, fn] of RULES) s = s.replace(re, fn);
    if (s === before) break;
  }
  return s;
}

// ---------- Reinigung ----------
const TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ins', 'sub', 'sup', 'small', 'big', 'br', 'p', 'div', 'span',
  'center', 'blockquote', 'cite', 'ul', 'ol', 'li', 'hr', 'a', 'img', 'font', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'code', 'pre',
  'details', 'summary', 'table', 'thead', 'tbody', 'tr', 'td', 'th']);
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'head', 'title', 'meta',
  'link', 'base', 'form', 'input', 'button', 'textarea', 'select', 'audio', 'video', 'frame', 'frameset']);
const STYLE_PROPS = new Set(['color', 'background-color', 'font-weight', 'font-style', 'text-decoration', 'text-align', 'font-size',
  'font-family', 'letter-spacing', 'line-height', 'text-transform', 'font-variant', 'text-indent']);

function cleanStyle(st) {
  return String(st || '').split(';').map((d) => {
    const i = d.indexOf(':');
    if (i < 0) return '';
    const p = d.slice(0, i).trim().toLowerCase();
    const v = d.slice(i + 1).trim();
    if (!STYLE_PROPS.has(p) || !v || v.length > 100 || /url\s*\(|expression|javascript:|@|[<>\\{}]/i.test(v)) return '';
    return `${p}:${v}`;
  }).filter(Boolean).join(';');
}
const okUrl = (u) => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '');

export function sanitize(html) {
  // DOMParser erzeugt ein "totes" Dokument: Darin läuft kein Skript und kein Bild wird geladen.
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, 'text/html');
  const root = document.createElement('div');

  (function walk(src, dst) {
    for (const n of src.childNodes) {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (DROP.has(tag)) continue;
      if (!TAGS.has(tag)) { walk(n, dst); continue; } // unbekanntes Tag: nur den Inhalt übernehmen

      let el;
      const styles = [];
      if (tag === 'font') {
        el = document.createElement('span');
        if (n.getAttribute('color')) styles.push(`color:${n.getAttribute('color')}`);
        if (n.getAttribute('face')) styles.push(`font-family:${n.getAttribute('face')}`);
        const sz = n.getAttribute('size');
        if (sz && /^[1-7]$/.test(sz)) styles.push(`font-size:${SIZES[Number(sz) - 1]}px`);
      } else if (tag === 'center') {
        el = document.createElement('div');
        styles.push('text-align:center');
      } else el = document.createElement(tag);

      if (n.getAttribute('style')) styles.push(n.getAttribute('style'));
      const align = n.getAttribute('align');
      if (align && /^(left|right|center|justify)$/i.test(align)) styles.push(`text-align:${align.toLowerCase()}`);
      const css = cleanStyle(styles.join(';'));
      if (css) el.setAttribute('style', css);

      if (tag === 'a') {
        const u = okUrl(n.getAttribute('href'));
        if (u) { el.setAttribute('href', u); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
      }
      if (tag === 'img') {
        const u = okUrl(n.getAttribute('src'));
        if (!u) continue;
        el.setAttribute('src', u);
        el.setAttribute('alt', n.getAttribute('alt') || '');
        el.setAttribute('loading', 'lazy');
        el.setAttribute('referrerpolicy', 'no-referrer');
      }
      if (tag === 'td' || tag === 'th') for (const a of ['colspan', 'rowspan']) { const v = n.getAttribute(a); if (v && /^\d{1,2}$/.test(v)) el.setAttribute(a, v); }
      dst.appendChild(el);
      walk(n, el);
    }
  })(doc.body, root);

  return root.innerHTML;
}

/** Post-Text → sicheres, formatiertes HTML. */
export const renderPost = (text) => sanitize(bbcodeToHtml(text));

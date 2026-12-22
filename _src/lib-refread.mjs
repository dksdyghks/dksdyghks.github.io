// Reads back the RIS and BibTeX files refexport.js writes, and the plain ones other tools write — for the tests only (the
// round trip: nothing a record holds is lost). The app itself only writes them.
import { pagesOf } from './site/shelf/refs.js';

const dotDay = (d) => { const m = /^(\d{4})\/(\d{2})\/(\d{2})\/?/.exec(String(d || '')); return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : ''; };

const BACK = { JOUR: 'article', CHAP: 'chapter', BOOK: 'book', THES: 'thesis', CASE: 'case', STAT: 'statute', BILL: 'bill', GEN: 'misc' };
export function risParse(text) {
  const out = [];
  let cur = null, last = '';
  for (const line of String(text || '').replace(/^\ufeff/, '').split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9])  - ?(.*)$/.exec(line);
    if (!m) { if (cur && last && line.trim()) cur[last][cur[last].length - 1] += ' ' + line.trim(); continue; }   // (a value folded onto the next line)
    const [, tag, value] = m;
    if (tag === 'TY') { cur = { TY: [value.trim()] }; last = 'TY'; continue; }
    if (!cur) continue;
    if (tag === 'ER') { out.push(back(cur)); cur = null; last = ''; continue; }
    (cur[tag] = cur[tag] || []).push(value.trim()); last = tag;
  }
  if (cur) out.push(back(cur));
  return out;
}
function back(t) {
  const g = (k) => (t[k] ? t[k][0] : '');
  let type = BACK[g('TY')] || 'misc';
  if (type === 'case' && g('PB') === '헌법재판소') type = 'ccase';
  const r = { type, authors: t.AU || t.A1 || [], more: g('C7'), title: g('TI') || g('T1'), raw: '' };
  const set = (k, v) => { if (v !== '' && v != null) r[k] = v; };
  set('year', g('PY').slice(0, 4)); set('month', g('C6')); set('pin', g('C8')); set('doi', g('DO')); set('url', g('UR'));
  switch (type) {
    case 'article': case 'chapter': {
      set('journal', g('JO') || g('T2') || g('JF')); set('volume', g('VL')); set('issue', g('IS')); set('publisher', g('PB')); set('volWord', g('C1')); set('serial', g('C2'));
      const p = pagesOf(g('SP') + (g('EP') ? '-' + g('EP') : ''));
      if (p) r.pages = p;
      break;
    }
    case 'book': set('edition', g('ET')); set('publisher', g('PB')); break;
    case 'thesis': set('school', g('PB')); set('degree', (/^(박사|석사)/.exec(g('M3')) || ['', ''])[1]); break;
    case 'case': r.title = ''; set('court', g('PB')); r.date = dotDay(g('DA')); set('no', g('M1')); r.kindWord = g('M3') || '판결'; r.enbanc = g('C1') === '전원합의체'; r.reporter = g('C2'); r.by = g('C3'); r.pin = r.pin || ''; delete r.year; break;
    case 'ccase': r.title = ''; r.court = '헌법재판소'; r.date = dotDay(g('DA')); set('no', g('M1')); r.joined = g('C1') === '등'; r.reporter = g('C2'); r.also = g('C4'); r.panel = g('C5'); r.pin = r.pin || ''; delete r.year; break;
    case 'statute': r.law = g('TI'); r.title = ''; r.article = g('SE'); r.old = g('C1') === '구'; r.oldNote = g('C2'); delete r.year; break;
    case 'bill': set('no', g('M1')); r.date = dotDay(g('DA')); r.by = g('C1'); delete r.year; break;
    default: r.raw = g('N1') || r.title;
  }
  return r;
}

const untex = (s) => String(s).replace(/\\textbackslash\{\}/g, '\u0001').replace(/\\textasciitilde\{\}/g, '~').replace(/\\textasciicircum\{\}/g, '^').replace(/\\([{}%&#_$])/g, '$1').replace(/\u0001/g, '\\');
// entries as this module writes them, and the plain ones other tools write: @type{key, field = {value} | "value" | number, …}
export function bibtexParse(text) {
  const s = String(text || ''), out = [];
  let i = 0;
  const ws = () => { while (i < s.length && /[\s,]/.test(s[i])) i++; };
  while ((i = s.indexOf('@', i)) >= 0) {
    const m = /^@([A-Za-z]+)\s*\{\s*([^,\s{}]*)\s*,/.exec(s.slice(i, i + 300));
    if (!m) { i++; continue; }
    i += m[0].length;
    const f = {};
    for (;;) {
      ws();
      if (i >= s.length || s[i] === '}') { i++; break; }
      const k = /^([A-Za-z][\w-]*)\s*=\s*/.exec(s.slice(i, i + 80));
      if (!k) { i++; continue; }
      i += k[0].length;
      let v = '';
      if (s[i] === '{') { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '{') d++; else if (s[j] === '}') { d--; if (!d) break; } } v = s.slice(i + 1, j); i = j + 1; }
      else if (s[i] === '"') { let j = i + 1; for (; j < s.length && s[j] !== '"'; j++) if (s[j] === '\\') j++; v = s.slice(i + 1, j); i = j + 1; }
      else { const n = /^[^,}\s]+/.exec(s.slice(i)); v = n ? n[0] : ''; i += v.length; }
      f[k[1].toLowerCase()] = v;
    }
    out.push(bibBack(m[1].toLowerCase(), f));
  }
  return out;
}
function bibBack(type, f) {
  const g = (k) => untex(f[k] || '').trim();
  const kind = g('x-kind') || { article: 'article', incollection: 'chapter', inproceedings: 'chapter', book: 'book', phdthesis: 'thesis', mastersthesis: 'thesis' }[type] || 'misc';
  // authors: ' and ' between people, outside braces; a braced name is one name
  const authors = [];
  { const a = f.author || ''; let d = 0, cur = ''; for (let i = 0; i < a.length; i++) { if (a[i] === '{') { d++; if (d === 1) continue; } else if (a[i] === '}') { d--; if (d === 0) continue; } if (!d && /^\s+and\s+/i.test(a.slice(i))) { authors.push(untex(cur).trim()); cur = ''; i += /^\s+and\s+/i.exec(a.slice(i))[0].length - 1; continue; } cur += a[i]; } if (cur.trim()) authors.push(untex(cur).trim()); }
  const r = { type: kind, authors, more: g('x-more'), title: g('title'), raw: '' };
  const set = (k, v) => { if (v !== '' && v != null) r[k] = v; };
  set('year', g('year')); set('month', g('month')); set('pin', g('x-pin')); set('doi', g('doi')); set('url', g('url'));
  switch (kind) {
    case 'article': case 'chapter': {
      set('journal', g('journal') || g('booktitle')); set('volume', g('volume')); set('issue', g('number')); set('publisher', g('publisher')); set('volWord', g('x-volword')); set('serial', g('x-serial'));
      const p = pagesOf(g('pages').replace(/--/, '-')); if (p) r.pages = p;
      break;
    }
    case 'book': set('edition', g('edition')); set('publisher', g('publisher')); break;
    case 'thesis': set('school', g('school')); set('degree', type === 'mastersthesis' ? '석사' : (/^(박사|석사)/.exec(g('type')) || ['', type === 'phdthesis' && !g('type') ? '박사' : ''])[1]); break;
    case 'case': r.title = ''; set('court', g('x-court')); r.date = g('x-date'); set('no', g('x-number')); r.kindWord = g('x-decision') || '판결'; r.enbanc = !!g('x-enbanc'); r.reporter = g('x-reporter'); r.by = g('x-by'); r.pin = r.pin || ''; delete r.year; break;
    case 'ccase': r.title = ''; r.court = '헌법재판소'; r.date = g('x-date'); set('no', g('x-number')); r.joined = !!g('x-joined'); r.reporter = g('x-reporter'); r.also = g('x-also'); r.panel = g('x-panel'); r.pin = r.pin || ''; delete r.year; break;
    case 'statute': r.law = g('title'); r.title = ''; r.article = g('x-article'); r.old = !!g('x-old'); r.oldNote = g('x-oldnote'); delete r.year; break;
    case 'bill': set('no', g('x-number')); r.date = g('x-date'); r.by = g('x-by'); delete r.year; break;
    default: r.raw = g('note') || r.title;
  }
  return r;
}

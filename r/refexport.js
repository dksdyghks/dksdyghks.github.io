// 참고문헌 내보내기: the records of refs.js as RIS and BibTeX, for EndNote, Zotero, Mendeley, RefWorks and LaTeX.
// Made on this device; nothing is sent anywhere. Pure and without DOM: test-refs.mjs reads the files back (lib-refread.mjs)
// and nothing a record holds is lost on the way out and in again.
//
// RIS: one tag a line ('TY  - JOUR'), a record ends with 'ER  - '. Reference managers know papers, books and theses by their
// own tags; a judgment, a decision or a statute has no tag every manager agrees on, so besides the nearest type (CASE, STAT,
// BILL) the whole Korean citation always goes in N1 — whatever a manager makes of the rest, the line to paste is there.
// Fields RIS has no tag for (권/집, 통권, 전원합의체 …) ride in 'C1'–'C8' and can be read back from there.
import { full } from './refs.js';

const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim();
const TYPE = { article: 'JOUR', chapter: 'CHAP', book: 'BOOK', thesis: 'THES', case: 'CASE', ccase: 'CASE', statute: 'STAT', bill: 'BILL', misc: 'GEN' };
const isoDay = (d) => { const m = /(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\./.exec(String(d || '')); return m ? `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}/` : ''; };

function risOne(r) {
  const L = [];
  const add = (tag, v) => { const t = clean(v); if (t) L.push(`${tag}  - ${t}`); };
  add('TY', TYPE[r.type] || 'GEN');
  for (const a of r.authors || []) add('AU', a);
  switch (r.type) {
    case 'article': case 'chapter':
      add('TI', r.title); add('JO', r.journal); add('T2', r.journal); add('VL', r.volume); add('IS', r.issue || r.issueText); add('PB', r.publisher);
      if (r.pages) { add('SP', r.pages.first); add('EP', r.pages.last || ''); }
      add('C1', r.volWord); add('C2', r.serial);
      break;
    case 'book': add('TI', r.title); add('ET', r.edition); add('PB', r.publisher); break;
    case 'thesis': add('TI', r.title); add('PB', r.school); add('M3', r.degree ? r.degree + '학위논문' : '학위논문'); break;
    case 'case':
      add('TI', `${r.court} ${r.no}`); add('PB', r.court); add('DA', isoDay(r.date)); add('M1', r.no); add('M3', r.kindWord);
      add('C1', r.enbanc ? '전원합의체' : ''); add('C2', r.reporter); add('C3', r.by);
      break;
    case 'ccase':
      add('TI', `헌재 ${r.no}${r.joined ? '등' : ''}`); add('PB', '헌법재판소'); add('DA', isoDay(r.date)); add('M1', r.no); add('M3', '결정');
      add('C1', r.joined ? '등' : ''); add('C2', r.reporter); add('C4', r.also); add('C5', r.panel);
      break;
    case 'statute': add('TI', r.law); add('SE', r.article); add('C1', r.old ? '구' : ''); add('C2', r.oldNote); break;
    case 'bill': add('TI', r.title); add('M1', r.no); add('DA', isoDay(r.date)); add('C1', r.by); break;
    default: add('TI', r.title);
  }
  add('PY', r.year || (/^\d{4}/.exec(r.date || '') || [''])[0]);
  add('C6', r.month); add('C7', r.more); add('C8', r.pin);
  add('DO', r.doi); add('UR', r.url);
  add('LA', /[가-힣]/.test(`${r.title || ''}${r.law || ''}${r.court || ''}`) ? 'ko' : '');
  add('N1', full(r, { list: true }));
  L.push('ER  - ');
  return L.join('\r\n');
}
// the file: UTF-8 with its mark (EndNote takes a file without one for the system's code page and breaks the Korean)
export const ris = (recs) => '\ufeff' + recs.filter(Boolean).map(risOne).join('\r\n\r\n') + '\r\n';

/* ---------------- BibTeX ---------------- */
// A key BibTeX itself can read must be ASCII: the first author's name in Latin letters (국어의 로마자 표기법, letter for
// letter — a key, not a spelling), the year, and a letter when two works would share it.
const CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
export function romanize(s) {
  let out = '';
  for (const ch of String(s || '').normalize('NFC')) {
    const c = ch.codePointAt(0) - 0xac00;
    if (c >= 0 && c < 11172) out += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28];
    else if (/[A-Za-z0-9]/.test(ch)) out += ch.toLowerCase();
  }
  return out;
}
function bibKeys(recs) {
  const used = new Map();
  return recs.map((r) => {
    const who = (r.authors || [])[0] || r.court || r.law || r.title || 'ref';
    const fam = /[가-힣]/.test(who) ? who.replace(/\s+/g, '') : (/,/.test(who) ? who.split(',')[0] : who.split(/\s+/).pop());
    const base = (romanize(fam).slice(0, 24) || 'ref') + (r.year || (/^\d{4}/.exec(r.date || '') || [''])[0]) + (r.no ? romanize(r.no) : '');
    const n = used.get(base) || 0; used.set(base, n + 1);
    return n ? base + String.fromCharCode(97 + ((n - 1) % 26)) + (n > 26 ? Math.floor((n - 1) / 26) : '') : base;
  }).map((k, i, all) => (all.indexOf(k) === i ? k : k + 'x' + i));
}
const tex = (s) => clean(s).replace(/\\/g, '\\textbackslash ').replace(/([{}%&#_$])/g, '\\$1').replace(/~/g, '\\textasciitilde ').replace(/\^/g, '\\textasciicircum ').replace(/\\textbackslash /g, '\\textbackslash{}').replace(/\\textasciitilde /g, '\\textasciitilde{}').replace(/\\textasciicircum /g, '\\textasciicircum{}');
const BIBTYPE = { article: 'article', chapter: 'incollection', book: 'book', thesis: 'phdthesis', case: 'misc', ccase: 'misc', statute: 'misc', bill: 'misc', misc: 'misc' };

export function bibtex(recs) {
  const list = recs.filter(Boolean), keys = bibKeys(list);
  return list.map((r, i) => {
    const f = [];
    const add = (k, v) => { const t = clean(v); if (t) f.push(`  ${k} = {${tex(t)}}`); };
    // (a Korean name is one word and must stay one: braces keep BibTeX from reading 'Family, Given' into it)
    const people = (r.authors || []).map((a) => (/[가-힣]/.test(a) ? `{${tex(a)}}` : tex(a))).join(' and ');
    if (people) f.push(`  author = {${people}}`);
    let type = BIBTYPE[r.type] || 'misc';
    if (r.type === 'thesis' && /석사$/.test(r.degree || '')) type = 'mastersthesis';
    switch (r.type) {
      case 'article': case 'chapter':
        add('title', r.title); add(r.type === 'article' ? 'journal' : 'booktitle', r.journal); add('volume', r.volume); add('number', r.issue || r.issueText); add('publisher', r.publisher);
        if (r.pages) add('pages', `${r.pages.first}${r.pages.last ? '--' + r.pages.last : ''}`);
        add('x-volword', r.volWord); add('x-serial', r.serial);
        break;
      case 'book': add('title', r.title); add('edition', r.edition); add('publisher', r.publisher); break;
      case 'thesis': add('title', r.title); add('school', r.school); add('type', r.degree ? r.degree + '학위논문' : '학위논문'); break;
      case 'case': add('title', `${r.court} ${r.no}`); add('x-kind', 'case'); add('x-court', r.court); add('x-date', r.date); add('x-number', r.no); add('x-decision', r.kindWord); add('x-enbanc', r.enbanc ? '전원합의체' : ''); add('x-reporter', r.reporter); add('x-by', r.by); break;
      case 'ccase': add('title', `헌재 ${r.no}${r.joined ? '등' : ''}`); add('x-kind', 'ccase'); add('x-date', r.date); add('x-number', r.no); add('x-joined', r.joined ? '등' : ''); add('x-reporter', r.reporter); add('x-also', r.also); add('x-panel', r.panel); break;
      case 'statute': add('title', r.law); add('x-kind', 'statute'); add('x-article', r.article); add('x-old', r.old ? '구' : ''); add('x-oldnote', r.oldNote); break;
      case 'bill': add('title', r.title); add('x-kind', 'bill'); add('x-number', r.no); add('x-date', r.date); add('x-by', r.by); break;
      default: add('title', r.title); add('x-kind', 'misc');
    }
    add('year', r.year || (/^\d{4}/.exec(r.date || '') || [''])[0]); add('month', r.month); add('x-more', r.more); add('x-pin', r.pin);
    add('doi', r.doi); add('url', r.url);
    if (/[가-힣]/.test(`${r.title || ''}${r.law || ''}${r.court || ''}`)) add('language', 'korean');
    add('note', ['case', 'ccase', 'statute', 'bill', 'misc'].includes(r.type) ? full(r, { list: true }) : '');
    return `@${type}{${keys[i]},\n${f.join(',\n')}\n}`;
  }).join('\n\n') + '\n';
}

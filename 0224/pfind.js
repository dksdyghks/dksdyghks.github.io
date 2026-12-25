// 책장 — 논문 찾기 over every source the server reaches, as one list of papers.
//   국회도서관 (papers.js)   journal papers, theses and books of every year
//   KCI (its own Open API)   every paper KCI holds, of every year, with its abstract and how often it is cited
//   KCI 색인 (kciq.js)       the law papers KCI registered lately, on this device: instant, and there offline
// All are asked together; their rows become one paper each (the same title, with or without its subtitle, the same year and
// first author — or the same KCI id or DOI), each keeping what any of them knows of it, and are ordered by one
// score of our own (a person's own papers first, when a person is asked). Papers alone: a magazine's piece and an issue's own
// (발간사, 목차 …) are left out, whichever source gives them (paperonly.js). A source that cannot be asked (its key not set yet,
// or refused) is simply left out (api.js remembers it).
import * as api from './api.js';
import * as papers from './papers.js';
import * as kciq from './kciq.js';
import * as naming from './naming.js';
import * as terms from './terms.js';
import * as paperonly from './paperonly.js';
import { OPEN } from './research.js';

export const SRC_WAIT = 15000;                            // a source not answered by then is taken for one that failed (Feed.pull)
// These are display deadlines. The server request can still deliver a page.
export const KCI_WAIT = 75000;
const KCI_WORDS_WAIT = 8000;
export const PAGE = 20;                                   // papers shown at a time
const SIZE = { idx: 20, nanet: 20, kci: 10 }, FEW = 8;     // Ten KCI records keep title lookups within the portal response window.
export const NAMES = { nanet: '국회도서관', kci: 'KCI', idx: '모아 둔 논문' };

/* ---------- KCI's answer (articleSearch / articleDetail), read defensively: its element names come from a write-up of KCI's
   guide and have not all been seen live, so each is looked for under the names it may carry; the record's XML is kept ---------- */
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ', middot: '·' };
// (a name not told here, 'auml', is read by the page; KCI wraps some twice: '&amp;auml;')
const named = (m) => { if (typeof document === 'undefined' || !document.createElement) return m; const t = document.createElement('textarea'); t.innerHTML = m; return t.value; };
const ent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? named(m)));
const ents = (s) => ent(ent(s)).replace(/\u2802/g, '·');
// an element's text: CDATA as written (the few marks of HTML some abstracts carry taken out), other markup dropped, entities read
export function xtext(s) {
  const cd = [];
  let t = String(s == null ? '' : s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (m, c) => { cd.push(c); return '\u0000' + (cd.length - 1) + '\u0000'; });
  t = ents(t.replace(/<[^>]+>/g, ' '));
  t = t.replace(/\u0000(\d+)\u0000/g, (m, i) => ents(cd[+i].replace(/<\/?(?:p|br|sup|sub|i|b|u|em|strong|span|div|font)\b[^>]*>/gi, ' ')));
  return t.replace(/\s+/g, ' ').trim();
}
const elRe = (n, g) => new RegExp(`<${reEsc(n)}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${reEsc(n)}\\s*>)`, g ? 'gi' : 'i');
function el1(xml, names) {   // the first element of one of these names: { attrs, inner }
  for (const n of names) { const m = elRe(n).exec(xml); if (m) return { attrs: m[1] || '', inner: m[2] || '' }; }
  return null;
}
const els = (xml, n) => [...String(xml || '').matchAll(elRe(n, true))].map((m) => ({ attrs: m[1] || '', inner: m[2] || '' }));
const attr = (attrs, names) => { for (const n of names) { const m = new RegExp(`\\s${reEsc(n)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(' ' + attrs); if (m) return xtext(m[1] ?? m[2]); } return ''; };
const txt = (xml, names) => { const e = el1(xml, names); return e ? xtext(e.inner) : ''; };
const ORIG = /^(?:original|korean|kor|ko)$/, ENG = /^(?:english|eng|en)$/;
function kciRecord(x) {
  const ji = el1(x, ['journalInfo', 'journal-info']) || { attrs: '', inner: x };
  const ai = el1(x, ['articleInfo', 'article-info']) || { attrs: '', inner: x };
  const a = ai.inner, j = ji.inner;
  const url = txt(a, ['url', 'article-url']);
  let id = attr(ai.attrs, ['article-id', 'articleId', 'id']) || txt(a, ['article-id', 'articleId']) || ((/artiId=(ART\d+)/.exec(url) || [])[1] || '');
  if (!/^ART\d{6,12}$/.test(id)) id = '';
  const titles = els(a, 'article-title').map((e) => ({ lang: attr(e.attrs, ['lang']).toLowerCase(), t: xtext(e.inner) })).filter((e) => e.t);
  const t = (titles.find((e) => ORIG.test(e.lang)) || titles.find((e) => !ENG.test(e.lang)) || titles[0] || { t: txt(a, ['title']) }).t;
  const authors = [], affs = [], affOf = {};
  const ag = el1(a, ['author-group']);
  for (const e of els(ag ? ag.inner : a, 'author')) {
    let name = txt(e.inner, ['name']), aff = txt(e.inner, ['institution', 'affiliation']);
    if (!name) { const s = xtext(e.inner), m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(s); name = m ? m[1] : s; aff = aff || (m ? m[2] : ''); }   // "김갑수(서울교육대학교)"
    name = name.trim();
    if (name && !authors.includes(name)) authors.push(name);
    if (aff && !affs.includes(aff)) affs.push(aff);
    if (name && aff && !affOf[name]) affOf[name] = aff;   // (each author's own, for the sheet: the name with where they are)
  }
  const abs = els(a, 'abstract').map((e) => ({ lang: attr(e.attrs, ['lang']).toLowerCase(), t: xtext(e.inner) })).filter((e) => e.t);
  const ab = (abs.find((e) => ORIG.test(e.lang)) || abs.find((e) => !ENG.test(e.lang)) || { t: '' }).t;
  const cc = el1(a, ['citation-count', 'citationCount']);
  const cites = cc ? (attr(cc.attrs, ['kci']) || xtext(cc.inner)) : '';
  const doiField = txt(a, ['doi']);
  const yr = txt(j, ['pub-year', 'pubYear', 'pubi-year', 'pub-yr']), mon = txt(j, ['pub-mon', 'pubMon', 'pubi-mon', 'pub-month']);
  return {
    id, o: '', t, tEn: (titles.find((e) => ENG.test(e.lang)) || {}).t || '', a: authors, affs, affOf,
    journal: txt(j, ['journal-name', 'journalName', 'journal_name']), publisher: txt(j, ['publisher-name', 'publisherName', 'publisher_name']),
    y: (/\d{4}/.exec(yr) || [''])[0], m: /^\d{1,2}$/.test(mon) && +mon >= 1 && +mon <= 12 ? String(+mon) : '',
    v: txt(j, ['volume', 'vol']), i: txt(j, ['issue', 'isseue', 'iss']),
    fp: txt(a, ['fpage', 'start-page', 'spage']), lp: txt(a, ['lpage', 'end-page', 'epage']),
    open: /^(?:y|yes|true|1)$/i.test(txt(a, ['orte-open-yn', 'open-yn', 'orteOpenYn'])),
    c: /^\d+$/.test(cites) ? Number(cites) : null,
    doi: doiField && papers.catalogueName(doiField), doiField, uci: txt(a, ['uci']),
    url: /^https:\/\/www\.kci\.go\.kr\//.test(url) ? url : '',
    grade: txt(j, ['kci-registration', 'kciRegistration']), cat: txt(a, ['article-categories']),
    kw: els(a, 'keyword').map((e) => xtext(e.inner)).filter(Boolean),
    ab, raw: x,
  };
}
// { total, rows } — rows shaped like the KCI index's (id, journal, publisher, y, m, v, i, fp, lp, open, c, doi, a, t, ab) and
// more (affs, url, grade, kw, raw). An answer that says why it has no records (resultMsg) is a refusal, never "nothing found".
export function kciParse(xml) {
  // KCI can prefix the XML vocabulary. Leave CDATA untouched.
  const s = String(xml || '').replace(/<!\[CDATA\[[\s\S]*?\]\]>|(<\/?)[\w.-]+:(?=[\w.-]+)/g,
    (all, tag) => tag || all).replace(/\bxml:lang(?=\s*=)/g,'lang');
  const out = (el1(s, ['outputData']) || { inner: s }).inner;
  const recs = els(out, 'record');
  const res = el1(out, ['result']);
  const msg = res ? txt(res.inner, ['resultMsg', 'result-msg', 'errMsg', 'message']) : '';
  if (!recs.length && msg) throw Object.assign(new Error(msg), { code: 'kci_refused' });
  if (!recs.length && (!/<MetaData\b/i.test(s) || !/<(?:total|totalCount|total-count)>\s*0\s*<\//i.test(s))) throw Object.assign(new Error('kci'), { code: 'unavailable' });
  const rows = recs.map((r) => kciRecord(r.inner)).filter((r) => r.t);
  const total = Number(txt(res ? res.inner : out, ['total', 'totalCount', 'total-count']).replace(/\D/g, '')) || 0;
  if (recs.length !== rows.length) throw Object.assign(new Error('invalid KCI records'), {code:'unavailable'});
  return { total: Math.max(total, rows.length), rows };
}

/* ---------- each source's rows, as the parts of one paper ---------- */
// a title as the others write it: 국회도서관's catalogue marks (' :부제', ' =부제') as KCI's ' - 부제 -', and quotation marks a
// database doubled (''관습헌법'', ''''관습헌법'''') as one pair. (' = ' before a title in another script, English, is that title
// in the other tongue, and stays.)
export const tidyTitle = papers.tidyTitle;
// an abstract without the label some write before it ('국문초록 본 연구는 …', '요 약', 'Abstract')
const AB_LABEL = /^\s*[[(〈<【]?\s*(?:국문\s*초록|국문\s*요약|한글\s*초록|초\s*록|요\s*약|요\s*지|abstract|summary)\s*[\])〉>】]?(?=[\s:：.\-–—]|$)[\s:：.\-–—]*/i;
const tidyAb = (s) => String(s || '').replace(AB_LABEL, '');
// (a paper of KCI's yearly list, no id: its publisher is KCI's short form, '부설법학연구소', which would keep it apart from the same
// paper found elsewhere under the full name — left out)
const splitCombinedAuthors = (list) => (list || []).flatMap((a) => {
  const s = naming.closeName(String(a || '').trim());
  return /^[가-힣]{2,5}(?:\s*[·⋅ㆍ・]\s*[가-힣]{2,5})+$/.test(s) ? s.split(/\s*[·⋅ㆍ・]\s*/) : [s];
});
const fromIdx = (x) => ({ src: 'idx', t: tidyTitle(x.t), a: splitCombinedAuthors(x.a), journal: x.journal, publisher: x.id || x.sere || ['인권법평론','법학연구','Journal of Korean Law'].includes(x.journal) ? x.publisher : '', sere:x.sere, y: x.y, m: x.m, v: x.v, i: x.i, fp: x.fp, lp: x.lp, doi: x.doi, ab: tidyAb(x.ab), c: Number.isFinite(x.c) ? x.c : null, open: !!x.open, free: !!x.free, kci: x.id, row: x.row, o: x.o, kw: x.kw || [], kind: 'ARTICLE', raw: x, ...(x.at === 'pieces' ? { relax: true, apart: true } : {}) });
const fromKci = (x) => ({ src: 'kci', sere:x.sere || x.sereId, t: tidyTitle(x.t), a: splitCombinedAuthors(x.a), journal: x.journal, publisher: x.publisher, y: x.y, m: x.m, v: x.v, i: x.i, fp: x.fp, lp: x.lp, doi: x.doiField || x.doi, ab: tidyAb(x.ab), c: x.c, open: x.open, kci: x.id, url: x.url, affs: x.affs, affOf: x.affOf, grade: x.grade, kw: x.kw, kind: 'ARTICLE', raw: x });
const fromNanet = (x) => ({ src: 'nanet', t: tidyTitle(x.title), reading: x.reading, a: splitCombinedAuthors(x.authors), journal: x.kind === 'ARTICLE' ? x.journal : '', publisher: x.publisher, y: x.year, kw: x.keywords || [], kind: x.kind, kindName: x.kindName, raw: x });

/* ---------- a paper, or a piece printed beside papers ----------
   A journal KCI lists is a journal of scholarship (kci-journals.json), as are those whose name and publisher say so
   (paperonly.scholarly); KCI's own papers and the index's are always a journal's, and so is a row that names no journal
   (nothing to tell it by). Anything else 국회도서관 files as an article is a magazine's, a newspaper's, a newsletter's. */
let KJ = null, kjGen = 0, listP = null;
export function setJournals(list) {
  if (!Array.isArray(list) || !list.length || KJ) return;
  KJ = new Set(); kjGen++;
  for (const j of list) { const k = jkey(j && j.k); if (k) KJ.add(k); }
}
// (the list read once, before the first answer it is needed for; without it the names decide)
const journalsKnown = () => (KJ ? null : listP ||= import('./kci.js').then((m) => m.journals()).then(setJournals).catch(() => {}).finally(() => { listP = null; }));
const listedJournal = (name) => !!(KJ && KJ.has(jkey(name)));
export function scholarly(name, publisher = '') {
  return !!jkey(name) && (listedJournal(name) || paperonly.scholarly(naming.hangulize(papers.clean(name)), naming.hangulize(papers.clean(publisher))));
}
// a council's or a group's plea, which 국회도서관 files as an article (건의문 · 결의문 · 성명서)
const PLEA = /(?:건의문|건의안|결의문|결의안|성명서|촉구문|규탄문|호소문|탄원서|청원서)(?:\s*$|\s*[-–—―(（])|촉구\s*(?:건의|결의)(?:\s*$|\s*[-–—―(（])/;
export function isPaper(r) {
  if (r.kind && r.kind !== 'ARTICLE') return true;
  if (r.ver && r._pv === r.ver + ':' + kjGen) return r._paper;   // (asked again and again while a list is sorted: kept until the paper changes)
  const t = papers.clean(r.t), has = (src) => !!(r.srcs && r.srcs.has(src));
  const ok = has('shelf') || (!paperonly.aside({ t, journal: r.journal, fp: r.fp, lp: r.lp, ab: r.ab, kw: r.kw, c: r.c })
    && (!!r.kci || has('kci') || has('idx') || listedJournal(r.journal) || !((r.journal && !scholarly(r.journal, r.publisher)) || PLEA.test(t))));
  if (r.ver) { r._pv = r.ver + ':' + kjGen; r._paper = ok; }
  return ok;
}

/* ---------- one paper from many rows ---------- */
const norm = papers.norm;   // letters and digits only, hanja read as Hangul, lower case
const akey = (a) => norm(String(a || '').replace(/\(.*$/, ''));   // a person's name, an affiliation written after it left off
export const jkey = (j) => norm(String(j || '').split('\u0001')[0]);
// the title without its subtitle: papers.mainTitle's (' - …', ' : …', ' = …') and the other ways the sources write one —
// '본제-부제-' with no space, '본제 (부제)', '본제 ─부제─', '본제 ~부제~'
const homonym = j => ['법학연구','법학논총'].includes(jkey(j));
const pubKey = pub => {
  // (…대학교 법학전문대학원 법학연구소 and …대학교 부설 법학연구소 are …대학교 법학연구소)
  const key = norm(pub || '').replace('대학교','대').replace(/(?<=.)(?:법학전문대학원|법과대학|부설|부속)(?=.)/g,'');
  // The same Dongguk institute appears under its former KCI imprint
  // and its current university name in the National Assembly catalogue.
  return key === '비교법문화연구소' ? '동국대비교법문화연구원' : key;
};
const shortPublisher = p => /^(?:부설)?법학연구[소원]$/.test(pubKey(p));
export function facetKey(value) {
  const [name, pub] = String(value || '').split('\u0001');
  return jkey(name) + (pub ? '\u0001' + pubKey(pub) : '');
}
// (several journals chosen together stand on a line each)
export const facetKeys = (value) => [...new Set(String(value || '').split('\n').map(facetKey).filter(Boolean))].sort();
export function facetName(name, pub) {
  if (!homonym(name)) return name;
  return !pub || shortPublisher(pub) ? '' : name + '\u0001' + pub;
}
// … and as it is read in a narrow place: whose it is first ('조선대 법학논총', '한국법학회 법학연구')
export function facetLabel(value) {
  const [name, pub] = String(value || '').split('\u0001');
  return pub ? `${univOf(pub) || papers.clean(pub)} ${name}` : name;
}

/* ---------- a journal asked with its university or society ('조선대 법학논총', '법학논총 전남대학교 손해배상') ----------
   Many universities print a 법학연구 or a 법학논총: the name with the one that prints it says which. Read so only where the two
   stand side by side and the index has that journal; its rows that say '법학연구소' alone are no one's. */
const UNIV = { 한국외대: '한국외국어대', 외대: '한국외국어대', 이대: '이화여대', 이화여자대: '이화여대', 시립대: '서울시립대', 경상대: '경상국립대', 성대: '성균관대' };
const univShort = (s) => { const u = s.replace(/대학교?$/, '대').replace(/^국립(?=.{2,}대$)/, ''); return UNIV[u] || u; };
const univOf = (pub) => { const m = /^\s*([가-힣]{2,9}대학교)/.exec(papers.clean(pub)); return m ? univShort(m[1]) : ''; };
// (a journal of one university whose record names its institute alone)
const houseOf = (name) => univOf(naming.societyOf(name, '법학연구소'));
const INSTITUTE = /^(?:부설)?(?:비교)?법학연구[소원]$/;
const society = (s) => norm(String(s || '').replace(/사단법인|\(?사\)/g, ' '));
// q → { q: the same question to be asked inside that journal, name, pub ('' when the name alone tells it), topic }, or null
export function journalAsk(q, journals) {
  const text = String(q || '').normalize('NFKC').replace(/[「」『』]/g, ' ').replace(/\(([가-힣\s]+)\)/g, ' $1 ').trim();
  if (!/[가-힣]/.test(text) || text.length > 120) return null;
  const ws = text.split(/\s+/).flatMap((w) => {   // (조선대법학논총, 조선대학교법학연구원)
    const m = /^([가-힣]{2,7}대학교|[가-힣]{2,6}대)(법학.+)$/.exec(w);
    return m && !(journals || []).some((j) => jkey(j[0]) === norm(w)) ? [m[1], m[2]] : [w];
  });
  const byName = new Map();
  for (const j of journals || []) { const k = jkey(j[0]); if (k) byName.set(k, [...(byName.get(k) || []), j]); }
  const given = (name, l, pub) => {
    const rest = l.join(' '), bib = l.every((w) => /^-\S/.test(w)) || norm(kciq.recordScope?.(name + ' ' + rest)?.q) === norm(name);
    return { q: bib ? (name + ' ' + rest).trim() : rest, name, pub, topic: bib ? '' : rest };
  };
  // the ones who print it, written at i: how many words they take, and which of the name's rows are theirs
  const whose = (i, step, key, rows) => {
    let n = 0, w = ws[i];
    if (step < 0 && w && INSTITUTE.test(w)) { n = 1; w = ws[i - 1]; }   // (조선대학교 법학연구원 법학논총)
    if (!w) return null;
    w = w.replace(/[,·]$/, '');
    if (/대(?:학교)?$/.test(w)) {
      const u = univShort(w), full = rows.filter((j) => univOf(j[1]) === u);
      if (step > 0 && ws[i + 1] && INSTITUTE.test(ws[i + 1])) n = 1;
      return full.length || houseOf(rows[0][0]) === u ? { n: n + 1, rows: full } : null;
    }
    const soc = society(w), of = !n && soc.length > 3 ? rows.filter((j) => society(j[1]) === soc) : [];
    return of.length ? { n: 1, rows: of } : null;
  };
  for (let len = Math.min(4, ws.length); len; len--) for (let i = 0; i + len <= ws.length; i++) {
    const at = ws.slice(i, i + len), key = norm(at.join(''));
    // (서울대 법학: the university is in the name — so with nothing after it but a volume or a year)
    if (len === 2 && /대$/.test(at[0]) && !byName.has(key)) {
      const name = byName.get(norm(at[0] + '학교' + at[1]))?.[0][0], got = name && given(name, [...ws.slice(0, i), ...ws.slice(i + len)], '');
      if (got && !got.topic) return got;
    }
    const rows = byName.get(key);
    if (!rows) continue;
    const who = whose(i - 1, -1, key, rows) || whose(i + len, 1, key, rows);
    if (!who) continue;
    const before = i > 0 && whose(i - 1, -1, key, rows), from = before ? i - who.n : i, to = before ? i + len : i + len + who.n;
    const name = (who.rows[0] || rows[0])[0], pub = who.rows[0]?.[1] || '';
    // (the publisher is asked for only where others print a journal of the name)
    const shared = homonym(name) || rows.some((j) => !who.rows.includes(j) && who.rows.length && !shortPublisher(j[1]) && !pubKey(pub).endsWith(pubKey(j[1])));
    return given(name, [...ws.slice(0, from), ...ws.slice(to)], shared ? pub : '');
  }
  return null;
}
// … unless a paper's own title says the words as they were typed
export async function journalQuestion(q, journals) {
  const at = /[대회]/.test(String(q || '')) ? journalAsk(q, journals) : null;
  if (!at) return null;
  const k = norm(q), r = await kciq.search(q, { size: 20, papers: true }).catch(() => null);
  const titled = (r?.rows || []).some((x) => { const t = norm(x.t); return t === k || norm(mainOf(x.t)) === k || (at.topic && t.includes(k)); });
  return titled ? null : at;
}
function mainOf(t) {
  const c = papers.clean(t).replace(/(?<=\S)\s*[(（[［<〈]\s*대상\s*(?:판[결례]|결정)\s*[:：].*$/, ''), m = papers.mainTitle(c);
  if (m !== c) return m;
  const x = /^(.{8,}?)\s*(?:[-―—–─~〜]\s*\S.*?[-―—–─~〜]|[(（][^()（）]{4,}[)）])\s*$/.exec(c);
  return x ? x[1].trim() : c;
}
// a title's letters, its Roman numerals and the numbers of N₂O too (norm drops Ⅰ and Ⅱ: two parts of one study would be one paper);
// not a word written once more in hanja (요건(要件))
const NUMERAL = /[\u2080-\u2089\u2160-\u217F\u2460-\u2473\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g;
const GLOSS = /([가-힣]{2,})\s*[(（]([\u3400-\u9FFF\uF900-\uFAFF]{2,})[)）]|([\u3400-\u9FFF\uF900-\uFAFF]{2,})\s*[(（]([가-힣]{2,})[)）]/g;
const tkey = (t) => norm(String(t || '').replace(NUMERAL, (c) => c.normalize('NFKC'))
  .replace(GLOSS, (m, a, b, c, d) => (norm(a || c).endsWith(norm(b || d)) ? a || c : m)));
// (a subtitle that only names the judgment discussed is a catalogue's note)
const subOf = (t) => { const full = tkey(t), main = tkey(mainOf(t)), sub = full.startsWith(main) ? full.slice(main.length) : ''; return /^대상(?:판[결례]|결정)/.test(sub) ? '' : sub; };
// what tells a part from another: 상 · 하, ⅱ, 2, 제2부, 속, 2007 상반기, 행정법연구 제39호
const PART = /^(?:[상중하전후속완갑을병정]편?|[a-z]|[ivx]+|\D{0,10}?(?:제?[\d일이삼사오육칠팔구십]+(?:[년월일권집호회차부편장절]|분기)?|[상하전후]반기)+)$/;
// one letter a catalogue mistyped (過徵金 · 過微金, 국가기관 · 국가기간) in a long title of the same author, journal and year: the two look
// alike — Chinese characters of one radical and almost the same strokes (Unicode's own order), or syllables one letter apart
const lettersOf = (t) => [...papers.clean(t)].filter((c) => /[0-9A-Za-z가-힣\u3400-\u9FFF\uF900-\uFAFF]/.test(c));
function mistyped(r, p) {
  if (p.fk.length < 10 || r.fk.length !== p.fk.length || jkey(r.journal) !== jkey(p.journal)) return false;
  const at = [...p.fk].findIndex((c, i) => c !== r.fk[i]), a = r.fk[at], b = p.fk[at];
  if (r.fk.slice(at + 1) !== p.fk.slice(at + 1) || /[^가-힣]/.test(a + b) || (PART.test(a) && PART.test(b))) return false;
  const [x, y] = [r, p].map((e) => { const l = lettersOf(e.t); return l.length === e.fk.length ? l[at] : ''; });
  if (/[\u3400-\u9FFF]/.test(x) && /[\u3400-\u9FFF]/.test(y)) return Math.abs(x.charCodeAt(0) - y.charCodeAt(0)) <= 8;
  const [m, n] = [a, b].map((c) => c.charCodeAt(0) - 0xAC00), parts = (k) => [Math.floor(k / 588), Math.floor(k / 28) % 21, k % 28];
  return parts(m).filter((v, i) => v !== parts(n)[i]).length === 1;
}
// (a journal's name set before the title of a paper in it: 교정연구 게재논문 분석을 …)
const headed = (r, p) => { const [x, y] = [r.fk, p.fk].sort((m, n) => m.length - n.length); return x.length >= 10 && y === jkey(p.journal) + x; };
// (whose journal it is: one house's journals of one paper are one journal renamed, 통상법률 · 국제법무연구; its newsletter is not)
const houseOfPaper = (x) => (scholarly(x.journal, x.publisher) ? pubKey(naming.publisherOf(x.journal, x.publisher)) : '');
// the same paper: one KCI id (two different ones never are), or one DOI, or the same title — the whole of it, or without its
// subtitle — the same publication year and first author; where both give a subtitle, one begins with the other, and what one
// has more never tells a part (제1부 and 제2부, 상 and 하 stay two)
function serialNumber(value) {
  const m = /^제?\s*(\d+)\s*[권집호]?$/.exec(String(value || '').trim());
  return m ? Number(m[1]) : 0;
}
// (국회도서관's 건설법연 is 건설법연구: no two journals of the index differ by a last letter alone)
const cutShort = (a, b) => { const [x, y] = [jkey(a), jkey(b)].sort((m, n) => m.length - n.length); return x.length > 3 && x === y.slice(0, -1); };
// one subtitle in other words (대법원의 판례를 중심으로 · 대법원 판례를 중심으로), or with a line more before it
function reworded(short, long) {
  const more = long.length - short.length, i = [...short].findIndex((c, k) => c !== long[k]);
  if (short.length < 8 || i < 0) return false;
  const [at, most] = long.endsWith(short) ? [0, Infinity] : [i, 3], extra = long.slice(at, at + more);
  return more <= most && short.slice(at) === long.slice(at + more) && !PART.test(extra) && (at === 0 || !/\d/.test(extra));
}
// one decision named two ways (대법원 2009. 9. 24. 선고 2009다15602 판결을 · 대법원 2009. 9. 24. 2009다15602를 계기로)
function sameCase(x, y) {
  const at = /\d{2,4}[가-힣]{1,2}\d{2,}/g, said = [x, y].map((t) => t.replace(/선고/g, '')), [m, n] = said.map((t) => (t.match(at) || []).join());
  if (!m || m !== n) return false;
  let [a, b] = said.map((t) => t.replace(at, ''));
  while (a && a[0] === b[0]) { a = a.slice(1); b = b.slice(1); }
  while (a && a.at(-1) === b.at(-1)) { a = a.slice(0, -1); b = b.slice(0, -1); }
  return ![a, b].some((t) => t.length > 8 || /\d/.test(t) || PART.test(t));
}
// (주거침입죄의 성립 · 주거침입죄의 성립에 대한 연구, with one subtitle or without)
const untailed = (t) => t.replace(/에(?:대한|관한|대하여|관하여)(?:연구|일?고찰|일고|소고|검토)?$/, '');
const tailed = (r, p) => { const t = untailed(p.tk), a = r.sub, b = subOf(p.t); return t.length >= 8 && untailed(r.tk) === t && (a === b || !a || !b); };
// a title long enough to be one paper's alone, whatever else the two catalogues say
const LONG = 20;
// KCI's own answer names no author, journal or year: such a row goes by its title alone only where that has ten letters or
// more (of the index's titles that long three in a thousand are another author's too, of the shorter ones one in forty)
const untold = (x) => !(x.a && x.a.length) && !x.journal && !x.y;
// (the same people in another order, or the first of them by the other spelling of one name: 류지영 · 유지영)
const everyone = (a) => a.map(akey).sort().join('|');
const sameWho = (a, b) => everyone(a) === everyone(b) || naming.soft(akey(a[0])) === naming.soft(akey(b[0]));
function same(r, p, ambiguousDoi = false) {
  if (r.kind && p.kind && r.kind !== p.kind) return false;   // (a thesis and the article made of it are two works)
  if (r.kci && p.kci) return r.kci === p.kci;
  if (p.row != null && r.rows?.has(p.row)) return true;   // (the same row of the index, asked for in two ways)
  if (r.sere && p.sere && r.sere !== p.sere) return false;
  const whole = !!p.fk && p.fk.length >= 4 && r.fks.has(p.fk), at = jkey(r.journal || ''), one = !!at && at === jkey(p.journal || '');
  // 국회도서관 has two records of some papers, each with a number of its own for the author or the journal's name its own way
  // (수산경영론집 · 수산경영논집): one paper where a long title, the year, and the journal or its publisher are the same
  const twice = whole && r.y === p.y && p.fk.length >= LONG && (one || (!!p.publisher && pubKey(p.publisher) === pubKey(r.publisher || '') && scholarly(r.journal, r.publisher) === scholarly(p.journal, p.publisher)));
  if (p.src === 'nanet' && r.parts.nanet && !twice) {
    const ids = r.parts.nanet.raw?.ids || {}, both = Object.entries(p.raw?.ids || {}).filter(([name, id]) => id && ids[name]);
    if (both.length && !both.some(([name, id]) => ids[name] === id)) return false;
  }
  const yearGap = r.y && p.y ? Math.abs(Number(r.y) - Number(p.y)) : 0;
  let linked = false;
  if (r.doiField && p.doi) {
    if (!r.doi || r.doi.toLowerCase() !== papers.doiKey(p.doi)) return false;
    linked = !ambiguousDoi;
  }
  const ra = akey(r.a[0]), pa = akey(p.a && p.a[0]), near = !!(ra && ra === pa && r.y && p.y);
  // Between KCI and the first record 국회도서관 has of a paper, a word less is enough: neither lists it twice.
  const across = near && !r.kci !== !p.kci && !(p.src === 'nanet' && r.parts.nanet), long = across && whole && p.fk.length >= LONG && r.a.map(akey).join('|') === p.a.map(akey).join('|');
  // A repeated DOI can be a catalogue error. Do not let one attach
  // a different issue's PDF, even before both KCI records arrive.
  if (yearGap > (linked || (long && one) ? 1 : 0)) return false;
  for (const field of ['v', 'i', 'fp', 'lp']) {
    const a = serialNumber(r[field]), b = serialNumber(p[field]);
    if (a && b && a !== b) return false;
  }
  if (one && r.publisher && p.publisher) {
    const a = pubKey(r.publisher), b = pubKey(p.publisher), u = univOf(r.publisher);
    // One journal's publisher has several names (법조협회 · 사단법인 법조협회, 박영사 for 행정판례연구): there the author and the year decide.
    // Many universities print a 법학연구: a short imprint is weak evidence and never links two of them.
    const abbreviated = (shortPublisher(a) && b.endsWith(a)) || (shortPublisher(b) && a.endsWith(b)) || (u && u === univOf(p.publisher));
    const kin = !homonym(r.journal) || long || (abbreviated && (linked || (whole && p.fk.length >= 8)));
    if (papers.journalConflict(a, b) && !(kin && (linked || near))) return false;
  }
  if (linked) {
    // A reused DOI must not transfer a file across conflicting Korean
    // titles or subtitles. A translation or an omitted subtitle is fine.
    if (/[가-힣]/.test(r.tk) && /[가-힣]/.test(p.tk) && !r.fks.has(p.fk)) {
      if (!r.tks.has(p.tk) || (r.sub && subOf(p.t))) return false;
    }
    // Translated titles can differ. Even identical Korean titles with
    // conflicting Korean authors are not evidence for the same full text.
    if (ra && pa && ra !== pa &&
        [ra, pa, r.tk, p.tk].every(t => /[가-힣]/.test(t))) {
      if (!r.tks.has(p.tk) || everyone(r.a) !== everyone(p.a)) return false;
    }
    return true;
  }
  if ((untold(r) || untold(p)) && (whole ? p.fk : p.tk).length < 10) return false;
  const main = !!p.tk && p.tk.length >= 4 && r.tks.has(p.tk);
  if (!whole && !main && !(near && (mistyped(r, p) || (across && one && (headed(r, p) || tailed(r, p)))))) return false;
  if (ra && pa && ra !== pa && !(whole && r.y && r.y === p.y && one && sameWho(r.a, p.a))) return false;
  // Never borrow another article's PDF or combine the first page of
  // one contribution with the last page of a same-title contribution.
  if (r.journal && p.journal && !one && papers.journalConflict(r.journal, p.journal) && !(near && cutShort(r.journal, p.journal))) {
    const house = across && whole && p.fk.length >= 8 && houseOfPaper(r);
    if (!twice && (!house || house !== houseOfPaper(p))) return false;
  }
  if (whole || !main) return true;
  const [less, more] = [r.sub, subOf(p.t)].sort((x, y) => x.length - y.length);
  return (more.startsWith(less) && !PART.test(more.slice(less.length))) || (across && one && (reworded(less, more) || sameCase(less, more)));
}
const RANK = { kci: 0, idx: 1, nanet: 2 };   // whose word stands for the bibliographic fields: KCI's own first
// Identical journal names are used by different publishers. Only share a
// standing within a known publisher and year, and never after a conflict.
const GRADE = new Map();
function gradeKey(r) {
  const j = jkey(r.journal), p = norm(r.publisher || '');
  return j && p && /^\d{4}$/.test(r.y) ? j + '|' + p + '|' + r.y : '';
}
function gradeLabel(value) {
  const g = String(value || '').replace(/\s+/g,'').replace(/^KCI/i,'');
  if (/^(?:등재)?후보(?:학술지|지)?$/.test(g)) return 'KCI 등재후보';
  return /^(?:우수)?등재(?:학술지|지)?$/.test(g) ? 'KCI 등재' : '';
}
function enrich(r, p, seq) {
  r.srcs.add(p.src);
  if (p.row != null) (r.rows ||= new Set()).add(p.row);
  if (p.said) (r.said ||= new Set()).add(p.said);   // (an answer asked with these words too: View.within)
  if (!p.relax) r.exact = true;   // (a paper the question itself found, not only one of its words: see View.relax)
  if (p.apart) r.apart = true;   // (nor one that has the letters of the one word asked in pieces only)
  if (!r.parts[p.src]) r.parts[p.src] = p;
  const rk = RANK[p.src];
  if (p.sere && !r.sere) r.sere=p.sere;
  const precisePub = [r.publisher,p.publisher].find(x=>x && !shortPublisher(x));
  for (const k of ['t', 'journal', 'publisher', 'y', 'm', 'v', 'i', 'fp', 'lp']) if (p[k] && (!r[k] || rk < (r.from[k] ?? 9))) { r[k] = String(p[k]); r.from[k] = rk; }
  if (p.a && p.a.length && (!r.a.length || rk < (r.from.a ?? 9))) { r.a = p.a.slice(); r.from.a = rk; }
  if (homonym(r.journal) && precisePub && shortPublisher(r.publisher)) r.publisher=precisePub;
  // Keep a malformed field distinct from an absent DOI. The paper sheet
  // encodes the bare identifier once, including literal %, ? and #.
  if (!r.doiField && p.doi) {
    r.doiField = p.doi;
    r.doi = papers.catalogueName(p.doi);
  }
  for (const k of ['kci', 'o', 'url', 'grade', 'reading', 'kindName']) if (!r[k] && p[k]) r[k] = p[k];
  if (p.grade && p.journal) {
    const key = gradeKey(p), label = gradeLabel(p.grade);
    if (key) GRADE.set(key, GRADE.has(key) && GRADE.get(key) !== label ? '' : label);
  }
  if (!r.kind && p.kind) r.kind = p.kind;
  if ((p.ab || '').length > (r.ab || '').length) r.ab = p.ab;   // the longest abstract (the index keeps only its start)
  if (p.c != null) r.c = Math.max(r.c ?? 0, p.c);
  if (p.open) r.open = true;
  if (p.free) r.free = true;
  if (p.affs && p.affs.length && !(r.affs && r.affs.length)) r.affs = p.affs;
  if (p.affOf) r.affOf = { ...p.affOf, ...(r.affOf || {}) };
  if (p.kw && p.kw.length) r.kw = papers.koFirst([...new Set([...(r.kw || []), ...p.kw])]);
  if (p.at && !r.at) r.at = p.at;
  r.tk = tkey(mainOf(r.t)); r.fk = tkey(r.t); r.sub = subOf(r.t);
  for (const k of [r.tk, p.tk]) if (k) r.tks.add(k);
  for (const k of [r.fk, p.fk]) if (k) r.fks.add(k);
  r.pos = Math.min(r.pos ?? seq, seq);
  r._n = null;
  r.ver = (r.ver || 0) + 1;   // (a row on screen whose paper learnt more is drawn again, in its place)
}
// a paper's journal's KCI standing: 'KCI 등재', 'KCI 등재후보', or '' when no answer told it
export function gradeOf(r) {
  return r.grade ? gradeLabel(r.grade) : GRADE.get(gradeKey(r)) || '';
}
function emptyRecord(n) {
  return { n, srcs: new Set(), parts: {}, from: {}, a: [], t: '', c: null, open: false, tks: new Set(), fks: new Set() };
}
class Pool {
  constructor(match = same) { this.match = match; this.recs = []; this.byT = new Map(); this.byId = new Map(); }
  add(p, seq) {
    p.tk = tkey(mainOf(p.t)); p.fk = tkey(p.t);
    const doi = p.doi && papers.doiKey(p.doi);
    const byDoi = doi ? this.byId.get('d:' + doi) : undefined;
    // (what the same hand wrote in that journal that year, for a title one catalogue mistyped)
    const by = p.journal && p.y && akey(p.a && p.a[0]) ? 'by:' + [jkey(p.journal), p.y, akey(p.a[0])].join('|') : '';
    let r = (p.kci && this.byId.get('k:' + p.kci)) || (p.row != null && this.byId.get('i:' + p.row)) || byDoi || null;
    if (r && !this.match(r, p, byDoi === null)) r = null;
    if (!r) {
      // Missing author or pages can leave multiple eligible hits. Keep
      // the source separate instead of routing a PDF to the first one.
      const candidates = new Set(this.byT.get(p.tk));
      if (p.fk !== p.tk) for (const c of this.byT.get(p.fk) || []) candidates.add(c);
      for (const l of [candidates, (this.byT.get(by) || []).filter((c) => mistyped(c, p) || headed(c, p) || tailed(c, p))]) {
        let hits = [...l].filter((c) => this.match(c, p, byDoi === null));
        const own = hits.filter((c) => c.y === p.y && c.fks.has(p.fk));   // (its whole title, that year: before a part of it, or the next year's)
        if (own.length) hits = own;
        if (hits.length) { r = hits.length === 1 ? hits[0] : null; break; }
      }
    }
    const fresh = !r;
    if (fresh) { r = emptyRecord(this.recs.length); this.recs.push(r); }
    enrich(r, p, seq);
    if (r.kci) this.byId.set('k:' + r.kci, r);
    if (p.row != null) this.byId.set('i:' + p.row, r);
    // Once two distinct records claim one DOI, that DOI alone cannot select either.
    if (doi) this.byId.set('d:' + doi, byDoi === undefined || byDoi === r ? r : null);
    // (found again by any form of its title a source gave: whole, or without its subtitle)
    for (const k of new Set([...r.tks, ...r.fks, by])) if (k) { const l = this.byT.get(k) || []; if (!l.includes(r)) { l.push(r); this.byT.set(k, l); } }
    return fresh;
  }
}

// (for the checks: a pool of its own, and each source's rows as parts)
export const newPool = () => new Pool();
export const partOf = { idx: fromIdx, kci: fromKci, nanet: fromNanet };

/* ---------- one score of our own ----------
   The sources' own orders cannot be compared (국회도서관 ranks by its own accuracy, KCI by none, the index
   by where the words stand), so every paper is scored the same way from what it says: each word asked counts once, where it
   says most — as an author's name 3, in the title 3, among the keywords 2, in the journal's name 1.5, in the abstract 1 (a
   long word not there whole, 정당해산, a little less for its two halves: 정당의 해산) — averaged over the words, so a paper
   holding every word comes before one holding some. Every word in the title adds 1 when they stand near one another (0.4
   when they are merely in the same title); the words in the order asked, with nothing between them or only a particle
   (선거관리위원회의 독립성), 1.5 more, with a few letters between (직업선택의 자유) 1.2, or as one of the paper's keywords 1.5;
   a question that is a journal's very name, 3 for that journal's papers (공법연구 before 토지공법연구 and titles saying it).
   The year adds at most 0.4: a tiebreak toward newer work that never outweighs a better match for a question of a few words.
   Equal scores go by date, then by title, so the order is the same on every visit whichever source answered first. */
const GLUE = /^(?:의|와|과|및|에서의|에대한|에관한|로서의|으로서의|상|상의)?$/;
// the words in s in the order asked, each at most three letters after the one before: 2 when only a particle (or nothing)
// stands between them, 1 when other letters do (직업[선택의]자유), 0 when they are not so
function together(s, ws) {
  let best = 0;
  for (let i = s.indexOf(ws[0]); i >= 0 && best < 2; i = s.indexOf(ws[0], i + 1)) {
    let pos = i + ws[0].length, glue = true, ok = true;
    for (let k = 1; k < ws.length && ok; k++) {
      const j = s.indexOf(ws[k], pos);
      if (j < 0 || j - pos > 3) ok = false;
      else { if (!GLUE.test(s.slice(pos, j))) glue = false; pos = j + ws[k].length; }
    }
    if (ok) best = Math.max(best, glue ? 2 : 1);
  }
  return best;
}
// the words near one another: all within a span a few letters longer than they are, not merely in the same title
function near(s, ws) {
  const at = ws.map((w) => s.indexOf(w));
  if (at.some((i) => i < 0)) return false;
  const from = Math.min(...at), to = Math.max(...at.map((i, k) => i + ws[k].length));
  return to - from <= ws.reduce((n, w) => n + w.length, 0) + 8;
}
// a long word not there whole, by its two halves (two letters each at least): 2 when they stand together, 1 when apart
function halves(s, w) {
  if (w.length < 4 || !s) return 0;
  let best = 0;
  for (let i = 2; i <= w.length - 2 && best < 2; i++) {
    const a = w.slice(0, i), b = w.slice(i), ia = s.indexOf(a);
    if (ia < 0 || !s.includes(b)) continue;
    const ib = s.indexOf(b, ia + a.length);
    best = Math.max(best, ib >= 0 && ib - ia - a.length <= 3 ? 2 : 1);
  }
  return best;
}
const fieldsOf = (r) => r._n || (r._n = { T: norm(r.t), A: (r.a || []).map(akey), K: (r.kw || []).map(norm).join('|'), J: norm(r.journal), B: norm(r.ab) });
const wordsOf = (q) => [...new Set((kciq.asked || kciq.words)(q).map(kciq.bare).map(norm).filter(Boolean))];
// a word, and the other name of what it names in short (공수처 고위공직자범죄수사처): one of them said is the word said
const names = (w) => [w, ...(terms.shortOf?.(w) || []).map(norm).filter((x) => x !== w)];
export function scorer(q) {
  // (one letter beside other words is a surname, 윤 양심적 병역거부: it puts that surname's papers first and is looked for nowhere else)
  const every = wordsOf(q), rest = every.filter((w) => !/^[가-힣]$/.test(w)), typed = rest.length ? rest : every, surname = rest.length === every.length - 1 && every.find((w) => !rest.includes(w));
  const said = typed.map(names), whole = norm(q), more = whole !== norm((kciq.asked || kciq.words)(q).join(''));
  return (r) => {
    const f = fieldsOf(r), ws = said.map((l) => (l.length > 1 && l.find((w) => f.T.includes(w))) || l.find((w) => f.K.includes(w) || f.B.includes(w)) || l[0]);
    let sum = 0, inT = 0;
    for (const w of ws) {
      let s = 0;
      // (a word that is one of the authors' names counts as the author, even where a title also says it: a person asked for
      // wants their papers before the interviews and reports that carry their name in the title)
      if (f.A.includes(w)) s = 3; else if (f.T.includes(w)) { s = 3; inT++; } else if (f.K.includes(w)) s = 2; else if (f.J.includes(w)) s = 1.5; else if (f.B.includes(w)) s = 1;
      else { const h = halves(f.T, w); if (h) { s = h === 2 ? 2.7 : 2.2; inT++; } else if (halves(f.K, w)) s = 1.6; else if (halves(f.B, w)) s = 0.8; }
      sum += s;
    }
    let score = ws.length ? sum / ws.length : 0;
    if (ws.length && inT === ws.length) score += ws.length === 1 || near(f.T, ws) ? 1 : 0.4;
    if (every.length > 1 && whole.length >= 3) {
      const t = f.T.includes(whole) ? 2 : ws.length > 1 && together(f.T, ws);
      if (t) score += t === 2 ? 1.5 : 1.2;
      else if (f.K.includes(whole)) score += 1.5;
      else if (ws.length > 1 && together(f.K, ws)) score += 1;
      else if (f.B.includes(whole) || (ws.length > 1 && together(f.B, ws) === 2)) score += 0.5;
    }
    if (whole.length >= 2 && f.J === whole) score += 3;
    // (a title that has the words not asked for as well — '…에 해당하는지 여부' — before a newer one of the same words)
    if (more && f.T.includes(whole)) score += 0.5;
    // A pasted article title outranks a more recent title containing it.
    // (a word that is a whole title is no such paste; one of which nothing more is known gains nothing by it)
    if (whole.length >= 6 && whole === f.T) score += every.length > 1 ? 3 : r.v || r.ab || r.c ? 0.5 : 0;
    if (surname && f.A.some((a) => a.length > 1 && a[0] === surname)) score += 1.5;
    const y = Number(r.y) || 0;
    if (y) score += 0.4 * Math.min(1, Math.max(0, (y - 1980) / 46));
    // (many titles hold a word asked alone: among them the citations count a little, thirty as eleven years. A journal asked by name goes by its years)
    return every.length > 1 || f.J === whole ? score : score + 0.02 * Math.log2(1 + (r.c || 0));
  };
}
// the words of a question, each with the other forms the shelf's synonym groups give it (terms.expand), as the score reads
// them: [['선거운동'], ['과잉금지원칙', '과잉금지', '비례원칙', '비례의원칙']]
const formsOf = (q) => (kciq.asked || kciq.words)(q).map(kciq.bare).filter((w) => w.length >= 2).map((w) => [...new Set([w, ...(terms.shortOf?.(w) || []), ...terms.expand(w)].map(norm).filter(Boolean))]);
// a widened question's papers, by how many of its words (in any of their forms) they hold — in the title 3, among the
// subjects 2, in the abstract 1 (a long word by its two halves a little less) — the year a tiebreak
// words found in titles of every kind: never a question's point by themselves
const GENERIC = new Set(['위원회', '독립성', '필요성', '가능성', '문제점', '개선방안', '방안', '문제', '제도', '연구', '고찰', '검토', '쟁점', '과제', '현황',
  '역할', '기능', '의미', '효과', '영향', '관계', '기준', '한계', '비교', '분석', '방향', '개선', '현상', '특징', '중심', '사례', '실태', '이론', '논의']);
const generic = (w) => { const k = norm(w); return GENERIC.has(k) || (terms.isLegalTerm(w) && !terms.groupOf(w).length); };
// A known public-law concept may span spaces. Look for its complete related
// expressions on this device only, never for generic pieces such as 이익 alone.
function topicForms(q) {
  if (q.length > 64 || !/^[가-힣0-9\s·ㆍ]+$/.test(q)) return null;
  const group = terms.groupOf?.(q);
  if (!group?.length) return null;
  const forms = [...group];
  const key = norm(q);
  // Retain the distinctive head of these issues in related results only.
  if (group.includes('재량통제')) forms.push('재량권');
  if (key === '선거운동의자유') forms.push('선거운동');
  if (key === '정치적표현의자유') forms.push('표현의 자유');
  // The index tokenizes spaces and middle dots. Ask in the printed form
  // (추가·변경), then compare compact text to reject partial matches.
  const variants = new Map(forms.map(t => [wkey(t), t]));
  variants.delete(wkey(q));
  return { words: [...new Set(forms.map(norm).filter(Boolean))], queries: [...variants.values()] };
}
// Each word counts by how much it tells: one that few papers say (가명처리) more than one that thousands do (개인정보). How many
// say it, this device's index knows (score.weigh); until it has said, all count the same.
function widerScorer(q, concept) {
  const groups = concept ? [concept.words] : formsOf(q);
  const best = (f, g) => { let b = 0; for (const w of g) b = Math.max(b, f.T.includes(w) || f.A.includes(w) ? 3 : f.K.includes(w) ? 2 : f.B.includes(w) ? 1 : halves(f.T, w) ? 2.2 : halves(f.K, w) ? 1.5 : 0); return b; };
  const near = groups.map((g) => (terms.nearOf?.(g[0]) || []).map(norm)), close = (f, l) => (l.some((w) => f.T.includes(w) || f.K.includes(w)) ? 1.5 : 0);
  let weight = groups.map(() => 1);
  const score = (r, even) => {
    const f = fieldsOf(r);
    let sum = 0;
    if (concept) {
      for (const w of concept.words) sum = Math.max(sum, f.T.includes(w) ? 3 : f.K.includes(w) ? 2 : f.B.includes(w) ? 1 : 0);
      if (!sum) return 0;
    } else {
      groups.forEach((g, k) => { sum += even ? best(f, g) : Math.max(best(f, g), close(f, near[k])) * weight[k]; });
      if (!even && lead && leads(r, f)) sum += 2;
    }
    const y = Number(r.y) || 0;
    // (a law journal's paper a little before another field's holding as many words: 재량권 in 토지공법연구 before 재량권 in 정부학연구)
    return sum + (LAWJ.test(naming.hangulize(papers.clean(r.journal || ''))) ? 0.8 : 0) + (y ? 0.4 * Math.min(1, Math.max(0, (y - 1980) / 46)) : 0);
  };
  score.weigh = async () => {
    if (concept || groups.length < 2) return;
    const said = await Promise.all(groups.map((g) => kciq.search(g[0], { size: 0, papers: true })));
    const tells = said.map((r) => Math.min(4, Math.max(1, Math.log2((r.n || 1) / (r.total + 20)) / 3))), all = tells.reduce((a, b) => a + b, 0);
    weight = tells.map((x) => x * groups.length / all);
    lead = telling[0] && !!said[0].total && said[0].total * 100 < said[0].n;
  };
  // a similar paper holds at least one of the words that say something by themselves (not GENERIC, not a common word of
  // the law), when the question has one: '위원회' alone, of '선거구획정 위원회 독립성', makes nothing similar
  const telling = groups.map((g) => !generic(g[0]));
  score.telling = (r) => { if (concept || !telling.some(Boolean)) return true; const f = fieldsOf(r); return groups.some((g, k) => telling[k] && best(f, g) > 0); };
  // Where the index says that few papers have the question's first word (lead), those that hold it, a short one standing by
  // itself, or two others come first: of '집회 신고의무' not 신고의무 alone, nor 관리단집회; of 옥외집회, its 집회 will do
  let lead = false;
  const stands = (r, w) => new RegExp('(?<![가-힣a-z0-9])' + [...w.length > 3 ? w.slice(-2) : w].join('\\s*'), 'i').test(naming.hangulize(papers.clean([r.t, ...(r.kw || []), r.ab].join(' · '))));
  const leads = (r, f) => groups.slice(1).filter((g, k) => telling[k + 1] && best(f, g) > 0).length > 1 || groups[0].some((w) => f.A.includes(w) || (w.length > 3 && best(f, [w]) > 0) || stands(r, w));
  return score;
}
const LAWJ = /법|판례|헌법|공법|행정|입법|선거|정당|사법|법조|저스티스|인권|law/i;
// the asks a widened question makes: with one word fewer (the shortest, most common one let go first), then two words at a
// time — each word also in its other forms (선거운동 과잉금지 · 선거운동 비례원칙 · 선관위 독립성) — then each word alone.
// 국회도서관 gets the first three, and (singles) the two longest words alone when those bring too few; this device's index
// up to twelve of them all
export function widerQuestions(q) {
  const raw = [...new Set((kciq.asked || kciq.words)(q).map(kciq.bare).filter((w) => w.length >= 2))];
  if (raw.length < 2) return { nanet: [], singles: [], idx: [] };
  // The index consumes only the first twelve unique suggestions. In a
  // pasted passage the "drop one" step often fills all slots by itself.
  const limit = 12, asks = [], seen = new Set([norm(raw.join(''))]);
  const push = (ws) => {
    const t = ws.join(' '), k = norm(t);
    if (k && !seen.has(k)) { seen.add(k); asks.push(t); }
  };
  const forms = [];
  const variants = i => (forms[i] ||= [...new Set([raw[i], ...terms.expand(raw[i])].map((x) => String(x).trim()).filter(Boolean))]);
  const byLen = raw.map((w, i) => i).sort((a, b) => raw[b].length - raw[a].length);
  // (two words: each in its other forms, the other as typed; more: one word fewer first, as a question of many words
  // finds nothing mostly for one too many)
  if (raw.length > 2) for (const drop of byLen.slice().reverse()) {
    push(raw.filter((w, k) => k !== drop));
    if (asks.length === limit) break;
  }
  if (asks.length < limit) synonyms: for (let i = 0; i < raw.length; i++) {
    for (const f of variants(i).slice(1)) {
      push(raw.map((w, k) => (k === i ? f : w)));
      if (asks.length === limit) break synonyms;
    }
  }
  if (asks.length < limit) pairs: for (let a = 0; a < byLen.length; a++) for (let b = a + 1; b < byLen.length; b++) {
    const i = byLen[a], j = byLen[b];
    for (const fi of variants(i)) for (const fj of variants(j)) if (raw.length > 2 || fi !== raw[i] || fj !== raw[j]) {
      push(i < j ? [fi, fj] : [fj, fi]);
      if (asks.length === limit) break pairs;
    }
  }
  const nanet = asks.slice(0, 3);
  // (a word alone only when it says something by itself: three letters or more, not a common word of the law (요건 · 선거 ·
  // 남용) nor a common word of any title (위원회 · 독립성 · 방안: GENERIC) — asked alone, those bring papers on anything that
  // has them; a word with other names (선관위, 과잉금지원칙) is a notion of its own)
  // One of two letters (확약, 부관) is asked of this device's index alone, which leaves it out when many papers say it (ASK.idx).
  const singles = [];
  for (const i of byLen) {
    if (generic(raw[i])) continue;
    if (raw[i].length > 2 && singles.length < 2) singles.push(raw[i]);
    if (asks.length < limit) for (const f of variants(i)) {
      push([f]);
      if (asks.length === limit) break;
    }
    if (singles.length === 2 && asks.length === limit) break;
  }
  return { nanet, singles, idx: asks };
}
// What a view is narrowed to: the years, and whether the text is open — { y0, y1, open: { also, not, journal } } as kciq.search takes them —
// and words its papers must hold besides the question's (words)
const range = (o) => [Number(o?.y0) || 0, Number(o?.y1) || 9999];
const tags = new WeakMap();
function tagOf(set) {   // (a Set by what is in it, whatever order it was filled in)
  const old = tags.get(set);
  if (old?.size === set.size) return old.tag;
  let h = 0;
  for (const id of set) { let x = 7; for (const ch of String(id)) x = (Math.imul(x, 31) + ch.charCodeAt(0)) >>> 0; h = (h + Math.imul(x, 2654435761)) >>> 0; }
  tags.set(set, { size: set.size, tag: set.size + '.' + h });
  return tags.get(set).tag;
}
const narrowKey = (o) => { const [a, b] = range(o); return (a || b < 9999 ? `|${a}-${b}` : '') + (o?.open ? `|open:${[o.open.also, o.open.not].map((x) => (x ? tagOf(x) : '')).join('/')}${o.open.journal ? '/j' : ''}` : '') + (o?.words ? `|with:${o.words}` : ''); };
const inSet = (set, kci) => !!set && !!kci && (set.has(kci) || set.has(Number(String(kci).replace(/^ART/, ''))));
function narrowed(o, r) {
  const [a, b] = range(o), y = Number(r.y) || 0;
  if ((a || b < 9999) && (y < a || y > b || !y)) return false;
  if (o.words && !r.said?.has(o.words) && !holds(r, o.words)) return false;
  return !o.open || (!!r.kci && !!o.open.journal?.(r)) || ((r.open || r.free || inSet(o.open.also, r.kci)) && !inSet(o.open.not, r.kci));
}
const rx = (s) => !!(s && s.opts && s.opts.relax);
// 을/를, 이/가 … by the word's last letter
const josa = (w, withF, without) => { const c = String(w || '').charCodeAt(String(w || '').length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? withF : without; };
// the paper says every word in its title, its keywords, its authors' names or its journal's name (not only in its abstract
// or its full text, where 국회도서관 also finds them)
export function holder(q) {
  const ws = wordsOf(q).map(names);
  return (r) => {
    const f = fieldsOf(r);
    return ws.every((l) => l.some((w) => f.T.includes(w) || f.K.includes(w) || f.A.includes(w) || f.J.includes(w) || halves(f.T, w) > 0 || halves(f.K, w) > 0));
  };
}

/* ---------- asking: each source once per question, page, kind and order, while the app is open ---------- */
const asked = new Map();   // (the last 80 answers: a KCI page keeps its records' XML, and a phone's memory is not endless)
function once(key, make) {
  if (asked.has(key)) { const p = asked.get(key); asked.delete(key); asked.set(key, p); return p; }
  const p = make();
  asked.set(key, p);
  p.catch(() => asked.delete(key));   // (a failed ask may be asked again)
  while (asked.size > 80) asked.delete(asked.keys().next().value);
  return p;
}
const wkey = (q) => {
  const scope = scopeOf(q);
  if (scope) return ['scope', wkey(scope.q), scope.year, scope.vol, scope.iss, ...(scope.lead ? ['lead'] : [])].join(':');
  const filter = kciq.paperFilter?.(q);
  return filter ? 'strict:'+filter.key : kciq.words(q).join(' ') || String(q || '').trim();
};
// (a volume or an issue is held to the paper's record, its year with them: no words to look for in the text)
function scopeOf(q) { const s = kciq.recordScope?.(q); return s && (s.vol || s.iss || !kciq.paperFilter(q)?.year) ? s : null; }
// KCI's answer names no author, journal, volume or year: the index's own record of the same number goes in with each row it
// has (and under the number the paper is kept by). One whose record does not come in time goes in as it is.
async function withOwn(rows) {
  let t; const cut = new Promise((ok) => { t = setTimeout(ok, 4000); });
  const all = await Promise.all(rows.map(async (x) => {
    const r = x.journal ? null : await Promise.race([kciq.article?.(x.id).catch(() => null), cut]);
    return r ? [fromIdx(r), fromKci({ ...x, id: r.id })] : [fromKci(x)];
  }));
  clearTimeout(t);
  return all.flat();
}
const ASK = {
  idx: async (q, o, page) => (await o.after, once(['idx', wkey(q), page, o.sort, o.journal ?? '', o.scope ? [o.scope.year, o.scope.vol, o.scope.iss, o.scope.lead ? 'lead' : ''].join('/') : '', narrowKey(o), o.size].join('\u0001'), async () => {
    if (!(await kciq.ready())) throw Object.assign(new Error('kciq'), { code: 'unavailable' });
    const at = o.scope && (kciq.scopeYears?.(o.scope) ?? (o.scope.year ? { y0: +o.scope.year, y1: +o.scope.year } : null)), [a, b] = range(o), [c, d] = range(at);
    const y0 = Math.max(a, c), y1 = Math.min(b, d);
    const r = await kciq.search(q, { sort: o.sort, journal: o.journal ?? -1, page, size: o.size || SIZE.idx, ...(o.scope ? { vol: o.scope.vol, iss: o.scope.iss } : {}), ...(y0 || y1 < 9999 ? { y0, y1 } : {}), ...(at?.lead ? { lead: at.lead } : {}), ...(o.open ? { open: o.open } : {}), facets: page === 1 && !o.journal, papers: true });
    // (with the first page, how many of the whole answer each journal holds: the index knows it without reading a row)
    const jf = r.jFacet && r.jFacet.length ? r.jFacet.map(([ji, n]) => { const [name,pub] = r.journals[ji] || ['']; return [facetName(name,pub), n]; }).filter((x) => x[0]) : null;
    return { total: r.total, n: r.n, rows: r.rows.map(fromIdx), common: r.common, jf };
    // (a word of two letters alone, for similar papers: none where one paper in two hundred says it — 과실, 회사)
  }).then((r) => (o.relax && r.total * 200 > r.n && kciq.words(q).join('').length < 3 ? { total: 0, rows: [] } : r))),
  // (o.author: a person's papers on o.topic — see nanetBy)
  nanet: (q, o, page) => (o.author ? nanetBy(o, page) : Promise.all([papers.search(q, { kind: o.kind, page, sort: o.sort === 'new' ? 'new' : '' }), journalsKnown()]).then(([r]) => ({ total: r.total, rows: r.rows.map(fromNanet) }))),
  // (by the words of a title: the one question KCI's gate takes. An author, a journal, a keyword or an order of its own it
  // refuses: those are the index's to answer)
  kci: (q, o, page) => once(['kci', wkey(q), page].join('\u0001'), async () => {
    try {
      const r = kciParse(await api.kciSearch({ title: String(q).trim().slice(0, 200), page: String(page), displayCount: String(SIZE.kci) }, { mark:false }));
      return { total: r.total, rows: await withOwn(r.rows) };
    } catch (e) { if (e.code === 'no_key') api.markSource('kci', e); throw e; }
  }),
};
// (0128.kr/search has no server to ask: the index alone answers there, and no source is said to be missing)
if (OPEN) ASK.nanet = ASK.kci = async () => ({ total: 0, rows: [] });
// a paper (one source's row) that holds every word of a topic — in its title, keywords, abstract, authors or journal, or a
// long word by its two halves in its title or keywords ('공법상 계약' in 「공법상계약의 해지」)
function topicHolds(p, topic) {
  const ws = wordsOf(topic).filter((w) => w.length >= 2);
  if (!ws.length) return true;
  const { T, K, B, A, J } = fieldsOf(p);
  return ws.every((w) => T.includes(w) || K.includes(w) || B.includes(w) || A.includes(w) || J.includes(w) || halves(T, w) > 0 || halves(K, w) > 0);
}
// … and every number ('5·18', '37조', '2023': a year is the paper's own as well), which the index leaves out of what it is asked
// (it knows an article by '제37조')
const numbersOf = (words) => words.split(/\s+/).filter((w) => /\d/.test(w) && !/^제\d+조/.test(w));
const lessNumbers = (words) => words.split(/\s+/).filter((w) => !numbersOf(w).length).join(' ');
function holds(p, words) {
  const { T, K, B } = fieldsOf(p);
  return topicHolds(p, lessNumbers(words)) && numbersOf(words).every((w) => {
    const year = /^(?:19|20)\d\d(?=년?$)/.exec(w)?.[0], n = year || norm(w);
    return year === String(p.y) || [T, K, B].some((f) => f.includes(n));
  });
}
// 국회도서관 for a person's papers on a topic: asked by the author (its author search, newest first), those of exactly that name
// and holding every word of the topic kept — a page holding none goes on to the next, three pages a time at most. `seen`: a
// paper of exactly that author came back (so the word is a person's name, whatever the topic)
async function nanetBy(o, page) {
  let p = page - 1, more = true, seen = false;
  await journalsKnown();
  const rows = [];
  while (more && !rows.length && p < page + 2) {
    p++;
    const r = await papers.search(o.author, { kind: o.kind, page: p, sort: 'new', by: 'author' });
    const theirs = r.rows.map(fromNanet).filter((x) => x.a.some((a) => akey(a) === o.author));
    if (theirs.length) seen = true;
    rows.push(...theirs.filter((x) => topicHolds(x, o.topic)));
    more = r.rows.length > 0 && p * SIZE.nanet < r.total;
  }
  return { rows, kept: true, more, page: p, seen };
}
// a refusal (no key yet, the source says no) or a question it will not take: not asked again for this question
const REFUSED = new Set(['no_key', 'kci_refused', 'auth', 'no_server', 'no_term', 'bad_service']);
export const refused = (e) => !!e && REFUSED.has(e.code);

function canRestart(s) {
  if (!refused(s.err) || s.err?.code === 'kci_refused') return true;
  return s.base === 'kci' && s.err?.code === 'no_key' && !api.sourceDown('kci');
}

/* ---------- a question: its sources and the papers they gave ---------- */
class Feed {
  constructor(q, kind) {
    this.scope = scopeOf(q);   // (a year, a volume or an issue after the words: held to each paper's record; a year before them: put first)
    if (this.scope) q = this.scope.q;
    this.filter = this.scope?.vol || this.scope?.iss ? null : kciq.paperFilter?.(q);
    this.checked = new WeakMap();
    Object.assign(this, { q, kind, pool: new Pool(), srcs: new Map(), seq: 0, views: new Map(), hear: new Set(), facet: null });
  }
  // Asked again as it was meant (View.mend): the papers, the sources and the other views of what was typed are left.
  turn(offer) {
    const { to, text, author = '', year = '', scope = this.scope } = offer;
    this.fixed = { from: this.q, to, text, author, year };
    this.scope = offer.whole ? null : scope;
    this.filter = offer.whole ? null : kciq.paperFilter?.(to);
    Object.assign(this, { q: to, pool: new Pool(), srcs: new Map(), checked: new WeakMap(), views: new Map(), facet: null });
  }
  get strict() { return !!(this.filter || (this.scope && !this.scope.lead)); }   // (some of what a source gives is left out)
  accepts(row) {
    if (this.scope && !kciq.inScope(this.scope, row)) return false;
    if (!this.filter) return true;
    let last = this.checked.get(row);
    if (!last || last.ver !== row.ver) {
      last={ver:row.ver,ok:this.filter.match(row)>=0};
      this.checked.set(row,last);
    }
    return last.ok;
  }
  source(id, base, opts) {   // a source of this question (asked from its first page as soon as a view wants it)
    if (!this.srcs.has(id)) this.srcs.set(id, { id, base, opts, page: 0, total: 0, more: true, state: 'idle', err: null, common: false, p: null });
    return this.srcs.get(id);
  }
  pull(s) {   // its next page
    if (s.state === 'busy' || s.state === 'delayed') return s.p;
    if (!s.more || (s.state === 'err' && refused(s.err))) return Promise.resolve();
    const page = s.page + 1, gen = s.gen = (s.gen || 0) + 1;
    s.state = 'busy';
    // A slow KCI request keeps its generation and may still add papers.
    // Only the request itself can report a failure, including an API timeout.
    const wait = s.base === 'kci' ? (/\S\s+\S|\d/.test(this.q) ? KCI_WORDS_WAIT : KCI_WAIT) : SRC_WAIT;
    let timer = 0;
    const cut = new Promise((ok) => { timer = setTimeout(() => {
      if (s.gen === gen && s.state === 'busy') {
        s.state = s.base === 'kci' ? 'delayed' : 'err';
        s.err = s.state === 'delayed' ? null : Object.assign(new Error('timeout'), { code: 'timeout' });
        this.tell(s);
      }
      ok();
    }, wait); });
    const request = this.filter && s.base !== 'idx' ? this.filter.remote : this.scope?.lead && s.base !== 'idx' ? this.scope.key : this.q;   // (a year put first may be what the papers are about: asked with the words)
    const work = ASK[s.base]([s.opts?.rq ?? request, s.opts?.sift ? lessNumbers(s.opts.said) : s.opts?.said].filter(Boolean).join(' '), { ...s.opts, kind: this.kind, scope: this.scope }, page).then((r) => {
      if (s.gen !== gen || this.srcs.get(s.id) !== s) return;
      if (s.opts.sift) r = { rows: r.rows.filter((x) => holds(x, s.opts.said)), kept: true, more: page * s.opts.size < r.total };
      const rows = r.rows || [];
      // (r.kept: only some of what the source gave are this question's — a person's papers on a topic — so its count is of
      // those kept so far, and the source says itself whether it has more, and up to which page it read)
      s.page = r.page || page; s.total = r.kept ? s.total + rows.length : Math.max(s.total, Number(r.total) || 0); s.state = 'ok'; s.err = null; s.common = !!r.common;
      if (r.jf) s.jf = r.jf;
      if (r.seen) s.seen = true;
      s.more = r.more != null ? !!r.more : rows.length > 0 && page * (s.opts.size || SIZE[s.base]) < s.total;
      for (const p of rows) this.pool.add(rx(s) ? { ...p, relax: true, apart: false } : s.opts?.said ? { ...p, said: s.opts.said } : p, this.seq++);
      if (rows.length) s.last = ym(rows[rows.length - 1]);
      this.tell(s);
    }, (e) => { if (s.gen !== gen || this.srcs.get(s.id) !== s) return; s.state = 'err'; s.err = e; this.tell(s); }).finally(() => clearTimeout(timer));
    return (s.p = Promise.race([work, cut]));
  }
  tell(s) { for (const fn of [...this.hear]) { try { fn(s); } catch (e) { /* a listener's own trouble */ } } }
}
const feeds = new Map();   // the last few questions, kept as they were (going back shows them as they were left)
// (raw: the words as typed, whatever they may have been meant for: never mended)
// (near: a name pressed on a paper, a question of its own beside the same name typed)
export function feed(q, kind, raw = false, near = null) {
  const key = [wkey(q), kind, ...(raw ? ['raw'] : []), ...(near || [])].join('\u0001');
  let f = feeds.get(key);
  if (f) { feeds.delete(key); feeds.set(key, f); return f; }
  f = new Feed(q, kind);
  if (raw) f.offer = null;
  if (near) f.near = nearTo(near);
  feeds.set(key, f);
  while (feeds.size > 12) feeds.delete(feeds.keys().next().value);
  return f;
}

// 새로고침: what every source said is asked again
export function anew() { asked.clear(); feeds.clear(); papers.anew(); }

/* ---------- a view of a question: one order (관련도·최신·피인용), maybe one journal, and what has been shown, in order ----------
   The papers come in groups, each after the one before and never mixed: the question's own (a person's own first, newest
   first, when the question is that person), then similar ones (a widened question). A later group is held back while a source
   may still give papers of an earlier one (its next page) — and in 최신, a paper older than those the index has given so far;
   in 피인용, the papers whose citations no source counts (국회도서관's) come after the counted ones. */
const ORDER = {
  rel: (sc) => (a, b) => sc(b) - sc(a),
  new: (sc) => (a, b) => ym(b) - ym(a) || sc(b) - sc(a),
  cited: (sc) => (a, b) => (b.c ?? -1) - (a.c ?? -1) || sc(b) - sc(a),
};
const ym = (r) => (Number(r.y) || 0) * 100 + (Number(r.m) || 0);
const tie = (a, b) => ym(b) - ym(a) || (a.fk < b.fk ? -1 : a.fk > b.fk ? 1 : 0) || a.pos - b.pos;
const PERSON = /^[가-힣]{2,5}$/;
// a word among others that may be a person's name: two or three letters beginning as a Korean surname does, or four beginning
// with a two-letter one (남궁, 선우 …) — only ever tried as a name, never taken for one until some answer says so. Scholars'
// names end as the words of the law do too (김중권, 윤재학, 박종권) and some have two letters (허영), so probe() asks for those
// as well; but the screen offers '…의 글에서 … 찾기' (hint) only for a word that does not read as a word (WORDLIKE: 정당법,
// 기본권, 정치학, 선거), unless an answer has shown that it is someone's
// (never a word of the law: 남용, 일탈, 처분, 재량 … — terms.isLegalTerm — are words, whatever surname they begin with)
// Don't send ordinary research concepts as author probes. Known authors still
// match through person() and named() when the catalogue confirms their name.
const CONCEPT = /^(?:독립성|중립성|공정성|정당성|합법성|합헌성|위헌성|필요성|타당성|적법성|책임성|투명성|비례성|선거권|기본권|위헌|선거|공무원|공공성|정치적|법적|한계|개선|방안|연구|검토|판례|적용|해석|조사|분석|비교|보장|보호|침해|제한|원칙|제도|입법|개정|요건|기간|효력|쟁점|문제|과제|관한|대한)$/;
const KOREAN = (w) => (w.length > 3 ? /^(?:남궁|선우|독고|제갈|황보|사공|서문|동방|어금|망절)/.test(w) && w.length === 4 : naming.isSurnameStart(w));
const NAMELIKE = (w) => !CONCEPT.test(w) && /^[가-힣]{2,4}$/.test(w) && !terms.isLegalTerm(w) && KOREAN(w);
const WORDLIKE = (w) => w.length === 2 || /[법론적의권률령칙학]$/.test(w);
// the names the app knows for people's (the owner's, the shelf's authors): setPeople, from the screen
const PEOPLE = new Set();
export function setPeople(names) { for (const n of names || []) { const k = String(n || '').replace(/\s+/g, ''); if (/^[가-힣]{2,4}$/.test(k)) PEOPLE.add(k); } }
// a name pressed on a paper's own sheet: that person's papers nearest this one — of its subjects, of its journal — before the
// rest (several people may bear the name, and which of them wrote what is not said: nothing is parted or left out).
// near: what of the paper goes with the question (feed), its journal and its keywords (none yet: its title's words)
export const pressedOn = (x) => [x.journal || '', ...(x.kw?.length ? x.kw.map(norm) : wordsOf(papers.mainTitle(x.t)).filter((w) => !CONCEPT.test(w))).filter((w) => w.length > 1).slice(0, 8)];
function nearTo([journal, ...ks]) {
  const J = jkey(journal);
  return { ask: [...ks.slice(0, 2), journal].filter(Boolean), of: (r) => { const { T, K, B } = fieldsOf(r); return ks.filter((k) => T.includes(k) || K.includes(k) || B.includes(k)).length * 2 + (J && jkey(r.journal) === J ? 1 : 0); } };
}
class View {
  constructor(f, sort, journal, idxJournals, o = {}) {
    this.o = { ...(o.y0 || o.y1 ? { y0: o.y0, y1: o.y1 } : {}), ...(o.open ? { open: o.open } : {}) };
    this.nk0 = narrowKey(this.o); this.o0 = this.o;
    if (o.words) this.o = { ...this.o, words: o.words };
    this.nk = narrowKey(this.o);
    this.setup(f, sort, journal, idxJournals);
    f.hear.add(() => { if (f.cur === this) { this.person(); this.fill(); if (!this.mend()) this.relax(); } });   // (before the screen hears of an answer: see person())
  }
  setup(f, sort, journal, idxJournals) {
    this.again = () => this.setup(f, sort, journal, idxJournals);
    Object.assign(this, { topic: '', probed: false, relaxed: 0, later: null, notName: '', failed: false });
    Object.assign(this, { f, sort, js: facetKeys(journal), shown: [], set: new Set(), who: '', addedAt: 0 });
    this.j = this.js.length > 0;
    const scoring = f.filter?.remote || f.q;
    // (a journal's own name asked: that journal's papers, not those another source finds with its letters)
    this.journalName = kciq.journalLike?.(String(f.q).trim()) && (idxJournals || []).some((j) => jkey(j[0]) === jkey(f.q)) ? jkey(f.q) : '';
    this.concept = !this.journalName && !f.filter && (f.kind === 'ARTICLE' || f.kind === '') ? topicForms(f.q) : null;
    const sc = scorer(scoring), memo = new Map(), holds = holder(scoring), wide = widerScorer(scoring, this.concept), wmemo = new Map();
    this.holds = holds;
    // (a footnote's title asked: the paper by its author, of its year, before others of the title)
    const cited = (r) => (f.fixed?.author && (r.a || []).some((a) => akey(a) === f.fixed.author) ? 2 : 0) + (f.fixed?.year && String(r.y) === f.fixed.year ? 1 : 0);
    // (a year put first: the papers that name it, then those of that year)
    const at = f.scope?.lead && kciq.ofYears && kciq.scopeYears(f.scope).lead, led = (r) => (at ? kciq.ofYears(at, r) : 0);
    this.weigh = () => wide.weigh().then(() => wmemo.clear(), () => {});
    this.score = (r) => { if (!memo.has(r) || memo.get(r)[1] !== r._n) { const v = sc(r) + cited(r) + led(r) * 0.75; memo.set(r, [v, r._n]); } return memo.get(r)[0]; };
    this.wide = (r) => { if (!wmemo.has(r) || wmemo.get(r)[1] !== r._n) { const v = wide(r); wmemo.set(r, [v, r._n, wide.telling(r) && wide(r, true) >= 1]); } return wmemo.get(r)[0]; };
    this.wideHeld = (r) => { this.wide(r); return wmemo.get(r)[2]; };   // (holds enough of the words, and one that says something: see widerScorer)
    const by0 = ORDER[sort](this.score);
    // the level of a paper: 0 the question's own, 1 a similar paper (found only when the question was widened, holding
    // some of its words: View.relax)
    const tokens = this.concept && wordsOf(f.q);
    const direct = (r) => {
      if (!tokens) return holds(r);
      const {T,K,B} = fieldsOf(r);
      return [T,K,B].some(text => tokens.every(t => text.includes(t)));
    };
    this.ofSubject = f.filter?.subject ? holder(f.filter.subject) : null;
    this.lv = (r) => (this.ofSubject && this.relaxed ? +!f.accepts(r) : !r.exact && (r.apart || !direct(r)) ? 1 : 0);
    // the group: [level, not the person's own, no citation count (피인용)] as one number
    this.g = (r) => this.lv(r) * 4 + (this.who && !this.own(r) ? 2 : 0) + (sort === 'cited' && r.c == null ? 1 : 0);
    // (a person's own papers newest first — but those on a topic asked with the name by how well they hold it; similar
    // papers by how many of the words they hold, title before subjects before abstract)
    this.cmp = (a, b) => this.g(a) - this.g(b) || (sort === 'rel' && this.who && !this.topic && this.own(a) ? (f.near ? f.near.of(b) - f.near.of(a) : 0) || led(b) - led(a) || ym(b) - ym(a) : 0) || (sort === 'rel' && this.lv(a) === 1 ? this.wide(b) - this.wide(a) : 0) || by0(a, b) || tie(a, b);
    const kind = f.kind, art = kind === 'ARTICLE' || kind === '';
    const by = this.by = sort === 'new' ? 'new' : 'rel';   // (피인용 orders the same answers as 관련도: nothing more is asked of the servers)
    this.ids = [];
    if (art) this.add('idx:' + by, 'idx', { sort: by });
    if (art && sort === 'cited') this.add('idx:cited', 'idx', { sort: 'cited' });   // (the index knows the most cited of its own at once)
    if (art && sort === 'rel' && !this.journalName && !f.near && wordsOf(f.q).length === 1) this.add('idx:top', 'idx', { sort: 'cited', size: FEW });   // (of the many a single word finds, the index's first page has the newest alone)
    if (sort === 'rel') for (const k of f.near?.ask || []) this.add('idx:near:' + k, 'idx', { sort: by, rq: f.q + ' ' + k, near: true, size: FEW });
    this.add('nanet:' + by, 'nanet', { sort: by });
    if (art) this.add('kci', 'kci', {});   // (one answer for every order: they are put in order here)
    if (this.j && art) {   // the journals chosen: the index asked for each of them alone, so their lists are whole there
      for (const [nm, pb] of idxJournals || []) if (this.ofJournals(nm, pb)) this.add('idx:' + by + ':j:' + nm + '\u0001' + pb, 'idx', { sort: by, journal: nm + '\u0001' + (pb || '') });
    }
    if (this.o.words) this.within(idxJournals);
  }
  /* Words looked for in the answer (o.words) narrow it as the years do: of the papers here only those that hold them are kept,
     the similar ones too, and each source is asked for the question with those words besides, for the papers of its later pages.
     A question that is a journal's name (or its volume and issue: f.scope) stays that journal's: the index is asked for the words in it. */
  within(idxJournals) {
    const twin = (s, id, more) => { this.f.source(id, s.base, { ...s.opts, nk: this.nk, said: this.o.words, ...(s.base === 'idx' && numbersOf(this.o.words).length ? { sift: true, size: 200 } : {}), ...more }); this.ids.push(id); };
    for (const s of this.srcs) {
      const id = `${s.id}|with:${this.o.words}`;
      if (s.opts.size === FEW || (this.journalName && s.base === 'kci')) continue;
      if (!this.journalName || s.base !== 'idx') twin(s, id);
      else if (s.opts.journal) twin(s, id, { rq: '' });
      else if (!this.j) for (const [nm, pb] of idxJournals) if (jkey(nm) === this.journalName) twin(s, `${id}:j:${nm}\u0001${pb}`, { rq: '', journal: nm + '\u0001' + (pb || '') });
    }
  }
  add(id, base, opts) {   // (the index is asked for the narrowed question itself; what the servers give is held to it by keep())
    if (base === 'idx' && this.nk0) { id += this.nk0; opts = { ...opts, ...this.o0, nk: this.nk0 }; }
    this.f.source(id, base, opts); if (!this.ids.includes(id)) this.ids.push(id);
  }
  get srcs() { return this.ids.map((id) => this.f.srcs.get(id)); }
  get asked() { return this.srcs.filter((s) => !s.opts.said); }   // (for the question itself)
  // (own: a paper of the question, whether or not it has the words looked for in its answer)
  keep(r, own) {
    if (!isPaper(r) || (this.nk && !narrowed(own ? this.o0 : this.o, r))) return false;
    if ((this.f.filter || this.f.scope) && !this.f.accepts(r) && !(this.relaxed && this.f.filter?.subject && this.ofSubject(r))) return false;
    if (this.journalName && jkey(r.journal) !== this.journalName) return false;
    // Journal and sort views share the feed. A related record from the old
    // view must not become an exact hit before this one has widened.
    if (this.concept && !this.relaxed && !r.exact && !r.apart) return false;
    if (this.j && !this.ofJournals(r.journal, r.publisher)) return false;
    // (what only a widened ask found: a paper holding some of the words in its title, subjects or abstract — one that says
    // something by itself among them — not one that has them only in its full text)
    if (!r.exact && !r.apart && !this.wideHeld(r)) return false;
    const k = this.f.kind;
    if (k && k !== 'ARTICLE') return r.kind === k;
    if (k === 'ARTICLE') return !r.kind || r.kind === 'ARTICLE';
    return true;
  }
  ofJournals(name, pub) { return this.js.some((k) => k === jkey(name) || k === facetKey(name + '\u0001' + (pub || ''))); }
  own(r) { return !!this.who && (r.a || []).some((a) => akey(a) === this.who); }
  // a person asked: some paper here was written by someone of exactly that name (선거 never is; 임지봉 is). Their own papers
  // come first from then on
  person() {
    if (this.f.filter) return '';
    if (this.who) return this.who;
    const w = String(this.f.q || '').replace(/\s+/g, '');
    const ws = String(this.f.q || '').trim().split(/\s+/).filter(Boolean);
    // (칼 슈미트: papers about him are asked for, more than his own in translation)
    const theirs = (x) => (KOREAN(x) || PEOPLE.has(x)) && this.f.pool.recs.some((r) => (r.a || []).some((a) => akey(a) === x));
    if (ws.length > 1 && !(PERSON.test(w) && theirs(w))) return this.named(ws, theirs);
    if (!PERSON.test(w) || !theirs(w)) return '';
    return (this.who = w);
  }
  /* A person among other words ('김대인 공법상 계약'): no catalogue finds it asked as words — no title holds a name — so the
     name is asked as the author and the rest as the topic (split). A word is taken for a name once an answer here has a paper
     of exactly that author (a source asked for that author by probe() included), or the app knows it for a person's
     (setPeople: the owner, the shelf's authors). Their papers on the topic come first; others' under them. */
  named(ws, theirs) {
    if (this.j || !(this.f.kind === 'ARTICLE' || this.f.kind === '')) return '';
    const probed = this.srcs.find((s) => s.opts && s.opts.probe && s.seen);
    const w = probed ? probed.opts.author : ws.find((x) => /^[가-힣]{2,4}$/.test(x) && (PEOPLE.has(x) || theirs(x)));
    if (!w || w === this.notName) return '';
    this.split(w);
    return w;
  }
  split(w) {
    if (this.who || w === this.notName) return;
    const ws = String(this.f.q || '').trim().split(/\s+/).filter(Boolean), topic = ws.filter((x) => x !== w).join(' ');
    this.who = w; this.topic = topic;
    this.add('nanet:by:' + w, 'nanet', { author: w, topic });
    this.addedAt = Date.now();
    for (const s of this.srcs) { if (s.state === 'err' && canRestart(s)) s.state = 'idle'; if (s.state === 'idle') this.f.pull(s); }   // (one that failed on the way, asked again)
  }
  // nothing found holds every word, and the first or last word could be a name: is it someone's? The KCI index on this device
  // is asked first (its authors are in it: no server asked); then 국회도서관 for that author's papers on the rest — its answer
  // decides (named). Once a question, two words at most; true when it asked anything (the screen waits for it)
  async probe() {
    for (let k = 0; k < 8 && this.mend(); k++) await (this.f.mending || Promise.race(this.srcs.filter((s) => s.state === 'busy').map((s) => s.p)));
    const named = await this.probeName();
    return this.relax() || named;
  }
  // what probeName would ask about: the first or last of two words or more, read as a name, with nothing holding every word
  mayBeName() {
    if (this.f.filter) return false;
    if (this.j || !(this.f.kind === 'ARTICLE' || this.f.kind === '')) return false;
    const ws = String(this.f.q || '').trim().split(/\s+/).filter(Boolean);
    if (ws.length < 2) return false;
    const holds = holder(this.f.q);
    if (this.f.pool.recs.some((r) => this.keep(r, true) && holds(r))) return false;
    return [ws[0], ws[ws.length - 1]].some(NAMELIKE);
  }
  async probeName() {
    if (this.f.filter) return false;
    if (this.who || this.probed || this.j || !(this.f.kind === 'ARTICLE' || this.f.kind === '')) return false;
    const ws = String(this.f.q || '').trim().split(/\s+/).filter(Boolean);
    if (ws.length < 2) return false;
    const holds = holder(this.f.q);
    if (this.f.pool.recs.some((r) => this.keep(r, true) && holds(r))) return false;
    const cands = [...new Set([ws[0], ws[ws.length - 1]])].filter(NAMELIKE).sort((a, b) => WORDLIKE(a) - WORDLIKE(b));   // (a word that reads as a name first)
    if (!cands.length) return false;
    this.probed = true;
    for (const w of cands) {
      const r = await kciq.search(w, { size: 20 }).catch(() => null);
      if (ws.join(' ') !== String(this.f.q || '').trim().split(/\s+/).join(' ')) return false;   // (asked again as it was meant meanwhile)
      if (r && (r.rows || []).some((x) => (x.a || []).some((a) => akey(a) === w))) { PEOPLE.add(w); this.split(w); return true; }
    }
    for (const w of cands) this.add('nanet:by:' + w, 'nanet', { author: w, topic: ws.filter((x) => x !== w).join(' '), probe: true });
    this.addedAt = Date.now();
    for (const s of this.srcs) if (s.state === 'idle') this.f.pull(s);
    return true;
  }
  // what the screen may offer when nothing was found: that person's papers on the rest ('김대인의 글에서 공법상 계약 찾기') —
  // while the question is not so split and no probe has said the word is no one's (국회도서관 asked, and none of that name)
  hint() {
    if (this.f.filter) return null;
    if (this.who || this.j || !(this.f.kind === 'ARTICLE' || this.f.kind === '')) return null;
    const ws = String(this.f.q || '').trim().split(/\s+/).filter(Boolean);
    if (ws.length < 2) return null;
    const w = [ws[0], ws[ws.length - 1]].find((x) => NAMELIKE(x) && !WORDLIKE(x) && !this.srcs.some((s) => s.opts && s.opts.probe && s.opts.author === x && s.state === 'ok'));
    return w ? { who: w, topic: ws.filter((x) => x !== w).join(' ') } : null;
  }
  force(w) { if (!this.who && String(this.f.q || '').trim().split(/\s+/).includes(w)) this.split(w); }   // (the offer taken)
  /* Nothing holds the question as typed: it is asked again as it may have been meant, once — a footnote pasted whole by its
     title, as soon as this device's index has none for it; a word misspelt or typed with the keyboard in English
     (kciq.respelled), once 국회도서관 has none either. `fixed` says so ({ from, to, text }, one line for the screen).
     True while that is being found out (nothing similar is looked for until then). */
  get fixed() { return this.f.fixed || null; }
  mend() {
    const f = this.f, own = this.asked.filter((s) => !rx(s) && !s.opts?.author);
    if (f.fixed || f.offer === null || this.relaxed || !kciq.respelled || !(f.kind === 'ARTICLE' || f.kind === '')) return false;
    const idx = own.filter((s) => s.base === 'idx');
    if (f.offer === undefined && idx.some((s) => s.state === 'busy' || s.state === 'idle')) return true;   // (this device's index says first)
    if (!idx.length || idx.some((s) => s.state !== 'ok' || s.total) || this.who || f.pool.recs.some((r) => this.keep(r, true) && r.exact)) return false;
    if (f.offer === undefined) {
      if (!f.mending) f.mending = this.meant().catch(() => null).then((offer) => { f.offer = offer; f.mending = null; if (f.cur === this) f.tell(idx[0]); });
      return true;
    }
    if (!f.offer.whole && own.some((s) => s.base === 'nanet' && (s.state === 'busy' || s.state === 'idle'))) return true;
    if (!f.offer.whole && !f.offer.scope && own.some((s) => s.base === 'nanet' && s.total)) { f.offer = null; return false; }
    f.turn(f.offer);
    f.views.set(this.key, this);
    this.again();
    this.start();
    return true;
  }
  async meant() {
    const q = String(this.f.q), c = kciq.citation(q);
    if (c) return { ...c, to: c.title, whole: true, text: '논문 제목으로 검색했습니다' };
    const { scope } = this.f, at = scope && !scope.vol && !scope.iss && kciq.scopeYears?.(scope);
    if (at?.y0 && !(await kciq.search(q, { ...at, size: 1, papers: true })).total && (await kciq.search(q, { size: 1, papers: true })).total)
      return { to: q, scope: { ...scope, lead: true }, text: '모든 연도에서 검색했습니다' };
    const to = this.f.filter ? '' : await kciq.respelled(q);
    if (!to) return null;
    const last = (to.charCodeAt(to.length - 1) - 0xac00) % 28;
    return { to, text: `‘${to}’${last && last !== 8 ? '으로' : '로'} 검색했습니다` };
  }
  /* Few papers hold every word (fewer than 10, the question of two words or more): the question is widened — asked again
     of 국회도서관 (three asks at most) and of this device's KCI index (as many as it takes: nothing is sent) with fewer of its
     words, and with the other forms the shelf's synonym groups give them (terms.expand: 과잉금지원칙 ↔ 비례원칙, 선관위 ↔
     선거관리위원회). What only those asks found comes after the question's own papers, under '여기부터 비슷한 논문', ordered
     by how many of the words each holds (title, then subjects, then abstract). Once a view, when every source asked for
     the question itself has answered; a person's papers on a topic are widened only when that person has none on it.
     True when it asked anything (the screen waits a little for it). */
  relax() {
    if ((this.f.filter && !this.f.filter.subject) || this.journalName) return false;
    if (this.j || !(this.f.kind === 'ARTICLE' || this.f.kind === '')) return false;
    if (this.relaxed) return this.relaxMore();
    if (this.f.filter) return this.relaxCase();
    if (!this.concept && (wordsOf(this.f.q).length < 2 || kciq.exactReference?.(this.f.q))) return false;
    if (this.concept && this.asked.some(s => s.base === 'idx' && !rx(s) && s.state !== 'ok')) return false;
    // (the library asked for the question itself has answered — the others may still come: what they bring joins the
    // question's own papers above)
    const lib = this.asked.filter((s) => s.base === 'nanet' && !rx(s) && !(s.opts && (s.opts.author || s.opts.probe)));
    // Whole concepts use the local index only. A slow library need not block them.
    const waiting = lib.some(s => s.state === 'busy' || s.state === 'idle');
    const localOnly = waiting && this.asked.some(s => s.base === 'idx' && !rx(s) && s.state === 'ok' && !s.total);
    if (!this.concept && (!lib.length || (waiting && !localOnly))) return false;
    const libOff = localOnly || lib.every(s => s.state === 'err');
    if (this.srcs.some((s) => s.opts && (s.opts.author || s.opts.probe) && (s.state === 'busy' || s.state === 'idle'))) return false;
    if (this.who && (!this.topic || this.f.pool.recs.some((r) => this.keep(r, true) && this.own(r)))) return false;
    // (a word that may be a name, nothing holding every word, and the name not asked about yet — '김대인 공법상 계약': the
    // probe decides first (probe() asks it, then widens if it must), so a person's papers on a topic are not widened into
    // the papers holding the name or the topic alone)
    if (!this.who && !this.probed && this.mayBeName()) return false;
    if (this.f.pool.recs.filter((r) => this.keep(r, true) && r.exact).length >= 10) return false;
    const qs = this.concept
      ? { idx: this.concept.queries, nanet: [], singles: [] }
      : widerQuestions(this.f.q);
    if (!qs.nanet.length && !qs.singles.length && !qs.idx.length) return false;
    this.relaxed = 1;
    this.later = !libOff && qs.nanet.length ? qs.singles : [];
    if (!libOff) for (const q of qs.nanet.length ? qs.nanet : qs.singles) this.add('nanet:rx:' + q, 'nanet', { relax: true, rq: q, sort: 'rel' });
    const after = qs.idx.length ? this.weigh() : null;
    for (const q of qs.idx) this.add('idx:rx:' + q, 'idx', { relax: true, rq: q, sort: 'rel', after });
    this.addedAt = Date.now();
    for (const s of this.srcs) if (s.state === 'idle' && (!this.concept || rx(s))) this.f.pull(s);
    return true;
  }
  // a case and a subject ('양심적 병역거부 2016도10912') that few papers hold both: those on the subject come under them
  relaxCase() {
    const idx = this.asked.filter((s) => s.base === 'idx');
    if (!idx.length || idx.some((s) => s.state !== 'ok') || this.f.pool.recs.filter((r) => this.keep(r, true)).length >= 5) return false;
    this.relaxed = 2;
    this.add('idx:rx:' + this.f.filter.subject, 'idx', { relax: true, rq: this.f.filter.subject, sort: 'rel' });
    this.addedAt = Date.now();
    for (const s of this.srcs) if (s.state === 'idle') this.f.pull(s);
    return true;
  }
  // (the second round: the first widened asks all answered and brought fewer than ten similar papers — the longest words
  // asked alone)
  relaxMore() {
    if (this.relaxed !== 1 || !this.later || !this.later.length) return false;
    if (this.srcs.some((s) => rx(s) && (s.state === 'busy' || s.state === 'idle'))) return false;
    if (this.f.pool.recs.filter((r) => this.keep(r, true) && this.lv(r) === 1).length >= 10) { this.relaxed = 2; return false; }
    this.relaxed = 2;
    for (const q of this.later) this.add('nanet:rx:' + q, 'nanet', { relax: true, rq: q, sort: 'rel' });
    this.addedAt = Date.now();
    for (const s of this.srcs) if (s.state === 'idle') this.f.pull(s);
    return true;
  }
  // a word taken for a person's name whose papers on the rest came to none: shown with what the words alone give, and a
  // line the screen may offer — '‘남용’을 사람 이름으로 찾았습니다 · 낱말로 다시 찾기' (null when there is nothing to say)
  nameNote() {
    if (!this.who || !this.topic || PEOPLE.has(this.who)) return null;   // (one the app knows for a person: a person)
    const by = this.srcs.filter((s) => /^nanet:by:/.test(s.id));
    if (!by.length || by.some((s) => s.state === 'busy' || s.state === 'idle') || this.f.pool.recs.some((r) => this.keep(r, true) && this.own(r))) return null;
    return { who: this.who, text: `‘${this.who}’${josa(this.who, '을', '를')} 사람 이름으로 검색했습니다`, again: '낱말로 다시 검색' };
  }
  // … and taken: the word is a word again (for this question), the person's own sources left, the question widened
  unsplit() {
    if (!this.who || !this.topic) return false;
    this.notName = this.who; this.who = ''; this.topic = '';
    this.ids = this.ids.filter((id) => !/^nanet:by:/.test(id));
    this.reset();
    this.relax();
    return true;
  }
  // the sources asked (first pages), those that failed for a passing reason asked again: resolves at once
  start() {
    this.f.cur = this;
    for (const s of this.srcs) {
      if (s.state === 'err' && canRestart(s)) s.state = 'idle';
      if (s.state === 'idle') this.f.pull(s);
    }
    this.person();
    this.fill();
  }
  // 국회도서관 alone has the books and the theses, and gives them a page at a time: when only some of a page are kept (the years
  // chosen), the first screen reads on, three pages at most
  fill() {
    if ((!this.nk && !this.f.strict) || this.ids.some((id) => id.startsWith('idx:'))) return;
    for (const s of this.srcs) if (s.base === 'nanet' && s.state === 'ok' && s.page < 3 && this.live(s) && this.shown.length + this.avail().length < PAGE) this.f.pull(s);
  }
  // until every source has answered, or `ms` have passed (a little longer for the sources a person's name added on the way)
  // — and, with none answered by then, until one has
  async settle(ms, fill = PAGE, cap = 6000) {
    const t0 = Date.now();
    const pend = () => [...(this.f.mending ? [this.f.mending] : []), ...this.srcs.filter((s) => s.state === 'busy').map((s) => s.p)];
    for (;;) {
      const until = Math.min(t0 + cap, Math.max(t0 + ms, this.addedAt ? this.addedAt + ms : 0)), p = pend(), wait = until - Date.now();
      if (!p.length || wait <= 0) break;
      // Do not hold local results for an external catalogue. Only the first
      // paint asks for one hit — once this device's index has answered in the order asked: another order's papers alone
      // would stand here as the most cited. Pagination still waits for its normal batch.
      if (fill === 1 && this.avail().length && !this.srcs.some((s) => s.base === 'idx' && s.state === 'busy' && !rx(s))) return;
      let timer;
      try {
        await Promise.race([...(fill === 1 ? p : [Promise.allSettled(p)]),
          new Promise(ok=>{timer=setTimeout(ok, wait);})]);
      } finally { clearTimeout(timer); }
    }
    // A late source still reaches the screen via Feed.tell; never block on a stalled endpoint.
    while (!this.srcs.some((s) => s.state === 'ok') && pend().length) {
      const left = cap - (Date.now() - t0);
      if (left <= 0) return;
      await Promise.race([...pend().map((p) => p.catch(() => {})), new Promise((ok) => setTimeout(ok, left))]);
    }
    // the library (국회도서관, the source that holds every year) still answering while what came would not fill a page: a
    // little longer for it (up to `cap` in all) — a list of two rows drawn first reads as 'nothing found'
    const lib = () => this.srcs.filter((s) => s.base === 'nanet' && s.state === 'busy').map((s) => s.p);
    for (;;) {
      const wait = t0 + cap - Date.now(), p = lib();
      if (!p.length || wait <= 0 || this.avail().length >= fill) break;
      const pending = fill === 1 ? pend() : [Promise.allSettled(p)];
      let timer;
      try { await Promise.race([...pending, new Promise(ok=>{timer=setTimeout(ok, wait);})]); }
      finally { clearTimeout(timer); }
    }
  }
  // a source paged on in this view: every one, or in one journal's view those asked for that journal, and 국회도서관 (asked
  // for the words alone: its papers of that journal are kept) — and the index when it does not know the journal by name
  // (국회도서관 does not say which texts are open: none of its papers can be added to those that are)
  pageable(s) {
    if (!this.says(s)) return false;
    if (this.o.open && s.base === 'nanet') return false;
    if (!this.j || /:j:/.test(s.id)) return true;
    return s.base === 'nanet' || (s.base === 'idx' && !this.ids.some((id) => id.startsWith('idx:') && /:j:/.test(id)));
  }
  says(s) { return (s.opts.said || '') === (this.o.words || ''); }   // (one asked for this very answer, the words looked for in it included)
  live(s) { return this.pageable(s) && s.more && s.state !== 'delayed' && !(s.state === 'err' && refused(s.err)); }   // may request another page
  left(hidden) { return this.f.pool.recs.filter((r) => !this.set.has(r) && this.keep(r) && !(hidden && hidden(r))); }
  // what may be shown now: a held group only once no source can give more of the groups before it
  // (a source asked for the question itself, that is: what the widened asks bring holds nothing back — nor does a name's
  // probe that found no one of that name)
  avail(hidden) {
    const l = this.left(hidden);
    // An offline first page is retryable but cannot supply a direct hit now.
    // Preserve the direct-first order while another source is still responding — but for KCI's first page: seconds behind the
    // others, it hardly ever brings a paper they have not, and a short page would stand unfilled until then.
    const pending = this.srcs.some(s => this.live(s) && !rx(s) && !(s.opts?.probe && !s.seen)
      && !((s.state === 'err' || s.base === 'kci') && !s.page));
    if (!pending) return l;
    // (최신: the index gives its papers newest first — one older than its last is for after its next page)
    const since = this.sort === 'new' ? Math.max(0, ...this.srcs.filter((s) => s.base === 'idx' && !rx(s) && s.page && s.state !== 'err' && this.live(s)).map((s) => s.last)) : 0;
    const direct = l.filter((r) => this.g(r) < 2 && ym(r) >= since);
    // Local related papers have their own heading. Don't leave a blank page
    // when the local index has already answered and the library is slow.
    if (!direct.length && this.relaxed && !this.concept && !this.shown.length && !l.some(r => r.exact)
        && this.srcs.some(s => s.base === 'idx' && !rx(s) && s.state === 'ok' && !s.total))
      return l.filter(r => this.lv(r) === 1);
    return direct;
  }
  // (by date or by citations a wrong place shows: what came too late for its place is told above the list, and comes under it last)
  under(l) { const last = this.sort === 'rel' ? null : this.shown.at(-1); return last ? l.filter((r) => this.cmp(r, last) >= 0) : l; }
  ordered() { return this.sort === 'rel' || this.shown.every((r, i, l) => !i || this.cmp(l[i - 1], r) <= 0); }   // (a month learnt since may have moved one)
  next(n, hidden, all) {   // the next n papers in this view's order (shown from now on in this place)
    const l = (all ? this.left(hidden) : this.avail(hidden)).sort(this.cmp), under = this.under(l), out = (under.length ? under : l).slice(0, n);
    for (const r of out) { this.shown.push(r); this.set.add(r); }
    return out;
  }
  peek(n, hidden) { return this.avail(hidden).sort(this.cmp).slice(0, n); }   // … the same, without showing them
  reset() { this.shown = []; this.set = new Set(); }
  // 더 보기: the sources that have little left to show (and more to give) give their next page first — a page that failed is
  // asked again — for a few rounds while what they give is held back; a late answer joins the papers still to come.
  // `failed`: nothing came because a source could not be reached (the screen says so, and asks again on the next tap).
  async more(n, hidden, ms = 4000) {
    const until = Date.now() + ms, failed = new Set(), have = () => this.under(this.avail(hidden));
    for (let round = 0; round < 3; round++) {
      const av = have(), wait = until - Date.now();
      if (av.length >= n || wait <= 0) break;
      const want = this.srcs.filter((s) => this.live(s) && !failed.has(s) && (s.page > 0 || s.state === 'err') && av.filter((r) => r.srcs.has(s.base)).length < n);
      if (!want.length) break;
      // (until a page is here, or half of one and only KCI, the slow one, still out: what is late joins the papers to come.
      // This device's index goes on by itself meanwhile)
      const all = Promise.allSettled(want.map((s) => this.f.pull(s)));
      let timer, enough;
      await Promise.race([all, new Promise((ok) => { timer = setTimeout(ok, wait); }), new Promise((ok) => {
        enough = () => {
          const k = have().length;
          if (k >= n || (k * 2 >= n && want.every((s) => s.base === 'kci' || s.state !== 'busy'))) ok();
          else for (const s of want) if (s.base === 'idx' && !rx(s) && s.state === 'ok' && this.live(s)) this.f.pull(s);
        };
        this.f.hear.add(enough); enough();
      })]);
      clearTimeout(timer); this.f.hear.delete(enough);
      for (const s of want) if (s.state === 'err') failed.add(s);
      if (want.some((s) => s.state === 'busy')) break;   // (still being answered: it joins the papers to come)
      if (have().length >= Math.min(n, av.length + 5)) break;   // (one page a tap, unless it held hardly a paper)
    }
    let out = this.next(n, hidden);
    // (nothing of the groups before has come, though a source has pages left — only more of the held ones: shown)
    if (!out.length && !failed.size && !this.srcs.some((s) => s.base === 'idx' && !rx(s) && s.state === 'busy')) out = this.next(n, hidden, true);
    // (by date or by citations the list is one order to its end: what came too late for its place takes it now)
    if (this.sort !== 'rel' && out.length) {
      for (const r of this.avail(hidden)) if (this.cmp(r, out.at(-1)) < 0) { this.shown.push(r); this.set.add(r); out.push(r); }
      this.shown.sort(this.cmp); out.sort(this.cmp);
    }
    this.failed = !out.length && failed.size > 0;
    return out;
  }
  hasMore(hidden) { return this.left(hidden).length > 0 || this.srcs.some((s) => this.live(s) && s.page > 0); }
  // how many papers the answer holds, as far as can be told: the largest count a source gave (the others are mostly the
  // same papers again), never less than what is here; `more` when several sources found some, or one has pages left (so there
  // may be more), or when, in one journal's view, the count is only of the pages fetched so far
  // n counts them all (the denominator of '더 보기 · 22 / 39'); exact: the question's own papers, sim: the similar ones (a
  // widened question) — countLine() says it as one line ('2편 · 비슷한 논문 37편')
  count(hidden) {
    const each = this.j || (this.journalName && this.o.words);
    const got = this.srcs.filter((s) => s.page > 0 && this.says(s) && !rx(s) && !(s.state === 'err' && refused(s.err)) && (!each || /:j:/.test(s.id)));
    const here = this.shown.length + this.left(hidden).length;
    const sim = this.f.pool.recs.filter((r) => this.keep(r) && !(hidden && hidden(r)) && this.lv(r) === 1).length;
    // The selected journal has one disjoint index query per name/publisher pair.
    // Other sources (and the unfiltered index sorted different ways) overlap.
    const indexed = each ? got.reduce((n, s) => n + (s.base === 'idx' ? s.total : 0), 0) : 0;
    // An external catalogue reports its unfiltered total. Count only papers we can actually show, or the local filtered
    // catalogue count. (국회도서관 counts magazine pieces among its articles: that count is no count of papers)
    const mixed = this.f.kind === 'ARTICLE' || this.f.kind === '';
    const trusted = this.f.strict || this.nk || (this.journalName && !this.j) ? got.filter((s) => s.base === 'idx') : got.filter((s) => !(mixed && s.base === 'nanet' && !s.opts.author));
    const exact = Math.max(0, here - sim, indexed, ...trusted.map((s) => s.total));
    const several = !this.j && new Set(got.filter((s) => s.total > 0 && this.pageable(s)).map((s) => s.base)).size > 1;
    const unread = (mixed || this.nk || this.f.strict) && got.some((s) => s.base === 'nanet' && s.more && this.pageable(s));
    const partial = !!this.j && this.srcs.some((s) => this.pageable(s) && !/:j:/.test(s.id) && s.more);
    return { n: exact + sim, exact, sim, more: several || unread || partial || got.some((s) => s.opts.sift && s.more) };
  }
  countLine(hidden) {
    const k = this.count(hidden);
    if (!k.n) return '';
    return [`${k.exact.toLocaleString()}편${k.more ? ' 이상' : ''}`, k.sim ? `비슷한 논문 ${k.sim.toLocaleString()}편` : ''].filter(Boolean).join(' · ');
  }
  state(base) { const l = this.srcs.filter((s) => s.base === base && this.says(s)); return l.find((s) => s.state === 'ok') || l.find((s) => s.state === 'busy') || l[0] || null; }
  hasCites() { return this.f.pool.recs.some((r) => r.c != null && this.keep(r)); }
  // the line above a group of rows (none above the first)
  label(g) {
    if (g >> 2) return '여기부터 비슷한 논문';
    if (g & 2) return '다른 저자의 글';
    return g & 1 ? '피인용 정보 없음' : '';
  }
}
// (o: { y0, y1, open } — the years, and only papers whose text is open: kciq.search's own words for them)
export function view(f, sort, journal, idxJournals, o = {}) {
  const key = sort + '\u0001' + facetKeys(journal).join('\n') + narrowKey(o);
  if (!f.views.has(key)) f.views.set(key, Object.assign(new View(f, sort, journal, idxJournals, o), { key }));
  return f.views.get(key);
}
// the journals of an answer, most papers first: [{ name, n }] (two at least, each with two papers or more) — counted over the
// papers given so far, and, for the journals of this device's index, over the index's whole answer (whichever is more) — of the
// view's narrowed answer (v: the one on screen)
export function journalsOf(f, hidden, v = f.cur, least = 2) {
  const out = [...journalCounts(f, hidden, v).values()].filter((e) => e.n >= least).sort((a, b) => b.n - a.n).map((e) => ({ name: [...e.names.entries()].sort((a, b) => b[1] - a[1])[0][0], n: e.n }));
  return out.length >= 2 ? out : [];
}
// … and each journal's count by its key, for the numbers on the row of journals to follow 더 보기 (their places stay)
export function journalCounts(f, hidden, v = f.cur) {
  const t = new Map();
  const note = (name, n) => {
    const k = facetKey(name); if (!k) return null;
    const e = t.get(k) || { n: 0, idx: 0, names: new Map() };
    e.names.set(name, (e.names.get(name) || 0) + n);
    t.set(k, e);
    return e;
  };
  for (const r of f.pool.recs) {
    if (((f.filter || f.scope) && !f.accepts(r)) || (v?.nk && !narrowed(v.o, r)) || !isPaper(r) || !r.journal || !r.exact || (hidden && hidden(r)) || (r.kind && r.kind !== 'ARTICLE')) continue;
    const e = note(facetName(r.journal,r.publisher), 1); if (e) e.n++;
  }
  for (const s of f.srcs.values()) if (s.base === 'idx' && s.jf && !s.opts.near && !/:j:/.test(s.id) && !rx(s) && (s.opts.nk || '') === (v?.nk || '')) {
    // Each index answer partitions papers by publisher. The filter groups them by
    // journal name, while a second sort returns the same partitions again.
    const totals = new Map();
    for (const [name, n] of s.jf) {
      const e = note(name, 0);
      if (e) totals.set(e, (totals.get(e) || 0) + n);
    }
    for (const [e, n] of totals) e.idx = Math.max(e.idx, n);
  }
  for (const e of t.values()) e.n = Math.max(e.n, e.idx);
  return t;
}

/* ---------- 국회입법조사처 보고서 (nars.js): a section under the papers, by the words of their titles — loaded only when
   asked, so the papers never wait for it (and a device whose offline copy lacks the file still finds papers) ----------
   narsSection(sec, q, ui): sec an empty <section> (it stays hidden when nothing is found); ui { upload(files), toast(msg),
   mine?(title), live?() }. */
export const narsSection = (sec, q, ui) => import('./nars.js').then((m) => m.mount(sec, q, ui), () => 0);

/* ---------- 8차: papers about a case (평석) ----------
   aboutCase(no, { shelf }) → Promise<rows[]>: the papers that name the case number (2003두1684, 2007헌마1001) — 국회도서관
   asked for the number, and the KCI index on this device read for it (its title and the start of its abstract, the number
   written as one word or spaced: '2003두1684', '2003 두 1684', '2003두 1684'). One record a paper, as the views give them
   (t, a, journal, y, m, v, i, fp, lp, kci, doi, url, srcs …), at most 20; shelf(rec) → true marks a paper on the shelf
   (onShelf), those first, then the newest. Never rejects: [] when nothing is found, offline, or a source refuses. */
const about = new Map();
const caseRe = (no) => { const m = /^(\d{2,4})([가-힣]{1,3})(\d{1,7})$/.exec(no); return m ? new RegExp(`(?:^|[^0-9])${m[1]}\\s*${m[2].split('').join('\\s*')}\\s*${m[3]}(?!\\d)`) : null; };
// Only a public docket number goes to the catalogues. Verify the digits
// again on the returned title/abstract to exclude neighbouring case numbers.
// (more: the numbers decided with it — asked of the KCI index kept here; no: the one most of the papers name)
export async function caseResults(no, { shelf = null, more = [] } = {}) {
  const number = String(no || '').normalize('NFKC').replace(/\s+/g, ''), res = [number, ...more].map((n) => [n, caseRe(n)]).filter((x) => x[1]), key = [number, ...more].join(' ');
  const names = (row, re) => re.test(row.t) || re.test(row.ab);
  if (!caseRe(number)) return {rows:[],failed:0,limited:true};
  if (!about.has(key)) {
    const p = (async () => {
      const sources = [...[ASK.idx, ASK.kci, ASK.nanet].map((fn) => [fn, number]), ...more.map((n) => [ASK.idx, n])];
      const opt = {kind:'ARTICLE', sort:'rel'};
      const replies = await Promise.allSettled(sources.map(async ([fn, asked]) => {
        let timer;
        const timeout = new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('catalogue timeout')),5000);});
        try { return await Promise.race([fn(asked,opt,1),timeout]); }
        finally { clearTimeout(timer); }
      }));
      const pool = new Pool();
      let seq=0, failed=0, limited=false;
      for (const reply of replies) {
        if (reply.status !== 'fulfilled') { failed++; continue; }
        const {rows,total} = reply.value;
        if (total > rows.length) limited=true;
        for (const row of rows) {
          if (res.some(([, re]) => names(row, re))) pool.add(row,seq++);
        }
      }
      return {rows:pool.recs.filter(x=>x.t && isPaper(x)), failed, limited};
    })();
    about.set(key, p);
    const drop = () => { if (about.get(key)===p) about.delete(key); };
    p.then(result=>{if (result.failed || !result.rows.length) drop();},drop);
    while (about.size>40) about.delete(about.keys().next().value);
  }
  const result=await about.get(key);
  const rows=result.rows.map(x=>({...x,onShelf:!!(shelf && safe(()=>shelf(x)))}))
    .sort((a,b)=>Number(b.onShelf)-Number(a.onShelf)||ym(b)-ym(a));
  const most = res.map(([n, re]) => [n, rows.filter((x) => names(x, re)).length]).reduce((a, b) => (b[1] > a[1] ? b : a));
  return {...result,no:most[1] ? most[0] : number,rows:rows.slice(0,20),limited:result.limited || rows.length>20};
}
export function aboutCase(no,opt) {
  return caseResults(no,opt).then(x=>x.rows,()=>[]);
}
const safe = (fn) => { try { return fn(); } catch (e) { return false; } };

/* ---------- 8차: a researcher's works, merged and grouped ----------
   researcherWorks(name, id, { page, shelf }) → { groups: [{ key, label, rows }], more, total } — 국회도서관's works by that
   person (its author search, newest first, the namesakes left out by id), with, on the first page, the KCI index's papers
   by that name and the shelf's own papers filed by it (shelf: [{ title, journal, publisher, year, month, issue, id }]),
   each paper once; in three groups: 학술논문 (a journal's papers), 학위논문, 단행본·기타 (books, reports): a
   magazine's piece is left out. Throws as papers.search does (busy, unavailable) when the library cannot be asked. */
export async function researcherWorks(name, id = '', { page = 1, shelf = [], evidence = new Map() } = {}) {
  const [r] = await Promise.all([papers.search(name, { kind: '', page, sort: 'new', by: 'author' }), journalsKnown()]);
  // Namesakes can publish identically titled papers. Keep the complete title and
  // author order, including non-Latin scripts that a search token would discard.
  const exact = (s) => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ');
  const person = (s) => naming.hangulize(exact(s).replace(/\(.*$/, '')).replace(/\s/g, '').toLowerCase();
  const who = person(name);
  const pool = new Pool((a, b, ambiguous) => (!a.journal || !b.journal || exact(a.journal) === exact(b.journal)) && same(a, b, ambiguous));
  const key = (p) => p.kind === 'ARTICLE' && exact(p.t).length >= 4 && exact(p.journal) && /^\d{4}$/.test(p.y) && p.a.length
    ? JSON.stringify([exact(p.t), exact(p.journal), String(p.y), ...p.a.map(exact)]) : '';
  let seq = 0;
  for (const x of r.rows) {
    if (!(x.authors || []).includes(name)) continue;
    const p = fromNanet(x), aid = x.ids?.[name], k = id && key(p);
    if (k) {
      if (!evidence.has(k)) evidence.set(k, []);
      evidence.get(k).push({ aid, publisher: exact(p.publisher) });
    }
    if (!id || !aid || aid === id) pool.add(p, seq++);
  }
  // A later library page may identify an index-only result shown earlier.
  // Never suppress an unassigned, ambiguous or locally filed work.
  const isNamesake = (row) => {
    const p = row.parts ? (row.srcs.size === 1 && row.parts.idx) : row;
    if (!p || p.src !== 'idx' || !evidence.size) return false;
    const hits = evidence.get(key(p));
    if (!hits) return false;
    const publisher = exact(p.publisher);
    const matches = hits.filter(x => !publisher || !x.publisher || publisher === x.publisher);
    return matches.length > 0 && matches.every(x => x.aid && x.aid !== id);
  };
  if (page === 1) {
    const k = await kciq.search(name, { size: 40, sort: 'new', papers: true }).catch(() => null);
    for (const x of (k && k.rows) || []) {
      if (!who || !(x.a || []).some(a => person(a) === who)) continue;
      const p = fromIdx(x);
      if (!isNamesake(p)) pool.add(p, seq++);
    }
    for (const f of shelf || []) {
      if (!f || !f.title) continue;
      const iss = /제\s*(\d+)\s*[권집](?:\s*제\s*(\d+)\s*호)?|제\s*(\d+)\s*호/.exec(f.issue || '') || [];
      pool.add({ src: 'shelf', t: tidyTitle(f.title), a: [name], journal: f.journal || '', publisher: f.publisher || '', y: String(f.year || ''), m: String(f.month || ''),
        v: iss[1] || '', i: iss[2] || iss[3] || '', kind: 'ARTICLE', shelfId: f.id || '' }, seq++);
    }
  }
  const kindOf = (x) => (x.kind === 'THESIS' ? 'thesis' : x.kind && x.kind !== 'ARTICLE' ? 'other' : x.journal ? 'article' : 'other');
  const all = pool.recs.filter((x) => x.t && isPaper(x)).sort((a, b) => ym(b) - ym(a) || a.pos - b.pos);
  const groups = [['article', '학술논문'], ['thesis', '학위논문'], ['other', '단행본·기타']].map(([key, label]) => ({ key, label, rows: all.filter((x) => kindOf(x) === key) })).filter((g) => g.rows.length);
  return { groups, isNamesake, more: r.rows.length > 0 && page * SIZE.nanet < r.total, total: r.total };
}

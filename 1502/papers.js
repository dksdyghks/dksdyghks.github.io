// 책장 — 논문 찾기: 국회도서관 국가학술정보 클라우드 (학술논문·학위논문·단행본), asked through the shelf's server, which
// holds the key. A search gives each paper's title, authors, journal, publisher and year; a paper's details add its abstract,
// contents, identifiers and the 국회전자도서관 page where its full text is read.
import * as api from './api.js';
import * as naming from './naming.js';

export const KINDS = [['ARTICLE', '학술논문'], ['THESIS', '학위논문'], ['BOOK', '단행본'], ['', '모든 자료']];
// the libraries' text: tags off, entities read (&#x2802; is how one of them writes the middle dot of 554·566)
const entities = (s) => String(s == null ? '' : s).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\u2802/g, '·');
export const clean = (s) => entities(String(s == null ? '' : s).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const block = (s) => entities(String(s == null ? '' : s).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
export const norm = (s) => naming.hangulize(clean(s)).replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase();
// the title without its subtitle (― … ―, : …; a sign inside brackets begins none), as the shelf names its papers
export function mainTitle(t) {
  t = clean(t);
  for (const sign of [/\s+[-―—–]\s*(?=\S)/g, /:\s*(?=\S)/g, /\s+=\s+(?=\S)/g]) {
    const m = [...t.matchAll(sign)].find((m) => m.index >= 8 && !naming.inside(t.slice(0, m.index)));
    if (m) return t.slice(0, m.index).trim();
  }
  return t;
}
// a title in two, for showing only (a citation keeps it as it is written): what it is called, its own subtitle — '… -부제-',
// '…― 부제', '… : 부제' — and the sign between them. A dash inside a word (Off-Label, EU-ETS, 한-미) or inside brackets is no
// such sign, nor is one that only closes the title
const DASHES = '-‐‑–—―−－─';
export function titleParts(title) {
  const t = String(title || '').replace(/\s+/g, ' ').trim(), tail = new RegExp(`\\s*[${DASHES}]+$`).exec(t);
  const core = tail && tail.index >= 4 ? t.slice(0, tail.index) : t, close = core === t ? '' : t[t.length - 1];
  let best = null;
  for (const m of core.matchAll(new RegExp(`[${DASHES}]+`, 'g'))) {
    const a = m.index, b = a + m[0].length, main = core.slice(0, a).trim(), sub = core.slice(b).trim();
    if (main.length < 4 || sub.length < 3 || naming.inside(core.slice(0, a))) continue;
    const word = /[A-Za-z0-9]$/.test(core.slice(0, a)) && /^[A-Za-z0-9]/.test(core.slice(b)) || /(?:^|\s)[가-힣]$/.test(core.slice(0, a)) && /^[가-힣]/.test(core.slice(b));
    const score = word ? 0 : core[a - 1] === ' ' ? 3 : close && core[b] === ' ' ? 2 : close && m[0].includes(close) ? 1 : 0;
    if (score > (best ? best.score : 0)) best = { score, main: main.replace(/\s*[:：]$/, ''), sub: sub.replace(new RegExp(`^[${DASHES}\\s]+`), ''), sign: '—' };
  }
  if (best && best.sub.length >= 3) return { main: best.main, sub: best.sub, sign: best.sign };
  for (const m of core.matchAll(/\s*[:：]\s+|\s+[:：]\s*/g)) {
    const main = core.slice(0, m.index).trim(), sub = core.slice(m.index + m[0].length).trim();
    if (main.length >= 4 && sub.length >= 3 && !naming.inside(core.slice(0, m.index)) && !(/\d$/.test(main) && /^\d/.test(sub))) return { main, sub, sign: ':' };
  }
  return { main: core, sub: '', sign: '' };
}
// a title as the lists write it: 국회도서관's catalogue marks (' :부제', ' =부제') as KCI's ' - 부제 -', and quotation marks a
// database doubled (''관습헌법'', ''''관습헌법'''') as one pair — so a paper's sheet, its row and its citation read the same.
// (' = ' before a title in another script, English, is that title in the other tongue, and stays.)
export function tidyTitle(t) {
  const s = naming.plainTitle(t).replace(/\s+/g, ' ').trim().replace(/'{2,}([^']{1,80}?)'{2,}/g, '‘$1’').replace(/'{2,}/g, "'");
  for (const m of s.matchAll(/\s+[:=]\s*/g)) {
    const main = s.slice(0, m.index), sub = s.slice(m.index + m[0].length);
    if (!/[가-힣]/.test(main) || naming.inside(main)) continue;
    return /[가-힣]/.test(sub) && !/^[-―—–]/.test(sub) ? `${main} - ${sub.replace(/\s*[-―—–]\s*$/, '')} -` : s;
  }
  return s;
}
// subjects in Korean first, those in other tongues after them (each kind in the order the source gave): a pair of the
// same idea in two tongues is then read once in each line, not alternately
export const koFirst = (list) => { const ko = [], other = []; for (const k of list || []) (/[가-힣]/.test(k) ? ko : other).push(k); return [...ko, ...other]; };
const hanjaShare = (s) => { const h = (s.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g) || []).length, k = (s.match(/[가-힣]/g) || []).length; return h + k ? h / (h + k) : 0; };
const person = (s) => naming.personName(s) || clean(s);
const ym = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length >= 6 ? `${d.slice(0, 4)}. ${+d.slice(4, 6)}.` : d.slice(0, 4); };
const kindName = (k) => (KINDS.find(([x]) => x === k) || [null, ''])[1];
// the 국회전자도서관 page of a record (where its full text is read, on the library's terms)
const dlPage = (control) => (/^[A-Z]{2,6}\d{6,}$/.test(control) ? `https://dl.nanet.go.kr/SearchDetailView.do?cn=${control}` : '');
const web = (u) => (/^https?:\/\/[^\s"'<>]+$/.test(String(u || '')) ? String(u).replace(/^http:\/\/dl\.nanet\.go\.kr\//, 'https://dl.nanet.go.kr/') : '');

// ('法學硏究 : 釜山大學校 法學硏究所', '법조-최신판례분석': the journal with who prints it, or with the name of its case notes)
const journalOf = (t) => naming.hangulize(clean(t)).replace(/\s+:\s.*(?:대학교|학회|협회|연구[소원])$|(?<=^법조)-최신판례분석$/, '');
function shape(x) {
  const title = tidyTitle(catalogueTitle(x.title)), control = clean(x.controlNum);
  return {
    id: clean(x.lodID), kind: clean(x.divFlag), kindName: kindName(clean(x.divFlag)),
    title, reading: hanjaShare(title) >= 0.3 ? naming.hangulize(title) : '',   // a title in hanja, also in Hangul
    year: String(x.pubYear || '').slice(0, 4),
    authors: [...new Set((x.authorList || []).map((a) => person(a && a.name)).filter(Boolean))],
    ids: Object.fromEntries((x.authorList || []).filter((a) => a && a.lodAuthorID).map((a) => [person(a.name), String(a.lodAuthorID)])),
    journal: journalOf(x.journal && x.journal.title),
    publisher: naming.hangulize(clean(x.publisher)),
    keywords: koFirst([...new Set((x.keywordList || []).map((k) => clean(k && k.name)).filter(Boolean))]),
    page: web(x.url) || dlPage(control),
  };
}

// 국회도서관 asked through the server; an answer that is an error (its daily allowance used up: "트랙픽 양이 초과 되었습니다")
// is thrown, never taken for "nothing found" — and never kept
export async function ask(op, params) {
  const d = await api.nanet(op, params);
  const r = d && Array.isArray(d.result) ? d.result.find((x) => x && x.error) : null;
  const e = r && (Array.isArray(r.error) ? r.error[0] : r.error);
  // (code 201, "요청에 대한 정상 처리이지만, 결과값이 없습니다", is how it says it found nothing: an answer, not a failure)
  if (e && !(String(e.code) === '201' || /결과값이 없습니다/.test(String(e.message || '')))) throw Object.assign(new Error(String(e.message || 'nanet')), { code: /트랙픽|트래픽|초과|traffic|limit/i.test(String(e.message || '')) ? 'busy' : 'unavailable' });
  return d;
}
const asked = new Map();   // each question asked once while the app is open
export async function search(q, { kind = 'ARTICLE', page = 1, sort = '', by = '' } = {}) {
  const key = [q, kind, page, sort, by].join('\u0001');
  if (asked.has(key)) return asked.get(key);
  const params = { searchTerm: q, pageNo: String(page), printRowCnt: '20' };
  if (kind) params.searchRange = kind;
  if (sort === 'new') { params.searchSort = 'year'; params.sortType = 'desc'; }
  if (by === 'author') params.searchType = 'AUTHOR';
  const d = await ask('search', params);
  const r = ((d && d.result) || []).find((x) => x && Array.isArray(x.searchList)) || (d && d.result && d.result[0]) || {};
  const out = { total: Number(r.totalCount) || 0, rows: (r.searchList || []).map(shape).filter((x) => x.id && x.title) };
  asked.set(key, out);
  return out;
}

const seen = new Map();
export function anew() { asked.clear(); seen.clear(); people.clear(); named.clear(); }   // (새로고침)
export async function detail(row) {
  const key = row.id + ':' + row.kind;
  if (seen.has(key)) return seen.get(key);
  const d = await ask('view', { lodID: row.id, divFlag: row.kind });
  const v = d && d.result && d.result[0] && d.result[0].searchView;
  if (!v) return null;
  const out = {
    ...row,
    title: tidyTitle(catalogueTitle(v.title)) || row.title,
    authors: (v.author || []).map(person).filter(Boolean).length ? [...new Set((v.author || []).map(person).filter(Boolean))] : row.authors,
    journal: journalOf(v.journalName) || row.journal,
    publisher: naming.hangulize(clean(v.orgName)) || row.publisher,
    when: ym(v.pubYear || v.confermentYear) || row.year,
    uci: clean(v.uci), doi: clean(v.doi),
    keywords: koFirst([...new Set([...(v.keyword || []).map(clean), ...row.keywords].filter(Boolean))]),
    abstract: block(v.abst), toc: block(v.toc),
    degree: clean(v.degreeType).replace(/^학위논문\((.+)\)$/, '$1'), major: clean(v.major), advisor: person(v.advisor), school: clean(v.graduateSchool),
    isbn: clean(v.isbn || v.ISBN),
    page: web(v.docUrl) || row.page,
  };
  seen.set(key, out);
  return out;
}

function catalogueTitle(title) {
  // Keep bracketed Korean book titles and court identifiers, not the library's word for the kind of piece at the end ('<논평>').
  return clean(String(title || '').replace(/\s*<(?:논평|판례|판례평석|평석|특집|토론|서평|인터뷰|대담|좌담|시론|기고|번역|자료)>\s*$/, '').replace(/<([가-힣0-9][^<>]*)>/g, '$1'));
}

// Only the public catalogue title goes into this manual search. Keep the
// subtitle (often the case number), but don't require a translated parallel
// title or an exact author spelling as additional terms.
function scholarTitle(title) {
  // A quoted phrase next to an English word must not fuse into it.
  const text = catalogueTitle(title).replace(/([A-Za-z])["“”]+(?=[A-Za-z])/g, '$1 ').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
  const parallel = /^([^=＝]*[가-힣][^=＝]*)\s+[=＝]\s*([A-Za-z][A-Za-z.]*\s+[A-Za-z][^가-힣=＝]*)$/.exec(text);
  const original = parallel ? parallel[1].trim() : text;
  const pair = /^(.+?)(?:\s+[-―—–]|\s*[－―—]|\s*[:：]\s+)\s*(.+?)\s*[-―—–－]?$/.exec(original);
  return (pair ? [pair[1], pair[2]] : [original]).filter(Boolean).map(s => '"' + s + '"').join(' ');
}

// Catalogue DOI fields can be labels or resolver URLs. Unlike a footnote,
// terminal punctuation in a bare field can be part of the registered name.
export function catalogueName(value) {
  let id = String(value || '').trim();
  if (!id || id.length > 1024) return '';
  for (let i = 0; i < 3; i++) {
    id = id.replace(/^doi(?:\s*[:：]\s*|\s+)/i, '');
    const end = ({'(':')','[':']','<':'>','【':'】'})[id[0]];
    if (!end) break;
    const wrap = id.replace(/[.,;。，]+$/, '');
    if (!wrap.endsWith(end)) return '';
    id = wrap.slice(1, -1).trim();
  }
  const url = /^(?:https?:\/\/)?(?:dx\.)?doi\.org\/([^?#]*)/i.exec(id);
  // A second citation after a resolver query or fragment is still part of the paste.
  if (url && /\s|[;,，、；](?:https?:\/\/|(?:dx\.)?doi\.org\/|doi[:：]|10\.\d{4,9}(?:\/|%2f)|ART\d{9}\b)/i.test(id.slice(url[0].length))) return '';
  if (!url && /[?#]/.test(id)) return '';
  // Preserve existing escapes when a catalogue supplies just the URL path.
  if (url || /%[0-9a-f]{2}/i.test(id)) {
    try { id = decodeURIComponent(url ? url[1] : id); } catch { return ''; }
  }
  if (!/^10\.\d{4,9}\/[^\s\\\x00-\x1f\x7f]+$/.test(id) || /[\uD800-\uDFFF]/u.test(id) ||
      /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)|[;,，、；](?:doi[:：]|(?:dx\.)?doi\.org\/)?10\.\d{4,9}\/|https?:\/\//i.test(id)) return '';
  return id;
}
export function catalogueDoi(value) {
  const id = catalogueName(value);
  return id ? 'https://doi.org/' + id.split('/').map(encodeURIComponent).join('/') : '';
}
// Keep literal query, fragment and escape characters distinct from URL syntax
// when an identifier goes back through a catalogue or into a citation.
function citationId(value) {
  return catalogueName(value).replace(/[%?#]/g, encodeURIComponent);
}

// the same paper looked up elsewhere (each opens in a new tab)
export function elsewhere(p) {
  const t = mainTitle(p.title), query = scholarTitle(p.title), doi = catalogueDoi(p.doi);
  return [
    p.page && ['국회전자도서관', p.page],
    doi && ['DOI', doi],
    query && ['구글 학술검색', 'https://scholar.google.com/scholar?hl=ko&q=' + encodeURIComponent(query)],
    ['RISS', 'https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&query=' + encodeURIComponent(t)],
  ].filter(Boolean);
}

export const doiKey = value => catalogueName(value).toLowerCase();
// One journal can be named in Korean by one provider and English by another.
export function journalConflict(a, b) {
  if (!a || !b || a === b) return false;
  const x = norm(a), y = norm(b);
  if (!x || !y || x === y) return false;
  return /[가-힣]/.test(x) === /[가-힣]/.test(y);
}
// a journal's volume, as the journal itself numbers it: 집 (공법연구 제50집 제3호), 권 (헌법학연구 제30권 제1호), or an issue
// alone (행정법연구 제68호) — from naming.js's table, one for the shelf and the citations; 권 when nothing says otherwise
export const volWord = (journal, till) => naming.issueUnit(journal, till) || '권';
// 제50집 제3호 · 제30권 제1호 · 제68호 — x: { journal, v, i, y } (a journal numbered by issue alone: its one number, which KCI may give
// twice, or with the part of an issue in parts: 저스티스 제206-1호 is 206 and 1 there)
export function issueText(x) {
  const v = String((x && x.v) || '').trim(), i = naming.issueNo(x && x.journal, v, String((x && x.i) || '').trim()), w = volWord(x && x.journal, (!i || x.y < 2002) && x && x.y);
  if (w === '호' || (v === i && +v > 12)) { const n = i && +v > +i ? v + '-' + i : i || v; return n ? `제${n}호` : ''; }
  // (a number alone, and one no volume reaches — 715: a journal numbered by issue, which KCI keeps as its volume)
  if (v && !i && !naming.issueUnit(x && x.journal) && /^\d+$/.test(v) && +v >= 150) return `제${v}호`;
  return v && i ? `제${v}${w} 제${i}호` : i ? `제${i}호` : v ? `제${v}${w}` : '';
}
// a footnote citation as Korean law journals write it: 저자, "제목", 『학술지』 제N권(집) 제N호, 발행기관, 연도, 쪽면.
// citeOf → { text, partial, lack }: partial when no volume or issue is known (the sheet says 권호 미상 · 확인 후 쓰세요), lack: what
// a copy of it says it is without; cite → the text alone (as before)
// (a title set inside "…" keeps no double quotation marks of its own: "‘공표’의 의미", never ""공표"의 의미")
export const innerQuotes = (t) => String(t).replace(/[“"]([^“”"]*)[”"]/g, '‘$1’');
// ('저자·권호 없음'; '' when nothing is missing)
export const lacking = (parts) => { const l = Object.keys(parts).filter((k) => !parts[k]); return l.length ? l.join('·') + ' 없음' : ''; };
export function citeOf(p, so) {
  const who = p.authors.length > 3 ? p.authors[0] + ' 외' : p.authors.join('·');
  let t = tidyTitle(p.title);
  if ([...t.matchAll(/\s[-―—–]\s/g)].some((m) => !naming.inside(t.slice(0, m.index))) && !/[-―—–]$/.test(t)) t += ' -';
  const q = innerQuotes(t);
  // (an author, a publisher or a year not known leaves no empty ', ,' or ', .' behind)
  const line = (parts) => parts.filter(Boolean).join(', ') + '.';
  // (a thesis is cited as a paper is — its title in quotation marks; 『 』 is a book's)
  if (p.kind === 'THESIS') return { text: line([who, `"${q}"`, [p.school || p.publisher, p.degree ? p.degree + '학위논문' : '학위논문'].filter(Boolean).join(' '), p.year]), partial: false };
  if (p.kind === 'BOOK') return { text: line([who, `『${t}』`, p.publisher, p.year]), partial: false };
  const iss = so ? issueText({ journal: p.journal, v: so.volume, i: so.issue, y: p.year }) : '';
  return { text: line([who, `"${q}"`, p.journal ? `『${p.journal}』${iss ? ' ' + iss : ''}` : '', naming.publisherOf(p.journal, p.publisher), p.year, so && so.pages ? `${so.pages}면` : '']), partial: !iss, lack: lacking({ 저자: who, 학술지: p.journal, 권호: iss, 연도: p.year, 면수: so && so.pages }) };
}
export const cite = (p, so) => citeOf(p, so).text;
// the volume and issue for a paper's sheet, as its citation writes them ('제50집 제3호'), and its pages in the same unit ('153-187면')
export const sheetIssue = (p, so) => (so ? issueText({ journal: p.journal, v: so.volume, i: so.issue, y: p.year }) : '');
export const sheetPages = (so) => (so && so.pages ? `${so.pages}면` : '');

// a researcher, as 국회도서관 knows them: who and where (소속, 직위), how much they wrote each year, the researchers working on the
// same things, the journals they publish in and their subjects. id: the library's own id (else the name is looked up).
// Namesakes (others) come in the order most likely to be the one meant: ctx.aff — the affiliation the paper it was opened
// from gives its author — first; then the one whose works (the library's author search, the same page the researcher's
// list reads first) are law papers, in the journals ctx.journals names or in law journals; a university's or a court's
// before a hospital's or a firm's. Each says, beside where they are, the journal they write in most (hint, label)
const people = new Map();
const firstList = (d, k) => { const r = d && d.result; const x = Array.isArray(r) ? r.find((y) => y && y[k]) : null; return (x && x[k]) || []; };
const LAW_J = /법|헌법|공법|행정|판례|입법|선거|정당|정치|사법|법조|저스티스|인권/;
// (a school's own name: '한양대학교 법학전문대학원', '한양대 법대' and '한양대학교' all '한양' — and two such names the same
// school only when they are equal, or the shorter has three letters or more: '서울' is not '서울시립')
const affKey = (s) => {
  let t = String(s || '').replace(/\(.*?\)/g, '').trim();
  for (let k = 0; k < 3; k++) { const u = t.replace(/\s*(?:법학전문대학원|대학원|법과대학|법대|법학과|법학부|대학교|대학)\s*$/, ''); if (u === t) break; t = u; }
  t = norm(t);
  return t.length >= 3 && t.endsWith('대') ? t.slice(0, -1) : t;
};
const sameAff = (a, b) => !!(a && b && (a === b || (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a)))));
const profiles = (d) => (((d && d.result) || []).flat()).filter(Boolean).map((x) => ({ id: clean(x.lodID), name: person(x.name_ko) || clean(x.name_ko), nameEn: clean(x.name_en), org: clean(x.orgName_ko), position: clean(x.position) }));
const named = new Map();   // the people it knows by a name, each name asked once while the app is open
const byName = (name) => { if (!named.has(name)) named.set(name, ask('author', { name_ko: name, size: '20' }).then(profiles).catch((e) => { named.delete(name); throw e; })); return named.get(name); };
export const namesakes = async (name) => (await byName(name)).filter((x) => x.name === name).length > 1;
export async function researcher(name, id, ctx = {}) {
  const key = (id || '') + ':' + name + ':' + (ctx.aff || '') + ':' + (ctx.journals || []).join('|');
  if (people.has(key)) return people.get(key);
  let prof = null;
  const profs = await (id ? ask('author', { lodID: id }).then(profiles) : byName(name)).catch((e) => { if (e && e.code === 'busy') throw e; return []; });
  if (id) prof = profs.find((x) => x.id === id) || profs[0] || null;
  else if (profs.length === 1) prof = profs[0];
  let others = id || prof ? [] : profs.filter((x) => x.name === name);
  if (others.length > 1) others = (await rankNamesakes(name, others, ctx)).slice(0, 12);
  const out = { name, id: id || (prof && prof.id) || '', prof, others, years: [], people: [], journals: [], keywords: [] };
  if (out.id) {
    const q = { searchTerm: name, searchType: 'AUTHOR', searchID: out.id };
    const [tr, ra, rj, rk] = await Promise.all(['trend', 'relAuthor', 'relJournal', 'relKeyword'].map((op) => ask(op, q).catch(() => null)));
    out.years = firstList(tr, 'trendList').map((y) => ({ year: Number(y.year), count: Number(y.count) || 0 })).filter((y) => y.year > 1900).sort((a, b) => a.year - b.year);
    out.people = firstList(ra, 'authorList').map((a) => ({ id: clean(a.lodAuthorID), name: person(a.name) || clean(a.name) })).filter((a) => a.name && a.name !== name).slice(0, 16);
    out.journals = firstList(rj, 'journalList').map((j) => naming.hangulize(clean(j.name))).filter(Boolean).slice(0, 12);
    out.keywords = firstList(rk, 'keywordList').map((k) => clean(k.name)).filter(Boolean).slice(0, 20);
  }
  people.set(key, out);
  return out;
}
async function rankNamesakes(name, others, ctx) {
  const r = await search(name, { kind: '', page: 1, sort: 'new', by: 'author' }).catch(() => null);   // (cached: the list asks it too)
  const by = new Map();
  for (const x of (r && r.rows) || []) {
    const aid = x.ids && x.ids[name]; if (!aid) continue;
    const e = by.get(aid) || { n: 0, law: 0, js: new Map() };
    e.n++;
    if (x.kind === 'ARTICLE' && LAW_J.test(x.journal + ' ' + x.publisher)) e.law++;
    if (x.journal) e.js.set(x.journal, (e.js.get(x.journal) || 0) + 1);
    by.set(aid, e);
  }
  const want = new Set((ctx.journals || []).map(norm).filter(Boolean)), aff = affKey(ctx.aff);
  const score = (o) => {
    const e = by.get(o.id), ok = affKey(o.org);
    let v = 0;
    if (sameAff(aff, ok)) v += 100;
    if (e) { v += 4 * e.law + 0.5 * e.n; for (const j of e.js.keys()) if (want.has(norm(j))) v += 20; }
    if (/대학|대학교|법원|헌법재판소|국회|연구원|연구소|법제처/.test(o.org)) v += 2;
    if (/교수|연구|판사|변호사|조사관/.test(o.position || '')) v += 1;
    if (/병원|의원|사무소|회사|주식회사|건축|센터$/.test(o.org) && !(e && e.law)) v -= 3;
    return v;
  };
  return others.map((o, k) => {
    const e = by.get(o.id), top = e ? [...e.js.entries()].sort((a, b) => b[1] - a[1])[0] : null;
    const hint = top ? top[0] : '';
    return { ...o, hint, label: [o.org, hint].filter(Boolean).join(' · '), score: score(o), k };
  }).sort((a, b) => b.score - a.score || a.k - b.k).map(({ score, k, ...o }) => o);
}

// Crossref (the DOI registry, where many Korean journals deposit their papers): the same paper — its Korean title (Crossref
// keeps it as the 'original-title') and its year agreeing — for its volume, issue, pages and DOI. null when not there.
const crSeen = new Map();
const crYear = (it) => Number((((it.issued || it.published || {})['date-parts'] || [[0]])[0] || [0])[0]) || 0;
// a DOI printed on a paper (its own, at the head of its first page): the journal, volume, issue and month Crossref keeps for it
const doiSeen = new Map();
export async function crossrefDoi(doi) {
  const d = String(doi || '').trim();
  if (!/^10\.\d{4,9}\/\S+$/.test(d)) return null;
  if (doiSeen.has(d)) return doiSeen.get(d);
  const r = await fetch('https://api.crossref.org/works/' + encodeURIComponent(d), { signal: AbortSignal.timeout(12000) });
  if (r.status === 404) { doiSeen.set(d, null); return null; }
  if (!r.ok) throw Object.assign(new Error('crossref'), { code: r.status === 429 ? 'busy' : 'unavailable' });
  const m = (await r.json()).message || {};
  const dp = ((m['published-print'] || m['published'] || m.issued || {})['date-parts'] || [[]])[0] || [];
  // (its title in both forms, its publisher and its authors too: a record counts as this paper's only when its title and an
  // author are the page's — biblio.confirm)
  const out = { journal: clean((m['container-title'] || [])[0]), volume: clean(m.volume), issue: clean(m.issue), year: dp[0] ? String(dp[0]) : '', month: dp[1] ? String(dp[1]).padStart(2, '0') : '', title: clean((m.title || [])[0]),
    originalTitle: clean((m['original-title'] || [])[0]), publisher: clean(m.publisher), authors: (m.author || []).slice(0, 20).map((a) => ({ given: clean(a.given), family: clean(a.family), name: clean(a.name) })) };
  doiSeen.set(d, out);
  return out;
}
export async function crossref(p) {
  const want = norm(mainTitle(p.title));
  const doi = doiKey(p.doi);
  if (clean(p.doi) && !doi) return null;
  const key = want + '|' + p.year;
  if (!want) return null;
  // Cache the title search, not its first result. Symposium responses can
  // have identical titles and years but different authors, DOIs and pages.
  let rows = crSeen.get(key);
  if (!rows) {
    const q = new URLSearchParams({ 'query.bibliographic': mainTitle(p.title).slice(0, 120), rows: '8', select: 'DOI,title,original-title,author,container-title,volume,issue,page,issued,published' });
    const r = await fetch('https://api.crossref.org/works?' + q, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw Object.assign(new Error('crossref'), { code: r.status === 429 ? 'busy' : 'unavailable' });
    const d = await r.json();
    rows = ((d && d.message && d.message.items) || []).filter((it) => [...(it['original-title'] || []), ...(it.title || [])].some((t) => norm(mainTitle(t)) === want)
      && (!Number(p.year) || !crYear(it) || Math.abs(crYear(it) - Number(p.year)) <= 1));
    crSeen.set(key, rows);
  }
  const who = norm(p.authors?.[0]);
  let matches = doi ? rows.filter(it => doiKey(it.DOI) === doi)
    : rows.filter(it => !journalConflict(p.journal, it['container-title']?.[0]));
  // A cached search for a main title can contain several parts of a series.
  if (!doi && norm(p.title) !== want) {
    matches = matches.filter(it => [...(it['original-title'] || []), ...(it.title || [])]
      .some(t => norm(mainTitle(t)) === want && (norm(t) === want || norm(t) === norm(p.title))));
  }
  if (!doi && who) {
    const names = it => (it.author || []).flatMap(a => [
      norm(a.name), norm((a.family || '') + (a.given || '')), norm((a.given || '') + (a.family || ''))
    ]);
    const same = matches.filter(it => names(it).includes(who));
    if (same.length) matches = same;
    else if (/^[가-힣]+$/.test(who) && matches.length === 1 && names(matches[0]).some(n => /^[가-힣]+$/.test(n))) return null;
  }
  if (matches.length !== 1) return null;
  const hit = matches[0];
  // a journal numbered once (인권과 정의 제513호) is deposited as a volume alone: that number is its issue
  const v = clean(hit && hit.volume), n = clean(hit && hit.issue);
  const dp = hit ? (((hit.issued || hit.published || {})['date-parts'] || [[]])[0] || []) : [];
  const date = dp[0] && dp[1] ? `${dp[0]}-${String(dp[1]).padStart(2, '0')}` : '';   // to the month, when it is told
  const out = hit ? { volume: n ? v : '', issue: n || v, pages: clean(hit.page).replace(/\s*[-–~]+\s*/, '-'), doi: citationId(clean(hit.DOI)), date } : null;
  return out;
}
// what the outside records add to a paper (Crossref: 권호·쪽·DOI)
export async function extra(p) {
  const c = await crossref(p).catch(() => null);
  return c ? { volume: c.volume || '', issue: c.issue || '', pages: c.pages || '', doi: c.doi || '', abstract: '', full: '', page: '' } : null;
}

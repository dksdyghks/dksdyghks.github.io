// 학술지 · 권호 · 학회 · 발간일 of a paper on the shelf: what its first page said, set right and filled in by the libraries'
// records of this very paper (its title, and its author's name).
//   국회도서관 (국가학술정보): the journal and its publisher, for a line whose first page gave none, or misread it (a word of
//     the title read as the journal); its names are often in hanja (法學論集), read here in Hangul
//   국립중앙도서관: the date to the month or the day
//   Crossref (a Korean journal's DOI): the volume and issue, and the date to the month
// What the paper itself prints stays: the libraries only fill what is missing (a journal read with something around it —
// ❙선거연구❙ 2026년, 뺷입법과 정책뺸 — is set right from itself, or, when nothing is left of it, filled in).
// Pure functions: the app asks the libraries and keeps the answer (app.js libraryInfo).
import * as naming from './naming.js?v=dc59c9b759';
import { normalize, cleanName } from './cite.js?v=dc59c9b759';

export const norm = (s) => naming.hangulize(String(s || '')).replace(/<[^>]+>/g, '').replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase();
export const mainTitle = (t) => { const m = /^(.{8,}?)\s+[-―—–]\s*\S.*$/.exec(t) || /^(.{8,}?)\s*:\s*\S.*$/.exec(t); return (m ? m[1] : String(t)).trim(); };
// the words a catalogue is asked with: an odd middle dot (5･18) keeps 국회도서관 from finding the title, written as its own
// (5·18); the brackets of a law's name (「개식용종식법」) are part of what it finds, and stay
export const searchTerm = (title) => mainTitle(title).replace(/[･・ㆍ‧∙]/g, '·').replace(/\s+/g, ' ').trim().slice(0, 80);
const tidy = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// a journal's name as a citation writes it: in Hangul, without what was read around it (、 민주법학 ┃)
export const journalName = (s) => naming.hangulize(tidy(s)).replace(/^[\s、,.·:;'"‘’“”「」『』<>《》\-–—_=]+|[\s┃│|ㅣ,.·:;\-–—_=]+$/g, '').trim();
// a publisher or society as the libraries write it (梨花女子大學校 法學硏究所, 서울 : 한국헌법학회, 20100330)
export function societyName(s) {
  let t = naming.hangulize(tidy(s)).replace(/\d{6,8}/g, ' ').replace(/(^|\D)(?:19|20)\d{2}(?!\d)/g, '$1 ');
  const at = t.indexOf(':');
  if (at >= 0) {   // "place : publisher": a short place name before the colon goes
    const before = t.slice(0, at).trim(), after = t.slice(at + 1).trim();
    t = !before || (/^[가-힣]{2,3}(?:시|군|도)?$/.test(before) && !/학회|대학|연구|원|사$|회$/.test(before)) ? after : before + ' ' + after;
  }
  t = t.replace(/^(?:서울|파주|고양|성남|과천|세종|대전|부산|대구|광주|인천|울산|수원|춘천|청주|전주|제주)\s+(?=\S)/, '').replace(/\s+(?:서울|파주|고양|성남|과천|세종|대전|부산|대구|광주|인천|울산|수원|춘천|청주|전주|제주)$/, '').replace(/[\s,:;]+/g, ' ').trim();
  if (/^(?:법학)?연구(?:소|원)$|^법학연구$/.test(t)) return '';   // "법학연구소" alone: whose is not said
  return /[가-힣A-Za-z]{2,}/.test(t) ? t : '';
}
// a journal's name read with what is no part of it: a rule (❙선거연구❙), a year (… 2026년), the 『』 of HWP's fonts as other
// readers give them (뺷입법과 정책뺸, \u0002…\u0003), another control character or a font's private mark
// (and a label or a page number read with it: Source: Harvard Law Review, Author : Carl Q. Christol, 2494_ 인문사회21, ❚ 입법과 혁신)
export const junkName = (s) => /^\s*(?:Source|Author\(?s?\)?|Journal)\s*:|^\s*\d{2,5}\s*_/i.test(String(s || '')) || /[|\u2759\u275A\u2223\u2502\u2503\u0000-\u001F\u007F\uE000-\uF8FF\uBEB7\uBEB8]/.test(String(s || '')) || /(?:^|\D)(?:19|20)\d{2}(?!\d)/.test(String(s || ''));
// such a name as it was printed: what stands around it taken off (❙선거연구❙ 2026년 → 선거연구, ∣160∣ 입법학연구 → 입법학연구)
const unjunk = (s) => { const n = journalName(cleanName(normalize(naming.fixJournal(s), naming.hangulize)).name); return n.length >= 2 && !junkName(n) ? n : ''; };
const ymOf = (digits) => { const d = String(digits || '').replace(/\D/g, ''); return d.length >= 6 && +d.slice(4, 6) >= 1 && +d.slice(4, 6) <= 12 ? `${d.slice(0, 4)}-${d.slice(4, 6)}` : d.length >= 4 ? d.slice(0, 4) : ''; };
const sameName = (a, b) => { const x = naming.personName(a) || norm(a), y = naming.personName(b) || norm(b); return !!x && x === y; };
// a catalogue's author field (홍길동; 김철수, 안요환 최은석, Kim, Woong-kyu, 金大仁) names this person: one of its names as a
// whole, never a part of one (김대 is not in 김대인)
const authorHas = (field, who) => {
  const f = tidy(field); if (!f || !who) return false;
  if (f.split(/[\s;,，·・ㆍ/]+/).some((a) => a && sameName(a, who)) || sameName(f, who)) return true;
  const re = naming.romanName(who); return !!re && re.test(f);
};

// 국회도서관's records (search rows) of exactly this title by this author — none when the author is not known (a record of
// the same title alone may be another's paper)
export function nanetOf(rows, title, author) {
  const want = norm(mainTitle(title));
  if (!author || want.length < 6) return [];
  const same = (rows || []).filter((x) => norm(mainTitle(tidy(x.title).split(/\s=\s/)[0])) === want && compatibleParts(title, x.title));
  const mine = same.filter((x) => (x.authorList || []).some((a) => sameName(a && a.name, author)));
  return mine.map((x) => ({ journal: journalName(x.journal && x.journal.title), publisher: societyName(x.publisher), year: /^\d{4}/.test(String(x.pubYear || '')) ? String(x.pubYear).slice(0, 4) : '', kind: x.divFlag || '' }));
}
// 국립중앙도서관's article records of this title (the whole main title, not its start) by this author (in Hangul, or in Latin
// letters: Kim, Woong-kyu) — none when the author is not known
export function nlOf(rows, title, author) {
  const want = norm(mainTitle(title)), who = norm(author);
  if (!who || want.length < 6) return [];
  return (rows || []).filter((x) => /기사|논문/.test(x.typeName || '') && norm(mainTitle(tidy(x.titleInfo))) === want && compatibleParts(title, x.titleInfo) && authorHas(x.authorInfo, author))
    .map((x) => ({ date: ymOf(x.pubYearInfo), society: societyName(x.pubInfo), print: /오프라인/.test(x.menuName || '') }));
}

// what the first page said (cur), filled in by the libraries — never changed by them; why: what changed and on whose word.
// title: the paper's (a journal that is a word of it was misread, and gives way)
export function merge(cur0, { nanet = [], nl = [], cr = null, title = '' } = {}) {
  const cur = { journal: journalName(cur0 && cur0.journal), society: tidy(cur0 && cur0.society), issue: tidy(cur0 && cur0.issue), date: String((cur0 && cur0.date) || '') };
  const out = { ...cur }, why = [];
  if (junkName(cur0 && cur0.journal)) out.journal = unjunk(cur0.journal);   // ❙선거연구❙ 2026년: the name it holds
  else if (titleWord(cur.journal, title)) out.journal = '';
  // the journal: the library's record of this very paper (the one naming the same journal as the first page, when there is
  // one) fills a line without one; a journal the paper prints stays, the library's other name only noted
  const recs = nanet.filter((r) => r.journal);
  const agree = recs.find((r) => norm(r.journal) === norm(out.journal));
  const rec = agree || recs[0] || nanet[0] || null;
  if (rec && rec.journal && !agree) {
    if (!out.journal) {
      if (cur.journal) why.push(`학술지 ${cur.journal} → ${rec.journal} (국회도서관)`);
      out.journal = rec.journal;
      if (cur.journal && rec.publisher) out.society = rec.publisher;   // the first page's society went with the journal it misread
    } else why.push(`학술지: 국회도서관에는 ${rec.journal} (논문의 ${out.journal} 그대로)`);
  }
  if (!out.society) {   // (국회도서관's publisher only with its journal: the line's own, or the one it gave)
    const nlSoc = (nl.find((x) => x.print && x.society) || nl.find((x) => x.society) || {}).society;
    out.society = (rec && norm(rec.journal) === norm(out.journal) && rec.publisher) || nlSoc || '';
  }
  // the date: to the month, from a record whose year agrees with the paper's (its own date, or the library's year)
  const year = out.date.slice(0, 4) || (rec && rec.year) || '';
  const crDate = cr && cr.date ? cr.date : '';
  const precise = [...nl.map((x) => x.date), crDate].filter((d) => /^\d{4}-\d{2}$/.test(d) && (!year || d.startsWith(year)));
  if (!/^\d{4}-\d{2}/.test(out.date) && precise.length) { out.date = precise[0]; why.push(`발간일 ${cur.date || '없음'} → ${out.date}`); }
  else if (!out.date) {
    const y = year || (nl.find((x) => x.date) || {}).date || '';
    if (y) { out.date = y.slice(0, 7); why.push(`발간일 없음 → ${out.date}`); }
  }
  // the volume and issue a Crossref search by title gives (no author told, another paper of the same title may answer): never
  // written, only offered — in the journal's own unit, none when that is not known
  const suggest = {};
  if (out.journal && !out.issue && cr && (cr.volume || cr.issue) && (!out.date || !cr.date || cr.date.startsWith(out.date.slice(0, 4)))) {
    const u = naming.issueUnit(out.journal), latin = !/[가-힣]/.test(out.journal);
    const iss = latin ? naming.issueStyle(out.journal, [cr.volume && `제${cr.volume}권`, cr.issue && `제${cr.issue}호`].filter(Boolean).join(' '))
      : u === '호' ? (cr.issue ? `제${cr.issue}호` : '') : u ? [cr.volume && `제${cr.volume}${u}`, cr.issue && `제${cr.issue}호`].filter(Boolean).join(' ') : '';
    if (iss) suggest.issue = iss;
  }
  if (out.journal !== cur.journal && !why.some((w) => w.startsWith('학술지'))) why.push(`학술지 → ${out.journal}`);
  if (out.society !== cur.society) why.push(`학회 ${cur.society || '없음'} → ${out.society}`);
  return { info: out, why, suggest };
}
// a paper's line still wanting something the libraries may know, or looking misread: a stray mark around the journal or in
// it (a rule, a year, a control character: ❙선거연구❙ 2026년), or a journal that is a word of the paper's own title (이른바 「개식용종식법」에 관한 … read as the journal 개식용종식법)
export function wants(i, title = '') {
  if (!i) return true;
  if (!i.journal || !i.date || /^\d{4}$/.test(i.date) || !i.issue) return true;
  if (journalName(i.journal) !== String(i.journal).trim() || junkName(i.journal)) return true;
  return titleWord(i.journal, title);
}
const titleWord = (journal, title) => { const j = norm(journal); return j.length >= 3 && norm(title).includes(j); };
// a line read again from the paper (got) over the one kept (cur): a garbled or missing line gives way to the new reading as a
// whole; else the new reading adds to the line only where it is the same issue of the same journal (its 통권, its month, a
// date where there was none) — a month or an issue is never taken from a reading of another issue (민주법학 제29호, 2005 and a
// reading of 제30호, 2005-12: the line stays). What the line holds otherwise stays.
export function fillLine(cur, got) {
  if (!got) return cur;
  if (!cur || !cur.journal || junkName(cur.journal)) return got.journal ? { journal: got.journal, society: got.society || '', issue: got.issue || '', date: got.date || '' } : cur || got;
  const base = (x) => String(x || '').replace(/\s*\(통권[^)]*\)\s*$/, '').replace(/\s+/g, '');
  const sameJournal = norm(cur.journal) === norm(got.journal);
  const sameIssue = !!cur.issue && !!got.issue && base(got.issue) === base(cur.issue);
  const dateFits = !cur.date || String(got.date || '').startsWith(cur.date) || String(cur.date).startsWith(got.date || '\u0000');
  if (!sameJournal || !dateFits || (cur.issue && !sameIssue)) return cur;
  return {
    journal: cur.journal,
    society: cur.society || (sameJournal ? got.society || '' : ''),
    issue: cur.issue ? (sameIssue ? got.issue : cur.issue) : got.issue || '',
    date: String(got.date || '').length > String(cur.date || '').length ? got.date : cur.date,
  };
}

// ---------------------------------------------------------------- confirm: what is written, and what is only offered
// A new paper's name (저자_제목) and line (학술지 · 학회 · 권호 · 발간) are written only where two witnesses of different kinds
// bear a value out; a value one witness alone gives — one reading of the page, one catalogue record, the file's name — is
// offered as a suggestion (확인 필요), never written. Wrong is worse than empty.
//   read: naming.readFirstPages(…) (after naming.withFileName), or null (a page with no text)
//   ctx: { fileName: the file's own name as uploaded (f.orig); folder: the names of the folders it is in, joined;
//          texts: the paper's page texts the app keeps (all pages), beyond those read;
//          nanet: 국회도서관 search rows for its title; nl: 국립중앙도서관 rows; crDoi: Crossref's record of the DOI page 1 prints
//          ({ title, journal, volume, issue, year, month, authors: [{ given, family }], publisher }); own: research.json's own
//          works; kciJournals: kci-journals.json's list; kci: KCI's record of the paper a KCI download's file name numbers
//          (kci.record: { title, titleEn, journal, … }) with authorOk: { a name the page read: kci.authorIs's answer } }
//   → { authors, title, journal, society, issue, date: each { value, src: [kinds of witness], sure },
//       name: '저자_제목' or null (only both sure), line: { journal, society, issue, date } or null (only a sure journal, each
//       other part only when sure: '' else), suggest: { name, line } (what one witness gives, whole — never mixed with the
//       sure ones; null when nothing more is offered) }
// Kinds of witness: page (the paper's first page, under its title), cover (a database's or publisher's labelled cover: DBpia,
// KCI, JSTOR, ProQuest, T&F, earticle), head (the journal's own head or foot; a running head naming the author or the title),
// repeat (the same journal and issue printed again, on another page in another line), doi (the paper's own DOI bearing out
// the printed issue — never a value of its own), abstract (the Korean abstract's title and name), roman (the author's name in
// Latin letters, the same name), file, folder, nanet, nl, crossref, kci (a record of this very paper: its title and its author
// the page's; or KCI's record of the paper a KCI download is — KCI_FI…pdf — its title the page's, its journal and an author
// only where they are the page's, and against them all where its title is another), own (research.json: the work's title and
// author both in the paper's text), dict (a journal's society as a table knows it), position (a value read by its place on
// the page alone). A title of address (Lord Justice Sales) or a label (발표문, Recent Case) is never a sure author; a society
// is sure only with a sure journal; the issue's unit is the journal's own (naming.issueUnit) or as printed; a date is sure to
// the precision two witnesses share (a printed day alone gives none).
const F = (value, src = [], sure = false, against = []) => ({ value, src: [...new Set(src)], sure, against: [...new Set(against)].filter((k) => !src.includes(k)) });
const PRINTER = /^(?:박영사|법문사|관악사|피앤씨미디어|한국학술정보|경인문화사|세창출판사|진원사|삼영사|신영사|오래|도서출판\S*|\(주\)\S*|주식회사\S*)$/;
const mainOf = (t) => { const s = tidy(t).replace(/\s=\s.*$/, '').replace(/\s:\S.*$/, ''); return mainTitle(s); };
const tkey = (t) => norm(mainOf(t));
// Catalogue searches can omit a subtitle. A second *printed* subtitle,
// however, can identify another part of a series or a different decision.
// Compare before KCI's shortened variant can discard that distinction.
function compatibleParts(a, b) {
  const original = t => tidy(t).normalize('NFKC').replace(/\s=\s.*$/, '');
  const x = original(a), y = original(b);
  const fullX = norm(x), fullY = norm(y);
  if (fullX === fullY) return true;
  const reply = /[」』”’》〉"]\s*에\s*(?:대하여|대한\s*(?:토론|논평|의견)|관한\s*(?:토론|논평))\s*\.?$/;
  if (reply.test(x) !== reply.test(y)) return false;
  const key = norm(mainOf(x));
  return fullX === key || fullY === key || fullX === norm(mainOf(y));
}
// one title the same as another: the main titles alike, or one the other with more after it (a file name with its subtitle
// run on: 프랑스법상 … 협약제도 계획계약을 중심으로), or cut short at its last letters (협약제도에 대한 연)
function sameTitle(a, b, loose = false) {
  const x = tkey(a), y = tkey(b);
  if (x.length < 4 || y.length < 4) return false;
  if (x === y) return compatibleParts(a, b);
  if (!loose) return false;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  return s.length >= 8 && l.startsWith(s) && (s.length / l.length >= 0.8 || loose === 'file');
}
const jkey = (s) => norm(String(s || '').replace(/\([^)]*\)/g, '').replace(/^the\s+/i, '').replace(/&/g, 'and'));
const skey = (s) => norm(societyName(String(s || '').replace(/사단법인|\(사\)|（사）|재단법인/g, ' ')) || s);
// an issue → { vol, no, ser, en } (제13권 제2호 (통권 제26호), 통권 제198호, Vol. 45, No. 2, 제513호)
function issueParts(s0) {
  const s = String(s0 || '');
  const ser = (/통권\s*(?:제\s*)?(\d+)\s*호?/.exec(s) || [])[1] || '';
  const t = s.replace(/\(?\s*통권\s*(?:제\s*)?\d+\s*호?\s*\)?/g, ' ');
  const vol = (/제\s*(\d+)\s*[권집]|Vol\.?\s*(\d+)/i.exec(t) || []).slice(1).find(Boolean) || '';
  const unit = (/제\s*\d+\s*([권집])/.exec(t) || [])[1] || '';
  const no = (/(?<!\d)제\s*(\d+)\s*호|No\.?\s*(\d+)/i.exec(t) || []).slice(1).find(Boolean) || '';
  return { vol: vol && String(+vol), no: no && String(+no), ser: ser && String(+ser), unit, en: /Vol|No\./i.test(t) };
}
const dateOf = (d) => (d && d.y ? d.y + (d.m ? '-' + String(+d.m).padStart(2, '0') : '') : typeof d === 'string' ? d : '');
// how many kinds of witness: a value read by its place on the page is no second witness beside the printed head it was read
// from (the same lines)
const kinds = (src) => { const k = new Set(src); if (k.has('head')) k.delete('position'); return k.size; };
// the kinds that are a record of the paper, or the paper in another place — two of them for a sure author
const RECORD = new Set(['page', 'cover', 'abstract', 'head', 'file', 'nanet', 'nl', 'crossref', 'kci', 'own']);
// a file's name with a title of its own (8 letters or more) that is not the one read: not the same, neither a part of the
// other, and few of its letters' pairs shared (a typo, a word dropped or the spacing is the same title)
function otherTitle(a, b) {
  const x = norm(a), y = norm(b), xm = tkey(a), ym = tkey(b);
  if (y.length < 8 || x.length < 4) return false;
  if (x.includes(y) || y.includes(x) || xm.includes(ym) || ym.includes(xm) || x.includes(ym) || y.includes(xm)) return false;
  const pairs = (s) => { const m = new Map(); for (let i = 0; i + 1 < s.length; i++) m.set(s.slice(i, i + 2), (m.get(s.slice(i, i + 2)) || 0) + 1); return m; };
  const p = pairs(x), q = pairs(y); let both = 0; for (const [k, n] of p) both += Math.min(n, q.get(k) || 0);
  return (2 * both) / (x.length + y.length - 2) < 0.6;
}

// KCI's record (kci.record) is of this paper: its title the one read — the same main title as any catalogue's (sameTitle), its
// Korean or its English one; KCI runs a subtitle on after a dash with no space before it (… 위험책임론*- 우리나라와 …), cut there too
const kciCut = (t) => { const m = /^(.{8,}?)\s*\*?\s*[-―—–:]\s*\S.*$/.exec(String(t || '')); return m ? m[1] : ''; };
const kciTitles = (rec) => [rec.title, kciCut(rec.title), rec.titleEn, kciCut(rec.titleEn)].filter(Boolean);
export const kciSame = (title, rec) => !!title && !!rec && [rec.title, rec.titleEn].some(t =>
  t && (sameTitle(title, t) || (sameTitle(title, kciCut(t)) && compatibleParts(title, t))));

export function confirm(read, ctx = {}) {
  const r = read || {}, ev = r.ev || {};
  const texts = [...(ev.texts || []), ...(ctx.texts || [])].map((t) => String(t || ''));
  const allText = texts.join('\n'), flat = norm(allText);
  // the running heads after the paper's first page: each page's first and last two lines, as a head is set — short, and no
  // footnote (10) … 김대언, 앞의 글: a note citing a name carries its misreading as well); a foot only with its page number
  const note = /^\s*(?:\d{1,3}\s*\)|\(\d{1,3}\)|[*†‡⁎∗※])/;
  const folio = /^\s*[-–]?\s*\d{1,4}\s*[-–]?(?:\s|$)|\s\d{1,4}\s*[-–]?\s*$/;
  const heads = (ev.texts || []).slice((ev.page0 || 0) + 1).flatMap((t) => {
    const ls = String(t).split('\n').map((x) => x.trim()).filter(Boolean);
    return [...ls.slice(0, 2), ...ls.slice(-2).filter((l) => folio.test(l))].filter((l, i, all) => l.length <= 80 && !note.test(l) && all.indexOf(l) === i);
  });
  const file = naming.nameParts(ctx.fileName || '');
  const why = [];

  // ---- the title: the page's (else a cover's, the abstract's), and what bears it out
  const pageTitle = !r.titleFromFile && !r.misread ? (ev.page && ev.page.title) || '' : '';
  const coverTitle = (ev.cover && ev.cover.title) || '';
  const absTitle = (ev.abstract && ev.abstract.title) || '';
  let title = r.titleFromFile ? '' : r.title || pageTitle || coverTitle || '';
  const tsrc = [];
  const tAdd = (kind, t, loose) => { if (title && t && sameTitle(title, t, loose)) tsrc.push(kind); };
  tAdd('page', pageTitle); tAdd('cover', coverTitle); tAdd('abstract', absTitle);
  if (title && file.title) tAdd('file', file.title, 'file');
  // (a running head repeats what page 1 sets large — a session's theme, a 특집's name — so it is no witness where page 1 sets
  // another title-sized block under the one read)
  const rival = (ev.page && ev.page.rival) || '';
  if (title && tkey(title).length >= 6 && !rival && heads.some((h) => norm(h).includes(tkey(title)))) tsrc.push('head');
  // the file's own name with a title of its own, another: which is the paper's is not settled (a theme read for its title)
  let tconflict = '';
  if (title && file.title && !tsrc.includes('file') && otherTitle(title, file.title)) tconflict = `파일 이름 ${file.title}`;
  if (rival && file.title && sameTitle(rival, file.title, 'file')) tconflict = `파일 이름 ${file.title}`;
  if (tconflict) why.push('제목 다름: ' + tconflict);

  // ---- the authors: the page's (a cover's, the abstract's)
  const pageAuthors = (ev.page && ev.page.authors) || null, coverAuthors = (ev.cover && ev.cover.authors) || null;
  let authors = r.authors && r.authors.length ? [...r.authors] : null;
  if (authors && r.authors.etal) authors.etal = true;
  const has = (list, n) => !!list && list.some((x) => sameName(x, n) || x === n);
  // a record of this very paper: its main title the page's, and one of its authors one of the page's
  const isMine = (t, names) => !!title && sameTitle(title, t) && !!authors && authors.some((a) => names.some((b) => sameName(a, b) || (naming.romanName(a) || { test: () => false }).test(b)));
  const nanetRows = (ctx.nanet || []).filter((x) => x && isMine(x.title, (x.authorList || []).map((a) => tidy(a && a.name))));
  const nanet = nanetRows.map((x) => ({ journal: journalName(x.journal && x.journal.title), publisher: societyName(x.publisher), year: /^\d{4}/.test(String(x.pubYear || '')) ? String(x.pubYear).slice(0, 4) : '', authors: (x.authorList || []).map((a) => tidy(a && a.name)) }));
  const nl = (ctx.nl || []).filter((x) => x && /기사|논문/.test(x.typeName || '') && !!title && sameTitle(title, tidy(x.titleInfo)) && !!authors && authors.some((a) => authorHas(x.authorInfo, a)))
    .map((x) => ({ date: ymOf(x.pubYearInfo), society: societyName(x.pubInfo), authorInfo: tidy(x.authorInfo) }));
  const cr = ctx.crDoi && title && (sameTitle(title, ctx.crDoi.title) || sameTitle(title, ctx.crDoi.originalTitle || '')) ? ctx.crDoi : null;
  // (Crossref's record of the DOI the page prints, of another title: the DOI's paper is said to be another — against it all)
  const crOff = ctx.crDoi && ctx.crDoi.title && title && !cr ? ['crossref'] : [];
  const crNames = cr ? (cr.authors || []).map((a) => [a.given, a.family].filter(Boolean).join(' ') || a.name || '').filter(Boolean) : [];
  // the owner's own work: only the title the page itself read (never a work cited somewhere in the text, taken for this
  // paper), and every author of it in the paper's text — one witness (the list), never the title or the names themselves
  const readTitle = pageTitle || coverTitle || absTitle;
  const own = title && readTitle && sameTitle(title, readTitle, true) ? (ctx.own || []).find((w) => { const k = tkey(w.title); return k.length >= 8 && sameTitle(readTitle, w.title, true) && (w.authors || []).length && w.authors.every((a) => naming.nameIn(a, allText)); }) || null : null;
  if (own) tAdd('own', own.title, true);
  if (title) { if (nanet.length) tsrc.push('nanet'); if (nl.length) tsrc.push('nl'); if (cr) tsrc.push('crossref'); }
  // KCI's record of the paper the file's name numbers (a KCI download): of this title, a witness; of another, it says the file
  // is another paper — against every value, never for one, and the title not settled where the two are wholly other titles
  const kr = ctx.kci && title && ctx.kci.title ? ctx.kci : null;
  const kOk = !!kr && kciSame(title, kr);
  const kOff = kr && !kOk ? ['kci'] : [];
  if (kOk) tsrc.push('kci');
  else if (kr && kciTitles(kr).every((t) => otherTitle(title, t))) { tconflict = tconflict || `KCI ${kr.title}`; why.push('제목 다름: KCI ' + kr.title); }

  const aOut = [];
  for (const n of authors || []) {
    const src = [];
    if (has(pageAuthors, n)) src.push('page');
    if (has(coverAuthors, n)) src.push('cover');
    if (ev.abstract && ev.abstract.author === n) src.push('abstract');
    const re = /[가-힣]/.test(n) ? naming.romanName(n) : null;
    if (re && pageAuthors && pageAuthors.some((x) => re.test(' ' + x + ' '))) src.push('page');   // (the byline in Latin letters: Hyungkeun Gu)
    if (re && re.test(allText)) src.push('roman');
    if (heads.some((h) => naming.nameIn(n, h))) src.push('head');
    if (has(file.authors, n)) src.push('file');
    if (ctx.folder && naming.nameIn(n, ctx.folder)) src.push('folder');
    if (nanet.some((x) => x.authors.some((a) => sameName(a, n)))) src.push('nanet');
    if (nl.some((x) => authorHas(x.authorInfo, n))) src.push('nl');
    if (crNames.some((a) => sameName(a, n) || (re && re.test(' ' + a + ' ')) || a.toLowerCase() === n.toLowerCase())) src.push('crossref');
    if (own && own.authors.includes(n)) src.push('own');
    if (kOk && (kr.authorOk || {})[n] === true) src.push('kci');   // (the name one of KCI's authors of this paper: kci.authorIs)
    const bad = naming.titleForm(n) || naming.GENRE.test(n);
    // (a second witness that is a record of the paper, or the paper elsewhere: a folder by person and a Latin name in the text
    // show that the person is around, not that he wrote this)
    aOut.push({ n, src: [...new Set(src)], sure: !bad && kinds(src.filter((k) => RECORD.has(k))) >= 2 });
  }
  // a byline that says more than the names kept (a translator's 옮김, co-researchers with their role), or a record of exactly
  // this title by a name a syllable apart from the one read (이상운 read where 국회도서관 has 이상윤): the names are not settled
  const doubt = authors ? naming.bylineDoubt(String((ev.texts || [])[ev.page0 || 0] || ''), authors) : '';
  if (doubt) { why.push('저자: ' + doubt); for (const a of aOut) a.sure = false; }
  // (a name a syllable apart from one read — 이상윤 for 이상운, 김대인 for 김대 — is that name misread; a wholly other name is
  // another's paper of the same title, and says nothing of this one)
  const near = (a, b) => { const x = [...String(a)], y = [...String(b)]; if (!/^[가-힣]+$/.test(a + b) || x[0] !== y[0] || a === b) return false;
    if (x.length === y.length) return x.filter((ch, i) => ch !== y[i]).length === 1;
    const [s, l] = x.length < y.length ? [a, b] : [b, a]; return l.length - s.length === 1 && l.startsWith(s); };
  const others = [], aAgainst = [];
  if (title && authors && tkey(title).length >= 10 && !nanet.length && !nl.length) {
    const see = (kind, names) => { const n = names.filter(Boolean); if (n.length && n.some((b) => authors.some((a) => near(a, b)))) { others.push(n); aAgainst.push(kind); } };
    for (const x of ctx.nanet || []) if (x && sameTitle(title, x.title)) see('nanet', (x.authorList || []).map((a) => naming.personName(tidy(a && a.name)) || tidy(a && a.name)));
    for (const x of ctx.nl || []) if (x && /기사|논문/.test(x.typeName || '') && sameTitle(title, x.titleInfo)) see('nl', tidy(x.authorInfo).split(/[\s;,，·・ㆍ/]+/).map((a) => naming.personName(a)));
  }
  const otherNames = others.find((l) => l.every((a) => /^[가-힣]{2,5}$/.test(a))) || null;
  if (others.length) { why.push('저자 다름: ' + [...new Set(others.flat())].join('·') + ' (도서관 기록)'); for (const a of aOut) a.sure = false; }
  const authorsF = F(authors && authors.length ? authors : null, aOut.flatMap((a) => a.src).filter((k, i, all) => aOut.every((a) => a.src.includes(k))), aOut.length > 0 && aOut.every((a) => a.sure), aAgainst);
  const titleF = F(title || '', tsrc, !!title && kinds(tsrc) >= 2 && !r.misread && !tconflict, [...(tconflict && !tconflict.startsWith('KCI ') ? ['file'] : []), ...kOff]);

  // ---- the journal: as printed (never a shorter name a catalogue or a table gives for it)
  const P = ev.printed || null;
  const lineKind = ev.from === 'printed' || ev.from === 'foreign' ? 'head' : ev.from === 'cover' ? 'cover' : ev.from === 'position' ? 'position' : '';
  const journal = r.journal || '';
  const jsrc = [], jconflict = [];
  const jAgainst = [];
  const jWit = (kind, j) => { if (!journal || !j) return; const a = jkey(journal), b = jkey(j); if (!a || !b) return; if (a === b) jsrc.push(kind); else if (/[가-힣]/.test(j) === /[가-힣]/.test(journal) && !a.includes(b) && !b.includes(a)) { jconflict.push(`${kind}: ${j}`); jAgainst.push(kind); } };
  if (journal && lineKind) jsrc.push(lineKind);
  // (the printed head with another place printing the same journal and issue, in another line of another page)
  // (another line: not the same running head again on another page — its page number apart, the same words: one witness)
  const tpl = (t) => norm(String(t || '').replace(/\d+/g, ' '));
  const distinct = P ? (P.mentions || []).filter((m) => P.at && m.page !== P.at.page && tpl(m.text) !== tpl(P.at.text)).filter((m, i, all) => all.findIndex((x) => tpl(x.text) === tpl(m.text)) === i) : [];
  if (P && jkey(P.journal) === jkey(journal) && distinct.length) jsrc.push('repeat');
  if (P && P.doiAgrees && jkey(P.journal) === jkey(journal)) jsrc.push('doi');
  if (ev.cover && ev.cover.info && lineKind !== 'cover') jWit('cover', ev.cover.info.journal);
  if (ev.foreign && lineKind !== 'head') jWit('head', ev.foreign.journal);
  // (a paper in another language: its journal in page 1's head and again in a later page's running head)
  if (ev.foreign && ev.from === 'foreign' && journal) {
    const k = jkey(journal), at = (t, n) => String(t || '').split('\n').slice(0, n).some((l) => k.length >= 6 && jkey(l).includes(k));
    const T = ev.texts || [], p0 = ev.page0 || 0;
    if (at(T[p0], 4) && T.slice(p0 + 1).some((t) => at(t, 3))) jsrc.push('repeat');
  }
  for (const x of nanet) jWit('nanet', x.journal);
  if (cr) jWit('crossref', cr.journal);
  if (own) jWit('own', own.journal);
  // (KCI's journal of the record's SERE_ID: a witness only where it is the journal read; another name — a journal renamed, a
  // shorter one — is said against it, and settles nothing)
  if (kOk && journal && kr.journal) { const a = jkey(journal), b = jkey(kr.journal); if (a && b && a === b) jsrc.push('kci'); else if (a && b && !a.includes(b) && !b.includes(a)) jAgainst.push('kci'); }
  const journalF = F(journal, jsrc, !!journal && kinds(jsrc) >= 2 && !jconflict.length, jAgainst);
  if (jconflict.length) why.push('학술지 다름: ' + jconflict.join('; '));

  // ---- the issue: its unit as printed or as the journal numbers (none guessed)
  const issue = r.issue || '';
  const ip = issueParts(issue);
  const isrc = [], iconflict = [];
  const iWit = (kind, s) => {
    if (!issue || !s) return;
    const q = typeof s === 'string' ? issueParts(s) : s;
    const shared = ['vol', 'no', 'ser'].filter((k) => ip[k] && q[k]);
    if (!shared.length) return;
    if (shared.some((k) => ip[k] !== q[k])) { iconflict.push(kind); return; }
    // (a witness of the volume alone, where the line has volume and issue, bears out only half of it)
    if ((ip.no && !q.no && !(q.ser && ip.ser)) || (ip.vol && !q.vol && !q.no)) return;
    isrc.push(kind);
  };
  if (issue && lineKind) {
    if (P && lineKind === 'head') iWit('head', { vol: P.vol, no: P.no, ser: P.ser }); else isrc.push(lineKind);
  }
  for (const m of distinct) iWit('repeat', { vol: m.vol, no: m.no, ser: m.ser });
  if (P && P.doiAgrees) iWit('doi', { vol: P.vol, no: P.no });
  if (ev.cover && ev.cover.info && lineKind !== 'cover') iWit('cover', ev.cover.info.issue);
  if (cr && (cr.volume || cr.issue)) iWit('crossref', { vol: cr.issue ? cr.volume : '', no: cr.issue || (ip.vol ? '' : cr.volume), ser: '' });
  if (own && own.issue) iWit('own', own.issue);
  const latin = !!journal && !/[가-힣]/.test(journal);
  const unitKnown = latin || !!ip.unit || (!ip.vol && (ip.no || ip.ser) && !/Vol/i.test(issue));
  const issueF = F(issue, isrc, !!issue && unitKnown && kinds(isrc) >= 2 && !iconflict.length && journalF.sure, iconflict);

  // ---- the date: to the precision two witnesses share
  const dates = [];
  const dAdd = (kind, d) => { const v = dateOf(d); if (/^\d{4}(?:-\d{2})?/.test(v || '')) dates.push({ kind, v: v.slice(0, 7) }); };
  if (r.date && lineKind) {   // (the printed head's date; a month the position reading added to its year is that reading's)
    const pd = P && lineKind === 'head' ? dateOf(P.date) : '';
    if (pd) { dAdd('head', pd); if (String(r.date).slice(0, 7) !== pd) dAdd('position', r.date); } else dAdd(lineKind === 'head' && P ? 'position' : lineKind, r.date);
  }
  for (const m of distinct) if (m.date) dAdd('repeat', m.date);
  if (P && P.doiAgrees && P.doiDate) dAdd('doi', P.doiDate);
  if (ev.cover && ev.cover.info && lineKind !== 'cover') dAdd('cover', ev.cover.info.date);
  if (cr && cr.year) dAdd('crossref', cr.year + (cr.month ? '-' + cr.month : ''));
  for (const x of nl) dAdd('nl', x.date);
  for (const x of nanet) dAdd('nanet', x.year);
  if (own && own.date) dAdd('own', own.date);
  let dateV = '', dsrc = [];
  const years = new Set(dates.map((d) => d.v.slice(0, 4)));
  if (years.size === 1) {
    const y = [...years][0], months = dates.filter((d) => d.v.length >= 7);
    const byMonth = new Map(); for (const d of months) byMonth.set(d.v, [...(byMonth.get(d.v) || []), d.kind]);
    const best = [...byMonth.entries()].filter(([, ks]) => kinds(ks) >= 2)[0];
    if (best && byMonth.size === 1) { dateV = best[0]; dsrc = [...new Set(best[1])]; }
    else { const ks = dates.map((d) => d.kind); if (kinds(ks) >= 2) { dateV = y; dsrc = [...new Set(ks)]; } }
  } else if (years.size > 1) why.push('발간 연도 다름: ' + dates.map((d) => `${d.kind} ${d.v}`).join(', '));
  // (the kinds whose year is another than the value offered)
  const dv = String(r.date || dateV || '').slice(0, 4), dAgainst = dv ? dates.filter((d) => d.v.slice(0, 4) !== dv).map((d) => d.kind) : [];
  const dateF = dateV && journalF.sure ? F(dateV, dsrc, true) : F(r.date || dateV || '', dates.filter((d) => d.v === String(r.date || dateV).slice(0, 7)).map((d) => d.kind), false, dAgainst);

  // ---- the society: a printed one, a table's, the catalogues' — two of them the same
  // (a printer — 박영사, 관악사 — is no society; nor an institute that names no one's: 법학연구소, 비교법학연구소 alone)
  const socs = [];
  // (a Korean journal's society in its own name: Korean Society of Legislation Studies is how Crossref and an English head
  // write 한국입법학회, not the name its line takes)
  const korean = /[가-힣]/.test(journal);
  const sAdd = (kind, s) => { const v = tidy(s); if (v && skey(v).length >= 2 && !PRINTER.test(v.replace(/\s+/g, '')) && (!korean || /[가-힣]/.test(v))) socs.push({ kind, v }); };
  const printedSoc = ev.society || (P && P.society) || '';
  if (printedSoc) sAdd('head', printedSoc);
  if (journal) {
    const tbl = naming.journalSociety(journal);
    const kj = (ctx.kciJournals || []).filter((j) => jkey(j.k) === jkey(journal) || (j.e && jkey(j.e) === jkey(journal)));
    if (tbl) sAdd('dict', tbl); else if (kj.length === 1 && kj[0].p) sAdd('dict', kj[0].p);
    for (const x of nanet) if (jkey(x.journal) === jkey(journal)) sAdd('nanet', x.publisher);
    for (const x of nl) sAdd('nl', x.society);
    if (ev.cover && ev.cover.info) sAdd('cover', ev.cover.info.society);
    if (cr && cr.publisher) sAdd('crossref', cr.publisher);
  }
  // (a society the page prints in its head — 사단법인 한국공법학회 — not in an author's note: a witness for a table's or a catalogue's)
  const p1lines = String((ev.texts || [])[ev.page0 || 0] || '').split('\n');
  for (const x of [...socs]) {
    if (x.kind === 'head') continue;
    const k = skey(x.v);
    if (k.length >= 4 && p1lines.some((l) => !/^\s*[*†‡\d]/.test(l) && norm(l).includes(k) && !/(교수|연구원|연구위원|박사|강사|변호사|조교수|부교수)\s*$/.test(l.trim()))) sAdd('head', x.v);
  }
  const sGroups = new Map(); for (const x of socs) { const k = skey(x.v); const g = sGroups.get(k) || { v: x.v, ks: new Set() }; g.ks.add(x.kind); if (x.kind === 'head' || x.kind === 'nanet') g.v = g.v.length >= x.v.length ? g.v : x.v; sGroups.set(k, g); }
  const sBest = [...sGroups.values()].sort((a, b) => b.ks.size - a.ks.size)[0] || null;
  const nobody = (v) => /^[가-힣]{0,8}(?:연구소|연구원|연구센터|센터)$/.test(String(v).replace(/\s+/g, '')) && !/대학|학회|재단|협회|법원|위원회|국회|정부|법제처/.test(v);
  const sv = r.society || (sBest && sBest.v) || '', sAgainst = sv ? [...sGroups.entries()].filter(([k]) => k !== skey(sv)).flatMap(([, g]) => [...g.ks]).filter((k) => ['nanet', 'nl', 'crossref', 'cover'].includes(k)) : [];
  const societyF = sBest && kinds(sBest.ks) >= 2 && journalF.sure && !nobody(sBest.v) ? F(sBest.v, [...sBest.ks], true) : F(sv, sBest && skey(sBest.v) === skey(sv) ? [...sBest.ks] : (sGroups.get(skey(sv)) ? [...sGroups.get(skey(sv)).ks] : []), false, sAgainst);

  // ---- what is written, and what is offered
  const clean = (x) => x.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const nameOf = (as, t) => (as && as.length && t ? clean(naming.authorText(as) + '_' + t) : null);
  const name = authorsF.sure && titleF.sure ? nameOf(authors, title) : null;
  const line = journalF.sure ? { journal, society: societyF.sure ? societyF.value : '', issue: issueF.sure ? issue : '', date: dateF.sure ? dateF.value : '' } : null;
  // a suggestion is one witness's whole: the page's own reading of name and line (or a record of this paper where the page
  // gave none), never parts of two
  const sName = name ? null : (otherNames && titleF.sure ? nameOf(otherNames, title) : null) || nameOf(authors, title) || (file.authors && file.title ? nameOf(file.authors, file.title) : null);
  const pageLine = journal ? { journal, society: r.society || '', issue, date: r.date || '' } : null;
  const ownLine = own && own.journal ? { journal: own.journal, society: '', issue: own.issue || '', date: own.date || '' } : null;
  const recLine = nanet[0] && nanet[0].journal ? { journal: nanet[0].journal, society: nanet[0].publisher || '', issue: '', date: nanet[0].year || '' } : null;
  let sLine = pageLine || ownLine || recLine;
  if (sLine && line && ['journal', 'society', 'issue', 'date'].every((k) => !sLine[k] || sLine[k] === line[k])) sLine = null;
  for (const x of [authorsF, titleF, journalF, societyF, issueF, dateF]) {
    if (crOff.length && !x.against.includes('crossref')) x.against.push('crossref');
    if (kOff.length && !x.against.includes('kci')) x.against.push('kci');
  }
  // matched: the catalogues that hold a record of this very paper (its title and its author the page's)
  const matched = ['nanet', 'nl', 'crossref', 'kci'].filter((k) => tsrc.includes(k) || aOut.some((a) => a.src.includes(k)));
  return { authors: authorsF, title: titleF, journal: journalF, society: societyF, issue: issueF, date: dateF, name, line, suggest: { name: sName, line: sLine }, names: aOut, why, matched };
}

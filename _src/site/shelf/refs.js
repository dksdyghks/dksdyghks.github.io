// 참고문헌·각주: one record for every source the app can cite, read back from the citation lines the app itself writes
// (papers.cite, kciCite, laws.courtCite, cases.citeFull, bills.cite, the law card's line) or typed by the reader,
// and written out again as a first footnote, a later footnote (앞의 글 · 앞의 책 · 위의 글), and a 참고문헌 list.
// Pure and without imports: tested in node (test-refs.mjs).
//
// The form is the one the app's own 인용 복사 has always written, which is how the public-law journals print it:
//   논문      홍길동, "제목", 『학술지』 제30권 제1호, 발행기관, 2024, 83-115면.
//   단행본    홍길동, 『제목』, 제3판, 출판사, 2024, 120면.
//   학위논문  홍길동, "제목", ○○대학교 박사학위논문, 2024, 45면.
//   판결      대법원 2022. 3. 17. 선고 2021도4472 전원합의체 판결
//   헌재결정  헌재 2021. 2. 25. 2018헌바223등, 판례집 33-1, 123, 130
//   법령      공직선거법 제250조 제1항 · 구 공직선거법(2015. 12. 24. 법률 제13617호로 개정되기 전의 것) 제250조 제1항
// What journals differ in is small and is a choice here (STYLE): the brackets round a journal's name (『』 「」 none), and the
// unit after a page (면, 쪽, none). Nothing else is varied: a form no journal is known to print is not offered.

export const STYLE = { journal: '『』', page: '면' };
const BR = { '『』': ['『', '』'], '「」': ['「', '」'], '': ['', ''], none: ['', ''] };
const clean = (s) => String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();
const dropDot = (s) => clean(s).replace(/[.。]\s*$/, '');
const isKo = (s) => /[가-힣\u3400-\u9FFF]/.test(String(s || ''));

/* ---------------- pages ---------------- */
// '83-115면', '83~115쪽', 'pp. 83–115', '83' → { first, last }, and '45면 이하' with its word (more); null when it is not a page
const DASH = '[-–—~∼～〜－]';
const PAGE_RE = new RegExp(`^(?:pp?\\.\\s*)?(\\d{1,5})(?:\\s*${DASH}\\s*(\\d{1,5}))?\\s*(?:면|쪽|페이지)?(?:\\s*(이하|참조))?$`, 'i');
export function pagesOf(s) {
  const m = PAGE_RE.exec(clean(s));
  if (!m) return null;
  const first = Number(m[1]), last = m[2] ? Number(m[2]) : 0;
  if (!first || (last && last < first)) return null;
  return m[3] ? { first, last, more: m[3] } : { first, last };
}
const pageText = (p, unit) => (p && p.first ? `${p.first}${p.last && p.last !== p.first ? '-' + p.last : ''}${unit}${p.more ? ' ' + p.more : ''}` : '');
const pinText = (pin, unit) => {
  const t = clean(pin);
  if (!t) return '';
  const p = pagesOf(t);
  return p ? pageText(p, unit) : t;   // (a pinpoint that is not a page — '각주 12', '제3장' — goes as written)
};

/* ---------------- people ---------------- */
// '홍길동·김철수', '홍길동, 김철수', '홍길동 외 2인', 'John Doe & Jane Roe' → { list, more }
function peopleOf(s) {
  let t = clean(s), more = '';
  const m = /\s*(외(?:\s*\d+\s*[인명])?|et al\.?)$/i.exec(t);
  if (m) { more = m[1].replace(/\s+/g, ' '); t = t.slice(0, m.index); }
  const list = t.split(/\s*[·ㆍ‧∙;]\s*|\s+&\s+|\s+and\s+/i).map(clean).filter(Boolean);
  return { list, more };
}
const whoText = (r) => {
  const a = r.authors || [];
  if (!a.length) return '';
  if (r.more) return `${a[0]} ${r.more}`;
  return a.some(isKo) ? a.join('·') : [a.slice(0, -1).join(', '), a.at(-1)].filter(Boolean).join(' & ');
};
// the name a later footnote repeats: a Korean author whole, a western one by the family name. '' when the record has no author
// to name (then the title stands in)
const shortWho = (r) => {
  const a = r.authors || [];
  if (!a.length) return '';
  const fam = (n) => (isKo(n) ? n : (/,/.test(n) ? n.split(',')[0] : n.split(/\s+/).pop()).trim());
  if (r.more || a.length > 3) return `${fam(a[0])} 외`;
  return a.map(fam).join(a.some(isKo) ? '·' : ' & ');
};

/* ---------------- reading a citation line back ---------------- */
const COURT = '(?:대법원|[가-힣]{2,12}\\s?(?:고등법원|지방법원|행정법원|가정법원|특허법원|회생법원|군사법원|법원)(?:\\s?\\(?[가-힣]{2,6}(?:지원|재판부)?\\)?)?|특허법원|법원)';
const DAY = '((?:19|20)\\d{2})\\s*\\.\\s*(\\d{1,2})\\s*\\.\\s*(\\d{1,2})\\s*\\.?';
const DAY_ALONE = new RegExp('^' + DAY + '$');
const COURT_RE = new RegExp(`^(${COURT})\\s*(?:${DAY}\\s*(선고|자)\\s*)?((?:19|20|42)?\\d{2}[가-힣]{1,4}\\d{1,7}(?:\\s*[,·ㆍ]\\s*(?:(?:19|20)?\\d{2}[가-힣]{1,4})?\\d{1,7})*)\\s*(?:\\(병합\\)\\s*)?(전원합의체\\s*)?(판결|결정|명령)?(.*)$`);
const CC_RE = new RegExp(`^(?:헌재|헌법재판소)\\s*(?:${DAY}\\s*(?:선고\\s*)?)?((?:19|20)?\\d{2}헌[가나다라마바사아]\\d{1,5})((?:\\s*[·ㆍ,]\\s*(?:\\d{2,4}헌[가나다라마바사아])?\\d{1,5})*)\\s*(등)?\\s*(\\(병합\\))?\\s*(?:(전원재판부|(?:제?[1-3])?지정재판부)\\s*)?(결정)?(.*)$`);
const ART = '제\\s*\\d{1,4}\\s*조(?:\\s*의\\s*\\d{1,3})?(?:\\s*제\\s*\\d{1,3}\\s*항)?(?:\\s*제\\s*\\d{1,3}\\s*호(?:\\s*의\\s*\\d{1,3})?)?(?:\\s*[가-하]목)?';
const LAW_RE = new RegExp(`^(구\\s+)?[「｢]?([가-힣A-Za-z0-9ㆍ·\\s]{1,60}?(?:법|법률|령|규칙|규정|조례|헌법))[」｣]?\\s*(\\([^()]*(?:\\([^()]*\\)[^()]*)*\\))?\\s*(${ART}|전문|부칙[^()]*)?\\s*(\\(.*\\))?$`);
const BILL_RE = /^[「｢](.+?(?:법률안|동의안|결의안|규칙안|승인안|예산안))[」｣]\s*\((.*)\)$/;
const dayText = (y, m, d) => (y ? `${y}. ${Number(m)}. ${Number(d)}.` : '');
const QUOTE = /^[“"]([\s\S]+)[”"]$/;
const inBr = (s) => /^[『「｢]([\s\S]+)[』」｣]$/.exec(s);

// commas that part a citation's fields: not those inside "…", 『…』, 「…」 or (…). A quoted field runs to the closing mark that
// a comma or the line's end follows: a title may hold marks of its own ("‘가’와 “나”, “다”의 구별")
function fields(line) {
  const out = [];
  let cur = '', depth = 0, quote = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (!quote && '"“'.includes(ch) && !clean(cur)) quote = ch === '"' ? '"' : '”"';
    else if (quote && quote.includes(ch) && /^\s*(?:[,，]|$)/.test(line.slice(i + 1))) quote = '';
    else if (!quote && '『「｢('.includes(ch)) depth++;
    else if (!quote && '』」｣)'.includes(ch)) depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === '，') && !depth && !quote) { out.push(clean(cur)); cur = ''; continue; }
    cur += ch;
  }
  if (clean(cur)) out.push(clean(cur));
  return out;
}
const YEAR = /^\(?((?:19|20)\d{2})(?:\s*\.\s*(\d{1,2})\s*\.?)?(?:\s*\.?\s*(\d{1,2})\s*\.?)?\.?\)?$/;   // (2016.: a line of the shelf without its month)
const ISSUE_SRC = '(?:[제第]\\s*)?(\\d{1,4})\\s*([권집輯卷])(?!(?!제|통)[가-힣])|통권\\s*제?\\s*(\\d{1,5})\\s*[호號]|(?:[제第]\\s*)?(\\d{1,4}(?:\\s*[·ㆍ-]\\s*\\d{1,4})?)\\s*[호號]';
const ISSUE = new RegExp(ISSUE_SRC, 'g'), ISSUE1 = new RegExp(ISSUE_SRC);
const NAME = /^[가-힣\u3400-\u9FFF]{2,5}$/;
const THESIS = /^(.*?)\s*((?:[가-힣]+학)?(?:박사|석사))?\s*학위\s*논문$/;
const EDITION = '[가-힣]{0,4}\\s*\\d+\\s*[가-힣]{0,6}판|[가-힣]*(?:개정|증보|전정|신정|수정)[가-힣\\s]*판|\\d+(?:st|nd|rd|th) ed\\.?';   // 제24판, 신9판, 제21전정신판, 개정판, 2nd ed.
const EDITION_ALONE = new RegExp(`^(?:${EDITION})$`, 'i'), EDITION_AFTER = new RegExp(`』\\s*\\(?(${EDITION})\\)?(?=\\s*,)`, 'i');
const PIN = /^(?:\d|pp?\.|S\.|§|각주|주\s*\d|제\s*\d+\s*[장절])/i;   // what may stand after the year: a page, or a place that is no plain page

// kind: what the app said it is when it kept the line (메모's 판결 · 헌재결정 · 법령 · 의안 · 논문 · PDF); '' to tell from the line
export function parse(line, kind = '') {
  const raw = clean(line), t = dropDot(raw);
  const base = { type: 'misc', authors: [], title: raw, raw };
  if (!raw) return base;
  for (const [of, read] of READERS) { const r = (kind === '' || kind === of) && read(t, kind); if (r) return { ...base, title: '', ...r }; }
  if (kind === 'PDF' || kind === '논문') {   // (a file of the shelf that is a judgment: cited as one, with no page)
    const r = constitutional(t) || judgment(t);
    if (r?.date && !r.reporter && !r.pin) return { ...base, title: '', ...r };
  }
  return literature(t, kind, base);
}
// each reads its own kind of line, or gives null; tried in this order when the kind is not known
const READERS = [['헌재결정', constitutional], ['판결', judgment], ['의안', bill], ['법령', statute]];
function constitutional(t) {
  const m = CC_RE.exec(t);
  if (!m) return null;
  const tail = fields(clean(m[10]).replace(/^,\s*/, ''));
  // 판례집 33-1, 123[, 130] · 공보 286, 1018[, 1020]: the book, its first page, then the page meant
  const book = /^(?:판례집|공보|헌공)/.test(tail[0] || '') ? 2 : 0;
  return { type: 'ccase', court: '헌법재판소', date: dayText(m[1], m[2], m[3]), no: m[4].replace(/\s+/g, ''), also: clean(m[5]).replace(/^[·ㆍ,]\s*/, ''),
    joined: !!(m[6] || m[7] || clean(m[5])), panel: m[8] || '', reporter: tail.slice(0, book).join(', '), pin: tail.slice(book).join(', ') };
}
function judgment(t) {
  const m = COURT_RE.exec(t);
  if (!m || !(m[2] || m[8] || /법원|대법원/.test(m[1]))) return null;
  const rest = clean(m[9]).replace(/^,\s*/, '');
  if (rest && !/^[\[(（]|^\d|^공\d|^집\d|^판례|^미간행|^하집|^각공/.test(rest)) return null;
  return { type: 'case', court: m[1].replace(/\s+/g, ' '), date: dayText(m[2], m[3], m[4]), by: m[5] || '', no: m[6].replace(/\s+/g, '').replace(/,/g, ', '),
    enbanc: !!m[7], kindWord: m[8] || (m[5] === '자' ? '결정' : '판결'), reporter: rest, pin: '' };
}
function bill(t) {
  const m = BILL_RE.exec(t);
  if (!m) return null;
  const parts = fields(m[2]), no = parts.map((p) => /의안번호\s*(\d+)/.exec(p)).find(Boolean), day = parts.map((p) => DAY_ALONE.exec(p)).find(Boolean);
  return { type: 'bill', title: m[1], by: parts.filter((p) => !/의안번호/.test(p) && !DAY_ALONE.test(p)).join(', '), no: no ? no[1] : '', date: day ? dayText(day[1], day[2], day[3]) : '' };
}
function statute(t, kind) {
  const m = !/["“『]/.test(t) && LAW_RE.exec(t), br = /^(?:구\s+)?(?=(「[^」]+」)|(｢[^｣]+｣))/.exec(t);   // (a law's name typed in brackets keeps them in a footnote)
  if (!m || !(m[4] || kind === '법령' || br)) return null;
  const bare = (s) => clean(s).replace(/^\(|\)$/g, ''), after = clean(m[5]);
  // (the law card's own line ends '(2026. 1. 1. 시행)' — before 2026. 12. '(판본 시행일 2026. 1. 1.)': what the app says about its copy, not part of a citation)
  const appNote = /^\((?:\d{4}\. \d{1,2}\. \d{1,2}\. )?시행(?: 예정)?\)$|판본 시행일|시행 예정 조문|현행 조회용|전부개정 전 조문|폐지된 법률의 조문/.test(after) ? after : '';
  return { type: 'statute', old: !!m[1], law: clean(m[2]), oldNote: bare(m[3]), article: clean(m[4]).replace(/(조)\s*(의)\s*(\d)/, '$1$2$3'),
    appNote: bare(appNote), br: br ? (br[1] ? '「」' : '｢｣') : '' };
}
// 저자, "제목", 『학술지』 제N권 제N호, 발행기관, 연도, 면.
function literature(t, kind, base) {
  const f = fields(t.replace(EDITION_AFTER, '』, $1'));   // (『헌법학』 제24판, 『헌법학』(제24판): the edition is a field of its own)
  const ti = f.findIndex((x) => QUOTE.test(x) || (inBr(x) && !/[』」｣]\s*제/.test(x)));
  const head = f.slice(0, Math.max(ti, 0)), names = head.every((x) => NAME.test(x));   // (홍길동, 김철수, "제목": names parted by commas)
  if (ti < 0 || (ti > 1 && !names && !kind)) return base;   // (Doe, Jane, "제목": one name — in a line of the app's; typed, it may be any words)
  const authors = peopleOf(head.join(names ? '·' : ', ')), rest = f.slice(ti + 1);
  // (홍길동, 「제목」, 『학술지』 제1권 제1호: a paper's title in 「 」 — a journal after it tells it from a book's)
  const quoted = QUOTE.exec(f[ti]) || (/^[「｢]/.test(f[ti]) && rest.some((x) => /^『/.test(x) || ISSUE1.test(x)) ? inBr(f[ti]) : null);
  const r = { ...base, authors: authors.list, more: authors.more, title: clean((quoted || inBr(f[ti]))[1]) };
  let pages = yearAndPages(r, rest);
  // (a PDF of the shelf is cited with the page of the passage, never with the paper's span; and one page in a line someone
  // typed is the page meant, not the paper's whole span: '…, 2024, 15면')
  if (pages && (kind === 'PDF' || (!pages.last && !kind))) { r.pin = pageText(pages, ''); pages = null; }
  const th = rest.findIndex((x) => THESIS.test(x));
  if (th >= 0) return thesis(r, rest, th, pages);
  if (!quoted) return book(r, rest, pages);   // 『제목』
  const ji = rest.findIndex((x) => /^[『「｢]/.test(x) || ISSUE1.test(x));
  if (ji >= 0) return article(r, rest, ji, pages);
  // (an author and a title alone are a work too in a line of the app's; typed, they may be words before a quotation — 예컨대, "…" —:
  //  it stays as it was typed, its page in it)
  if (!rest.length && !r.year && (!kind || !r.authors.length)) return { ...r, pin: '' };
  return Object.assign(r, { type: 'chapter', publisher: rest.join(', ') }, pages && { pages });
}
// the year, and what stands after it: the pages (returned), or a place kept as written ('45, 47면', '15면 각주 3', 'S. 75').
// What is read is taken out of rest and put into r
function yearAndPages(r, rest) {
  const last = rest[rest.length - 1] || '', years = rest.map((x) => YEAR.test(x));
  if (/^\d+$/.test(last) && years.indexOf(true) < rest.length - 1) years[rest.length - 1] = false;   // (…, 2024, 1999: a page, the year being given)
  const yi = years.lastIndexOf(true);
  if (yi < 0) return pagesOf(last) && pagesOf(rest.pop());
  const y = YEAR.exec(rest[yi]), tail = rest.splice(yi).slice(1), pages = tail.length === 1 ? pagesOf(tail[0]) : null;
  r.year = y[1]; if (y[2]) r.month = String(Number(y[2])); if (y[3]) r.day = String(Number(y[3]));
  if (!pages && tail.length && PIN.test(tail[0])) r.pin = tail.join(', ');
  else if (!pages) rest.push(...tail);
  return pages;
}
function book(r, rest, pages) {
  const ed = rest.findIndex((x) => EDITION_ALONE.test(x));
  if (ed >= 0) r.edition = rest.splice(ed, 1)[0];
  return Object.assign(r, { type: 'book', publisher: rest.join(', ') }, pages && { pin: pageText(pages, '') });
}
function article(r, rest, ji, pages) {
  const jf = rest[ji], jb = /^[『「｢]([^』」｣]+)[』」｣]\s*(.*)$/.exec(jf);
  let name = jb ? jb[1] : jf, iss = jb ? jb[2] : '';
  if (!jb) { const k = ISSUE1.exec(jf); if (k) { name = jf.slice(0, k.index); iss = jf.slice(k.index); } }
  r.type = 'article'; r.journal = clean(name);
  rest.splice(ji, 1);
  if (/^Vol\./i.test(iss) && /^No\./i.test(rest[ji] || '')) iss += ', ' + rest.splice(ji, 1);   // (Vol. 28, No. 2)
  const py = /\(\s*((?:19|20)\d{2})(?:\s*\.\s*(\d{1,2}))?(?:\s*\.\s*\d{1,2})?\s*\.?\s*\)\s*$/.exec(iss);   // 제30권 제1호(2024. 3.)
  if (py) { iss = clean(iss.slice(0, py.index)); if (!r.year) { r.year = py[1]; if (py[2]) r.month = String(Number(py[2])); } }
  const more = iss.replace(ISSUE, (all, vol, unit, serial, no) => {
    if (vol) { r.volume = vol; r.volWord = unit === '輯' ? '집' : unit === '卷' ? '권' : unit; }
    else if (serial) r.serial = serial;
    else r.issue = no.replace(/\s+/g, '');
    return '';
  });
  if (/[^\s(),·]/.test(more)) r.issueText = iss;   // (특별호, Vol. 28 …: more than numbers — the whole is written as it stood)
  return Object.assign(r, { publisher: rest.join(', ') }, pages && { pages });
}
function thesis(r, rest, th, pages) {
  const m = THESIS.exec(rest.splice(th, 1)[0]);
  const out = { ...r, type: 'thesis', school: [clean(m[1]), ...rest].filter(Boolean).join(', '), degree: m[2] || '' };
  if (pages) out.pin = pageText(pages, '');
  return out;
}

/* ---------------- writing ---------------- */
const issueOf = (r) => {
  if (r.issueText) return r.issueText;
  const w = r.volWord || '권';
  const v = r.volume ? `제${r.volume}${w}` : '', i = r.issue ? `제${r.issue}호` : '';
  const no = [v, i].filter(Boolean).join(' '), all = r.serial ? `통권 제${r.serial}호` : '';
  return no && all ? `${no}(${all})` : no || all;
};
// a title set inside "…" keeps no double quotation marks of its own: they become ‘ ’ (and a database's doubled '' one pair)
export const innerQuotes = (t) => clean(t).replace(/[“"]([^“”"]*)[”"]/g, '‘$1’').replace(/'{2,}([^']{1,80}?)'{2,}/g, '‘$1’');
const join = (parts) => parts.filter(Boolean).join(', ');

// the whole citation, as a first footnote writes it. opt.pin: the page meant ('87', '87-88'); opt.list: as the 참고문헌 list
// writes it (the paper's whole pages, never the pinpoint)
export function full(r, opt = {}) {
  const st = { ...STYLE, ...(opt.style || {}) }, unit = st.page === 'none' ? '' : st.page, [jo, jc] = BR[st.journal] || BR['『』'];
  const meant = opt.pin ?? r.pin, pin = opt.list ? '' : pinText(meant, unit);
  switch (r.type) {
    case 'article': {
      const where = `${jo}${r.journal}${jc}${issueOf(r) ? ' ' + issueOf(r) : ''}`;
      const span = pageText(r.pages, unit);
      // (a pinpoint replaces the paper's own span in a footnote; the list keeps the span)
      return join([whoText(r), `"${innerQuotes(r.title)}"`, r.journal ? where : '', r.publisher, r.year, pin || span]) + '.';
    }
    case 'chapter': return join([whoText(r), `"${innerQuotes(r.title)}"`, r.publisher, r.day ? dayText(r.year, r.month, r.day) : r.year, pin || pageText(r.pages, unit)]).replace(/\.$/, '') + '.';
    case 'book': return join([whoText(r), `『${clean(r.title)}』`, r.edition, r.publisher, r.year, pin]) + '.';
    case 'thesis': return join([whoText(r), `"${innerQuotes(r.title)}"`, clean(`${r.school || ''} ${r.degree || ''}학위논문`), r.year, pin]) + '.';
    case 'case': return caseText(r, true) + (r.reporter ? ({ '(': '', '[': ' ' }[r.reporter[0]] ?? ', ') + r.reporter : '') + (pin ? ', ' + pin : '');
    case 'ccase': return ccText(r, true) + (r.reporter ? ', ' + r.reporter : '') + pinBare(meant);
    case 'statute': return statuteText(r, opt.list ? '' : r.br) + (pin ? (/^제/.test(pin) ? ' ' : ', ') + pin : '');
    case 'bill': return `「${r.title}」(${join([r.by, r.no ? `의안번호 ${r.no}` : '', r.date])})${pin ? ', ' + pin : ''}`;
    default: return pin ? `${dropDot(r.raw || r.title)}, ${pin}.` : r.raw || clean(r.title);
  }
}
// (a decision's page in 판례집 is written bare after the book's first page: '판례집 33-1, 123, 130')
const pinBare = (pin) => { const t = pinText(pin, ''); return t && ', ' + t; };
const caseText = (r, dated) => `${r.court} ${dated && r.date ? r.date + (r.kindWord === '결정' || r.by === '자' ? '자 ' : ' 선고 ') : ''}${r.no} ${r.enbanc ? '전원합의체 ' : ''}${r.kindWord || '판결'}`;
const ccText = (r, dated) => `헌재 ${dated && r.date ? r.date + ' ' : ''}${r.no}${r.joined ? '등' : ''}`;
const statuteText = (r, br) => `${r.old ? '구 ' : ''}${br ? br[0] + r.law + br[1] : r.law}${r.oldNote ? `(${r.oldNote})` : ''}${r.article ? ' ' + r.article : ''}`;

// A later footnote. opt.note: the number of the footnote that cited it in full; opt.pin; opt.same: the footnote just before
// cites this very source (위의 글); opt.tell: this author has another work cited in the same text — the year tells them apart
export function short(r, opt = {}) {
  const pin = pinText(opt.pin, STYLE.page);
  const word = r.type === 'book' ? '책' : '글';
  switch (r.type) {
    case 'article': case 'chapter': case 'book': case 'thesis': {
      if (opt.same) return join([`위의 ${word}`, pin]) + '.';
      const who = shortWho(r) || `"${innerQuotes(r.title)}"`;
      const ref = `앞의 ${word}${opt.tell && r.year ? `(${r.year})` : ''}${opt.note ? `(주 ${opt.note})` : ''}`;
      return join([who, ref, pin]) + '.';
    }
    // a judgment cited again keeps its court and number (the day may go); a statute is written again as it is
    case 'case': return `${opt.same ? '위 ' : ''}${caseText(r, false)}`.replace(/^위 대법원 /, '위 ') + (pin ? ', ' + pin : '');
    case 'ccase': return `${opt.same ? '위 ' : '헌재 '}${r.no}${r.joined ? '등' : ''}${opt.same ? ' 결정' : ''}` + (r.reporter ? ', ' + r.reporter : '') + pinBare(opt.pin);
    default: return full(r, opt);
  }
}

// what makes two records the same source
const n = (s) => clean(s).replace(/[\s·ㆍ.,:;'"‘’“”「」『』〈〉《》()[\]\-–—]/g, '').toLowerCase();
export const keyOf = (r) => {
  switch (r.type) {
    case 'case': return `case|${n(r.court)}|${n(r.no)}`;
    case 'ccase': return `cc|${n(r.no)}`;
    case 'statute': return `law|${r.old ? '구' : ''}${n(r.law)}|${n(r.oldNote)}|${n(r.article)}`;
    case 'bill': return `bill|${r.no || n(r.title)}`;
    case 'misc': return `misc|${n(r.raw || r.title)}`;
    default: return `lit|${n((r.authors || [])[0])}|${n(r.title)}|${r.year || ''}`;
  }
};
// The works of a list, each once. One title in two issues or two journals is two works, where both lines say so (제1호 is of 제1-2호; a
// journal under another name, its old one or in hanja, is known by the page, else by the numbers); a line without the subtitle is the
// same work, unless their pages differ (two parts in one issue), and the fuller one stands
const near = (a, b) => a.includes(b) || b.includes(a), numbers = (r) => ([r.volume, r.issue].join().match(/\d+/g) || []).map((x) => `|${x}|`).join('');
const oneWork = (a, b) => {
  const [p, q] = [a, b].map((r) => r.pages?.first), [v, w] = [a, b].map(numbers), [j, k] = [a, b].map((r) => n(r.journal)), [t, u] = [a, b].map((r) => n(r.title));
  if (!near(v, w) || !(near(j, k) || (p && q ? p === q : !!v && v === w))) return false;
  return t === u || (!!j && !!k && near(t, u) && !(p && q && p !== q));
};
export function once(recs) {
  const met = new Map();
  for (const r of recs.filter(Boolean)) {
    const k = keyOf(r), lit = k.startsWith('lit|'), key = lit ? keyOf({ ...r, title: '' }) : k, its = met.get(key) || [], i = its.findIndex((x) => !lit || oneWork(x, r));
    if (i < 0) met.set(key, [...its, r]);
    else if (n(r.title).length > n(its[i].title).length) its[i] = r;
  }
  return [...met.values()].flat();
}

// the footnotes of a text, in order: cites = [{ rec, pin }] → ['…', …]. The first citation of a source is written in full;
// the next footnote citing the same source 위의 글; any later one 앞의 글(주 N) with the number of its first footnote.
// One footnote, one source (a footnote of several sources is several entries the caller joins with '; ').
export function footnotes(cites, opt = {}) {
  const first = new Map(), out = [];
  const byAuthor = new Map();
  for (const c of cites) {
    if (!c || !c.rec || !['article', 'chapter', 'book', 'thesis'].includes(c.rec.type)) continue;
    const who = shortWho(c.rec), word = c.rec.type === 'book' ? '책' : '글';
    if (!who) continue;
    const set = byAuthor.get(who + '|' + word) || new Set();
    set.add(keyOf(c.rec)); byAuthor.set(who + '|' + word, set);
  }
  let prev = '';
  cites.forEach((c, i) => {
    const n = (opt.start || 1) + i;
    if (!c || !c.rec) { out.push(''); prev = ''; return; }
    const k = keyOf(c.rec);
    if (!first.has(k) || c.rec.type === 'statute' || c.rec.type === 'bill' || c.rec.type === 'misc') {
      if (!first.has(k)) first.set(k, n);
      out.push(full(c.rec, { pin: c.pin }));
    } else {
      const who = shortWho(c.rec), word = c.rec.type === 'book' ? '책' : '글';
      const tell = (byAuthor.get(who + '|' + word) || new Set()).size > 1;
      out.push(short(c.rec, { pin: c.pin, note: first.get(k), same: prev === k, tell }));
    }
    prev = k;
  });
  return out;
}

// one source as a footnote that stands by itself: in full, closed with a period (pin: the page, where the line has none).
// An article that is not the one in force goes on saying so: without that it would read as today's
export function footnote(cite, kind, pin = '') {   // (a judgment by no page of its file: a print's are none of its own)
  const rec = parse(cite, kind), when = /전부개정 전|폐지된|시행 예정/.test(rec.appNote) ? ` (${rec.appNote})` : '';
  const text = full(rec, { pin: rec.pin || (/^c?case$/.test(rec.type) || rec.raw.endsWith(', ' + pin) ? '' : pin) }) + when;
  return /[.?!。…][”"’']*$/.test(text) ? text : text + '.';
}
// a card of 메모 as the footnote of its source: shown on it, copied and in the 한글 file alike (an article with its day, app-memo-view.js)
export const noteOf = (c) => footnote(c.cite || c.title, c.kind, c.kind === 'PDF' ? c.where : '');

/* ---------------- 참고문헌 ---------------- */
// The list a paper ends with: each source once; books, then papers (theses among them), then the rest of the literature;
// within each, works in Korean by 가나다 then the others by alphabet — by author, then year, then title. Judgments,
// decisions and laws are footnote matter and are left out unless asked for (opt.cases), then listed after, in the order
// 헌재 · 법원 by day.
const collKo = typeof Intl !== 'undefined' ? new Intl.Collator('ko') : null;
const cmp = (a, b) => (collKo ? collKo.compare(a, b) : a < b ? -1 : a > b ? 1 : 0);
export function bibliography(recs, opt = {}) {
  const uniq = once(recs);
  const lit = (types) => uniq.filter((r) => types.includes(r.type)).sort((a, b) => {
    const A = (a.authors || [])[0] || a.title || '', B = (b.authors || [])[0] || b.title || '';
    return (isKo(A) ? 0 : 1) - (isKo(B) ? 0 : 1) || cmp(A, B) || cmp(String(a.year || ''), String(b.year || '')) || cmp(a.title || '', b.title || '');
  });
  const dayKey = (r) => (/(\d{4})\. (\d{1,2})\. (\d{1,2})\./.exec(r.date || '') || []).slice(1).map((x) => String(x).padStart(2, '0')).join('');
  const groups = [
    ['단행본', lit(['book'])],
    ['논문', lit(['article', 'chapter', 'thesis'])],
    ['기타 자료', uniq.filter((r) => r.type === 'bill' || r.type === 'misc')],
  ];
  if (opt.cases) {
    groups.push(['판례', [...uniq.filter((r) => r.type === 'ccase').sort((a, b) => cmp(dayKey(a), dayKey(b))), ...uniq.filter((r) => r.type === 'case').sort((a, b) => cmp(dayKey(a), dayKey(b)))]]);
    groups.push(['법령', uniq.filter((r) => r.type === 'statute').sort((a, b) => cmp(statuteText(a), statuteText(b)))]);
  }
  return groups.filter(([, list]) => list.length).map(([name, list]) => ({ name, items: list.map((r) => ({ rec: r, text: full(r, { list: true }) })) }));
}
export const bibliographyText = (recs, opt = {}) => bibliography(recs, opt).map((g) => `[${g.name}]\n${g.items.map((x) => x.text).join('\n')}`).join('\n\n');

// The box over a citation in the reader (part of the Reader, reader.js): a cited 헌재 decision, court judgment or article of
// a law opened over the page — its text, history, related bills and reasoning, one box leading to another — and what is
// copied of a passage, with its citation.
import { ICON, citeWords, clamp, el, esc, unreached, wholeOld } from './reader.js';
import { pageItems } from './pdfkit.js';
import { isSurnameStart, personName } from './naming.js';
import * as hjq from './hjq.js';
import { COPY_NO, askAgain, caseLawNote, caseView, cite, citeCopy, judgmentView, linkCases, missingCites, missingView, oldBand, scanCases, struck, wireCase } from './cases.js';
import * as bills from './bills.js';
import * as lawsMod from './laws.js';
import { artLabel, articleQuery, corners, courtCite, courtQuery, dateText, fileWay, lawGoKr, ownWay, paras, pendingArt, pendingParas, scanCourtCases } from './laws.js';

// What a footnote points to besides cases and articles, for linkCases: the title of a paper it cites → { i, len, attr, cited:
// { title, by: [names], y, book } }, and an earlier note of this paper (앞의 글(주 31), 위의 글) → { i, len, attr, note: { no, by, y, book } }
// (no: 0 where none is given: by's last book, or paper, of the year y before this note, or with no by the note just before). By their form alone: nothing is looked up.
const HAN = '\\u3400-\\u9FFF\\uF900-\\uFAFF', NAME = `(?:[가-힣]{2,4}|[가-힣](?: [가-힣]){1,2}|[${HAN}]{2,4})`;
const AND = '\\s*[·ㆍ・･‧⋅∙․,/]\\s*', NAMES = `${NAME}(?:${AND}${NAME})*`, MORE = '(?:\\s*외\\s*(?:\\d*\\s*[인명])?)?(?:\\s+(?:저|편|역|교수|박사))?';
const BY = new RegExp(`(?<![가-힣${HAN}])(${NAMES})${MORE}\\s*(?:\\([^()]{0,14}\\))?\\s*[,:]?\\s*$`);
// (제30집 제1호 · 第30輯 · 30(1) · 30-1, : the journal's issue after its name; not 법률 제1234호, 판례집 26-2,)
// (제4 0집: a figure broken at a line's end)
const ISSUE = '(?:(?:제|第)?\\s*\\d(?: ?\\d){0,3}\\s*(?:[-–]\\d+\\s*)?(?:권|집|호|卷|輯|號|\\(\\d)|\\d{1,3}[-–]\\d{1,2}(?=\\s*,))', VENUE = `(?!(?:법률|대통령령|[^,;]*(?:령|규칙|조례|고시|훈령|예규|의안|의안번호)) ?(?:제|第)|[^,;]*(?:판례집|공보))[^,;“”"「」『』\\d]{2,40}?`;
const IN_JOURNAL = new RegExp(`^\\s*[,.]?\\s*(?:[『「《〈<][^』」》〉>]{2,40}[』」》〉>]|${VENUE})\\s*,?\\s*${ISSUE}`), THESIS = /^\s*,?\s*[^,;]{0,30}학위\s*논문/;
const PRINTED = /\d\s*(?:권|집|호|면|쪽|卷|輯|號|頁|面)|학위\s*논문|\bpp?\.\s*\d|(?:19|20)\d{2}/, PRESS = /신문|일보|뉴스|https?:|www\./;
// A quotation is a title when a journal's issue or a thesis stands after it, or an author and a comma before it; one whose
// bracket runs on into the sentence (“…”(45면)고 한다), or holds a page and no year, is what someone said. Nor is a newspaper's
// article a paper: its name before the title (가상일보, “…”), or the day it came out after it (2023. 5. 2.자)
const RAN_ON = /^\s*\((?:[^()]|\([^()]*\))*\)(?:(?!에서|참[조고]|등(?![가-힣]))[가-힣]|\s+(?:이?라?고|이?라[는며]?)(?:\s|$))/, REPORTS = /^\s*[,(]?\s*(?:[『「《〈<]?[^,;()『「]{0,24}(?:판례집|공보)|(?:같은|동|위|이|그)\s*(?:조|항|법|령|규칙)\s)/, OF_DAY = /^\s*[,(]?\s*(?:19|20)\d{2}\.\s*\d{1,2}\.\s*\d{1,2}\s*(?:\.|일?자)/;
const PAPERS = /(?:신문|일보|뉴스|방송|통신|타임[스즈])\s*,?\s*(?:(?:19|20)\d{2}\.[\d.\s]*자?)?\s*,?\s*$|\d\.?\s*자\s*,?\s*$/, WROTE = /[,:]\s*$|\((?:19|20)\d{2}[^()]{0,6}\)\s*$/;
function isTitle(q, before, after) {
  if (RAN_ON.test(after) || PAPERS.test(before)) return false;
  const inside = after.replace(/^\s*\(/, '');
  if ((IN_JOURNAL.test(inside) && !REPORTS.test(after)) || THESIS.test(inside)) return true;
  const who = namesOf(before).at(-1) || '';
  return !!who && WROTE.test(before) && !(/^[가-힣]{4}$/.test(who) && /[은는]$/.test(who)) && !/^(?:이른바|예컨대|다만|또한|특히|그러나)$|(?:부|처|청|위원회)$/.test(who)
    && !OF_DAY.test(after) && !/^\s*,?\s*(?:즉|다만|그리고|또는|및)\s/.test(after) && !/다\.?$/.test(q) && !(/^\s*\(/.test(after) && !/^\s*\([^)]*(?:19|20)\d{2}/.test(after));
}
const BARE = new RegExp(`(?:^|[;.:]\\s+|[은는여로]\\s+)(${NAMES}${MORE}(?:\\([^()]{0,14}\\))?,\\s*)(?!\\s|[“「『][^”」』]*[”」』]\\s*,)((?:(?!\\d\\s*[면쪽]|,\\s*(?:19|20)\\d{2}|다\\)?\\.\\s)(?:[^;“”"「」『』]|“[^;“”]{1,40}”|「[^;「」]{1,40}」)){6,160}?)(?:,|(?<=[가-힣)-])\\.)\\s*(?=(?:${VENUE}|[『「《〈<][^』」》〉>]{2,40}[』」》〉>])\\s*,?\\s*${ISSUE})`, 'g');
const NOT_NOTE = '(?!\\s*(?:\\d|시간|일|회|차|년|개|명|주|면|쪽|장|편))';
// (학위논문 and 앞서 are words of their own)
const BACK = new RegExp(`(?:(?<![가-힣${HAN}])(?:(?:앞의|앞|위의|위|같은)(?!\\s*서)|전게|상게|前揭|上揭)\\s*(글|논문|책|저서|서|書|論文)(?![가-힣])\\s*(?:,?\\s*[(（]?\\s*(?:앞의\\s*|위\\s*)?(?:각주|주|註|脚註)\\s*(\\d{1,4})\\s*\\)?${NOT_NOTE}[)）]?)?)|(?<![가-힣\\d])(?:각주|주|註|脚註|supra note)\\s*(\\d{1,4})${NOT_NOTE}(?:\\)(?![가-힣]))?`, 'gi');
const ownScript = (t) => new RegExp(`[가-힣${HAN}]`).test(t) && !/[\u3041-\u3096\u30A1-\u30FA]/.test(t) && t.replace(/[^\p{L}]/gu, '').length > 2;
// (대법원은 “…”: said by a court, no title. 판결의 각주 4, 304 U.S. 144, 각주 4: a note of the work cited, not of this paper)
const SAID = /(?:헌재|헌법재판소|대법원|법원|재판부|판례|학설|통설|견해)(?:은|는|이|가)?\s*$/, OF_WORK = /(?:[면쪽]\s*,?\s*(?:의\s*|중\s*|각주\s*\d+\s*,\s*)?|\((?:각주|주)\s*\d+\s*\)\s*,\s*|(?:판결|결정|논문|글|책)의\s*|[A-Za-z]{3}[^가-힣]*)$/;
// (제 권 제 호: a file whose signs and figures stand apart from the words)
const JUMBLED = /^\s*(?:[–:,)⋅]|\d+ ,)|(?<![가-힣])제\s+(?:권|호|집)/;
// (이에 관하여, 홍길동, “…”: a word before the names is none of them)
const namesOf = (t) => ((BY.exec(t) || [])[1] || '').split(new RegExp(AND)).filter((n, i, l) => n && (i === l.length - 1 || !/^[가-힣]+$/.test(n) || isSurnameStart(n) && !/(?:는|으로|견해로|컨대)$/.test(n)));
// the words of a foreign name before 앞의 글 (Baker, Donald I., · Hausmann & Queisner,)
const foreign = (t) => (/[^가-힣\u3400-\u9FFF\uF900-\uFAFF\d;:()[\]“”"「」『』]*,\s*$/.exec(t)?.[0].replace(/^.*\p{L}{4}\.\s/u, '').match(/\p{Lu}[\p{L}'’-]+/gu) || []);
// a line that begins an entry of a printed list of works → { by ('': the one above, ______ or ―), y (홍길동. 2014. “…”), len (how
// long the two stand there) }, or null
const ENTRY = new RegExp(`^\\s*(${NAMES})${MORE}\\s*(?:\\([^()\\d]{0,14}\\)\\s*)?(?:,|\\.?\\s*\\(?((?:19|20)\\d{2})[a-z]?\\)?\\s*[.,])`), SAME = /^\s*(?:[-_―—–─]+\s*,?|,)\s*(?=[“"「『가-힣])/;
export function entryBy(line) {
  const [same] = SAME.exec(line) || [], [own, by, y = ''] = !same && ENTRY.exec(line) || [];
  return same ? { by: '', y: '', len: same.length } : own && isSurnameStart(personName(by.split(new RegExp(AND))[0]) || '') ? { by, y, len: own.length } : null;
}
// A web address, and what has an address of its own by its number (a bill, 304 U.S. 144, BVerfGE 40, 88) → [{ i, len, url | ask }].
// A space may be a line's end inside an address: it goes on only where that is plain, and one that may be cut short is no link.
const PIECE = "(?:(?!https?://|[,;:](?:www\\.|(?:19|20)\\d\\d[.-]\\d))[A-Za-z0-9._~:/?#@!$&'*+,;=%-])+";
const ADDRESS = new RegExp(`(?:(?<![\\w/=&?%-])https?://|(?<![\\w./@=-])www\\.) ?${PIECE}`, 'gi'), MORE_OF_IT = new RegExp(`^ (${PIECE})`);
const NOT_OF_IT = /^ (?:https?:|www\.|(?:19|20)\d\d(?:\.(?![A-Za-z])| ?년|-\d\d?-\d\d?(?![\w/-])|[,)\]>]))/i;
const DAY = '(?:19|20)\\d\\d ?[.년] ?\\d\\d? ?[.월] ?\\d\\d?(?!\\d)(?: ?[.일])?';
const HOST = /^https?:\/\/(?!www\.[^./]+(?:[:/?#]|$))(?![^/?#]*\.(?:local|localhost|internal|intranet|lan|home|corp|arpa)(?:[:/?#]|$))(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i;
// (a word with a stroke that is as well one of the text: and/or, Kim/Lee, A/HRC/22/53, COVID-19, 5/1/2023, R&D, pp.12-15)
const OWN_WORD = /^(?:[A-Za-z]+(?:\/[A-Za-z]+)+|[A-Z][A-Z\d]*(?:[/-][A-Z\d]+)+|\d{1,4}\/\d\d?\/\d{1,4}|[A-Z]+&[A-Z]+|[A-Za-z]+\?|pp?\.\d.*)[.,]?$/;
function goesOn(raw, w) {   // whether the word after the space is more of the address; null: not sure
  if (/[,;:!']$/.test(raw)) return false;
  if (OWN_WORD.test(w)) return null;
  if (/\.$/.test(raw)) return (/[^:/]\//.test(raw) ? /^[a-z0-9-]+[/?]/ : /^[a-z0-9-]+(?:\.[A-Za-z]{2,}|[/?])/).test(w) || (/^[a-z0-9]/.test(w) ? null : false);
  if (/[/=&?%_#]|\.(?:html?|php|aspx?|pdf|do|jsp)\b|^\.[a-z]/.test(w) || /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])[\w-]{12,}/.test(w) || (/(?:\/|-[^/]*)$/.test(raw) && /^[a-z\d]+(?:-[a-z\d]+){2}/i.test(w))) return true;
  if (/[/_=&?%#-]$/.test(raw) && /^(?=.*\d)[A-Za-z0-9-]{5,}[.,]?$/.test(w) || /[A-Z\d_]{12}$/.test(raw) && /^(?=\d*[A-Z])(?=[A-Z]*\d)[A-Z\d]{4,}[.,]?$/.test(w)) return true;
  return /^[A-Za-z0-9-]/.test(w) ? null : false;
}
// what stands right after it: a mark that ends it, or a word said of it (를, 참조, 최종검색일). Anything else may be more of it.
const SAID_OF_IT = /^ ?(?:(?:에서?|으?로)[는도의]?|의|을|를|은|는|이|가|와|과|및|등|도|이?라[는고]|참[조고]|최종|(?:최종)?(?:검색|방문|접속|확인|열람)(?:일자?)?)(?![A-Za-z가-힣/%?=&#_-]|\.[A-Za-z])/;
const MORE_AFTER = /^(?:[([](?:[\w-]*[)\]]|[^()[\]\s]*[)\]][\w/?#%=&-])| ?[가-힣([][^\s:]*\.(?:pdf|hwpx?|docx?|html?)\b)/i;
function endsThere(raw, after, cut) {
  const open = /[=&?%_-]$/.test(raw);
  if (!after) return !open && (!cut || /[.,;]$/.test(raw));
  if (/^[가-힣]/.test(after) || (open || /[^:/]\/.*\/$/.test(raw)) && /^ [가-힣]/.test(after)) return SAID_OF_IT.test(after);
  return /^[\s,;:)\]}>〉》」』"”’<([、。，；：＜＞（）]/.test(after) && !MORE_AFTER.test(after) && !(raw.endsWith('_') && /^ ?\(/.test(after)) && !/\.\.$/.test(raw);
}
function webLinks(t, cut) {
  const out = [];
  let from = 0;
  for (const m of t.matchAll(ADDRESS)) {
    if (m.index < from) continue;
    let raw = m[0], on = true;
    while (on) {
      const rest = t.slice(m.index + raw.length), next = NOT_OF_IT.test(rest) ? null : MORE_OF_IT.exec(rest);
      on = next ? goesOn(raw, next[1]) : false;
      if (on) raw += next[0];
    }
    from = m.index + raw.length;
    const shown = raw.replace(/[.,;:!'*]+$/, ''), url = shown.replace(/ /g, '').replace(/^www/i, 'http://$&');
    if (on === false && endsThere(raw, t.slice(from), cut) && !/%(?![0-9a-f]{2})/i.test(url) && HOST.test(url)) out.push({ i: m.index, len: shown.length, url });
  }
  const add = (m, no, url) => out.push({ i: m.index + m[0].length - no.length, len: no.length, url });
  for (const m of t.matchAll(/의안 ?번호 ?[:：]? ?(?:제 ?)?((2\d)-?(\d{5}))(?!\d)/g)) add(m, m[1], `https://opinion.lawmaking.go.kr/gcom/nsmLmSts/out/${m[2]}${m[3]}/detailRP`);
  // (volume 583 on: not there yet. 'cert. denied, 520 U.S. 1210': no judgment. '10 US 100달러')
  for (const m of t.matchAll(/(?<![\w.-]|(?:denied|granted|dismissed),? )(\d{1,3}) ?U(?:\. ?S\.? ?(?:\(\d+ [A-Z][a-z]+\.?\) ?)?|S\.? ?(?=\d+ ?[,;(]))(\d{1,4})(?!\d)/g)) if (+m[1] && +m[1] < 583) add(m, m[0], `https://www.govinfo.gov/content/pkg/USREPORTS-${+m[1]}/pdf/USREPORTS-${+m[1]}-${+m[2]}.pdf`);
  let last = null;   // (BVerfGE 3, 377, 381; 18, 241, 255)
  for (const m of t.matchAll(/(BVerfGE |; ?)((\d{1,3}), ?(\d{1,3}))(?!\d| ?[면쪽])/g)) {
    if (m[1][0] === ';' && !(last != null && /^[\d\s,.()f/-]*$/.test(t.slice(last, m.index)))) continue;
    last = m.index + m[0].length;
    add(m, m[1][0] === ';' ? m[2] : m[0], `https://www.servat.unibe.ch/dfr/bv${m[3].padStart(3, '0')}${m[4].padStart(3, '0')}.html`);
  }
  // (an interpretation of 법제처: by its number, and its day where one is printed. 의견제시 has numbers of the same form)
  for (const m of t.matchAll(new RegExp(`법제처((?:[\\s,]|법령|해석례?|안건번호|질의|회신|${DAY})*)(\\d\\d-\\d{4})(?![\\d-])(?:[\\s,(]*(${DAY})|(?![\\s,(]*(?:19|20)\\d\\d))`, 'g'))) {
    const part = t.slice(m.index).split(';')[0], days = (m[1] + (m[3] || '')).match(new RegExp(DAY, 'g')) || [];
    if (days.length < 2 && !/의견/.test(part)) out.push({ i: m.index + 3 + m[1].length, len: 7, ask: { no: m[2], date: (days[0] || '').match(/\d+/g)?.map((n) => `${+n}.`).join(' ') || '' } });
  }
  return out;
}
export function noteLinks(raw, no, cut = 0) {   // (cut 1: its last word may go on where it was not found; 2: a scan, where one letter misread is another address)
  const t = corners(raw), out = [];
  const add = (i, len, more) => { if (!out.some((x) => i < x.i + x.len && i + len > x.i)) out.push({ i, len, attr: `data-cited="${out.length}"`, ...more }); };
  const work = (i, title, before, after, book = false) => {
    title = title.replace(/[\s,.]+$/, '');
    if (SAID.test(before) || JUMBLED.test(title)) return;
    const part = before.slice(before.search(/[^;]*$/)), y = (/(?<!\d)(?:19|20)\d{2}(?!\d)/.exec(after.split(/[;“"]/)[0]) || [''])[0];
    if (ownScript(title)) add(i, title.length, { cited: { title: title.replace(/\s+/g, ' '), by: namesOf(part), y, book } });
  };
  for (const m of t.matchAll(/“((?:[^“”]|“[^“”]*”){4,200})”|"([^“”"]{4,200})"/g)) {
    const before = t.slice(0, m.index), after = t.slice(m.index + m[0].length), next = after.split(/[;“"]/)[0].slice(0, 160);
    if ((!before.trim() || /[,:;.)]\s*$/.test(before) || namesOf(before).length) && (/^\s*(?:[,.(『「<〈《]|$)/.test(after) || /[,.]\s*$/.test(m[1] || m[2])) && PRINTED.test(next) && !PRESS.test(next) && isTitle(m[1] || m[2], before, after)) work(m.index + 1, m[1] || m[2], before, after);
  }
  for (const m of t.matchAll(/「((?:[^「」]|「[^「」]*」){2,200})」|『([^『』]{2,200})』/g)) {
    const before = t.slice(0, m.index), after = t.slice(m.index + m[0].length), paper = IN_JOURNAL.test(after) || THESIS.test(after);
    // (after a paper's title the same signs hold its journal)
    if (new RegExp(`^\\s*,?\\s*${ISSUE}`).test(after) || out.some((x) => x.i < m.index && x.i + x.len > m.index - 6)) continue;
    if (paper) work(m.index + 1, m[1] || m[2], before, after);
    else if (namesOf(before).length && /^\s*[,(]/.test(after)) work(m.index + 1, m[1] || m[2], before, after, true);
  }
  BARE.lastIndex = 0;
  for (let m; (m = BARE.exec(t));) {
    if (isSurnameStart(personName(namesOf(m[1])[0]) || '')) work(m.index + m[0].indexOf(m[1]) + m[1].length, m[2], m[1], t.slice(m.index + m[0].length));
    else BARE.lastIndex = m.index + 1;   // (a word and a comma: a name may stand after it)
  }
  for (const m of t.matchAll(BACK)) {
    const before = t.slice(0, m.index), here = before.slice(before.search(/[^;]*$/));
    // (45면 각주 12, 앞의 논문, 각주 3 재인용: a note of the work cited, not of this paper; so is any number this note has not come after)
    const its = !/[(（]/.test(m[0]) && /^\s*(?:에서\s*)?재인용/.test(t.slice(m.index + m[0].length)), n = its ? 0 : +(m[2] || m[3] || 0);
    if (m[3] && (its || !/^supra/i.test(m[0]) && OF_WORK.test(before)) || n >= no) continue;
    const near = /^(?:위|상게|같은|上揭)/.test(m[0]);
    if (!n && near && (/[^\s;]/.test(here) ? out.some((x) => x.i < m.index) : out.length)) continue;   // (the work meant stands in this note)
    const names = namesOf(here), who = names.length ? names : foreign(here), by = n || near ? [] : who;
    const y = (/^\s*[(（]\s*((?:19|20)\d{2})\s*[)）]/.exec(t.slice(m.index + m[0].length)) || /\(((?:19|20)\d{2})\)\s*,?\s*$/.exec(here) || [])[1] || '';
    if (n || near || by.length) add(m.index, (its ? m[0].slice(0, m[0].lastIndexOf(m[1]) + m[1].length) : m[0].trimEnd()).length, { note: { no: n, by, who, y, book: /[책서書]$/.test(m[1] || '') } });
  }
  if (cut < 2) for (const { i, len, ...to } of webLinks(t, cut)) add(i, len, to);
  return out;
}

const says = (text, name) => text.replace(/\s/g, '').includes(name.replace(/\s/g, ''));
// whether a note cites a work of these authors: a book for 앞의 책, a paper for 앞의 글, of that year where one is given. A work
// stands there too after their names in a form that is not read as a citation (a sign lost, no journal, a foreign name); any: of
// the other kind too
function namesWork({ no, text }, { by, y, book, any }) {
  const t = corners(text), plain = (n) => n.replace(/\s/g, '');
  const his = noteLinks(text, no).filter(({ cited: c }) => c && by.every((n) => c.by.map(plain).includes(plain(n))));
  if (his.length && !any) return his.some(({ i, cited: c }) => (book ? c.book : !c.book || t[i - 1] === '「') && (!y || c.y === y));
  const work = new RegExp(`(?<![A-Za-z]|[가-힣](?=[가-힣]))${[...plain(by.at(-1))].join('\\s*')}(?![A-Za-z])[^,(가-힣]{0,30}${MORE}\\s*(?:\\([^()]{0,14}\\)\\s*)?[,:](?![^\\d가-힣“"「『]{0,30}${BACK.source})(?<its>.*)$`, 's');
  return t.split(';').some((c) => {
    const { its } = work.exec(c)?.groups || {};
    return its && /[\d“"「『]/.test(its) && its.replace(/[^\p{L}]/gu, '').length > 5 && !(book && new RegExp(ISSUE).test(its)) && c.includes(y) && by.every((n) => says(c, n));
  });
}
// where a note asked for ({ who }) points on to: one that names them and no work of theirs, or no work at all (자세히는 홍길동, 앞의
// 책, 20면 이하 참조). One with another work in it, or with what may be one (a year, a title's signs, foreign words, a second part),
// is the note meant
function pointsOn({ no, text }, links, ask) {
  const his = ask.who.length && links.find((x) => x.note && ask.who.every((n) => x.note.who.includes(n)));
  if (his && !namesWork({ no, text }, { ...ask, by: ask.who })) return his.note;
  const [link, more] = links;
  if (!link?.note || more) return null;
  const rest = [`(${link.note.y || '-'})`, ...link.note.who].reduce((t, own) => t.replace(own, ''), corners(text.slice(0, link.i) + text.slice(link.i + link.len)));
  return /[;“”"「」『』《》〈〉]|(?:19|20)\d{2}|[A-Za-z]{3}/.test(rest) ? null : link.note;
}

export class ReaderCite {
  // the box over the page for a cited 헌재 decision, court judgment or article; a case number in it opens that one, ‹ goes back
  // (said: the words of the page about it: quoted.js)
  refPop(c, x, y, said) {
    if (c.kind === 'cited') { this.printedGo(c, x, y); return; }
    this.noteTrail = []; this.noteFrom = { x, y }; this.noteSide = null;
    // (an article the paper cites as it read before — 구 …법, "(… 개정되기 전의 것)" — keeps that: the box says the text is today's)
    this.noteShow(c.kind === 'art' ? { kind: 'art', ref: { law: c.law, art: c.art, sub: c.sub, para: c.para, item: c.item || 0, old: c.old || '', oldcon: c.oldcon || '', ctx: c.ctx || '' } } : { kind: c.kind, no: c.kind === 'court' ? c.ref || c.no : c.no, ...(said && { said }) });
  }
  noteForward(to, link) {
    const n = this.$('.rd-note'), body = n.querySelector('.note-t'), v = this.noteView;
    const ref = v.kind === 'footnote' ? { kind:v.kind, no:v.no, text:v.text, page:v.page, y:v.y, cut:v.cut, fail:v.fail, ...(v.rect ? {rect:v.rect} : {}) } :
      { kind:v.kind, no:v.no, ref:v.ref, review:v.review, said:v.said };
    const entry = { ref };
    // Preserve form choices, expanded opinions and the exact scroll position.
    // An unfinished lookup needs a fresh view if its response arrives offscreen.
    const busy = v.pending || body.querySelector('[aria-busy="true"],button:disabled') ||
      [...body.querySelectorAll('[role=status],.aj-wrap,.law-list')].some(el =>
        /(?:조회 중|확인하고 있습니다|검색 중|불러오는 중)…/.test(el.textContent));
    if (!busy) {
      const top = body.getBoundingClientRect().top;
      entry.frame = {
        view:v, nodes:[...n.childNodes], click:n.onclick, body, link,
        anchor:link.getBoundingClientRect().top - top, y:body.scrollTop,
        panes:[...body.querySelectorAll('.op-pair p,.law-diff,.law-list')].map(p => [p,p.scrollTop,p.scrollLeft])
      };
    }
    this.noteTrail.push(entry);
    // Older entries retain just the lookup and the review pagination.
    if (this.noteTrail.length > 3) delete this.noteTrail[this.noteTrail.length-4].frame;
    this.noteShow(to);
  }
  noteBack() {
    const entry = this.noteTrail.pop();
    if (!entry) return;
    if (!entry.frame) { this.noteShow(entry.ref); return; }
    const n = this.$('.rd-note'), f = entry.frame;
    this.noteView = f.view;
    n.replaceChildren(...f.nodes); n.onclick = f.click;
    n.classList.toggle('foot-view',f.view.kind === 'footnote');
    const dock = this.root.classList.contains('legal-side'), button = n.querySelector('[data-act="dock"]');
    if (button) {
      button.hidden = !!(this.o.comparison || this.endCompare);
      button.setAttribute('aria-pressed',String(dock));
      button.textContent = dock ? '띄우기' : '나란히';
    }
    this.notePlace();
    for (const [p,y,x] of f.panes) { p.scrollTop = y; p.scrollLeft = x; }
    f.body.scrollTop = f.y;
    if (f.link.isConnected) {
      // Docking or rotating the tablet can change every line above the link.
      const delta = f.link.getBoundingClientRect().top - f.body.getBoundingClientRect().top - f.anchor;
      if (Math.abs(delta) > 1) f.body.scrollTop += delta;
      f.link.focus({ preventScroll:true });
    }
  }
  noteShow(v) {
    this.noteView = v;
    const n = this.$('.rd-note');
    if (v.kind !== 'footnote' && !this.o.comparison && !this.endCompare && this.keep('card')) this.root.classList.add('legal-side');   // (as the last one was read)
    n.classList.add('case');
    n.classList.toggle('foot-view',v.kind==='footnote');
    // (a footnote that may go on past what was read says so, apart from its words: the note text and what is copied do not carry it)
    const cut = v.kind === 'footnote' ? this.footCutHtml(v) : '';
    n.innerHTML = `<div class="note-h">${this.noteTrail.length ? `<button class="ib" data-act="back" aria-label="뒤로">${ICON.back}</button>` : ''}<b></b><button class="dock-btn" data-act="dock" aria-pressed="${this.root.classList.contains('legal-side')}">${this.root.classList.contains('legal-side') ? '띄우기' : '나란히'}</button><button class="ib" data-act="copy" aria-label="복사">${ICON.copy}</button><button class="ib" data-act="x" aria-label="닫기">${ICON.close}</button></div>${cut}<div class="note-t"></div>`;
    const head = n.querySelector('.note-h b'), body = n.querySelector('.note-t');
    if (v.kind === 'footnote') {
      head.textContent='각주 '+v.no;
      // Citations in a local footnote open in the same pane. Keep the
      // original text for copying, including its historic qualifiers.
      body.innerHTML=this.noteHtml(v); v.copy=v.text;
      if (this.o.comparison || this.endCompare) {
        const close=el('button','note-return'); close.type='button';
        close.textContent='본문으로 돌아가기';close.dataset.act='x';n.append(close);
      }
      const b=n.querySelector('[data-act="dock"]');
      b.dataset.act='source'; b.removeAttribute('aria-pressed'); b.textContent='원문 위치';
    }
    else if (v.kind === 'case') { head.textContent = '헌재 ' + v.no; v.copy = '헌재 ' + v.no; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.caseFill(v, head, body); }
    else if (v.kind === 'court') { head.textContent = v.copy = v.no.replace(/\d{4}-\d\d-\d\d/, bills.dateText); body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.courtFill(v, head, body); }
    // (an old constitution's article is headed as the paper names it: 1972년 헌법 제40조)
    else { const w = v.ref.oldcon ? null : wholeOld(v.ref); const t = `${v.ref.oldcon ? v.ref.oldcon.replace(/\(.*$/, '') : w ? '구 ' + w.name : (v.ref.old ? '구 ' : '') + v.ref.law} ${artLabel(v.ref)}${v.ref.para ? ` 제${v.ref.para}항` : ''}${v.ref.item ? ` 제${v.ref.item}호` : ''}`; head.textContent = t; v.copy = t; body.innerHTML = '<p class="cs-wait">불러오는 중…</p>'; this.artFill(v, head, body); }
    const dock = n.querySelector('[data-act="dock"]');
    if (dock && (this.o.comparison || this.endCompare)) dock.hidden = true;
    if (this.o.onCiting && (v.kind === 'case' || v.kind === 'court')) {
      const citing = el('button','note-citing');
      citing.type = 'button';
      citing.textContent = '내 책장에서 인용 논문 검색';
      citing.onclick = () => this.o.onCiting(v.kind,v.no);
      const open = this.o.onCaseFile?.(v), here = open && el('button','note-citing');
      if (here) { here.type = 'button'; here.textContent = '책장에서 열기'; here.onclick = open; n.append(here); }
      n.append(citing);
    }
    n.onpointerdown = (e) => { this.noteDown = [e.clientX, e.clientY]; };
    n.onclick = (e) => {
      // (the mouse drawn along its words, to choose them, and let go on it: not a press)
      const link = e.target.closest('[data-case],[data-court],[data-art],[data-cited],a.case-ln'), [x, y] = this.noteDown || [];
      if (link && e.detail && Math.hypot(e.clientX - x, e.clientY - y) > 10) { e.preventDefault(); return; }
      const go = (to) => this.noteForward(to, link);
      const ln = e.target.closest('[data-case]');
      if (ln) { if (!(v.kind === 'case' && v.no === ln.dataset.case)) go({ kind: 'case', no: ln.dataset.case, said: this.saidIn(v) }); return; }
      const lc = e.target.closest('[data-court]');
      if (lc) { if (!(v.kind === 'court' && v.no === lc.dataset.court)) go({ kind: 'court', no: lc.dataset.court, said: this.saidIn(v) }); return; }
      const la = e.target.closest('[data-art]');
      if (la) { const r = articleQuery(la.dataset.art); if (r) go({ kind: 'art', ref: { ...r, old: la.dataset.old || '', by: la.dataset.by || '', caseDate: la.dataset.caseDate || '' } }); return; }
      const lw = e.target.closest('[data-cited]');
      if (lw) { this.citedGo(v, lw); return; }
      // (the court's search: the number copied on the way, to paste there; the link opens as it is)
      const cn = e.target.closest('[data-copy-no]'); if (cn) { this.copy(cn.dataset.copyNo, COPY_NO); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'source' && v.kind === 'footnote') { this.hideNote(true); this.jumpFoot(v); return; }
      if (b.dataset.act === 'dock') {
        // A citation in a comparison must not close the other paper.
        if (this.o.comparison || this.endCompare) return;
        const dock = this.keep('card', this.root.classList.toggle('legal-side'));
        b.setAttribute('aria-pressed',String(dock)); b.textContent=dock ? '띄우기' : '나란히';
        this.notePlace(); this.focusPages(); return;   // (beside it the paper is read on: the reading keys are the pages')
      }
      if (b.dataset.act === 'back') { this.noteBack(); return; }
      if (b.dataset.act === 'again' && v.kind === 'footnote') { this.footAgain(v); return; }   // (the next column or page read once more)
      // (a decision's copy is its full form, read when tapped: its 판례집 book may have come since it was shown)
      if (b.dataset.act === 'copy') this.copy(typeof v.copy === 'function' ? v.copy() : v.copy, v.note ? v.note() : '');
      this.hideNote(b.dataset.act === 'x');
    };
    this.notePlace();
  }
  // (a note whose last line runs to the edge may go on in the next column or page. When what follows could not be read — or a
  // scan has no word whether it goes on — the box says so in a line of its own, outside the footnote's words: copying the
  // note, by its button or through what noteHtml gives, never includes it. 다시 읽기 only where reading it failed)
  footCutHtml(v) {
    if (!v || v.kind !== 'footnote' || !v.cut) return '';
    return `<div class="note-cut" role="status"><span>${esc(`각주 ${v.no} · 이어지는 부분 확인 필요`)}</span>${v.fail ? '<button type="button" class="note-again" data-act="again">다시 읽기</button>' : ''}</div>`;
  }
  async footAgain(v) {
    if (!v || v.kind !== 'footnote' || v.busy) return;
    v.busy = true;
    const btn = this.$('.rd-note [data-act="again"]');
    if (btn) { btn.disabled = true; btn.textContent = '다시 읽는 중…'; }
    try {
      const q = v.page, pg = this.pages[q];
      let p = pg, note = p?.items ? this.notesOf(p).notes.find((x) => x.no === v.no) : null;
      if (!note && pg) {
        const r = await pageItems(this.doc, q, pg.pdfPage);
        p = { n: q, items: r.page, pdfPage: r.pdfPage };
        note = this.notesOf(p).notes.find((x) => x.no === v.no);
      }
      if (!note) { if (this.noteView === v) { v.busy = false; btn && (btn.disabled = false, btn.textContent = '다시 읽기'); } return; }
      note.whole = undefined;   // (a fresh reading of the columns and pages that follow)
      const text = await this.wholeNote(p, note);
      if (this.noteView !== v) return;
      v.busy = false; v.text = text; v.cut = note.cut; v.fail = note.cutFail;
      this.noteShow(v);   // (its links, words and this line made afresh; still outside the copied words)
    } catch (e) {
      if (this.noteView === v) { v.busy = false; if (btn) { btn.disabled = false; btn.textContent = '다시 읽기'; } this.o.toast?.('이어지는 부분을 다시 읽지 못했습니다', 3600); }
    }
  }
  // (a judgment opened from a note's box: the note, and the page it is on)
  saidIn(v) {
    if (v.kind !== 'footnote') return undefined;
    const page = this.pages[v.page]?.flat || this.texts?.[v.page] || '';
    return { text: `${page}\n${v.no}) ${v.text}`, at: page.length + 1 };
  }
  standAtSaid(body, v, d) { if (v.said) import('./quoted.js').then((m) => m.show(body, d, v.said), () => {}); }
  noteHtml(v) {
    const links = () => noteLinks(v.text,v.no,this.ocr?.[v.page] ? 2 : v.cut), t = v.text;
    for (const x of links()) if (x.url && /^(?:http|www)/i.test(t.slice(x.i))) { const a = t.slice(x.i,x.i+x.len); v.text = v.text.replace(a,() => a.replace(/ /g,'')); }   // (an address broken over a line's end is shown and copied whole)
    v.links=links(); return linkCases(v.text,'paper',null,'','',v.links.filter(this.opens,this));
  }
  // (a paper; a book only when it is on the shelf; an earlier note; an interpretation once its text is read and is the one named)
  opens({cited:c,ask:a}) { return a ? !!this.interpOf(a) : !c || !!this.o.onCited && (!c.book || this.o.onShelf(c)); }
  interpOf(a) {
    const all = this.interps ||= new Map(), k = `${a.no} ${a.date}`;
    if (!all.has(k)) {
      all.set(k, null);
      this.o.interp?.(a).then((row) => {
        if (!row || this.dead) return;
        all.set(k, row);
        for (const p of this.pages) if (p.tl && p.casesSrc && p.flat?.replace(/\s/g, '').includes(a.no)) this.casesFor(p, p.casesSrc, true);
        const v = this.noteView;
        if (v?.kind === 'footnote' && v.text.includes(a.no)) this.$('.rd-note .note-t').innerHTML = this.noteHtml(v);
      }, () => { all.delete(k); });
    }
    return all.get(k);
  }
  // the same pressed in the note as it is printed on the page (a second tap or click may still make it a zoom: waited for, as
  // it is after a note's number)
  async printedGo(c, x, y) {
    this.hidePop();
    const token = this.footRequest = {}, live = () => this.footRequest === token && !this.dead && !document.hidden && !this.sel;
    const lit = (on) => { for (const l of c.lines || []) l.classList.toggle('on', on); };
    lit(true);
    try {
      await new Promise((ok) => setTimeout(ok, 340));
      if (!live()) return;
      if (c.cited) { await this.o.onCited(c.cited, live); return; }
      if (c.ask) { this.o.onInterp(this.interpOf(c.ask)); return; }
      // (an address opens from the note's box: a window opened this long after the tap is one Safari may block)
      const to = await (c.url ? this.noteBefore({ no: c.no + 1, page: c.page }, { no: c.no, by: [] }, live) : this.earlierNote(c, c.note, live));
      if (!live()) return;
      if (to) { this.noteTrail = []; this.noteFrom = { x, y }; this.noteSide = null; this.noteShow(to); } else this.noNote(c.note || c);
    } finally { lit(false); }
  }
  noNote(note) { this.o.toast?.(note.no ? `각주 ${note.no}번을 확인하지 못했습니다` : '앞의 각주를 확인하지 못했습니다'); }
  // a paper the footnote cites, or the earlier note it points to
  async citedGo(v, link) {
    const { cited, note, ask } = v.links[link.dataset.cited], live = () => this.noteView === v && !this.dead;
    if (link.ariaBusy) return;
    link.ariaBusy = 'true';
    try {
      if (cited) { await this.o.onCited(cited, live); return; }
      if (ask) { this.o.onInterp(this.interpOf(ask)); return; }
      const to = await this.earlierNote(v, note, live);
      if (!live()) return;
      link.ariaBusy = null;
      if (to) this.noteForward(to, link); else this.noNote(note);
    } finally { link.ariaBusy = null; }
  }
  // the note meant; one that itself only points on (위의 책 → 홍길동, 앞의 책 → the work) is passed over for the one it leads
  // to. A note asked by its number, and a way that does not end at a work of the author named on it, stop at the first.
  async earlierNote(v, ask, live) {
    const first = await this.noteMeant(v, ask, live), who = [];
    if (ask.no) return first;
    for (let to = first, on = ask; to;) {
      const links = noteLinks(to.text, to.no);
      on = pointsOn(to, links, on);
      if (!on) return (!links.some((x) => x.note) || links.some((x) => x.cited)) && who.every((n) => says(to.text, n)) ? to : first;
      who.push(...on.who);
      to = await this.noteMeant(to, on, live);
    }
    return first;
  }
  // (홍길동, 위의 글, where the note right before is another author's: the last one that cites a paper of 홍길동, if there is one)
  async noteMeant(v, ask, live) {
    const { by, who } = ask, near = await this.noteBefore(v, ask, live);
    return near && !ask.no && who.length > by.length && !who.every((n) => says(near.text, n)) ? this.noteBefore(v, { ...ask, by: who }, live) : near;
  }
  // read page by page towards the front. The numbers fall on the way: once they pass the one asked, or rise again (another
  // chapter), there is none. Only where no paper of the author is cited at all is 앞의 글 the book of his, and the other way round
  async noteBefore(v, ask, live) {
    const { no, by } = ask;
    const meant = (n) => (no ? n.no === no : by.length ? namesWork(n, ask) : !/^\s*(?:위|같은|상게|上揭)/.test(n.text));
    let last = v.no, other = null;
    for (let q = v.page; q >= 0; q--) {
      let p = this.pages[q];
      if (!p.items) { const r = await pageItems(this.doc, q, p.pdfPage); if (!live()) return null; p = { n: q, items: r.page }; }
      this.localFoot(p, -1e4, -1e4, 0);   // (reads the page's notes, touching none)
      const all = (p.footData?.notes || []).filter((n) => n.no), notes = [];
      // (an author may be named in what goes on overleaf)
      for (const n of all) if (n.no < last) notes.push(by.length && (n.run?.end || n.on) ? { ...n, text: await this.wholeNote(p, n), of: n } : n);
      if (!live()) return null;
      const met = notes.findLast(meant), his = met || !other && by.length && notes.findLast((n) => namesWork(n, { ...ask, any: true })), n = his?.of || his;
      if (n) {
        const { W, H } = p.items;
        other = { kind: 'footnote', no: n.no, text: await this.wholeNote(p, n), cut: n.cut, fail: n.cutFail, page: q, y: n.y0 / H, rect: [n.x0 / W, n.y0 / H, (n.x1 - n.x0) / W] };
        if (met) return other;
      }
      if (all.length && !notes.length && q < v.page) return other;
      if (notes.length) last = Math.min(...notes.map((x) => x.no));
      if (no && last <= no) return other;
    }
    return other;
  }
  async caseFill(v, head, body) {
    const show = (d) => {
      if (this.noteView !== v) return;
      v.pending = !!d.pending;
      // copied: 헌재 2014. 12. 19. 2013헌다1, 판례집 26-2하, 1 (the short form is in the box's 인용, with its own copy)
      // (until its book is read, the number alone, said so — never '판례집 25-2, 398' where 25-2상 and 25-2하 differ: citeCopy)
      head.textContent = cite(d); v.copy = () => citeCopy(d).text; v.note = () => citeCopy(d).note;
      body.innerHTML = caseView(d); this.reasoningPanel(body,d); wireCase(body, d, { copy: (t, note) => this.copy(t, note), onBook: () => { head.textContent = cite(d); this.notePlace(); } });
      this.notePlace();
      if (!d.pending) this.standAtSaid(body, v, d);
    };
    let d;
    try { d = await (this.o.decision ? this.o.decision(v.no, show) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      if (this.noteView !== v) return;
      // (and the ways to read it elsewhere, as when it is not found)
      body.innerHTML = missingView(v.no, {}, {}, { failed: unreached(e, '결정 내용을') || '지금은 결정을 불러오지 못했습니다' });
      askAgain(body, () => this.caseFill(v, head, body));
      this.notePlace(); return;
    }
    // not in the court's data: what is known of it (a first number of joined cases is said so) and the ways to read it elsewhere
    // (copied: the digest's cite of it, with its day and book, when the digest has one)
    if (!d) { if (this.noteView === v) { const mc = missingCites(v.no); head.textContent = mc.short; v.copy = mc.full; body.innerHTML = missingView(v.no); this.notePlace(); } return; }
    show(d);
  }
  async courtFill(v, head, body) {
    const msg = (html) => { if (this.noteView === v) { body.innerHTML = html; this.notePlace(); } };
    // (a judgment the 법제처 mirror lacks is not at a /판례/ address either: the site's search, said to be one)
    const out = `${ownWay(v.no)} <a class="btn ghost small" href="${lawGoKr.precSearch((courtQuery(v.no) || { no: v.no }).no)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a> ${this.o.onCaseFile?.(v) ? '' : fileWay()}`;
    body._again = () => this.courtFill(v, head, body);   // (its file put in: app-judg.js)
    let d;
    try { d = await (this.o.courtCase ? this.o.courtCase(v.no) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      const why = unreached(e, '판결을') || '지금은 판결을 불러오지 못했습니다';
      msg(`<p class="cs-wait">${why}</p><p>${out}</p>`); if (this.noteView === v) askAgain(body, body._again); return;
    }
    if (!d) { const why = this.o.onCaseFile?.(v) ? '법제처가 공개한 판결 가운데 이 사건이 없습니다.' : courtQuery(v.no)?.date ? '인용의 선고일과 일치하는 판례를 확인하지 못했습니다. 법원·사건번호·선고일은 원문에서 확인해 주세요.' : '판례 한 건을 특정하지 못했습니다. 법원·선고일·사건번호를 함께 확인하세요.'; msg(`<p class="cs-wait">${why}</p><p>${out}</p>`); this.offerNear(v, body); return; }
    if (this.noteView !== v) return;
    head.textContent = courtCite(d); v.copy = courtCite(d);
    body.innerHTML = judgmentView(d); this.reasoningPanel(body,d); wireCase(body, d);
    this.notePlace();
    import('./later.js').then((m) => this.noteView === v && m.course(body.querySelector('.cs-meta'), d)).catch(() => {});
    this.standAtSaid(body, v, d);
  }
  // (those it may be, and those that cite it: later.js offer)
  offerNear(v, body) { import('./later.js').then((L) => L.offer(body.lastElementChild, v.no)).then(() => { if (this.noteView === v) this.notePlace(); }).catch(() => {}); }
  async artFill(v, head, body) {
    const r = v.ref;
    // the way out to 국가법령정보센터: an address only for what was found there (the law in force, the article it has);
    // a name the app could not find (a repealed or renamed law, a foreign one) gets the site's search, said to be one
    const outTo = (law, a) => (law ? `<a class="btn ghost small" href="${a ? lawGoKr.article(law.full, a.art, a.sub) : lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터에서 보기</a>`
      : `<a class="btn ghost small" href="${lawGoKr.search(r.law === '헌법' ? '대한민국헌법' : r.law)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a>`);
    const out = outTo(null);
    // (an old constitution's article — 1972년 헌법 제40조, 유신헌법, 구 헌법(… 전부개정되기 전의 것) — is not today's 헌법's: what
    // it is, and that its text is not here; no article of today's is opened for it)
    if (r.oldcon) {
      body.innerHTML = `<p class="lc-ahead lc-old">옛 헌법 조문입니다 · ${esc(r.oldcon)}</p><p class="cs-wait">현행 헌법과 조문 번호·내용이 달라 현행 조문을 보여 드리지 않습니다. 그때 조문은 국가법령정보센터의 헌법 연혁에서 볼 수 있습니다.</p>`
        + `<p><a class="btn ghost small" href="${lawGoKr.search('대한민국헌법')}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a></p>`;
      this.notePlace(); return;
    }
    const reviewed = '<details class="cs-fold" data-reviewed><summary>이 조문을 다룬 헌재 결정</summary><p></p></details>';
    const wire = () => this.wireReviewed(body, r.law, r.art, r.para, r.sub);
    // (an article of a law cited by a name a 전부개정 replaced — 구 정치자금에관한법률 제30조 — or cited "전부 개정되기 전의 것":
    // today's article of that number is another article; it is never shown as this one's text — artWhole)
    const whole = r.oldcon ? null : wholeOld(r);
    if (whole) { await this.artWhole(v, head, body, r, whole, outTo); return; }
    let got;
    try { got = await (this.o.article ? this.o.article(r) : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' }))); }
    catch (e) {
      if (this.noteView !== v) return;
      const why = unreached(e, '조문을')
        || (e && e.code === 'nolaw' ? '현행 법령 가운데 이 이름의 법령이 없습니다. 폐지되었거나 이름이 바뀐 법률, 또는 외국 법률일 수 있습니다.'
        : e && e.code === 'repealed' ? `폐지된 ${e.was ? '옛 ' : ''}법률입니다${e.date ? ` (${esc(dateText(String(e.date).replace(/-/g, '')))} 폐지${e.now ? ` · 뒤를 이은 법률: ${esc(e.now)}` : ''})` : ''}.`
        : '지금은 조문을 불러오지 못했습니다');
      body.innerHTML = `<p class="cs-wait">${why}</p><p>${out}</p>${reviewed}`; if (!/nolaw|repealed/.test(e?.code)) askAgain(body, () => this.artFill(v, head, body)); wire(); this.notePlace(); return;
    }
    if (this.noteView !== v) return;
    const { law, a } = got;
    if (r.art === '전문') {   // 헌법 전문: the preamble itself
      head.textContent = '헌법 전문'; v.copy = `대한민국헌법 전문\n${law.preamble || ''}`.trim();
      body.innerHTML = (law.preamble ? `<div class="lc-t"><p>${esc(law.preamble)}</p></div>` : '<p class="cs-wait">전문을 불러오지 못했습니다.</p>') + `<p>${outTo(law)}</p>${reviewed}`;
      wire(); this.notePlace(); return;
    }
    // (an old text's article that today's law no longer has: the citation is right, the text is gone — said so, with the way
    // to the versions compared at 국가법령정보센터)
    if (!a && r.old) { body.innerHTML = `<p class="lc-ahead lc-old">${esc(oldBand(r.old, r.by || 'paper', true))}</p><p class="cs-wait">${esc(law.full)}의 마지막 조문은 ${artLabel(law.arts[law.arts.length - 1] || { art: 0 })}입니다.</p><p><a class="btn ghost small" href="${lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a> ${outTo(law)}</p>${reviewed}`; wire(); this.notePlace(); return; }
    if (!a) { body.innerHTML = `<p class="cs-wait">${esc(law.full)}에 그 조문이 없습니다 · 마지막 조문은 ${artLabel(law.arts[law.arts.length - 1] || { art: 0 })}입니다.</p><p>${outTo(law)}</p>${reviewed}`; wire(); this.notePlace(); return; }
    const ps=paras(a), part=lawsMod.citationPart(a,r), pick=part?.pick || 0;
    const label=`${law.full} ${artLabel(a)}${r.para ? ` 제${r.para}항` : ''}${r.item ? ` 제${r.item}호` : ''}`;
    head.textContent=label;
    const warning=part ? '' : '<p role="status" class="lc-ahead">해당 항·호를 특정하지 못했습니다. 조문 전체를 표시하며 복사에는 인용 위치만 담습니다.</p>';
    // (the law in force is copied as it is cited; one still to come, or one a judgment or a citation of an older text led to, says of which day it is)
    const effective = lawsMod.courtDate(law.rev) ? dateText(lawsMod.courtDate(law.rev).replace(/-/g,'')) : '';
    v.copy = `${law.ahead || r.old || r.by === 'judgment' || r.by === 'decision' ? lawsMod.datedArt(label, effective, law.ahead) : label}${part ? '\n' + part.text : ' (항·호 미확인)'}`;
    const was = r.old ? `<p class="lc-ahead lc-old">${esc(oldBand(r.old, r.by || 'paper',false,law.ahead?'upcoming':'current'))}</p>` : '';
    const context = caseLawNote(r.by,r.caseDate);
    const dateCompare = r.caseDate && typeof a.art === 'number' ? '<button type="button" class="btn ghost small" data-history-date>이 날짜의 공포문 비교</button>' : '';
    const source = context ? `<p class="cs-meta">${esc(context)}${law.ahead || was ? '' : ' · 아래는 현행 조문'} ${dateCompare}</p>` : '';
    // a coming amendment: the article as it will read (what changes marked), or that it stays; a text not yet in force says so
    const pend = pendingArt(law, a);
    const ahead = law.ahead ? `<p class="lc-ahead">${effective ? `${esc(effective)}부터 시행되는` : '시행 예정인'} 조문입니다. 지금 시행 중인 조문은 국가법령정보센터에서 확인하세요.</p>` : '';
    const coming = law.ahead ? ''
      : !law.next ? '' : !pend ? `<p class="lc-same">${esc(dateText(law.next.rev))} 시행 예정 개정이 있으나 이 조문은 그대로입니다.</p>`
      : !pend.art ? `<p class="lc-ahead">${esc(pend.date)}부터 이 조문은 없어집니다.</p>`
      : `<details class="lc-next" open><summary>${esc(pend.date)}부터 이렇게 바뀝니다</summary><div class="lc-t">${pendingParas(a, pend.art).map((p) => (p.diff ? `<p class="chg">${p.diff.map(([k, t]) => (k === '=' ? esc(t) : k === '+' ? `<ins>${esc(t)}</ins>` : `<del>${esc(t)}</del>`)).join('')}</p>` : `<p>${linkCases(p.text)}</p>`)).join('')}</div></details>`;
    body.innerHTML = `${was}${source}${ahead}${warning}${a.title ? `<div class="cs-name">${artLabel(a)}(${esc(a.title)})</div>` : ''}<div class="cs-meta">${[a.chapter, law.title].filter(Boolean).map(esc).join(' · ')}</div>`
      + `<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${linkCases(t)}</p>`).join('')}</div>${coming}<p>${outTo(law, a)}</p>${reviewed}`;
    wire();
    if (!r.old && !r.oldcon) this.articleBills(body, law, a);
    this.historyPanel(body,law,a,r);
    this.notePlace();
  }
  // Reuse the law shelf's per-law cache. Send only the statute name on explicit expansion.
  articleBills(body, law, a) {
    if (!bills.byAssembly(law.full) || !a.art || law.ahead) return;
    const fold = el('details', 'cs-fold');
    fold.innerHTML = '<summary>이 조문 관련 계류 법안</summary><div class="cs-meta" role="status"></div><div></div>';
    body.appendChild(fold);
    const status = fold.querySelector('[role=status]'), list = fold.lastElementChild;
    let busy = false, done = false, shown = null;
    const render = (d) => {
      if (this.dead || !fold.isConnected || !fold.open || d === shown) return;
      shown = d;
      const rows = bills.touching(d, a.art, a.sub);
      const date = d.at && Number.isFinite(+d.at) ? bills.dateText(new Date(+d.at + 9 * 3600e3).toISOString().slice(0, 10)) + ' 기준' : '';
      const state = d.stale || (d.at && Date.now() - d.at > 6 * 3600e3) ? '저장된 자료' : d.stalled ? '일부 조회 중단' : '';
      const progress = d.missing ? '미확인 ' + d.missing + '건' : '';
      status.textContent = ['열린국회정보', date, state, progress, '주요내용에서 확인한 법안 ' + rows.length + '건'].filter(Boolean).join(' · ');
      list.innerHTML = rows.map((x, i) => '<div class="cs-out"><button type="button" class="link" data-bill="' + i + '">' + esc(x.gist || x.name) + '</button></div><div class="cs-meta">' +
        [x.no && '의안 ' + x.no, bills.byText(x), bills.dateText(x.date), x.step && bills.stepText(x)].filter(Boolean).map(esc).join(' · ') + '</div>').join('');
      list.onclick = (e) => { const b = e.target.closest('[data-bill]'); if (b) this.o.onBill(rows[b.dataset.bill], law); };
      this.notePlace();
    };
    fold.addEventListener('toggle', async () => {
      if (!fold.open || busy || done) return;
      busy = true; shown = null;
      status.textContent = '국회 계류 법안을 확인하고 있습니다…';
      try {
        const d = await bills.pending(law.full, render);
        render(d);
        done = fold.open && !d.missing && !d.stale && !d.stalled;
      } catch (e) {
        status.textContent = '계류 법안을 불러오지 못했습니다. 다시 펼치면 재시도합니다.';
      } finally { busy = false; }
    });
  }
  // The decisions on the article, by the index (hjq.js), read when the section is opened
  wireReviewed(body, law, art, para, sub) {
    const fold = body.querySelector('[data-reviewed]');
    if (!fold) return;
    const view = this.noteView;
    const p = fold.querySelector('p');
    const rows = el('span'), status = el('span'), more = el('button', 'btn ghost small');
    more.type = 'button'; more.hidden = true;
    status.setAttribute('role','status');
    p.replaceChildren(rows, status, more);
    const state = view.review ||= { page:0, list:[], total:0, open:false, top:0 };
    const current = () => !this.dead && this.noteView === view && fold.isConnected;
    let pending = false;
    const paint = () => {
      rows.innerHTML = state.list.map((x) => '<button type="button" class="case-ln" data-case="' + esc(x.no) + '">' + esc(x.no + (x.joined ? '등' : '')) + '</button> ' + (struck(x.result) ? '<span class="ct-hot">' + esc(x.result) + '</span>' : esc(x.result || ''))
          + (x.date ? ' · ' + esc(x.date) : '') + (x.was ? ' · ' + esc(x.was) : x.oldName ? ' · 구 ' + esc(x.oldName) : '')
      ).join('<br>');
      if (state.list.length) rows.append(el('br'));
      status.textContent = state.list.length ? '' : '조회된 결과가 없습니다';
      more.hidden = state.list.length >= state.total;
      more.textContent = '더 보기 · ' + state.list.length + ' / ' + state.total;
    };
    const load = async () => {
      if (pending || !current()) return;
      pending = true; more.disabled = true;
      const page = state.page + 1;
      status.textContent = '검색 중… ';
      try {
        const result = await hjq.byArticle({ law, art, para, sub }, page);
        if (!current()) return;
        if (!result.rows.length && page > 1) throw new Error('Empty result page');
        state.list = page === 1 ? result.rows : state.list.concat(result.rows);
        Object.assign(state, { page, total: result.total });
        paint();
        this.notePlace();
      } catch (error) {
        if (!current()) return;
        status.textContent = (unreached(error, '자료를') || '자료를 불러오지 못했습니다') + ' ';
        more.hidden = false; more.textContent = '다시 시도';
      } finally { more.disabled = false; pending = false; }
    };
    more.addEventListener('click', load);
    rows.addEventListener('click', () => { state.top = body.scrollTop; });
    fold.addEventListener('toggle', () => {
      state.open = fold.open;
      if (state.open && !state.page) load();
    });
    if (state.page) paint();
    if (state.open) {
      fold.open = true;
      requestAnimationFrame(() => { if (current()) body.scrollTop = state.top; });
    }
  }
  // an article of a law as it read before a 전부개정 (renamed by it — 정치자금에관한법률 → 정치자금법 — or written anew under the
  // same name — 식품위생법 2009): its numbers do not carry over, so today's article of that number is not shown as it. What
  // is shown: what became of it (laws.successor's note), the article as it read then where the mirror keeps that version,
  // and the articles of today's law that took its place (the 신구 대비 map first, then the likeliest by title and words, the
  // citing sentence's words among them), each opened with a tap; and the 헌재 decisions on it under its old name
  async artWhole(v, head, body, r, w, outTo) {
    const lbl = `${artLabel(r)}${r.para ? ` 제${r.para}항` : ''}${r.item ? ` 제${r.item}호` : ''}`;
    head.textContent = `구 ${w.name} ${lbl}`; v.copy = `구 ${w.name} ${lbl}${w.date ? ` (${w.date} 전부개정 전)` : ''}`;
    const words = citeWords(r.ctx, [w.name, r.law]);
    let suc = null;
    try { suc = typeof lawsMod.successor === 'function' ? await lawsMod.successor(w.name, r.art, w.date || '', { words, sub: r.sub }) : null; } catch (e) { suc = null; }
    if (this.noteView !== v) return;
    const band = `<p class="lc-ahead lc-old">${esc((suc && suc.note) || oldBand(r.old, r.by || 'paper'))}</p>`;
    const old = suc && suc.old && suc.old.text ? suc.old : null;
    const located = old && lawsMod.citationPart(old,r);
    const then = old ? `${located ? "" : '<p role="status">해당 항·호를 특정하지 못했습니다.</p>'}<div class="cs-name">그때 조문 · ${artLabel(r)}${old.title ? `(${esc(old.title)})` : ''}</div>${old.d ? `<div class="cs-meta">${esc(dateText(String(old.d).replace(/-/g, '')))} 공포된 조문</div>` : ''}`
      + `<div class="lc-t">${paras(old).map((t, k) => `<p class="${located?.pick === k + 1 ? 'on' : ''}">${linkCases(t)}</p>`).join('')}</div>` : '';
    const until = (suc && suc.day) || w.date;
    if (old) v.copy = `구 ${w.name} ${lbl}${until ? ` (${until} 전부개정 전)` : ''}\n${located?.text || '항·호 미확인'}`;
    const cs = (suc && suc.candidates) || [];
    const why = { map: '신구 대비', title: '제목이 같음', text: '내용이 비슷함', words: '본문 낱말' };
    const succ = cs.length ? `<div class="cs-name">이어받은 현행 조문${cs.some((c) => c.why === 'map') ? '' : '(후보)'}</div><p class="lc-succ">${cs.map((c) => `<button type="button" class="case-ln" data-art="${esc(`${c.law} ${artLabel(c)}`)}">${esc(c.law)} ${artLabel(c)}</button>${c.title ? `(${esc(c.title)})` : ''}${why[c.why] ? ` · ${why[c.why]}` : ''}`).join('<br>')}</p>`
      : `<p class="cs-wait">${navigator.onLine === false ? unreached({ code: 'offline' }, '이어받은 현행 조문을') : '이어받은 현행 조문을 찾지 못했습니다. 국가법령정보센터의 신구법 비교에서 확인해 주세요.'}</p>`;
    const nowName = (suc && suc.now) || w.now || r.law;
    const links = `<p><a class="btn ghost small" href="${lawGoKr.oldNew ? lawGoKr.oldNew(nowName) : lawGoKr.search(nowName)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a> ${outTo(null)}</p>`;
    // (the decisions on it: asked under the old name and number — a same-name 전부개정's old number is today's too: not asked)
    const fold = w.kind === 'rename' ? `<details class="cs-fold" data-reviewed><summary>이 조문을 심판한 헌재 결정</summary><p></p></details>` : '';
    body.innerHTML = band + then + succ + links + fold;
    if (fold) this.wireReviewed(body, w.name, r.art, r.para, r.sub);
    this.notePlace();
  }
  // near where it was opened: below that point when there is room, else above. The side is chosen once, for the room the
  // box will want (a decision grows when its text arrives), and the edge by the tapped place stays put — the box grows away
  // from it instead of jumping over it.
  historyPanel(body, law, a, ref = {}) {
    if (typeof a.art !== 'number') return;
    const fold = el('details','legal-tool');
    fold.innerHTML = `<summary>날짜별 조문 비교</summary><p>공포일 기준 연혁입니다. 판례 날짜는 비교 기준일입니다. 적용 조문은 개별 시행일과 부칙을 확인해야 합니다.</p>
      <form><input type="date" required aria-label="연혁 기준일"> <button class="btn small ghost">비교</button></form>
      <div role="status"></div><p><a target="_blank" rel="noopener" href="${esc(lawGoKr.oldNew(law.full))}">신구법 비교</a> · <a target="_blank" rel="noopener" href="${esc(lawGoKr.compare3(law.full))}">법률·시행령·시행규칙</a></p>`;
    body.append(fold);
    const input = fold.querySelector('input'), out = fold.querySelector('[role=status]');
    const today = new Date();
    input.max = new Date(+today - today.getTimezoneOffset()*60000).toISOString().slice(0,10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(ref.caseDate || '') && ref.caseDate <= input.max) input.value = ref.caseDate;
    let request = 0;
    input.oninput = () => { request++; out.replaceChildren(); };
    const lookup = async () => {
      if (!input.value || !input.checkValidity()) { input.reportValidity(); return; }
      const day = input.value.replace(/-/g,'');
      const key = ++request;
      out.textContent = '연혁 조회 중…';
      const old = await lawsMod.versionAt(law.full,a.art,day,a.sub || 0).catch(()=>null);
      if (!fold.isConnected || key !== request) return;
      if (!old?.text || !old.d) { out.textContent = '이 날짜의 조문을 확인할 수 없습니다. 아래 신구법 비교에서 확인해 주세요.'; return; }
      const diff = lawsMod.wordDiff(old.text,a.text);
      const label = old.eff && old.inForce != null ? `시행일 ${dateText(String(old.eff).replace(/-/g,''))}${old.inForce ? '' : ' (비교일에는 시행 전)'}` : '시행일 미확인';
      const asOf = old.asOf && dateText(String(old.asOf).replace(/-/g,''));
      const basis = [asOf ? (old.src === 'mirror' ? '조회 기준일 ' : '자료 기준일 ')+asOf : '', old.cached ? '저장된 자료' : ''].filter(Boolean).join(' · ');
      out.innerHTML = `<p>비교일 ${esc(dateText(day))} · 공포일 ${esc(dateText(String(old.d).replace(/-/g,'')))} · ${esc(label)}</p>${basis ? `<p class="cs-meta">${esc(basis)}</p>` : ''}<details open><summary>당시 공포문</summary><div class="law-diff">${esc(old.text)}</div></details>
        <p>${old.text === a.text ? '위에 표시된 본문과 같습니다.' : '위에 표시된 본문과 대조 · 취소선은 삭제, 밑줄은 추가'}</p>
        ${old.text === a.text ? '' : `<div class="law-diff">${diff.map(([k,t])=> k === '+' ? '<ins>'+esc(t)+'</ins>' : k === '-' ? '<del>'+esc(t)+'</del>' : esc(t)).join('')}</div>`}`;
    };
    fold.querySelector('form').onsubmit = (e) => { e.preventDefault(); lookup(); };
    const dateButton = body.querySelector('[data-history-date]');
    if (dateButton) dateButton.onclick = () => {
      input.value = ref.caseDate;
      fold.open = true;
      body.scrollTop += fold.getBoundingClientRect().top - body.getBoundingClientRect().top;
      lookup();
    };
    this.o.onPrecedents?.(body,law,a);
    if (law.full !== '대한민국헌법' && law.full !== '헌법') this.o.onAdmin?.(body,law,a);
  }
  reasoningPanel(body,d) {
    if (!d || !d.reason) return;
    const fold = el('details','legal-tool');
    fold.innerHTML = '<summary>원문 대조 · 인용 판례</summary>';
    body.prepend(fold);
    fold.ontoggle = () => {
      if (!fold.open || fold.dataset.ready) return;
      fold.dataset.ready = '1';
      const reason = String(d.reason).replace(/\r\n?/g,'\n');
      // Only section headings printed in the original. Do not classify a passage by its conclusion.
      const headings = /^(?:[ \t]*(?:(?:\d{1,2}|[가-하])[.)][ \t]*)?(?:(?:재판관|대법관)[ \t]+[^\n]{1,110}?의[ \t]*)?(?:(?:일부[ \t]*)?(?:반대|별개|보충|다수|법정|합헌|위헌|각하|기각|인용|헌법불합치)[ \t]*의견|범죄사실|공소사실(?:의 요지)?|인정사실|사실관계|법리|판단|원심판단|관련 법리|적용법조|법령의 적용|주문|이유)|【[^\n】]{1,40}】)[ \t]*$/gm;
      const parts = [{name:'원문 첫 부분',at:0}];
      for (const m of reason.matchAll(headings)) {
        if (!reason.slice(parts[parts.length-1].at,m.index).trim()) parts.pop();
        parts.push({name:m[0].trim(),at:m.index});
      }
      const pair = el('div','op-pair');
      const second = parts.findIndex((p,i) => i > 0 && /의견/.test(p.name));
      for (const ix of (parts.length > 1 ? [Math.max(0,second-1),Math.max(1,second)] : [0])) {
        const col = el('section'), sel = el('select'), para = el('p'), copy = el('button','btn ghost small');
        copy.textContent = '선택문 인용'; sel.setAttribute('aria-label',pair.children.length ? '대조할 부분' : '원문 부분');
        parts.forEach((p,i) => sel.add(new Option(p.name,String(i))));
        let excerpt='';
        const show = () => { excerpt=''; const i=sel.selectedIndex; para.textContent=reason.slice(parts[i].at,parts[i+1]?.at).trim(); para.scrollTop=0; };
        sel.selectedIndex=ix; sel.onchange=show; show();
        const remember=()=>{ const s=getSelection(); excerpt=s && para.contains(s.anchorNode) && para.contains(s.focusNode) ? s.toString().trim() : ''; };
        para.onpointerup=remember; para.onkeyup=remember; copy.onpointerdown=remember;
        copy.onclick=()=>{
          if (!excerpt || !para.textContent.includes(excerpt)) return this.o.toast('인용할 문장을 먼저 선택해 주세요');
          // Constitutional decisions store the bench name in court. Resolve the book at copy time.
          const ref = d.court === true ? { text: courtCite(d) } : citeCopy(d);
          this.copy(excerpt+'\n— '+ref.text+' · '+parts[sel.selectedIndex].name, ref.note);
        };
        col.append(sel,para,copy); pair.append(col);
      }
      fold.append(pair);
      const links = new Map();
      const ownCourt = d.court === true ? lawsMod.courtName(d.courtName) : '';
      for (const row of reason.split('\n')) {
        if (!/\d/.test(row)) continue;
        const label = /^(?:【|\[)?(?:원심판결|원심결정|제1심판결|제1심결정)/.test(row.trim()) ? '심급 표기' : /선례.*변경|판례.*변경|변경.*판례/.test(row) ? '변경 언급' : '원문 인용';
        for (const c of [...scanCases(row).map(x=>({...x,type:'case'})),...scanCourtCases(row).map(x=>({...x,type:'court'}))]) {
          // Two lower courts can use the same docket number.
          if (c.no===d.no && (!ownCourt || !c.court || ownCourt===c.court) && (!c.date || c.date===lawsMod.courtDate(d.date))) continue;
          const target = c.ref || c.no;
          if (!links.has(target)) links.set(target,{...c,label,row,target});
        }
      }
      const year = c => { const n=parseInt(c.no,10);return n<100 ? 1900+n : n; };
      if (links.size) {
        const title=el('b'); title.textContent='사건번호 연도순 · 원문에서 확인'; fold.append(title);
        for (const c of [...links.values()].sort((x,y)=>year(x)-year(y)).slice(0,40)) {
          const line=el('details'), summary=el('summary'), btn=el('button','btn small ghost'), ctx=el('p');
          summary.textContent=c.target+' · '+c.label;
          const i=c.i; // scanner offset survives spaces and abbreviated joined citations
          ctx.textContent=c.row.length<400 ? c.row : c.row.slice(Math.max(0,i-90),i+250);
          btn.dataset[c.type]=c.target; btn.textContent='원문 열기'; line.append(summary,ctx,btn);fold.append(line);
        }
      }
    };
  }
  // the phone's back takes the note away before the paper, or goes back to the one it was opened from; one docked beside the pages stays (on a phone it is under them, on half the screen: it goes too)
  noteHeld(on) { this.lay('note', on, () => this.noteStep()); }
  noteStep() { this.noteHeld(false); if (this.noteTrail.length) this.noteBack(); else this.hideNote(true); }
  notePlace() {
    const n = this.$('.rd-note'), { x, y } = this.noteFrom || { x: 0, y: 0 };
    this.noteHeld(!this.root.classList.contains('legal-side') || this.root.clientWidth < 760);
    n.hidden = false;
    const W = this.root.clientWidth, H = this.root.clientHeight, wide = n.classList.contains('case');
    const w = Math.min(wide ? 560 : 460, W - 24);
    n.style.width = w + 'px';
    n.style.left = clamp(x - w / 2, 12, W - w - 12) + 'px';
    const below = H - 70 - (y + 18), above = y - 18 - 60;
    const max = Math.round(wide ? Math.min(H * 0.72, 720) : H * 0.5);
    if (Math.max(below, above) < 200) { this.noteSide = 'middle'; n.style.bottom = ''; n.style.top = '60px'; n.style.maxHeight = (H - 130) + 'px'; return; }
    if (!this.noteSide || this.noteSide === 'middle') {
      n.style.maxHeight = max + 'px';
      const need = wide ? Math.min(max, 420) : Math.min(max, n.offsetHeight);
      this.noteSide = below >= need || below >= above ? 'below' : 'above';
    }
    if (this.noteSide === 'below') { n.style.bottom = ''; n.style.top = (y + 18) + 'px'; n.style.maxHeight = Math.min(max, below) + 'px'; }
    else { n.style.top = 'auto'; n.style.bottom = (H - (y - 18)) + 'px'; n.style.maxHeight = Math.min(max, above) + 'px'; }
  }
  hideNote(force=false) {
    if (!force && this.root.classList.contains('legal-side')) return;
    const n = this.$('.rd-note');
    this.root.classList.remove('legal-side'); n.hidden = true;
    if (['footnote','mark','memo'].includes(this.noteView?.kind)) n.classList.remove('foot-view');
    if (this.noteView) { n.onclick = null; n.replaceChildren(); }
    this.noteView = null; this.noteTrail = []; this.noteHeld(false);
  }
  showPop(kind, rect, above) {
    const pop = this.$('.rd-pop');
    pop.hidden = false; this.popKind = kind; pop.style.left = '0px';   // (its width is read: where it stood last would squeeze it)
    const R = this.root.getBoundingClientRect();
    const W = this.root.clientWidth, w = pop.offsetWidth, h = pop.offsetHeight;
    let left = (rect.left + rect.right) / 2 - R.left - w / 2;
    left = clamp(left, 8, W - w - 8);
    let top = above ? rect.top - R.top - h - 16 : rect.bottom - R.top + 12;
    if (above && top < 56) top = rect.bottom - R.top + 26;   // no room above: below, clear of the handle
    else if (!above && top + h > this.root.clientHeight - 80) top = rect.top - R.top - h - 12;
    const y = clamp(top, 56, Math.max(56, this.root.clientHeight - h - 84));
    pop.style.left = left + 'px'; pop.style.top = y + 'px';
    pop.style.setProperty('--cx', `${clamp((rect.left + rect.right) / 2 - R.left - left, 16, w - 16)}px`);
    pop.classList.toggle('below', y > rect.top - R.top);
    pop.classList.remove('in'); void pop.offsetWidth; pop.classList.add('in');
    this.hideNote();
    this.lay('pop', true, () => { this.clearSel(); this.hidePop(); });
  }
  hidePop() { const pop = this.$('.rd-pop'); if (pop) { pop.hidden = true; pop.classList.remove('slim', 'in', 'below'); } this.popKind = null; this.openMark = null; this.markPair = null; this.mainQuote = null; this.hideNote(); this.lay('pop', false); const pen = this.$('.rd-pen'); if (pen && typeof pen.setAttribute === 'function') pen.setAttribute('aria-expanded', 'false'); }
  // note: what the copied text leaves unsaid, said with it ('판례집 상·하 권은 확인하지 못했습니다')
  // Unverified pagination stays explicitly PDF-relative.
  citationPage(first, last = first) {
    const offset = this.labelOff();
    const printed = Number.isInteger(offset) && first + 1 + offset > 0;
    const page = (n) => n + 1 + (printed ? offset : 0);
    const range = first === last ? String(page(first)) : page(first) + '–' + page(last);
    const where = (printed ? '' : 'PDF ') + range + '쪽';
    return {where, printed};
  }
  passage(text, first, last = first, fallback = '') {
    const {where, printed} = this.citationPage(first, last);
    const source = this.o.sourceLine ? this.o.sourceLine() : '';
    const line = [this.o.citeTitle?.() || this.o.title, source || fallback, where].filter(Boolean).join(' · ');
    return {text:text.trim(), source:line, printed, note:this.footnoteOf(first,last,printed)};
  }
  // The paper as a footnote names it, by the function that writes the footnotes of the memos' 한글 file (refs.js): '' where its
  // journal, 권호 or year is not known, or the page's printed number. A judgment is cited whole: its print's pages are none of its own
  footnoteOf(first, last, printed) {
    const cite = this.refs && this.o.citeOf?.() || '', off = this.labelOff() + 1, rec = cite && this.refs.parse(cite,'논문');
    if (/^c?case$/.test(rec?.type)) return this.refs.footnote(cite,'논문');
    if (!printed || !rec?.year || /권호 확인 필요/.test(cite)) return '';
    return this.refs.footnote(cite, '논문', first + off + (last > first ? '-' + (last + off) : '') + '면');
  }
  quoted({text, source, note}) { return note ? `"${this.refs.innerQuotes(text)}"\n${note}` : text + '\n— ' + source; }
  copyQuote(text, first, last = first) {
    if (!text || !text.trim()) return;
    const it = this.passage(text,first,last);
    this.copy(this.quoted(it), it.printed || it.note ? '출처 포함' : '출처 포함 · PDF 기준 쪽수');
  }
  copy(text, note = '') {
    const done = () => this.o.toast && this.o.toast(note ? `복사했습니다 · ${note}` : '복사했습니다', note ? 4200 : 2600);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => this.copyFallback(text, done));
    else this.copyFallback(text, done);
  }
  copyFallback(text, done) {
    const t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy') === true; } catch (e) { ok = false; }
    t.remove();
    if (ok) done(); else this.copyByHand(text);
  }
  copyByHand(text) {   // the browser would not copy (refused, or said false): the words chosen in a small sheet, kept, to copy by hand
    if (this.dead) return;
    const box = el('div', 'rd-jump');
    box.innerHTML = `<div class="jump-card" role="dialog" aria-label="직접 복사"><p>자동으로 복사하지 못했습니다. 아래 글이 선택되어 있으니 직접 복사해 주세요.</p>
      <textarea class="copy-hand" readonly rows="5"></textarea><div class="jump-row copy-row"><button class="go">닫기</button></div></div>`;
    this.root.appendChild(box);
    const ta = box.querySelector('textarea'); ta.value = text;
    const close = () => box.remove();
    box.querySelector('.go').onclick = close;
    box.onclick = (e) => { if (e.target === box) close(); };
    box.onkeydown = (e) => { if (e.key === 'Escape') close(); };
    ta.focus(); ta.select();
  }
}

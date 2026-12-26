// 책장 — which paper of KCI's index a PDF is, and what its record then says of it. The record holds who wrote a paper, its
// whole title, its journal, 권호 and month; its first page only shows them, and a program reading that page is led astray by
// small things (a footnote's star in the middle of a title, 대법관 before a name, a DOI printed with other dots). So a file is
// first told apart — by KCI's own number in its name, by the DOI it prints, by its title with its authors on its first pages,
// by the name it came with — and its name and its line are then the record's, whole.
// Only the small files of the index are asked. Nothing of the PDF leaves the device.
import * as naming from './naming.js';
import * as biblio from './biblio.js';
import * as papers from './papers.js';
import * as kci from './kci.js';
import * as kciq from './kciq.js';
import { printedCitation } from './cite.js';

/* ---------- reading ---------- */
const HAN = '\\u3400-\\u9FFF\\uF900-\\uFAFF';
const HAN_NAME = new RegExp(`(?<![${HAN}])(?:[${HAN}][ \\t]*){2,4}(?![${HAN}])`, 'g');
// Ⅱ, however it is written (II, (I)), is one sign and no letter
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'], roman = (w) => String.fromCharCode(0x2160 + ROMAN.indexOf(w));
const signed = (s) => String(s || '').normalize('NFC').replace(/(?<![A-Za-z])(?:VIII|VII|VI|IV|IX|XII|XI|III|II)(?![A-Za-z])/g, roman).replace(/(?<=[(（[〔]\s*)[IVX](?=\s*[)）\]〕])/g, roman);
// hanja in Hangul, 이론 and 리론 alike: one sign for each, so a place in one is the same place in the other
const flat = (s) => naming.soft(naming.hangulize(s));
const bare = (s) => String(s || '').replace(/<\/?(?:i|b|em|su[bp]|br)\b[^>]*>/gi, '');
// letters alone: a footnote's mark, a line's end and the space before a dash are no difference
const letters = (s) => flat(signed(bare(s))).replace(/[^A-Za-z가-힣]/g, '').toLowerCase();
function spread(s) { const at = []; let k = ''; for (let i = 0; i < s.length; i++) if (/[A-Za-z가-힣]/.test(s[i])) { k += s[i]; at.push(i); } return { k: k.toLowerCase(), at }; }   // (and where each stands)
// (a name is read as a name: 金 大 仁 is 김대인, though 金額 is 금액)
const asNames = (s) => String(s).replace(HAN_NAME, (w) => { const n = naming.personName(w.replace(/\s+/g, '')); return n ? n + (/\s$/.test(w) ? ' ' : '') : w; });
const reads = (re) => new RegExp(naming.soft(re.source), re.flags);   // (a pattern as letters() spells it: 판례 is 판예 there)
const hangul = (s) => (String(s).match(/[가-힣]/g) || []).length;
// what tells one of a series from the next, in its order: every number (제1조, 27권1호, 2018. 9), Ⅱ, (하) — apart from a
// footnote's mark (연구1), ¹)
const unmarked = (s) => s.replace(/[¹²³⁰⁴-⁹]/g, ' ').replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
  .replace(/(?<=[\p{L}”’"'」』〉》)\]?!.*†‡∗※])[ \t]?\d{1,2}\)/gu, (m, at, all) => (/[(（[][^()（）[\]]*$/.test(all.slice(Math.max(0, at - 40), at)) ? m : ' '.repeat(m.length)));
const PIECE = { 上: '상', 中: '중', 下: '하' };
const tokens = (s) => [...s.matchAll(/(\d+)|([Ⅰ-Ⅻ])|[(（[〔]\s*([상중하上中下])\s*[)）\]〕]/g)].map((m) => (m[1] ? m[1].replace(/^0+(?=\d)/, '') : m[2] ? String(m[2].charCodeAt(0) - 0x215F) : PIECE[m[3]] || m[3]));
// (a decision's date misprinted by a digit, among its five numbers or more, is still that decision)
const alike = (a, b) => a.join('') === b.join('') || (a.length > 4 && a.length === b.length && a.filter((x, i) => x !== b[i]).length === 1 && a.every((x, i) => x === b[i] || (x.length < 3 && b[i].length < 3)));
const CLOSE = /^\s*[)）\]〕]/;
// a title as it is looked for: its letters, and the numbers before the first of them, among them, and after the last
function partsOf(title) {
  const s = unmarked(signed(bare(title))), { k, at } = spread(flat(s));
  if (!k) return { k, lead: [], body: tokens(s), tail: [] };
  const end = at[at.length - 1] + 1, to = end + (CLOSE.exec(s.slice(end)) || [''])[0].length;
  return { k, lead: tokens(s.slice(0, at[0])), body: tokens(s.slice(at[0], to)), tail: tokens(s.slice(to)) };
}
// What a list of papers holds is not the page's own title: only what stands above its 목차, its 논문 목록, or its lines that end
// in page numbers going up
const LISTS = reads(/^(?:목차|차례|contents|목차contents|contents목차|tableofcontents|읽을거리|참고문헌|.{0,12}(?:논문|업적|저술|저서)목록|.{0,16}강의계획서)$/);
function above(raw) {
  const ls = raw.split('\n'), list = ls.findIndex((l) => l.length < 60 && LISTS.test(letters(l)));
  const ends = ls.map((l, i) => [i, +((/(?:[.·․‧…⋯]{2}|\s|\/)\s*(\d{1,4})\s*$/.exec(l) || [])[1] || 0)]).filter(([i, n]) => n && letters(ls[i]).length > 3);
  const run = ends.find(([i, n], j) => ends[j + 2] && n < ends[j + 1][1] && ends[j + 1][1] < ends[j + 2][1] && ends[j + 2][0] - i < 9);
  return ls.slice(0, Math.min(list < 0 ? ls.length : list, run ? run[0] : ls.length)).join('\n');
}
// a paper's first pages, each: raw, p the same without its footnotes' marks, k its letters and at where they stand, n the
// letters with its hanja names read as names; all, words: of the whole of it, its lists too; list: the letters of what those
// lists hold (the lines that end in a page number, and the one above each)
const ENTRY = /[.·․‧…⋯]{2}.{0,30}\d\s*$|[\s/]\d{1,4}\s*$/;
// (a line printed with its letters apart, its numbers too: 제 3 자 를 위 한 … 2 0 2 1 년)
const APART = /^[ \t]*(?:(?:[가-힣\d][^\p{L}\d\s]{0,2}|[^\p{L}\d\s]{1,2})(?:[ \t]+|$)){8,}$/gmu;
const headsOf = (pages) => (pages || []).slice(0, 4).map((t) => {
  const full = signed(t).slice(0, 5200).replace(APART, (l) => l.replace(/[ \t]/g, '')).slice(0, 2600), raw = above(full);
  return { raw, p: unmarked(raw), ...spread(flat(raw)), n: letters(asNames(raw)), all: [full, asNames(full)].map(letters).join(' '), words: hangul(full), list: letters(full.slice(raw.length).split('\n').filter((l, i, a) => ENTRY.test(l) || ENTRY.test(a[i + 1] || '')).join('\n')) };
});

/* ---------- a record's own words ---------- */
// its main title, every way KCI ends one: the dash of a subtitle often has no space before it (개선 방안- 판례를 중심으로 …)
export const rowMain = (t0) => {
  const t = String(t0 || ''), head = biblio.kciCut(t) || t, rest = t.slice(head.length);
  // (직장-가정갈등이 …에 미치는 영향: … 중심으로 — the hyphen joins two words where a clearer mark comes after it)
  const later = /^-(?=[\p{L}\d])/u.test(rest) && t.startsWith(head) ? /\s[-―—–]+\s*\S|\s*[:：]\s+\S/.exec(rest.slice(1)) : null;
  return papers.mainTitle(later ? t.slice(0, head.length + 1 + later.index) : head).replace(/\s*[*†‡∗※]+$/, '').trim();
};
// (the title as a file bears it: the record's main title, its whole title, or its words up to any of its dashes)
export const bears = (row, title) => {
  const w = partsOf(title); if (!w.k || !row) return false;
  const same = (t) => { const x = partsOf(t); return x.k === w.k && alike(x.lead, w.lead) && alike(x.body, w.body) && alike(x.tail, w.tail); };
  return same(rowMain(row.t)) || same(row.t) || [...String(row.t).matchAll(/[-―—–:]/g)].some((m) => same(row.t.slice(0, m.index)));
};
// its authors as a name takes them: letters set apart joined (정 선 균), two in one field parted; null when one cannot be read
// (？明？) or none is given
export function authorsOf(row) {
  const out = [];
  for (const a0 of (row && row.a) || []) {
    const a = String(a0).replace(/\u00ad/g, '').replace(/\s+/g, ' ').replace(/^[\s,·]+|[\s,·]+$/g, '');
    if (!a) continue;
    if (/[?？\uFFFD\d]/.test(a)) return null;
    const two = a.split(/\s*,\s*/);
    if (/^[가-힣](?: [가-힣]){1,4}$/.test(a)) out.push(a.replace(/ /g, ''));
    else if (two.length > 1 && two.every((x) => /^[가-힣]{2,4}$/.test(x))) out.push(...two);
    else out.push(a);
  }
  return out.length ? [...new Set(out)] : null;
}
const cut = (s) => { const t = s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim(); const at = t.lastIndexOf(' ', 150); return t.length > 150 ? t.slice(0, at > 60 ? at : 150).trim() : t; };
export const nameOf = (authors, title) => (authors && authors.length && title ? cut(naming.authorText(authors) + '_' + title) : '');
// the whole title for its citation, as the search writes it, where a file's name has less of it (no subtitle, no quotation
// marks); '' where the name says all of it
function fullTitle(title, name) {
  const t = papers.tidyTitle(bare(title)).normalize('NFC');
  return t.length > 300 || t === naming.filedBy(name)[1] ? '' : t;
}
// what a record (its t, a, fp, lp) adds to a file's name and line in its citation: the whole title, all the authors where the
// name has not each of them (홍길동 외), the pages; '' for what it does not
export function restOf(row, name) {
  const authors = (authorsOf(row) || []).join('·'), first = Number(row.fp) || 0, last = Number(row.lp) || 0;
  return { title: fullTitle(row.t, name), authors: authors === naming.filedBy(name)[0] ? '' : authors, span: !first || (last && last < first) ? '' : last > first ? first + '-' + last : String(first) };
}
// KCI's own number in a file's name: KCI_FI003343883.pdf, ART003343883.pdf
export const numberOf = (name) => kci.artiIdOf(name) || (/^(ART\d{9})(?:\s*\(\d+\))?(?:\.pdf)?$/i.exec(String(name || '').trim()) || [])[1]?.toUpperCase() || '';

/* ---------- on the page ---------- */
// where a record's title stands at the head of a page: { at, end } among its letters, { from, to } in its text and both (its
// subtitle there too), or null.
// Its numbers are the record's, no more and no less (제1조 is not 제2조, nor (2007-3) a later year's), its (Ⅰ), its (하) too;
// and where the page goes on with a subtitle, it is the record's
const GENERAL = reads(/^(?:중심|관하|관한|관련|대하|대한|위한|위하|통한|통하|논의|검토|연구|고찰|비교|분석|관점|측면|소고|평석|판례|판결|문제)/);
const GLUED = /(?<=[\p{L}”’"'」』〉》)])\d{1,2}(?=\s*(?:\n|$))/gu;   // (a footnote's mark raised over a line's end, read as a number)
const ADDED = /^[*†‡∗※\s]*[(（[〔]\s*(?:\d|[Ⅰ-Ⅻ]|[상중하上中下]\s*[)）\]〕]|제\s*\d)|^[*†‡∗※ \t]*\d{1,3}[ \t]*[:：]|^[*†‡∗※]*[ \t]+(?:[2-9]|\d{2})[ \t]*(?:\n|$)|^[*†‡∗※ \t]*[Ⅰ-Ⅻ][ \t]*(?:\n|$|[:：])/;   // … (2), … [27권1호], … 2: …, … Ⅱ
// (…에 관한 연구 －(Ⅱ), …인가?(2): a number in brackets of its own after the whole of a title, whatever sign stands between)
const NEXT = /^[^\p{L}\p{N}(（[〔]{0,8}[(（[〔]\s*(?:\d{1,2}|[Ⅰ-Ⅻ]|[상중하上中下])\s*[)）\]〕]/u;
function titleAt(h, row) {
  const main = rowMain(row.t);
  for (const t of main === row.t ? [main] : [row.t, main]) {
    const w = partsOf(t); let there = false;
    if (w.k.length < 5) continue;
    for (let at = h.k.indexOf(w.k), n = 0; at >= 0 && at <= 700 && n < 4; at = h.k.indexOf(w.k, at + 1), n++) {
      there = true;
      const end = at + w.k.length, from = h.at[at], last = h.at[end - 1] + 1, to = last + (CLOSE.exec(h.p.slice(last, last + 3)) || [''])[0].length;
      const before = /[^\p{L}\n]*$/u.exec(h.p.slice(0, from))[0], text = h.p.slice(from, to), after = h.p.slice(to, to + 90);
      if (!alike(w.body, tokens(text)) && !alike(w.body, tokens(text.replace(GLUED, ' ')))) continue;
      if (w.lead.length ? !alike(w.lead, tokens(before).slice(-w.lead.length)) : /(?:19|20)\d{2}\D{0,3}$/.test(before) && /(?:^|\n)$/.test(h.p.slice(0, from - before.length))) continue;
      if (w.tail.length ? !alike(w.tail, tokens(/^[^\p{L}]*/u.exec(after)[0]).slice(0, w.tail.length)) : ADDED.test(after) || (t === row.t && NEXT.test(after))) continue;
      const spot = { at, end, size: w.k.length, from, to: last }, sub = t === row.t ? 'its' : subtitled(h, spot, row.t.slice(main.length));
      return sub && { ...spot, both: main !== row.t && sub === 'its' };
    }
    if (there) return null;   // (its words, with other numbers)
  }
  return null;
}
// (only its main title there: the numbers of its subtitle stand on the page too, and a subtitle printed there is its own.
// 'its'; 'none' printed there; null: another's)
const bracketed = (s) => tokens((s.match(/[(（[〔]\s*(?:\d{1,2}|[Ⅰ-Ⅻ]|[상중하上中下])\s*[)）\]〕]/g) || []).join(' ')).join();
function subtitled(h, spot, rest) {
  const { k, lead, body, tail } = partsOf(rest), own = [...lead, ...body, ...tail];
  if (own.length) { const there = tokens(h.p); if (!own.every((n) => there.includes(n))) return null; }
  if (!/[-―—–:：~∼─]/.test(/^[^\p{L}]*/u.exec(h.p.slice(spot.to))[0])) return 'none';
  if (k.length < 4) return h.k.startsWith(k, spot.end) ? 'its' : null;
  if (bracketed(h.p.slice(spot.to, h.at[Math.min(spot.end + k.length + 4, h.at.length) - 1] + 5)) !== bracketed(unmarked(signed(rest)))) return null;
  const all = [...new Set((flat(signed(rest)).match(/[가-힣]{2,}/g) || []).map((w) => w.slice(0, 2)))], telling = all.filter((w) => !GENERAL.test(w));
  const ws = telling.length ? telling : all, sub = h.k.slice(spot.end, spot.end + 160);
  return ws.filter((w) => sub.includes(w)).length >= ws.length * 0.75 ? 'its' : null;
}
// every author of it beside the title there, after it or on the lines above it (four or more: three in four of them)
function bylineAt(h, spot, authors) {
  const near = [h.k, h.n].map((s) => s.slice(spot.end, spot.end + 420) + ' ' + s.slice(Math.max(0, spot.at - 120), spot.at));
  const n = authors.filter((a) => near.some((s) => s.includes(letters(a)))).length;
  return n === authors.length || (authors.length >= 4 && n >= authors.length * 0.75);
}
// Is it the page's whole title there, or a part of a longer one (〈…〉에 대한 토론, …의 재검토, 독일의 …), or the title of a work
// a note cites (홍길동, “…”, 『…』)? What stands right before and after it tells: the end of a line, a dash, a footnote's mark, an
// author — or more words of a title, a name and a comma
const LABEL = reads(/^(?:[가-힣]{0,6}논문|특집|기획|논단|시론|판례(?:평석|연구|평론|해설)|주제|제[가-힣]?주제|연구노트|자료|article|articles)*$/i);
const PART = reads(/^(?:의|에|을|를|과|와|에서|에서의|으로|으로서|로서|으로서의|로서의|에의|에게|에대한|에관한|에대하여|에관하여|에있어서|에있어서의|에따른|에의한)$/);
const GOES_ON = reads(/(?:의|에|을|를|과|와|및|에서|으로|대한|관한|위한|따른|의한|있는|하는|되는|적|된|할|인)$/);   // (a line that ends so is not the end of a title)
const HEADED = /\d\s*[권집호]|제\s*[권집호]|\(\s*(?:19|20)\d{2}|\bVol\b|\bNo\.|第|doi|https?:/i;   // (a running head)
function whole(h, spot, who) {
  const [, mark, line, word] = /^([^\p{L}\n]*)(\n?)[^\p{L}]*(\p{L}*)/u.exec(h.raw.slice(spot.to));
  const w = letters(word), names = who.map(letters), named = !!w && names.some((a) => w.startsWith(a) || a.startsWith(w));
  if (word && !named && (PART.test(w) || (!line && !/[-―—–:：~∼(〔\[<〈「『“"]/.test(mark) && !/[*†‡∗※\d]/.test(mark)))) return false;
  const [above, , near] = /(?:^|\n)([^\n]*?)([^\p{L}\n]*)$/u.exec(h.raw.slice(0, spot.from)), before = above.slice(0, above.length - near.length).trim();
  if (/[“"‘'「『]/.test(near) && /^[^\p{L}\n]*[”"’'」』]\s*,/u.test(h.raw.slice(spot.to))) return false;
  if (letters(before)) return !/,\s*[“"‘'「『]?\s*$/.test(near) && (LABEL.test(letters(before)) || HEADED.test(before));
  const up = h.raw.slice(0, spot.from - above.length).split('\n').map((l) => l.trim()).filter(Boolean).pop() || '';
  return !up || HEADED.test(up) || !GOES_ON.test(letters(up)) || LABEL.test(letters(up));
}
const near = (h, spot, who) => { const s = [h.k, h.n].map((x) => x.slice(spot.end, spot.end + 12)); return who.some((a) => s.some((x) => x.startsWith(letters(a)))); };   // (a short title: its author right under it)
const onAny = (heads, name) => { const k = letters(name); return k.length >= 2 && heads.some((h) => h.all.includes(k)); };
const shown = (heads, row) => heads.some((h) => h.all.includes(letters(rowMain(row.t)))) || (authorsOf(row) || []).some((a) => onAny(heads, a));
// a talk, or what was said of one, is no paper of a journal — though it bears the title of one
const TALK = /토론문|발표문|발제문|지정토론|종합토론|토론자|주제에\s*대한\s*토론|(?:토\s+론|발\s+표|발\s+제)\s+문(?![가-힣])/;
const talkOf = (heads, names) => names.some((n) => TALK.test(n) || naming.GENRE.test(n.split('_')[0].trim())) || heads.slice(0, 2).some((h) => TALK.test(h.raw.slice(0, 220)));

/* ---------- looking it up ---------- */
// the index's papers whose titles hold these words: the more words asked, the fewer rows fetched — fewer when a word is
// spaced otherwise there; when the words alone are many papers' (2020년 … 중요판례평석), with an author, and of the year printed (y) or
// the title's own as well. A title in hanja is asked as it reads and as it is printed.
// (a word by its first five letters, whatever its particle; the only word of a title, whole)
const wordsOf = (t, ko) => {
  const all = t.match(ko) || [], latin = t.match(/[A-Za-z]{4,}/g) || [];
  const own = [...new Set(all.length + latin.length > 1 ? all.map((w) => w.slice(0, 5)) : all)].sort((a, b) => b.length - a.length);
  return own.length > 2 ? own : [...own, ...new Set(latin)];
};
const asked = (s0) => { const s = naming.closed(s0); return [wordsOf(naming.hangulize(s), /[가-힣]{2,}/g), ...(naming.HAS_HAN.test(s) ? [wordsOf(s.normalize('NFKC'), new RegExp(`[가-힣${HAN}]{2,}`, 'g'))] : [])]; };
async function titled(title, { who = '', y = 0 } = {}) {
  const out = [], own = +(/(?:19|20)\d{2}/.exec(title) || [0])[0], spans = [...(own ? [[own - 1, own + 2]] : []), ...(y && y !== own ? [[y - 1, y + 1]] : [])];
  for (const ws of asked(title)) {
    for (const n of new Set([6, 3, 2].map((n) => Math.min(n, ws.length)))) {
      const q = ws.slice(0, n).join(' ');
      if (q.replace(/ /g, '').length < 4) break;
      const r = await kciq.search(q, { size: 12 }), rows = [...r.rows];
      if (r.total > r.rows.length && who) rows.push(...(await kciq.search(ws.slice(0, 2).join(' ') + ' ' + who, { size: 12 })).rows);
      if (r.total > r.rows.length) for (const [y0, y1] of spans) rows.push(...(await kciq.search(q, { size: 12, y0, y1 })).rows);
      if (rows.length) { out.push(...rows); break; }
    }
  }
  return out;
}
// … and where the words are spaced otherwise there (후대마도, 권 두언): asked again by the first letters of the title and of its
// words, each with the author's name
async function byName(title, who) {
  const t = naming.hangulize(title), ko = t.match(/[가-힣]{3,}/g) || [], heads = new Set([t.replace(/[^가-힣]/g, '').slice(0, 3), ...ko.sort((a, b) => b.length - a.length).map((w) => w.slice(0, 3))].filter((w) => w.length === 3));
  return (await Promise.all([...heads].slice(0, 4).map((w) => kciq.search(w + ' ' + who, { size: 12 })))).flatMap((r) => r.rows);
}
// a title cited with a slip (a particle, a letter of the record's): seventeen in twenty of the letters' pairs alike, and every number the
// same — (상) is not (하). Each with a telling word the other lacks, they are two papers (영국의 …, 미국의 …)
const pairs = (k) => new Set([...k].slice(1).map((c, i) => k[i] + c)), numbersOf = (t) => tokens(unmarked(signed(bare(t)))).join();
const lacks = (a, b) => (flat(b).toLowerCase().match(/[a-z가-힣]+/g) || []).some((w) => !GENERAL.test(w) && !letters(a).includes(w.replace(/[의적을를에와과]+$/, '').slice(0, 2)));
function slip(a, b) {
  const p = pairs(letters(a)), q = pairs(letters(b));
  return numbersOf(a) === numbersOf(b) && 2 * [...p].filter((x) => q.has(x)).length >= 0.85 * (p.size + q.size) && !(lacks(a, b) && lacks(b, a));
}
// the paper of the index a footnote cites ({ title, by: [names], y }): its title, whole or without its subtitle, and one of the
// names — without a name, its year. Of several the one of its year, its title whole before one with a subtitle more; one of
// another year only when it is alone, and with a subtitle more or less only when near. Else the only one of theirs, within
// a year of it, whose title differs by a slip. Else null
export async function cited({ title, by = [], y = '' }) {
  const names = by.map((n) => letters(asNames(n))), who = (by[0] && naming.personName(by[0])) || by[0] || '';
  // (스가와라 타카요시, cited by the one name)
  const his = (a) => names.includes(letters(asNames(a))) || a.split(/\s+/).some((n, i, l) => l.length > 1 && n.length > 2 && names.includes(letters(n)));
  const theirs = (rows) => [...new Map(rows.map((r) => [keyOf(r), r])).values()].filter((r) => (names.length ? (authorsOf(r) || r.a || []).some(his) : y && r.y === y));
  const ours = (rows) => theirs(rows).filter((r) => bears(r, title) || bears({ t: title }, r.t));
  const rows = await titled(title, { who, y: +y }), only = (l) => (l.length === 1 ? l[0] : null);
  let own = ours(rows);
  if (!own.length && who) { rows.push(...await byName(title, who)); own = ours(rows); }
  if (!own.length) return names.length ? only(theirs(rows).filter((r) => (!y || Math.abs(r.y - y) < 2) && slip(r.t, title))) : null;
  const met = (r) => (authorsOf(r) || r.a || []).filter(his).length;   // (one title by a writer, and again with the translator's name)
  own.sort((a, b) => met(b) - met(a));
  const exact = own.filter((r) => bears(r, title) && bears({ t: title }, r.t)), same = (l) => l.filter((r) => r.y === y);
  return same(exact)[0] || only(same(own)) || only(exact) || (!exact.length && (!y || Math.abs(own[0]?.y - y) < 3) ? only(own) : null);
}
// one of several records of one paper (registered twice, or printed again elsewhere): the one whose journal and issue the file
// prints; null when they cannot be told apart
function oneOf(rows, heads, line) {
  if (rows.length < 2) return rows[0] || null;
  const text = heads.map((h) => h.k).join(' '), j = letters((line && line.journal) || '');
  const score = (r) => { const k = letters(r.journal); return (k.length >= 2 && (k === j || text.includes(k)) ? 4 : 0) + (r.v && numbers1((line && line.issue) || heads[0]?.raw.slice(0, 400)).includes(r.v) ? 2 : 0) + (r.y && ((line && line.date) || heads[0]?.raw.slice(0, 400) || '').includes(r.y) ? 1 : 0); };
  const by = rows.map((r) => ({ r, s: score(r) })).sort((a, b) => b.s - a.s);
  return by[0].s > by[1].s ? by[0].r : null;
}
const keyOf = (r) => r.id || [r.journal, r.y, r.v, r.i, r.t].join('|');   // (a few records have no number of KCI's)
const numbers1 = (s) => String(s || '').match(/\d+/g) || [];
const people = (l) => [...l].map(letters).sort().join();
// the paper whose whole title stands at the head of a page, its authors beside it. (A page that lists several papers tells none;
// nor does a file with a list that holds the title: an issue and its contents)
function toldBy(pool, heads, line, title = '') {
  const hits = [], read = letters(title);
  const text = heads.map((h) => h.k).join(' ');
  for (const row of pool.values()) {
    const who = authorsOf(row), k = letters(rowMain(row.t)), i = read.indexOf(k);
    if (!who && ((row.a || []).length || k.length < 14 || !(read === k || text.includes(letters(row.journal))))) continue;   // (a record that names no author: a long title, and its journal there)
    if (heads.some((h) => k.length > 7 && h.list.includes(k)) || (i > 0 && !LABEL.test(read.slice(0, i)) && !HEADED.test(title))) continue;   // (the title read there begins with more than this one)
    for (const h of heads) { const at = titleAt(h, row), by = who || []; if (at && (at.size >= 8 || near(h, at, by)) && bylineAt(h, at, by) && whole(h, at, by)) { hits.push({ row, k, by: people(by), size: at.size }); break; } }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.k.length - a.k.length || b.size - a.size);
  const best = hits[0];
  if (!hits.every((h) => best.k.includes(h.k) && (h.by === best.by || !h.by || !best.by))) return null;
  const same = hits.filter((h) => h.k === best.k && h.size === best.size);
  return { row: oneOf(same.map((h) => h.row), heads, line) || best.row, unsure: same.length > 1 && !oneOf(same.map((h) => h.row), heads, line) };
}
// where the paper itself says it was published, set against a record of it: 'same' (that journal, and nothing against its issue
// or year), 'other' (another journal, another year, a thesis, a conference's papers), '' (it says nothing)
const ELSEWHERE = /(?:학위|석사|박사)\s*(?:학위)?\s*(?:청구)?\s*논문\s*$|^지도\s*교수|(?:학술\s*(?:대회|회의)|심포지[엄움]|세미나|콜로키[엄움]|워크[숍샵])\s*(?:자료집|발표집|발제집|논문집|발표\s*논문집)?\s*$|발표\s*(?:논문|자료)\s*집/;
async function placeOf(row, read, texts, heads) {
  if (heads.slice(0, 2).some((h) => h.raw.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6).some((l) => l.length < 41 && ELSEWHERE.test(l)))) return 'other';
  let p = read && read.journal ? { journal: read.journal, issue: read.issue, y: +String(read.date || '').slice(0, 4) } : null;
  if (!p) {
    const known = await kci.names().catch(() => null), c = printedCitation(texts.slice(0, 4).map(String), { known: { has: (k) => !!known && known.has(k) }, hangulize: naming.hangulize });
    if (c && c.found) p = { journal: c.journal, issue: [c.vol, c.no].filter(Boolean).join(' '), y: +((c.date && c.date.y) || 0) };
  }
  if (!p) { const y = +String((read && read.date) || '').slice(0, 4); return y && row.y && Math.abs(y - row.y) > 1 ? 'other' : ''; }
  const j = letters(p.journal), k = letters(row.journal), ns = digits(p.issue), want = [row.v, row.i].filter(Boolean).map((n) => String(n).replace(/^0+(?=\d)/, '')), its = digits(papers.issueText(row));
  const all = want.length > 1 && want.every((n) => ns.includes(n)), dy = p.y && row.y ? Math.abs(p.y - row.y) : 0;
  // (숭실대학교 법학논총: 법학논총 of 숭실대학교 — and of no other university)
  const more = j !== k && j.includes(k) ? j.replace(k, '') : '', near = j === k || (!!more && (!INSTITUTE.test(more) || letters(row.publisher).startsWith(more.slice(0, 2))));
  if (!near) return (all && !dy) || k.startsWith(j) ? '' : 'other';   // (its former name, its name cut short)
  // (제17권 제1호 is not 17|2, the next of a column under one title; 제32권 제1호 is 32|1-2, two issues in one)
  return dy > 1 || (ns.length === 2 && its.length > 1 && !ns.every((n) => its.includes(n))) || (dy && ns.length && !all) || (ns.length > 1 && want.length && !want.some((n) => ns.includes(n))) ? 'other' : 'same';
}
const INSTITUTE = reads(/(?:대학교|대학|학회|협회|연구소|연구원|학교)/);
// a line that may be a title, or a part of one: no sentence of the text (three full lines on end), no running head, no address
const titleLines = (raw) => {
  const ls = raw.split('\n').map((l) => l.trim()).filter(Boolean), n = ls.map((l) => letters(l).length), long = (i) => n[i] > 23;
  return ls.filter((l, i) => n[i] > 4 && l.length < 91 && !(long(i) && ((long(i - 1) && (long(i - 2) || long(i + 1))) || (long(i + 1) && long(i + 2)))) &&
    !/@|https?:|www\.|[.。]$/.test(l) && !(HEADED.test(l) && letters(l.replace(/제?\s*\d+\s*[권집호년월일면쪽]?|통권/g, '')).length < 10) && !/^(?:\d{1,2}\)|[Ⅰ-Ⅻ]\s*[.．]|[*†‡※])/.test(l));
};
// Which paper this is. fileName: the name it came with; name: the one it has now; read: its first pages as naming.js reads them
// (or none); pages: their texts, when nothing is read; line: where it is thought to be from; deep: every line of its first page
// that may be a title is looked for as well (up to ten questions, for a file its title does not tell).
// → { row, by: 'number' | 'doi' | 'text' | 'title', unsure, place } (unsure: of several records, whose issue is not told apart;
//   place: placeOf), { offer: row } a record of its title with nothing to bear it out, or with an author against it,
//   { conflict: true } (the number of another paper), or null
export async function tell({ fileName = '', name = '', read = null, pages = null, line = null, deep = false } = {}) {
  const ev = (read && read.ev) || {}, texts = ev.texts && ev.texts.length ? ev.texts : pages || [];
  const heads = headsOf(texts), words = heads.reduce((n, h) => n + h.words, 0);
  const page = ev.page || {}, cover = ev.cover || {};
  const plain = texts.length && !page.authors && !cover.authors ? naming.bylineOfText(texts[ev.page0 || 0]) : null;   // (its words alone, where the page was not read, or no author on it: they say it as well)
  const pageTitle = read && !read.misread && !read.titleFromFile && !page.rival ? page.title || '' : (!read && plain && plain.title) || '';
  const pageBy = (page.authors || cover.authors || (plain && plain.authors) || []).filter((a) => /^[가-힣]{2,5}$/.test(a));
  const names = [...new Set([fileName, name].filter(Boolean))].map((n) => { const p = naming.nameParts(n), title = String(p.title || '').replace(/_/g, ' ').trim(); return { title, authors: letters(title).startsWith(letters(n.replace(/(?:\.pdf)+$/i, ''))) ? null : p.authors }; });
  const ownTitles = names.map((n) => n.title).filter(Boolean), ownBy = (names.find((n) => n.authors) || {}).authors || null;
  const where = line || (read && read.journal ? { journal: read.journal, issue: read.issue, date: read.date } : null), y = +String((read && read.date) || (/(?:19|20)\d{2}/.exec((heads[0] || { raw: '' }).raw.slice(0, 200)) || [''])[0]).slice(0, 4);
  // (a talk, or what was said of one, is only ever a record that says so itself)
  const talk = talkOf(heads, [fileName, name]), pool = new Map(), take = (rows) => { for (const r of rows || []) if (r && !pool.has(keyOf(r)) && (!talk || TALK.test(r.t))) pool.set(keyOf(r), r); };

  // its title and its authors stand there: this paper — and where it was published, by what the page says. An author on the page
  // whom the record does not know makes it another version, unless the journal is the record's
  const placed = async (hit) => {
    const place = hit.by === 'doi' ? 'same' : await placeOf(hit.row, read, texts, heads), who = (authorsOf(hit.row) || []).map(letters), t = letters(hit.row.t);
    const more = who.length && pageBy.some((a) => who.includes(letters(a))) && pageBy.some((a) => !who.includes(letters(a)) && naming.isSurnameStart(a) && !t.includes(letters(a)));
    return more && place !== 'same' ? { offer: hit.row } : { ...hit, place };
  };
  const byDoi = async () => {
    const doi = ev.printed && ev.printed.doi; if (!doi) return null;
    const row = await kciq.doiArticle(doi).catch(() => null);
    return row && (heads.some((h) => titleAt(h, row)) || (!pageTitle && (authorsOf(row) || []).some((a) => onAny(heads, a)))) ? { row, by: 'doi' } : null;
  };
  const told = () => { const hit = toldBy(pool, heads, where, pageTitle); return hit && { ...hit, by: 'text' }; };
  const byText = async () => {
    const did = new Set(); let hit = null;
    for (const t of [pageTitle, cover.title || '', ...ownTitles]) {
      const k = letters(t);
      if (k.length < 5 || did.has(k)) continue;
      did.add(k); take(await titled(t, { who: pageBy[0] || (ownBy || [])[0], y }));
      if ((hit = told())) return hit;
    }
    const by = ownBy || (pageBy.length > 1 ? pageBy : null);
    if (by) { take((await kciq.search(by.join(' '), { size: 24 })).rows); if ((hit = told())) return hit; }
    else if (pageBy.length && y) { take((await kciq.search(pageBy[0], { size: 24, y0: y - 1, y1: y + 1 })).rows); if ((hit = told())) return hit; }   // (one author, in the year printed)
    // (all of a page's lines first, then what they tell: a list of papers names several, and is none of them)
    for (const h of deep ? heads : []) {
      for (const l of titleLines(h.raw)) { const k = letters(l); if (did.has(k) || did.size > 9) continue; did.add(k); take(await titled(l, { y })); }
      if ((hit = told())) return hit;
      if (h.words > 300) break;   // (the page its text begins on: its title stands no further)
    }
    return null;
  };

  const number = numberOf(fileName), numbered = number ? await kciq.article(number) : null;
  if (numbered) {
    // KCI's own download of that number. Only proof that it is another paper undoes it: neither its title nor any of its
    // authors stands on its first pages, and what stands there is another's
    if (words < 80 || shown(heads, numbered)) return { row: numbered, by: 'number' };
    const other = await byDoi() || await byText();
    if (other && other.row.id !== numbered.id) return placed(other);
    return pageTitle && pageBy.length && hangul(numbered.t) >= 5 ? { conflict: true } : { row: numbered, by: 'number' };
  }
  const hit = await byDoi() || await byText();
  if (hit) return placed(hit);

  // its title alone: the one record that bears it, with nothing on the page or in the file's name against it. Written where the
  // file's own name or the page gives one of its authors, or, for a long title, where there are no words to go by, the page prints
  // that very journal or its subtitle too, or has no title at all but every word of it; else only offered: others have written
  // under the same title
  const named = (r) => ownTitles.some((t) => bears(r, t));
  const rows = [...pool.values()].filter((r) => named(r) || (pageTitle && bears(r, pageTitle)));
  if (!rows.length || new Set(rows.map((r) => people(authorsOf(r) || []))).size > 1) return null;
  const row = oneOf(rows, heads, where) || rows[0], who = authorsOf(row) || [], unsure = rows.length > 1 && !oneOf(rows, heads, where), size = letters(rowMain(row.t)).length;
  const mine = (l) => (l || []).some((a) => who.some((w) => letters(w) === letters(a))), others = (l) => who.length > 0 && (l || []).some((a) => /[가-힣]/.test(a) && !mine([a]));
  if (others(pageBy) || others(ownBy)) return null;
  const place = await placeOf(row, read, texts, heads), spot = heads.map((h) => titleAt(h, row)).find(Boolean), all = heads.map((h) => h.all).join(' ');
  const spoken = () => !pageTitle && !pageBy.length && !all.includes(letters(rowMain(row.t))) && (flat(rowMain(row.t)).match(/[가-힣]{2,}/g) || []).every((w) => all.includes(w.slice(0, Math.max(2, w.length - 1))));
  if ((named(row) && mine(ownBy)) || (size >= 8 && (named(row) || spot) && who.some((a) => onAny(heads, a))) ||
      (size >= 14 && (words < 80 || place === 'same' || (spot && spot.both) || (named(row) && spoken())))) return { row, by: 'title', unsure, place };
  return { offer: row };
}

/* ---------- what its record says of it ---------- */
const digits = (s) => numbers1(String(s || '').replace(/\(\s*통권[^)]*\)/, '')).map((n) => n.replace(/^0+(?=\d)/, ''));
const UNIT = /^제\s*\d+\s*(?:권|집|호)(?:\s*제\s*\d+\s*호)?(?:\s*\(\s*통권[^)]*\))?$/;
// (the society as KCI's record has it — 비교사법 is 한국사법학회's since 2022 —, the one known for the journal where it names no one)
const societyIn = (journal, publisher) => { const s = naming.publisherOf(journal, publisher || naming.societyOf(journal, '')); return naming.nameless(s) ? '' : s; };
// where it was published: { journal, society, issue, date }. KCI keeps an issue's numbers alone (51, 3), so 집 or 권 is as the
// paper prints it when it prints the same numbers, else as the journal is known to count. printed: the page's own reading
export async function lineOf(row, printed = null, pages = null) {
  if (!row || !row.journal || !row.y) return null;
  let r = row;
  if (!r.m) {   // (a record without its month: the paper prints it, or the other papers of that very issue know it)
    const m = biblio.issueMonth(pages, r.i || r.v, r.y);
    if (m) r = { ...r, m: String(+m) };
    else if (r.publisher) {
      const s = await kciq.search('', { journal: r.journal + '\u0001' + r.publisher, y0: +r.y, y1: +r.y, sort: 'new', page: 1, size: 60 }).catch(() => null);
      const ms = new Set(((s && s.rows) || []).filter((x) => x.m && x.v === r.v && x.i === r.i).map((x) => +x.m));
      if (ms.size === 1) r = { ...r, m: String([...ms][0]) };
    }
  }
  let issue = papers.issueText({ journal: r.journal, v: r.v, i: r.i, y: r.y });
  const want = [r.v, r.i].filter(Boolean).map((n) => String(n).replace(/^0+(?=\d)/, '')), p = printed || {};
  if (want.length && UNIT.test(p.issue || '') && want.every((n) => digits(p.issue).includes(n)) && digits(p.issue).length <= want.length + 1) issue = String(p.issue).trim();
  const ym = r.m ? `${r.y}-${String(r.m).padStart(2, '0')}` : String(r.y);
  const society = naming.otherHouse(r.journal, r.y) ? '' : societyIn(r.journal, r.publisher);
  return { journal: r.journal, society: biblio.norm(society) === biblio.norm(r.journal) ? '' : society, issue, date: ym };
}

/* ---------- laid over what the shelf has ---------- */
// What the record of a paper whose name and line are in order adds to them (restOf): of the papers of its journal and year, the one
// that bears its title and its authors, in that issue — a few small files of the index, where a question by words takes many. null: none
export async function restAt(name, line) {
  const y = +String(line.date || '').slice(0, 4), found = [];
  const all = y ? (await kciq.journals()).filter((j) => jkey(j[0]) === jkey(line.journal)) : [], its = all.filter((j) => [societyIn(...j), naming.societyOf(...j)].some((s) => jkey(s) === jkey(line.society)));
  for (const [journal, publisher] of its.length ? its : all)
    for (const row of (await kciq.search('', { journal: journal + '\u0001' + publisher, y0: y, y1: y, sort: 'new', size: 999 })).rows) {
      const l = namedAs(name, { row, authors: authorsOf(row) || [], title: rowMain(row.t) }) && await lineOf(row);
      if (l && sameIssue(line, l)) found.push(restOf(row, name));
    }
  // (entered twice: what the two say differently is not taken; two titles are two papers)
  const one = (k) => (found.every((x) => x[k] === found[0][k]) ? found[0][k] : '');
  return found.length && found.every((x) => x.title === found[0].title) ? { title: found[0].title, authors: one('authors'), span: one('span') } : null;
}
const jkey = (s) => letters(String(s || ''));
// The name a file should have: the record's, where it still has its own (free), says no author, gives the title to someone
// the record does not know, or broke the title off in the middle. '' leaves it as it is.
export function betterName(now, rec, free) {
  const s = plain(now);
  if (!rec || !rec.name || s === rec.name || ownWords(s, rec)) return '';
  if (free || naming.downloadName(s) !== null) return rec.name;
  const at = s.indexOf('_'); if (naming.GENRE.test(s.slice(0, Math.max(0, at)).trim())) return '';
  const { authors, title } = naming.nameParts(s), t = title || s, k = letters(t), full = letters(rec.title), ours = byRecord(rec, authors);
  if (k !== full && !bears(rec.row, t)) return k.length >= 8 && full.startsWith(k) && ours ? rec.name : '';
  return ours ? '' : rec.name;
}
const plain = (n) => String(n || '').replace(/(?:\.pdf)+$/i, '');
const byRecord = (rec, authors) => !!(authors && authors.length) && authors.every((a) => (rec.authors || []).some((w) => letters(w) === letters(a)));
// A name the owner gave the file: its record's authors, and words of their own with the title or in its place — 홍길동_수사권 배분
// (수업용 발췌). A file's or a database's words with it are none (… 최종, … 원문)
const NOISE = reads(/(?:논문|원문|본문|전문|최종|수정|편집|완성|게재|인쇄|발행|복사|사본|파일|다운로드|학술지|저널|제|권|호|집|본|판|안|년|월)/g);
export function ownWords(now, rec) {
  const { authors, title } = naming.nameParts(plain(now)); if (!title || !byRecord(rec, authors)) return false;
  const full = letters(rec.row.t), k = letters(title); let more = k;
  if (full.includes(k)) return false;
  for (const w of [full, letters(rec.title), letters(rec.row.journal), letters(rec.row.publisher)]) if (w.length > 1) more = more.replace(w, '');
  return hangul(more.replace(NOISE, '')) > 1;
}
// (what the file is called is what the record says: its title, whole or its main part, and none but its authors)
export function namedAs(now, rec) {
  const s = plain(now), { authors, title } = naming.nameParts(s);
  return s === rec.name || (byRecord(rec, authors) && (letters(title) === letters(rec.title) || bears(rec.row, title)));
}
// The line it should have: what it lacks filled where it is of the same issue, else the record's whole (weak: only filled).
// null when nothing changes
export function sameIssue(cur, line) {   // (that journal, and nothing against its issue or its date)
  const c = cur || {}, issue = c.issue || '', date = c.date || '', a = digits(issue), b = digits(line.issue), months = (d) => +String(d).slice(0, 4) * 12 + (+String(d).slice(5, 7) || 0);
  return !!c.journal && !biblio.junkName(c.journal) && jkey(c.journal) === jkey(line.journal) && (!a.length || !b.length || a.every((n) => b.includes(n)) || b.every((n) => a.includes(n))) &&
    (!date || date.slice(0, 4) === line.date.slice(0, 4) || (date.length > 4 && line.date.length > 4 && Math.abs(months(date) - months(line.date)) <= 2));
}
export function betterLine(cur, line, weak = false) {
  if (!line) return null;
  const c = { journal: '', society: '', issue: '', date: '', ...(cur || {}) }, had = !!c.journal && !biblio.junkName(c.journal), a = digits(c.issue), b = digits(line.issue), same = sameIssue(c, line);
  const nobody = (s) => !s || !!naming.nameless(s);
  let out;
  if (same) out = { journal: c.journal, society: nobody(c.society) ? line.society || c.society : c.society, issue: a.length >= b.length ? c.issue : line.issue, date: c.date.length >= 7 ? c.date : line.date.length > c.date.length ? line.date : c.date };
  else if (!had || !weak) out = { ...line, society: line.society || (jkey(c.journal) === jkey(line.journal) && !nobody(c.society) ? c.society : '') };
  else return null;
  return ['journal', 'society', 'issue', 'date'].every((k) => (out[k] || '') === (c[k] || '')) ? null : out;
}
// Its name and line, as its record has them: { id, row, by, sure, name, title, authors, line } — read, pages as tell() takes them. No
// line for a version the paper itself says appeared elsewhere; sure: its number, its DOI, or the journal printed there bears it out
export async function recordOf(told, { read = null, pages = null, fileName = '' } = {}) {
  const { row, by, unsure, place = '' } = told, ev = (read && read.ev) || {}, texts = ev.texts && ev.texts.length ? ev.texts : pages;
  const given = (l) => (l && l.length && l.every((a) => /^[가-힣]{2,5}$/.test(a)) ? l : null);
  const authors = authorsOf(row) || given(ev.page && ev.page.authors) || given(naming.nameParts(fileName).authors), title = rowMain(row.t);
  const line = unsure || place === 'other' ? null : await lineOf(row, read && read.issue ? { issue: read.issue } : null, texts);
  // (a record without the subtitle that the page prints under that very title)
  const whole = line && read && read.subtitle && row.t === title && letters(read.title) === letters(title) ? { ...row, t: title + ' ' + read.subtitle } : row;
  return { id: row.id, row: whole, by, sure: by === 'number' || by === 'doi' || place === 'same', name: nameOf(authors, title), title, authors, line };
}

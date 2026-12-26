// 책장 (app.js's part): where a paper was published, its name, the catalogues' records
import * as api from './api.js';
import * as store from './store.js';
import * as match from './kci-match.js';
import { caseOf, CC, citation, dayOf, dotted, heading, judgmentOf, sameCase } from './judgment.js';
import { pdfkit, laws, naming, papers, research, biblio, kci, kciq, LOCAL_KCI, verify, $, esc, S, syncOn, liveFiles, fileById, folderPath, texted, citedY, infoAsked } from './app.js';
import { caseSheet, courtSheet } from './app-bills.js';
import { renderBg } from './app-draw.js';
import { fgWait, copyText, textOf } from './app-tables.js';
import { takeIndex, doOps } from './app-list.js';
import { renderUploads, mendTexts } from './app-upload.js';
import { getBytes } from './app-reading.js';
import { OCR, morePages, needsOcr, scanFound, ocrPageItems, ocrData } from './app-ocr.js';
import { authorText, isDoc, toast, sheet, closeSheet, promptBox, pubEditSheet, stem, shownName } from './app-ui.js';
/* ---------- where a paper was published (journal · society · date), read from its first page and kept in its page texts,
   and in the library's index too (f.paper), so every device shows it at once — a new one without fetching any paper's texts.
   S.info: id -> { journal, society, issue, date } or null, what this device read ---------- */
// (a new device reads a paper's texts every half second or so: their lines are drawn together — 1.5 s after the last one,
// and at least every 4 s while they keep coming — and then only the rows whose line changed are written: patchList)
let infoT = null, infoFirst = 0, infoDraw = false;
const livePapers = () => liveFiles().filter((f) => !isDoc(f));   // (a 한글 file has no journal, no author's name to find)
function notePaper(id, t, quiet, replace = false) {   // (replace: a correction the libraries or the paper's own head gave — writePaper)
  noteCited(id, t);
  if (!t || t.paper === undefined) return;
  if (Array.isArray(t.pages) && !stamped(t)) return;   // (a paper's texts whose line this engine did not read: an older one's guess)
  const v = refuted(id, t.paper) ? null : t.paper || null;
  queuePaper(id, v, replace);
  if (JSON.stringify(S.info[id] ?? null) === JSON.stringify(v) && id in S.info) return;
  S.info[id] = v;
  if (!quiet) infoDraw = true;
  const now = Date.now();
  if (!infoT) infoFirst = now;
  clearTimeout(infoT);
  infoT = setTimeout(() => {
    infoT = null;
    store.put('kv', 'paperInfo2', S.info);
    if (infoDraw && !S.reader) renderBg();
    infoDraw = false;
  }, Math.max(0, Math.min(1500, infoFirst + 4000 - now)));
}
// (a journal's name as misread or misprinted — 민주범학, 항공우주정책･법학회지 — set right wherever a line is made or shown)
// (and a journal not in Korean: its volume and issue as it writes them, Vol. 12, No. 1 — not 제12권 제1호; a label or a name
// read as the journal — Source: …, Author : … — taken off)
const fixedLine = (r) => {
  if (!r || !r.journal) return r;
  const j = naming.fixJournal(r.journal), iss = naming.issueStyle(j, r.issue || '', r.date);
  return j !== r.journal || iss !== (r.issue || '') ? { ...r, journal: j, issue: iss, society: r.society || '' } : r;   // (no society from a table: one witness)
};
const paperOf = (r0) => { const r = fixedLine(r0); return r && (r.journal || r.date) ? { journal: r.journal || '', society: r.society || '', issue: r.issue || '', date: r.date || '' } : null; };
// a line the paper refutes: dated before the works it cites (2015 for a paper whose footnotes cite 2023 — a footnote's journal
// read as its own): naming.refutedBy. citedY: id -> the two newest years its citations bear, from the paper's texts
const refuted = (id, v) => naming.refutedBy(citedY[id], +String((v && v.date) || '').slice(0, 4));
function noteCited(id, t) {
  if (!t || !Array.isArray(t.pages)) return;
  const c = naming.citedYears(t.pages).slice(0, 2);
  if (JSON.stringify(citedY[id] || null) === JSON.stringify(c)) return;
  citedY[id] = c; clearTimeout(noteCited.t); noteCited.t = setTimeout(() => store.put('kv', 'citedYears', citedY).catch(() => {}), 1500);
}
// a line the owner set by hand (or one checked against the paper itself): f.paperLock — shown as it is, none if it is none, and
// nothing read or asked later (on this device or another, by an older app too: the server keeps it) is laid over it
const locked = (f) => !!(f && f.paperLock);
const infoOf = (f) => { if (locked(f)) return fixedLine(f.paper || null); return fixedLine((f && (f.paper || S.info[f.id])) || null); };   // the index's (shared, newest) first, else what this device read (a line the paper refutes is not hidden: its row asks — clearRefuted)
// a paper's line written into the library's index as well (a few at a time, once each), never clearing what is there — and
// never taking anything from it: what this device read only fills what the index's line lacks (a month to a year, a 권호, a
// society), so a new device reading a paper's pages does not write 2008 over the 2008. 6. a library gave
const paperQ = new Map();
function queuePaper(id, v, replace = false) {
  const f = fileById(id);
  if (locked(f)) return;
  const cur = f && f.paper ? fixedLine(f.paper) : null, got = fixedLine(v);
  // (another journal read than the index's: nothing of it is laid over that line — no 권호 or date of one journal on another's)
  const other = !!cur && !!got && !!cur.journal && !!got.journal && !biblio.junkName(cur.journal) && biblio.norm(cur.journal) !== biblio.norm(got.journal);
  const want = paperOf(cur && !replace ? (other ? cur : biblio.fillLine(cur, got)) : v);
  if (!f || !want || refuted(id, want) || JSON.stringify(f.paper || null) === JSON.stringify(want)) return;
  paperQ.set(id, want);
  clearTimeout(queuePaper.t); queuePaper.t = setTimeout(flushPapers, 2500);
}
async function flushPapers() {
  if (!paperQ.size || !syncOn || !navigator.onLine) return;
  // (a paper whose texts were not yet looked at for the works it cites is looked at now: a line it refutes is never sent)
  for (const id of [...paperQ.keys()]) if (!(id in citedY) && texted.has(id)) { noteCited(id, await store.get('texts', id).catch(() => null)); if (!(id in citedY)) citedY[id] = []; }
  for (const [id, v] of [...paperQ]) if (refuted(id, v) || locked(fileById(id))) paperQ.delete(id);
  const ops = [...paperQ].map(([id, paper]) => ({ op: 'updateFile', id, set: { paper } }));
  paperQ.clear();
  if (!ops.length) return;
  try {
    await sendOps(ops);
  } catch (e) { /* the next start asks again */ }
}
function seedPapers() {   // what this device read before the index kept lines: written there once
  for (const f of livePapers()) if (S.info[f.id]) queuePaper(f.id, S.info[f.id]);
}
const pubText = (d) => (d ? d.replace(/^(\d{4})-(\d{2})(?:-\d{2})?$/, (m, y, mo) => `${y}. ${+mo}.`).replace(/^(\d{4})$/, '$1.') : '');   // 2018-03 → 2018. 3.; a year alone → 2018.
function paperLine(f) {   // 학술지 · 학회 · 발간일, as a citation lists them (a narrow screen leaves the society out, so the date stays in view)
  const b = paperBits(f);
  return b ? b.j + (b.d ? (b.j ? ' · ' : '') + b.d : '') + b.p : '';
}
// of a judgment, what the case is called (or its citation, under a name of the owner's own)
const caseLine = (f, is) => (stem(f.name) === citation(is) ? is.name : citation(is));
function paperBits(f) {   // paperLine's pieces: j 학술지 권호 (· 학회), d 발간일, p ' · 권호 확인 필요' (html each, '' when none); null for none
  const is = caseOf(f), i = infoOf(f);
  if (is) return caseLine(f, is) ? { j: esc(caseLine(f, is)), d: '', p: '' } : null;
  if (!i || !(i.journal || i.date)) return null;
  const jn = String(i.journal || '').replace(/[\s┃│|ㅣ]+$/, '');   // a stray rule character read with it
  // (the society the line holds, and none else: a table's society for the journal is one witness, never shown as the line's —
  // nor over the owner's clearing it; a journal read without its 권호 says so — the line is not to be copied into a footnote as it is)
  const soc = i.society || '';
  const part = jn && typeof naming.issuePartial === 'function' && naming.issuePartial(i);
  let j = jn ? esc(jn) + (i.issue ? ' ' + esc(i.issue) : '') : '';
  if (soc) j += j ? `<span class="soc"> · ${esc(soc)}</span>` : esc(soc);
  return { j, d: i.date ? esc(pubText(i.date)) : '', p: part ? '<span class="pl-part"> · 권호 확인 필요</span>' : '' };
}
function paperLineText(f) {   // the same, as plain words (a menu's head)
  const is = caseOf(f), i = infoOf(f);
  if (is) return caseLine(f, is);
  if (!i || !(i.journal || i.date)) return '';
  const jn = String(i.journal || '').replace(/[\s┃│|ㅣ]+$/, '');
  return [[jn, jn && i.issue].filter(Boolean).join(' '), naming.publisherOf(jn, i.society), i.date ? pubText(i.date) : ''].filter(Boolean).join(' · ');
}
// the line as a citation of the paper gives it: none for one the record refutes, '(권호 확인 필요)' where its issue is missing
function citeLine(f) {
  const i = caseOf(f) ? null : infoOf(f), line = i && (locked(f) || !refuted(f.id, i)) ? paperLineText(f) : '';
  return line && naming.issuePartial(i) ? line + ' (권호 확인 필요)' : line;
}
/* ---------- 인용 복사 (a paper's menu: a footnote; the choice's bar: 참고문헌), written by the formatter of the 원고 and the
   메모. Only a paper whose journal is known and not refuted by its own text can be cited; one without its 권호 says so. */
function citeOf(f) {
  const is = caseOf(f);
  if (is) return citation(is);
  const i = isDoc(f) ? null : infoOf(f);
  return i && i.journal && citeLine(f) ? citeFile(f) + (f.span ? `, ${f.span}면` : '') : '';
}
// A file's name holds the main title and, of three authors or more, the first (홍길동 외). The whole title and all the authors its
// record gives are kept beside it (f.title, f.authors: '' where the name says all of it) and stand in their place wherever the paper
// is cited, as long as the name still bears that very title, and none but those authors
const AND_OTHERS = /\s+외(?:\s*\d+\s*[인명])?$/;
const names = (au) => au.replace(AND_OTHERS, '').split(/\s*·\s*/).filter(Boolean);
function citeStem(f) {
  const is = caseOf(f);
  if (is) return citation(is);
  const name = stem(f.name), [by, t] = naming.filedBy(name), all = names(f.authors || '');
  const au = all.length && names(by).every((a) => all.includes(a)) ? f.authors : by, named = au === by ? name : au + '_' + t;
  if (!f.title) return named;
  const made = match.nameOf([by], match.rowMain(f.title)) === name;   // (the app's own name for it: as much of the title as a name has room for)
  if (!(made || match.bears({ t: f.title }, t))) return name;
  // (less what a file's name cannot hold, left out or a space in its place)
  const whole = papers.innerQuotes(f.title), held = (s, by) => s.replace(/[\\/:*?"<>|‘’]+/g, by).replace(/\s+/g, ' ').trim();
  if (f.nameLock && !made && !['', ' '].some((x) => held(whole, x).startsWith(held(t, x)))) {   // (a title put right by hand stands: of the record's only what comes after it)
    const { main } = papers.titleParts(whole);
    return papers.norm(main.replace(/</g, ' ')) === papers.norm(t) ? named + whole.slice(main.length) : named;
  }
  return au ? au + '_' + whole : whole.replace(/_/g, ' ');
}
const citeFile = (f) => naming.fileCite(citeStem(f), citeLine(f));
const citeName = (f) => shownName({ ...f, name: citeStem(f) + '.pdf' });   // (as a copied passage names its source: 저자, 제목)
const citeReady = () => import('./refs.js').catch(() => null);   // (asked for as the menu or the bar shows, so that the copy is still the tap's own)
async function citeCopy(files, list) {
  const refs = await citeReady(), lines = files.map(citeOf).filter(Boolean);
  if (!refs || !lines.length) { toast('복사하지 못했습니다'); return; }
  const recs = lines.map((l) => refs.parse(l, '논문')), left = files.length - lines.length;
  if (list) copyText(refs.bibliographyText(recs, { cases: true }), `참고문헌 ${refs.once(recs).length}편${left ? ` · 정보 없는 ${left}편 제외` : ''}`);
  else copyText(refs.full(recs[0]));
}
/* ---------- written, or only offered. A paper's name (저자_제목) and its line are written only where two witnesses of
   different kinds bear them out (biblio.confirm: the page and its head, a cover, a library's record of this very paper …);
   what one witness alone gives is kept with the file as a suggestion — f.suggest { name, paper, drop, why, at } — and its row
   says '확인 필요': the owner takes it with one tap (checkSheet). Meanwhile the file keeps its own name and the line stays
   empty: wrong is worse than empty. A name or a line the owner gave (nameLock, paperLock) is never changed automatically. */
const READ_V = 2;   // this engine's readings: a line an older one read (in a paper's texts, or kept on a device) is not taken again
// the stamp bound to the line itself, not to the texts that carry it: an older app that reads the texts, sets its own guess as
// t.paper and writes them back keeps paperV (it does not know it) but not this signature, so its guess is never taken for ours
const paperSig = (p) => `${READ_V}:${JSON.stringify(p ?? null)}`;
function stampPaper(t, p) { t.paper = p ?? null; t.paperV = READ_V; t.paperSig = paperSig(t.paper); return t; }
const stamped = (t) => !!t && t.paperV === READ_V && t.paperSig === paperSig(t.paper);
const readings = new Map();   // id → its first pages as read here in this session (naming.readFirstPages + withFileName)
const shareName = (f) => /^공유로 넣은 PDF/.test((f && f.name) || '');
// a name still the file's own (as it came, or a share's stand-in), never one the owner gave: the only names written automatically
const nameFree = (f) => !!f && !f.nameLock && (shareName(f) || (S.prefs.autoName !== false && (!f.orig || f.name === f.orig || misnamed(f))));
const plain = (n) => String(n || '').replace(/(?:\.pdf)+$/i, '');
// (or one an earlier reading wrote with no person for its author: a phrase of the English title — Cloud Computing_클라우드 …, a
// title of address — 대법관_…)
const OFFICE = /^(?:대법관|대법원장|재판관|헌법재판관|판사|검사|교수|박사|변호사|장관|위원장|의원)_/;
const misnamed = (f) => {
  const s = plain(f.name), cut = s.indexOf('_'), au = s.slice(0, cut), title = s.slice(cut + 1);
  return cut > 0 && !!f.orig && f.name !== f.orig && /[가-힣]/.test(title) && !naming.GENRE.test(au.trim()) && (/^[A-Za-z' ’-]+$/.test(au) || OFFICE.test(s));
};
let ownP = null;
const ownWorks = () => (ownP = ownP || research.mine().then((m) => (m && Array.isArray(m.own) ? m.own : [])).catch(() => { ownP = null; return []; }));
// what biblio.confirm is told besides the reading: the file's own name and folder, the paper's texts, the owner's works, KCI's list
async function confirmCtx(f, more = {}) {
  const t = f.id ? await store.get('texts', f.id).catch(() => null) : null;
  return { fileName: f.orig || f.name || '', folder: f.folder ? folderPath(f.folder).map((x) => x.name).join(' / ') : '', texts: t && Array.isArray(t.pages) ? t.pages : [],
    own: await ownWorks(), kciJournals: await kci.journals().catch(() => []), ...more };
}
/* ---------- a judgment on the shelf (judgment.js) is no paper: named as a note cites it, no library asked about it ---------- */
// name: what it is called from now on, if that is to change
const judged = (is, name) => ({ ...(name && { name }), nameLock: true, paper: null, paperLock: true, suggest: null, title: is?.day ? heading(is) : null });
const caseName = (is, was) => (is.day && S.prefs.autoName !== false ? citation(is) + (/\.hwpx?$/i.exec(was) || ['.pdf'])[0] : '');
// those put in before this was known, once: their names set right but for one the owner gave
async function judgmentRound() {
  const done = (await store.get('kv', 'judged1').catch(() => null)) || {};
  let put = false;
  for (const f of liveFiles().filter((x) => x.text && !x.pending && !done[x.id] && !caseOf(x)?.name && !needsOcr(x) && (caseOf(x) || isDoc(x) || (!locked(x) && !lineWhole(infoOf(x)))))) {
    if (document.hidden) break;
    await fgWait();
    const t = await textOf(f).catch(() => null); if (!t?.pages) continue;
    const is = judgmentOf(t.pages.slice(0, 2).join('\n').split('\n'));
    if (is) is.day = dayOf(is, t.pages.slice(-2).join('\n').split('\n'));
    if (is?.day) {
      // (its name apart, without the lock: the server then leaves one the owner gave, here or on another device, since this list was drawn)
      const name = !isDoc(f) && caseName(is, f.name), set = (x) => ({ op: 'updateFile', id: f.id, set: x });
      try { await sendOps([...(name ? [set({ name })] : []), set(judged(is))]); } catch (e) { break; }   // (next time)
      S.info[f.id] = null; put = true;
    }
    done[f.id] = 1;
  }
  if (put && !S.reader) renderBg();
  await store.put('kv', 'judged1', done);
}
// whether a file is that very case, by its number; and the file of a judgment asked for ({ no, court, date }: of a lower court's, whose
// number may be another's too, only with its court)
const isOfCase = (f, no) => !!caseOf(f)?.nos.includes(no);
function fileOfCase({ no, court = '', date = '' }) {
  return liveFiles().find((f) => {
    const is = isOfCase(f, no) && caseOf(f); if (!is) return false;
    return (court ? laws.courtName(is.court) === laws.courtName(court) : [CC, '대법원'].includes(is.court)) && (!date || !is.day || is.day === date);
  });
}
// a lower court's asked for by its number alone: meant as the one of that number kept here
function keptCase(q) {
  const f = !q.court && liveFiles().find((x) => isOfCase(x, q.no)), is = f && caseOf(f);
  return is ? { ...q, court: is.court, date: is.day || '' } : q;
}
// that judgment as 판례 has it: its text, who cites it, the articles it is about
function openCase(is) {
  if (is.court === CC) caseSheet(is.no, [], { name: is.name, date: dotted(is.day), joined: is.nos.length > 1 || is.more });
  else courtSheet(laws.courtRef({ court: is.court, date: is.day, no: is.no }));
}
/* ---------- KCI's record of the very paper (kci-match.js): asked first. Told by its number, its DOI, or its title and authors on
   its first pages, the paper's name and line are the record's, whole; what is read from the page alone is only for a paper the
   index does not hold. ---------- */
const within = (p, ms) => { let t; return Promise.race([p, new Promise((r) => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); };
// → its record (match.recordOf: { row, name, title, authors, line }), { offer } a record of the title alone, { conflict }, null:
// the index does not hold it; undefined: not reached in time, to be asked again
function recordFor(f, read, pages, { ms = 8000, deep = false } = {}) {
  if (!LOCAL_KCI) return Promise.resolve(null);
  const at = { fileName: f.orig || f.name || '', name: f.name || '', read, pages, line: infoOf(f), deep };
  return within((async () => {
    if (!(await kciq.ready())) return undefined;
    const told = await match.tell(at);
    return told && told.row ? match.recordOf(told, at) : told;
  })().catch(() => undefined), ms);
}
// the record's name for a file whose own name is not to be written over: offered, where the record is certain and says something else
const otherName = (f, rec) => (rec.sure && rec.name && !f.nameLock && S.prefs.autoName !== false && !match.namedAs(f.name, rec) && !match.ownWords(f.name, rec) && !naming.GENRE.test(plain(f.name).split('_')[0].trim()) ? rec.name : null);
// what of a file its record sets right: its name while it is still the file's own, names no author, or gives this very title to
// someone else; its line where the owner set none (a record the paper itself does not bear out only fills one of the same issue).
// What was offered before goes once it is settled: written, or what the file has says the same. What a certain record says
// otherwise than the file and is not to be written over it is offered. Null when all is well
function recordSet(f, rec, free = nameFree(f)) {
  const set = {}, cur = infoOf(f), line = rec.line && !refuted(f.id, rec.line) ? rec.line : null;
  const may = !f.nameLock && (S.prefs.autoName !== false || shareName(f)), name = may ? match.betterName(f.name, rec, free) : '';
  if (name) set.name = name + '.pdf';
  const next = line && !locked(f) ? match.betterLine(cur, line, !rec.sure) : null;
  if (next) set.paper = next;
  const named = !!name || match.namedAs(f.name, rec), lined = !!next || (!!line && match.sameIssue(cur, line));
  if (lined) Object.assign(set, restSet(f, rec, set.name));
  const parts = [...(named ? ['name'] : []), ...(lined ? ['paper'] : [])], had = f.suggest || null;
  let left = had && parts.length ? suggestLess(f, parts) : had;
  const says = (k, v) => { left = { ...(left || {}), ...v, why: [...((left && left.why) || []).filter((w) => !k.some((x) => w.startsWith(x + ':'))), ...k.map((x) => x + ':KCI 일치')], at: Date.now() }; };
  if (!named && otherName(f, rec) && (had || {}).name !== rec.name) says(['name'], { name: rec.name });
  if (line && !lined && !locked(f) && rec.by === 'text' && !(had && had.paper)) { const ks = LINE_KEYS.filter((k) => line[k] && line[k] !== (cur[k] || '')); says(ks, { paper: line }); }
  if (JSON.stringify(left) !== JSON.stringify(had)) set.suggest = left;
  return Object.keys(set).length ? set : null;
}
// (taken from the record of the very issue the file's line names)
const restSet = (f, rec, name) => {
  const rest = match.restOf(rec.row, name || f.name);
  if (rec.row.t === rec.title && f.title && match.rowMain(f.title) === rec.title) rest.title = f.title;   // (a subtitle its page gave, which this record does not know)
  return Object.keys(rest).every((k) => rest[k] === f[k]) ? null : rest;
};
async function sendOps(ops) {
  for (let i = 0; i < ops.length; i += 40) await takeIndex((await api.opsTogether(ops.slice(i, i + 40))).index);
}
// (borne out by the record: what its own text prints elsewhere — the issue of a work it cites — is not asked about: libraryInfo)
async function borneOut(id) { verAsked ||= (await store.get('kv', 'verify1').catch(() => null)) || {}; verAsked[id] = Date.now(); store.put('kv', 'verify1', verAsked).catch(() => {}); }
async function settleRecord(id, rec) {
  const f = fileById(id); if (!f || f.trashed) return false;
  const set = recordSet(f, rec);
  if (rec.line) await borneOut(id);
  if (!set) return false;
  try { await sendOps([{ op: 'updateFile', id, set }]); } catch (e) { return false; }   // (next time)
  if (set.paper) S.info[id] = set.paper;
  return true;
}
// a file name that tells nothing of the paper: a shop's, KCI's or a database's number
const numbered = (f) => naming.downloadName(plain(f.name)) === '';
// the authors a file's own name gives — none where the name is only the title, its spaces underscores (가상국과_연합의_행정부에_)
const fileAuthors = (name, title) => (biblio.norm(title).startsWith(biblio.norm(plain(name))) ? null : naming.nameParts(name).authors);
// → biblio.confirm's answer, with the record's name and line in place of the page's where the index holds the paper. known: the
// record, when it says both (nothing is left to ask of anyone). told: what the index said, for a second call with more to go by
async function confirmOf(f, read, more, ms) {
  try {
    const ctx = await confirmCtx(f, more);
    const told = more && 'told' in more ? more.told : await recordFor(f, read, ctx.texts, { ms, deep: nameFree(f) });
    const rec = told && told.row ? told : null, conflict = !!(told && told.conflict);
    const c = biblio.confirm(read, ctx);
    c.told = told;
    const by = fileAuthors(ctx.fileName, c.title.value);
    const authors = c.authors.value || [];
    if (conflict || (authors.length && by?.some(a=>!authors.includes(a))) ||
        authors.some(a=>ctx.kci?.authorOk?.[a]===false) || c.title.against.includes('kci')) {
      c.suggest.name = null;
      c.name = null;
    }
    if (rec) {
      if (rec.name) { c.name = match.ownWords(f.name || f.orig, rec) ? null : nameFree(f) ? rec.name : otherName(f, rec); c.suggest.name = null; c.authors = { ...c.authors, src: ['kci'], sure: true, against: [] }; }   // (over a name not the file's own it is only offered: settle)
      if (rec.line) { c.line = rec.line; c.suggest.line = null; }
      if (rec.name && rec.line) c.known = rec;
      if (rec.name || c.name) return c;
    }
    // (a number says nothing: what page 1 itself says, with nothing against it, is written for it — else a title alone)
    const bare = (t) => t.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!c.name && !conflict && numbered(f) && nameFree(f) && !c.title.against.length && !c.authors.against.length && !c.why.length && c.title.value && !read?.misread) {
      if (naming.runsOn(c.title.value)) c.suggest.name = null;   // (… 만족을 얻는: its last word read as an author)
      else if (c.authors.value?.length && c.suggest.name) c.name = c.suggest.name;
      else if (c.title.sure) c.name = bare(c.title.value);
    }
    if (rec && !c.name && numbered(f) && nameFree(f)) c.name = bare(rec.title);   // (a record that names no author)
    if (told && told.offer && !c.name && !authors.length) { c.suggest.name = match.nameOf(match.authorsOf(told.offer), match.rowMain(told.offer.t)) || null; if (c.suggest.name) c.authors.src.push('kci'); }
    return c;
  } catch { return null; }
}
// the catalogues asked about a paper: 국회도서관 and 국립중앙도서관 by its title, Crossref by the DOI its first page prints, and
// KCI by the number of a KCI download's own name (KCI_FI002873432.pdf: its record, and whether each name read is its author's).
// st: how each went — 'ok', 'none' (no record), 'fail' (not reached: nothing is taken from it, the paper is asked again later)
async function catalogues(f, read, c0) {
  const ctx = {}, st = {};
  const title = ((c0 && c0.title.value) || naming.nameParts(f.orig || f.name).title || '').replace(/_/g, ' ').trim();   // (a download's name has _ for its spaces)
  if (/[가-힣㐀-鿿]/.test(title) && libNorm(title).length >= 6) {
    try { ctx.nanet = await nanetRows(title); st.nanet = ctx.nanet.length ? 'ok' : 'none'; } catch (e) { st.nanet = 'fail'; if (e && e.code === 'busy') st.busy = true; }
    try { const d = await api.nlib('search', { apiType: 'json', srchTarget: 'title', kwd: mainTitle(title).slice(0, 60), pageNum: '1', pageSize: '10' }); ctx.nl = (d && Array.isArray(d.result) && d.result) || []; st.nl = ctx.nl.length ? 'ok' : 'none'; } catch (e) { st.nl = 'fail'; }
  }
  const ev = (read && read.ev) || {};
  const doi = (ev.printed && ev.printed.doi) || verify.doisOf((ev.texts || [])[ev.page0 || 0] || '')[0] || '';
  if (doi) { try { ctx.crDoi = await papers.crossrefDoi(doi); st.crossref = ctx.crDoi ? 'ok' : 'none'; } catch (e) { st.crossref = 'fail'; } }
  const artiId = kci.artiIdOf(f.orig) || kci.artiIdOf(f.name);
  if (artiId) {
    const rec = await kci.record(artiId).catch(() => null);
    if (!rec) st.kci = 'fail';   // (not reached, or no such paper: asked again later)
    else {
      // (its authors asked of KCI only for a record of the title read: a record of another paper is against it, whoever wrote it)
      const authorOk = {}, read0 = (c0 && c0.title.value) || '';
      if (biblio.kciSame(read0, rec)) for (const n of ((c0 && c0.authors.value) || []).slice(0, 4)) authorOk[n] = await kci.authorIs(n, rec.authorIds).catch(() => null);
      ctx.kci = { ...rec, authorOk }; st.kci = 'ok';
    }
  }
  return { ctx, st };
}
// why a value is only offered, in a few words: what bore it out, and the catalogues that did not (첫 쪽만 · 국회도서관 일치 안 함)
const KIND = { page: '첫 쪽', cover: '표지', head: '머리글', repeat: '다른 쪽', doi: 'DOI', abstract: '초록', roman: '로마자 이름', file: '파일 이름', folder: '폴더 이름',
  nanet: '국회도서관', nl: '국립중앙도서관', crossref: 'Crossref', kci: 'KCI', own: '내 논문 목록', text: '본문', dict: '학회 목록', position: '쪽 위치' };
// A catalogue is said to disagree only when its record of this very paper gives another value (against); one that holds this
// paper but not this part (국회도서관 has no 권호) says nothing; one reached with no record of this paper: 기록 없음. One not
// reached says nothing either (it is asked again, and the reason written again then).
function evidence(src, st = {}, sure = false, against = [], matched = []) {
  const has = [...new Set((src || []).map((k) => KIND[k]).filter(Boolean))];
  if (sure && has.length) return has.join('·') + ' 일치';   // (a value two witnesses bear out, offered beside one the owner set)
  const out = [has.length ? has.join('·') + (has.length === 1 ? '만' : '') : '근거 없음'];
  for (const k of ['nanet', 'nl', 'crossref', 'kci']) {
    if (!st[k] || st[k] === 'fail' || (src || []).includes(k)) continue;
    if ((against || []).includes(k)) out.push(KIND[k] + ' 일치 안 함');
    else if (!(matched || []).includes(k) && k !== 'kci') out.push(KIND[k] + ' 기록 없음');
  }
  return out.join(' · ');
}
const LINE_KEYS = ['journal', 'society', 'issue', 'date'];
const lineEq = (a, b) => LINE_KEYS.every((k) => ((a && a[k]) || '') === ((b && b[k]) || ''));
const covers = (a, b) => !!a && LINE_KEYS.every((k) => !(b && b[k]) || (a[k] || '') === b[k]);   // every part b has, a has the same
// what a file's suggestion still offers (its name or line may have been set since): { name, paper: { the parts that differ },
// whole: the offered line as it is, drop } — or null
function offerOf(f) {
  const g = f && f.suggest; if (!g || f.trashed) return null;
  const name = g.name && !f.nameLock && g.name !== stem(f.name) ? g.name : '';
  const cur = infoOf(f) || {};
  const paper = {};
  if (g.paper) for (const k of LINE_KEYS) if (g.paper[k] && g.paper[k] !== (cur[k] || '')) paper[k] = g.paper[k];
  const drop = !!g.drop && !locked(f) && !!(cur.journal || cur.date) && !Object.keys(paper).length;
  return name || Object.keys(paper).length || drop ? { name, paper, whole: g.paper || null, drop } : null;
}
// f.suggest without the parts taken (name, paper), or null when nothing is left
function suggestLess(f, parts) {
  const g = f && f.suggest; if (!g) return null;
  const v = { ...g };
  if (parts.includes('name')) delete v.name;
  if (parts.includes('paper')) { delete v.paper; delete v.drop; }
  v.why = (g.why || []).filter((w) => !parts.some((p) => (p === 'name' ? /^name:/ : /^(?:journal|society|issue|date|drop):/).test(w)));
  return v.name || v.paper || v.drop ? v : null;
}
// what a reading leaves on a file (c: biblio.confirm's answer, st: the catalogues asked): a sure name written where the name is
// still the file's own; with line, a sure line written or filled in (biblio.fillLine: never over another journal's), unless the
// owner set it; and the rest offered (f.suggest) — the page's whole reading, never parts of two. True when something changed.
async function settle(id, c, st = {}, { line = false } = {}) {
  const f = fileById(id); if (!f || f.trashed || !c) return false;
  const set = {}, why = [];
  // the name
  let sName = null;
  if (c.name && nameFree(f)) { if (stem(f.name) !== c.name) set.name = c.name + '.pdf'; }
  else if (!f.nameLock && (S.prefs.autoName !== false || shareName(f)) && !naming.GENRE.test(plain(f.name).split('_')[0].trim())) {   // (발표문_…: the owner's own word for it)
    const cand = c.name || (nameFree(f) ? c.suggest.name : null);
    if (cand && cand !== stem(f.name)) {
      sName = cand;
      const weak = !c.authors.sure || c.name ? 'authors' : 'title';
      why.push('name:' + evidence(c[weak].src, st, !!c.name, c[weak].against, c.matched));
    }
  }
  // the line
  const cur = f.paper ? fixedLine(f.paper) : null;
  const sure = c.line && (c.line.journal || c.line.date) && !refuted(id, c.line) ? paperOf(c.line) : null;
  let next = cur;
  if (sure && !locked(f)) next = cur ? biblio.fillLine(cur, sure) : sure;
  let offer = null;
  if (sure && !covers(next, sure)) offer = sure;   // (a sure line another than the one kept — the owner's, or another journal's)
  else if (c.line && !sure) offer = paperOf(c.line);   // (a sure line the paper's own texts refute)
  else if (c.suggest.line && !locked(f)) offer = paperOf(c.suggest.line);
  if (offer && covers(next, offer)) offer = null;
  if (offer) for (const k of LINE_KEYS) if (offer[k] && offer[k] !== ((next && next[k]) || '')) why.push(k + ':' + evidence(c[k].src, st, c[k].sure, c[k].against, c.matched));
  const g = f.suggest || null;
  const keepDrop = !!(g && g.drop && cur && refuted(id, cur) && !offer);
  const sug = sName || offer || keepDrop ? { ...(sName ? { name: sName } : {}), ...(offer ? { paper: offer } : {}), ...(keepDrop ? { drop: true } : {}),
    why: [...why, ...(keepDrop ? (g.why || []).filter((w) => /^drop:/.test(w)) : [])], at: Date.now() } : null;
  const same = (a, b) => JSON.stringify(a ? { n: a.name, p: a.paper, d: a.drop, w: a.why } : null) === JSON.stringify(b ? { n: b.name, p: b.paper, d: b.drop, w: b.why } : null);
  if (!same(sug, g)) set.suggest = sug;
  let changed = false;
  if (Object.keys(set).length) {
    try {
      await sendOps([{ op: 'updateFile', id, set }]); changed = true;
    } catch (e) { /* next time */ }
  }
  if (line && next && !lineEq(next, cur) && !locked(fileById(id) || f)) changed = (await writePaper(fileById(id) || f, cur, next)) || changed;
  return changed;
}
// a paper's first pages as read here (this session's reading, else read again from the PDF on this device: undefined when the
// PDF is not here, null when nothing could be read)
async function readingOf(f) {
  if (readings.has(f.id)) return readings.get(f.id);
  if (!S.cached.has(f.id) && !(numbered(f) && nameFree(f) && !navigator.connection?.saveData)) return undefined;   // (a number for a name: its PDF is fetched for it, once)
  let doc = null;
  try {
    doc = await pdfkit.openBytes(await (await getBytes(f)).arrayBuffer());
    const o = f.ocr ? await ocrData(f) : null;
    const items = async (i) => {
      if (i >= doc.numPages) return null;
      if (o && o.pages && o.pages[i]) { const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 }); pg.cleanup(); return ocrPageItems(i, o.pages[i], vp.width, vp.height); }
      return (await pdfkit.pageItems(doc, i)).page;
    };
    const r = naming.withFileName(naming.readFirstPages(await items(0), await items(1), await morePages(doc, items), await kci.names()), f.orig || f.name);
    readings.set(f.id, r);
    return r;
  } catch (e) { return undefined; } finally { if (doc) doc.destroy(); }
}
// the papers to be looked up in the catalogues (new ones, just read): id → { at, tried } (kv confirmQ)
let confQ = null;
async function confirmLater(id) {
  if (!confQ) confQ = (await store.get('kv', 'confirmQ').catch(() => null)) || {};
  confQ[id] = { at: Date.now(), tried: 0 };
  store.put('kv', 'confirmQ', confQ).catch(() => {});
}
// after a batch of uploads: one quiet word when some of the new papers want the owner's look (none when all were confirmed)
const upNew = new Set();
let batch = [];   // (those of them, looked at one after another)
function upCheck(force) {
  if (!upNew.size || S.uploads.some((u) => !['done', 'dup', 'error'].includes(u.status))) return;
  if (!force && confQ && [...upNew].some((id) => confQ[id] && !confQ[id].tried)) return;   // (not yet looked up)
  const ids = [...upNew].filter((id) => offerOf(fileById(id)));
  upNew.clear(); clearTimeout(upCheck.t);
  renderUploads();
  if (ids.length) upSay(batch = [...new Set([...batch, ...ids])]);
}
// (the toast leads to the first of them. While the panel shows them, each with its own way in and no sheet over it, it alone says
// so.) Not over a paper being read — on a phone it sat on the middle of the text for its six seconds: kept until the shelf is
// back (closeReader), and said then of those still wanting a look
let upHeld = null;
function upSay(ids) {
  if (ids) upHeld = ids;
  if (!upHeld || document.querySelector('.reader-host')) return;
  const now = upHeld.filter((id) => offerOf(fileById(id))); upHeld = null;
  if (now.length && !document.querySelector('.ck-lead') && (document.querySelector('.sheet-wrap') || !$('.uploads:not([hidden]) [data-up-chk]'))) toast(`${now.length}편은 정보 확인이 필요합니다`, 6000, { label: '보기', fn: () => checkSheet(now[0]) });
}
// the sheet: each value offered with what bore it out; 모두 쓰기 takes them all (and locks them: the owner's now), 이것만 one part,
// 고치기 opens the name or the line to be written by hand, 그대로 두기 keeps what is there (also the owner's now)
const FIELD_LABEL = { name: '이름', journal: '학술지', society: '학회', issue: '권호', date: '발간일', drop: '학술지 정보' };
function checkSheet(id) {
  const f = fileById(id), o = offerOf(f);
  if (!o) { if (f && f.suggest) doOps([{ op: 'updateFile', id, set: { suggest: null } }]); return; }
  const whyOf = (k) => ((f.suggest.why || []).find((w) => w.startsWith(k + ':')) || '').slice(k.length + 1);
  const cur = infoOf(f) || {};
  // (a line of another journal is taken whole or not at all: no 권호 of one journal on another's — nor a society or an issue
  // kept from a line with no journal, which came from another record; what the whole drops is shown, so 모두 쓰기 says all it writes.
  // With no line yet, nothing of another record is there to mix with: each part may be taken alone)
  const other = !!o.paper.journal && LINE_KEYS.some((k) => cur[k]);
  const gone = other && o.whole ? LINE_KEYS.filter((k) => cur[k] && !o.whole[k]) : [];
  const parts = [...(o.name ? ['name'] : []), ...LINE_KEYS.filter((k) => o.paper[k] || gone.includes(k)), ...(o.drop ? ['drop'] : [])];
  const each = parts.length > 1 && !(other && !o.name);   // (another journal's line: one whole, no part of it alone)
  const val = (k) => (k === 'name' ? esc(o.name) : k === 'drop' ? `<s>${esc(paperLineText(f))}</s> <span class="ck-note">빼기</span>` : gone.includes(k) ? '<span class="ck-note">없음</span>' : esc(k === 'date' ? pubText(o.paper.date) : o.paper[k]));
  const rowOf = (k) => `<li data-k="${k}"><span class="ck-f">${FIELD_LABEL[k]}</span><span class="ck-v">${val(k)}${k !== 'name' && k !== 'drop' && cur[k] ? `<span class="ck-was">지금 ${esc(k === 'date' ? pubText(cur[k]) : cur[k])}</span>` : ''}<span class="ck-why">${esc(gone.includes(k) ? '이 기록에는 없음' : whyOf(k) || '한 곳에서만 확인됨')}</span></span>${each && !(other && k !== 'name' && k !== 'journal') ? `<button class="btn small ghost ck-one" data-one="${k}">이것만</button>` : '<span></span>'}</li>`;
  const left = batch.includes(id) ? batch.filter((x) => offerOf(fileById(x))).length : 0;
  const next = () => { const x = batch.includes(id) && !offerOf(fileById(id)) && batch.find((k) => offerOf(fileById(k))); if (x && !document.querySelector('.sheet-wrap')) checkSheet(x); };
  const box = sheet(`<h2>정보 확인${left > 1 ? ` <small>${left}편</small>` : ''}</h2><p class="sheet-p small">${esc(shownName(f))}</p><p class="sheet-p small ck-lead">${o.drop && !o.name ? '본문과 맞지 않아 보이는 학술지 정보입니다.' : (o.name && !nameFree(f)) || (Object.keys(o.paper).length && locked(f)) ? '지금 정보와 다른 기록이 있습니다. 지금 것은 그대로 둡니다.' : '한 곳에서만 확인되어 아직 쓰지 않은 정보입니다.'}</p><ul class="ck-list">${parts.map(rowOf).join('')}</ul>`
    + `<div class="row-btns"><button class="btn ghost keep">그대로 두기</button><span class="sp"></span><button class="btn ghost fix">고치기</button><button class="btn primary ok">${each ? '모두 쓰기' : o.drop ? '빼기' : '쓰기'}</button></div>`);
  // (written to meanwhile — by the round, by another device: what the sheet shows is no longer what 모두 쓰기 would mix with)
  const asIs = () => { const x = fileById(id); return JSON.stringify([x && x.name, x && infoOf(x), (x && x.suggest) || null]); }, shown = asIs();
  const moved = () => { if (asIs() === shown) return false; closeSheet(); if (offerOf(fileById(id))) checkSheet(id); else toast('정보가 방금 바뀌었습니다'); return true; };
  const take = async (ks) => {
    const now = fileById(id); if (!now || moved()) return;
    const set = {}, taken = [];
    if (ks.includes('name') && o.name) { set.name = o.name + '.pdf'; set.nameLock = true; taken.push('name'); }
    const pk = ks.filter((k) => LINE_KEYS.includes(k));
    if (ks.includes('drop')) { set.paper = null; set.paperLock = true; taken.push('paper'); }
    else if (pk.length) {
      const c0 = infoOf(now) || {};
      // (all of it, or a part of the same journal's line: the line as kept with that part; another journal's: the offer whole)
      const line = other && pk.includes('journal') ? { journal: '', society: '', issue: '', date: '', ...o.whole } : { journal: c0.journal || '', society: c0.society || '', issue: c0.issue || '', date: c0.date || '', ...Object.fromEntries(pk.map((k) => [k, o.paper[k]])) };
      set.paper = paperOf(line); set.paperLock = true;
      if (pk.length === Object.keys(o.paper).length || (other && pk.includes('journal'))) taken.push('paper');
      S.info[id] = set.paper;
    }
    const left = suggestLess(now, taken);
    const after = { ...now, ...set, suggest: left };
    set.suggest = left && offerOf(after) ? left : null;
    closeSheet();
    await doOps([{ op: 'updateFile', id, set }], taken.length || ks.length > 1 || !each ? '확인했습니다' : '반영했습니다');
    if (!S.reader) renderBg();
    if (S.uploads.length) renderUploads();   // (its row in the upload panel: checked)
    next();
  };
  $('.ok', box).onclick = () => take(parts);
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-one]'); if (b) take(b.dataset.one === 'journal' && other ? LINE_KEYS.filter((k) => o.paper[k]) : [b.dataset.one]); });
  $('.keep', box).onclick = async () => {
    if (moved()) return;
    const set = { suggest: null };
    if (o.name) set.nameLock = true;
    if (Object.keys(o.paper).length || o.drop) { set.paper = paperOf(cur) || null; set.paperLock = true; }
    closeSheet();
    await doOps([{ op: 'updateFile', id, set }]);
    if (!S.reader) renderBg();
    if (S.uploads.length) renderUploads();
    next();
  };
  // (a name and a line offered: the name first, then the line, one sheet after the other)
  $('.fix', box).onclick = async () => {
    if (moved()) return;
    if (o.name && !(await renameFile(id, o.name))) return;
    if (!o.name || Object.keys(o.paper).length || o.drop) { pubEditSheet(fileById(id) || f, o.drop ? {} : { ...cur, ...(other ? o.whole : o.paper) }); document.querySelector('.sheet-wrap')._closed = next; } else next();
  };
}
// the title a name gives is the one the file has, in its name or as its record says it
const titled = (f, t) => { const was = naming.filedBy(stem(f.name))[1]; return t === was || match.bears({ t: f.title || was }, t); };
// '홍길동, 김가상, 제목', as the shelf shows a name, typed as one: authors are told from a title with a comma of its own (표현의
// 자유, 그 한계) by being the paper's — in the name it has, came with or is offered, or in its record — or by the title after them
function asFiled(n, f) {
  if (n.includes('_')) return n;
  const theirs = [f.name, f.orig, f.suggest?.name].map((x) => naming.filedBy(stem(x || ''))[0]).concat(f.authors || '').flatMap(names);
  return [...n.matchAll(/\s*,\s*(?=\S)/g)].reduce((out, c) => {
    const who = n.slice(0, c.index).replace(/(?<=[가-힣])\s*,\s*/g, '·'), title = n.slice(c.index + c[0].length);
    return who && (names(who).every((a) => theirs.includes(a)) || titled(f, title)) ? who + '_' + title : out;
  }, n);
}
// 이름 바꾸기: the name given by hand is kept (nameLock) — nothing automatic renames it, and a suggested name is dropped
async function renameFile(id, value) {
  const f = fileById(id); if (!f) return;
  const typed = await promptBox('이름 바꾸기', '파일 이름', value || stem(f.name), '바꾸기', f.orig && f.orig !== f.name ? stem(f.orig) : null);
  if (!typed) return false;
  const n = asFiled(typed, f);
  const ext = (/\.hwpx?$/i.exec(f.name) || ['.pdf'])[0], set = { name: n.endsWith(ext) ? n : n + ext, nameLock: true };
  const is = caseOf(f), other = caseOf(set);
  // (a judgment stays one under any name but a paper's, 김가온_…; another case's citation is taken at its word)
  if (is) set.title = authorText({ name: stem(set.name) }) ? null : heading(other && !sameCase(other, is) ? other : is);
  else if (!titled(f, naming.filedBy(stem(set.name))[1])) set.title = null;   // (another paper's name: what the record gave the first — title, authors, pages — goes; titleRound asks anew)
  if (f.suggest && f.suggest.name) { const left = suggestLess(f, ['name']); set.suggest = left && offerOf({ ...f, ...set, suggest: left }) ? left : null; }
  await doOps([{ op: 'updateFile', id, set }]);
  return true;
}

// papers whose texts were made before this was read: fetch the newer texts once, or read the first page here and share it
let filling = false;
const askedInfo = new Set();
// A paper known as "nothing found" is asked about again at most once a day: the server may know more by now
// (another device read it, or the reading improved). What is shown meanwhile stays as it was.
const askAgain = (id) => S.info[id] === null && Date.now() - (infoAsked[id] || 0) > 864e5;
async function fillPaperInfo() {
  if (filling || !syncOn) return;
  filling = true;
  try {
    await mendTexts();
    await judgmentRound().catch(() => {});
    // (a number or a bare title for a name is what the shelf shows worst: put right before anything else is read)
    if (livePapers().some(unnamed)) await recordRound().catch(() => {});
    for (const f of livePapers().filter((x) => x.text && !x.paper && !locked(x) && !askedInfo.has(x.id) && ((!(x.id in S.info) && Date.now() - (infoAsked[x.id] || 0) > 864e5) || askAgain(x.id)))) {   // (a line the index keeps needs no texts fetched)
      if (!navigator.onLine || document.hidden) break;
      if (needsOcr(f) || OCR.id === f.id) continue;   // a scan still to be read: its reading fills this in (and writes its texts)
      let t = await store.get('texts', f.id).catch(() => null);
      // (a line kept in a paper's texts is taken only when this engine read it: an older one's reading may be a guess)
      if (t && t.paper !== undefined && stamped(t) && !(f.id in S.info)) { notePaper(f.id, t); if (t.paper) continue; }
      askedInfo.add(f.id); infoAsked[f.id] = Date.now(); store.put('kv', 'paperInfoAsked', infoAsked);   // the server's page texts
      await fgWait();
      try {
        const s = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'text'));
        if (s && s.paper !== undefined && stamped(s)) { await store.put('texts', f.id, s); notePaper(f.id, s); if (s.paper) continue; }
        if (s) await store.put('texts', f.id, s);
        t = s || t;
      } catch (e) { continue; }
      if (!t || !S.cached.has(f.id)) continue;   // the PDF is not on this device: a device that has it will do it
      let doc = null;
      try {
        doc = await pdfkit.openBytes(await (await getBytes(f)).arrayBuffer());
        if (!f.ocr && await scanFound(f, doc, t.pages || [])) continue;   // (from before upload caught it: read like a scan, which also names it)
        const o = f.ocr ? await ocrData(f) : null;   // a read scan: its first pages are the words read, not the (empty) text layer
        const items = async (i) => {
          if (i >= doc.numPages) return null;
          if (o && o.pages && o.pages[i]) { const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 }); pg.cleanup(); return ocrPageItems(i, o.pages[i], vp.width, vp.height); }
          return (await pdfkit.pageItems(doc, i)).page;
        };
        const read = naming.withFileName(naming.readFirstPages(await items(0), await items(1), await morePages(doc, items), await kci.names()), f.orig || f.name);
        readings.set(f.id, read);
        const c = await confirmOf(f, read, { texts: t.pages || [] });
        const paper = paperOf(c && c.line);   // (only a sure line: the rest is offered once the catalogues were asked)
        if (paper || t.paper === undefined || !stamped(t)) {   // written only when it says something new
          stampPaper(t, paper);
          await store.put('texts', f.id, t);
          await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip');
        }
        notePaper(f.id, { paper });
        if (c && c.known) await settleRecord(f.id, c.known);
        else if (!paper || (c && c.suggest.line)) await confirmLater(f.id);
      } catch (e) { /* next time */ } finally { if (doc) doc.destroy(); }
    }
  } finally { filling = false; }
  await clearRefuted().catch(() => {});
  await recordRound().catch(() => {});
  await rereadLines().catch(() => {});
  libraryInfo();
}
// the lines a paper's own texts refute (refuted: dated before the works it cites): never taken off by themselves — the row asks
// (f.suggest.drop, '확인 필요'), and the owner takes the line off with one tap. Each paper's texts looked at once on this device
// for the newest year it cites
let clearing = false;
async function clearRefuted() {
  if (clearing || !syncOn || !navigator.onLine) return;
  clearing = true;
  try {
    for (const f of livePapers().filter((x) => texted.has(x.id) && !(x.id in citedY) && infoOf(x))) {
      if (document.hidden) break;
      noteCited(f.id, await store.get('texts', f.id).catch(() => null));
      if (!(f.id in citedY)) citedY[f.id] = [];
    }
    store.put('kv', 'citedYears', citedY).catch(() => {});
    const bad = livePapers().filter((f) => !locked(f) && f.paper && refuted(f.id, f.paper) && !(f.suggest && f.suggest.drop));
    if (!bad.length) return;
    const ops = bad.map((f) => ({ op: 'updateFile', id: f.id, set: { suggest: { ...(f.suggest || {}), paper: undefined, drop: true,
      why: [...((f.suggest && f.suggest.why) || []).filter((w) => !/^(?:journal|society|issue|date|drop):/.test(w)), `drop:본문이 ${(citedY[f.id] || [])[0]}년 글을 인용함`], at: Date.now() } } }));
    await sendOps(ops);
    if (!S.reader) renderBg();
  } finally { clearing = false; }
}
// Once a month for each paper that shows it is not right yet — no author in its name, a line without its journal, 권호, month or
// society, something offered and not answered: its record is looked for by its first pages' words, which every device can have (its
// PDF need not be here), and what it says is written (recordSet). Twenty at a time, those without an author first; none while a
// paper is read (its files, some megabytes on a new device, would come all at once): a round cut short goes on once the shelf is
// back in view, and one the index does not answer (its files not to be had, though the network says it is there) ten minutes
// later. Every line of a page is looked for only once in three months: that too is some megabytes for a paper of another field.
// (a file with no author in its name yet)
const unnamed = (f) => nameFree(f) && !f.pending && (misnamed(f) || (!hasAuthor(f.name) && !naming.GENRE.test(plain(f.name).split('_')[0].trim())));
const lineWhole = (i) => !!(i && i.journal && i.issue && i.society && /^\d{4}-\d{2}/.test(i.date || ''));
let rounding = false, roundT = 0;
const missed = new Set();   // (papers whose look-up did not come back in this session)
async function recordRound() {
  if (rounding) return;
  rounding = true;
  try { if (LOCAL_KCI && navigator.onLine && await kciq.ready()) { await roundOnce(); await titleRound(); } } finally { rounding = false; }
}
function roundLater(ms = 15000) { clearTimeout(roundT); roundT = setTimeout(() => (document.hidden || S.reader ? roundLater() : recordRound().catch(() => {}).then(libraryInfo)), ms); }
// The whole title, the authors and the pages (match.restOf) of the papers put in before they were kept: found among the papers of
// their journal and year, forty at a start and while nothing is read. One whose record is not there is asked for again in a month, one the index did not answer
// tomorrow (two of those, and the rest waits for the next start)
let titles = 40;
async function titleRound() {
  const done = (await store.get('kv', 'titled1').catch(() => null)) || {}, ops = [], tomorrow = Date.now() - 29 * 864e5, left = titles;
  let out = 0;
  for (const f of livePapers()) {
    if (f.span !== undefined || f.pending || !hasAuthor(f.name) || !(infoOf(f) || {}).journal || Date.now() - (done[f.id] || 0) < 30 * 864e5) continue;
    if (!titles || out > 1) break;
    if (document.hidden || S.reader) { roundLater(); break; }
    await fgWait();
    const rest = await match.restAt(f.name, infoOf(f)).catch(() => undefined);
    titles--;
    if (!rest) { done[f.id] = rest === null ? Date.now() : tomorrow; if (rest === undefined) out++; } else ops.push({ op: 'updateFile', id: f.id, set: rest });
  }
  if (ops.length) await sendOps(ops);
  for (const o of ops) if ((fileById(o.id) || {}).span === undefined) done[o.id] = tomorrow;   // (a server that does not keep it yet)
  if (titles < left) await store.put('kv', 'titled1', done);
}
async function roundOnce() {
  const done = (await store.get('kv', 'recorded1').catch(() => null)) || {}, deeps = (await store.get('kv', 'recorded1d').catch(() => null)) || {}, ops = [];
  let n = 0, out = 0;
  // (a scan still to be read is told by the name it came with — KCI's number, its title — or once its words are there)
  const told = (f) => !needsOcr(f) || !!match.numberOf(f.orig || f.name) || !!naming.nameParts(f.orig || f.name).title;
  const wants = livePapers().filter((f) => !f.pending && OCR.id !== f.id && Date.now() - (done[f.id] || 0) > 30 * 864e5 &&
    (unnamed(f) || f.suggest || (!locked(f) && !lineWhole(infoOf(f)))) && told(f));
  for (const f of wants.sort((a, b) => missed.has(a.id) - missed.has(b.id) || unnamed(b) - unnamed(a))) {
    if (n >= 20) { roundLater(3000); break; }
    if (document.hidden || S.reader) { roundLater(); break; }
    let t = await store.get('texts', f.id).catch(() => null);
    if (!t || !Array.isArray(t.pages)) {
      t = await api.getMeta(f.id, 'text').then((x) => pdfkit.gunzipJSON(x)).catch(() => null);
      if (t && Array.isArray(t.pages)) { await store.put('texts', f.id, t); texted.add(f.id); }
      else if (!match.numberOf(f.orig || f.name) && !hasAuthor(f.name) && !needsOcr(f)) continue;   // (not read yet, or not reached, and its name says too little)
    }
    await fgWait();
    const deep = unnamed(f) && Date.now() - (deeps[f.id] || 0) > 90 * 864e5;
    const pages = (t && t.pages) || [], rec = await recordFor(f, readings.get(f.id) || null, pages, { ms: 30000, deep });
    if (rec === undefined) { missed.add(f.id); if (++out > 1) { roundLater(10 * 60e3); break; } continue; }   // (two on end not reached: asked again later, after the others)
    missed.delete(f.id); n++; out = 0;
    if (deep && !(rec && rec.row)) deeps[f.id] = Date.now();
    done[f.id] = needsOcr(f) && !(rec && rec.row) ? Date.now() - 29 * 864e5 : Date.now();   // (a scan the index does not know by its name: tomorrow, its words may be read by then)
    const now = fileById(f.id);
    if (!now || now.trashed) continue;
    let set = null;
    if (rec && rec.row) { set = recordSet(now, rec, unnamed(now)); if (rec.line) await borneOut(f.id); }
    // (no record of it — another field's journal, an issue not gathered yet: a number for a name gives way to what its page prints)
    else if (!rec && numbered(now) && nameFree(now)) {
      const by = naming.bylineOfText(pages[0] || ''), name = by ? match.nameOf(by.authors, by.title) : '';
      if (name) set = { name: name + '.pdf', ...(by.line && !infoOf(now) && !refuted(f.id, by.line) ? { paper: by.line } : {}), ...(now.suggest ? { suggest: suggestLess(now, ['name']) } : {}) };
    }
    if (set) ops.push({ op: 'updateFile', id: f.id, set });
  }
  if (ops.length) {
    await sendOps(ops);   // (refused: nothing is marked as done, and all of it is asked again)
    for (const o of ops) if (o.set.paper) S.info[o.id] = o.set.paper;
    if (!S.reader) renderBg();
  }
  if (n) { await store.put('kv', 'recorded1', done); await store.put('kv', 'recorded1d', deeps); }
}
// once, with each better reading (cite3: what is written is only what two witnesses bear out — biblio.confirm): a paper on this
// device whose line lacks its 권호 or its month, or carries a garbled journal, is read again from its own first pages — and only
// what is missing (or garbled) is filled, with sure values alone; what the line holds stays
let rereading = false;
async function rereadLines() {
  if (rereading || !syncOn || S.reader) return;
  rereading = true;
  try {
    const done = (await store.get('kv', 'cite3Done').catch(() => null)) || {};
    const lacks = (i) => !i || !i.issue || !/^\d{4}-\d{2}/.test(i.date || '') || !i.journal || biblio.junkName(i.journal);
    let n = 0;
    for (const f of livePapers().filter((x) => S.cached.has(x.id) && !locked(x) && !done[x.id] && lacks(infoOf(x)))) {
      if (!navigator.onLine || document.hidden || S.reader || n >= 12) break;   // (a dozen at a time; the rest on a later round)
      if (needsOcr(f) || OCR.id === f.id) continue;
      await fgWait();
      try {
        const read = await readingOf(f);
        if (read === undefined) continue;
        const c = await confirmOf(f, read);
        const got = paperOf(c && c.line && !refuted(f.id, c.line) ? c.line : null), cur = infoOf(f);
        if (got) {
          const next = cur ? biblio.fillLine(cur, got) : got;
          if (JSON.stringify(paperOf(next)) !== JSON.stringify(paperOf(cur))) notePaper(f.id, { paper: paperOf(next) });
        }
        done[f.id] = Date.now(); n++;
        store.put('kv', 'cite3Done', done).catch(() => {});
      } catch (e) { /* a later round */ }
    }
  } finally { rereading = false; }
}

/* ---------- what the first page did not say, or said alone: the catalogues' records of this very paper ----------
   A paper just read (confirmQ), and one of the shelf still under its own name or without a line (once a month), is looked up
   in 국회도서관 and 국립중앙도서관 by its title and in Crossref by its DOI; a record counts only when its title and an author
   are the page's (biblio.confirm). What two witnesses then bear out is written; what one alone gives is offered (f.suggest).
   A catalogue that does not answer adds nothing (the paper is asked again later): it never makes a value sure. */
let libAsked = null, libRunning = false;
const libNorm = (t) => biblio.norm(t);
// (a database's word before the title — KBB_SCHOLAR_과실책임과 … — is no author: naming.downloadName; nor a label — 발표문_…)
const hasAuthor = (name) => /^(?:[^_]{2,20}|(?=[^_]*·)[^_]{2,60})_\S/.test(name) && !OFFICE.test(name) && naming.downloadName(stem(name)) === null && !!naming.filedBy(name)[0] && !naming.GENRE.test(stem(name).split('_')[0].trim());
const mainTitle = (t) => { const m = /^(.{8,}?)\s+[-―—–]\s*\S.*$/.exec(t) || /^(.{8,}?)\s*:\s*\S.*$/.exec(t); return (m ? m[1] : t).trim(); };   // the subtitle off
// 국회도서관 국가학술정보 클라우드: its records (학술기사) found by the title, each with its authors in Hangul, its journal and its
// publisher — the surest outside answer to "who wrote this" and "where" for a Korean law paper
async function nanetRows(title) {
  const d = await papers.ask('search', { searchTerm: biblio.searchTerm(title), searchRange: 'ARTICLE', printRowCnt: '10' });
  return (d && d.result && d.result[0] && d.result[0].searchList) || [];
}
// asked again a few seconds after a paper arrives or is read (several arrivals: one round); a call while a round runs comes after it
function libSoon(ms = 4000) { clearTimeout(libSoon.t); libSoon.t = setTimeout(() => libraryInfo(), ms); }
let libAgain = false;
// a paper's line, set in its texts (the server's copy and this device's) when it says more than before; true when written.
// It is written onto the server's texts as they are now (a scan read on another device has its words there, which this
// device's copy may not have yet), and not while this device is reading the scan's words (its texts are about to change).
async function writePaper(f, cur, merged) {
  if (!paperOf(merged) || JSON.stringify(paperOf(merged)) === JSON.stringify(paperOf(cur))) return false;
  if (OCR.id === f.id || locked(fileById(f.id) || f)) return false;
  try {
    const t = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'text'));
    stampPaper(t, paperOf(merged));
    await store.put('texts', f.id, t);
    await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip');
    notePaper(f.id, t, true, true);
    return true;
  } catch (e) { return false; }   // next time
}
let verAsked = null;
async function libraryInfo() {
  if (libRunning) { libAgain = true; return; }
  if (!syncOn || !navigator.onLine) return;
  libRunning = true;
  let changed = false;
  try {
  if (!confQ) confQ = (await store.get('kv', 'confirmQ').catch(() => null)) || {};
  if (!libAsked) libAsked = (await store.get('kv', 'libAsked6').catch(() => null)) || {};
  let n = 0;
  for (const f0 of livePapers()) {
    if (!navigator.onLine || document.hidden) break;
    if (n >= 12) { libAgain = true; break; }   // (a dozen at a time; the rest in the next round)
    const f = fileById(f0.id) || f0;
    const q = confQ[f.id];
    // (a file of the shelf from before: while its name is still its own, or it has no line — once a month)
    const old = !q && ((nameFree(f) && (!hasAuthor(f.name) || misnamed(f))) || (!f.paper && !locked(f))) && Date.now() - (libAsked[f.id] || 0) > 30 * 864e5;
    if (q ? q.next && q.next > Date.now() : !old) continue;
    if (old && S.reader) { roundLater(); continue; }   // (as in recordRound: not while a paper is read. One just put in is looked up all the same)
    if (f.pending || needsOcr(f) || OCR.id === f.id) continue;   // (its own pages first: read, then looked up)
    const read = await readingOf(f);
    if (read === undefined) continue;   // (its PDF is not on this device: a device that has it will do it)
    await fgWait();
    let c = await confirmOf(f, read, {}, 30000);
    if (!c) continue;
    if (c.known) {   // (its record says it all: no catalogue is asked)
      if (await settleRecord(f.id, c.known)) changed = true;
      readings.delete(f.id); n++;
      if (q) { delete confQ[f.id]; store.put('kv', 'confirmQ', confQ).catch(() => {}); } else { libAsked[f.id] = Date.now(); store.put('kv', 'libAsked6', libAsked).catch(() => {}); }
      continue;
    }
    const { ctx, st } = await catalogues(f, read, c);
    c = (await confirmOf(f, read, { ...ctx, told: c.told })) || c;
    if (await settle(f.id, c, st, { line: true })) changed = true;
    readings.delete(f.id);
    n++;
    // (a catalogue that did not answer: asked again in six hours, three times at most; 국회도서관's day used up: the round ends)
    // (KCI not reached is not among them: its record is asked again in the next round, the libraries not asked again for it)
    const failed = c.told === undefined || ['nanet', 'nl', 'crossref'].some((k) => st[k] === 'fail');
    if (q) { if (failed && (q.tries || 0) < 2) confQ[f.id] = { ...q, tried: Date.now(), tries: (q.tries || 0) + 1, next: Date.now() + 6 * 36e5 }; else delete confQ[f.id]; store.put('kv', 'confirmQ', confQ).catch(() => {}); }
    else { libAsked[f.id] = failed ? Date.now() - 29 * 864e5 : Date.now(); store.put('kv', 'libAsked6', libAsked).catch(() => {}); }
    if (st.busy || (!navigator.onLine)) break;
  }
  upCheck();
  // what the paper itself prints, set against the line: the issue and month printed with its journal's name (verify.check),
  // a printer named as the society (KCI's society for the journal) — only ever offered, never written: what is written is
  // what biblio.confirm settled, by its own rule (two witnesses, no conflict). Once for each paper whose line is not the owner's
  if (!verAsked) verAsked = (await store.get('kv', 'verify1').catch(() => null)) || {};
  for (const f of livePapers()) {
    if (!navigator.onLine || document.hidden) break;
    if (verAsked[f.id] || OCR.id === f.id || locked(f)) continue;
    if (S.reader) { roundLater(); break; }
    const t = await store.get('texts', f.id).catch(() => null);
    if (!t || !Array.isArray(t.pages) || !t.pages.length) continue;   // (its text is not on this device yet: next time)
    const cur = infoOf(fileById(f.id) || f);
    if (!cur || !cur.journal) continue;   // (no line yet: checked once it has one)
    verAsked[f.id] = Date.now(); store.put('kv', 'verify1', verAsked).catch(() => {});
    await fgWait();
    let kj = null;
    try { kj = await kci.journalOf(cur.journal, cur.society); } catch (e) { kj = null; }
    const res = verify.check(cur, t.pages[0] || '', t.pages[1] || '', kj);
    // (what the check would set right — an issue or a month the DOI bears out — is offered as well)
    const fix = Object.fromEntries(LINE_KEYS.filter((k) => res.line[k] && res.line[k] !== (cur[k] || '')).map((k) => [k, res.line[k]]));
    const sg = { ...fix, ...Object.fromEntries(Object.entries(res.suggest || {}).filter(([k, v]) => LINE_KEYS.includes(k) && v && v !== (cur[k] || ''))) };
    const now = fileById(f.id);
    if (now && Object.keys(sg).length && !(now.suggest && now.suggest.paper)) {
      const rec = await recordFor(now, null, t.pages, { ms: 30000 });   // (KCI's record of it settles what one printing says otherwise)
      if (rec === undefined) { delete verAsked[f.id]; store.put('kv', 'verify1', verAsked).catch(() => {}); continue; }
      if (rec && rec.row && rec.line) { if (await settleRecord(f.id, rec)) changed = true; continue; }
      const KW = { issue: '본문 인쇄만 · DOI 일치 안 함', date: '본문 인쇄만 · DOI 일치 안 함', society: 'KCI 학술지 목록만' };
      const why = [...((now.suggest && now.suggest.why) || []), ...Object.keys(sg).map((k) => `${k}:${k in fix ? '본문 인쇄·DOI' : KW[k] || '한 곳에서만 확인됨'}`)];
      try {
        await sendOps([{ op: 'updateFile', id: f.id, set: { suggest: { ...(now.suggest || {}), paper: { ...cur, ...sg }, why, at: Date.now() } } }]); changed = true;
      } catch (e) { /* next time */ }
    }
  }
  } finally {
    libRunning = false;
    if (changed && !S.reader) renderBg();   // drawn once, after all of them
    if (libAgain) { libAgain = false; libSoon(1500); }
  }
}

export { notePaper, recordRound, settleRecord, paperOf, refuted, locked, infoOf, seedPapers, pubText, paperLine, paperBits, paperLineText, citeLine, citeOf, citeStem, citeFile, citeName, citeReady, citeCopy, judged, caseName, isOfCase, fileOfCase, keptCase, openCase, stampPaper, stamped, readings, nameFree, confirmOf, offerOf, suggestLess, confirmLater, upNew, upCheck, upSay, checkSheet, renameFile, askedInfo, fillPaperInfo, hasAuthor, libSoon };

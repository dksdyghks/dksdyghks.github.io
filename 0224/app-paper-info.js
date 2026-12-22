// 책장 (app.js's part): where a paper was published, its name, the catalogues' records
import * as api from './api.js';
import * as store from './store.js';
import { pdfkit, naming, papers, research, biblio, kci, kciq, LOCAL_KCI, verify, $, esc, S, syncTags, syncOn, liveFiles, fileById, folderPath, texted, citedY, infoAsked } from './app.js';
import { renderBg } from './app-draw.js';
import { fgWait, copyText } from './app-tables.js';
import { applyPending, doOps } from './app-list.js';
import { renderUploads } from './app-upload.js';
import { getBytes } from './app-reading.js';
import { OCR, morePages, needsOcr, ocrSoon, ocrPageItems, ocrData } from './app-ocr.js';
import { isDoc, toast, sheet, closeSheet, promptBox, pubEditSheet, stem, shownName } from './app-ui.js';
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
  const j = naming.fixJournal(r.journal), iss = naming.issueStyle(j, r.issue || '');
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
    for (let i = 0; i < ops.length; i += 40) {
      const r = await api.ops(ops.slice(i, i + 40));
      S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    }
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
function paperBits(f) {   // paperLine's pieces: j 학술지 권호 (· 학회), d 발간일, p ' · 권호 확인 필요' (html each, '' when none); null for none
  const i = infoOf(f);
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
  const i = infoOf(f);
  if (!i || !(i.journal || i.date)) return '';
  const jn = String(i.journal || '').replace(/[\s┃│|ㅣ]+$/, '');
  return [[jn, jn && i.issue].filter(Boolean).join(' '), i.society, i.date ? pubText(i.date) : ''].filter(Boolean).join(' · ');
}
// the line as a citation of the paper gives it: none for one the record refutes, '(권호 확인 필요)' where its issue is missing
function citeLine(f) {
  const i = infoOf(f), line = i && (locked(f) || !refuted(f.id, i)) ? paperLineText(f) : '';
  return line && naming.issuePartial(i) ? line + ' (권호 확인 필요)' : line;
}
/* ---------- 인용 복사 (a paper's menu: a footnote; the choice's bar: 참고문헌), written by the formatter of the 원고 and the
   근거함. Only a paper whose journal is known and not refuted by its own text can be cited; one without its 권호 says so. */
function citeOf(f) {
  const i = isDoc(f) ? null : infoOf(f);
  if (!i || !i.journal || !citeLine(f)) return '';
  return naming.fileCite(stem(f.name), citeLine(f));
}
const citeReady = () => import('./refs.js').catch(() => null);   // (asked for as the menu or the bar shows, so that the copy is still the tap's own)
async function citeCopy(files, list) {
  const refs = await citeReady(), lines = files.map(citeOf).filter(Boolean);
  if (!refs || !lines.length) { toast('복사하지 못했습니다'); return; }
  const recs = lines.map((l) => refs.parse(l)), left = files.length - lines.length;
  if (list) copyText(refs.bibliographyText(recs), `참고문헌 ${new Set(recs.map(refs.keyOf)).size}편${left ? ` · 정보 없는 ${left}편 제외` : ''}`);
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
// (or one an earlier reading wrote with no person for its author: a phrase of the English title — Cloud Computing_클라우드 …)
const misnamed = (f) => {
  const s = plain(f.name), cut = s.indexOf('_'), au = s.slice(0, cut), title = s.slice(cut + 1);
  return cut > 0 && !!f.orig && f.name !== f.orig && /[가-힣]/.test(title) && !naming.GENRE.test(au.trim()) && /^[A-Za-z' ’-]+$/.test(au);
};
let ownP = null;
const ownWorks = () => (ownP = ownP || research.mine().then((m) => (m && Array.isArray(m.own) ? m.own : [])).catch(() => { ownP = null; return []; }));
// what biblio.confirm is told besides the reading: the file's own name and folder, the paper's texts, the owner's works, KCI's list
async function confirmCtx(f, more = {}) {
  const t = f.id ? await store.get('texts', f.id).catch(() => null) : null;
  return { fileName: f.orig || f.name || '', folder: f.folder ? folderPath(f.folder).map((x) => x.name).join(' / ') : '', texts: t && Array.isArray(t.pages) ? t.pages : [],
    own: await ownWorks(), kciJournals: await kci.journals().catch(() => []), ...more };
}
// Use the small search postings, not the DOI lookup that loads every metadata block.
// Never send the PDF or its text to a catalogue here. A search hit alone is not proof.
// Letters alone, and every way KCI ends a main title: its dash often has no space before it (개선 방안- 판례를 중심으로 …).
const titleKey = (s) => biblio.norm(s);
const rowMain = (t) => papers.mainTitle(biblio.kciCut(t) || t);
const sameRow = (row, title) => [row.t, papers.mainTitle(row.t), biblio.kciCut(row.t)].some((x) => x && titleKey(x) === titleKey(title));
// (the title as a file bears it: the record's main title, or its words up to any of its dashes — 법관유보-무능과 월권?)
const bears = (row, title) => { const k = titleKey(title); return titleKey(rowMain(row.t)) === k || [...String(row.t).matchAll(/[-―—–:]/g)].some((m) => titleKey(row.t.slice(0, m.index)) === k); };
const rowName = (row) => (naming.authorText(row.a) + '_' + rowMain(row.t)).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
const wellNamed = (row) => !!row && !!row.t && row.a?.length > 0 && new Set(row.a).size === row.a.length && row.a.every((a) => /^(?:[가-힣]{2,5}|\p{Script=Latin}[\p{Script=Latin} .'’-]{2,40})$/u.test(a));
const kciNumber = (name) => kci.artiIdOf(name) || /^(ART\d{9})(?:\s*\(\d+\))?\.pdf$/i.exec(name)?.[1].toUpperCase() || '';
// → { row, authors, sure } (sure: the file is KCI's own of that number, its page saying nothing against it), { conflict },
// { only: row } (the one record of the title, no author read to bear it out: offered, never written) or nothing
async function indexedByline(read, ctx) {
  const ev = read?.ev, page = ev?.page || {}, id = kciNumber(ctx.fileName);
  const title = !read || read.misread || read.titleFromFile || page.rival ? '' : page.title || '';
  const printed = page.authors || [], doi = ev?.printed?.doi?.toLowerCase();
  // (a page may print the DOI of the issue's paper before it as well: this record's own, printed there too, is no conflict)
  const front = (ev?.texts?.[ev?.page0 || 0] || '').toLowerCase();
  const otherDoi = (row) => !!doi && !!row.doi && doi !== row.doi.toLowerCase() && !front.includes(row.doi.toLowerCase());
  if (id) {
    const row = await kciq.article(id);
    if (!row || row.id !== id) return;
    // (a page with no title to read — a scan, a page that begins at its text — says nothing against KCI's number)
    if ((title && titleKey(title).length >= 5 && !sameRow(row, title)) || otherDoi(row) ||
        (title && printed.some((a) => /[가-힣]/.test(a) && !row.a?.includes(a)))) return { conflict: true };
    if (!wellNamed(row) || naming.bylineDoubt((ev?.texts?.[ev.page0 || 0] || '').slice(0, 1200), row.a)) return;
    return { row, authors: row.a, sure: true };
  }
  // (a scan's or a drawn title: the file's own name may be it)
  const readT = title || String(naming.nameParts(ctx.fileName).title || '').replace(/_/g, ' '), t = titleKey(readT);
  if (t.length < 10 || !/[가-힣]/.test(t)) return;
  const words = (readT.match(/[가-힣]{2,}/g) || []).sort((a, b) => b.length - a.length);
  if (!words.length) return;
  const result = await kciq.search(words.slice(0, 3).map((w) => w.slice(0, 5)).join(' '), { size: 8 });
  if (result.total !== result.rows.length) return;
  const matches = result.rows.filter((x) => x.id && sameRow(x, readT) && !otherDoi(x));
  if (matches.length !== 1) return matches.length > 1 || (doi && result.rows.some((x) => titleKey(x.t) === t && x.doi)) ? { conflict: true } : undefined;
  const row = matches[0], authors = row.a, text = (ev.texts?.[ev.page0 || 0] || '').slice(0, 1200);
  if (!authors?.length || !authors.every((a) => /^[가-힣]{2,5}$/.test(a)) || !wellNamed(row) || naming.bylineDoubt(text, authors)) return;
  if (printed.some((a) => /[가-힣]/.test(a) && !authors.includes(a))) return { conflict: true };
  // Require either an exact byline already read or every name printed together
  // right after the title. A note citing this paper later in the PDF is insufficient.
  const flat = titleKey(text.replace(/\d{1,2}\s*\)/g, '')), at = flat.indexOf(t);
  const together = at >= 0 && at < 550 && flat.slice(at + t.length, at + t.length + 180)
    .split(/논문요지|국문초록|국문요약|목차|요약|주제어/)[0].includes(authors.join(''));
  if (!title || (!together && !(printed.length === authors.length && printed.every((a, i) => a === authors[i])))) return { only: row };
  if (fileAuthors(ctx.fileName, title)?.some((a) => !authors.includes(a))) return { conflict: true };
  return { row, authors };
}
// The paper told by its own first pages alone, for a file whose PDF is not here or whose page reading failed: the one record of
// the index whose main title stands at the head of a page with every one of its authors right after it. (A page that lists
// several papers, or names no author after the title, tells none.) line: where it was published, when that is known
async function rowOfText(pages, line, fileName) {
  const heads = (pages || []).slice(0, 3).map((t) => String(t || '').slice(0, 2500));
  const keys = heads.map(titleKey);
  if (!keys.some((k) => k.length >= 30)) return null;
  const rows = new Map(), take = (r) => { for (const x of (r && r.rows) || []) if (x.id && !rows.has(x.id)) rows.set(x.id, x); };
  const told = () => {
    const hits = [];
    for (const row of rows.values()) {
      if (!wellNamed(row)) continue;
      const k = titleKey(rowMain(row.t));
      if (k.length < 8) continue;
      for (const h of keys) {
        const at = h.indexOf(k);
        if (at < 0 || at > 700) continue;
        const after = h.slice(at + k.length, at + k.length + 420);
        if (row.a.every((a) => after.includes(titleKey(a)))) { hits.push({ row, k }); break; }
      }
    }
    if (!hits.length) return null;
    hits.sort((a, b) => b.k.length - a.k.length);
    const [best] = hits, by = [...best.row.a].sort().join();
    return hits.every((h) => best.k.includes(h.k) && [...h.row.a].sort().join() === by) ? best.row : null;
  };
  const by = naming.nameParts(fileName || '').authors;
  if (by) take(await kciq.search(by.join(' '), { size: 40 }));
  const y = Number((/(?:19|20)\d{2}/.exec((line && line.date) || '') || [])[0]);
  // (the journal's papers of that year: several journals may bear one name — 법학연구 — so a few of them)
  if (line && line.journal && y && typeof kciq.journals === 'function') {
    const same = ((await kciq.journals().catch(() => null)) || []).filter((j) => libNorm(j[0]) === libNorm(line.journal)).slice(0, 8);
    for (const j of same) take(await kciq.search('', { journal: j[0] + '\u0001' + (j[1] || ''), y0: y, y1: y, sort: 'new', page: 1, size: 200 }));
  }
  let row = told();
  if (row) return row;
  const seen = new Set();
  for (const h of heads) for (const l of h.split('\n').slice(0, 14)) {
    const words = (l.match(/[가-힣]{2,}/g) || []).sort((a, b) => b.length - a.length).slice(0, 3).map((w) => w.slice(0, 5));
    if (l.length > 90 || words.length < 2 || words.join('').length < 6 || seen.has(words.join()) || seen.size >= 10) continue;
    seen.add(words.join());
    take(await kciq.search(words.join(' '), { size: 40 }));
  }
  return told();
}
// a file name that tells nothing of the paper: a shop's, KCI's or a database's number
const numbered = (f) => naming.downloadName(plain(f.name)) === '';
// the authors a file's own name gives — none where the name is only the title, its spaces underscores (가상국과_연합의_행정부에_)
const fileAuthors = (name, title) => (titleKey(title).startsWith(titleKey(plain(name))) ? null : naming.nameParts(name).authors);
async function confirmOf(f, read, more) {
  try {
    const ctx = await confirmCtx(f, more);
    let conflict = false, named = '', only = null;
    if (LOCAL_KCI && nameFree(f)) {
      let timer;
      try {
        const hit = await Promise.race([indexedByline(read, ctx), new Promise(resolve => { timer=setTimeout(resolve, 1800); })]);
        if (hit?.conflict) conflict = true;
        else if (hit?.only) only = hit.only;
        else if (hit?.sure && !(read?.ev?.page?.title && !read.misread && !read.titleFromFile)) named = rowName(hit.row);
        else if (hit && (!ctx.kci || (biblio.kciSame(hit.row.t, ctx.kci) && !hit.authors.some(a=>ctx.kci.authorOk?.[a]===false)))) {
          const { row, authors } = hit;
          const page = { ...read.ev.page, authors };
          read = { ...read, authors, ev: { ...read.ev, page } };
          ctx.kci = { ...ctx.kci, title: row.t, authorOk: Object.fromEntries(authors.map(a => [a,true])) };
        }
      } catch { /* offline or incomplete index: keep the ordinary confirmation path */ }
      finally { clearTimeout(timer); }
    }
    const c = biblio.confirm(read, ctx);
    const by = fileAuthors(ctx.fileName, c.title.value);
    const authors = c.authors.value || [];
    if (conflict || (authors.length && by?.some(a=>!authors.includes(a))) ||
        authors.some(a=>ctx.kci?.authorOk?.[a]===false) || c.title.against.includes('kci')) {
      c.suggest.name = null;
      c.name = null;
    }
    if (!named && !c.name && LOCAL_KCI && nameFree(f)) {
      let timer;
      const row = await Promise.race([rowOfText(read?.ev?.texts?.length ? read.ev.texts : ctx.texts, f.paper, ctx.fileName).catch(() => null), new Promise((resolve) => { timer = setTimeout(resolve, 6000); })]);
      clearTimeout(timer);
      // (the page's own reading, its DOI or the file's name against the record: not settled)
      const front = String(read?.ev?.texts?.[read.ev.page0 || 0] || '').toLowerCase(), doi = (read?.ev?.printed?.doi || '').toLowerCase();
      const off = row && ((read?.ev?.page?.authors || []).some((a) => /^[가-힣]{3}$/.test(a) && !row.a.includes(a)) ||
        (doi && row.doi && doi !== row.doi.toLowerCase() && !front.includes(row.doi.toLowerCase())) ||
        (fileAuthors(ctx.fileName, row.t) || []).some((a) => !row.a.includes(a)));
      if (row && !off) named = rowName(row);
    }
    if (named) c.name = named;
    // (a number says nothing: what page 1 itself says, with nothing against it, is written for it — else KCI's title alone)
    else if (!c.name && !conflict && numbered(f) && nameFree(f) && !c.title.against.length && !c.authors.against.length && !c.why.length && c.title.value && !read?.misread) {
      if (c.authors.value?.length && c.suggest.name) c.name = c.suggest.name;
      else if (c.title.sure) c.name = c.title.value.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    }
    else if (only && !c.name && !authors.length && !conflict) { c.suggest.name = rowName(only); c.authors.src.push('kci'); }
    return c;
  } catch { return null; }
}
// the catalogues asked about a paper: 국회도서관 and 국립중앙도서관 by its title, Crossref by the DOI its first page prints, and
// KCI by the number of a KCI download's own name (KCI_FI002873432.pdf: its record, and whether each name read is its author's).
// st: how each went — 'ok', 'none' (no record), 'fail' (not reached: nothing is taken from it, the paper is asked again later)
async function catalogues(f, read, c0) {
  const ctx = {}, st = {};
  const title = ((c0 && c0.title.value) || naming.nameParts(f.orig || f.name).title || '').trim();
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
      const r = await api.ops([{ op: 'updateFile', id, set }]);
      S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = ''; changed = true;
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
function upCheck(force) {
  if (!upNew.size || S.uploads.some((u) => !['done', 'dup', 'error'].includes(u.status))) return;
  if (!force && confQ && [...upNew].some((id) => confQ[id] && !confQ[id].tried)) return;   // (not yet looked up)
  const ids = [...upNew].filter((id) => offerOf(fileById(id)));
  upNew.clear(); clearTimeout(upCheck.t);
  if (ids.length) upSay(ids);
  renderUploads();
}
// (the toast leads to the first of them; the panel's rows show which, each with its own way in.) Not over a paper being read —
// on a phone it sat on the middle of the text for its six seconds: kept until the shelf is back (closeReader), and said then
// of those still wanting a look
let upHeld = null;
function upSay(ids) {
  if (ids) upHeld = ids;
  if (!upHeld || document.querySelector('.reader-host')) return;
  const now = upHeld.filter((id) => offerOf(fileById(id))); upHeld = null;
  if (now.length) toast(`${now.length}편은 정보 확인이 필요합니다`, 6000, { label: '보기', fn: () => checkSheet(now[0]) });
}
// the sheet: each value offered with what bore it out; 맞음 takes them all (and locks them: the owner's now), 이것만 one part,
// 고치기 opens the name or the line to be written by hand, 그대로 두기 keeps what is there (also the owner's now)
const FIELD_LABEL = { name: '이름', journal: '학술지', society: '학회', issue: '권호', date: '발간', drop: '게재 정보' };
function checkSheet(id) {
  const f = fileById(id), o = offerOf(f);
  if (!o) { if (f && f.suggest) doOps([{ op: 'updateFile', id, set: { suggest: null } }]); return; }
  const whyOf = (k) => ((f.suggest.why || []).find((w) => w.startsWith(k + ':')) || '').slice(k.length + 1);
  const cur = infoOf(f) || {};
  // (a line of another journal is taken whole or not at all: no 권호 of one journal on another's — nor a society or an issue
  // kept from a line with no journal, which came from another record; what the whole drops is shown, so 맞음 says all it writes.
  // With no line yet, nothing of another record is there to mix with: each part may be taken alone)
  const other = !!o.paper.journal && LINE_KEYS.some((k) => cur[k]);
  const gone = other && o.whole ? LINE_KEYS.filter((k) => cur[k] && !o.whole[k]) : [];
  const parts = [...(o.name ? ['name'] : []), ...LINE_KEYS.filter((k) => o.paper[k] || gone.includes(k)), ...(o.drop ? ['drop'] : [])];
  const each = parts.length > 1 && !(other && !o.name);   // (another journal's line: one whole, no part of it alone)
  const val = (k) => (k === 'name' ? esc(o.name) : k === 'drop' ? `<s>${esc(paperLineText(f))}</s> <span class="ck-note">빼기</span>` : gone.includes(k) ? '<span class="ck-note">없음</span>' : esc(k === 'date' ? pubText(o.paper.date) : o.paper[k]));
  const rowOf = (k) => `<li data-k="${k}"><span class="ck-f">${FIELD_LABEL[k]}</span><span class="ck-v">${val(k)}${k !== 'name' && k !== 'drop' && cur[k] ? `<span class="ck-was">지금 ${esc(k === 'date' ? pubText(cur[k]) : cur[k])}</span>` : ''}<span class="ck-why">${esc(gone.includes(k) ? '이 기록에는 없음' : whyOf(k) || '한 곳에서만 확인됨')}</span></span>${each && !(other && k !== 'name' && k !== 'journal') ? `<button class="btn small ghost ck-one" data-one="${k}">이것만</button>` : '<span></span>'}</li>`;
  const box = sheet(`<h2>정보 확인</h2><p class="sheet-p small">${esc(shownName(f))}</p><p class="sheet-p small ck-lead">${o.drop && !o.name ? '본문과 맞지 않아 보이는 게재 정보입니다.' : (o.name && !nameFree(f)) || (Object.keys(o.paper).length && locked(f)) ? '지금 정보와 다른 기록이 있습니다. 지금 것은 그대로 둡니다.' : '한 곳에서만 확인되어 아직 쓰지 않은 정보입니다.'}</p><ul class="ck-list">${parts.map(rowOf).join('')}</ul>`
    + `<div class="row-btns"><button class="btn ghost keep">그대로 두기</button><span class="sp"></span><button class="btn ghost fix">고치기</button><button class="btn primary ok">맞음</button></div>`);
  const take = async (ks) => {
    const now = fileById(id); if (!now) return;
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
  };
  $('.ok', box).onclick = () => take(parts);
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-one]'); if (b) take(b.dataset.one === 'journal' && other ? LINE_KEYS.filter((k) => o.paper[k]) : [b.dataset.one]); });
  $('.keep', box).onclick = async () => {
    const set = { suggest: null };
    if (o.name) set.nameLock = true;
    if (Object.keys(o.paper).length || o.drop) { set.paper = paperOf(cur) || null; set.paperLock = true; }
    closeSheet();
    await doOps([{ op: 'updateFile', id, set }]);
    if (!S.reader) renderBg();
    if (S.uploads.length) renderUploads();
  };
  // (a name and a line offered: the name first, then the line, one sheet after the other)
  $('.fix', box).onclick = async () => {
    if (o.name && !(await renameFile(id, o.name))) return;
    if (!o.name || Object.keys(o.paper).length || o.drop) pubEditSheet(fileById(id) || f, o.drop ? {} : { ...cur, ...(other ? o.whole : o.paper) });
  };
}
// 이름 바꾸기: the name given by hand is kept (nameLock) — nothing automatic renames it, and a suggested name is dropped
async function renameFile(id, value) {
  const f = fileById(id); if (!f) return;
  const n = await promptBox('이름 바꾸기', '파일 이름', value || stem(f.name), '바꾸기', f.orig && f.orig !== f.name ? stem(f.orig) : null);
  if (!n) return false;
  const ext = (/\.hwpx?$/i.exec(f.name) || ['.pdf'])[0], set = { name: n.endsWith(ext) ? n : n + ext, nameLock: true };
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
    // (a number or a bare title for a name is what the shelf shows worst: put right before anything else is read)
    if (livePapers().some(unnamed)) { await numberNames().catch(() => {}); await textNames().catch(() => {}); }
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
        if (!f.ocr) {   // text that is garbage (a broken font), from before upload caught it: the paper is read like a scan, which also names it
          const pics = await pdfkit.picturePages(doc, t.pages || []).catch(() => []);
          if (pics.length > (f.scan || 0)) {
            const r = await api.ops([{ op: 'updateFile', id: f.id, set: { scan: pics.length } }]);
            S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
            ocrSoon(1500); if (!S.reader) renderBg();
            continue;
          }
        }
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
        if (!paper || (c && c.suggest.line)) await confirmLater(f.id);
      } catch (e) { /* next time */ } finally { if (doc) doc.destroy(); }
    }
  } finally { filling = false; }
  await clearRefuted().catch(() => {});
  await numberNames().catch(() => {});
  await textNames().catch(() => {});
  await recordLines().catch(() => {});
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
    const r = await api.ops(ops); S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    if (!S.reader) renderBg();
  } finally { clearing = false; }
}
// Once for each KCI download on the shelf (KCI_FI…pdf): its name set by KCI's record of that number where it is still the file's
// own, has no author, or gives this very title to someone else. It needs neither the PDF nor its texts, so any device does it.
// A name the owner gave is left (nameLock), as is one of another title. What each was is kept (kv numberNamed: id → name before).
async function numberNames() {
  if (!LOCAL_KCI || S.prefs.autoName === false || !navigator.onLine) return;
  const done = (await store.get('kv', 'numberNamed').catch(() => null)) || {}, ops = [];
  for (const f of livePapers()) {
    const id = f.nameLock || f.pending || f.id in done ? '' : kciNumber(f.orig || f.name);
    if (!id) continue;
    const row = await kciq.article(id);
    if (!row && !await kciq.ready()) return;   // (the index not reached: the round starts again next time)
    done[f.id] = '';
    if (!wellNamed(row)) continue;
    const now = plain(f.name), raw = naming.downloadName(now) !== null, { authors, title } = naming.nameParts(now);
    if (!raw && (!sameRow(row, title || now) || (authors && authors.every((a) => row.a.includes(a))))) continue;
    done[f.id] = f.name;
    ops.push({ op: 'updateFile', id: f.id, set: { name: rowName(row) + '.pdf', ...(f.suggest ? { suggest: suggestLess(f, ['name']) } : {}) } });
  }
  if (ops.length) {
    const r = await api.ops(ops);
    S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    if (!S.reader) renderBg();
  }
  await store.put('kv', 'numberNamed', done);
}
// Once for each paper still without its author in its name: told by the text of its first pages (rowOfText), which every device
// can have — its PDF need not be here. Twenty at a time, the rest when the app is next idle.
// (a file with no author in its name yet)
const unnamed = (f) => nameFree(f) && !f.pending && !hasAuthor(f.name) && !naming.GENRE.test(plain(f.name).split('_')[0].trim());
let texting = false;
async function textNames() {
  if (texting) return;
  texting = true;
  try { await textRound(); } finally { texting = false; }
}
async function textRound() {
  if (!LOCAL_KCI || S.prefs.autoName === false || !navigator.onLine || !await kciq.ready()) return;
  const done = (await store.get('kv', 'textNamed2').catch(() => null)) || {}, ops = [];
  let n = 0;
  // (those without an author first, and through whatever is opened meanwhile: they are few)
  for (const f of livePapers().sort((a, b) => unnamed(b) - unnamed(a))) {
    if ((document.hidden || S.reader) && !unnamed(f) || n >= 20) { if (n >= 20) setTimeout(() => textNames().catch(() => {}), 3000); break; }
    if (f.id in done || f.pending || !nameFree(f) || (hasAuthor(f.name) && !misnamed(f))) continue;
    let t = await store.get('texts', f.id).catch(() => null);
    if (!t || !Array.isArray(t.pages)) {
      try { t = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'text')); } catch (e) { continue; }   // (not read yet, or not reached)
      if (!t || !Array.isArray(t.pages)) continue;
      await store.put('texts', f.id, t); texted.add(f.id);
    }
    await fgWait(); n++;
    const row = await rowOfText(t.pages, infoOf(f), f.orig || f.name) || (t.pages.join('').trim() ? null : await titledRow(plain(f.name)));
    // (no record of it — another field's journal, an issue not gathered yet: a number for a name gives way to what its page prints)
    const by = !row && numbered(f) ? naming.bylineOfText(t.pages[0]) : null;
    const name = row ? rowName(row) : by ? rowName({ a: by.authors, t: by.title }) : '';
    done[f.id] = name ? f.name : '';
    const now = fileById(f.id);
    if (name && now && nameFree(now) && plain(now.name) !== name) ops.push({ op: 'updateFile', id: f.id, set: { name: name + '.pdf', ...(by?.line && !infoOf(now) && !refuted(f.id, by.line) ? { paper: by.line } : {}), ...(now.suggest ? { suggest: suggestLess(now, ['name']) } : {}) } });
  }
  if (ops.length) {
    const r = await api.ops(ops);
    S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    if (!S.reader) renderBg();
  }
  if (n) await store.put('kv', 'textNamed2', done);
}
// the one record of the index bearing this whole title (a long one), whoever wrote it — or null
async function rowsTitled(title, author = '') {
  const words = (String(title).match(/[가-힣]{2,}/g) || []).sort((a, b) => b.length - a.length).slice(0, 3).map((w) => w.slice(0, 5));
  if (!words.length) return [];
  const r = await kciq.search([author, ...words].filter(Boolean).join(' '), { size: 100 });
  return r.rows.filter((x) => bears(x, title));
}
async function titledRow(title) {   // (for a scan with no words to read: its file's own title is all there is)
  if (titleKey(title).length < 14) return null;
  const rows = await rowsTitled(title);
  return rows.length === 1 && wellNamed(rows[0]) ? rows[0] : null;
}
// Once for each paper whose name is settled (저자_제목) and whose line lacks its journal, 권호, month or society: KCI's record of
// that very paper — by its number, else the one of that title and those authors — fills what is missing (biblio.recordLine).
// Neither the PDF nor a catalogue is asked. A line the owner set (paperLock) is left. Records without a month are asked again
// in a month, as the index learns it.
let lining = false, liningT = 0;
async function recordLines() {
  if (lining) return;
  lining = true;
  try { await lineRound(); } finally { lining = false; }
}
// (a round cut short by a paper opened or the app put away goes on once the shelf is back in view)
function linesLater() { clearTimeout(liningT); liningT = setTimeout(() => (document.hidden || S.reader ? linesLater() : recordLines().catch(() => {})), 15000); }
async function lineRound() {
  if (!LOCAL_KCI || !navigator.onLine || !await kciq.ready()) return;
  const done = (await store.get('kv', 'recordLined').catch(() => null)) || {}, ops = [];
  let looked = 0;
  for (const f of livePapers()) {
    if (document.hidden || S.reader) { linesLater(); break; }
    if (locked(f) || f.pending || Date.now() - (done[f.id] || 0) < 30 * 864e5 || !hasAuthor(f.name)) continue;
    const cur = infoOf(f);
    if (cur && cur.journal && cur.issue && cur.society && /^\d{4}-\d{2}/.test(cur.date || '')) continue;
    const cut = plain(f.name).indexOf('_'), au = plain(f.name).slice(0, cut), title = plain(f.name).slice(cut + 1), id = kciNumber(f.orig);
    await fgWait();
    let row = id ? await kciq.article(id) : null;
    if (!row || !bears(row, title)) {
      const who = naming.personName(au.replace(/\s외$/, '').split('·')[0]) || '', named = who ? await rowsTitled(title, who) : [];
      const rows = (named.length ? named : await rowsTitled(title)).filter((x) => (x.a && x.a.length ? titleKey(naming.authorText(x.a)) === titleKey(au) : !!cur && !!cur.journal));
      row = rows.length === 1 ? rows[0] : null;
    }
    done[f.id] = Date.now(); looked++;
    if (!row) continue;
    // (a record without its month: the other papers of that very issue know it)
    if (!row.m && row.publisher) {
      const r = await kciq.search('', { journal: row.journal + '\u0001' + row.publisher, y0: +row.y, y1: +row.y, sort: 'new', page: 1, size: 200 }).catch(() => null);
      const ms = new Set(((r && r.rows) || []).filter((x) => x.m && x.v === row.v && x.i === row.i).map((x) => +x.m));
      if (ms.size === 1) row = { ...row, m: [...ms][0] };
    }
    const t = await store.get('texts', f.id).catch(() => null);
    const line = biblio.recordLine(cur, row, papers.issueText({ journal: row.journal, v: row.v, i: row.i }), t && t.pages);
    // (its line borne out by KCI's record of this very paper: an issue printed elsewhere in its text — one it cites — is not offered)
    if (line && line.issue) { verAsked ||= (await store.get('kv', 'verify1').catch(() => null)) || {}; verAsked[f.id] = Date.now(); await store.put('kv', 'verify1', verAsked).catch(() => {}); }
    if (line && !refuted(f.id, line)) ops.push({ op: 'updateFile', id: f.id, set: { paper: line, ...(f.suggest ? { suggest: suggestLess(f, ['paper']) } : {}) } });
  }
  for (let i = 0; i < ops.length; i += 40) S.index = (await api.ops(ops.slice(i, i + 40))).index;
  if (ops.length) {
    applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    if (!S.reader) renderBg();
  }
  if (looked) await store.put('kv', 'recordLined', done);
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
const hasAuthor = (name) => /^[^_]{2,20}_\S/.test(name) && naming.downloadName(stem(name)) === null && !!naming.filedBy(name)[0] && !naming.GENRE.test(stem(name).split('_')[0].trim());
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
    if (f.pending || needsOcr(f) || OCR.id === f.id) continue;   // (its own pages first: read, then looked up)
    const read = await readingOf(f);
    if (read === undefined) continue;   // (its PDF is not on this device: a device that has it will do it)
    await fgWait();
    let c = await confirmOf(f, read);
    if (!c) continue;
    const { ctx, st } = await catalogues(f, read, c);
    c = (await confirmOf(f, read, ctx)) || c;
    if (await settle(f.id, c, st, { line: true })) changed = true;
    readings.delete(f.id);
    n++;
    // (a catalogue that did not answer: asked again in six hours, three times at most; 국회도서관's day used up: the round ends)
    // (KCI not reached is not among them: its record is asked again in the next round, the libraries not asked again for it)
    const failed = ['nanet', 'nl', 'crossref'].some((k) => st[k] === 'fail');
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
      const KW = { issue: '본문 인쇄만 · DOI 일치 안 함', date: '본문 인쇄만 · DOI 일치 안 함', society: 'KCI 학술지 목록만' };
      const why = [...((now.suggest && now.suggest.why) || []), ...Object.keys(sg).map((k) => `${k}:${k in fix ? '본문 인쇄·DOI' : KW[k] || '한 곳에서만 확인됨'}`)];
      try {
        const r = await api.ops([{ op: 'updateFile', id: f.id, set: { suggest: { ...(now.suggest || {}), paper: { ...cur, ...sg }, why, at: Date.now() } } }]);
        S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = ''; changed = true;
      } catch (e) { /* next time */ }
    }
  }
  } finally {
    libRunning = false;
    if (changed && !S.reader) renderBg();   // drawn once, after all of them
    if (libAgain) { libAgain = false; libSoon(1500); }
  }
}

export { notePaper, recordLines, paperOf, refuted, locked, infoOf, seedPapers, pubText, paperLine, paperBits, paperLineText, citeLine, citeOf, citeReady, citeCopy, stampPaper, stamped, readings, nameFree, confirmOf, offerOf, suggestLess, confirmLater, upNew, upCheck, upSay, checkSheet, renameFile, askedInfo, fillPaperInfo, hasAuthor, libSoon };

// 책장 (app.js's part): what the 메모 screen reads and saves — the cards of both stores, one save for each act with its way
// back, the words being written, and 백업 · 가져오기
import * as store from './store.js';
import { S, ROOM, fileById, liveFiles, notifyNotebook, queueEvidence } from './app.js';
import { allMarks, printedOf, printedOffsets } from './app-marks.js';
import { hasDrafts } from './app-draw.js';
import { citeFile } from './app-paper-info.js';
import { authorText, shownName, titleText, toast } from './app-ui.js';
import { pinned } from './app-memos.js';
import { apply, boxed, follow, incoming, invert, readCards, remove, setPassage, setWords, sourced, usedIn, wordsOf } from './memos.js';

const makeId = () => 'm' + crypto.randomUUID().replace(/-/g, '');
const stamp = () => ({ rev: crypto.randomUUID(), at: Date.now(), makeId });
const read = async () => { const [docs, rows] = await Promise.all([store.readingMemoRecords(ROOM), store.evidenceRows(ROOM)]); return { docs, rows }; };

/* ---------- the cards: known at once from the last time, then as they are now */
let seen = null, extras = { offs: new Map(), uses: new Map(), marks: new Map() };
const spanOf = (c, off) => { const printed = off != null && c.page + 1 + off > 0, n = (p) => p + 1 + (printed ? off : 0), pages = n(c.page) + (c.end > c.page ? '-' + n(c.end) : ''); return printed ? pages + '면' : 'PDF ' + pages + '쪽'; };
// what the shelf knows of a card's source now: a paper by its name and citation, with the printed page where that is known
function about(c) {
  if (c.kind !== 'PDF') return {};
  const f = liveFiles().find((x) => x.id === c.file), off = printedOf(c.file, extras.offs.get(c.file));
  const title = f ? shownName(f) : c.title || '제목을 확인할 수 없는 논문';
  return { title, there: !!f, work: f ? citeFile(f) : '', short: f ? [authorText(f), titleText(f)].filter(Boolean).join(' · ') : title, where: spanOf(c, off), cite: c.cite || (f ? pinned(citeFile(f), c.page, c.end, off) : c.rows[0]?.cite || title) };
}
async function readExtras(snap) {
  const ids = new Set(snap.docs.map((d) => d.fileId));
  for (const r of snap.rows) if (r.kind === 'PDF' && r.file) ids.add(r.file);
  const marks = await allMarks().catch(() => new Map());
  for (const id of marks.keys()) ids.add(id);
  const [offs, uses] = await Promise.all([
    printedOffsets([...ids].filter((id) => !Number.isInteger(S.state.files[id]?.o))).catch(() => new Map()),
    hasDrafts() && Promise.all([import('./drafts.js'), import('./draftmodel.js')]).then(async ([D, M]) => usedIn(await D.readAll(store, ROOM), M.notes)).catch(() => null)]);
  return { offs, uses: uses || new Map(), marks };
}
const marked = () => new Map(liveFiles().filter((f) => extras.marks.has(f.id)).map((f) => [f.id, { title: shownName(f), off: printedOf(f.id, extras.offs.get(f.id)) }]));
// → { cards, uses, marks, files: the papers of the shelf marked in }; soon(d): the cards alone, when the rest takes longer than a moment
async function readMemos(soon) {
  const snap = await read(), all = () => (seen = { cards: readCards(snap, about), uses: extras.uses, marks: extras.marks, files: marked() });
  const rest = readExtras(snap).then((x) => { extras = x; });
  if (!await Promise.race([rest.then(() => true), new Promise((ok) => setTimeout(ok, 120))])) { soon(all()); await rest; }
  return all();
}
const memosSeen = () => seen;

/* ---------- one save for one act: over what is stored now, and again if it changed meanwhile */
async function commit(changes) {
  for (let i = 0; i < 5; i++) {
    const r = apply(await read(), changes, stamp());
    if (!r.notes.length && !r.rows.length) return r;
    if (!await store.saveMemos(ROOM, r.notes, r.rows)) continue;
    notifyNotebook(r.notes.length ? 'change' : 'merged');   // (the other windows read again)
    if (r.rows.length) queueEvidence(1500);
    return r;
  }
  throw new Error('memo-busy');
}
const failed = () => { toast('메모를 저장하지 못했습니다. 저장 공간을 확인해 주세요.', 6000); };
let chain = Promise.resolve();   // (one save after another)
const inTurn = (fn) => (chain = chain.then(fn).catch(failed));
const commitAct = async (changes) => { const r = await commit(changes); for (const j of new Set([job, ...unsaved])) if (j) j.card = follow(j.card, r.done); return r; };
// an act that says what it did and can be taken back alone. make(): its changes, asked once the words typed are saved;
// again(done): the screen after it (which waits for the saves: it is not one of them). true: it is stored
async function act(make, say, again) {
  keepWords();
  const r = await inTurn(() => commitAct(make()));
  if (!r) return false;
  const undo = async () => { keepWords(); const back = await inTurn(() => commitAct(invert(r.done))); if (back) await again(back.done); };
  if (r.missed) toast('그사이 바뀐 메모가 있어 삭제하지 않았습니다', 5000);
  else if (r.done.length) toast(say, 7000, { label: '되돌리기', fn: undo });
  await again(r.done);
  return true;
}

/* ---------- the words being written: kept as they are typed. job: the box of the open card. card: as the box was drawn, then as
   it was last saved — what is typed goes on that one, so that a text written elsewhere meanwhile is met and not covered. text:
   what stands in the box, was: what stood in it, passage: the 대목 typed in its own box (null: untouched) */
const LATE = 'memo-late:' + ROOM, unsaved = new Set();   // (the jobs with words not stored yet, their card open or not)
let job = null, late = true;
// what the screen does with a save (app-memo-view.js says it as it loads). A var and a function, not const: the two files take
// each other in, and whichever comes first, this must be there — with a const the app did not open at all when this file won
var heard;
function whenSaved(saved, again) { heard = { saved, again }; }
const redraw = async (...a) => heard?.again(...a);
// (a memo without a passage is never saved without words)
const empty = (j) => !j.text.trim() && !j.card.quote && (!!j.card.note || !sourced(j.card));
function openWords(card) {
  job = [...unsaved].find((j) => j.card.id === card.id) || { card: boxed(card), text: wordsOf(card), was: wordsOf(card), passage: null, dirty: false, timer: 0 };
}
function writeWords(text) {
  const j = job; if (!j) return;
  clearTimeout(j.timer); unsaved.add(j);
  Object.assign(j, { text, dirty: true, timer: setTimeout(() => keepWords(j), 500) });
}
const writePassage = (text) => { if (job) job.passage = text; };
function keepWords(j = job) {
  clearTimeout(j?.timer);
  if (j?.dirty && !empty(j)) inTurn(() => saveWords(j));
  return chain;
}
const settled = (j) => { if (!j.dirty && !j.passage) unsaved.delete(j); noteLate(); };
async function saveWords(j) {
  if (!j.dirty) return;
  const { card, text } = j;
  j.dirty = false;
  try {
    const { done } = await commit(card.fresh ? [{ before: null, after: { ...card.rows[0], memo: text } }] : setWords(card, text));
    j.card = follow(card, done);
    settled(j);
    heard?.saved(card.id, j.card);
  } catch (e) { j.dirty = true; j.timer = setTimeout(() => keepWords(j), 5000); noteLate(); failed(); }
}
// 대목 고치기: taken once, on leaving its box; an empty one leaves the passage as it was. false: there was nothing to do, or it failed
async function keepPassage() {
  const j = job, text = j?.passage?.trim();
  if (!text || text === j.card.quote) { if (j) j.passage = null; return false; }
  const ok = await act(() => setPassage(j.card, text), '대목을 고쳤습니다', redraw);
  if (!ok) unsaved.add(j); else if (j.passage?.trim() === text) j.passage = null;
  settled(j);
  return ok;
}
// the box is closed. What was cleared of all its words is as it was before (삭제 is what deletes), but a new memo is none
function closeWords() {
  const j = job; job = null;
  if (!j) return;
  if (empty(j) && unsaved.has(j)) {
    if (j.was) j.text = j.was;
    else { forgetWords(j); if (!j.card.fresh) act(() => remove(j.card), '메모를 삭제했습니다', redraw); return; }
  }
  keepWords(j);
}
function forgetWords(j = job) { clearTimeout(j?.timer); unsaved.delete(j); if (j === job) job = null; noteLate(); }
// what is typed and not stored yet, over what is read: [{ card, text }]
const wordsNow = () => [...unsaved].map(({ card, text, passage }) => ({ card: passage ? { ...card, quote: passage } : card, text }));
// a card read again while its box is typed in: where the same words are stored, what is typed next goes on that one
function sameWords(card) { if (job && !unsaved.has(job) && job.passage === null && card.quote === job.card.quote && wordsOf(card) === job.text) job.card = boxed(card); }
const openCard = () => job?.card;
// the page goes, or the store is full: the words not stored are kept beside it, and put in as the app is next opened (app.js startLibrary)
function noteLate() {
  if (late) return;   // (what was kept the last time is not taken in yet)
  const list = [...new Set([job, ...unsaved])].filter((j) => j && (j.passage || (unsaved.has(j) && !empty(j)))).map((j) => ({ card: j.card, text: unsaved.has(j) ? j.text : null, passage: j.passage }));
  try { if (list.length) localStorage.setItem(LATE, JSON.stringify(list)); else localStorage.removeItem(LATE); } catch (e) { /* the database alone */ }
}
function leaveWords() { noteLate(); keepWords(); keepPassage(); }
function lateWords() {
  let list; try { list = late && JSON.parse(localStorage.getItem(LATE)); } catch (e) { /* none */ }
  late = false;
  for (const { card, text, passage } of list || []) {
    const j = { card, text: text ?? wordsOf(card), was: wordsOf(card), passage, dirty: text !== null, timer: 0 };
    unsaved.add(j);
    if (passage) inTurn(async () => { j.card = follow(j.card, (await commit(setPassage(j.card, passage))).done); j.passage = null; settled(j); });
    keepWords(j);
  }
  return chain;
}
addEventListener('pagehide', leaveWords);
document.addEventListener('visibilitychange', () => { if (document.hidden) leaveWords(); });

/* ---------- 백업 · 가져오기: both stores in one file, plain or under a password */
async function backupParts() {
  const [{ docs, rows }, { validateRows }] = await Promise.all([read(), import('./evidence-backup.js')]), title = (d) => fileById(d.fileId)?.name || d.notes[0]?.fileTitle || '';
  return store.memoBackupParts({ format: '0128-reading-memos', version: 1, room: ROOM, created: new Date().toISOString(),
    documents: docs.map((d) => ({ fileId: d.fileId, title: title(d), notes: d.notes })), evidence: rows.length ? validateRows(rows) : [] }, ROOM);
}
async function sealedBackup(password) {
  const { seal } = await import('./evidence-backup.js');
  return seal(ROOM, await Promise.all((await backupParts()).map(async (p) => JSON.parse(await p.text()))), password);
}
// a file of any kind the app has written (memos, the former 근거함's, both): what it holds that is not here yet, as changes.
// secret(): asks for its password
async function openBackup(file, secret) {
  const { isSealed, unseal, validateRows } = await import('./evidence-backup.js');
  const parts = await isSealed(file) ? await unseal(ROOM, file, await secret()) : [JSON.parse(await file.text())];
  return incoming(await read(), { docs: parts.flatMap((p) => store.parseMemoBackup(p, ROOM)), rows: parts.flatMap((p) => (p.evidence?.length ? validateRows(p.evidence) : [])) }, makeId);
}

export { readMemos, memosSeen, act, whenSaved, openWords, writeWords, writePassage, keepWords, keepPassage, closeWords, forgetWords, wordsNow, sameWords, openCard, lateWords, backupParts, sealedBackup, openBackup, spanOf };

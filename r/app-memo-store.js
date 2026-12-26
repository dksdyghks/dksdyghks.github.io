// 책장 (app.js's part): what the 메모 screen reads and saves — the cards of both stores, one save for each act with its way
// back, the words being written, and 백업 · 가져오기
import * as store from './store.js';
import { S, ROOM, fileById, liveFiles, notifyNotebook, queueEvidence, reloadNotebook } from './app.js';
import { allMarks, printedOf, printedOffsets } from './app-marks.js';
import { hasDrafts } from './app-draw.js';
import { citeFile } from './app-paper-info.js';
import { uiGet, uiSet } from './app-prefs.js';
import { authorText, confirmBox, hideToast, lit, menu, promptBox, titleText, toast } from './app-ui.js';
import { pinned } from './app-memos.js';
import { MOST, NONE, apply, bornKept, boxed, follow, incoming, invert, isIt, issuesOf, keyOf, maxWords, move, readCards, remove, setPassage, setWords, sourced, usedIn, wordsOf } from './memos.js';

const makeId = () => 'm' + crypto.randomUUID().replace(/-/g, '');
const stamp = () => ({ rev: crypto.randomUUID(), at: Date.now(), makeId });
const read = async () => { const [docs, rows] = await Promise.all([store.readingMemoRecords(ROOM), store.evidenceRows(ROOM)]); return { docs, rows }; };

/* ---------- the cards: known at once from the last time, then as they are now */
let seen = null, extras = { offs: new Map(), uses: new Map(), marks: new Map() };
const spanOf = (c, off) => { const printed = off != null && c.page + 1 + off > 0, n = (p) => p + 1 + (printed ? off : 0), pages = n(c.page) + (c.end > c.page ? '-' + n(c.end) : ''); return printed ? pages + '면' : 'PDF ' + pages + '쪽'; };
const nameOf = (f) => [authorText(f), titleText(f)].filter(Boolean).join(' · ');
// what the shelf knows of a card's source now: a paper by its name and citation, with the printed page where that is known
function about(c) {
  if (c.kind !== 'PDF') return {};
  const f = liveFiles().find((x) => x.id === c.file), off = printedOf(c.file, extras.offs.get(c.file));
  const title = f ? nameOf(f) : c.title || '제목을 확인할 수 없는 논문';
  return { title, there: !!f, work: f ? citeFile(f) : '', short: title, where: spanOf(c, off), cite: c.cite || (f ? pinned(citeFile(f), c.page, c.end, off) : c.rows[0]?.cite || title) };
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
const marked = () => new Map(liveFiles().filter((f) => extras.marks.has(f.id)).map((f) => [f.id, { title: nameOf(f), off: printedOf(f.id, extras.offs.get(f.id)) }]));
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
    const kept = bornKept(uiGet('memoOrder', {}), r.done); if (kept) uiSet('memoOrder', kept, true);
    if (S.reader) reloadNotebook();   // (the paper being read shows them)
    return r;
  }
  throw new Error('memo-busy');
}
const failed = () => { toast('메모를 저장하지 못했습니다. 저장 공간을 확인해 주세요.', 6000); };
let chain = Promise.resolve();   // (one save after another)
const inTurn = (fn) => (chain = chain.then(fn).catch(failed));
const commitAct = async (changes) => { const r = await commit(changes); for (const j of new Set([job, ...slips, ...unsaved])) if (j) j.card = follow(j.card, r.done); return r; };
const MISSED = '그사이 바뀐 메모가 있어 삭제하지 않았습니다';
// a memo deleted while the last words typed on it could not be stored: the way back brings those words too
const withWords = (done) => done.map((d) => {
  const says = d.after ? [] : [...unsaved].filter((j) => j.dirty && !j.card.fresh).flatMap((j) => setWords(j.card, j.text));
  const w = says.find(({ file = '', before: b }) => file === d.file && b.id === d.before.id && b.identity === d.before.identity && b.issue === d.before.issue);
  return w ? { ...d, before: { ...d.before, ...(d.file ? { body: w.after.body } : { memo: w.after.memo }) } } : d;
});
// what an act did, said for a moment with its way back. That of a deletion is there again, for as long, where the page is read
// again within that moment (once its PIN is in: lateWords): nothing comes back unless it is pressed
const GONE = 'shelf:memo-gone:' + ROOM, MOMENT = 7000;
function sayDone(say, done, again, stored) {
  const gone = done.every((d) => !d.after), keep = (v) => { try { if (v) sessionStorage.setItem(GONE, JSON.stringify(v)); else sessionStorage.removeItem(GONE); } catch (e) { /* this page only */ } };
  const undo = async () => {
    hideToast(); keepWords();
    const back = await inTurn(() => commitAct(invert(done)));
    if (back) { keep(); await again(back.done); } else { offer(); failed(); }   // (not stored: said, then offered again)
  };
  const offer = () => { keep(gone && { say, done, until: Date.now() + MOMENT }); toast(say, MOMENT, { label: '되돌리기', fn: undo }); };
  stored?.(undo); offer();
}
// an act that says what it did and can be taken back alone. make(): its changes, asked once the words typed are saved;
// again(done): the screen after it (which waits for the saves: it is not one of them); stored(undo): called before it is said, with its
// way back. true: it is
async function act(make, say, again, stored) {
  keepWords();
  const r = await inTurn(() => commitAct(make()));
  if (!r) return false;
  const took = withWords(r.done);
  if (r.missed) toast(MISSED, 5000);
  else if (r.done.length) sayDone(say, took, again, stored);
  await again(r.done);
  return true;
}

/* ---------- the words being written: kept as they are typed. job: the box of the open card on the 메모 screen; a slip in a paper
   has its own (slips), for the screen stays open behind the paper and is drawn again as things are saved. card: as the box was drawn, then as
   it was last saved — what is typed goes on that one, so that a text written elsewhere meanwhile is met and not covered. text:
   what stands in the box, was: what stood in it, passage: the 대목 typed in its own box (null: untouched) */
const LATE = 'memo-late:' + ROOM, slips = new Set(), unsaved = new Set();   // (the jobs with words not stored yet, their card open or not)
let job = null, late = true;
// what the screen does with a save (app-memo-view.js says it as it loads). A var and a function, not const: the two files take
// each other in, and whichever comes first, this must be there — with a const the app did not open at all when this file won
var heard;
function whenSaved(saved, again) { heard = { saved, again }; }
const redraw = async (...a) => heard?.again(...a);
// (a memo without a passage is never saved without words)
const empty = (j) => !j.text.trim() && !j.card.quote && (!!j.card.note || !sourced(j.card));
const boxOf = (card) => [...unsaved].find((j) => j.card.id === card.id) || { card: boxed(card), text: wordsOf(card), was: wordsOf(card), passage: null, dirty: false, timer: 0 };
function openWords(card) { job = boxOf(card); }
function writeWords(text, j = job) {
  if (!j) return;
  clearTimeout(j.timer); unsaved.add(j);
  Object.assign(j, { text, dirty: true, timer: setTimeout(() => keepWords(j), 500) });
}
const writePassage = (text) => { if (job) job.passage = text; };
function keepWords(...js) {   // (of one box, or of all)
  for (const j of js.length ? js : unsaved) {
    clearTimeout(j.timer);
    if (j.dirty && !empty(j)) inTurn(() => saveWords(j));
  }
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
function forgetWords(j = job) { clearTimeout(j?.timer); if (j) j.dirty = false; unsaved.delete(j); if (j === job) job = null; noteLate(); }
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
  let list, gone; try { if (late) { list = JSON.parse(localStorage.getItem(LATE)); gone = JSON.parse(sessionStorage.getItem(GONE)); sessionStorage.removeItem(GONE); } } catch (e) { /* none */ }
  late = false;
  if (performance.timeOrigin < gone?.until) sayDone(gone.say, gone.done, redraw);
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

/* ---------- what the screen and the reader both ask */
const tidy = (v) => v.normalize('NFKC').replace(/\s+/g, ' ').slice(0, 80).trim();   // (as both stores keep an issue)
const nameNow = (v, cards) => (keyOf(v) === keyOf(NONE) ? NONE : issuesOf(cards).find((x) => keyOf(x) === keyOf(v)) || tidy(v));
// b: the button pressed; have: the issues the card is under; out: 쟁점 없음 may be chosen too
async function askIssue(b, cards, have, out) {
  const names = [...(out ? [NONE] : []), ...issuesOf(cards)];
  const r = b.getBoundingClientRect(), at = { left: r.left, right: r.left, top: r.top - 6, bottom: r.bottom + 6 };   // (its left edge with the button's, which is at the card's own)
  const k = !names.length ? 'new' : await lit(b, menu(at, [...names.map((x, i) => ['i' + i, x]), ['-'], ['new', '새 쟁점']], names.flatMap((x, i) => (have.includes(x) ? ['i' + i] : []))));
  const v = k === 'new' ? await promptBox('새 쟁점', '쟁점 이름', '', '넣기', '', 80) : k && names[k.slice(1)];
  return v && nameNow(v, cards);
}
const askDrop = (words) => confirmBox('메모 삭제', `${words ? `‘${words.length > 24 ? words.slice(0, 24).trim() + '…' : words}’` : '이'} 메모를 삭제합니다. 삭제한 직후에만 되돌릴 수 있습니다.`, '삭제', true);

/* ---------- 메모 pressed in a paper (reader-slip.js): the passage kept at once, a memo like the others. mine: the box of its slip */
function passageDesk(file) {
  let mine = null;
  const all = async () => readCards(await read());   // (what a card's source is called is not asked: with many papers that takes a while)
  const shown = (cards) => ({ id: mine.card.note?.id, words: mine.text, most: maxWords(mine.card), issues: mine.card.issues, recent: [...new Set(cards.flatMap((c) => c.issues))].slice(0, 3) });
  const close = () => { const j = mine; mine = null; if (j) { slips.delete(j); keepWords(j); } };
  const forget = (j) => { forgetWords(j); slips.delete(j); if (j === mine) mine = null; };
  return {
    // at: { p, end, y, rect, quote } → { id, fresh, words, most, issues, recent }, or nothing when it could not be stored. The same
    // passage kept before, here or under an issue, is not kept twice. at.id: that memo, opened again
    async keep(at) {
      close();
      const it = await inTurn(async () => {
        const cards = await all(), was = cards.find((c) => c.file === file && (at.id ? c.note?.id === at.id : c.page === at.p && c.end === at.end && c.quote.trim() === at.quote && Math.abs(c.y - at.y) < 0.01));
        if (was || at.id) return was && { cards, card: was, fresh: false };
        const now = Date.now(), f = fileById(file);   // (by its citation, which stays with it should the paper leave the shelf)
        const note = { ...at, id: makeId(), category: store.MEMO_CATEGORIES[0], body: '', topics: [], fileTitle: (f ? citeFile(f) : '').slice(0, 500), created: now, updated: now };
        const { done } = await commit([{ file, before: null, after: note }]);
        return { cards, card: readCards({ docs: [{ fileId: file, notes: [done[0].after] }], rows: [] })[0], fresh: true };
      });
      if (!it) return null;
      mine = boxOf(Object.assign(it.card, about(it.card))); slips.add(mine);
      return { fresh: it.fresh, ...shown(it.cards) };
    },
    write(text) { writeWords(text, mine); }, close,
    // read again, for it may have been changed or deleted elsewhere; null: it is gone. false: nothing to say (what is typed waits
    // for its own save, and meets there what was written meanwhile)
    async again() {
      const j = mine; if (!j || unsaved.has(j)) return false;
      const cards = await all(), c = cards.find((x) => isIt(x, j.card));
      if (j !== mine || unsaved.has(j)) return false;
      if (!c) { forget(j); return null; }
      Object.assign(j, { card: boxed(Object.assign(c, about(c))), text: wordsOf(c), was: wordsOf(c) });
      return shown(cards);
    },
    // under an issue, or out of it where it is under it; no name: the one chosen in the list
    async issue(name, b) {
      const j = mine, cards = await all(), to = name || await askIssue(b, cards, j.card.issues), on = j.card.issues.includes(to);
      if (!to || to === NONE || j !== mine || on && !name) return null;
      if (!on && j.card.issues.length >= MOST) { toast('쟁점은 다섯까지입니다'); return null; }
      if (!await inTurn(() => commitAct(on ? move(j.card, to, NONE) : move(j.card, '', to)))) return null;
      const now = await all();
      j.card.issues = now.find((c) => isIt(c, j.card))?.issues || [];
      return j === mine ? shown(now) : null;
    },
    // the passage just kept (fresh), and nothing written on it: gone as it came. Else 삭제, asked and with its own way back. id: that
    // memo, its slip gone since. stored(undo): it is gone, and is said next; until then the box is as it was
    async drop(fresh, stored, id) {
      const c = id && (await all()).find((x) => x.file === file && x.note?.id === id), j = c ? boxOf(c) : mine;
      if (id && !c) { toast('이미 삭제된 메모입니다'); stored(); reloadNotebook(); return; }
      if (!j) return;
      const words = j.text.trim(), bare = fresh && !words, gone = (undo) => { forget(j); stored(undo); };
      if (!bare) { if (await askDrop((j.card.quote || words).replace(/\s+/g, ' ')) && (c || j === mine)) await act(() => remove(j.card), '메모를 삭제했습니다', redraw, gone); return; }
      keepWords(j);
      const r = await inTurn(() => commitAct(remove(j.card)));
      if (r?.missed) toast(MISSED, 5000);
      else if (r) { gone(); toast('되돌렸습니다'); }
    },
  };
}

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
// a file of any kind the app has written (memos, the former 근거함's, both): what it holds that is not here yet, as changes, and
// whether another 연구실 made it (other: the one a person had before). secret(): asks for its password
async function openBackup(file, secret) {
  const { isSealed, unseal, validateRows } = await import('./evidence-backup.js');
  let room, parts;
  if (await isSealed(file)) ({ room, parts } = await unseal(file, await secret())); else { parts = [JSON.parse(await file.text())]; room = parts[0].room; }
  const changes = incoming(await read(), { docs: parts.flatMap((p) => store.parseMemoBackup(p, room)), rows: parts.flatMap((p) => (p.evidence?.length ? validateRows(p.evidence) : [])) }, makeId);
  return { changes, other: room !== ROOM };
}

export { about, readMemos, memosSeen, act, askDrop, askIssue, nameNow, passageDesk, tidy, whenSaved, openWords, writeWords, writePassage, keepWords, keepPassage, closeWords, forgetWords, wordsNow, sameWords, openCard, lateWords, backupParts, sealedBackup, openBackup, spanOf };

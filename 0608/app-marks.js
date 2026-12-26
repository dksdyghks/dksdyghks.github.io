// 책장 (app.js's part): marks — this device first, then the server; every paper's marks kept here; 되살리기, 파일로, 백업에서
import * as api from './api.js';
import * as store from './store.js';
import { readOrder, isMark, $, esc, noNet, unreached, offline, S, APP_NAME, lockShown, syncOn, liveFiles, fileById, ROOM } from './app.js';
import { AGAIN } from './app-places.js';
import { attic, atticLoad } from './app-shelf.js';
import { findForm, findKey, keyFor } from './app-search.js';
import { paperLine } from './app-paper-info.js';
import { saveFile } from './app-share.js';
import { readCards } from './memos.js';
import { toast, hideToast, sheet, closeSheet, confirmBox, shownName } from './app-ui.js';
import { caseOf } from './judgment.js';
// marks from another device, merged with this device's own (nothing is dropped: each mark keeps its newest version)
function whenReaderIdle(rd, fn) {
  if (rd.dead || S.reader !== rd && S.reader?.peer !== rd) return;
  if (rd.drag || rd.press || rd.two) { setTimeout(() => whenReaderIdle(rd, fn), 160); return; }
  fn();
}
async function takeMarks(id, remote, tag) {
  const rec = await store.updateMarks(id, old => ({
    ...old, marks: mergeMarks(remote, old?.marks || []),
    pending: !!old?.pending, tag: tag || old?.tag || ''
  }));
  marksCache = null;
  const rd = S.readerId === id ? S.reader : S.reader?.peer?.o.id === id && S.reader.peer;   // (the paper read, or the one beside it)
  if (rd) whenReaderIdle(rd, () => {
    const merged = mergeMarks(rec.marks, rd.allMarks);
    const active = new Set(rd.allMarks);
    if (merged.some(m => !active.has(m))) rd.setRemoteMarks(merged);
  });
  return rec;
}
/* ---------- marks: this device first, then the server ---------- */
// (two devices behind one whose clock runs ahead both give t + 1: then the deletion stands, else the later colour — worker.js newer,
// so that every device and the server come to the same one, in whatever order they hear of the two)
const newer = (a, b) => (a.t - b.t || !!a.del - !!b.del || (a.color > b.color) - (a.color < b.color)) > 0;
function mergeMarks(a, b) {
  const m = new Map(); for (const x of a) m.set(x.id, x);
  for (const x of b) { const o = m.get(x.id); if (!o || !newer(o, x)) m.set(x.id, x); }
  return [...m.values()];
}
const SLOW = Symbol('slow');
async function loadMarks(id) {
  const local = await store.get('marks', id);
  if (navigator.onLine) {
    try {
      const r = await api.getMarks(id);
      const rec = await takeMarks(id, r.marks || [], r.tag);
      if (rec.pending) pushMarks(id);
      return rec.marks;
    } catch { /* local copy below */ }
  }
  return local?.marks || [];
}
const markTimers = new Map(), markUploads = new Map();
function scheduleMarks(id, delay) {
  clearTimeout(markTimers.get(id));
  markTimers.set(id, setTimeout(() => { markTimers.delete(id); pushMarks(id); }, delay));
}
async function saveMarks(id, list) {
  // The reader replaces edited objects. Keep independent list membership.
  const snapshot = list.slice();
  await store.updateMarks(id, old => ({
    marks: mergeMarks(old?.marks || [], snapshot), pending:true,
    tag: old?.tag || '', revision:(old?.revision || 0) + 1, restoredAt:old?.restoredAt || 0
  }));
  marksCache = null;
  scheduleMarks(id, 500);
}
function pushMarks(id) {
  if (markUploads.has(id)) return markUploads.get(id);
  // (not taken: it stays pending here, and goes again by itself)
  const retry = () => { if (api.hasToken()) scheduleMarks(id, AGAIN); };
  const upload = (async () => {
    const rec = await store.get('marks', id);
    if (!rec?.pending || !navigator.onLine) return;
    // The server takes 20,000 marks and 4 MiB in a single write (a letter: 3 bytes at most; a mark counted as 200 at least).
    const parts = [[]];
    let size = 0, res;
    for (const m of rec.marks) {
      const n = Math.max(200, JSON.stringify(m).length * 3);
      if ((size += n) > 4e6) { parts.push([]); size = n; }
      parts.at(-1).push(m);
    }
    for (const part of parts) {
      res = await api.putMarks(id, part);
      if (!Array.isArray(res?.marks)) throw new Error('Invalid marks response');
    }
    const ack = new Map(res.marks.map(m => [m.id,m.t]));
    if (rec.marks.some(m => !(ack.get(m.id) >= m.t))) {
      retry();
      return;
    }
    const result = await store.updateMarks(id, now => {
      if (!now || !now.pending) return;
      const changed = (now.revision || 0) !== (rec.revision || 0);
      // A concurrent pull can bring in another device's marks without
      // incrementing this device's edit counter. Keep those too.
      return { ...now, marks:mergeMarks(res.marks, now.marks),
        pending:changed, tag:res.tag || '' };
    });
    marksCache = null;
    if (result?.pending) scheduleMarks(id, 100);
  })().catch(retry)
      .finally(() => markUploads.delete(id));
  markUploads.set(id, upload);
  return upload;
}
async function syncMarksAll() {
  if (!navigator.onLine) return;
  for (const [id, r] of await store.entries('marks')) if (r?.pending) await pushMarks(id);
}

/* ---------- every paper's marks kept on this device as well (for 찾기, also without internet) ----------
   One small request lists every paper's marks version; only papers whose marks changed are fetched, forty in an answer. */
let marksCache = null, allMarksAt = 0, allMarksP = null;
function fetchAllMarks(force) {
  if (allMarksP) return allMarksP;
  if (!syncOn || !navigator.onLine || (!force && Date.now() - allMarksAt < 60e3)) return Promise.resolve(false);
  allMarksP = (async () => {
    let changed = false, lost = false;
    try {
      const tags = await api.marksTags();
      allMarksAt = Date.now();
      const known = new Set(S.index.files.map((f) => f.id)), have = new Map(await store.entries('marks'));
      const want = Object.keys(tags).filter((id) => known.has(id) && have.get(id)?.tag !== tags[id]);
      for (let i = 0; i < want.length; i += 40) {
        const ids = want.slice(i, i + 40), docs = ids.length > 1 ? await api.marksOf(ids).catch(() => ({})) : {};   // (no such answer: one by one, so what comes is kept)
        for (const id of ids) {
          if (id === S.readerId) continue;   // the open paper keeps itself up to date
          const r = docs[id] || await api.getMarks(id);
          await takeMarks(id, r.marks || [], r.tag || tags[id]);
          changed = true;
        }
      }
    } catch (e) { lost = true; /* offline or busy: next time */ }
    if (changed) marksCache = null;
    return changed || (lost ? null : false);
  })().finally(() => { allMarksP = null; });
  return allMarksP;
}
// (the 표시 only: the light orange highlighter is no 표시 — reader.js isMark — so it is not found in 찾기's 'my marks' nor listed
// in the readable copy of all marks; it stays in each paper's marks, in the backup inside that copy and in a PDF with marks)
async function allMarks() {   // paper id -> its marks that have words, from this device
  if (marksCache) return marksCache;
  const m = new Map();
  for (const [id, r] of await store.entries('marks')) {
    const list = r && r.marks ? r.marks.filter((x) => isMark(x) && x.text) : [];
    if (list.length) m.set(id, list.sort(readOrder));   // (the reader's own order: line, then left to right)
  }
  return (marksCache = m);
}
// how far a paper's printed numbers run ahead of the PDF's: as the owner set them (인쇄 쪽수), else as the reader last knew
// them, else as its page texts tell (found); null when none does
// (a judgment is cited by none: its print's are no pages of the judgment)
function printedOf(id, found) {
  if (caseOf(fileById(id))) return null;
  return [fileById(id)?.po, S.state.files[id]?.o, found].find((x) => Number.isInteger(x)) ?? null;
}
function pageLabel(id, p, found) {   // printed page number when known, else the PDF page (both ○쪽)
  const off = printedOf(id, found);
  return off == null ? (p + 1) + '쪽' : printedPage(p, off);
}
// PDF page p (0-based) by its printed number, o its offset; a page before the one printed 1 (a notice or a cover put before
// the paper: the offset is below zero) has no number of its own — 표지, as the reader names it
function printedPage(p, o) { const v = p + 1 + o; return v >= 1 ? v + '쪽' : '표지'; }
async function printedOffsets(ids, sizes) {   // id -> how far the printed page numbers run ahead of the PDF's, as the page texts found it
  const out = new Map();
  for (const id of ids) {
    const t = await store.get('texts', id).catch(() => null), L = t && t.labels;
    if (sizes && (!Number.isInteger(sizes.get(id)) || sizes.get(id) !== t?.pages?.length)) continue;
    if (L && L.confident && Number.isInteger(L.offset)) out.set(id, L.offset);
  }
  return out;
}
async function markHits(key) {   // paper by paper, its marks and its memos that have the words
  const live = new Map(liveFiles().map((f) => [f.id, f])), asked = findKey(key), out = new Map();
  const look = (id, m, t, memo = false) => {
    const f = live.get(id); if (!f) return;
    const { flat, map, han } = findForm(t), k = keyFor(asked, { han }), i = flat.indexOf(k); if (i < 0) return;
    const a = map[i], b = map[i + k.length - 1] + 1;
    if (!out.has(id)) out.set(id, { f, snips: [] });
    out.get(id).snips.push({ m, memo, pre: a > 40, a: t.slice(Math.max(0, a - 40), a), w: t.slice(a, b), b: t.slice(b, b + 70), post: b + 70 < t.length });
  };
  for (const [id, list] of await allMarks().catch(() => new Map())) for (const m of list) look(id, m, m.text);
  const [docs, rows] = await Promise.all([store.readingMemoRecords(ROOM), store.evidenceRows(ROOM)]).catch(() => [[], []]);
  for (const c of readCards({ docs, rows })) look(c.file, { p: c.page, y: c.y }, [c.body, c.apart].filter(Boolean).join('\n'), true);
  return [...out.values()].sort((x, y) => y.snips.length - x.snips.length || x.f.name.localeCompare(y.f.name, 'ko'));
}

/* ---------- 예전 표시 되살리기: the server keeps how a paper's marks were before each day's first change (60 days) ---------- */
const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
async function marksBack(f) {
  if (noNet()) { toast(unreached('할 수 있습니다')); return; }
  let list;
  try { await pushMarks(f.id); list = await api.marksHistory(f.id); }
  catch (e) { toast(offline(e) ? unreached('할 수 있습니다') : '불러오지 못했습니다'); return; }
  if (!list.length) { toast('되살릴 예전 표시가 없습니다'); return; }
  const box = sheet(`<h2>예전 표시 되살리기</h2><p class="sheet-p small">「${esc(shownName(f))}」</p>
    <ul class="hist">${list.map((h) => `<li><button class="hist-b" data-ts="${h.ts}"><b>${esc(when(h.updated || h.ts))}</b><span>표시 ${h.n}개</span></button></li>`).join('')}</ul>`);
  $('.hist', box).onclick = async (e) => {
    const b = e.target.closest('[data-ts]'); if (!b) return;
    const now = (await loadMarks(f.id)).filter((m) => !m.del).length;
    if (now && !await confirmBox('예전 표시 되살리기', `지금 표시 ${now}개를 ${$('b', b).textContent}의 ${$('span', b).textContent}로 바꿉니다. 지금 표시도 60일 동안 되살릴 수 있습니다.`, '되살리기', true)) return;
    closeSheet(); restoreMarksTo(f, Number(b.dataset.ts), true);
  };
}
async function restoreMarksTo(f, ts, offerUndo) {
  try {
    // A recovery snapshot only includes acknowledged work. Never apply
    // it over a failed upload or replace edits made during the request.
    const start=await store.get('marks',f.id);
    if (start?.pending) {
      toast('이 기기에만 있는 표시가 있습니다. 먼저 동기화해 주세요.',8000,
        {label:'동기화',fn:()=>pushMarks(f.id)});
      return;
    }
    if (start!==undefined && !Array.isArray(start?.marks)) throw new Error('invalid marks');
    const before=(start?.marks || []).filter(m=>!m.del).length;
    const r=await api.restoreMarks(f.id,ts);
    if (lockShown || !api.hasToken()) return;
    const result=await store.updateMarks(f.id,now=>store.mergeRestoredMarks(start,now,r));
    if (!result) {toast('되살리는 사이 표시가 바뀌었습니다. 표시를 확인해 주세요.');return;}
    marksCache=null;
    if (result.pending) scheduleMarks(f.id,100);
    if (S.reader && S.readerId===f.id) S.reader.setRemoteMarks(result.marks);
    const n=result.marks.filter(m=>!m.del).length;
    const undo = offerUndo && before ? { label: '되돌리기', fn: async () => {   // what was there a moment ago was kept by the server
      const l = await api.marksHistory(f.id).catch(() => []);
      const back = l.find((h) => Math.abs(h.ts - r.updated) < 120e3);
      if (back) restoreMarksTo(f, back.ts, false); else toast('되돌리지 못했습니다');
    } } : undefined;
    toast(result.pending ? '복원 중 편집한 표시를 보존했습니다 · 동기화 대기 중' : `표시 ${n}개로 되살렸습니다`, 9000, undo);
  } catch (e) { toast(offline(e) ? unreached('할 수 있습니다') : '되살리지 못했습니다'); }
}

/* ---------- all marks in one file, for keeping a copy yourself (readable, with the data inside) ---------- */
// Preserve an unambiguous locator even on covers or when the cached reading position disagrees.
function exportMarkPage(f, p, offset) {
  if (!Number.isSafeInteger(p) || p < 0 || (Number.isInteger(f.pages) && f.pages > 0 && p >= f.pages)) return '쪽수 확인 필요';
  const pdf = 'PDF ' + (p + 1) + '쪽';
  const saved = S.state.files[f.id]?.o, set = Number.isInteger(f.po);
  if (set) offset = f.po;
  if (!Number.isSafeInteger(offset) || !offset || (!set && Number.isInteger(saved) && saved !== offset)) return pdf;
  const printed = p + 1 + offset;
  return Number.isSafeInteger(printed) && printed > 0 ? pdf + '<br>인쇄 ' + (set ? '' : '추정 ') + printed + '쪽' : pdf;
}
async function exportAllMarks() {
  toast('모으는 중…', 30000);
  const came = await fetchAllMarks(true), file = await marksFile().catch(() => 0);
  if (!file) { toast(file === 0 || came === null ? '표시를 읽지 못했습니다. 다시 해 주세요.' : noNet() ? unreached('할 수 있습니다') : '아직 표시가 없습니다'); return; }
  hideToast();
  if (saveFile(file)) toast('내려받았습니다');
}
// every mark this device has, in one page to read and to bring back from; null: none
async function marksFile() {
  const all = await allMarks();
  const files = liveFiles().filter((f) => all.has(f.id)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  // (the data inside is every mark, the light orange highlighter too — no 표시, so not in the list: a device that has only
  // those still gets its file, with the data to bring them back)
  const full = {};
  for (const [id, r] of await store.entries('marks')) { const live = (r?.marks || []).filter((m) => !m.del); if (live.length) full[id] = live; }
  if (!files.length && !Object.keys(full).length) return null;
  const day = new Date().toLocaleDateString('sv-SE');
  const n = files.reduce((s, f) => s + all.get(f.id).length, 0);
  const sizes = new Map(files.map(f => [f.id, f.pages]));
  const offs = await printedOffsets(sizes.keys(), sizes);
  const data = JSON.stringify({ app: APP_NAME, at: Date.now(), index: S.index, state: S.state, marks: full }).replace(/</g, '\\u003c');
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(APP_NAME)} 표시 ${day}</title>
<style>body{margin:0 auto;max-width:760px;padding:28px 18px 60px;font:16px/1.7 -apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#1b2433;background:#fff}h1{font-size:22px;margin:0}p.s{color:#5a6578;margin:4px 0 26px}h2{font-size:17px;margin:30px 0 8px;padding-top:14px;border-top:1px solid #e3e7ee}p.j{margin:-6px 0 8px;color:#5a6578;font-size:14px}ol{list-style:none;margin:0;padding:0}li{display:flex;gap:12px;padding:7px 0}.pg{flex:none;min-width:6em;white-space:nowrap;color:#536178;font-size:13px;padding-top:3px}.t{min-width:0;overflow-wrap:anywhere;background:linear-gradient(transparent 55%,color-mix(in srgb,var(--c) 55%,transparent) 55%)}.t[data-k=ul]{background:none;text-decoration:underline;text-decoration-color:var(--c);text-decoration-thickness:2px;text-underline-offset:4px}@media print{h2{break-after:avoid}li{break-inside:avoid}}</style></head><body>
<h1>${esc(APP_NAME)} 표시</h1><p class="s">${day} · 논문 ${files.length}편 · 표시 ${n}개</p>
${files.map((f) => `<h2>${esc(shownName(f))}</h2>${paperLine(f) ? `<p class="j">${paperLine(f)}</p>` : ''}<ol>${all.get(f.id).map((m) => `<li><span class="pg">${exportMarkPage(f, m.p, offs.get(f.id))}</span><span class="t" data-k="${m.kind}" style="--c:${esc(m.color)}">${esc(m.text)}</span></li>`).join('')}</ol>`).join('\n')}
<script type="application/json" id="shelf-backup">${data}</script></body></html>`;
  return new File([html], `${APP_NAME} 표시 ${day}.html`, { type: 'text/html' });
}

/* ---------- 백업 파일에서 되살리기: the marks of a file made by 모든 표시를 파일로 받기, added back ----------
   Only the file's <script id="shelf-backup" type="application/json"> is read, as JSON, from a document DOMParser makes (which
   runs nothing), and only what has the shape the app writes is taken: each mark as the server would take it. A paper on the
   shelf is found by its id (else by the exact name and size the file gives it); its marks are added to what it has now —
   nothing there is taken away: a mark of the same id is replaced only by a newer one, and a mark deleted since comes back
   (as a new change, newer than the deletion). Saved as any marking is; 되돌리기 (on its toast or sheet) takes back what it
   changed, again as newer changes: a mark another device changed since is left as it is. */
const BACKUP_ID = /^[0-9a-f]{24}$/;
function backupMark(x) {   // (cleanMark in the server: a deletion or anything else is left out)
  if (!x || typeof x !== 'object' || x.del || typeof x.id !== 'string' || !x.id || x.id.length > 48 || !Number.isFinite(x.t)) return null;
  if (!Number.isInteger(x.p) || x.p < 0 || x.p > 100000 || (x.kind !== 'hl' && x.kind !== 'ul') || !/^#[0-9A-Fa-f]{6}$/.test(x.color || '')) return null;
  if (!Array.isArray(x.rects) || !x.rects.length || x.rects.length > 400) return null;
  if (!x.rects.every((r) => Array.isArray(r) && r.length === 4 && r.every((v) => Number.isFinite(v) && v > -0.05 && v < 1.05))) return null;
  if (x.text != null && typeof x.text !== 'string') return null;
  return { id: x.id, p: x.p, kind: x.kind, color: x.color.toUpperCase(), rects: x.rects.map((r) => r.slice()), text: String(x.text || '').slice(0, 6000), t: x.t };
}
function readBackup(html) {
  if (typeof html !== 'string' || !html.includes('shelf-backup')) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tags = doc.querySelectorAll('script#shelf-backup');
  if (tags.length !== 1 || tags[0].type !== 'application/json') return null;
  let d;
  try { d = JSON.parse(tags[0].textContent); } catch (e) { return null; }
  if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.app !== 'string' || !Number.isFinite(d.at)) return null;
  if (!d.marks || typeof d.marks !== 'object' || Array.isArray(d.marks)) return null;
  const marks = new Map();
  for (const [id, list] of Object.entries(d.marks)) {
    if (!BACKUP_ID.test(id) || !Array.isArray(list) || list.length > 20000) return null;
    const ok = list.map(backupMark).filter(Boolean);
    if (ok.length) marks.set(id, ok);
  }
  const files = new Map();   // id -> { name, size } as the file's shelf had them (to find a paper whose id is not on this shelf)
  if (d.index != null) {
    if (typeof d.index !== 'object' || !Array.isArray(d.index.files)) return null;
    for (const f of d.index.files) if (f && typeof f === 'object' && BACKUP_ID.test(f.id) && typeof f.name === 'string' && Number.isFinite(f.size) && f.size > 0) files.set(f.id, { name: f.name, size: f.size });
  }
  return { at: d.at, marks, files };
}
async function importMarks(file) {
  if (!file) return;
  let b = null;
  if (file.size < 200 * 1024 * 1024) { try { b = readBackup(await file.text()); } catch (e) { b = null; } }
  if (!b) { toast('표시 백업 파일이 아닙니다 · ‘모든 표시를 파일로 받기’로 받은 파일을 골라 주세요', 5000); return; }
  if (!b.marks.size) { toast('이 백업 파일에는 표시가 없습니다', 4000); return; }
  toast('되살리는 중…', 30000);
  const byId = new Map(S.index.files.map((f) => [f.id, f]));
  const byNameSize = new Map();   // (a name and size two papers share finds neither)
  for (const f of S.index.files) { const k = f.name + '\u0000' + f.size; byNameSize.set(k, byNameSize.has(k) ? null : f); }
  const target = (id) => { if (byId.has(id)) return byId.get(id); const was = b.files.get(id); return was ? byNameSize.get(was.name + '\u0000' + was.size) || null : null; };
  const missing = [], undo = [];   // (per paper: each mark it put, as put, and what was there before: null for none)
  let papers = 0, added = 0, found = 0;
  for (const [id, list] of b.marks) {
    const f = target(id);
    if (!f) { missing.push(id); continue; }
    found++;
    const cur = await loadMarks(f.id);
    const have = new Map(cur.map((m) => [m.id, m])), now = Date.now(), back = [];
    for (const m of list) {
      const o = have.get(m.id);
      if (!o) back.push(m);
      else if (o.del) back.push({ ...m, t: Math.max(now, o.t + 1) });   // deleted since: back as a newer change
      else if (m.t > o.t) back.push(m);
    }
    if (!back.length) continue;
    const next = mergeMarks(cur, back);
    await saveMarks(f.id, next);
    if (S.reader && S.readerId === f.id) S.reader.setRemoteMarks(next);
    undo.push({ id: f.id, was: back.map((m) => [m, have.get(m.id) || null]) });
    papers++; added += back.length;
  }
  let inAttic = 0;
  if (missing.length) {
    const kept = (await atticLoad(true).catch(() => null)) || attic || [];
    const ids = new Set(kept.map((x) => x.id)), ns = new Set(kept.map((x) => x.name + '\u0000' + x.size));
    inAttic = missing.filter((id) => ids.has(id) || (b.files.has(id) && ns.has(b.files.get(id).name + '\u0000' + b.files.get(id).size))).length;
  }
  hideToast();
  const done = added ? `논문 ${papers}편의 표시 ${added}개를 되살렸습니다` : found ? '되살릴 표시가 없습니다 · 지금 표시에 모두 들어 있습니다' : '되살린 표시가 없습니다';
  const back = added ? { label: '되돌리기', fn: () => importUndo(undo) } : undefined;
  if (!missing.length) { toast(done, 9000, back); return; }
  const box = sheet(`<h2>백업 파일에서 되살리기</h2><p class="sheet-p">${esc(done)}.</p>
    <p class="sheet-p small">책장에 없는 논문 ${missing.length}편의 표시는 건너뛰었습니다.${inAttic ? ` 그중 ${inAttic}편은 휴지통 아래 보관고에 있습니다. 보관고에서 먼저 되살리세요.` : ''}</p>
    <div class="row-btns">${back ? '<button class="btn ghost undo-import">되돌리기</button>' : ''}${inAttic ? '<button class="btn ghost go-attic">보관고 보기</button>' : ''}<button class="btn primary ok">확인</button></div>`);
  $('.ok', box).onclick = () => closeSheet();
  const ui = $('.undo-import', box); if (ui) ui.onclick = () => { closeSheet(); importUndo(undo); };
  const ga = $('.go-attic', box); if (ga) ga.onclick = () => { closeSheet(); $('.trash-btn').click(); };
}

// the import taken back: each mark it put, if still as it put it, goes back to what was there (none: deleted), as a newer change
let importUndone = null;
async function importUndo(undo) {
  if (importUndone === undo) return;
  importUndone = undo;
  let n = 0;
  for (const u of undo) {
    const cur = await loadMarks(u.id), have = new Map(cur.map((m) => [m.id, m])), now = Date.now(), back = [];
    for (const [put, was] of u.was) {
      const c = have.get(put.id);
      if (!c || c.del || c.t !== put.t) continue;   // changed since (here or on another device): left as it is
      const t = Math.max(now, c.t + 1);
      back.push(was && !was.del ? { ...was, t } : { id: put.id, del: true, t });
    }
    if (!back.length) continue;
    const next = mergeMarks(cur, back);
    await saveMarks(u.id, next);
    if (S.reader && S.readerId === u.id) S.reader.setRemoteMarks(next);
    n += back.length;
  }
  toast(n ? `표시 ${n}개를 되돌렸습니다` : '되돌릴 표시가 없습니다 · 그새 바뀌었습니다', 4000);
}

export { whenReaderIdle, takeMarks, mergeMarks, SLOW, loadMarks, saveMarks, pushMarks, syncMarksAll, fetchAllMarks, allMarks, pageLabel, printedPage, printedOf, printedOffsets, markHits, marksBack, exportAllMarks, marksFile, importMarks };

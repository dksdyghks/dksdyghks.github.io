// 책장 (app.js's part): reading positions, and new files fetched ahead
import * as api from './api.js';
import * as store from './store.js';
import { S, mergeState, liveFiles } from './app.js';
import { renderBg } from './app-draw.js';
import { bundleTexts } from './app-search.js';
import { textOf, fgWait } from './app-tables.js';
import { getBytes } from './app-reading.js';
import { ocrData } from './app-ocr.js';
import { toast } from './app-ui.js';
/* ---------- reading positions ---------- */
let stateT = null, stateUpload = null, stateRevision = 0;
const stateDirty = new Set();
function restorePositions() {
  stateDirty.clear();
  if (Array.isArray(S.state.pending)) {
    for (const id of S.state.pending) if (S.state.files[id]?.at) stateDirty.add(id);
  }
}
function keepPositions() {
  // One IndexedDB record keeps the positions and their unsent IDs together.
  S.state.pending = [...stateDirty];
  return store.put('kv', 'state', S.state).catch(() => {
    toast('이 기기에 읽던 위치를 저장하지 못했습니다', 5000);
  });
}
// moved: when the pages last moved here (a place saved by closing or sleeping). Another device's place since then is the
// newer reading: a paper left open does not put its old place over it
// (at: never behind the place it follows — a device whose clock runs ahead would hold the place there for days)
const wrote = {};   // (the last place this window wrote for each paper, by its at: no other device's)
function savePosition(id, pos, pages, now, moved) {
  if (!id || !pos || !Number.isInteger(pos.page) || pos.page < 0) return;
  const cur = S.state.files[id];
  if (moved && cur && cur.at > moved && cur.at !== wrote[id] && (cur.page !== pos.page || cur.y !== pos.y)) return;
  S.state.files[id] = { page: pos.page, y: pos.y, at: wrote[id] = Math.max(Date.now(), (cur?.at || 0) + 1), done: pages ? pos.page >= pages - 1 : false };
  if (Number.isInteger(pos.o)) S.state.files[id].o = pos.o;
  stateDirty.add(id); stateRevision++;
  keepPositions();
  clearTimeout(stateT); stateT = setTimeout(pushState, now ? 0 : 1500);
}
// a paper not read for ten days opens at its first page (the owner's wish), and '읽던 n쪽으로' leads back
const REST = 10 * 864e5;
const rested = (id) => { const at = S.state.files[id]?.at; return !!at && Date.now() - at >= REST; };
function pushState() {
  if (stateUpload) return stateUpload;
  const ids = [...stateDirty]; if (!ids.length || !navigator.onLine) return;
  const files = {}; for (const id of ids) files[id] = S.state.files[id];
  const revision = stateRevision;
  stateUpload = Promise.resolve().then(() => api.putState(files)).then(st => {
    // A response acknowledges only the exact snapshot sent, even when two
    // page changes happened inside one clock tick.
    for (const id of ids) {
      if (S.state.files[id] === files[id] && st?.files?.[id]?.at >= files[id].at) stateDirty.delete(id);
    }
    mergeState(st);
    return keepPositions();
  }).catch(() => { /* Still pending on this device. Retry on reconnect or next open. */ })
    .finally(() => {
      stateUpload = null;
      if (revision !== stateRevision && stateDirty.size) {
        clearTimeout(stateT); stateT = setTimeout(pushState, 120);
      }
    });
  return stateUpload;
}
function saveBeforeSleep() {
  const rd = S.reader;
  if (!rd || rd.dead || !rd.N) return;
  clearTimeout(rd.posT);   // (saved here: a save still waiting would run on waking, with the time of waking)
  if (rd.looking) return;
  const pos = rd.place(), old = S.state.files[S.readerId];
  if (old && old.page === pos.page && old.y === pos.y && old.o === pos.o) return;
  savePosition(S.readerId, pos, rd.N, true, rd.movedAt);
}
window.addEventListener('pagehide', saveBeforeSleep);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveBeforeSleep(); });

/* ---------- fetch new files ahead (so they open at once, also offline) ---------- */
let prefetching = false;
async function prefetch() {
  if (prefetching || !navigator.onLine || document.hidden) return;
  prefetching = true;
  try { await prefetchRun(); } finally { prefetching = false; }
}
async function prefetchRun() {
  await bundleTexts();   // (a new device: every paper's texts in a few answers)
  for (const f of liveFiles().filter((x) => x.text)) {   // page texts are small: always kept, for search
    if (!navigator.onLine || document.hidden) return;
    const have = await store.get('texts', f.id).catch(() => null);
    if (have && (!f.ocr || have.ocr === f.ocr)) continue;
    await fgWait();
    try { await textOf(f); } catch (e) { break; }
  }
  const mode = keepMode();
  if (mode === 'opened') return;
  const since = Date.now() - 30 * 86400e3;
  const todo = liveFiles().filter((f) => (mode === 'all' || f.added > since || ((S.state.files[f.id] || {}).at || 0) > since) && !S.cached.has(f.id)).sort((a, b) => b.added - a.added);
  const est = await store.estimate().catch(() => null);
  let budget = mode === 'all' ? (est && est.quota ? est.quota * 0.8 - (est.usage || 0) : 8 * 1024 ** 3) : 600 * 1024 * 1024;
  for (const f of todo) {
    if (!navigator.onLine || document.hidden) break;
    if (S.readerId && !S.cached.has(S.readerId)) { await new Promise((r) => setTimeout(r, 1500)); continue; }   // the open paper first
    await fgWait();
    if (f.size > budget) continue;
    // (kept here now: that one row's mark — a redraw of the frame's own, which writes that row only)
    try { await getBytes(f); budget -= f.size; renderBg(); } catch (e) { break; }
    if (f.ocr) await ocrData(f);
  }
}
// an iPad keeps every paper (readable without internet), a phone the last 30 days, a computer only what was opened
function keepMode() {
  if (S.prefs.keep) return S.prefs.keep;
  const iPad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;   // iPadOS reports itself as a Mac
  const touch = iPad || matchMedia('(pointer: coarse)').matches;
  return !touch ? 'opened' : Math.min(screen.width, screen.height) < 600 ? 'recent' : 'all';
}

export { REST, stateDirty, restorePositions, savePosition, rested, pushState, prefetch, keepMode };

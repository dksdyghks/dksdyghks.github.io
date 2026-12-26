// 책장 (app.js's part): reading positions, and new files fetched ahead
import * as api from './api.js';
import * as store from './store.js';
import { S, shared, liveFiles, texted } from './app.js';
import { renderBg } from './app-draw.js';
import { bundleTexts } from './app-search.js';
import { textOf, fgWait } from './app-tables.js';
import { getBytes } from './app-reading.js';
import { ocrData } from './app-ocr.js';
import { whenReaderIdle } from './app-marks.js';
/* ---------- reading positions ---------- */
const AGAIN = 30000;   // what the server did not take (a place, a mark, a change of the shelf) is sent again after this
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
  return store.put('kv', 'state', S.state).catch(() => {});   // (no room here: it goes to the server all the same)
}
// moved: when a hand last moved the pages here, for a place saved by closing or sleeping (0: none did, and nothing was read; not
// given: now). The place bears that time, and another device's since then is the newer reading: a paper left open never puts its
// old place over it (at: never behind the place it follows — a device whose clock runs ahead would hold the place there for days)
// the places written on this device, by their at: true by this window, false by another one of it, in which the same paper is
// open at another page (the text here, its references there): neither takes the other along
const wrote = new Map(), windows = window.BroadcastChannel && new BroadcastChannel('places');
if (windows) windows.onmessage = (e) => wrote.set(e.data, false);
function savePosition(id, pos, pages, now, moved) {
  if (!id || moved === 0 || !pos || !Number.isInteger(pos.page) || pos.page < 0) return;
  const cur = S.state.files[id], read = moved || Date.now();
  // (the same place is written again only when it had rested: the paper is being read once more)
  if (cur && ((cur.at > moved && !wrote.get(cur.at)) || (read - cur.at < REST && cur.page === pos.page && cur.y === pos.y && (cur.o ?? null) === (pos.o ?? null)))) return;
  const at = Math.max(read, (cur?.at || 0) + 1); wrote.set(at, true); windows?.postMessage(at);
  S.state.files[id] = { page: pos.page, y: pos.y, at, done: pages ? pos.page >= pages - 1 : false };
  if (Number.isInteger(pos.o)) S.state.files[id].o = pos.o;
  stateDirty.add(id); stateRevision++;
  keepPositions();
  clearTimeout(stateT); stateT = setTimeout(pushState, now ? 0 : 1500);
}
// a paper not read for ten days opens at its first page (the owner's wish), and '읽던 n쪽으로' leads back
const REST = 10 * 864e5;
const aged = (p) => !!p?.at && Date.now() - p.at >= REST, rested = (id) => aged(S.state.files[id]);
// the places as the server has them. held: those known here when it was asked. The paper open here, read on on another device
// since: the pages go there too ('읽던 N쪽으로' leads back) — a hand may have moved them only while the answer was on its way. Moved
// to another page meanwhile (here), they stay: it is being read on here, and '읽던 N쪽으로' leads to the other place, if farther on
function mergeState(st, held = S.state.files) {
  for (const [id, v] of Object.entries(st?.files || {})) {
    const cur = S.state.files[id], was = held[id]?.page || 0, on = id === S.readerId && v.at > (held[id]?.at || 0) && !wrote.has(v.at), rd = on && S.reader;
    const here = () => { const p = !rd.looking && rd.movedAt > (cur?.at || 0) ? rd.place() : cur; return p?.page !== was && p; };   // (moved a moment ago: not saved yet)
    if (cur && v.at <= cur.at) { if (on && !(rd && here()) && !aged(v)) savePosition(id, v, v.done ? v.page + 1 : 0, true); }
    else { S.state.files[id] = v; if (stateDirty.delete(id)) S.state.pending = [...stateDirty]; }
    if (rd) goOn(rd, v, here);
  }
}
const goOn = (rd, p = S.state.files[S.readerId], read) => whenReaderIdle(rd, () => {   // (to another device's place; never from under words chosen, or being written here)
  if (!p || wrote.has(p.at) || rd.sel || document.activeElement?.matches('input,textarea,[contenteditable]')) return;
  if (rd.looking && !rd.rested) return;
  const here = read?.();   // (asked again now: a stroke may have carried the pages on)
  if (here && rd.ret) return;   // (the reader's own way back stands)
  if (aged(p) || rd.rested || here) { if (!p.done && p.page > (here?.page || 0)) rd.wayBack(p); return; }   // (at its first page after a rest, it stays there: that place is the way back)
  clearTimeout(rd.posT); rd.leave(); rd.scrollToPage(p.page, p.y, false); rd.still();
});
function pushState() {
  if (stateUpload) return stateUpload;
  const ids = [...stateDirty]; if (!ids.length || !navigator.onLine) return;
  const files = {}; for (const id of ids) files[id] = S.state.files[id];
  const revision = stateRevision, held = { ...S.state.files };
  stateUpload = Promise.resolve().then(() => api.putState(files)).then(st => {
    // A response acknowledges only the exact snapshot sent, even when two
    // page changes happened inside one clock tick.
    for (const id of ids) {
      if (S.state.files[id] === files[id] && st?.files?.[id]?.at >= files[id].at) stateDirty.delete(id);
    }
    mergeState(st, held);
    return keepPositions();
  }).catch(() => { /* still pending here */ })
    .finally(() => {
      stateUpload = null;
      if (stateDirty.size) { clearTimeout(stateT); stateT = setTimeout(pushState, revision !== stateRevision ? 120 : AGAIN); }
    });
  return stateUpload;
}
function saveBeforeSleep() {
  const rd = S.reader;
  if (!rd || rd.dead || !rd.N) return;
  clearTimeout(rd.posT);   // (saved here: a save still waiting would run on waking, with the time of waking)
  if (rd.looking) return;
  savePosition(S.readerId, rd.place(), rd.N, true, rd.movedAt);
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
    if (texted.has(f.id) && !f.ocr) continue;
    const have = await store.get('texts', f.id).catch(() => null);
    if (have && (!f.ocr || have.ocr === f.ocr)) continue;
    await fgWait();
    try { await textOf(f); } catch (e) { if (api.isOffline(e)) break; }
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
    // (a paper opened meanwhile, a search: this one gives way, and is fetched at the end)
    try { await getBytes(f, () => Date.now() >= shared.fgUntil); if (!S.cached.has(f.id)) break; budget -= f.size; renderBg(); } catch (e) { if (e.code === 'left') todo.push(f); else if (api.isOffline(e)) break; }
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

export { AGAIN, REST, stateDirty, restorePositions, savePosition, rested, mergeState, goOn, pushState, prefetch, keepMode };

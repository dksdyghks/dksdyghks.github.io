// 책장 (app.js's part): the choices kept across devices — the marks' names, 조문 지켜보기, 내 책장이 많이 인용한 결정
import * as api from './api.js';
import * as store from './store.js';
import { cases, laws, bills, precq, $, esc, S, I, liveFiles, folderById, texted } from './app.js';
import { renderBg, paint, render } from './app-draw.js';
import { kciMerge } from './app-kci.js';
import { FV, favMerge, favPush } from './app-favs.js';
import { lhRow, shortLaw } from './app-law-screens.js';
import { toast } from './app-ui.js';
/* ---------- choices kept across devices: the marks' names (A18), the articles watched (A19) ----------
   Kept here at once (kv 'uiPrefs') and sent with the server's prefs as { ui: { key: { at, v } } } — the newest word for each
   key wins on every device. A server that does not keep ui yet answers without it: the choice stays on this device and is
   sent again later (never in a loop: once a start, and when a choice changes). */
const UI = { v: {}, at: {}, q: {}, t: 0, on: new Map() };
async function uiLoad() {
  const k = await store.get('kv', 'uiPrefs').catch(() => null);
  if (k && typeof k === 'object') { UI.v = k.v || {}; UI.at = k.at || {}; UI.q = k.q || {}; }
}
const uiSave = () => store.put('kv', 'uiPrefs', { v: UI.v, at: UI.at, q: UI.q }).catch(() => {});
const uiGet = (k, d) => (UI.v[k] !== undefined ? UI.v[k] : d);
function uiSet(k, v, quiet) {
  UI.v[k] = v; UI.at[k] = Date.now(); UI.q[k] = 1; uiSave();
  clearTimeout(UI.t); UI.t = setTimeout(uiPush, 900);
  if (!quiet) for (const fn of UI.on.get(k) || []) { try { fn(v); } catch (e) { /* its own */ } }
}
const uiWhen = (k, fn) => { UI.on.set(k, [...(UI.on.get(k) || []), fn]); };
function uiMerge(ui) {
  if (!ui || typeof ui !== 'object') return;
  const changed = [];
  for (const [k, x] of Object.entries(ui)) {
    if (!x || !Number.isFinite(x.at) || (UI.at[k] && x.at <= UI.at[k])) continue;
    UI.v[k] = x.v; UI.at[k] = x.at; delete UI.q[k]; changed.push(k);
  }
  if (!changed.length) return;
  uiSave();
  for (const k of changed) for (const fn of UI.on.get(k) || []) { try { fn(UI.v[k]); } catch (e) { /* its own */ } }
}
async function uiPush() {
  const ks = Object.keys(UI.q);
  if (!ks.length || !navigator.onLine || !api.base() || !api.hasToken()) return;
  const ui = {}; for (const k of ks) ui[k] = { at: UI.at[k], v: UI.v[k] };
  try {
    const r = await fetch(api.base() + '/api/prefs', { method: 'PUT', cache: 'no-store', headers: { 'content-type': 'application/json', ...api.authHeader() }, body: JSON.stringify({ hidden: {}, ui }), ...(typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(20000) } : {}) });
    if (!r.ok) return;
    const d = await r.json().catch(() => null);
    if (d && d.ui && typeof d.ui === 'object') {   // (kept there: what was sent is sent no more)
      for (const k of ks) if (d.ui[k] && d.ui[k].at >= UI.at[k]) delete UI.q[k];
      uiSave(); uiMerge(d.ui);
    }
  } catch (e) { /* sent with the next change, or the next start */ }
}
async function uiPull() {
  if (!navigator.onLine || !api.hasToken()) return;
  try { const r = await api.getPrefs(); if (r && r.ui) uiMerge(r.ui); if (r && r.hidden) kciMerge(r.hidden); if (r && r.fav) favMerge(r.fav); } catch (e) { /* this device's word stands */ }
  if (Object.keys(UI.q).length) uiPush();
  if (Object.keys(FV.q).length) favPush();
}

/* ---------- the marks' names (★ 인용 후보 · ★★ 중요 · ★★★ 핵심 · △ 보류 · ✕ 안 씀), the owner's own words, set in 설정 ---------- */
const MARKS = [[1, '★'], [2, '★★'], [3, '★★★'], [-3, '✓'], [-2, '△'], [-1, '✕']];
const MARK_DEF = { 1: '인용 후보', 2: '중요', 3: '핵심', '-3': '끝남', '-2': '보류', '-1': '안 씀' };   // ✓: done with (a talk given), set by hand
const markName = (g) => { const v = (uiGet('markNames', {}) || {})[g]; return (typeof v === 'string' && v.trim()) ? v.trim().slice(0, 12) : MARK_DEF[g]; };
// 책장 by mark: 전체 · ★ (any star) · △ · ✕ — the shelf's papers with that mark, from this folder down, as one list (kept per device)
const MF = 'shelf.markFilter';
const MFS = { star: { glyph: '★', test: (f) => f.stars > 0, name: () => `${markName(1)} 이상` }, ok: { glyph: '✓', test: (f) => f.stars === -3, name: () => markName(-3) }, tri: { glyph: '△', test: (f) => f.stars === -2, name: () => markName(-2) }, x: { glyph: '✕', test: (f) => f.stars === -1, name: () => markName(-1) } };
let markFilter = (() => { try { const v = localStorage.getItem(MF) || ''; return MFS[v] ? v : ''; } catch (e) { return ''; } })();
const anyMarked = () => liveFiles().some((f) => f.stars);
const mfOn = () => (markFilter && S.view.kind === 'home' && !S.q && anyMarked() ? MFS[markFilter] : null);
function setMarkFilter(v) {
  markFilter = MFS[v] ? v : '';
  try { if (markFilter) localStorage.setItem(MF, markFilter); else localStorage.removeItem(MF); } catch (e) { /* this time only */ }
  S.select = null; render();
  const c = $('.content'); if (c) c.scrollTop = 0;
}
const inSubtree = (fid, root) => { if (!root) return true; let f = folderById(fid), g = 0; while (f && g++ < 60) { if (f.id === root) return true; f = folderById(f.parent); } return false; };
function mfHtml() {
  const on = markFilter, live = liveFiles();
  const counts = new Map(Object.entries(MFS).map(([k, m]) => [k, live.filter(m.test).length]));
  const n = (k) => counts.get(k);
  return `<div class="pp-sort mk-f" role="group" aria-label="표지로 거르기" style="margin:-1px 0 -1px auto"><button type="button" data-mf="" class="${on ? '' : 'on'}" aria-pressed="${on ? 'false' : 'true'}">전체</button>${Object.entries(MFS).map(([k, m]) => (n(k) ? `<button type="button" data-mf="${k}" class="${on === k ? 'on' : ''}" aria-pressed="${on === k ? 'true' : 'false'}" title="${esc(m.name())} · ${n(k)}편">${m.glyph}<small style="margin-left:3px;font-weight:500">${n(k)}</small></button>` : '')).join('')}</div>`;
}

uiWhen('markNames', () => { if ($('.app') && !S.reader) renderBg(); });

/* ---------- 조문 지켜보기 (A19) ----------
   An article watched (its card's 지켜보기): how many 헌재 decisions, court judgments and pending bills it had when last seen,
   and how many now — counted again once a day while the app stands idle and no paper is open (three asks an article at most:
   cases.byLawAll, precq.citingAll, the bills), never while one is read. 법령's first screen says what is new ('새 결정 1 ·
   새 법안 2'); opening the article takes it as seen. Kept with the server like the marks' names (ui 'watch'). */
const WATCH_MAX = 30, WATCH_DAY = 20 * 3600e3;
const watchKey = (a) => `${laws.lawId ? laws.lawId(a.law) : String(a.law).replace(/\s+/g, '')}|${a.art}|${a.sub || 0}|${a.para || 0}`;
const watchList = () => { const l = uiGet('watch', []); return Array.isArray(l) ? l.filter((w) => w && w.k && w.law && typeof w.art === 'number') : []; };
const watchOf = (a) => watchList().find((w) => w.k === watchKey(a)) || null;
const watchLabel = (a) => `${shortLaw(a.law)} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
const watchNews = (w) => {
  const d = (k) => (w.now && w.seen && Number.isFinite(w.now[k]) && Number.isFinite(w.seen[k]) ? Math.max(0, w.now[k] - w.seen[k]) : 0);
  return [['hj', '새 결정'], ['ct', '새 판결'], ['bl', '새 법안']].map(([k, t]) => (d(k) ? `${t} ${d(k)}` : '')).filter(Boolean).join(' · ');
};
function watchSave(list) { uiSet('watch', list.slice(0, WATCH_MAX)); }
// how many there are now (asked as 판례 and the article's page ask them: kept answers, no second ask on the same day)
async function watchCounts(a) {
  const own = !!laws.LAWS[a.law], ref = `${a.law} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
  const name = laws.oldLaw(a.law) ? a.law : a.law === '헌법' ? '헌법' : await laws.lawOf(a.law).then((x) => (x && x.name) || a.law, () => a.law);
  const tot = (p) => p.then((r) => (r && Number.isFinite(r.total) ? r.total : null), () => null);
  const [hj, ct, bl] = await Promise.all([
    tot(own ? cases.byHolding(ref, 1) : typeof cases.byLawAll === 'function' ? cases.byLawAll(name, a.art, a.para, 1) : cases.byLaw(name, a.art, a.para, 1)),
    tot(typeof precq.citingAll === 'function' ? precq.citingAll(name, a.art, a.sub, 1) : precq.citing(name, a.art, a.sub, 1)),
    bills.byAssembly(name) ? bills.pending(name).then((d) => (d ? bills.touching(d, a.art, a.sub).length : null), () => null) : Promise.resolve(null),
  ]);
  return { hj, ct, bl };
}
const keepNum = (x, y) => (Number.isFinite(x) ? x : y);
async function watchToggle(a, btn) {
  const k = watchKey(a), list = watchList(), was = list.find((w) => w.k === k);
  if (was) {
    watchSave(list.filter((w) => w.k !== k)); watchBtn(btn, false);
    toast('지켜보기를 그만두었습니다', 5000, { label: '되돌리기', fn: () => { watchSave([was, ...watchList().filter((w) => w.k !== k)]); watchBtn(btn, true); paintWatch(); } });
    paintWatch(); return;
  }
  const w = { k, law: a.law, art: a.art, sub: a.sub || 0, para: a.para || 0, label: watchLabel(a), seen: null, now: null, chk: 0, at: Date.now() };
  watchSave([w, ...list]); watchBtn(btn, true); paintWatch();
  toast('이 조문을 지켜봅니다 · 새 결정·판결·법안이 나오면 법령 첫 화면에 표시합니다', 4200);
  const c = await watchCounts(a).catch(() => null);
  if (c) watchSeen(a, c);
}
function watchSeen(a, c) {   // opened (or just watched): what there is now is what was seen
  const k = watchKey(a), list = watchList(), w = list.find((x) => x.k === k); if (!w) return;
  const now = { hj: keepNum(c && c.hj, w.now && w.now.hj), ct: keepNum(c && c.ct, w.now && w.now.ct), bl: keepNum(c && c.bl, w.now && w.now.bl) };
  if (JSON.stringify(now) === JSON.stringify(w.now) && JSON.stringify(now) === JSON.stringify(w.seen)) return;
  watchSave(list.map((x) => (x.k === k ? { ...x, now, seen: { ...now }, chk: Date.now() } : x)));
  paintWatch();
}
const watchBtn = (b, on) => { if (!b) return; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); b.innerHTML = `${on ? I.eye : I.bell}<span>${on ? '지켜보는 중' : '지켜보기'}</span>`; };
// once a day, idle, no paper open: each watched article counted again (one at a time, a pause between)
let watchBusy = false;
async function watchCheck() {
  if (!laws || watchBusy || S.reader || S.readerId || document.hidden || !navigator.onLine) return;   // (!laws: still locked, the app's modules not in yet)
  const due = watchList().filter((w) => Date.now() - (w.chk || 0) > WATCH_DAY);
  if (!due.length) return;
  watchBusy = true;
  try {
    for (const w of due.slice(0, 6)) {
      if (S.reader || S.readerId || document.hidden) break;   // (a paper opened meanwhile: the rest wait for the next idle time)
      const c = await watchCounts(w).catch(() => null);
      if (!c) continue;
      const list = watchList(), x = list.find((y) => y.k === w.k); if (!x) continue;
      const now = { hj: keepNum(c.hj, x.now && x.now.hj), ct: keepNum(c.ct, x.now && x.now.ct), bl: keepNum(c.bl, x.now && x.now.bl) };
      watchSave(list.map((y) => (y.k === w.k ? { ...y, now, seen: y.seen || { ...now }, chk: Date.now() } : y)));
      paintWatch();
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  } finally { watchBusy = false; }
}
function watchSoon(ms) { clearTimeout(watchSoon.t); watchSoon.t = setTimeout(() => { const go = () => watchCheck(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }, ms); }
setInterval(() => watchSoon(1000), 60 * 60e3);
uiWhen('watch', () => paintWatch());
// 법령's first screen: the articles watched, what is new on each (only this line is drawn again when the counts change)
function watchRowHtml() {
  const list = watchList();
  if (!list.length) return '';
  const chip = (w) => { const news = watchNews(w); return `<button type="button" data-lq="${esc(`${w.law} ${laws.artLabel(w)}${w.para ? ` 제${w.para}항` : ''}`)}"${news ? ' class="lw-new"' : ''}><span>${esc(w.label || watchLabel(w))}</span>${news ? `<small><b>${esc(news)}</b></small>` : '<small>새 소식 없음</small>'}</button>`; };
  return `<h2 class="sec-h">지켜보는 조문</h2><div class="lh"><div class="lh-row"><span class="lh-k">${list.length}개</span><div class="lh-v">${list.map(chip).join('')}</div></div></div>`;
}
function paintWatch() { for (const at of document.querySelectorAll('.lw-watch')) paint(at, watchRowHtml()); }

/* ---------- 내 책장이 많이 인용한 결정 (A21) ----------
   Once a day, in idle moments, the page texts kept on this device are read for 헌재 case numbers (cases.scanCases, as the
   reader links them) and each counted once a paper: the eight cited by the most papers, kept (kv 'citedTop'), are a row on
   판례's first screen. Nothing is drawn while it reads; a list that is new when 판례's first screen is up waits for its next
   drawing (the screen is not pushed down under the reader). */
let citedTop = null, citedBusy = false;
async function citedLoad() { if (!citedTop) citedTop = (await store.get('kv', 'citedTop').catch(() => null)) || { at: 0, list: [] }; return citedTop; }
async function citedScan() {
  await citedLoad();
  if (citedBusy || Date.now() - (citedTop.at || 0) < 864e5 || S.reader || document.hidden) return;
  citedBusy = true;
  try {
    const n = new Map();
    const files = liveFiles().filter((f) => f.text && texted.has(f.id));
    if (files.length < 3) return;
    for (const f of files) {
      if (S.reader) return;   // (a paper opened: the rest another time)
      await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 800 }) : setTimeout(ok, 30)));
      const t = await store.get('texts', f.id).catch(() => null);
      if (!t || !t.pages) continue;
      const nos = new Set();
      for (const pg of t.pages) { if (!pg || !/\d헌[가-힣]/.test(pg)) continue; for (const c of cases.scanCases(pg)) nos.add(c.no); }
      for (const no of nos) n.set(no, (n.get(no) || 0) + 1);
    }
    const list = [...n.entries()].filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0])).slice(0, 8).map(([no, k]) => ({ no, n: k }));
    // (a device still fetching the texts: what it has is shown, and read again at the next start until nearly all are here)
    const all = liveFiles().filter((f) => f.text).length;
    citedTop = { at: files.length >= all * 0.8 ? Date.now() : 0, list, of: files.length };
    store.put('kv', 'citedTop', citedTop).catch(() => {});
  } finally { citedBusy = false; }
}
function citedRowHtml() {
  const l = citedTop && citedTop.list;
  if (!l || !l.length) return '';
  return lhRow('내 책장이 많이 인용한 결정', l.map((x) => `<button type="button" data-case-open="${esc(x.no)}"><span>${esc(x.no)}</span><small>${x.n}편</small></button>`).join(''));
}

export { UI, uiLoad, uiGet, uiSet, uiMerge, uiPull, MARKS, MARK_DEF, markName, MFS, markFilter, anyMarked, mfOn, setMarkFilter, inSubtree, mfHtml, WATCH_DAY, watchList, watchOf, watchCounts, watchToggle, watchSeen, watchBtn, watchSoon, watchRowHtml, citedLoad, citedScan, citedRowHtml };

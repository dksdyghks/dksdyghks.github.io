// 책장 (app.js's part): the choices kept across devices — the marks' names, 조문 지켜보기, 내 책장이 많이 인용한 결정
import * as api from './api.js';
import * as store from './store.js';
import { laws, bills, precq, hjq, kciq, ccnews, $, esc, S, I, liveFiles, folderById } from './app.js';
import { renderBg, paint, render } from './app-draw.js';
import { KH, kciFav, kciHidden, kciMerge, kciNew } from './app-kci.js';
import { newOn } from './fresh.js';
import { FV, favMerge, favPush } from './app-favs.js';
import { wipFile, wipJoin } from './app-wip.js';
import { colorJoin } from './app-folders.js';
import { orderJoin } from './memos.js';
import { shelfTitles } from './app-paper-sheet.js';
import { shortLaw } from './app-law-screens.js';
import { caseLine } from './app-law-favs.js';
import { recRow } from './app-recs.js';
import { toast } from './app-ui.js';
/* ---------- choices kept across devices: the marks' names (A18), the articles watched (A19) ----------
   Kept here at once (kv 'uiPrefs') and sent with the server's prefs as { ui: { key: { at, v } } } — the newest word for each
   key wins on every device. A server that does not keep ui yet answers without it: the choice stays on this device and is
   sent again later (never in a loop: once a start, and when a choice changes). A key whose value is many words of their own
   (연구 중: app-wip.js, the folders' colours and pictures: app-folders.js, the articles watched, the order of the memos: memos.js) says how two values join (UI_JOIN): the server keeps a value whole, so its own is taken in before one is sent. */
const UI = { v: {}, at: {}, q: {}, t: 0, on: new Map() };
const UI_JOIN = { wip: (a, b) => wipJoin(a, b), folderColor: (a, b) => colorJoin(a, b), folderGlyph: (a, b) => colorJoin(a, b), watch: (a, b) => watchJoin(a, b), memoOrder: (a, b) => orderJoin(a, b) };
async function uiLoad() {
  const k = await store.get('kv', 'uiPrefs').catch(() => null);
  if (k && typeof k === 'object') { UI.v = k.v || {}; UI.at = k.at || {}; UI.q = k.q || {}; }
}
const uiSave = () => store.put('kv', 'uiPrefs', { v: UI.v, at: UI.at, q: UI.q }).catch(() => {});
const uiGet = (k, d) => (UI.v[k] !== undefined ? UI.v[k] : d);
function uiSet(k, v, quiet) {
  UI.v[k] = v; UI.at[k] = Date.now(); UI.q[k] = 1; uiSave();
  clearTimeout(UI.t); UI.t = setTimeout(() => uiPush(true), 900);
  if (!quiet) for (const fn of UI.on.get(k) || []) { try { fn(v); } catch (e) { /* its own */ } }
}
const uiWhen = (k, fn) => { UI.on.set(k, [...(UI.on.get(k) || []), fn]); };
function uiMerge(ui) {
  if (!ui || typeof ui !== 'object') return;
  const changed = [];
  for (const [k, x] of Object.entries(ui)) {
    if (!x || !Number.isFinite(x.at)) continue;
    const join = UI.v[k] !== undefined && UI_JOIN[k];
    if (join) {
      const v = join(UI.v[k], x.v), had = JSON.stringify(UI.v[k]), now = JSON.stringify(v);
      if (now === JSON.stringify(x.v)) { UI.at[k] = x.at; delete UI.q[k]; }
      else { UI.at[k] = Math.max(Date.now(), x.at + 1, UI.at[k] || 0); UI.q[k] = 1; }   // (this device has a word the server has not: sent on)
      if (now !== had) { UI.v[k] = v; changed.push(k); }
      continue;
    }
    if (UI.at[k] && x.at <= UI.at[k]) continue;
    UI.v[k] = x.v; UI.at[k] = x.at; delete UI.q[k]; changed.push(k);
  }
  uiSave();
  for (const k of changed) for (const fn of UI.on.get(k) || []) { try { fn(UI.v[k]); } catch (e) { /* its own */ } }
}
export async function uiPush(said) {
  if (!Object.keys(UI.q).length || !navigator.onLine || !api.base() || !api.hasToken()) return;
  const joined = Object.keys(UI.q).some((k) => UI_JOIN[k]);
  if (joined) try { uiMerge((await api.getPrefs()).ui); } catch (e) { return; }
  const ks = Object.keys(UI.q);
  if (!ks.length) return;
  const ui = {}; for (const k of ks) ui[k] = { at: UI.at[k], v: UI.v[k] };
  try {
    const r = await api.ask('/prefs', 20000, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hidden: {}, ui }) });
    if (!r.ok) return;
    const d = await r.json().catch(() => null);
    if (d && d.ui && typeof d.ui === 'object') {   // (kept there: what was sent is sent no more)
      for (const k of ks) if (d.ui[k] && d.ui[k].at >= UI.at[k]) delete UI.q[k];
      uiSave(); uiMerge(d.ui);
      if (said && joined) setTimeout(uiPull, 5000);   // (another device may have sent its own at the same moment: looked at once more)
    }
  } catch (e) { /* sent with the next change, or the next start */ }
}
async function uiPull() {
  if (!navigator.onLine || !api.hasToken()) return;
  UI.pulled = Date.now();
  try { const r = await api.getPrefs(); if (r && r.ui) uiMerge(r.ui); if (r && r.hidden) kciMerge(r.hidden); if (r && r.fav) favMerge(r.fav); } catch (e) { /* this device's word stands */ }
  if (Object.keys(UI.q).length) uiPush();
  if (Object.keys(FV.q).length) favPush();
}

/* ---------- the marks' names: the owner's own words, set in 설정; a mark without one is called by its own sign ---------- */
const MARKS = [[1, '★'], [2, '★★'], [3, '★★★'], [-3, '✓'], [-2, '△'], [-1, '✕']];
const ownName = (g) => { const v = (uiGet('markNames', {}) || {})[g]; return typeof v === 'string' ? v.trim().slice(0, 12) : ''; };
const marksNamed = () => MARKS.some(([g]) => ownName(g));   // (the names stand under the marks once there is one)
const markName = (g) => ownName(g) || MARKS.find(([k]) => k === Number(g))[1];
// 책장 by mark: 전체 · ★ (any star) · △ · ✕ · 연구 중 — the shelf's papers with that mark, from this folder down, as one list (kept per device)
const MF = 'shelf.markFilter';
const MFS = { star: { glyph: '★', test: (f) => f.stars > 0, name: () => `${markName(1)} 이상` }, ok: { glyph: '✓', test: (f) => f.stars === -3, name: () => markName(-3) }, tri: { glyph: '△', test: (f) => f.stars === -2, name: () => markName(-2) }, x: { glyph: '✕', test: (f) => f.stars === -1, name: () => markName(-1) }, wip: { glyph: '', test: (f) => wipFile(f), name: () => '연구 중' } };
let markFilter = (() => { try { const v = localStorage.getItem(MF) || ''; return MFS[v] ? v : ''; } catch (e) { return ''; } })();
const mfLabel = (m) => (m.name().startsWith(m.glyph) ? m.name() : `${m.glyph} ${m.name()}`);
const anyMarked = () => liveFiles().some((f) => f.stars || wipFile(f));
const mfOn = () => (markFilter && S.view.kind === 'home' && !S.q && anyMarked() ? MFS[markFilter] : null);
function setMarkFilter(v) {
  markFilter = MFS[v] ? v : '';
  try { if (markFilter) localStorage.setItem(MF, markFilter); else localStorage.removeItem(MF); } catch (e) { /* this time only */ }
  S.select = null; render();
  const c = $('.content'); if (c) c.scrollTop = 0;
}
const inSubtree = (fid, root) => { if (!root) return true; let f = folderById(fid), g = 0; while (f && g++ < 60) { if (f.id === root) return true; f = folderById(f.parent); } return false; };
// the marks this folder's papers have (its folders' too, as the filtered list shows them), each with how many; the one filtered by stays
function mfHere() {
  const live = liveFiles().filter((f) => inSubtree(f.folder, S.view.folder));
  return Object.entries(MFS).map(([k, m]) => [k, m, live.filter(m.test).length]).filter(([k, , n]) => n || k === markFilter);
}
function mfHtml() {
  const on = markFilter, here = mfHere();
  if (!here.length) return '';
  return `<div class="pp-sort mk-f" role="group" aria-label="표지로 거르기" style="margin:-1px 0 -1px auto"><button type="button" data-mf="" class="${on ? '' : 'on'}" aria-pressed="${on ? 'false' : 'true'}">전체</button>${here.map(([k, m, n]) => `<button type="button" data-mf="${k}" class="${on === k ? 'on' : ''}" aria-pressed="${on === k ? 'true' : 'false'}" title="${esc(m.name())} · ${n}개">${m.glyph || esc(m.name())}<small style="margin-left:3px;font-weight:500">${n}</small></button>`).join('')}</div>`;
}

for (const k of ['markNames', 'wip', 'folderColor', 'folderGlyph', 'folderView']) uiWhen(k, () => { if ($('.app') && !S.reader) renderBg(); });

/* ---------- 조문 지켜보기 (A19) ----------
   An article watched (its card's 지켜보기): how many 헌재 decisions, court judgments and pending bills it had when last seen,
   and how many now — counted again once a day while the app stands idle and no paper is open (three asks an article at most:
   cases.byLawAll, precq.citingAll, the bills), never while one is read. 법령's first screen says what is new ('새 결정 1 ·
   새 법안 2'); opening the article takes it as seen. Kept with the server like the marks' names (ui 'watch'). 전체's first
   screen lists what is new itself (freshInto): what fresh.js has on them of these three months that is not among had — the ones
   there were when the article was first watched, and those opened from the list. */
const WATCH_MAX = 30, WATCH_DAY = 20 * 3600e3, NEW_SHOW = 3;
// (how cases are counted: 2, a decision of joined cases once, and those on what the article was before a 전부개정 with it)
const WATCH_V = 3;
const watchKey = (a) => `${laws.lawId ? laws.lawId(a.law) : String(a.law).replace(/\s+/g, '')}|${a.art}|${a.sub || 0}|${a.para || 0}`;
const watchList = () => { const l = uiGet('watch', []); return Array.isArray(l) ? l.filter((w) => w && w.k && w.law && typeof w.art === 'number') : []; };
const watchOf = (a) => watchList().find((w) => w.k === watchKey(a)) || null;
const watchLabel = (a) => `${shortLaw(a.law)} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
const watchNews = (w) => {
  const d = (k) => (w.now && w.seen && Number.isFinite(w.now[k]) && Number.isFinite(w.seen[k]) ? Math.max(0, w.now[k] - w.seen[k]) : 0);
  return [['hj', '새 결정'], ['ct', '새 판결'], ['bl', '새 법안']].map(([k, t]) => (d(k) ? `${t} ${d(k)}` : '')).filter(Boolean).join(' · ');
};
// what was had of an article's new material, a word each ('261218c2026다1': its day and id), the newest first — as many as the server
// has room for (32 KB for all of them); what is older than all of a full list was had too. Until every source was once reached
// (no had, or open) so was all that is no newer than the watching
const HAD_MAX = 24, dayWord = (day) => day.slice(2).replace(/-/g, ''), hadWord = (n) => dayWord(n.day) + n.id;
const hadJoin = (...l) => [...new Set(l.flatMap((x) => x || []))].sort().reverse().slice(0, HAD_MAX);
const hadWhole = (w) => !!w.had && !w.open;
const hadIt = (w, n) => (w.had || []).some((x) => x.slice(6) === n.id) || ((w.had || []).length >= HAD_MAX && dayWord(n.day) < w.had[HAD_MAX - 1].slice(0, 6))
  || (!hadWhole(w) && n.day <= new Date((w.at || 0) + 9 * 3600e3).toISOString().slice(0, 10));
// two devices' lists, article by article: the newer word (at: when it was watched, or let go — kept as { k, at } alone), then the
// newer count, with what either has had; the last watched first, those let go after them
function watchJoin(a, b) {
  const of = new Map(), at = (w) => w.at || 0;
  for (const w of [a, b].flatMap((l) => (Array.isArray(l) ? l : [])).filter(Boolean)) {
    const h = of.get(w.k), same = h && at(w) === at(h), had = same && (w.had || h.had) ? { had: hadJoin(w.had, h.had), open: hadWhole(w) || hadWhole(h) ? undefined : 1 } : {};
    of.set(w.k, { ...(!h || at(w) > at(h) || (same && (w.chk || 0) >= (h.chk || 0)) ? w : h), ...had });
  }
  const all = [...of.values()].sort((p, q) => at(q) - at(p) || (p.k < q.k ? -1 : 1));
  return [true, false].flatMap((on) => all.filter((w) => !!w.law === on).slice(0, WATCH_MAX));
}
const watchSave = (w) => uiSet('watch', watchJoin(uiGet('watch', []), [w]));
const watchSay = (w) => watchSave({ ...w, at: Math.max(Date.now(), ...watchJoin(uiGet('watch', [])).map((x) => (x.at || 0) + 1)) });   // (watched, or let go: always the last word, two in one moment too)
// how many there are now (asked as 판례 and the article's page ask them: kept answers, no second ask on the same day)
async function watchCounts(a) {
  const name = laws.oldLaw(a.law) ? a.law : a.law === '헌법' ? '헌법' : await laws.lawOf(a.law).then((x) => (x && x.name) || a.law, () => a.law);
  const tot = (p) => p.then((r) => (r && (!r.miss || r.miss === 'soon') && Number.isFinite(r.total) ? r.total : null), () => null);   // (a part not reached: not counted this time)
  const [hj, ct, bl] = await Promise.all([
    tot(hjq.byArticle({ law: name, art: a.art, sub: a.sub, para: a.para })),
    tot(typeof precq.citingAll === 'function' ? precq.citingAll(name, a.art, a.sub, 1) : precq.citing(name, a.art, a.sub, 1)),
    bills.byAssembly(name) ? bills.pending(name).then((d) => (d && !d.stale && !d.missing ? bills.touching(d, a.art, a.sub).length : null), () => null) : Promise.resolve(null),
  ]);
  return { hj, ct, bl };
}
// (one not answered stays as it was; no cases where there were some is a blank answer)
const watchNow = (c, w) => Object.fromEntries(['hj', 'ct', 'bl'].map((k) => { const x = c && c[k], was = w.now ? w.now[k] : undefined; return [k, Number.isFinite(x) && (x || k === 'bl' || !was) ? x : was]; }));
// what was seen, in today's way of counting: the news already shown stays, what the new way alone adds is no news — nor is a
// count had for the first time (its source did not answer when the article was first watched). Fewer than were seen: the next is news
function watchBase(w, now) {
  const ok = Number.isFinite, s = w.seen || {}, old = w.v === WATCH_V ? {} : w.now || {};
  return Object.fromEntries(Object.keys(now).map((k) => [k, !ok(s[k]) || s[k] > now[k] ? now[k] : k !== 'bl' && ok(old[k]) && ok(now[k]) ? now[k] - Math.max(0, old[k] - s[k]) : s[k]]));
}
const watchV = (c, w) => (c && Number.isFinite(c.hj) && Number.isFinite(c.ct) ? WATCH_V : w.v);   // (one not answered: its count is still the old one)
async function watchToggle(a, btn) {
  const k = watchKey(a), was = watchOf(a);
  if (was) {
    watchSay({ k }); watchBtn(btn, false);
    toast('지켜보기를 그만두었습니다', 5000, { label: '되돌리기', fn: () => { watchSay(was); watchBtn(btn, true); paintWatch(); } });
    paintWatch(); return;
  }
  const w = { k, law: a.law, art: a.art, sub: a.sub || 0, para: a.para || 0, label: watchLabel(a), seen: null, now: null, v: WATCH_V, chk: 0 };
  watchSay(w); watchBtn(btn, true); paintWatch();
  toast('이 조문을 지켜봅니다');
  freshGather();   // (what is there already is had)
  const c = await watchCounts(a).catch(() => null);
  if (c) watchSeen(a, c);
}
function watchSeen(a, c) {   // opened (or just watched): what there is now is what was seen
  const w = watchOf(a); if (!w) return;
  const now = watchNow(c, w);
  if (JSON.stringify(now) === JSON.stringify(w.now) && JSON.stringify(now) === JSON.stringify(w.seen) && watchV(c, w) === w.v) return;
  watchSave({ ...w, now, seen: { ...now }, v: watchV(c, w), chk: Math.max(Date.now(), (w.chk || 0) + 1) });   // (after what it was counted from, though another device's clock be ahead)
  paintWatch();
}
const watchBtn = (b, on) => { if (!b) return; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); b.innerHTML = `${on ? I.eye : I.bell}<span>${on ? '지켜보는 중' : '지켜보기'}</span>`; };
// once a day, idle, no paper open: each watched article counted again (one at a time, a pause between)
let watchBusy = false;
async function watchCheck() {
  if (!laws || watchBusy || S.reader || S.readerId || document.hidden || !navigator.onLine) return;   // (!laws: still locked, the app's modules not in yet)
  freshGather();   // (at hand by the time the search is opened)
  const due = watchList().filter((w) => Date.now() - (w.chk || 0) > WATCH_DAY);
  if (!due.length) return;
  watchBusy = true;
  try {
    for (const w of due.slice(0, 6)) {
      if (S.reader || S.readerId || document.hidden) break;   // (a paper opened meanwhile: the rest wait for the next idle time)
      const c = await watchCounts(w).catch(() => null);
      if (!c) continue;
      const x = watchList().find((y) => y.k === w.k); if (!x) continue;
      const now = watchNow(c, x);
      watchSave({ ...x, now, seen: watchBase(x, now), v: watchV(c, x), chk: Date.now() });
      paintWatch();
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  } finally { watchBusy = false; }
}
function watchSoon(ms) { clearTimeout(watchSoon.t); watchSoon.t = setTimeout(() => { const go = () => watchCheck(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }, ms); }
setInterval(() => watchSoon(1000), 60 * 60e3);
uiWhen('watch', () => { paintWatch(); if ($('.lw-fresh')) freshGather(); });   // (one watched on another device, the first screen open here)
// 법령's first screen and 전체's: the articles watched, what is new on each (only this line is drawn again when the counts change);
// n: how much is listed under it
function watchRowHtml(n = 0) {
  const list = watchList();
  if (!list.length) return '';
  const word = (w) => { const news = watchNews(w); return `<button type="button" data-lq="${esc(`${w.law} ${laws.artLabel(w)}${w.para ? ` 제${w.para}항` : ''}`)}">${esc(w.label || watchLabel(w))}${news ? ` <b>${esc(news)}</b>` : ''}</button>`; };
  return `<div class="hm-h"><h2 class="sec-h">지켜보는 조문</h2><div class="lw-v">${list.map(word).join('')}</div>${n ? `<span class="sec-n">새 자료 ${n}건</span>` : ''}</div>`;
}
// what is new on them, one on two of them once: gathered while the app stands idle and when the search is opened, kept on this
// device and drawn from there at once ({ …a row of newOn's, on: [the articles' k] })
let freshRows = null, freshP = null;
const freshSince = () => new Date(Date.now() - precq.NEW_DAYS * 864e5).toISOString().slice(0, 10);
const freshKept = async () => { const kept = freshRows ? null : await store.get('kv', 'freshRows').catch(() => null); return (freshRows ||= Array.isArray(kept) ? kept : []); };
const freshGather = () => (freshP ||= gatherFresh().catch(() => {}).finally(() => { freshP = null; }));
// what of them is still to be opened, newest first
function freshList() {
  const of = new Map(watchList().map((w) => [w.k, w])), since = freshSince();
  return (freshRows || []).map((n) => ({ ...n, on: n.on.filter((k) => of.has(k) && !hadIt(of.get(k), n)) }))
    .filter((n) => n.on.length && n.day >= since && !(n.kind === 'paper' && kciHidden(n.x.id))).sort((a, b) => b.day.localeCompare(a.day));
}
async function gatherFresh() {
  if (!watchList().length) return;
  const [, drop] = await Promise.all([freshKept(), kciq.dropped().catch(() => ({}))]);
  for (const wait of [false, true]) {   // (what is at hand first: the papers do not wait for the courts)
    const rows = new Map(freshRows.map((n) => [n.id, n]));
    for (const a of watchList()) {
      const { list, whole } = await newOn(a, kciNew, wait), w = watchList().find((x) => x.k === a.k); if (!w) continue;
      if (whole && !hadWhole(w)) watchSave({ ...w, had: hadJoin(w.had, list.filter((n) => hadIt(w, n)).map(hadWord)), open: undefined });
      for (const n of list) if (!hadIt(w, n) && !drop[n.x.id]) { const h = rows.get(n.id); rows.set(n.id, { ...n, on: [...new Set([...(h ? h.on : []), w.k])] }); }
    }
    freshRows = [...rows.values()]; freshRows = freshList();
    store.put('kv', 'freshRows', freshRows).catch(() => {});
    paintWatch();
  }
}
function freshShow(at) {
  const list = freshList(), shelf = list.length && shelfTitles(), of = new Map(watchList().map((w) => [w.k, w.label || watchLabel(w)]));
  const html = { paper: (x) => recRow(x, shelf, {}), law: (x) => { const [name, line] = ccnews.nameParts(x.name); return caseLine({ ...x, res: x.result, name, line }); }, court: (x) => caseLine({ ...x, date: x.day, enbanc: !!x.eb }) };
  // (which of the articles it is on, where its own name does not say so)
  const on = (n) => (of.size > 1 ? n.on.map((k) => of.get(k)).filter((a) => !(n.x.name || n.x.t || '').includes(a)).join(', ') : '');
  const row = (n) => `<div class="hm">${html[n.kind](n.x).replace(/<span(?: class="lrow-end")?>/, (m) => (on(n) ? `${m}${esc(on(n))} · ` : m))}</div>`;
  const more = list.length > NEW_SHOW && !at._all;
  at._n = list.length;
  paint(at, at._n ? `<div class="list law-list kci-list">${(more ? list.slice(0, NEW_SHOW) : list).map(row).join('')}${more ? '<button type="button" class="more">더 보기</button>' : ''}</div>` : '');
  paintWatch();
  at.onclick = (e) => {
    if (!e.target.closest('a, button')) return;
    if (e.target.closest('[data-fav]')) { kciFav(e); return; }   // (it stays under the finger until the next visit)
    const n = list[[...at.querySelectorAll('.law-list > :not(.more)')].findIndex((r) => r.contains(e.target))];
    if (n) for (const w of watchList().filter((x) => n.on.includes(x.k))) watchSave({ ...w, had: hadJoin([hadWord(n)], w.had), open: hadWhole(w) ? undefined : 1 });
    else at._all = true;
    setTimeout(() => freshShow(at));   // (the press has done its own work first)
  };
}
// drawn with the first screen: what is gathered after waits for the next visit, and 새로고침 (anew) for it. → what stands there
async function freshInto(at, anew) {
  await Promise.all([freshKept(), KH.local]);
  const going = freshGather();
  if (anew) await going;
  freshShow(at);
  return freshList().map((n) => n.x.id || n.x.no);
}
function paintWatch() { for (const at of document.querySelectorAll('.lw-watch')) paint(at, watchRowHtml(at.nextElementSibling?._n)); }

export { UI, uiLoad, uiGet, uiSet, uiWhen, uiMerge, uiPull, MARKS, ownName, marksNamed, markName, markFilter, anyMarked, mfOn, mfLabel, setMarkFilter, inSubtree, mfHere, mfHtml, WATCH_DAY, watchList, watchOf, watchCounts, watchToggle, watchSeen, watchBtn, watchSoon, watchRowHtml, freshInto };

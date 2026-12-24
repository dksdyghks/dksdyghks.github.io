// 책장 (app.js's part): 논문 즐겨찾기
import * as api from './api.js';
import * as store from './store.js';
import { papers, kci, kciq, $, esc, I, LOCAL_KCI } from './app.js';
import { ppRows, ppJournalOf } from './app-papers-find.js';
import { kciHidden, kciSetHidden, kciIssue, kciWho, kciWhen, kciJn, kciPub, kciHouse, titleHtml, byLine } from './app-kci.js';
import { paperArt, publicLinks, paperAccess, readable, paperShortcut, kciSheet, matchingFile, shelfTitles, paperSheet } from './app-paper-sheet.js';
import { recSoon } from './app-recs.js';
import { wipPapers, wipOff, wipLoad } from './app-wip.js';
import { openFile } from './app-reading.js';
import { toast } from './app-ui.js';
/* ---------- 논문 즐겨찾기: papers bookmarked from 논문 찾기 and the papers' sheets, on every device ----------
   { key: { at, on, x } }, kept here at once (kv 'paperFav'; the words not sent yet, 'paperFavQ') and with the server's prefs as
   fav — as 관심 없음 is (KH): per paper the newest word wins, and a removal stays (on:false, no x) so it reaches the other
   devices. x is enough of the paper to list it on 논문's first screen and open its sheet again with no search.
   A paper's key is the first of its ids there is — KCI's (k:ART…), 국회도서관's (n:id:kind), its DOI (d:…), its title and year
   (t:…|2024|first author, or t:…|2024 with none) — and a paper counts as bookmarked when any of its ids is one a bookmark has: the same paper may come back from
   another source the next time. (A bookmark, not ★: ★ is the shelf's own marks.)
   The papers under way on the shelf (연구 중: app-wip.js) are bookmarks by themselves: FV.auto, never written into the map
   (key w:<file>; by: the bookmark by hand the same paper has, which is then the one listed). */
const FV = { map: {}, q: {}, twice: {}, journalOf: () => null, saving: new Map(), t: 0, alias: new Map(), auto: new Map(), autoOf: null, all: false, open: false };
const FAV_OPEN = 'shelf.favs.open';   // (this device's: the list stands folded to its one line until it is opened)
try { FV.open = localStorage.getItem(FAV_OPEN) === '1'; } catch (e) { /* folded */ }
const FAV_SHOW = 5, FAV_GONE = 180 * 86400e3;
const cutS = (v, n) => (v == null ? '' : String(v)).slice(0, n);
const cutL = (l, k) => (Array.isArray(l) ? l : []).filter(Boolean).slice(0, k).map((s) => cutS(s, 60));
function favKeys(x) {
  const out = [];
  if (/^ART\d{6,12}$/.test(x.kci || '')) out.push('k:' + x.kci);
  if (x.na && x.na.id && x.na.kind) out.push(('n:' + `${x.na.id}:${x.na.kind}`.replace(/\s+/g, '')).slice(0, 202));
  const doi = x.doi && papers.doiKey(x.doi);
  if (doi && doi.length<=200) out.push('d:' + doi);
  const t = papers.norm(papers.mainTitle(x.t || '')).slice(0, 120), au = papers.norm((x.a && x.a[0]) || '').slice(0, 40);
  // (with its first author first: two papers of one title and year — '권두언', 2024 — are kept apart, and one's button is
  // never the other's; the bare title and year after it still finds a bookmark kept under it, or a row with no author)
  if (t.length >= 2) { if (au) out.push(`t:${t}|${cutS(x.y, 4)}|${au}`); out.push(`t:${t}|${cutS(x.y, 4)}`); }
  return out;
}
const favKey = (x) => favKeys(x)[0] || '';
// what is kept of a paper with its bookmark (the server keeps no more): from a row of 논문 찾기 (pfind's record) …
function favX(r) {
  const na = r.parts && r.parts.nanet && r.parts.nanet.raw;
  return { t: cutS(r.t, 300), a: cutL(r.a, 6), kind: r.kind || '', kindName: r.kindName || '', journal: cutS(r.journal, 200), publisher: cutS(r.publisher, 200),
    y: cutS(r.y, 8), m: cutS(r.m, 4), v: cutS(r.v, 20), i: cutS(r.i, 20), fp: cutS(r.fp, 12), lp: cutS(r.lp, 12), kci: r.kci || '', o: cutS(r.o, 60), doi: cutS(r.doi, 200), open: !!(r.open && r.kci),
    na: na && na.id ? { id: na.id, kind: na.kind || '', page: na.page || '' } : null,
    kw: cutL(r.kw, 12), ab: cutS(r.ab, 300) };
}
// … from a KCI sheet's paper (kciRow's: the index's short names j and p) …
const favXk = (x) => x.fx || { t: cutS(x.t, 300), a: cutL(x.a, 6), kind: 'ARTICLE', journal: cutS(kciJn(x), 200), publisher: cutS(kciPub(x), 200), y: cutS(x.y, 8), m: cutS(x.m, 4), v: cutS(x.v, 20), i: cutS(x.i, 20),
  fp: cutS(x.fp, 12), lp: cutS(x.lp, 12), kci: /^ART\d+$/.test(x.id || '') ? x.id : '', o: cutS(x.o, 60), doi: cutS(x.doi, 200), open: !!x.open, na: x.nanet ? { id: '', kind: '', page: x.nanet } : null, kw: cutL(x.kw, 12), ab: cutS(x.ab, 300) };
// … from 국회도서관's record (papers.js's row)
const favXn = (p) => ({ t: cutS(p.title, 300), a: cutL(p.authors, 6), kind: p.kind || '', kindName: p.kindName || '', journal: p.kind === 'ARTICLE' ? cutS(p.journal, 200) : '', publisher: cutS(p.publisher, 200),
  y: cutS(p.year, 8), na: { id: p.id, kind: p.kind, page: p.page || '' }, kw: cutL(p.keywords, 12) });
function favIndex() {   // every id of every paper kept → its bookmark's key
  FV.alias.clear();
  // (which of the journals of one name, by its publisher: only so is the file of its paper known)
  for (const e of Object.values(FV.map)) { const j = e.x && !e.x.sere && FV.journalOf(e.x); if (j) e.x = { ...e.x, sere: j[3] }; }
  for (const e of Object.values(FV.map)) if (e.x && FV.twice[e.x.kci]) e.x = { ...e.x, kci: FV.twice[e.x.kci] };
  for (const [k, e] of Object.entries(FV.map)) if (e.on && e.x) { FV.alias.set(k, k); for (const a of favKeys(e.x)) if (!FV.alias.has(a)) FV.alias.set(a, k); }
  for (const e of FV.auto.values()) e.by = mainsOf(e.x)[0] || '';
  for (const e of FV.auto.values()) if (!e.by) for (const a of [e.k, ...favKeys(e.x)]) if (!FV.alias.has(a)) FV.alias.set(a, e.k);
}
function favAuto() {   // (the shelf or its words changed since: the papers under way as they are now)
  const l = wipPapers();
  if (l === FV.autoOf) return;
  FV.autoOf = l; FV.auto = new Map(l.map((e) => [e.k, { ...e, by: '' }]));
  favIndex();
}
const favAt = (k) => (FV.map[k] && FV.map[k].on ? FV.map[k] : FV.auto.get(k));
// the bookmarks this paper has (one, as a rule; two when two devices kept it under two of its ids before they met)
const favMains = (x) => { favAuto(); return mainsOf(x); };
function mainsOf(x) {
  const out = new Set(), au = (y) => papers.norm((y && y.a && y.a[0]) || '');
  const keys = favKeys(x);
  for (const k of keys) {
    const m = FV.alias.get(k); if (!m) continue;
    const saved = favAt(m)?.x; if (!saved) continue;
    // Two KCI records remain separate even if a catalogue reused a DOI.
    if (x.kci && saved.kci && x.kci !== saved.kci) continue;
    if (k[0] === 't' || k[0] === 'd') {
      if (x.kind && saved.kind && x.kind !== saved.kind) continue;
      const left=papers.norm(x.t), right=papers.norm(saved.t);
      if (left!==right && /[가-힣]/.test(left) && /[가-힣]/.test(right)) {
        const main=papers.norm(papers.mainTitle(x.t));
        if (main!==papers.norm(papers.mainTitle(saved.t)) || (left!==main && right!==main)) continue;
      }
    }
    if (k[0] === 't') {
      if (au(x) && au(saved) && au(x) !== au(saved)) continue;
      // Use a title across catalogues only when their identifiers do not conflict.
      const other = favKeys(saved);
      if (keys.some(id => (id[0] === 'n' || id[0] === 'd') &&
          other.some(y => y[0] === id[0] && y !== id))) continue;
    }
    out.add(m);
  }
  return [...out];
}
const favOf = (x) => favMains(x)[0] || '';
async function favLoad() {
  FV.map = (await store.get('kv', 'paperFav').catch(() => null)) || {};
  await Promise.all([wipLoad(), kciq.journals().then((l) => { FV.journalOf = ppJournalOf(l); }).catch(() => {}), kciq.dropped().then((m) => { FV.twice = Object.assign(kci.twice, m); })]);
  FV.q = (await store.get('kv', 'paperFavQ').catch(() => null)) || {};
  for (const [k, v] of Object.entries(FV.q)) if (!FV.map[k] || v.at >= FV.map[k].at) FV.map[k] = v;   // (a word not sent yet)
  for (const [k, v] of Object.entries(FV.map)) if (!v.on && v.at < Date.now() - FAV_GONE && !FV.q[k]) delete FV.map[k];   // (as the server forgets them)
  favIndex();
}
function favMerge(h, sent) {
  if (!h || typeof h !== 'object') return;
  const changes = Object.create(null);
  for (const [k, v] of Object.entries(h)) {
    if (!v || !Number.isFinite(v.at) || (FV.map[k] && v.at <= FV.map[k].at) || (v.on && !(v.x && v.x.t))) continue;
    FV.map[k] = v.on ? { at: v.at, on: true, x: v.x } : { at: v.at, on: false };
    changes[k] = FV.map[k];
  }
  const changed = Object.keys(changes).length > 0;
  if (changed || sent) store.updateFavorites(changes,{sent}).catch(() => {});
  if (changed) { favIndex(); favShow(true); }
}
function favSet(k, on, x) {
  const at = Math.max(Date.now(),(FV.map[k]?.at || 0) + 1), e = on ? { at, on: true, x: { ...x, since: x.since || at } } : { at, on: false };   // (since: its place in the list, kept through 되돌리기)
  // Only committed actions enter the outgoing queue. Rapid undo shares the
  // most recent durable state, even if several consecutive writes fail.
  const slot = FV.saving.get(k) || { committed:FV.map[k] };
  slot.latest = e; FV.saving.set(k,slot);
  FV.map[k] = e;
  favIndex();
  return store.updateFavorites({[k]:e},{local:true}).then(() => {
    slot.committed = e; FV.q[k] = e;
    if (slot.latest === e) FV.saving.delete(k);
    clearTimeout(FV.t); FV.t = setTimeout(favPush, 800);
    recSoon();
    return FV.map[k] === e;
  }, () => {
    if (slot.latest !== e) return false;
    FV.saving.delete(k);
    if (FV.map[k] === e) {
      if (slot.committed) FV.map[k] = slot.committed; else delete FV.map[k];
      favIndex(); favShow();
      toast('즐겨찾기 변경을 저장하지 못했습니다. 저장 공간과 다른 탭의 변경 사항을 확인해 주세요.', 6000);
    }
    return false;
  });
}
async function favPush() {
  const ks = Object.keys(FV.q).slice(0, 100);   // (a long queue — a device long offline — goes in parts under the server's limit)
  if (!ks.length || !navigator.onLine || !api.hasToken()) return;
  const q = {}; for (const k of ks) q[k] = FV.q[k];
  try {
    const r = await api.putFavs(q);
    if (!r || !r.fav) return;   // (a server that does not keep them yet: they stay here, sent again later — never in a loop)
    for (const k of ks) if (FV.q[k] === q[k]) delete FV.q[k];
    favMerge(r.fav, q);
    if (ks.length === 100 && Object.keys(FV.q).length) favPush();
  } catch (e) { /* kept: sent with the next change, or the next time 논문 is drawn */ }
}
window.addEventListener('online', () => { if (Object.keys(FV.q).length) favPush(); });
// bookmark a paper, or take its bookmark away (all of them, when it has two)
function favToggle(x, own = '') {   // (own: the row's own key, a paper under way)
  const ms = favMains(x), auto = [...FV.auto.values()].filter((e) => (own ? e.k === own : ms.includes(e.k) || ms.includes(e.by))).map((e) => e.f.id);
  if (auto.length) wipOff(auto, true);
  if (auto.length && (own || !FV.map[ms[0]]?.on)) { favAuto(); return { on: false, key: favKey(x), back: () => wipOff(auto, false) }; }
  if (ms.length) {
    const e = FV.map[ms[0]], was = { ...e.x, since: e.x.since || e.at };   // (되돌리기 puts it back in its place)
    for (const k of ms) favSet(k, false);
    return { on: false, key: ms[0], back: () => { if (auto.length) wipOff(auto, false); favSet(ms[0], true, was); } };
  }
  const k = favKey(x); if (!k) return null;
  if (FV.map[k]?.on) { toast('같은 제목의 다른 논문이 있어 추가하지 않았습니다.'); return null; }
  const saved = favSet(k, true, x);
  if (x.kci && kciHidden(x.kci)) saved.then(ok => { if (ok) kciSetHidden([x.kci], false); });   // (a paper set aside as 관심 없음, bookmarked: no longer set aside)
  return { on: true, key: k, x, saved };
}
// its button, wherever a paper is (a row of 논문 찾기, the list on 논문's first screen, a paper's sheet): one name, pressed or not
const favTitle = (on) => (on ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기');
const favBtn = (k, on, cls = '', label = '') => `<button type="button" class="pp-fav${cls}" data-fav="${esc(k)}" aria-pressed="${on ? 'true' : 'false'}" aria-label="즐겨찾기" title="${favTitle(on)}">${I.bookmark}${label}</button>`;
function favShow(quiet) {
  favAuto();   // every such button on screen as its bookmark stands now (none drawn again), and the first screen's list
  for (const b of document.querySelectorAll('[data-fav]')) {
    // (a bare title and year — t:…|2024, a row with no author or a bookmark kept so before — is pressed only as its own
    // bookmark: through the alias it may be another author's paper of that title, which favMains would not take)
    const k = b.dataset.fav, m = FV.alias.get(k), on = !!m && (k[0] !== 't' || m === k || k.split('|').length > 2);
    if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', String(on)); b.title = favTitle(on); }
  }
  favHomePaint(quiet);
}
function favPress(btn, x) {
  const r = favToggle(x); if (!r) return;
  const c = btn.closest('.content'), y = c && btn.getBoundingClientRect().top;
  btn.dataset.fav = r.key;
  favShow();
  if (c) c.scrollTop += btn.getBoundingClientRect().top - y;   // (it stays under the finger while 즐겨찾기 above takes the paper in)
  if (r.on) r.saved.then(ok => { if (ok) toast('즐겨찾기에 넣었습니다'); });
  else toast('즐겨찾기 해제', 5000, { label: '되돌리기', fn: () => { r.back(); favShow(); } });
}
// 논문's first screen: the papers bookmarked, the last one first — five, then 모두 보기 in place. Drawn with the screen from what
// this device holds (what is under it never moves down when the server answers); drawn again only when that changes, and a
// change from the server (quiet) only where it moves nothing in sight
// (the papers under way after the ones bookmarked by hand)
const favList = () => { favAuto(); return Object.entries(FV.map).filter(([, e]) => e.on && e.x).map(([k, e]) => ({ k, x: e.x, at: e.x.since || e.at })).sort((a, b) => b.at - a.at || (a.k < b.k ? 1 : -1))   // (the same order on every device)
  .concat([...FV.auto.values()].filter((e) => !e.by)); };
function favRow({ k, x, f }, shelf) {
  const mine = f || matchingFile(shelf,x);
  const art = !x.kind || x.kind === 'ARTICLE';
  const where = art ? [(x.journal || '') + kciHouse(x), kciIssue(x)].filter(Boolean).join(' ') : [x.kindName || '', x.publisher || ''].filter(Boolean).join(' · ');
  const meta = byLine(kciWho(x), [esc(where), esc(kciWhen(x))]);
  return `<div class="kci-item" data-fk="${esc(k)}"><button type="button" class="lrow pp-row" data-fav-open="${esc(k)}"><b>${titleHtml(x.t, mine ? ' <em class="pp-mine">내 책장</em>' : '')}</b><span>${meta}</span></button>${art && (x.kci || (LOCAL_KCI && mine)) ? paperShortcut(x,mine) : ""}${favBtn(k, true)}</div>`;
}
// A paper on the shelf or one with a readable original (paperAccess): a search, a landing page or a KCI preview has no file.
function favReadable(x, shelf) {
  if (x.kind && x.kind !== 'ARTICLE') return false;
  return !!matchingFile(shelf, x) || (!!paperArt(x) && readable(paperAccess(x)));
}
function favsHtml(list = favList(), sec = {}) {
  if (!list.length) return '';
  const head = (tool = '') => `<div class="list-h"><h2 class="sec-h"><button type="button" class="pp-fold" aria-expanded="${FV.open}">즐겨찾기 <span class="sec-n">${list.length.toLocaleString()}편</span></button></h2>${tool}</div>`;
  if (!FV.open) return head();
  const shelf = shelfTitles(), filter = LOCAL_KCI, only = filter && sec._fullText;
  const rows = only ? list.filter(e => e.f || favReadable(e.x, shelf)) : list;
  const expanded = only ? sec._fullAll : FV.all;
  const show = expanded ? rows : rows.slice(0, FAV_SHOW);
  const toggle = filter ? `<button type="button" class="ki-check" aria-pressed="${only ? 'true' : 'false'}">원문 있는 것만${only ? ' · '+rows.length.toLocaleString()+'편' : ''}</button>` : '';
  const more = rows.length > show.length ? `<button type="button" class="more pp-favall">모두 보기 · ${rows.length.toLocaleString()}편</button>` : '';
  const empty = publicLinks.jams ? '즐겨찾기에 확인된 원문이 없습니다.' : '학회와 KCI 원문 목록을 아직 확인하지 못했습니다.';
  const body = show.length ? show.map(e => favRow(e, shelf)).join('') : `<p class="none ki-empty" role="status">${empty}</p>`;
  return `${head(toggle)}<div class="list law-list kci-list pp-favl">${body}${more}</div>`;
}
function favHomePaint(quiet) {
  const sec = document.querySelector('.pp-home > .pp-favs');
  if (!sec || sec._busy) return;
  const h = favsHtml(favList(), sec);
  if (sec._h === h) return;
  // (bookmarks from another device, or an answer come after the KCI list is up: drawn at once while nothing is under the list
  // yet, or when it is scrolled past — the list kept in its place; in sight, they wait for the next visit — or a tap on it)
  let under = sec.nextElementSibling; const c = sec.closest('.content');
  while (under && under.hidden) under = under.nextElementSibling;
  let y = null;
  if (quiet && under && c) {
    y = under.getBoundingClientRect().top;
    if (y > c.getBoundingClientRect().top) return;
  }
  const was = sec.contains(document.activeElement) && ['.pp-fold', '.ki-check'].find((q) => document.activeElement.matches(q));
  sec._h = h; sec.innerHTML = h; sec.hidden = !h;
  if (was) sec.querySelector(was)?.focus({preventScroll:true});
  // (measured after: a browser that keeps the place itself (scroll anchoring) has already moved it, and nothing is added)
  if (y !== null) { const d = under.getBoundingClientRect().top - y; if (d) c.scrollTop += d; }
}
function favSec(sec) {
  sec._h = sec.innerHTML = favsHtml();
  sec.hidden = !sec._h;
  sec.onclick = async (e) => {
    const t = e.target;
    if (t.closest('.pp-fold')) {
      FV.open = !FV.open; try { localStorage.setItem(FAV_OPEN, FV.open ? '1' : ''); } catch (e) { /* this time only */ }
      favHomePaint();
      return;
    }
    if (LOCAL_KCI && t.closest('.ki-check')) {
      sec._fullText = !sec._fullText;
      favHomePaint();
      return;
    }
    const all = t.closest('.pp-favall');
    if (all) {   // the rest under the five, in place (the five stay as they are)
      if (sec._fullText) {
        sec._fullAll = true;
        favHomePaint();
        sec.querySelectorAll('.pp-favl > .kci-item .lrow')[FAV_SHOW]?.focus({preventScroll:true});
        return;
      }
      const list = favList(), shelf = shelfTitles(), stale = sec._h !== favsHtml(list);
      FV.all = true;
      if (stale) { favHomePaint(); return; }   // (bookmarks from the server left for later: all of them drawn now, at the tap)
      all.insertAdjacentHTML('beforebegin', list.slice(FAV_SHOW).map((x) => favRow(x, shelf)).join(''));
      const first = all.previousElementSibling && sec.querySelectorAll('.pp-favl > .kci-item')[FAV_SHOW];
      all.remove(); sec._h = favsHtml(list);
      if (first) $('.lrow', first).focus({ preventScroll: true });
      return;
    }
    const fb = t.closest('[data-fav]');
    if (fb) {   // taken away: the row folds, and 되돌리기 puts it back in its place
      const e0 = favAt(fb.dataset.fav); if (!e0) { favHomePaint(); return; }   // (taken away on another device: the list as it stands)
      const r = favToggle(e0.x, e0.f ? e0.k : ''); if (!r) return;
      const item = fb.closest('.kci-item'), fold = item && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const at = [...sec.querySelectorAll('.pp-favl > .kci-item')].indexOf(item), had = document.activeElement === fb;
      if (fold) sec._busy = (sec._busy || 0) + 1;   // (two taken away at once: the list waits for both folds)
      favShow();   // (any other button of the paper; this list waits for the fold)
      toast('즐겨찾기 해제', 5000, { label: '되돌리기', fn: () => { r.back(); favShow(); } });
      if (fold) {
        item.style.height = item.offsetHeight + 'px'; void item.offsetHeight;
        item.classList.add('gone'); item.style.height = '0px';
        await new Promise((ok) => setTimeout(ok, 230));
        sec._busy--;
        sec._h = null;   // Undo during the fold can restore the same HTML while the row is still collapsed.
      }
      favHomePaint();
      if (had) { const its = sec.querySelectorAll('.pp-favl > .kci-item .pp-fav'), n = its[Math.min(at, its.length - 1)]; if (n) n.focus({ preventScroll: true }); }   // (the keyboard stays in the list)
      return;
    }
    const o = t.closest('[data-fav-open]');
    if (o) { if (favAt(o.dataset.favOpen)) favOpen(o.dataset.favOpen); else favHomePaint(); }
  };
}
// a bookmarked paper opens the sheet it opened from 논문 찾기: KCI's when its KCI id is known, else 국회도서관's, else one made
// of what was kept (its DOI's page) — each filling in from its source when online, and as kept when not
function favOpen(k) {
  const e = favAt(k), x = e && e.x && (e.f ? e.x : { ...e.x, since: e.x.since || e.at }); if (!x) return;   // (taken away and put back in the sheet: its place kept)
  if (e.f && !x.kci) { openFile(e.f.id); return; }   // (on the shelf only: the paper itself)
  if (!x.kci && x.na && x.na.id) {
    const row = { id: x.na.id, kind: x.na.kind, kindName: x.kindName || '', title: x.t, reading: '', authors: x.a || [], ids: {}, keywords: x.kw || [], journal: x.journal || '', publisher: x.publisher || '', year: x.y || '', page: x.na.page || '' };
    ppRows.set(row.id + ':' + row.kind, row);
    paperSheet(row, null, x);
    return;
  }
  kciSheet({ id: x.kci || '', o: x.o || '', t: x.t, a: x.a || [], journal: x.journal || '', publisher: x.publisher || '', sere: x.sere || '', y: x.y || '', m: x.m || '', v: x.v || '', i: x.i || '', fp: x.fp || '', lp: x.lp || '',
    open: !!x.open, c: 0, doi: x.doi || '', ab: x.ab || '', affs: [], affOf: null, kw: x.kw || [], nanet: (x.na && x.na.page) || '',
    links: [], fx: x });
}
export { FV, favList, favKey, favX, favXk, favXn, favOf, favLoad, favMerge, favPush, favBtn, favPress, favShow, favHomePaint, favSec };

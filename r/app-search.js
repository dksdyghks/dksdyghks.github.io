// 책장 (app.js's part): 찾기 — names at once, then the text of every page
import * as api from './api.js';
import * as store from './store.js';
import { shared, naming, cases, laws, $, esc, el, S, liveFiles, folderPath, folderTrashed, texted } from './app.js';
import { paint, setText, setAttr, patchList, render } from './app-draw.js';
import { boxWait } from './app-head.js';
import { sorted, patchShelfRows, fileRow } from './app-shelf.js';
import { caseCard, articleCard } from './app-law-screens.js';
import { courtCard, citedPassage } from './app-bills.js';
import { textOf } from './app-tables.js';
import { lazyThumbs } from './app-list.js';
import { fetchAllMarks, pageLabel, printedPage, printedOffsets, markHits } from './app-marks.js';
import { infoOf, notePaper } from './app-paper-info.js';
import { paperGo } from './app-paper-sheet.js';
import { applyNav, nav, noteScroll, stepBack } from './app-ui.js';
/* ---------- the question: a search is one place of the history, whatever is written on in it ---------- */
function searchFor(v) {
  if (!v) endSearch();
  if (!v || v === S.q) return;
  noteScroll(); S.q = v; render(); nav('typing');
}
// a search left by ×, Esc or its last letter, or its menu pressed: the place it was asked at comes back, as by 이전 (then: what goes on from there)
function endSearch(then) {
  const st = history.state;
  if (st?.nav?.q && st.depth) stepBack(() => { if (history.state?.nav?.q) endSearch(then); else { applyNav(history.state); then?.(); } });
  else { if (S.q) { S.q = ''; render(); nav(); } then?.(); }
}
/* ---------- search: names at once, then the text of every page ---------- */
// 찾기 compares text as a reader reads it: spaces and case ignored, and hanja read in Hangul (憲法裁判所 is found by 헌법재판소,
// 理論 by 이론; a query in hanja finds the Hangul too). flat: the compared letters; map: each one's place in the text itself.
function findForm(t) {
  t = String(t || '');
  const han = naming.HAS_HAN.test(t), src = han ? naming.searchForm(t) : t;
  let flat = ''; const map = [];
  for (let i = 0; i < t.length; i++) if (!/\s/.test(t[i])) { flat += src[i].toLowerCase(); map.push(i); }
  return { flat, map, han };
}
function findKey(q) {   // the query in both forms: as typed (hanja read), and as compared with text that has hanja
  const plain = naming.hangulize(String(q || '').replace(/\s+/g, '')).toLowerCase();
  return { plain, soft: naming.soft(plain) };
}
// how many places of these words a page has before the letter `at`, counted as the reader's own 찾기 does (reader-find.js)
function nthOn(txt, words, at) {
  const f = findForm(txt), key = keyFor(findKey(words), f); let n = 0;
  if (key) for (let i = f.flat.indexOf(key); i >= 0 && f.map[i] < at; i = f.flat.indexOf(key, i + key.length)) n++;
  return n;
}
const keyFor = (k, f) => (f.han ? k.soft : k.plain);
/* 찾기 is drawn once for each question (and each change in the papers that have texts): a redraw for anything else — a ★ given
   on another device, a paper's line filled in, the shelf's sync — leaves its answers where they are and only sets right the
   rows that changed. A new question keeps the last answer on screen, dimmed, until the new one has something to show (or a
   moment has passed). While the pages are read, papers are added at the foot as they are found; they are put in order of how
   often the words are found once every paper has been read — rows do not jump about while one reads them. */
let searchGen = 0;
// 이름: every word asked, in any order, somewhere in what the shelf knows a paper by — its name, whole title, authors, journal
// line and folders (more: all but the name). 3 the name has the question as it was typed, 2 the name has every word, 1 all of it does
const wordsOf = (q) => q.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(findKey);
function nameRank(whole, words, name, more) {
  const has = (text, keys) => {   // (as findForm compares, without its map: asked of every paper at each question)
    const han = naming.HAS_HAN.test(text), flat = (han ? naming.searchForm(text) : text).replace(/\s+/g, '').toLowerCase();
    return keys.every((k) => flat.includes(keyFor(k, { han })));
  };
  return has(name, [whole]) ? 3 : !words.length ? 0 : has(name, words) ? 2 : more && has([name, ...more()].join('|'), words) ? 1 : 0;
}
const knownBy = (f) => { const i = infoOf(f) || {}; return [f.title, f.authors, i.journal, i.issue, i.society, i.date, ...folderPath(f.folder).map((x) => x.name)]; };
const textSig = () => liveFiles().filter((f) => f.text).map((f) => f.id + (f.ocr || '')).join(',');
function renderSearch(c) {
  const q = S.q, key = q.replace(/\s+/g, '').toLowerCase(), k2 = findKey(q);
  const sig = k2.plain + '\u0001' + textSig();
  const old = c._sv && c._sv.root.parentNode === c && !c._sv.dead ? c._sv : null;
  if (old && old.sig === sig) { old.patch(q); return; }   // (the same letters, perhaps in other words: 홍길동2023, 홍길동 2023)
  const gen = ++searchGen;
  boxWait(key.length > 1);
  const root = el('div', 'find-res');
  const live = () => searchGen === gen && !!S.q && root.isConnected;
  // a decision's or judgment's number, or an article: that first (the decision, the judgment, the article's text), then the
  // papers that cite it
  const caseNo = cases.caseQuery(q), courtNo = !caseNo && laws.courtQuery(q), artQ = !caseNo && !courtNo && laws.articleQuery(q);
  root.innerHTML = `${caseNo ? '<div class="case-sec"></div>' : courtNo ? '<div class="court-sec"></div>' : artQ ? '<div class="art-sec slot-art"></div>' : ''}<div class="list-h name-h"></div><div class="list name-hits"></div>
    <div class="law-list"><button type="button" class="more name-more" hidden></button></div>
    <div class="mark-sec" hidden><h2 class="sec-h">내 표시 <span class="sec-n mark-n"></span></h2><div class="list mark-list"></div></div>
    <h2 class="sec-h text-h">본문 <span class="sec-n text-n"></span></h2><div class="list text-hits"></div>
    <div class="law-list"><button type="button" class="more text-more" hidden></button></div>
    <p class="none find-none" hidden><span class="none-said"></span><button type="button" class="law-eg to-papers">논문 검색에서 보기 ›</button></p>`;
  const batch = 80, more = $('.text-more', root), moreNames = $('.name-more', root);
  const sv = { sig, gen, root, hits: null, marks: null, committed: false,
    query: k2.plain, limit: old?.query === k2.plain ? old.limit : batch, names: old?.query === k2.plain ? old.names : 10 };
  const nameList = $('.name-hits', root), box = $('.text-hits', root), n = $('.text-n', root), none = $('.find-none', root);
  let words = wordsOf(q);
  const names = () => {
    const activeFiles = liveFiles();
    sv.fileCount = activeFiles.length;
    const ranks = new Map(activeFiles.map((f) => [f, nameRank(k2, words, f.name, () => knownBy(f))]));
    const nameHits = sorted(activeFiles.filter((f) => ranks.get(f))).sort((a, b) => ranks.get(b) - ranks.get(a));
    const folderHits = S.index.folders.filter((f) => !f.trashed && !folderTrashed(f.id) && nameRank(k2, words, f.name));
    patchShelfRows(nameList, folderHits, nameHits.slice(0, sv.names), activeFiles);
    sv.named = nameHits.length + folderHits.length;
    paint($('.name-h', root), `<h2 class="sec-h">이름${sv.named ? ` <span class="sec-n">${sv.named}개</span>` : ''}</h2>`);
    moreNames.hidden = nameHits.length <= sv.names;
    if (!moreNames.hidden) setText(moreNames, `더 보기 · ${sv.names} / ${nameHits.length}개`);
    noneAtAll();
  };
  // (nothing by name, among the marks or in the texts: one line for all three, and the way to 논문 검색)
  const noneAtAll = () => {
    const h = sv.hits, short = key.length < 2;
    $('.name-h', root).hidden = !sv.named;
    none.hidden = !!sv.named || !!sv.marks?.hits.length || !short && (!h || h.done < h.all || !!h.results.length);
    $('.text-h', root).hidden = !none.hidden;
    const more = short ? '본문은 두 글자부터 검색합니다' : sv.missed ? `본문 ${sv.missed}개는 확인하지 못했습니다` : '';
    setText($('.none-said', root), `책장에 ‘${naming.brief(S.q, 40)}’ 검색 결과가 없습니다${more && `. ${more}.`}`);
  };
  const drawHits = () => {
    if (!sv.hits) return;
    const { results, done, all, unread } = sv.hits;
    patchList(box, results.slice(0, sv.limit), (r) => r.f.id, (r) => fileRow(r.f, snipsHtml(r, q)));
    boxWait(done < all);
    more.hidden = results.length <= sv.limit;
    if (!more.hidden) setText(more, `더 보기 · ${sv.limit} / ${results.length}개`);
    const missed = sv.missed = Math.max(0, sv.fileCount - all) + unread;
    setText(n, done < all ? `검색 중 ${done} / ${all}` : [results.length ? `파일 ${results.length}개` : sv.named && !missed && '없음', missed && `${missed}개 미확인`].filter(Boolean).join(' · '));
    noneAtAll();
  };
  $('.to-papers', root).onclick = () => paperGo(S.q);
  more.onclick = () => {
    if (!live() || more.hidden || !sv.committed) return;
    const first = sv.limit, focused = document.activeElement === more;
    sv.limit += batch;
    drawHits(); lazyThumbs();
    if (focused) box.children[first]?.querySelector('.meta')?.focus({ preventScroll: true });
  };
  moreNames.onclick = () => {
    const first = nameList.children.length, focused = document.activeElement === moreNames;
    sv.names = Infinity; names(); lazyThumbs();
    if (focused) nameList.children[first]?.querySelector('.meta')?.focus({ preventScroll: true });
  };
  const drawMarks = () => {
    if (!sv.marks) return;
    const { hits, offs } = sv.marks, total = hits.reduce((t, r) => t + r.snips.length, 0), sec = $('.mark-sec', root);
    if (sec.hidden !== !total) sec.hidden = !total;
    noneAtAll();
    setText($('.mark-n', root), total ? `${total}개` : '');
    patchList($('.mark-list', root), hits, (r) => r.f.id, (r) => fileRow(r.f, `<span class="snips">${r.snips.slice(0, 6).map((x) => `<button class="snip mark-snip" data-open="${r.f.id}" data-page="${x.m.p}" ${x.memo ? `data-y="${x.m.y}"` : `data-mark="${esc(x.m.id)}"`}><em>${pageLabel(r.f.id, x.m.p, offs.get(r.f.id))}${x.memo ? ' 메모' : ''}</em>${x.memo ? '' : `<i class="${x.m.kind === 'ul' ? 'uw' : 'sw'}" style="--c:${esc(x.m.color)}"></i>`}${x.pre ? '…' : ''}${esc(x.a)}<mark>${esc(x.w)}</mark>${esc(x.b)}${x.post ? '…' : ''}</button>`).join('')}${r.snips.length > 6 ? `<span class="snip-more">외 ${r.snips.length - 6}곳</span>` : ''}</span>`));
  };
  sv.patch = (now) => { words = wordsOf(now); names(); drawMarks(); drawHits(); lazyThumbs(); };
  // the new answer takes the old one's place in one frame, once every paper is read (or 350 ms have passed)
  const commit = () => {
    if (sv.committed || searchGen !== gen || !S.q) return;
    sv.committed = true;
    for (const x of [...c.children]) if (x !== root) x.remove();
    if (root.hidden) root.hidden = false;
    setAttr(c, 'aria-busy', null);
    lazyThumbs();
  };
  names();
  c._sv = sv; c._html = null; c._first = undefined;
  if (old) {
    old.dead = true; old.root.classList.add('is-stale'); setAttr(c, 'aria-busy', 'true');
    root.hidden = true; c.appendChild(root);
    setTimeout(commit, 350);
  } else { c.replaceChildren(root); commit(); }
  if (caseNo) caseCard($('.case-sec', root), caseNo, live);
  else if (courtNo) courtCard($('.court-sec', root), courtNo, live);
  else if (artQ) articleCard($('.art-sec', root), artQ, live);
  if (key.length < 2) { setText(n, '두 글자부터 검색합니다'); noneAtAll(); commit(); return; }
  // my own marks and memos: what I already found worth marking
  const fillMarks = async () => {
    const hits = await markHits(key);
    const offs = await printedOffsets(hits.map((r) => r.f.id));
    if (!live()) return;
    sv.marks = { hits, offs }; drawMarks(); lazyThumbs();
  };
  fillMarks();
  fetchAllMarks().then((changed) => { if (changed && searchGen === gen && S.q) fillMarks(); });
  // (an article: where the papers cite it, however they write it — articleFinder)
  pageHits([key], live, (results, done, all, unread) => {
    sv.hits = { results, done, all, unread };
    // (every paper read — a moment when their texts are on this device — or the 350 ms are up: the first few found a frame
    // before the rest are never shown on their own, else the old answer would drop to them and the screen grow back)
    if (!sv.committed && done === all) commit();
    drawHits(); lazyThumbs();
  }, artQ || null);
}
// (a place an article was found in, as the page writes it — ｢행정기본법｣ 제27조 — is what the paper opens looking for)
// (nth: which of the page's places of those words it is, as the paper counts them: it opens at that one)
const snipsHtml = (r, q) => `<span class="snips">${r.snips.map((s) => `<button class="snip" data-open="${r.f.id}" data-page="${s.page}" data-q="${esc(s.q || q)}" data-nth="${s.nth || 0}"><em>${r.o == null ? (s.page + 1) + '쪽' : printedPage(s.page, r.o)}</em>…${esc(s.a)}<mark>${esc(s.w)}</mark>${esc(s.b)}…</button>`).join('')}</span>`;
/* An article asked (행정기본법 제27조): the places a page cites it, however it is written — the law's name in 「」, ｢｣ or 『』
   or bare, spaced or not, with middle dots or without, by its own name or the one lawyers use (국가계약법 ↔ 국가를 당사자로 하는
   계약에 관한 법률), a version note between ("(… 개정되기 전의 것)"), 상 after it — and the places the citation reader
   (laws.scanArticles) finds besides: an article in a list after the name ("행정기본법 제26조, 제27조"), "같은 법 제27조". Not
   제27조의2 for 제27조, nor 제27조 제2항 when 제1항 is asked, nor a longer name that ends with it (임대주택법 is not 주택법).
   Each place once: [start, end] in the page. null for what is no numbered article (헌법 전문 is found as words). */
const CIRCLES = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const ART_SKIP = /[\s「」｢｣『』·ㆍ・･‧∙⋅]/;
function articleFinder(art) {
  if (!art || typeof art.art !== 'number') return null;
  const names = laws.lawAliases(art.law).sort((a, b) => b.length - a.length), id = laws.lawId(art.law);
  const tail = `제${art.art}조${art.sub ? '의' + art.sub : ''}`;
  const re = new RegExp(`(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:\\([^()]{0,90}\\))?(?:상의|상|의)?${tail}`, 'g');
  const digits = String(art.art);
  return (txt) => {
    if (!txt || !txt.includes(digits)) return [];   // (most pages: the number is not there at all)
    // (a name in hanja, 行政基本法, read in Hangul — one letter for one — but not softened as 찾기's words are: the names asked are as laws write them)
    const h = naming.HAS_HAN.test(txt) && !/[\uD800-\uDFFF]/.test(txt) ? naming.hangulize(txt) : txt, src = h.length === txt.length ? h : txt;
    let flat = ''; const map = [];
    for (let i = 0; i < txt.length; i++) if (!ART_SKIP.test(txt[i])) { flat += src[i]; map.push(i); }
    if (!flat.includes(tail) || !(names.some((n) => flat.includes(n)) || /같은법|동법/.test(flat))) return [];
    // (the citation reader's reading of the page: its own finds, and those it reads as another country's law — a bare
    // "(형사소송법 제199조)" in a section on Japan's — which a name and a number alone must not bring back)
    const parsed = laws.scanArticlesAll(src), abroad = parsed.filter((x) => x.foreign);
    const hits = [];
    let m; re.lastIndex = 0;
    while ((m = re.exec(flat))) {
      const after = flat.slice(m.index + m[0].length, m.index + m[0].length + 6);
      if (!art.sub && /^의\d/.test(after)) continue;   // (제27조의2 is another article)
      if (art.sub && /^\d/.test(after)) continue;       // (… and 제27조의23 is not 제27조의2)
      const p = art.para && /^(?:제(\d{1,3})항|([①-⑳]))/.exec(after);
      if (p && (p[1] ? Number(p[1]) : CIRCLES.indexOf(p[2]) + 1) !== art.para) continue;   // (another 항 of it)
      const a = map[m.index], b = map[m.index + m[0].length - 1] + 1;
      if (a > 0 && /[가-힣]/.test(txt[a - 1])) {   // glued to the word before: part of another name, unless that word is 구 or 현행
        let q = a; while (q > 0 && /[가-힣]/.test(txt[q - 1])) q--;
        if (!/^(?:구|현행|신|개정)$/.test(txt.slice(q, a))) continue;
      }
      if (abroad.some((x) => x.i < b && a < x.i + x.len)) continue;
      hits.push([a, b]);
    }
    for (const x of parsed) if (!x.foreign && x.art === art.art && x.sub === art.sub && (!art.para || !x.para || x.para === art.para) && laws.lawId(x.law) === id) hits.push([x.i, x.i + x.len]);
    hits.sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const h of hits) { const l = out[out.length - 1]; if (l && h[0] < l[1]) l[1] = Math.max(l[1], h[1]); else out.push(h.slice()); }
    return out;
  };
}
// every paper's page texts searched for the words (spaces and case ignored); the papers by how often, a few places each.
// A word that ends in a number does not match a longer number (헌법 제1조 is not 제10조, 2004헌마55 is not 2004헌마554).
// art: an article asked (laws.articleQuery) — its citations are looked for instead, as articleFinder reads them
async function pageHits(keys, live, onUpdate, art = null, citations = false) {
  const ks = keys.map(findKey), find = articleFinder(art);
  if (find) await Promise.race([laws.lawIndex(), new Promise((ok) => setTimeout(ok, 2500))]);   // (every law's name, for the citation reader)
  const withText = liveFiles().filter((f) => f.text);
  // the papers whose texts are on this device first (their hits show at once), then the ones fetched — a new device takes them
  // all in a few answers (bundleTexts) rather than one request a paper
  const results = [], queue = withText.filter((f) => texted.has(f.id)).concat(withText.filter((f) => !texted.has(f.id)).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)));   // (those still to come, in the order the bundle sends them)
  if (queue.some((f) => !texted.has(f.id))) bundleTexts();
  let done = 0, unread = 0, nextPaint = 0, announcedHit = false;
  // (while the pages are read the papers stay in the order they were found; in order of how often, once all are read)
  const update = (end) => { if (live()) onUpdate(end ? results.sort((a, b) => b.n - a.n) : results, done, withText.length, unread); };
  update();
  // Share one time budget across the six I/O workers so a long shelf scan
  // leaves time for pen input and ends promptly when the sheet closes.
  let deadline = performance.now() + 10;
  const worker = async () => {
    while (queue.length && live()) {
      const f = queue.shift();
      shared.fgUntil = Math.max(shared.fgUntil, Date.now() + 1500);   // the background waits while 찾기 fetches
      if (bundling && !texted.has(f.id)) await bundleFor(f.id);   // (coming in the bundle: read from this device once it is here)
      if (!live()) break;
      const t = await textOf(f).catch(() => null);
      if (!Array.isArray(t?.pages) || !t.pages.some(Boolean) || (f.ocr && t.ocr !== f.ocr)) unread++;
      if (Array.isArray(t?.pages)) {
        const snips = [], passages = citations ? [] : null; let count = 0;
        for (let page=0;page<t.pages.length;page++) {
          if (page % 8 === 0 && performance.now() >= deadline) {
            await new Promise(resolve => setTimeout(resolve,0));
            deadline = performance.now() + 10;
          }
          if (page % 8 === 0 && !live()) return;
          const txt = t.pages[page];
          if (!txt || (citations && !txt.includes(ks[0].plain[0]))) continue;
          if (find) {
            for (const [a, b] of find(txt)) { count++; if (snips.length < 3) snips.push({ page, a: txt.slice(Math.max(0, a - 30), a), w: txt.slice(a, b), b: txt.slice(b, b + 40), q: txt.slice(a, b).replace(/\s+/g, ' '), nth: nthOn(txt, txt.slice(a, b), a) }); }
            continue;
          }
          const ff = findForm(txt), flat = ff.flat, map = ff.map;
          for (const key of ks.map((k) => keyFor(k, ff))) {
            const digitEnd = /\d$/.test(key);
            let i = flat.indexOf(key), nth = 0;   // (nth: counted as the reader's own 찾기 does)
            for (; i >= 0; nth++) {
              if (!(citations && /\d/.test(txt[map[i]-1] || '')) && !(digitEnd && /\d/.test(txt[map[i + key.length - 1] + 1] || ''))) {   // the next letter in the page itself (a space between two numbers is a boundary)
                count++;
                if (snips.length < 3) { const a = map[i], b = map[i + key.length - 1] + 1; snips.push({ page, a: txt.slice(Math.max(0, a - 30), a), w: txt.slice(a, b), b: txt.slice(b, b + 40), nth }); }
                if (passages && passages.length < 40) passages.push({ ...citedPassage(txt,page,map[i],map[i + key.length - 1] + 1), nth });
              }
              i = flat.indexOf(key, i + key.length);
            }
          }
        }
        if (count) results.push({ f, n: count, snips, passages, o: Number.isInteger(f.po) ? f.po : t.labels && t.labels.confident && t.labels.offset != null ? t.labels.offset : null });
      }
      done++;
      // Show the first match immediately. Group later progress updates so a
      // fast local scan doesn't rebuild dozens of rows every four papers.
      if (done < withText.length && ((!announcedHit && results.length) || performance.now() >= nextPaint)) {
        announcedHit ||= results.length > 0;
        update();
        nextPaint = performance.now() + 60;
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);   // six at a time: a new device fetches every paper's texts
  update(true);
}
/* A new device's page texts in a few answers (the server's bundle: forty papers an answer) instead of one request a paper —
   찾기 and the background fetch share the one run. A server without the bundle (an older one) answers null: each paper's
   texts are then read alone, as before. */
const BUNDLE_MIN = 6;
let bundling = null, bundleNo = false;
function bundleTexts() {
  if (bundling) return bundling;
  if (bundleNo || !navigator.onLine || typeof api.textsBundle !== 'function') return Promise.resolve(false);
  const want = new Map(liveFiles().filter((f) => f.text && !texted.has(f.id)).map((f) => [f.id, f]));
  if (want.size < BUNDLE_MIN) return Promise.resolve(false);
  const puts = [];
  // (an answer that stops coming — nothing for BUNDLE_STALL — is let go: the papers not yet here are then read alone)
  const stop = new AbortController();
  let stall = 0;
  const watch = () => { clearTimeout(stall); stall = setTimeout(() => stop.abort(), BUNDLE_STALL); };
  watch();
  bundling = (async () => {
    const r = await api.textsBundle((d) => {
      watch();
      const f = want.get(d.id), t = d && d.text;
      if (!f || !t || !Array.isArray(t.pages) || (f.ocr && t.ocr !== f.ocr) || texted.has(d.id)) return;
      puts.push(store.put('texts', d.id, t).then(() => { texted.add(d.id); notePaper(d.id, t); bundleTock(); }, () => {}));
    }, { signal: stop.signal });
    await Promise.all(puts);
    if (r === null) bundleNo = true;
    return !!r;
  })().catch(() => false).finally(() => { clearTimeout(stall); bundling = null; bundleTock(); });
  return bundling;
}
// 찾기 waiting for one paper's texts from the bundle: until they are here (each paper is read as soon as its texts come, so
// the count moves as the bundle comes in), the bundle is over, or nothing has come for a while — then it is read alone
const BUNDLE_STALL = 20000, BUNDLE_WAIT = 8000;   // (the bundle let go after 20 s of nothing; 찾기 stops waiting for it after 8)
let bundleTick = null, bundleTock = () => {};
const nextTick = () => (bundleTick ||= new Promise((ok) => { bundleTock = () => { bundleTick = null; bundleTock = () => {}; ok(); }; }));
async function bundleFor(id) {
  while (bundling && !texted.has(id)) {
    let t = 0;
    const late = await Promise.race([nextTick().then(() => false), new Promise((ok) => { t = setTimeout(() => ok(true), BUNDLE_WAIT); })]);
    clearTimeout(t);
    if (late) return;
  }
}

export { findForm, findKey, keyFor, searchFor, endSearch, renderSearch, snipsHtml, pageHits, bundleTexts };

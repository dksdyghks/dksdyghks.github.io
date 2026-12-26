import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadPart, loadShelf} from './lib-module-harness.mjs';
import {journalPage} from './site/shelf/journal-pages.js';
import {published} from './lib-kciq.mjs';

// 논문 검색: where one is — the order, the kind and the journal kept with a question's own place, an answer used while typing
// kept as asked, the choices heard and held by the keyboard — and where a paper's society is opened. Invented rows.
function browser(at) {
  const stack = [{url: at || '#'}]; let i = 0;
  return {stack, get length() { return stack.length; }, get state() { return stack[i].state || null; },
    pushState(state, _, url) { stack.splice(++i, stack.length, {state: structuredClone(state), url}); },
    replaceState(state, _, url) { stack[i] = {state: structuredClone(state), url: url || stack[i].url}; }};
}
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  const at = new URL(dir + '/', import.meta.url);
  test(dir + ' a list drawn anew under the line being read leaves it where it is, in a browser that lays it out in two steps (iPad, iPhone); one that grows shorter, also with nothing put in or taken out (the iPad turned, a chapter folded, smaller letters), still ends at its last line', async () => {
    for (const once of [false, true]) {
      let rows = 5000, strut = 0, top = 0, put = null, sized = null; const seen = new Set(), lay = () => { top = Math.min(top, Math.max(rows, strut) - 900); };
      const c = {children: [{}, {}], style: {setProperty: (k, v) => { if (k === '--page') strut = parseFloat(v); }}, get scrollHeight() { lay(); return Math.max(rows, strut); }};
      const {strut: hold} = await loadShelf(at, 'app-draw.js', {document: {createElement: () => ({}), addEventListener() {}, querySelector: () => null, querySelectorAll: () => []}, CSS: {supports: () => once}, requestAnimationFrame: (f) => f(),
        MutationObserver: class { constructor(f) { put = f; } observe() {} }, ResizeObserver: class { constructor(f) { sized = f; } observe(x) { seen.add(x); } disconnect() { seen.clear(); } }});
      const tall = (h) => { rows = h; lay(); if (seen.has(c.children[1])) sized(); lay(); }, draw = (h) => { rows = 0; if (!once) lay(); rows = h; c.children = [{}, {}]; put?.(); tall(h); };
      hold(c); assert.equal(!!put, !once); draw(5000); top = 3300; draw(5600); assert.equal(top, 3300); draw(5000); assert.equal(top, 3300); draw(4800); assert.equal(top, 3300); tall(3000); assert.equal(top, 2100); draw(3400); assert.equal(top, 2100); draw(2000); assert.equal(top, 1100);
    }
  });
  test(dir + ' an order or a journal belongs to its question: no place of its own', async () => {
    const history = browser(), {S, nav} = await loadShelf(at, 'app-ui.js', {history});
    S.view = {kind: 'papers', folder: null}; S.pq = ''; nav(); S.pq = '손실보상'; nav();
    history.replaceState({...history.state, scroll: 70}, '');
    const {key, depth, from} = history.state;
    S.ks = 'cited'; nav('view'); S.pj = '공법연구'; nav('view'); S.pj = ''; nav('view');
    assert.equal(history.length, 2);
    assert.deepEqual([history.state.nav.ks, history.state.nav.pj, history.state.scroll, history.state.key, history.state.depth, history.state.from], ['cited', '', 70, key, depth, from]);
    S.pjv = '공법연구\u0001'; nav(); assert.equal(history.length, 3);   // (a journal's own list is another screen)
  });
  test(dir + ' the line read is kept with its place each time the scrolling rests, for a page read again or let go of by the device', async () => {
    const history = browser(), heard = {}, c = {scrollTop: 0, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => []};
    const {S, nav} = await loadShelf(at, 'app-ui.js', {history, $: (q) => (q === '.content' ? c : null), document: {addEventListener: (t, f) => { (heard[t] ||= []).push(f); }, querySelector: () => null, querySelectorAll: () => []}});
    const roll = (y, target = c) => { target.scrollTop = y; for (const f of heard.scroll || []) f({target}); }, rest = () => new Promise((r) => setTimeout(r, 330));
    S.view = {kind: 'cases', folder: null}; S.cq = '가상의 물음'; nav();
    roll(400); roll(900); assert.equal(history.state.scroll, undefined, 'not while it runs'); await rest(); assert.equal(history.state.scroll, 900);
    roll(50, {}); await rest(); assert.equal(history.state.scroll, 900, 'a box in the page is no page'); assert.equal(history.length, 1);
  });
  test(dir + ' the same question by the switch: its answer as it was left, at its line; another question, or the same one asked again, from its top', async () => {
    const history = browser(), drawn = [], S = {view: {kind: 'papers'}, pq: '가상의 물음', aq: '', cq: '', lq: ''}, c = {scrollTop: 0, scrollHeight: 9000, clientHeight: 700, isConnected: true, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => []};
    const ui = await loadPart(at, ['app-ui.js', 'app-bills.js'], {history, S, $: (q) => (q === '.content' ? c : null), shared: {}, VIEWS: [], isSrc: () => true, isDoc: () => false, closeRail() {}, stopAsking() {}, paintSteps() {}, I: {}, window: {scrollTo() {}},
      paperLinkText: () => '', location: {hash: '', pathname: '/', search: ''}, document: {addEventListener() {}, querySelector: () => null, querySelectorAll: () => []}, render() { drawn.push(ui.isStep()); c._left = ui.isStep(); }});
    const {srcGo, nav} = ui, go = (...x) => { srcGo(...x); return [S.view.kind, drawn.at(-1), c.scrollTop]; };
    nav(); c.scrollTop = 1800;
    assert.deepEqual(go('cases', '가상의 물음', true), ['cases', false, 0]); c.scrollTop = 2400;
    assert.deepEqual(go('papers', '가상의 물음', true), ['papers', true, 1800]); assert.deepEqual(go('cases', '가상의 물음', true), ['cases', true, 2400]);
    assert.deepEqual(go('papers', '다른 물음', true), ['papers', false, 0]); c.scrollTop = 700;
    assert.deepEqual(go('papers', '다른 물음'), ['papers', false, 0]); c.isConnected = false;
  });
  test(dir + ' an answer used while typing is a question asked', async () => {
    const history = browser(), {S, nav, keepAsked} = await loadShelf(at, 'app-ui.js', {history}, {expose: ['keepAsked']});
    const press = (hit) => keepAsked({target: {closest: (s) => (hit && /\.law-cols/.test(s) ? {} : null)}});
    S.view = {kind: 'papers', folder: null}; S.pq = ''; nav();
    S.pq = '비례'; nav('typing'); S.pq = '비례원칙'; nav('typing'); assert.equal(history.length, 2);
    press(false); assert.equal(history.state.typed, true);
    press(true); assert.equal(history.state.typed, false);
    S.pq = '손실보상'; nav(); assert.equal(history.length, 3); assert.equal(history.stack[1].state.nav.pq, '비례원칙');
    S.pq = ''; nav('typing'); press(true); assert.equal(history.state.typed, true);   // (an emptied box is still passed over)
  });
  test(dir + ' the years and the open texts chosen stay with their question', async () => {
    const history = browser(), {S, nav, narrowedTo} = await loadShelf(at, 'app-ui.js', {history});
    S.view = {kind: 'papers', folder: null}; S.pq = ''; nav(); S.pq = '손실보상'; nav();
    assert.deepEqual(narrowedTo(), {}); assert.equal(history.state.nav.nar, null);
    S.nar = {q: '손실보상', years: '5'}; nav('view'); S.nar = {...narrowedTo(), open: true}; nav('view');
    assert.equal(history.length, 2); assert.deepEqual(history.state.nav.nar, {q: '손실보상', years: '5', open: true});
    S.pq = '비례원칙'; assert.deepEqual(narrowedTo(), {}); nav();
    assert.equal(history.state.nav.nar, null); assert.equal(history.stack[1].state.nav.nar.years, '5');
    // (the words as typed are a question of their own: ‹ goes back to what they were read as)
    S.nar = {q: '비례원칙', raw: true}; nav(); assert.equal(history.length, 4);
  });
  test(dir + ' the row above the papers: one chooser each for the kind and the years, one button for what can be read', async () => {
    const papers = await import(new URL('papers.js', at)), S = {pq: '손실보상'}, open = {also: new Set(), not: new Set()};
    const {ppBarHtml, ppNarHtml, ppNarrowed} = await loadShelf(at, 'app-papers-find.js', {papers, S, openIds: () => open, paperLinks: async () => {}}, {expose: ['ppBarHtml', 'ppNarHtml', 'ppNarrowed']});
    const bar = (kind, n) => ppBarHtml('rel', true, kind, false, n) + ppNarHtml(kind, '', n), html = bar('ARTICLE', {years: '5', open: true}), year = new Date().getFullYear();
    assert.equal(html.match(/<select/g).length, 2); assert.match(html, /<option value="5" selected>최근 5년</); assert.match(html, /<option value="ARTICLE" selected>/);
    assert.match(html, /data-nk="open" [^>]*aria-pressed="true"><span>원문<i> 있는 것<\/i>만</);
    assert.doesNotMatch(bar('BOOK', {}), /data-nk="open"/); assert.match(bar('', {}), /data-nk="open"[^>]*aria-pressed="false"/);
    // (nothing found: no orders to choose among, and nothing to narrow — but the way back out of 원문 있는 것만 stays)
    assert.match(ppBarHtml('rel', false, 'ARTICLE', true, {}), /^<div class="pp-bar" hidden>/); assert.doesNotMatch(html, /hidden/);
    assert.match(ppBarHtml('rel', false, 'ARTICLE', true, {open: true}), /^<div class="pp-bar"><div class="pp-sort" [^>]*aria-label="순서" hidden>/);
    assert.deepEqual(await ppNarrowed('ARTICLE', {years: '5', open: true}), {y0: year - 4, open});
    assert.deepEqual(await ppNarrowed('BOOK', {years: '3', open: true}), {y0: year - 2}); assert.deepEqual(await ppNarrowed('ARTICLE', {}), {});
  });
  test(dir + ' 전체 says, over its papers, what was asked instead', async () => {
    const r = {n: 1, ver: 1}, v = {srcs: [], shown: [r], avail: () => [], cmp: () => 0, lv: () => 0, countLine: () => '1편', fixed: {text: '‘헌법’으로 검색했습니다'}};
    const {papersInto} = await loadShelf(at, 'app-find-all.js', {S: {index: {files: []}}, esc: (x) => x, paperAsk: async () => ({f: {hear: new Set()}, v}), ppSearchHidden: () => false, shelfTitles: () => new Map(), paperLinks() {}, ppRow: () => '<i>row</i>', ppWhyNone: () => '', noIndex: () => false, keepAnchor: (c, f) => f()}, {expose: ['papersInto']});
    const box = {classList: {add() {}}}, ask = () => papersInto(box, '헌밥', {live: () => true, free: () => true, count() {}});
    assert.equal((await ask()).n, 1); assert.equal(box.innerHTML, '<p class="pp-split pp-fix">‘헌법’으로 검색했습니다</p><i>row</i>');
    v.fixed = null; await ask(); assert.equal(box.innerHTML, '<i>row</i>');
    assert.match(readFileSync(new URL('app-find-all.js', at), 'utf8'), /^import \{[^}]*\besc\b[^}]*\} from '\.\/app\.js/m);
  });
  test(dir + ' a few papers wait a moment for the sources still answering: none stands alone under 12편', async () => {
    const timers = [], row = (n) => ({n, ver: 1}), v = {srcs: [{state: 'ok'}, {state: 'busy'}], get waiting() { return this.srcs.some((s) => s.state === 'busy'); }, shown: [row(1)], avail: () => [], cmp: (a, b) => a.n - b.n, lv: () => 0, countLine: () => v.shown.length + '편', fixed: null}, f = {hear: new Set()};
    const {papersInto} = await loadShelf(at, 'app-find-all.js', {S: {index: {files: []}}, esc: (x) => x, paperAsk: async () => ({f, v}), ppSearchHidden: () => false, shelfTitles: () => new Map(), paperLinks() {}, ppRow: (r) => r.n, ppWhyNone: () => '', noIndex: () => false, keepAnchor: (c, f) => f(),
      setTimeout: (go, ms) => timers.push([go, ms]), clearTimeout() {}}, {expose: ['papersInto']});
    const ask = async () => { const got = {}, box = {classList: {add() {}}}; papersInto(box, '비례원칙', {live: () => true, free: () => true, count() {}}).then((r) => { got.n = r.n; got.html = box.innerHTML; }); await new Promise((r) => setImmediate(r)); return got; };
    const told = async () => { for (const h of [...f.hear]) h(); await new Promise((r) => setImmediate(r)); };
    const a = await ask(); assert.equal(a.n, undefined); assert.deepEqual(timers.map((t) => t[1]), [900]);
    v.shown.push(row(2)); await told(); assert.equal(a.n, undefined);   // (another source still answering)
    v.srcs[1].state = 'ok'; await told(); assert.deepEqual([a.n, a.html], [2, '12']);
    v.srcs[1].state = 'busy'; f.hear.clear(); const b = await ask(); assert.equal(b.n, undefined); timers.at(-1)[0](); await told(); assert.equal(b.n, 2);   // (one that does not answer keeps nothing back)
    timers.length = 0; v.shown = [1, 2, 3, 4, 5].map(row); assert.equal((await ask()).n, 5); assert.equal(timers.length, 0);   // (five at hand: at once)
    timers.length = 0; v.shown = []; f.hear.clear(); const d = await ask(); assert.deepEqual([d.n, timers.length], [undefined, 0]); v.srcs[1].state = 'ok'; await told(); assert.equal(d.n, 0);   // (none yet: until each has answered)
  });
  test(dir + ' the frame of 전체 stands at the press, before anything has answered; the column each section waits in', async () => {
    const never = () => new Promise(() => {}), log = [], secs = [], quiet = {add() {}, remove() {}, toggle() {}, contains: () => false}, flat = () => ({top: 0, bottom: 0, height: 0});
    const box = {classList: quiet, addEventListener() {}, get children() { return secs; }, set innerHTML(h) { secs.length = 0; for (const m of h.matchAll(/data-sec="(\w+)"/g)) secs.push({dataset: {sec: m[1]}, isConnected: true, classList: quiet, insertAdjacentHTML() {}, getBoundingClientRect: flat}); }};
    const {allView, colsOf} = await loadShelf(at, 'app-find-all.js', {S: {index: {files: []}}, $: () => ({getBoundingClientRect: flat}), paperRef: () => null, paperLinkText: () => null, laws: {lawOf: async () => null, articleQuery: () => null, lawKey: () => null, lawNames: never, defines: never}, research: {PREFER: []},
      naming: {hangulize: (x) => x}, articleAsk: () => null, caseLike: () => false, oneCase: () => null, caseAsks: never, paperLinks() {}, paperAsk: never, lawSec: (k) => `<section data-sec="${k}"></section>`, roomy: () => true, setTimeout: (go, ms) => { log.push(ms); }}, {expose: ['colsOf']});
    await allView(box, '비례원칙', () => true, () => log.push('answer'), () => log.push('frame of ' + secs.length)); assert.equal(log.find((x) => typeof x === 'string'), 'frame of 3'); assert.ok(!log.includes('answer'));
    log.length = 0; await allView(box, '비례원칙', () => true, () => log.push('answer')); assert.ok(log.includes(1600) && !log.some((x) => typeof x === 'string'));   // (one answer after another: the last one stays up until the new one is there)
    assert.deepEqual(colsOf(['papers', 'cases', 'law'], true), [0, 1, 1]); assert.deepEqual(colsOf(['law', 'cases', 'papers'], true), [0, 1, 0]); assert.deepEqual(colsOf(['law', 'cases', 'papers'], false), [0, 0, 0]);
    // (판례 and 법령 do the same, and only from a first screen)
    const src = readFileSync(new URL('app-law-screens.js', at), 'utf8');
    assert.match(src, /const early = was\.some\(\(x\) => x\.matches\('\.law-home'\)\) \? commit : null;/);
    for (const q of ['가상법 제3조', '가상법']) {
      const drawn = [], page = {innerHTML: '', classList: quiet, querySelector: () => ({})}, {lawsView} = await loadShelf(at, 'app-law-screens.js', {laws: {lawKey: () => '가상법', courtQuery: () => null}, cases: {caseQuery: () => null}, lawWhole: never, setTimeout: () => 0},
        {expose: ['lawsView'], replace: {citedCase: () => null, articleAsk: () => (/조/.test(q) ? {law: '가상법', art: 3} : null), theArticle: never}});
      lawsView(page, q, () => true, () => drawn.push('answer'), () => drawn.push(/slot-art/.test(page.innerHTML))); await null; assert.deepEqual(drawn, [true], q);
    }
    assert.match(readFileSync(new URL('app.css', at), 'utf8'), /\.is-coming > section > :not\(\.slot-h, \.cq-chips\) \{ display: none; \}/);
  });
  test(dir + ' 모두 보기 opens the papers it counted: no years or open texts left from another look', () => {
    const src = readFileSync(new URL('app-find-all.js', at), 'utf8'), press = /box\.addEventListener\('click', (\(e\) => \{.*\})\);/.exec(src)[1];
    const S = {pk: 'BOOK', ks: 'new', nar: {q: '손실보상', years: '5', open: true}}, gone = [];
    Function('S', 'srcGo', 'q', 'return ' + press)(S, (k) => gone.push(k), '손실보상')({target: {closest: () => ({dataset: {of: 'papers'}})}});
    assert.deepEqual([S, gone], [{pk: 'ARTICLE', ks: 'rel', nar: null}, ['papers']]);
  });
  test(dir + ' what can be read, for a whole answer, is what each row says of itself', async () => {
    const papers = await import(new URL('papers.js', at)), art = (n) => 'ART00000000' + n;
    const {openIds, paperAccess, readable} = await loadShelf(at, 'app-paper-sheet.js', {journalPage, papers, kciJn: (x) => x.j, kciPub: (x) => x.p});
    const data = {pdf: {}, kci: {[art(1)]: '2026-12-01', [art(2)]: '2026-12-01', [art(3)]: '2026-12-02'}, kciPreview: {[art(2)]: '2026-12-02', [art(3)]: '2026-12-01', [art(4)]: '2026-12-01', [art(5)]: '2026-12-01'},
      kpla: {[art(5)]: '14533452'}, official: {[art(6)]: ['korcla', '1234567', '1'], [art(8)]: ['sila', '3261', '1']}, jams: {}};
    const {also, not, journal} = openIds(data);
    for (const [n, j, p, open, y = '2026'] of [[1, '가상법학', '가상학회', false], [2, '가상법학', '가상학회', false], [3, '가상법학', '가상학회', false], [4, '가상법학', '가상학회', true], [5, '공법연구', '한국공법학회', false, '2003'], [6, '상사법연구', '한국상사법학회', false], [7, '가상법학', '가상학회', true], [8, '서울국제법연구', '서울국제법연구원', false], [9, '공법연구', '한국공법학회', false]]) {
      const x = {id: art(n), j, p, open, o: '1', t: '가상의 연구', y};
      assert.equal(journal(x) || (open || also.has(x.id)) && !not.has(x.id), readable(paperAccess(x, data)), String(n));
    }
    assert.equal(openIds(data).also, also);
  });
  // (a new kind of official link that names a page and no file would be counted as one that can be read)
  test(dir + ' … and of every paper of the index', async () => {
    const papers = await import(new URL('papers.js', at)), data = JSON.parse(readFileSync(new URL('../1502/kci/sources.json', import.meta.url)));
    const {openIds, paperAccess, readable} = await loadShelf(at, 'app-paper-sheet.js', {journalPage, papers, kciJn: (x) => x.j, kciPub: (x) => x.p});
    const { plainTitle } = await import(new URL('naming.js', at)), early = await import(new URL('early-papers.js', at)); early.read(JSON.parse(readFileSync(new URL('../1502/kci/early.json', import.meta.url))));
    const {also, not, journal} = openIds(data), ix = JSON.parse(published('index.json')), wrong = [];
    // (order.bin: runs of the rows that stand. A row written anew leaves its old self in its place, for nobody to read)
    const stands = new Set(), runs = published('order.bin'); let read = 0;
    const next = () => { let v = 0, by = 1; for (;;) { const c = runs[read++]; v += (c & 127) * by; if (c < 128) return v; by *= 128; } };
    while (read < runs.length) for (let first = next(), many = next(); many--; first++) stands.add(first);
    assert.equal(stands.size, ix.n);
    let n = 0, slot = -1;
    for (let b = 0; b * ix.block < ix.slots; b++) for (const line of published(`m/${b}.tsv`).toString().split('\n')) {
      const [id, o, j, ym, v, i, fp, lp, open, , , a, t] = line.split('\t');
      if (line) slot++;
      if (!ix.journals[j]) continue;   // (a place kept for a paper that is gone)
      const [jn, p, , sere] = ix.journals[j], x = {id, o, j: jn, p, journal: jn, publisher: p, sere, y: ym.slice(0, 4), v, i, fp, lp, open: open === '1', a: a.split('·'), t};
      n++;
      // (a paper without a KCI number: marked where the app knows a free page of its own text, by the title it shows — kciq.js rowFrom)
      if (!id) { if (stands.has(slot) && x.open !== !!early.earlyPaper({t: plainTitle(t), a: x.a, y: x.y, v, i, fp, journal: jn, publisher: p})) wrong.push(t); continue; }
      if ((!!id && journal(x) || (x.open || also.has(id)) && !not.has(id)) !== readable(paperAccess(x, data))) wrong.push(id);
    }
    assert.ok(n > 100000); assert.deepEqual(wrong, []);
  });
  test(dir + ' the chosen order, kind and journal are said, and keep the cursor when drawn anew', async () => {
    const button = (dataset) => ({dataset, focus() { document.activeElement = this; }});
    let col = [button({ks: 'rel'}), button({ks: 'new'}), button({jpick: "가'나\u0001다"})];
    const document = {activeElement: null, querySelector: () => null, querySelectorAll: () => []};
    const papers = await import(new URL('papers.js', at));
    const {ppHeld, ppSortsHtml, ppNarHtml} = await loadShelf(at, 'app-papers-find.js', {document, papers}, {expose: ['ppHeld', 'ppSortsHtml', 'ppNarHtml']});
    const box = {contains: (x) => col.includes(x), querySelectorAll: () => col.filter((x) => Object.keys(x.dataset)[0] === now)};
    let now;
    for (const [k, i] of [['ks', 1], ['jpick', 2]]) {
      now = k; col[i].focus(); const back = ppHeld(box);
      col = col.map((x) => button({...x.dataset})); document.activeElement = null; back();
      assert.equal(document.activeElement, col[i]);
    }
    document.activeElement = button({ks: 'new'}); const other = document.activeElement; ppHeld(box)(); assert.equal(document.activeElement, other);
    assert.match(ppSortsHtml('new', true), /data-ks="new"[^>]*aria-pressed="true"/); assert.equal(ppSortsHtml('new', true).match(/"true"/g).length, 1);
    const bar = ppNarHtml('', '', {}); assert.match(bar, /<option value="" selected>모든 자료</); assert.doesNotMatch(bar, />전체</);
  });
  test(dir + ' offline is said as that, with and without papers on screen', async () => {
    const navigator = {onLine: false}, pfind = await import(new URL('pfind.js', at));
    const {ppScope, ppTrouble, ppWhyNone} = await loadShelf(at, 'app-papers-find.js', {navigator, pfind, api: {isOffline: () => false}}, {expose: ['ppTrouble']});
    const v = (idx) => { const s = {kci: {state: 'err', err: {}}, nanet: {state: 'err', err: {}}, idx: {state: idx, base: 'idx'}}; return {f: {}, srcs: Object.values(s), state: (k) => s[k]}; };
    assert.equal(ppScope(v('err'), new Set()), '오프라인');
    assert.equal(ppTrouble(v('err'), true).text, '받아 둔 논문만 표시합니다');
    assert.match(ppTrouble(v('err')).text, /연결되면 검색할 수 있습니다/);
    assert.match(ppTrouble(v('ok'), true).text, /모아 둔 논문에서만/); assert.match(ppWhyNone(v('ok')), /^검색 결과가 없습니다 · .*모아 둔 논문에서만/); assert.doesNotMatch(ppWhyNone(v('err')), /결과가 없습니다/);   // (none among those kept is said as none)
    navigator.onLine = true; assert.equal(ppScope(v('ok'), new Set()), '모아 둔 논문 · 국회도서관\u2060·KCI 빠짐');
    const thin = {...v('ok'), f: {thin: true}, srcs: [], state: (k) => ({state: k === 'idx' ? 'ok' : 'none'})}; assert.deepEqual([ppScope(thin, new Set()), ppTrouble(thin, true).text], ['모아 둔 논문 · 모아 둔 논문 일부 빠짐', '모아 둔 논문 일부에 닿지 않아 빠졌습니다']);   // (a file of the index did not come)
    // (which source is out, and why, in full words; a source whose use for today is up is not one out of reach)
    const one = (kci, nanet = {state: 'ok'}) => { const s = {kci, nanet, idx: {state: 'ok'}}; return {f: {}, srcs: Object.values(s), state: (k) => s[k]}; }, busy = {state: 'err', err: {code: 'busy'}};
    assert.equal(ppTrouble(one({state: 'err', err: {}}), true).text, 'KCI에 닿지 않아 빠졌습니다'); assert.equal(ppTrouble(one({state: 'ok'}), true), null);
    assert.equal(ppTrouble(one(busy), true).text, 'KCI는 오늘 이용량이 다 차서 빠졌습니다 · 자정 뒤 다시 포함됩니다'); assert.equal(ppScope(one(busy), new Set()), '국회도서관 · 모아 둔 논문 · KCI 빠짐');
  });
  test(dir + ' a society is opened at its search, never at its front door', async () => {
    const papers = await import(new URL('papers.js', at));
    const {publisherRoute, societyButton, boardSearch} = await loadShelf(at, 'app-paper-sheet.js', {journalPage, papers, kciJn: (x) => x.j, kciPub: (x) => x.p}, {expose: ['societyButton', 'boardSearch']});
    const x = {id: 'ART000000001', t: '가상의 연구', open: false}, search = /\.jams\.or\.kr\/co\/com\/EgovMenu\.kci\?s_url=\/po\/search\/poArtiSear\.kci&s_MenuId=MENU-000000000051000(&accnId=AC\d{10})?$/;
    for (const [j, p, host, sere] of [['미국헌법연구', '미국헌법학회', 'acla'], ['부동산경영', '한국부동산경영학회', 'krebs'], ['법학논총', '조선대학교법학연구원', 'chosunlaw', 'SER000000827']]) {
      const way = publisherRoute({...x, j, p, sere}), {url} = way.site || way; assert.match(url, search, j); assert.ok(url.startsWith(`https://${host}.`), j);
    }
    // the pages the owner gave stand for the whole journal: the button is there, whether or not KCI has answered
    for (const [j, p, host] of [['언론과 법', '(사)한국언론법학회', 'klep.or.kr'], ['노동법포럼', '노동법이론실무학회', 'sltp.jams.or.kr'], ['법과정책연구', '한국법정책학회', 'kalp.or.kr'], ['조세법연구', '한국세법학회', 'tax-asso.or.kr'], ['법학논총', '조선대학교 법학연구원', 'chosunlaw.jams.or.kr']]) {
      const way = publisherRoute({...x, j, p}), route = way?.site || way;
      assert.ok(route?.free && new URL(route.url).hostname === host, j); assert.match(societyButton({word: 'closed', route, target: null}, x), />학회에서 검색<|>발행처에서 검색</, j);
    }
    assert.match(societyButton({word: '', route: publisherRoute({...x, id: '', j: '언론과 법', p: ''}), target: null}, x), />학회에서 검색</);   // (KCI's yearly list names no publisher)
    assert.equal(publisherRoute({...x, j: '법학논총', p: '법학연구원'}), undefined);   // (which school's is not known)
    assert.doesNotMatch(readFileSync(new URL('app-paper-sheet.js', at), 'utf8') + readFileSync(new URL('journal-pages.js', at), 'utf8'), /jmMain\.kci/);
    // (the button reads as the list's does; a page of issues by its own name)
    const button = (route, y = x) => societyButton({word: 'closed', route, target: null}, y);
    assert.match(button(publisherRoute({...x, j: '미국헌법연구', p: '미국헌법학회'})), /title="제목 복사 · 미국헌법학회 원문 공개 사이트" data-title-copy>학회에서 검색</);
    assert.match(button(publisherRoute({...x, j: '홍익법학', p: '법학연구소'})), /title="제목 복사 · 홍익법학 검색" data-title-copy>발행처에서 검색</);
    assert.match(button(null, {...x, j: '중국법연구', p: '한중법학회'}), /data-title-copy="page">eArticle</);
    // (a board takes the title once it has been seen to answer; none has yet)
    const board = 'http://toji.or.kr/bbs/board.php?bo_table=menu03_02', on = {'toji.or.kr/menu03_02': 1};
    assert.equal(boardSearch(board, '가상의 토지 이용 제한'), board);
    const asked = (t) => new URL(boardSearch(board, t, on)).searchParams;
    assert.deepEqual(['bo_table', 'sop', 'sfl', 'stx'].map((k) => asked('가상의 토지 이용 제한에 관한 연구 - 부제를 중심으로 -').get(k)), ['menu03_02', 'and', 'wr_subject', '가상의 토지 이용']);
    assert.equal(asked('“가상”의 土地 이용·제한 규정에 관한 연구').get('stx'), '규정에 관한 연구');
    assert.equal(boardSearch(board, '土地', on), board);
    for (const url of ['http://www.kfla.or.kr/__comBoard/bbs/board.php?bo_table=groupPublish', 'https://klea.ne.kr/papers/paper/']) assert.equal(boardSearch(url, '가상의 연구', {'kfla.or.kr/groupPublish': 1}), url);
  });
}

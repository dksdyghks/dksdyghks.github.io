import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync, readdirSync} from 'node:fs';
import {loadShelf} from './lib-module-harness.mjs';
// 자료 검색's head and frame: the box and the kinds in the bar, under it what was asked and what is told of the answer beside the answer; a paper's title and
// its subtitle, who wrote it and where; the sections of an answer to go to. Invented rows.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const node = (cls = '') => {
  const on = new Set(cls.split(' ').filter(Boolean));
  return {textContent: '', hidden: false, innerHTML: '', onclick: 1, onchange: 1, kids: {}, get className() { return [...on].join(' '); }, set className(c) { on.clear(); for (const x of c.split(' ')) on.add(x); },
    classList: {add: (x) => on.add(x), remove: (x) => on.delete(x), contains: (x) => on.has(x), toggle: (x, y) => (y ? on.add(x) : on.delete(x))}, on};
};
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = new URL(dir + '/', import.meta.url), read = (f) => readFileSync(new URL(f, at), 'utf8');
  test(dir + ' one frame for the four kinds: the question, what is told of it, its answer; no box of its own', async () => {
    const {frameHtml} = await loadShelf(at, 'app-law-screens.js', {}, {expose: ['frameHtml']});
    for (const h of [frameHtml('law'), frameHtml('papers')]) {
      const order = ['law-cols', 'law-side', 'law-q', 'law-told', 'law-body'].map((c) => h.search(new RegExp(`class="${c}[ "]`)));
      assert.ok(order.every((x, i) => x > (i ? order[i - 1] : -1)), order.join());
      assert.equal(h.match(/<h1/g).length, 1); assert.doesNotMatch(h, /<input|<button|<svg|class="find/);
    }
    assert.match(frameHtml('papers'), /class="law-body pp-body"/);
  });
  /* On an iPhone what is written in the scrolling answers and only placed over the bar is cut off as soon as they are long
     enough to scroll (12.24: 전체 showed 논문 · 판례 · 법령, the long list of 논문 lost them). So there is one switch, in the bar itself. */
  test(dir + ' the box, the four kinds and the arrows are written once, for the bar; no part writes a box of its own outside a sheet', () => {
    const shell = read('app-shell.js'), bar = shell.slice(shell.indexOf('<header class="bar">'), shell.indexOf('</header>')), rest = shell.slice(shell.indexOf('</header>'));
    for (const c of ['find', 'hd-kinds', 'hd-acts', 'hd-steps', 'hd-line']) assert.equal(bar.split(`class="${c}"`).length, 2, c);
    assert.match(bar, /hd-steps">\$\{stepsHtml\(\)\}<\/div>/); assert.ok(bar.indexOf('hd-steps') < bar.indexOf('hd-left') && bar.indexOf('hd-steps') < bar.indexOf('class="find'), 'the three before the name and the box');
    assert.match(rest, /<section class="content"><\/section>\s*<div class="names" hidden><\/div>\s*<\/main>/);   // (the list under the box: beside the scroller, not in it)
    for (const f of readdirSync(at).filter((x) => /^app.*\.(?:js|css)$/.test(x))) { const t = read(f); assert.doesNotMatch(t, /law-find|law-top|law-sugg|mm-find|\bpagers\b/, f); if (!['app-steps.js', 'app-memo-view.js', 'app.css'].includes(f)) assert.doesNotMatch(t, /class="src-sw|data-src="/, f); }
  });
  // 검색's head: whose the box is, the kinds, the arrows (app-steps.js), over the real box (app-head.js)
  const headOf = async (kind, {phone = false, words = ''} = {}) => {
    const b = (k) => { const n = node(), at2 = {}; return Object.assign(n, {dataset: {src: k}, at2, setAttribute: (x, v) => { at2[x] = v; }, removeAttribute: (x) => { delete at2[x]; }}); };
    const all = ['all', 'papers', 'cases', 'law'].map(b), S = {view: {kind}, aq: words, pq: words, cq: words, lq: words}, own = {}, has = {}, did = [], inp = {value: '집회의 자유', blur: () => did.push('blur')}, isKind = (k) => ['all', 'papers', 'cases', 'law'].includes(k);
    const part = await loadShelf(at, 'app-steps.js', {S, kciq: {}, I: {back: '<svg/>'}, SRC: [['all', '전체'], ['papers', '논문'], ['cases', '판례'], ['law', '법령']], isSrc: isKind, narrow: () => phone, $: () => inp, document: {querySelectorAll: (q) => (q.includes('data-src') ? all : [])}, history: {state: null}, names: {}, setAttr: (n, k, v) => (v == null ? n.removeAttribute(k) : n.setAttribute(k, v)),
      boxFor: (o) => Object.assign(own, o), headFor: (h) => { for (const k of Object.keys(has)) delete has[k]; Object.assign(has, h); }, paperRef: (v) => (/^ART/.test(v) ? v : ''), worded: (v) => /[가-힣]/.test(v), remember: (q) => did.push('kept ' + q), asAsked: () => did.push('as asked'),
      askPapers: (v, how) => { S.pq = v; did.push(`papers ${v} ${how}`); }, askLaw: (v, how) => { S.lq = S.cq = S.aq = v; did.push(`law ${v} ${how}`); }, lawQ: () => ({all: S.aq, cases: S.cq, law: S.lq})[S.view.kind], srcGo: (...a) => did.push(a)});
    part.srcHead();
    return {...part, S, all, own, has, did, press: (k) => has.press({target: {closest: (q) => (k && q === '[data-src]' ? {dataset: {src: k}} : null)}})};
  };
  test(dir + ' the kind asked for is marked, and pressing another takes the words of the box on screen with it', async () => {
    const h = await headOf('all'); h.S.view.kind = 'papers'; h.srcHead();
    assert.deepEqual(h.all.map((x) => [x.on.has('on'), x.at2['aria-current']]), [[false, undefined], [true, 'true'], [false, undefined], [false, undefined]]);
    h.press(null); h.press('papers'); assert.deepEqual(h.did, []);
    h.press('all'); assert.deepEqual(h.did, ['blur', ['all', '집회의 자유', true]]);
    assert.deepEqual([...h.has.kinds.matchAll(/>([^<]+)</g)].map((m) => m[1]), ['전체', '논문', '판례', '법령']);
  });
  test(dir + ' the head and the answers go by the room of the main part, never by the window: 원고 beside narrows both at once; letters in the box are 16', () => {
    // each rule with the conditions it stands under
    const css = read('app.css').replace(/\/\*[^]*?\*\//g, ''), under = [], rules = [];
    for (const [, sel, end] of css.matchAll(/([^{};]*)([{};])/g)) { if (end === '{') under.push(sel.trim()); else if (end === '}') under.pop(); if (end === '{' && !sel.trim().startsWith('@')) rules.push([sel.trim(), under.slice(0, -1).filter((x) => x.startsWith('@')).join(' ')]); }
    const of = (re) => rules.filter(([sel]) => re.test(sel)).map((x) => x[1]), wide = of(/^\.(?:bar|hd-left|hd-line|hd-acts|names)$|\.names$|\.law-cols$/).filter((x) => /min-width/.test(x));
    assert.ok(wide.length > 3, String(wide.length)); for (const x of wide) assert.match(x, /@container hd/, x);
    assert.match(css, /\.main \{[^}]*container: hd \/ inline-size/); assert.match(css, /\.bar \.find input \{[^}]*font-size: (?:max\()?16px/);
  });
  test(dir + ' the three arrows are the bar\'s own, alike on every screen: 검색 puts only its four kinds beside the box', async () => {
    for (const phone of [false, true]) for (const kind of ['all', 'papers', 'cases', 'law']) assert.deepEqual(Object.keys((await headOf(kind, {phone})).has), ['kinds', 'press']);
  });
  test(dir + ' each kind waits its own time while one types, none for an empty box or a paper pasted; only what is meant is kept', async () => {
    const waits = []; for (const kind of ['papers', 'law', 'cases', 'all']) { const {own} = await headOf(kind); waits.push(own.wait('집회', false)); assert.deepEqual([own.wait('', false), own.wait('ART1', true), own.id], [0, 0, kind]); }
    assert.ok(waits.every((x, i) => !i || x > waits[i - 1]), waits.join());
    const h = await headOf('papers', {words: '집회'}); assert.equal(h.own.undo(), '집회'); h.own.typing('결사'); assert.deepEqual(h.did.splice(0), ['papers 결사 typing']);
    h.own.ask('결사의 자유'); assert.deepEqual(h.did.splice(0), ['papers 결사의 자유 push', 'kept 결사의 자유']); h.own.ask('“'); assert.deepEqual(h.did.splice(0), ['papers “ push']);
    Object.assign(h.S, {pk: 'BOOK', ks: 'new'}); h.own.clear(); assert.deepEqual([h.did.splice(0), h.S.pk, h.S.ks], [['as asked', 'papers  push'], 'ARTICLE', 'rel']);
    h.S.pq = '집회'; h.srcHead(); assert.equal(h.own.words, '집회', 'back on the answer: the box says its question');
  });
  test(dir + ' the question is set beside its answer once (a journal\'s name as its title), dimmed on its way out, and gone on a first screen', async () => {
    const h = node(), told = node(), cols = Object.assign(node('law-cols'), {querySelectorAll: () => [h, told]});
    const {setAsked, staleAsked} = await loadShelf(at, 'app-law-screens.js', {$: (s) => (s === 'h1' ? h : told)}, {expose: ['setAsked', 'staleAsked']});
    setAsked(cols, '과잉금지원칙'); assert.deepEqual([h.textContent, h.hidden, cols.on.has('at-home')], ['과잉금지원칙', false, false]);
    told.textContent = '12편'; setAsked(cols, '과잉금지원칙'); assert.equal(told.textContent, '12편');   // (the same question: what is told of it stays)
    staleAsked(cols); assert.ok(h.on.has('is-stale') && told.on.has('is-stale'));
    setAsked(cols, '집회의 자유에 대한 제한과 그 한계에 관한 연구'); assert.deepEqual([told.textContent, told.onclick, h.on.has('is-stale'), told.on.has('is-stale')], ['', null, false, false]);
    setAsked(cols, '가상법학', 'law-name'); assert.deepEqual([h.className, h.textContent, h.hidden], ['law-name', '가상법학', false]);
    setAsked(cols, '가상법학'); assert.equal(h.className, 'law-q');   // (the same words asked: a question again)
    setAsked(cols, ''); assert.deepEqual([h.hidden, cols.on.has('at-home')], [true, true]);
  });
  test(dir + ' a subtitle after its title in a lighter hand, what is marked after both; nothing written by others is read as markup', async () => {
    const papers = await import(new URL('papers.js', at)), {titleHtml, byLine} = await loadShelf(at, 'app-kci.js', {esc, papers}, {expose: ['titleHtml', 'byLine']});
    assert.equal(titleHtml('집회의 자유의 제한 - 옥외집회를 중심으로 -'), '집회의 자유의 제한<i class="pp-sub">\u00a0— 옥외집회를 중심으로</i>');
    assert.equal(titleHtml('집회의 자유의 제한 ― 옥외집회를 중심으로 ―', ' <em>책장</em>'), '집회의 자유의 제한<i class="pp-sub">\u00a0— 옥외집회를 중심으로</i> <em>책장</em>');
    assert.equal(titleHtml('한·미 비교 연구', '!'), '한·미 비교 연구!');
    assert.equal(titleHtml('<b>제목</b> - <i>부제</i> -'), '&lt;b&gt;제목&lt;/b&gt;<i class="pp-sub">\u00a0— &lt;i&gt;부제&lt;/i&gt;</i>');
    assert.equal(titleHtml('가상의 연구 : 이론과 쟁점', '', (s) => `[${s}]`), '[가상의 연구]<i class="pp-sub">\u00a0: [이론과 쟁점]</i>');   // (a sheet writes the numbers in it as links)
    assert.equal(titleHtml('가상의 연구 : 부제'), '가상의 연구\u00a0: 부제');   // (two letters are no subtitle)
    assert.equal(byLine('가<나>', ['가상법학 제1호', '', '2026. 1.']), '<em class="pp-by">가&lt;나&gt;</em><i class="pp-cut"></i>가상법학 제1호\u00a0·\u00a02026. 1.');   // (no line begins or ends with the dot)
    assert.equal(byLine('', ['가상법학']), '가상법학');
    // (a date, a bracket and what is written on to it, the years a paper spans: never parted at the end of a line)
    const unbroken = Function(`${/const unbroken = .*/.exec(readFileSync(new URL('app.js', at), 'utf8'))[0]}; return unbroken`)();
    assert.equal(unbroken('헌법재판소 2023. 8. 31. 2019헌바1(병합) 결정: 1. 가상'), '헌법재판소 2023.\u00a08.\u00a031. 2019헌바1(병합) 결정: 1. 가상');
    assert.equal(unbroken('「가상법」의 연구 — 1948. 7.–2025'), '「가상법」\u2060의 연구\u00a0— 1948.\u00a07.–2025'); assert.equal(unbroken('12–34면'), '12–\u206034면'); assert.equal(unbroken(null), ''); assert.equal(byLine('저자', []), '<em class="pp-by">저자</em>');
  });
  test(dir + ' 전체 shows of an abstract one line, and only where it says what the title does not', async () => {
    const papers = await import(new URL('papers.js', at)), pfind = await import(new URL('pfind.js', at));
    const {ppRow, saidBelow} = await loadShelf(at, 'app-papers-find.js', {esc, papers, pfind, kciq: {bare: (w) => w.replace(/의$/, '')}, matchingFile: () => null, kciIssue: () => '제1호', kciWhen: () => '2026. 1.', kciHouse: () => '', byLine: () => '', titleHtml: esc, favX: () => null, favOf: () => null, favKey: () => null, paperShortcut: () => ''},
      {expose: ['ppRow', 'saidBelow']});
    const r = {n: 1, t: '집회의 자유와 그 제한', a: ['홍길동'], journal: '가상법학', kind: 'ARTICLE', ab: '이 글은 옥외집회 금지의 요건을 다룬다. 집회의 자유를 제한할 때에는 과잉금지원칙을 지켜야 한다.'};
    const row = (q, brief, x = r) => /<span class="pp-ab lrow-end">(.*?)<\/span>/.exec(ppRow(x, new Map(), () => null, 'ARTICLE', q, brief))?.[1] ?? '';
    assert.deepEqual(saidBelow(r, '집회의 자유 과잉금지'), ['과잉금지']); assert.deepEqual(saidBelow({t: r.t}, '과잉금지'), []);
    assert.equal(row('집회의 자유', true), ''); assert.match(row('집회의 자유 과잉금지', true), /^… [^<]{0,16}<mark>과잉금지<\/mark>원칙/);   // (the word early in the line, where one line still shows it)
    assert.match(row('집회의 자유', false), /<mark>집회<\/mark>|<mark>집회의<\/mark>/); assert.equal(row('과잉금지', true, {...r, ab: ''}), ''); assert.equal(row('집회', false, {...r, ab: ' . '}), '');   // (KCI's '.' for none)
    // (where the words stand together, else where the one said least stands; a keyword said nowhere else, by name)
    const long = {...r, t: '가상의 제목', ab: '가상법은 넓게 적용된다. ' + '그 밖의 여러 사정을 살핀다. '.repeat(12) + '가상법의 명확성은 다투어진다. ' + '맺는다. '.repeat(20) + '가상법은 고쳐야 한다. 비례성도 본다.', kw: ['가상법', '죄형 균형성', '형평<b>']};
    assert.match(row('가상법 명확성', false, long), /^….*<mark>가상법<\/mark>의 <mark>명확성<\/mark>은/); assert.match(row('가상법 비례성', false, long), /<mark>비례성<\/mark>도 본다\.$/);
    assert.match(row('가상법 죄형균형성', false, long), /^주제어 <mark>죄형 균형성<\/mark>\u00a0· <mark>가상법<\/mark>은 넓게/); assert.equal(row('균형성', true, long), '주제어 죄형 <mark>균형성</mark>');
    assert.match(row('비례성 죄형균형성', true, {...long, ab: '여러 가상의 사정을 하나하나 차례로 살펴본다. 그 가상의 비례성을 본다.'}), /^주제어 <mark>죄형 균형성<\/mark>\u00a0· … <mark>비례성<\/mark>/);   // (after a keyword, where one line has little room left, at the word itself)
    assert.equal(row('형평', false, {...long, ab: ''}), '주제어 <mark>형평</mark>&lt;b&gt;'); assert.equal(row('가상법', false, {...long, t: '가상법', ab: ''}), '');
    assert.doesNotMatch(row('과잉금지', true, {...r, ab: '과잉금지 <img src=x onerror=1>'}), /<img/);
    // (it begins at a word's head, and where the word asked stands near the end, early enough to fill its two lines)
    const plain = (x) => row('비례성', false, {...long, ab: x, kw: []}).replace(/<[^>]*>/g, ''), much = '여러 가상의 사정을 하나하나 차례로 살펴본다. '.repeat(20);
    for (const x of [much + '끝으로 비례성을 본다.', much + '비례성을 본다. ' + much]) { const said = plain(x); assert.match(said, /^… /); assert.ok(said.includes('비례성') && said.length >= 118, said); assert.ok(x.includes(' ' + said.slice(2, 40)), said); }
  });
  test(dir + ' every row keeps one line of its own clear for what is pressed beside it, the last one', async () => {
    const papers = await import(new URL('papers.js', at)), cases = await import(new URL('cases.js', at)), env = {esc, papers, cases, unbroken: (s) => String(s || ''), matchingFile: () => null, paperShortcut: () => '', favX: () => null, favOf: () => null, favKey: () => null, laws: await import(new URL('laws.js', at)), kciq: {bare: (w) => w}, pfind: {gradeOf: () => ''}, naming: await import(new URL('naming.js', at))};
    const {ppRow, kciRow, lawRow, defRow} = await loadShelf(at, ['app-papers-find.js', 'app-kci.js', 'app-law-screens.js'], env, {expose: ['ppRow', 'lawRow', 'defRow']});
    const p = {n: 1, t: '가상의 제목', a: ['홍길동'], journal: '가상법학', kind: 'ARTICLE', y: '2026'}, k = {id: 'ART900000001', t: '가상의 제목', a: ['홍길동'], j: '가상법학', y: '2026', m: '1', ab: '가상의 초록'}, hj = {no: '2012헌가1', name: '가상 사건', date: '2015. 1. 2.', result: '합헌'};
    const rows = {paper: ppRow(p, new Map(), () => null, 'ARTICLE', '제목'), 'paper with its abstract': ppRow({...p, ab: '제목을 다룬다'}, new Map(), () => null, 'ARTICLE', '제목'), month: kciRow(k, {}), 'month with its abstract': kciRow(k, {}, {snip: true}),
      decision: lawRow.hj(hj), 'decision with its passage': lawRow.hj({...hj, says: {title: '가상', topic: '', text: '가상의 글', op: '', ophead: '', forms: ['가상']}}), judgment: lawRow.court({no: '2015다1', name: '가상 사건', date: '2015. 1. 2.', court: '대법원'}), article: defRow({law: '가상법', art: 3, sub: 0, sentence: '가상의 뜻'})};
    for (const [name, html] of Object.entries(rows)) {   // (the parts of the row one under another: the last of them, and no other)
      // (a paper's row is a .lrow of its own with the title button in it — HTML allows a button no focusable content)
      const start = html.indexOf('class="lrow pp-row"');
      const body = start >= 0 ? html.slice(html.indexOf('>', start) + 1, html.indexOf('</div>', start)) : /<button[^>]*class="lrow[^>]*>(.*?)<\/button>/s.exec(html)[1];
      let deep = 0; const lines = []; for (const [tag, end] of body.matchAll(/<(\/?)\w+[^>]*>/g)) if (end) deep--; else if (!deep++) lines.push(tag);
      assert.deepEqual(lines.map((x) => x.includes('lrow-end')), lines.map((_, i) => i === lines.length - 1), name);
    }
    // (#08) the title is a button of its own: nothing pressable (tabindex, role, a link) stands inside it
    for (const name of ['paper', 'paper with its abstract']) {
      const html = rows[name], title = /<button[^>]*class="pp-go"[^>]*>(.*?)<\/button>/s.exec(html)?.[1] ?? '';
      assert.match(title, /<b>/, name + ': the title button holds the title');
      assert.doesNotMatch(title, /tabindex|role=|data-jn|<button|<a\b/i, name + ': nothing focusable inside the title button');
      assert.doesNotMatch(html, /<button[^>]*class="lrow pp-row/s, name + ': no button wraps the journal link');
    }
  });
  test(dir + ' a title in two, however its subtitle is written; words with a dash of their own stay whole, and no letter is lost', async () => {
    const {titleParts} = await import(new URL('papers.js', at)), two = (t) => { const r = titleParts(t); return r.sub ? [r.main, r.sub] : r.main; };
    for (const t of ['집회의 자유의 제한 - 옥외집회를 중심으로 -', '집회의 자유의 제한- 옥외집회를 중심으로 -', '집회의 자유의 제한-옥외집회를 중심으로-', '집회의 자유의 제한 ― 옥외집회를 중심으로', '집회의 자유의 제한 –옥외집회를 중심으로–', '집회의 자유의 제한 : 옥외집회를 중심으로', '집회의 자유의 제한: 옥외집회를 중심으로'])
      assert.deepEqual(two(t), ['집회의 자유의 제한', '옥외집회를 중심으로'], t);
    for (const t of ['A-B 규범의 비교', '2020-2025년의 판례', '코로나-19와 기본권', '한-미 자유무역협정의 해석', '의약품의 Off-Label-Use에 관한 고찰', '민법 제3조(권리능력 - 태아)의 해석']) assert.equal(two(t), t);   // (a dash within a word or within brackets)
    assert.equal(two('집회의 자유의 제한 -'), '집회의 자유의 제한');   // (a dash that only closes)
    assert.deepEqual(two('의약품의 Off-Label-Use에 관한 고찰- 독일의 논의를 중심으로 -'), ['의약품의 Off-Label-Use에 관한 고찰', '독일의 논의를 중심으로']);
    assert.deepEqual(two('유럽연합 지침(Richtlinie - III)의 해석 - 가상의 부제 -'), ['유럽연합 지침(Richtlinie - III)의 해석', '가상의 부제']);
    // every title of the index: what is shown holds every letter, and the two parts are never empty words
    const bare = (s) => s.replace(/[-‐‑–—―−－─\s:：]/g, ''), m = new URL('../1502/kciq/m/', import.meta.url), bad = []; let n = 0;
    if (dir === 'site/shelf') for (const f of readdirSync(m)) for (const l of readFileSync(new URL(f, m), 'utf8').split('\n')) {
      const t = l.split('\t')[12]; if (!t) continue; n++;
      const r = titleParts(t); if (bare(r.main + r.sub) !== bare(t) || !r.main || (r.sign && r.sub.length < 3)) bad.push(t);
    }
    if (dir === 'site/shelf') { assert.ok(n > 100000); assert.deepEqual(bad, []); }
  });
  test(dir + ' every part the frame draws has its place in the style, and nothing of the old one is left', () => {
    const css = read('app.css'), js = ['app-papers-find.js', 'app-law-screens.js', 'app-find-all.js', 'app-draw.js', 'app-settings.js', 'app-ui.js', 'app-bills.js'].map(read).join('\n');
    for (const c of ['law-cols', 'law-side', 'law-q', 'law-told', 'law-idx', 'pp-bar', 'pp-n', 'pp-sub', 'pp-by', 'pp-cut', 'pp-nar', 'pp-js', 'pp-only', 'of-one', 'of-all', 'to-file', 'to-page', 'at-home', 'src-sw', 'names', 'nm-h', 'nm-row', 'nm-x']) assert.match(css, new RegExp(`\\.${c}(?![\\w-])`), c);
    for (const c of ['rc-sec', 'rc-item', 'rc-list', 'rc-clear', 'pp-self', 'pp-kh', 'pp-kinds', 'pp-opts', 'pp-fade', 'pp-day']) { assert.doesNotMatch(css, new RegExp(`\\.${c}(?![\\w-])`), c); assert.doesNotMatch(js, new RegExp(`\\b${c}\\b`), c); }
    assert.doesNotMatch(js, /:scope > \.(?:law|pp)-body/);   // (the answer is within .law-cols now)
  });
}

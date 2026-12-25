// The head's one search box (app-head.js) and 책장's search as a place of the history (app-search.js, app-ui.js): one element and one
// set of listeners for every screen; what is asked, when, and of whom; ×, Esc, Enter; the words after a step back. Invented words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

const noop = () => {};
function clock() {   // (the module's timers, run by the test)
  let now = 0, n = 0; const due = new Map();
  return { setTimeout: (f, ms = 0) => { due.set(++n, { f, at: now + ms }); return n; }, clearTimeout: (k) => due.delete(k),
    rest(ms) { for (const end = now + ms; ;) { const next = [...due].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) { now = end; return; } due.delete(next[0]); now = next[1].at; next[1].f(); } } };
}
function node(document, o = {}) {
  const ears = {}, attrs = {}, on = new Set();
  const n = { attrs, on, hidden: false, offsetParent: {}, innerHTML: '', firstElementChild: null, addEventListener: (t, f) => (ears[t] ||= []).push(f), ears,
    classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)) }, setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => attrs[k] ?? null, hasAttribute: (k) => k in attrs, removeAttribute: (k) => { delete attrs[k]; },
    say: (t, e = {}) => { const ev = { type: t, currentTarget: n, target: n, preventDefault() { ev.stopped = true; }, ...e }; (ears[t] || []).forEach((f) => f(ev)); return !!ev.stopped; },
    focus() { if (document.activeElement === n) return; document.activeElement = n; n.say('focus'); }, blur() { if (document.activeElement !== n) return; document.activeElement = null; n.say('blur'); }, ...o };
  return n;
}
const setAttr = (n, k, v) => (v == null ? n.removeAttribute(k) : n.setAttribute(k, v));
const paint = (n, html) => { if (n.innerHTML === html) return false; n.innerHTML = html; n.drawn = (n.drawn || 0) + 1; return true; };

for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  const here = new URL(dir, import.meta.url);
  async function head(files = 'app-head.js', more = {}) {
    const document = { activeElement: null, addEventListener: noop, removeEventListener: noop, querySelector: () => null, querySelectorAll: (q) => (/ input/.test(q) ? [box] : []) }, time = clock();
    const find = node(document), box = node(document, { value: '', parentElement: find }), nodes = { '.bar .find input': box, '.bar .find': find, '.bar .find-x': node(document) }, $ = (q) => (q === '.ask' ? null : (nodes[q] ||= node(document)));
    const naming = await import(new URL('naming.js', here)), S = { q: '' };
    const m = await loadPart(here, files, { S, $, document, paint, setAttr, finePointer: () => false, ...naming, ...time, ...more });
    m.headOn();
    // (a letter as a keyboard gives it: open — the syllable is still being put together)
    const type = (v, open = false) => { if (open && !box.open) { box.open = true; box.say('compositionstart'); } box.value = v; box.say('input', { isComposing: open }); };
    const shut = () => { box.open = false; box.say('compositionend'); };
    return { m, S, $, box, find, document, rest: time.rest, type, shut, key: (key, e = {}) => box.say('keydown', { key, ...e }), x: $('.bar .find-x') };
  }
  // an owner that writes down what it is asked
  const owner = (id, did, o = {}) => ({ id, hint: id + ' 검색', words: '', wait: 200, typing: (v) => did.push(`${id} typing ${v}`), ask: (v) => did.push(`${id} ask ${v}`), clear: () => did.push(id + ' clear'), undo: () => o.words || '', ...o });

  test(dir + ' one element for every screen: its words, hint and name change with its owner, the caret and what is being written never go with a redraw', async () => {
    const h = await head(), did = [];
    h.m.boxFor(owner('책장', did)); assert.deepEqual([h.box.attrs.placeholder, h.box.attrs['aria-label'], h.find.hidden], ['책장 검색', '책장 검색', false]);
    h.box.focus(); h.type('서'); h.type('선ㄱ', true); h.m.boxFor(owner('책장', did, { words: '서' }));
    assert.deepEqual([h.box.value, h.document.activeElement === h.box], ['선ㄱ', true]);
    h.m.boxFor(owner('논문', did, { label: '논문 이름', words: '집회' })); assert.deepEqual([h.box.value, h.box.attrs['aria-label']], ['집회', '논문 이름']);
    h.box.blur(); h.m.boxFor(owner('논문', did, { words: '결사' })); assert.equal(h.box.value, '결사');
    h.m.boxFor(null); assert.deepEqual([h.find.hidden, h.box.value], [true, '']);
    for (const t of ['input', 'keydown', 'compositionend', 'blur']) assert.equal(h.box.ears[t].length, 1, t);
  });
  test(dir + ' a question begun in one screen is never asked in the next, nor after the screen was left another way', async () => {
    const h = await head(), did = [];
    h.m.boxFor(owner('책장', did)); h.box.focus(); h.type('선거'); h.m.boxFor(owner('논문', did, { words: '집회' })); h.rest(2000); assert.deepEqual([did, h.box.value], [[], '집회']);
    h.type('결사'); h.m.stopAsking(); h.m.boxFor(owner('논문', did, { words: '집회' })); h.rest(2000); assert.deepEqual([did, h.box.value], [[], '집회'], 'a step in the history, the caret still in the box');
    h.type('결'); h.type('결사', true); h.m.boxFor(null); h.rest(2000); assert.deepEqual(did, []);
  });
  test(dir + ' a whole syllable left open is asked after a longer rest, ㄱ alone is not; the same words are not asked twice', async () => {
    for (const id of ['책장', '논문', '메모']) {
      const h = await head(), did = []; h.m.boxFor(owner(id, did)); h.box.focus();
      h.type('선ㄱ', true); h.rest(3000); assert.deepEqual(did, []);
      h.type('선거', true); h.rest(599); assert.deepEqual(did, []); h.rest(1); assert.deepEqual(did, [id + ' typing 선거']);
      h.m.boxFor(owner(id, did, { words: '선거' })); h.shut(); h.rest(3000); assert.equal(did.length, 1);
      h.type('선거ㄱ'); h.rest(3000); assert.equal(did.length, 1, 'an iPhone tells of no composing: the letters say it');
      h.type('선거권'); h.rest(200); assert.deepEqual(did.slice(1), [id + ' typing 선거권']); h.type(''); h.rest(200); assert.equal(did.at(-1), id + ' typing ');
    }
    const h = await head(), did = []; h.m.boxFor(owner('논문', did, { wait: (v) => (v ? 380 : 0) })); h.type('선거'); h.rest(379); assert.deepEqual(did, []); h.rest(1); assert.equal(did.length, 1);
  });
  test(dir + ' Enter asks at once and lets go of the box; × empties it, the caret where it was; Esc brings back what stood before, once more lets go', async () => {
    const h = await head(), did = []; h.m.boxFor(owner('논문', did, { words: '집회' })); h.box.focus();
    h.type('선거', true); assert.equal(h.key('Enter', { isComposing: true }), false); h.key('Escape', { keyCode: 229 }); assert.deepEqual([did, h.box.value], [[], '선거']); h.shut();
    const s = await head(), asked = []; s.m.boxFor(owner('논문', asked)); s.box.focus();
    s.type('선ㄱ'); s.key('Enter', { keyCode: 229 }); assert.deepEqual(asked, []);
    s.type('선거'); s.key('Enter', { keyCode: 229 }); assert.deepEqual(asked, ['논문 ask 선거'], 'the Enter of Safari that closes the last syllable asks');
    assert.equal(h.key('Enter'), true); assert.deepEqual([did, h.document.activeElement], [['논문 ask 선거'], null]); h.rest(2000); assert.equal(did.length, 1);
    h.box.focus(); h.type('결사'); h.key('Escape'); assert.deepEqual([h.box.value, h.document.activeElement === h.box], ['집회', true]);
    h.key('Escape'); assert.equal(h.document.activeElement, null); h.rest(2000); assert.equal(did.length, 1);
    assert.equal(h.x.say('mousedown'), true, 'a press on it moves no caret'); h.type('결'); h.x.say('click'); assert.deepEqual([h.box.value, did.slice(1)], ['', ['논문 clear']]); h.rest(2000); assert.equal(did.length, 2);
    for (const fine of [true, false]) { const p = await head('app-head.js', { finePointer: () => fine }); p.m.boxFor(owner('판례', [])); p.type('형법'); p.key('Enter'); p.x.say('click'); assert.equal(p.document.activeElement === p.box, fine, 'after × a mouse types on, a finger is shown no keyboard'); }
  });
  test(dir + ' the names under the box: shown a moment after a letter and when the box is pressed (not by a caret alone), first to have the keys, gone with their screen', async () => {
    const h = await head(), did = [], names = { show: (v) => did.push('show ' + v), hide: () => did.push('hide'), key: (e) => e.key === 'Enter' && names.open };
    h.m.boxFor(owner('논문', did, { names, wait: 380 })); did.length = 0; h.box.focus(); assert.deepEqual(did, []); h.box.say('click'); assert.deepEqual(did, ['show ']); h.type('선'); h.rest(80); assert.deepEqual(did.slice(1), ['show 선']);
    h.box.blur(); assert.equal(did.length, 2, 'a name being pressed: the list stands until the press is done'); h.rest(150); assert.equal(did.pop(), 'hide'); h.box.focus();
    names.open = true; h.key('Enter'); assert.equal(did.length, 2); names.open = false; h.key('Enter'); assert.deepEqual(did.slice(-2), ['hide', '논문 ask 선']);
    h.box.attrs['aria-expanded'] = 'true'; h.box.attrs['aria-controls'] = 'x'; h.m.boxFor(owner('책장', did));
    assert.equal(did.at(-1), 'hide'); assert.deepEqual(Object.keys(h.box.attrs).filter((k) => /expanded|controls|active|role/.test(k)), []);
  });
  test(dir + ' the list under the box goes with ×, and is not asked again by a syllable that leaving the box closes; a result opened is not shut by the question still waiting', async () => {
    const h = await head(), did = [], names = { show: (v) => did.push('show ' + v), hide: () => did.push('hide'), key: () => false };
    h.m.boxFor(owner('전체', did, { names, wait: 400 })); did.length = 0; h.box.focus();
    h.type('법재'); h.rest(80); h.x.say('click'); h.rest(2000); assert.deepEqual(did, ['show 법재', 'hide', '전체 clear']); did.length = 0;
    h.type('선거', true); h.rest(80); h.box.blur(); h.rest(150); assert.deepEqual(did, ['show 선거', 'hide'], 'left with the last syllable open'); h.rest(2000); assert.deepEqual(did.slice(2), ['전체 typing 선거']); did.length = 0;
    const press = (row) => h.$('.main').say('click', { target: { closest: (q) => (q.includes(row) ? {} : null) } });
    h.type('결사'); press('.lrow'); h.rest(2000); assert.deepEqual(did, []); h.box.focus(); h.type('결사와', true); press('.lrow'); h.shut(); h.rest(2000); assert.deepEqual(did.filter((d) => /typing/.test(d)), [], 'nor by its last syllable closing late'); h.box.blur(); h.rest(200); did.length = 0; h.type('결사의'); press('.elsewhere'); h.rest(2000); assert.deepEqual(did, ['전체 typing 결사의']);
  });
  test(dir + ' what typing answers stands in the box (a paper\'s own number for its address), and a line pressed is asked as by Enter', async () => {
    const h = await head(), did = []; h.m.boxFor(owner('논문', did, { wait: (v, pasted) => (pasted ? 0 : 380), typing: (v) => { did.push(v); return v === '주소' ? '번호' : undefined; } })); h.box.focus();
    h.box.value = '주소'; h.box.say('input', { inputType: 'insertFromPaste' }); h.rest(0); assert.deepEqual([did, h.box.value], [['주소'], '번호']); h.type('선거'); h.rest(380); assert.equal(h.box.value, '선거');
    h.type('결'); h.m.askFor('결사의 자유'); h.rest(2000); assert.deepEqual([did.slice(2), h.box.value, h.document.activeElement], [['논문 ask 결사의 자유'], '결사의 자유', null]);
  });
  test(dir + ' beside the box only what changed is drawn, an empty place is gone, and a press goes to the screen shown', async () => {
    const h = await head(), did = [], line = () => [h.$('.hd-line').hidden, h.$('.main').on.has('has-line')]; h.m.headFor({ acts: '<b>1</b>', press: () => did.push('a') });
    assert.deepEqual([h.$('.hd-acts').hidden, h.$('.hd-kinds').hidden, ...line()], [false, true, true, false]);
    h.m.headFor({ acts: '<b>1</b>', kinds: '<i>2</i>', press: () => did.push('b') }); assert.deepEqual([h.$('.hd-acts').drawn, h.$('.hd-kinds').hidden], [1, false]);
    // (a list's own line: filled by the list itself, or by the head)
    h.m.lineFor('<i>전체 3개</i>'); h.m.headFor({ line: null, press: () => did.push('b') }); assert.deepEqual([...line(), h.$('.hd-line').innerHTML], [false, true, '<i>전체 3개</i>']); h.m.headFor({ press: () => did.push('b') }); assert.deepEqual(line(), [true, false]);
    h.$('.bar').say('click'); assert.deepEqual(did, ['b']); h.m.headFor({}); h.$('.bar').say('click'); assert.deepEqual([did.length, h.$('.hd-acts').hidden], [1, true]);
  });

  // 책장's search over a history of its own: the shelf, then a folder
  async function shelf() {
    const past = [{ nav: { kind: 'home', folder: null }, depth: 0, key: 'a' }, { nav: { kind: 'home', folder: 'f' }, depth: 1, key: 'b' }]; let n = 1;
    const history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { if (past[n + k]) { n += k; h.m.onPop({ state: past[n] }); } }, back() { this.go(-1); } };
    const content = { scrollTop: 0, scrollHeight: 5000, clientHeight: 500, isConnected: true, querySelector: () => null, querySelectorAll: () => [], getAttribute: () => null }, drawn = [];
    // (the shelf's own part of a drawing: whose the box is)
    const render = () => { drawn.push([h.S.view.folder, h.S.q]); h.m.boxFor({ id: 'home', hint: '책장 검색', words: h.S.q, wait: 200, typing: h.m.searchFor, ask: h.m.searchFor, clear: h.m.endSearch, undo: h.m.endSearch }); };
    const h = await head(['app-head.js', 'app-search.js', 'app-ui.js'], { history, render, shared: { lastDepth: 1 }, VIEWS: [['home']], isSrc: () => false, fileById: () => null, closeRail: noop, closeReader: () => { h.S.readerId = ''; }, paintSteps: noop, I: {}, location: { pathname: '/', search: '', hash: '', href: '' }, lockShown: false });
    const $ = h.$('.content'); Object.assign($, content); Object.assign(h.S, { view: { kind: 'home', folder: 'f' }, readerId: '' }); render();
    return { ...h, history, content: $, drawn, at: () => [past[n].nav.folder, past[n].nav.q || '', n], shown: () => [h.S.view.folder, h.S.q, h.box.value] };
  }
  test(dir + ' a search is one place of the history: back ends it, the next back leaves the folder', async () => {
    const h = await shelf(); h.box.focus();
    for (const v of ['선', '선거', '선거권']) { h.type(v); h.rest(200); } assert.deepEqual([h.at(), h.shown()], [['f', '선거권', 2], ['f', '선거권', '선거권']]);
    h.key('Enter'); assert.equal(h.at()[2], 2); h.box.focus();
    h.type('선거권자'); h.history.back(); h.rest(3000); assert.deepEqual([h.at(), h.shown()], [['f', '', 1], ['f', '', '']], 'the caret in the box, a letter not yet asked');
    h.history.back(); assert.deepEqual([h.at(), h.shown()], [[null, '', 0], [null, '', '']]);
    h.history.go(2); assert.deepEqual(h.shown(), ['f', '선거권', '선거권']);
  });
  test(dir + ' emptied by ×, Esc or its last letter the search gives its place back; what is typed at once after it stands', async () => {
    for (const end of [(h) => { h.x.say('click'); }, (h) => h.key('Escape'), (h) => { h.type(''); h.rest(200); }]) {
      const h = await shelf(); h.box.focus(); h.type('선거'); h.rest(200); end(h); assert.deepEqual([h.at(), h.shown(), h.document.activeElement === h.box], [['f', '', 1], ['f', '', ''], true]);
    }
    const h = await shelf(); h.box.focus(); h.type('선거'); h.rest(200);
    const step = h.history.back; let late; h.history.back = () => { late = () => step.call(h.history); }; h.x.say('click'); h.type('결'); late(); assert.equal(h.box.value, '결'); h.rest(200); assert.deepEqual(h.at(), ['f', '결', 2]);
  });
  test(dir + ' a paper opened from the answer, back: the answer and its scroll; a second search over the first ends with it', async () => {
    const h = await shelf(); h.box.focus(); h.type('선거'); h.rest(200); h.box.blur(); h.content.scrollTop = 640;
    h.S.readerId = 'p'; h.history.pushState({ r: 'p', depth: 3 }); h.history.back(); assert.deepEqual([h.at(), h.S.readerId, h.content.scrollTop, h.shown()], [['f', '선거', 2], '', 640, ['f', '선거', '선거']]);
    h.m.asAsked(); h.type('선거권'); h.rest(200); assert.deepEqual(h.at(), ['f', '선거권', 3]);
    h.history.back(); assert.deepEqual([h.shown(), h.content.scrollTop], [['f', '선거', '선거'], 0]); h.rest(3000); assert.equal(h.content.scrollTop, 640);
    h.history.go(1); h.x.say('click'); assert.deepEqual([h.at(), h.shown()], [['f', '', 1], ['f', '', '']]);
  });
}

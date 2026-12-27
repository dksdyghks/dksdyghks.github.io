import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadShelf, loadPart} from './lib-module-harness.mjs';

// 판례 · 법령 asked in words: what is taken for a law's name, which lists are asked and in what order, what a late or a failed
// answer leaves on the screen. Invented laws, cases and answers; nothing is asked of any server.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// the courts' index, made small of invented judgments: [court, 전원합의체, cited, 사건명, 판시사항, 판결요지]
const COURTS = ['대법원', '가상지방법원'];
function indexOf(js) {
  const held = new Map(), tsv = [];
  js.forEach(([court, eb, cited, ...texts], i) => {
    const seen = new Set();
    texts.forEach((t, f) => { const w = t.replace(/\s/g, ''); for (let k = 0; k + 1 < w.length; k++) { const p = w.slice(k, k + 2); if (seen.has(p)) continue; seen.add(p); if (!held.has(p)) held.set(p, [[], [], []]); held.get(p)[f].push(i); } });
    tsv.push(`2015다${i + 1}\t${COURTS.indexOf(court)}\t20150102\t${texts[0]}\t0\t\t${eb}\t${cited}`);
  });
  const all = [...held], buf = new ArrayBuffer(2 + all.length * 28 + all.reduce((n, [, l]) => n + l.flat().length, 0)), dv = new DataView(buf);
  let off = 2 + all.length * 28; dv.setUint16(0, all.length, true);
  all.forEach(([p, lists], i) => { const o = 2 + i * 28; dv.setUint16(o, p.charCodeAt(0), true); dv.setUint16(o + 2, p.charCodeAt(1), true); lists.forEach((l, f) => { dv.setUint32(o + 4 + f * 8, l.length, true); dv.setUint32(o + 8 + f * 8, l.length, true); l.forEach((x, k) => dv.setUint8(off++, x - (k ? l[k - 1] : 0))); }); });
  return {'v.json': {v: 't', fmt: 2, n: js.length, shards: 1, block: 128, arts: 1, courts: COURTS, cats: ['민사'], lead: 10}, 'late.json': {base: 't', have: [], docs: [], top: js.findIndex((x) => !x[1])}, 'weight.json': {base: 't', w: js.map(([court, eb, cited]) => String.fromCharCode(32 + Math.round(10 * (court === '대법원' ? 2 : 1) * (eb ? 1.4 : 1) * (1 + Math.log10(1 + cited))))).join('')}, 'p/0.bin': buf, 'm/0.tsv': tsv.join('\n')};
}
// the head's choices as they are made: [name, its words]; pick changes one
const picks = (tag, cls, html = '') => ({html, children: [...html.matchAll(/<select name="(\w+)"[^>]*>(.*?)<\/select>/g)].map(([, name, x]) => ({name, value: '', words: x.replace(/<option[^>]*>/g, '').split('</option>').slice(0, -1), classList: {toggle() {}}})), pick(k, v) { this.children.find((x) => x.name === k).value = v; this.onchange(); }});
// a section and its list as the screens fill it: the rows read back from their HTML, each with its line of text (.pq-snip)
function sectionOf() {
  const rows = [], cls = new Set(['slot']), n = {textContent: '', after(x) { n.bar = x; }}, st = {textContent: '', getAttribute: () => null, setAttribute() {}, removeAttribute() {}}; let more = null, notes = '';
  const rowOf = (h) => {
    const at = (k) => (new RegExp(` ${k}="([^"]*)"`).exec(h) || [])[1], row = {dataset: {courtOpen: at('data-court-open')}, lines: /class="pq-snip/.test(h), isConnected: true, querySelector: (s) => ({b: {textContent: /<b>([^<]*)/.exec(h)[1]}, '.pq-eb': {parentNode: {querySelector: () => null}}, span: {querySelector: () => null, append: (dot, em) => { row.said = em; }}})[s] || null};
    row.remove = () => { rows.splice(rows.indexOf(row), 1); row.isConnected = row.snip.isConnected = false; };
    row.snip = {dataset: {snip: at('data-snip'), at: at('data-at'), ...Object.fromEntries(['word', 'syn', 'text'].flatMap((k) => (at('data-' + k) ? [[k, at('data-' + k)]] : [])))}, parentNode: row, isConnected: true, innerHTML: '', classList: {add() {}}, previousElementSibling: {classList: {add: (c) => { row.end = c; }}}, remove() { this.isConnected = false; }};
    return row;
  };
  const list = {rows, get more() { return more; }, get notes() { return notes; }, closest: (q) => (q === 'section' ? sec : null), set innerHTML(x) { rows.length = 0; more = null; this.insertAdjacentHTML('', x); },
    insertAdjacentHTML(w, x) { for (const h of x.match(/<button[^>]*class="lrow.*?<\/button>/g) || []) rows.push(rowOf(h)); const m = /class="more">([^<]*)/.exec(x); if (m) more = {textContent: m[1], remove() { more = null; }, click() { this.onclick({currentTarget: this}); }}; },
    get lastElementChild() { return more; }, get firstChild() { return rows[0] || null; },
    querySelector: (q) => (q === '.more' ? more : q === '.lrow' ? rows[0] || null : null),
    querySelectorAll: (q) => (/^\.(?:lrow|pq-row)$/.test(q) ? rows.slice() : /^\.pq-snip/.test(q) ? rows.filter((r) => r.lines && (r.snip.dataset.snip || !/\[data-snip\]/.test(q))).map((r) => r.snip).filter((x) => !x.dataset.done) : [])};
  const sec = {dataset: {}, hidden: false, nextElementSibling: null, classList: {contains: (c) => cls.has(c), add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c))}, querySelector: (q) => ({'.law-list': list, '.sec-n': n, '.slot-st': st, '.cs-nar': n.bar, '.slot-h': {append(b) { sec.button = b; }}})[q] || null};
  return {box: {querySelector: () => sec}, sec, list, n, st, cls};
}
// the rows watched for coming near the view; near(k): the next k of them do
function watcher() {
  const on = [], seen = {};
  seen.IntersectionObserver = class { constructor(f) { this.f = f; } observe(x) { on.push([this, x]); } unobserve(x) { on.splice(on.findIndex((e) => e[1] === x), 1); } disconnect() { for (let i = on.length; i--;) if (on[i][0] === this) on.splice(i, 1); } };
  seen.near = async (k) => { for (const [io, x] of on.slice(0, k)) if (x.isConnected) io.f([{isIntersecting: true, target: x}]); await wait(20); };
  return seen;
}
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = new URL(dir, import.meta.url);
  const [real, cases, terms, naming, kciq] = await Promise.all(['laws', 'cases', 'terms', 'naming', 'kciq'].map((k) => import(`./${dir}/${k}.js`)));
  const KNOWN = new Set(['가상진흥법', '가상안전에관한규칙']);
  const lawsOf = (more) => ({...real, lawKey: () => '', lawOf: async (q) => (KNOWN.has(String(q).replace(/\s/g, '')) ? {name: String(q)} : null), ...more});
  const row = (k, i) => ({no: `20${k === 'court' ? '11다' : '12헌가'}${i}`, name: '가상 사건', date: '2015. 1. 2.', court: '대법원', cat: '민사'});
  const page = (k, n) => ({total: n, rows: Array.from({length: Math.min(n, 5)}, (_, i) => row(k, i + 1)), kinds: [], marks: []});
  const screens = (env = {}, opts = {}) => loadShelf(at, ['app-law-screens.js', 'app-find-all.js'], {setTimeout: (f, ms) => setTimeout(f, ms / 10), cases, naming, terms, kciq, precq: {words: () => []}, hjq: {decision: async () => null}, laws: lawsOf(), el: picks, api: {isOffline: () => false}, history: {state: null, replaceState(s) { this.state = s; }}, navNow: () => ({q: 1}), sameNav: (a, b) => !!a && a.q === b.q, setText: (x, t) => { x.textContent = t; }, setAttr() {}, $: (q, x) => x?.querySelector(q) ?? null, paperLinks() {}, noIndex: () => false, roomy: () => false, boxWait() {}, isStep: () => false, worded: (q) => /[\p{L}\p{N}]/u.test(q), ...env}, {...opts, expose: [...(opts.replace?.casesInto ? [] : ['casesInto']), 'lawish', ...(opts.expose || [])]});

  const index = (js, reach = () => true, more = {}, env = {}, held = () => null) => {
    const files = {...indexOf(js), ...more}, fetch = async (u) => { const name = String(u).replace(/^.*\/precq\//, '').replace(/\?.*$/, ''), x = files[name]; if (!reach(name)) throw new TypeError('Failed to fetch'); await held(name); return {ok: x !== undefined, json: async () => structuredClone(x), text: async () => x, arrayBuffer: async () => x}; };
    return loadPart(at, 'precq.js', {...real, terms, fetch, store: {get: async () => null, put: async () => {}, keys: async () => []}, navigator: {onLine: true}, ...env});
  };
  const search = async (js, q) => (await index(js)).search(q);
  const others = Array.from({length: 40}, () => ['대법원', 0, 0, '가상 사건', '하하하하', '']);

  test(dir + ' the like judgments: one holding a word whole before one holding pieces of each', async () => {
    const r = await search([['대법원', 0, 0, '가상 사건', '가나 하하 다라 하하 마바 하하 사아', ''], ['대법원', 0, 0, '가상 사건', '마바사아', ''], ...others], '가나다라 마바사아');
    assert.deepEqual([r.exact, r.rows.map((x) => [x.no, x.near])], [0, [['2015다2', true], ['2015다1', true]]]);
  });
  test(dir + ' a judgment is found by what the papers call it, before those whose text alone has the words', async () => {
    const js = [['대법원', 0, 0, '가상 사건', '나무 위의 집', ''], ['대법원', 0, 0, '가상 사건', '가나다라', ''], ['대법원', 0, 0, '가상 사건', '마바사아', ''], ...others], rows = [[1, '나무 위의 집 판결'], [2, '가나 다라|나무 위의 집과 이웃'], ['2090헌가1', '나무 위의 집']];
    const m = await index(js, undefined, {'called.json': {base: 't', rows}}); await m.askCalled();
    const of = async (q, page, size) => { const r = await m.search(q, page, size); return [r.exact, r.rows.map((x) => x.no)]; };
    assert.deepEqual([await of('나무 위의 집'), await of('이웃'), await of('위의 집', 2, 2)], [[3, ['2015다2', '2015다3', '2015다1']], [1, ['2015다3']], [3, ['2015다1']]]);
    assert.deepEqual(await of('나다'), [1, ['2015다2']], 'two letters of two words of a title are no word');
    // (a word its own text does not have is not looked for there: app-law-screens.js courtSnips)
    assert.deepEqual((await m.search('나무위의집')).rows.map((r) => r.word), [undefined, undefined, '나무위의집']);
    for (const not of [undefined, {base: 'x', rows}, {base: 't'}]) { const m = await index(js, undefined, {'called.json': not}); await m.askCalled(); assert.deepEqual((await m.search('나무 위의 집')).rows.map((r) => r.no), ['2015다1'], 'missing, of another making of the index, spoilt'); }
  });
  test(dir + ' the first question a device asks has what the papers call them; on a line too slow for it one is answered without, its list keeps its pages, and asked again it has them', async () => {
    let come; const js = [['대법원', 0, 0, '가상 사건', '나무 위의 집', ''], ['대법원', 0, 0, '가상 사건', '나무 위의 집', ''], ['대법원', 0, 0, '가상 사건', '가나다라', ''], ...others], late = new Promise((ok) => { come = ok; });
    const m = await index(js, undefined, {'called.json': {base: 't', rows: [[2, '나무 위의 집']]}}, {setTimeout: (f, ms) => setTimeout(f, ms / 100)}, (name) => name === 'called.json' && late), of = async (page) => (await m.search('나무 위의 집', page, 1)).rows.map((r) => r.no);
    assert.deepEqual((await (await index(js, undefined, {'called.json': {base: 't', rows: [[2, '나무 위의 집']]}}, {}, (name) => name === 'called.json' && wait(40))).search('나무 위의 집')).rows.map((r) => r.no), ['2015다3', '2015다1', '2015다2']);
    assert.deepEqual(await of(1), ['2015다1']); come(); await m.askCalled(); assert.deepEqual([await of(2), await of(3), await of(1), await of(2)], [['2015다2'], [], ['2015다3'], ['2015다1']]);
  });
  test(dir + ' what the papers call them, kept on this device, is in the first answer of the next session, however slow the line', async () => {
    const kv = new Map(), store = {get: async (_, k) => kv.get(k), put: async (_, k, v) => { kv.set(k, v); }, keys: async () => [...kv.keys()], del: async () => {}}, js = [['대법원', 0, 0, '가상 사건', '가나다라', ''], ...others], more = {'called.json': {base: 't', rows: [[0, '나무 위의 집']]}};
    await (await index(js, undefined, more, {store})).askCalled();
    assert.deepEqual((await (await index(js, undefined, more, {store}, (name) => name === 'called.json' && new Promise(() => {}))).search('나무 위의 집')).rows.map((r) => r.no), ['2015다1']);
  });
  test(dir + ' the judgments\' lines lost with the line once are asked for again', async () => {
    let up = false;
    const m = await index([['대법원', 0, 0, '가상 사건', '가나다라', ''], ...others], (name) => up || !name.startsWith('m/'));
    await assert.rejects(m.search('가나다라')); up = true;
    assert.deepEqual((await m.search('가나다라')).rows.map((x) => x.no), ['2015다1']);
  });
  test(dir + ' another way of saying the words that could not be looked up: the count says a part was not reached, and the next time it is whole', async () => {
    const js = [['대법원', 0, 0, '가상 사건', '처분성을 본다', ''], ['대법원', 0, 0, '가상 사건', '항고소송의 대상이 된다', ''], ...others], names = new Set(), told = [], made = indexOf(js);
    const more = {'v.json': {...made['v.json'], shards: 64}, ...Object.fromEntries(Array.from({length: 64}, (_, k) => [`p/${k}.bin`, made['p/0.bin']]))};
    assert.equal((await (await index(js, (name) => names.add(name), more)).search('처분성')).exact, 2);
    for (const lost of [...names].filter((n) => n.startsWith('p/'))) {
      let up = false; const m = await index(js, (name) => up || name !== lost, more), r = await m.search('처분성').catch(() => null); up = true;
      if (r) { assert.equal(r.miss, 'part'); told.push(r.exact); }
      const now = await m.search('처분성'); assert.deepEqual([now.exact, now.miss], [2, undefined]);
    }
    assert.ok(told.includes(1), String(told));
  });
  test(dir + ' the like judgments: a leading one is lifted only as far as it holds the question', async () => {
    const js = [['대법원', 1, 99, '가상 사건', '가나 하하 다라', ''], ['가상지방법원', 0, 0, '가상 사건', '마바사아 하하 가나', ''], ['대법원', 0, 99, '가상 사건', '마바사아 하하 가나', ''], ...others];
    assert.deepEqual((await search(js, '가나다라 마바사아')).rows.map((x) => x.no), ['2015다3', '2015다2', '2015다1']);
  });
  test(dir + ' a term said another way is found, and says so', async () => {
    const js = [['대법원', 0, 0, '가상 사건', '수용유사적 침해의 요건', ''], ['대법원', 0, 0, '가상 사건', '', '경영상의 판단에 이른 경위와 배임'], ['대법원', 0, 0, '가상 사건', '개성공업지구 안 건물의 인도', ''], ...others];
    for (const [q, no, syn] of [['수용유사침해', '2015다1', '수용유사적 침해'], ['배임 경영판단', '2015다2', '경영상의 판단'], ['개성공단', '2015다3', '개성공업지구']]) assert.deepEqual((await search(js, q)).rows.filter((x) => !x.near).map((x) => [x.no, x.syn]), [[no, [syn]]], q);
  });
  test(dir + ' of judgments holding the words, the weighty one before a lower court\'s though its 판결요지 alone says them, and after 대법원\'s own whose 판시사항 does (the letters of a word may lie apart in the long 판결요지); weight.json missing, of another making or spoilt, by where the words stand alone', async () => {
    const js = [['대법원', 1, 99, '가상 사건', '', '가나다라'], ['대법원', 0, 0, '가상 사건', '가나다라', ''], ['가상지방법원', 0, 0, '가상 사건', '가나다라', ''], ...others], nos = (r) => r.rows.map((x) => x.no);
    assert.deepEqual(nos(await search(js, '가나다라')), ['2015다2', '2015다1', '2015다3']);
    for (const not of [undefined, {base: 'x', w: 'z'.repeat(js.length)}, {base: 't', w: 'z'}, {base: 't'}]) assert.deepEqual(nos(await (await index(js, undefined, {'weight.json': not})).search('가나다라')), ['2015다2', '2015다3', '2015다1']);
  });
  test(dir + ' 위법수집증거, however its name is written, brings the leading judgment', async () => {
    const js = [['대법원', 1, 29, '가상 사건', '', '위법하게 모은 위법수집증거를 배제하는 한계'], ['가상지방법원', 0, 0, '가상 사건', '위법수집증거배제법칙', ''], ...others];
    for (const q of ['위법수집증거배제법칙', '위법수집증거 배제', '위법수집증거']) assert.ok((await search(js, q)).rows.filter((x) => !x.near).some((x) => x.no === '2015다1'), q);
  });
  test(dir + ' a question that names a law: only judgments on it are like it — naming it, whole or short, or an article of it in their 참조조문', async () => {
    const js = [['대법원', 0, 0, '가상 사건', '가상재해처벌법 하하', ''], ['대법원', 0, 0, '가상 사건', '가상재해 처벌 등에 관한 법률', ''], ['대법원', 0, 0, '가상 사건', '조세범처벌법 가상 경영', ''], ...others];
    const names = {lawIn: async (q) => (q.startsWith('가상재해처벌법') ? {name: '가상재해 처벌 등에 관한 법률', rest: ''} : null), lawAliases: () => ['가상재해처벌등에관한법률', '가상재해처벌법'], lawText: async () => { throw new Error('none'); }};
    const near = async (q) => (await (await index(js, undefined, {}, names)).search(q)).rows.map((x) => x.no).sort();
    assert.deepEqual(await near('가상재해처벌법 경영'), ['2015다1', '2015다2']); assert.ok((await near('조세범처벌법 가상 재해')).includes('2015다3'));
    // (its articles at hand: one that cites it without its name is like it, and its name read out of a long text is not enough)
    const cite = await index([...js.slice(0, 3), ['대법원', 0, 0, '가상재해처벌법위반', '', ''], ['대법원', 0, 0, '가상 사건', '경영 재해', ''], ...others], undefined, {'a/0.json': {'가상재해처벌등에관한법률|4': [4]}}, {...names, lawText: async () => ({arts: [{art: 4, sub: 0, title: '경영', text: ''}]})});
    assert.deepEqual((await cite.search('가상재해처벌법 경영')).rows.map((x) => x.no).sort(), ['2015다4', '2015다5']);
  });
  test(dir + ' the courts\' judgments by court and years, the newest first: the exact ones alone, and an article\'s from before a 전부개정 still after the others', async () => {
    // (as the index numbers them: 대법원's leading ones, its others, the lower courts' — each newest first)
    const js = [['대법원', 1], ['대법원', 1], ['대법원', 0], ['대법원', 0], ['가상지방법원', 0], ['가상지방법원', 0]].map(([c, eb]) => [c, eb, 0, '가상 사건', '이웃주민', '']), days = [20240101, 20100101, 20250101, 20150101, 20260101, 20200101];
    const m = {'m/0.tsv': indexOf(js)['m/0.tsv'].split('\n').map((l, i) => l.replace('20150102', days[i])).join('\n'), 'a/0.json': {'가상법|5': [0, 1, 2, 3, 4, 5]}};
    const Then = class extends Date { getFullYear() { return 2026; } }, q = await index(js, undefined, m, {Date: Then}), of = async (only, p = 1, size = 20) => { const r = await q.search('이웃주민', p, size, null, only); return [r.total, r.rows.map((x) => Number(x.no.slice(5)))]; };
    assert.deepEqual([await of(null), await of({newest: '1'}), await of({newest: '1'}, 2, 4)], [[6, [1, 2, 3, 4, 5, 6]], [6, [5, 3, 1, 6, 4, 2]], [6, [4, 2]]]);
    assert.deepEqual([await of({court: '대법원'}), await of({court: '하급심'}), await of({years: '3'}), await of({court: '대법원', years: '5', newest: '1'}), await of({years: '1', court: '대법원'})], [[4, [1, 2, 3, 4]], [2, [5, 6]], [3, [1, 3, 5]], [2, [3, 1]], [0, []]]);
    const on = async (only) => { const r = await q.citingAll('가상법', 5, 0, 1, 20, false, null, only); return [r.total, r.now, r.rows.map((x) => Number(x.no.slice(5)))]; };
    assert.deepEqual([await on({newest: '1'}), await on({court: '하급심'})], [[6, 6, [5, 3, 1, 6, 4, 2]], [2, 2, [5, 6]]]);
  });
  test(dir + ' an article with words: of the judgments on it, those that hold the words', async () => {
    const m = await index([['대법원', 0, 0, '가상 사건', '이웃주민의 이익', ''], ['대법원', 0, 0, '가상 사건', '이웃주민', ''], ['대법원', 0, 0, '가상 사건', '다른 말', ''], ...others]);
    const r = await m.search('이웃주민', 1, 20, [{id: 1}, {id: 2}]); assert.deepEqual([r.total, r.exact, r.rows.map((x) => x.no)], [1, 1, ['2015다2']]);
    const asked = [], {caseAsks} = await screens({precq: {words: () => [], citingAll: async (...a) => { asked.push(a.slice(0, 3)); return {total: 9, rows: [], parted: {list: [{id: 7}]}}; }, search: async (...a) => { asked.push(a); return {total: 1, rows: []}; }}});
    const {art, way, secs} = await caseAsks('가상진흥법 제12조 이웃 주민'), court = secs.find((s) => s[0] === 'court');
    await court[2](1); assert.deepEqual([art.art, asked], [12, [['가상진흥법', 12, 0], ['이웃 주민', 1, 20, [{id: 7}], undefined]]]);
    assert.match(way, /data-lq="가상진흥법 제12조"/); assert.match(court[1], /이웃 주민/);
  });
  test(dir + ' a question that begins with a law\'s name: the decisions that say it first; the court\'s own list of cases on that law when it is opened', async () => {
    const asked = [], lawIn = async (q) => (q.startsWith('가상진흥법 ') ? {name: '가상진흥법', rest: q.slice(6)} : null);
    const {caseAsks} = await screens({laws: lawsOf({lawIn}), hjq: {search: async (q) => { asked.push(q); return page('hj', 1); }}, cases: {...cases, byLaw: async (n) => { asked.push(n); return {total: 1, rows: []}; }}}), {secs} = await caseAsks('가상진흥법 책임자');
    assert.deepEqual(secs.map((s) => [s[0], !!s[3]]), [['hj', false], ['court', false], ['expc', false], ['law', true], ['panel', true]]);
    await secs[0][2](1); await secs[3][2](1); assert.deepEqual(asked, ['가상진흥법 책임자', '가상진흥법']);
    assert.ok(!(await caseAsks('가상의 책임자')).secs.some((s) => s[0] === 'law'));
  });
  test(dir + ' the law a question names: its longest run of words, and the rest', async () => {
    const {lawIn} = await loadPart(at, 'laws.js', {api: {isOffline: () => false}, store: {}, navigator: {onLine: true}, fetch: async () => ({ok: true, json: async () => ({가상법: ['가상법', ''], 가상및시험에관한법률: ['가상 및 시험에 관한 법률', '']})})});
    const of = async (...a) => { const r = await lawIn(...a); return r && [r.name, r.rest]; };
    assert.deepEqual([await of('가상 및 시험에 관한 법률 부칙 제1조', true), await of('위헌 가상법', true), await of('위헌 가상법'), await of('가상의 자유')], [['가상 및 시험에 관한 법률', '부칙 제1조'], null, ['가상법', '위헌'], null]);
  });
  test(dir + ' a law that could not be asked for is not called absent; the short names in common use are known without asking', async () => {
    const files = [], INDEX = {가상법: ['가상법', ''], 산업재해보상보험법: ['산업재해보상보험법', '']};
    const of = async (name, answer, onLine = true) => {
      const {lawText} = await loadPart(at, 'laws.js', {api: {isOffline: () => false, publicDataText: answer}, DOMParser: class { parseFromString() { return {querySelectorAll: () => []}; } }, store: {get: async () => null, put: async () => {}}, navigator: {onLine}, fetch: async (u) => { u = decodeURIComponent(String(u)); if (/\.md$/.test(u)) { files.push(u.split('/').slice(-2).join('/')); return {ok: false, status: 404}; } return {ok: true, status: 200, json: async () => INDEX}; }});
      return lawText(name).then(() => '', (e) => e.code);
    };
    const down = async () => { throw new Error('502'); }, none = async () => '';
    assert.deepEqual([await of('없는이름법', down), await of('없는이름법', none)], ['unavailable', 'nolaw']); assert.deepEqual(files, []);
    await of('산재법', down); assert.deepEqual(files, ['산업재해보상보험법/법률.md']);
  });
  test(dir + ' 법령: words after a law\'s name open the article of that title; several are listed; none, the law', async () => {
    const LAW = {full: '가상진흥법 시행령', arts: [{art: 5, sub: 0, title: '비례의 원칙'}, {art: 7, sub: 0, title: '구역획정위원회'}, {art: 7, sub: 2, title: '지방구역획정위원회'}, {art: 8, sub: 0, title: ''}]};
    const lawIn = async (q) => (q.startsWith('가상진흥법 ') ? {name: '가상진흥법', rest: q.slice(6)} : null), more = {lawIn, lawNames: async () => [], lawText: async () => LAW};
    const run = async (q) => {
      const went = [], node = {querySelector: () => null, dataset: {}}, box = {html: '', classList: {add() {}, remove() {}, toggle() {}}, set innerHTML(h) { this.html = h; }, querySelector: () => node, insertAdjacentHTML() {}};
      const {lawsView} = await screens({laws: lawsOf(more), billLine() {}, el: () => node, lawWhole: async (b, name) => { went.push(name); return LAW; }}, {expose: ['lawsView'], replace: {theArticle: async (b, a) => { went.push(`${a.law} ${a.art}`); return null; }, mineSec() {}, casesLink() {}, ruleSecs() {}, lawNamesSec: async () => { went.push('names'); }}});
      await lawsView(box, q, () => true); await wait(5); return [went, [...box.html.matchAll(/data-lq="([^"]*)/g)].map((m) => m[1])];
    };
    assert.deepEqual(await run('가상진흥법 비례의 원칙'), [['가상진흥법 5'], []]);
    assert.deepEqual(await run('가상진흥법 구역획정'), [['가상진흥법'], ['가상진흥법 제7조', '가상진흥법 제7조의2']]);
    assert.deepEqual(await run('가상진흥법 부칙 제1조'), [['가상진흥법'], []]);
    assert.deepEqual(await run('비례의 원칙'), [['names'], []]);
  });
  test(dir + ' a decision opened from an answer is told the words asked, however it spaces them — not from a case\'s number, an article or a first screen', async () => {
    const S = {view: {kind: ''}}, {askedHere} = await screens({S, precq: {words: (q) => q.split(' ')}}), of = (kind, at, q) => { for (const k of ['aq', 'pq', 'cq', 'lq']) delete S[k]; S.view.kind = kind; S[at] = q; return askedHere(); };
    for (const [kind, at] of [['all', 'aq'], ['papers', 'pq'], ['cases', 'cq'], ['law', 'lq']]) assert.deepEqual('그 가로 등의 하자는 하자가 아니다'.match(of(kind, at, '가로등 하자')?.words), ['가로 등', '하자', '하자'], kind);
    assert.deepEqual('국가배상 책임'.match(of('cases', 'cq', '國家賠償').words), ['국가배상']); S.lq = '지난 물음';
    // (an idea of several words is lit whole, and by its other names; a word with its particle or without)
    const lit = (q, text) => text.match(of('cases', 'cq', q).words) || [];
    assert.deepEqual(lit('비례의 원칙', '과잉금지의 원칙과 비례의 원칙, 죄형법정주의의 원칙'), ['과잉금지의 원칙', '비례의 원칙']); assert.deepEqual(lit('가로등의 설치', '가로등이 꺼졌고 설치가 늦었다'), ['가로등', '설치']);
    for (const x of [of('cases', 'cq', '2012헌가1'), of('cases', 'cq', '가상진흥법 제3조'), of('cases', 'cq', ''), of('home', 'cq', '가로등')]) assert.equal(x, null);
  });
  test(dir + ' one word asked: its rows say which, as its pieces may lie apart', async () => {
    const js = [['대법원', 0, 0, '가상 사건', '공소제기와 소청심사', ''], ['대법원', 0, 0, '가상 사건', '공소청', ''], ...others], of = async (q) => (await search(js, q)).rows.map((x) => x.word || '');
    assert.deepEqual([await of('공소청'), await of('공소'), await of('공소 소청')], [['공소청', '공소청'], ['', ''], ['', '']]);
  });
  test(dir + ' words that only end like a law\'s name are not one', async () => {
    const {caseAsks, lawish} = await screens(), secs = async (q) => (await caseAsks(q)).secs.map((s) => s[0]);
    for (const q of ['위임입법', '헌법불합치 개선입법', '시정명령', '대통령', '관습헌법', '비례원칙']) { assert.ok(!(await secs(q)).includes('law'), q); assert.equal(lawish(q), false, q); }
    // (a law of that name: the decisions on it; one the index of laws has not, or a common word: asked as words)
    const asked = [], on = await screens({hjq: {byArticle: async (a) => { asked.push(a.law); return {...page('hj', 1), all: []}; }, search: async (q) => { asked.push('words ' + q); return page('hj', 1); }}});
    for (const q of ['가상진흥법', '정신보건법', '양벌규정']) await (await on.caseAsks(q)).secs[0][2](1);
    assert.deepEqual(asked, ['가상진흥법', 'words 정신보건법', 'words 양벌규정']);
  });
  test(dir + ' an article of a law of no such name: said so, not that no case is on it; the court\'s own list names no kind it may not have', async () => {
    const {caseAsks} = await screens(), typo = await caseAsks('가상진홍법 제3조'), known = await caseAsks('가상진흥법 제3조'); assert.match(typo.none, /그 이름의 법령을 찾지 못했습니다/); assert.equal(known.none, '이 조문을 다룬 판례를 찾지 못했습니다');
    assert.deepEqual(known.secs.map((x) => x[1]).slice(0, 3), ['헌재 결정 <small>헌법재판소 판례정보</small>', '이 조문을 참조한 법원 판결', '그 밖의 헌재 사건']);
  });
  test(dir + ' the results to choose from: their names alone, for how many there are is not known before each is read', async () => {
    const {box, n} = sectionOf(), {fillSec} = await screens({}, {expose: ['fillSec']});
    await fillSec(box, 'hj', async () => ({...page('hj', 5), kinds: ['위헌', '각하'], marks: ['헌마']}), () => true);
    assert.deepEqual(n.bar.children.map((x) => [x.name, x.words]), [['res', ['모든 결과', '위헌', '각하']], ['years', ['모든 기간', '올해', '최근 3년', '최근 5년', '최근 10년', '최근 20년']], ['newest', ['관련도순', '최신순']]], 'one kind of case alone: nothing to choose');
  });
  test(dir + ' a line whose outcome the index has in part, or not, says it whole once its decision has been read here', async () => {
    const {sayResult} = await screens({$: (q, w) => w.querySelector(q), el: (tag) => ({tag, isConnected: false})}), line = (em) => { const put = [], at = {querySelector: () => em, append: (...x) => put.push(...x)}; return {put, querySelector: () => at}; };
    const part = {isConnected: true, textContent: '합헌', className: ''}; sayResult(line(part), '합헌, 각하'); assert.equal(part.textContent, '합헌, 각하');
    const blank = line(null); sayResult(blank, '위헌, 기각'); assert.deepEqual([blank.put[0], blank.put[1].textContent, blank.put[1].className], ['\u00a0·\u00a0', '위헌, 기각', 'cn-res cn-hot'], 'the dot goes to the next line with it');
    const none = line(null); sayResult(none, ''); assert.deepEqual(none.put, []);
  });
  test(dir + ' a list narrowed from its head is asked for again as chosen, also its next page; a late answer to the last choice is not shown; a few rows have no choices', async () => {
    const asked = [], {box, n, list} = sectionOf(), {fillSec} = await screens({}, {expose: ['fillSec'], replace: {courtSnips() {}}});
    await fillSec(box, 'court', async (p, only) => { asked.push([p, only && {...only}]); if (only?.court && !only.newest) await wait(30); return {...page('court', 9), total: only?.newest ? 7 : 9}; }, () => true);
    assert.deepEqual(n.bar.children[0].words, ['모든 법원', '대법원', '하급심']);
    n.bar.pick('court', '대법원'); n.bar.pick('newest', '1'); await wait(60); assert.equal(n.textContent, '7건');
    list.more.click(); await wait(5); n.bar.pick('court', ''); n.bar.pick('newest', ''); await wait(5);
    assert.deepEqual(asked, [[1, null], [1, {court: '대법원'}], [1, {court: '대법원', newest: '1'}], [2, {court: '대법원', newest: '1'}], [1, {newest: '1'}], [1, null]]);
    const st = sectionOf(), all = [{...page('hj', 5), kinds: ['위헌', '각하']}, {total: 0, rows: []}, null]; await fillSec(st.box, 'hj', async () => all.shift() || Promise.reject(new TypeError('Failed to fetch')), () => true);
    st.n.bar.pick('res', '위헌'); await wait(5); assert.deepEqual([st.n.textContent, st.st.textContent, st.list.rows.length], ['', '없음', 0]);
    st.n.bar.pick('res', '각하'); await wait(5); assert.deepEqual([st.n.textContent, st.list.rows.length, /없음/.test(st.st.textContent)], ['', 0, false], 'one that could not be asked: not the rows of the last choice');
    const few = sectionOf(); await fillSec(few.box, 'court', async () => page('court', 4), () => true); assert.equal(few.n.bar, undefined);
  });
  test(dir + ' the first answer to a list may come in folded; what is chosen in its head never does, nor what was chosen before: it says 검색 중 until its rows have come, and is kept with the question', async () => {
    const folds = [], history = {state: {nav: {q: 1}, depth: 3}, replaceState(s) { this.state = s; }};
    // (what stands under it: each section by its class, and whether it has rows; the selector asked, read as an expression)
    const read = (q) => q.replace(/:has\([^)]*\)/g, ' rows').replace(/\bsection\b/g, 'true').replace(/\.([\w-]+)/g, 'has("$1")').replace(/:not\(/g, ' && !(').replace(/,/g, ' || ');
    const under = ([[name, rows = false], ...rest]) => ({hidden: false, matches: (q) => new Function('has', 'rows', 'return ' + read(q))((c) => c === name, rows), nextElementSibling: rest.length ? under(rest) : null});
    const make = async (above = {}, below = [['']]) => { const s = sectionOf(), sec = s.box.querySelector(); s.box.querySelector = (q) => (q === 'section.law-sec' ? {} : q === 'section.law-sec:not(.is-empty)' ? above || sec : sec); s.box._slots = {shown: true}; sec.dataset.sec = 'court'; sec.nextElementSibling = under(below); return [s, sec, await screens({history}, {expose: ['fillSec', 'chosen'], replace: {courtSnips() {}, slotFold: () => folds.push(1), anchorOf: () => () => {}}})]; };
    const [{box, n, st, cls}, , {fillSec, chosen}] = await make(), ask = async (p, only) => { await wait(5); return only ? {total: 0, rows: []} : page('court', 9); };
    await fillSec(box, 'court', ask, () => true); assert.equal(folds.length, 1, 'late, with another section under it');
    const alone = await make(null); await alone[2].fillSec(alone[0].box, 'court', ask, () => true); assert.equal(folds.length, 1, 'read first, where 헌재 has none');
    const folded = async (...below) => { const n = folds.length, [s, , m] = await make({}, below); await m.fillSec(s.box, 'court', ask, () => true); return folds.splice(n).length; };
    assert.deepEqual([await folded(['is-wait'], ['is-folded']), await folded(['is-empty']), await folded(['is-folded'], ['']), await folded(['is-wait', true])], [0, 0, 1, 1], 'bare heads alone under it: open');
    n.bar.pick('court', '대법원'); assert.deepEqual([st.textContent, n.textContent, cls.has('is-wait')], ['검색 중', '', true]);
    await wait(20); n.bar.pick('court', ''); await wait(20); n.bar.pick('years', '5'); await wait(20);
    assert.deepEqual([folds.length, cls.has('is-wait'), history.state], [1, false, {nav: {q: 1}, depth: 3, only: {court: {years: '5'}}}]);
    // (the page read again: as it was chosen, though nothing is left of it, and open)
    const [again, sec, s] = await make(); assert.deepEqual([chosen('court'), chosen('hj')], [{years: '5'}, null]);
    await s.fillSec(again.box, 'court', ask, () => true, false, 1, sec._only = s.chosen('court'));
    assert.deepEqual([again.n.bar.children.map((x) => [x.name, x.value]), again.st.textContent, folds.length], [[['court', ''], ['years', '5'], ['newest', '']], '없음', 1]);
    history.state = {nav: {q: 2}, only: {court: {years: '5'}}}; assert.equal(s.chosen('court'), null, 'another question begins anew');
  });
  test(dir + ' a list its server has no key for is gone from the screen, and is not waited for', async () => {
    const {box, sec, cls} = sectionOf(), {fillSec} = await screens({}, {expose: ['fillSec']}); cls.add('is-wait');
    await fillSec(box, 'expc', async () => { throw Object.assign(new Error('503'), {code: 'no_key'}); }, () => true); assert.deepEqual([sec.hidden, cls.has('is-wait')], [true, false]);
  });
  test(dir + ' 더 보기 pressed for one who reads on past the last row: true once its rows have come, false where there is none or it was not reached', async () => {
    const {moreOf} = await screens(), of = (more) => ({querySelector: () => more}), press = (after) => { const b = {isConnected: true, onclick: 1, click() { b.onclick = null; setTimeout(() => after(b), 20); }}; return b; };
    assert.deepEqual([await moreOf(of(null)), await moreOf(of(press((b) => { b.isConnected = false; }))), await moreOf(of(press((b) => { b.onclick = 1; })))], [false, true, false]);
  });
  test(dir + ' 전체 asks 헌재\'s decisions and the courts\' judgments, and nothing of the court\'s service', async () => {
    const asked = [], ask = (k, n) => [k, k, async () => { asked.push(k); return page(k, n); }];
    const s = await screens({}, {replace: {caseAsks: async () => ({secs: [ask('hj', 3), ask('court', 7), ask('expc', 2), ask('law', 9), ask('panel', 9)]}), courtSnips() {}}});
    const r = await s.casesInto({querySelector: () => null}, '가상의 물음', {live: () => true, count() {}, seen: () => true}); assert.deepEqual([asked, r.label], [['hj', 'court'], '헌재 결정 3건 · 법원 판결 7건']);
  });
  // (judgments 1 …: what each one's text says; a text of null cannot be had)
  const TEXT = {apart: {points: '공소제기의 요건과 소청심사', summary: ''}, whole: {points: '공소청의 권한', summary: ''}, none: {points: '', summary: ''}, other: {points: '전혀 다른 글', summary: ''}, failed: null};
  const judgments = (kinds, more = {}) => ({total: kinds.length, exact: kinds.length, rows: kinds.map((k, i) => ({no: `2015다${i + 1}`, name: '가상 사건', date: '2015. 1. 2.', court: '대법원', cat: '민사', at: 'points', word: '공소청', ...more})), kinds});
  const reading = (kinds) => { const asked = []; return {asked, courtCase: async (ref) => { const i = Number(/다(\d+)/.exec(ref)[1]) - 1; asked.push(i + 1); const t = TEXT[kinds[i]]; if (!t) throw new Error('offline'); return {date: '2015. 1. 2.', laws: '', ...t}; }}; };
  const numbers = (list) => list.rows.map((x) => Number(/다(\d+)/.exec(x.dataset.courtOpen)[1]));

  test(dir + ' the judgments\' texts are read as their rows come near the view; a row without one gives up its lines', async () => {
    const kinds = Array.from({length: 20}, (_, i) => ['whole', 'none', 'failed'][i % 3]), all = judgments(kinds), r = reading(kinds), io = watcher(), {box, list} = sectionOf();
    const {fillSec} = await screens({laws: lawsOf({courtCase: r.courtCase}), precq: {words: (q) => [q]}, IntersectionObserver: io.IntersectionObserver}, {expose: ['fillSec'], replace: {lawQ: () => '공소청'}});
    await fillSec(box, 'court', async () => all, () => true); assert.deepEqual(r.asked, []);
    await io.near(4); assert.deepEqual(r.asked, [1, 2, 3, 4]);
    assert.deepEqual(list.rows.slice(0, 5).map((x) => [x.snip.isConnected, !!x.snip.innerHTML, x.end]), [[true, true, undefined], [false, false, 'lrow-end'], [false, false, 'lrow-end'], [true, true, undefined], [true, false, undefined]]);
    await io.near(2); assert.deepEqual(r.asked, [1, 2, 3, 4, 5, 6]);
  });
  test(dir + ' a judgment\'s line says how it ended once it is read, a reversal in red; one asked by an article, what was held on that article', async () => {
    const io = watcher(), {box, list} = sectionOf(), TWO = {date: '2015. 1. 2.', court: '대법원', courtName: '대법원', no: '2015다1', laws: '[1] 가상안전에관한규칙 제2조 / [2] 가상진흥법 제3조', points: '[1] 하천의 관리 [2] 가상진흥법 제3조의 가로등 설치 의무', summary: ''}, said = {1: '【주문】 원심판결을 파기하고, 사건을 가상고등법원에 환송한다. 【이유】 상고이유를 본다.', 2: '【주문】 상고를 기각한다. 【이유】 상고이유를 본다.'};
    const {fillSec} = await screens({laws: lawsOf({courtCase: async (ref) => ({...TWO, reason: said[/다(\d+)/.exec(ref)[1]]}), wholeOf: async () => null}), IntersectionObserver: io.IntersectionObserver, el: () => ({})}, {expose: ['fillSec'], replace: {lawQ: () => '가상진흥법 제3조'}});
    await fillSec(box, 'court', async () => judgments(['whole', 'whole'], {word: undefined, court: '대법원'}), () => true); await wait(20); await io.near(2); for (let k = 0; k < 50 && !list.rows[1].snip.innerHTML; k++) await wait(10);
    assert.deepEqual(list.rows.map((x) => [x.said.textContent, x.said.className]), [['파기환송', 'cn-res cn-hot'], ['상고기각', '']]);
    assert.match(list.rows[0].snip.innerHTML, /<mark>가상진흥법 제3조<\/mark>의 가로등 설치 의무/); assert.doesNotMatch(list.rows[0].snip.innerHTML, /하천/);
  });
  test(dir + ' a decision\'s line of text comes with its row and asks for no judgment; words its title alone has are shown in the title', async () => {
    const io = watcher(), asked = [], {box, list} = sectionOf(), long = '가로등이 꺼진 길에서 일어난 사고를 이유로 한 가상의 손실보상 청구를 제한한 조항이 재산권을 침해하는지 여부', of = (title, text) => ({title, topic: '', text, op: '', ophead: '', forms: ['가로등']});
    const {fillSec, lawRow} = await screens({laws: lawsOf({courtCase: async (r) => { asked.push(r); return null; }}), IntersectionObserver: io.IntersectionObserver}, {expose: ['fillSec', 'lawRow'], replace: {lawQ: () => '가로등'}});
    await fillSec(box, 'hj', async () => ({total: 1, exact: 1, rows: [{...row('hj', 1), says: of('짧은 제목', '가로등 앞의 자유')}]}), () => true); await io.near(9);
    assert.deepEqual([asked, list.rows[0].snip.isConnected], [[], true]);
    const line = (says) => lawRow.hj({...row('hj', 1), says}).replace(/^.*pq-snip[^>]*>/, '');
    assert.match(line(of(long, '입법자의 재량이 넓은 영역이다')), /^<mark>가로등<\/mark>이 꺼진 길/); assert.match(line(of(long, '그 가로등은 꺼져 있었다')), /^그 <mark>가로등<\/mark>은/); assert.match(line(of('가로등 사건', '재량이 넓다')), /^<mark>가로등<\/mark> 사건 — 재량이/);
  });
  test(dir + ' a judgment found by another way of saying the word: its line begins there, marked', async () => {
    const io = watcher(), {box, list} = sectionOf(), text = `${'다른 말이 길게 이어지는 가상의 판시사항이다 '.repeat(5)}개성공업지구 안 건물의 인도`, all = judgments(['whole'], {word: undefined, syn: ['개성공업지구']});
    const {fillSec} = await screens({laws: lawsOf({courtCase: async () => ({date: '2015. 1. 2.', laws: '', points: text, summary: ''})}), precq: {words: (q) => [q]}, IntersectionObserver: io.IntersectionObserver}, {expose: ['fillSec'], replace: {lawQ: () => '개성공단'}});
    await fillSec(box, 'court', async () => all, () => true); await io.near(1);
    assert.match(list.rows[0].snip.innerHTML, /^… .*<mark>개성공업지구<\/mark> 안 건물의 인도$/);
  });
  test(dir + ' a judgment found by a name: its line is the 판결요지 where that alone has the words, else the 판시사항', async () => {
    const io = watcher(), {box, list} = sectionOf(), said = [['나무 위의 집', '가나다라'], ['가나다라', '나무 위의 집'], ['가나다라', '마바사아']], all = judgments(['whole', 'whole', 'whole'], {word: undefined, at: 'name'});
    const {fillSec} = await screens({laws: lawsOf({courtCase: async (ref) => { const [points, summary] = said[Number(/다(\d+)/.exec(ref)[1]) - 1]; return {date: '2015. 1. 2.', laws: '', points, summary}; }}), precq: {words: (q) => [q]}, IntersectionObserver: io.IntersectionObserver}, {expose: ['fillSec'], replace: {lawQ: () => '나무 위의 집'}});
    await fillSec(box, 'court', async () => all, () => true); await io.near(3);
    assert.deepEqual(list.rows.map((x) => x.snip.innerHTML), ['<mark>나무 위의 집</mark>', '<em class="pq-at">판결요지</em> <mark>나무 위의 집</mark>', '가나다라']);
  });
  test(dir + ' one word asked: the judgments read not to hold it leave the list and its count, the unread stay', async () => {
    const run = async (pages) => {
      const kinds = pages.flat(), r = reading(kinds), io = watcher(), s = sectionOf(), all = judgments(kinds), size = pages[0].length;
      const {fillSec} = await screens({laws: lawsOf({courtCase: r.courtCase}), precq: {words: (q) => [q]}, IntersectionObserver: io.IntersectionObserver}, {expose: ['fillSec'], replace: {lawQ: () => '공소청'}});
      await fillSec(s.box, 'court', async (p) => ({...all, rows: all.rows.slice((p - 1) * size, p * size)}), () => true); await io.near(size);
      return {...s, io};
    };
    const a = await run([['apart', 'whole', 'apart', 'failed', 'other', 'none'], ['whole']]);
    assert.deepEqual([numbers(a.list), a.n.textContent, a.list.more.textContent, a.st.textContent], [[2, 4, 5, 6], '5건', '더 보기 · 4 / 5', '']);
    const b = await run([['apart', 'apart']]); assert.deepEqual([numbers(b.list), b.n.textContent, b.st.textContent, b.cls.has('is-empty')], [[], '', '없음', true]);
    // (a page of which none is left: the next one)
    const c = await run([['apart', 'apart'], ['whole', 'apart']]); assert.deepEqual([numbers(c.list), c.n.textContent, c.list.more], [[3, 4], '2건', null]);
    await c.io.near(2); assert.deepEqual([numbers(c.list), c.n.textContent], [[3], '1건']);
  });
  test(dir + ' 더 보기 pressed more than once: its page comes once; one that failed can be pressed again', async () => {
    const {box, list} = sectionOf(), all = judgments(Array(9).fill('whole')), asked = []; let down = true;
    const {fillSec} = await screens({laws: lawsOf({courtCase: async () => null}), precq: {words: (q) => [q]}, IntersectionObserver: watcher().IntersectionObserver}, {expose: ['fillSec'], replace: {lawQ: () => '공소청'}});
    await fillSec(box, 'court', async (p) => { asked.push(p); await wait(5); if (p > 1 && down) throw new Error('down'); return {...all, rows: all.rows.slice((p - 1) * 4, p * 4)}; }, () => true);
    const press = async () => { for (let k = 0; k < 3; k++) list.more.onclick?.({currentTarget: list.more}); await wait(30); };
    await press(); assert.deepEqual([asked, numbers(list), list.more.textContent], [[1, 2], [1, 2, 3, 4], '불러오지 못했습니다 · 다시 시도']);
    down = false; await press(); assert.deepEqual([asked, numbers(list), list.more.textContent], [[1, 2, 2], [1, 2, 3, 4, 5, 6, 7, 8], '더 보기 · 8 / 9']);
  });
  test(dir + ' the same in 전체: the next judgments in their place, and its count', async () => {
    const kinds = ['apart', 'whole', 'apart', 'whole', 'whole', 'failed', 'whole'], r = reading(kinds), io = watcher(), s = sectionOf(), counts = [];
    const {casesInto} = await screens({laws: lawsOf({courtCase: r.courtCase}), precq: {words: (q) => [q]}, IntersectionObserver: io.IntersectionObserver}, {replace: {caseAsks: async () => ({secs: [['hj', '', async () => page('hj', 0)], ['court', '', async () => judgments(kinds)]]})}});
    const first = await casesInto(s.list, '공소청', {live: () => true, count: (t) => counts.push(t), seen: () => true}); assert.deepEqual([first.label, numbers(s.list)], ['법원 판결 7건', [1, 2, 3, 4, 5]]);
    await io.near(5); assert.deepEqual([numbers(s.list), counts.at(-1), s.list.rows.slice(-2).map((x) => !!x.snip.innerHTML)], [[2, 4, 5, 6, 7], '법원 판결 5건', [false, false]]);
    await io.near(2); assert.deepEqual([numbers(s.list), s.list.rows.map((x) => x.snip.isConnected)], [[2, 4, 5, 6, 7], [true, true, true, false, true]]);
  });
  test(dir + ' under an article or a law: a side that did not answer is said to be unknown', async () => {
    const run = async (hj, ct) => {
      const n = {innerHTML: ''}, at = {innerHTML: '', isConnected: true, querySelector: () => n}, {casesLink} = await screens({laws: lawsOf({oldLaw: () => null}), hjq: {byArticle: hj}, precq: {words: () => [], citingAll: ct}}, {expose: ['casesLink']});
      casesLink(at, '가상진흥법 제3조', {law: '가상진흥법', art: 3, sub: 0, para: 0}, () => true); await wait(20); return n.innerHTML.replace(/<[^>]+>/g, '') || (/x-n">([^<]*)/.exec(at.innerHTML) || [])[1];
    };
    const down = async () => { throw new Error('502'); }, of = (n) => async () => ({total: n, rows: []});
    assert.deepEqual([await run(down, of(13)), await run(of(2), down), await run(of(2), of(13)), await run(of(0), of(13))], ['헌재 미확인 법원 판결 13건', '헌재 결정 2건 법원 미확인', '헌재 결정 2건 법원 판결 13건', '헌재 결정 0건 법원 판결 13건']);
  });
  test(dir + ' a decision\'s line: its name, number, day and result, red only when it strikes a law down, and whose opinion the passage is', async () => {
    const {lawRow} = await screens({}, {expose: ['lawRow']}), line = (result, says) => lawRow.hj({no: '2012헌가1', name: '가상 사건', date: '2015. 1. 2.', result, says});
    const red = (result) => /cn-hot[^>]*>([^<]*)/.exec(line(result))?.[1];
    assert.deepEqual(['위헌', '헌법불합치, 기각', '합헌', '기각', ''].map(red), ['위헌', '헌법불합치, 기각', undefined, undefined, undefined]);
    const html = line('합헌', {title: '가상의 자유', topic: '', text: '가로등 앞의 자유를 침해한다', op: '반대의견', ophead: '', forms: ['가로등']});
    assert.match(html, />반대의견</); assert.match(html, /<mark>가로등<\/mark>/); assert.doesNotMatch(line('합헌'), /의견/);
  });
  test(dir + ' 법령 asked offline, or 법제처 not answering, is not said to have none', async () => {
    const run = async (onLine, officialLaws) => {
      const none = {textContent: ''}, node = () => ({append() {}, appendChild() {}, before() {}, remove() {}, isConnected: true, querySelector: (q) => (q === '.none' ? none : null)}), box = {appendChild(x) { this.sec = x; }};
      const {lawNamesSec} = await screens({el: node, moleg: {terms: async () => [], lawSearch: officialLaws}, research: {PREFER: []}, navigator: {onLine}, laws: lawsOf({lawNames: async () => [], defines: async () => [], lawGoKr: {search: () => ''}})}, {expose: ['lawNamesSec'], replace: {lawLink: () => ({}), ruleSecs() {}, officialLaws}});
      await lawNamesSec(box, '가상의 낱말', () => true); await wait(20); return none.textContent || (/<p class="none">([^<]*)/.exec(box.sec.innerHTML) || [])[1];
    };
    const [off, down, none] = [await run(false, async () => []), await run(true, async () => { throw new Error('502'); }), await run(true, async () => [])];
    // (전체's line for 법령: the names could not be read, or were and none is like it)
    const all = async (onLine, lawNames) => { const {lawsInto} = await screens({navigator: {onLine}, research: {PREFER: []}, laws: lawsOf({lawNames, defines: async () => []})}, {expose: ['lawsInto'], replace: {articleAsk: () => null, titled: async () => ({on: null, arts: []}), officialLaws: async () => []}}); return (await lawsInto({}, '가상의 낱말', {live: () => true})).note; };
    const unread = async () => { throw Object.assign(new Error('offline'), {code: 'offline'}); };
    assert.match(await all(false, unread), /연결되면 검색할 수 있습니다/); assert.ok(!(await all(true, async () => [])));
    assert.equal(none, '법령 이름에 ‘가상의 낱말’ 검색 결과가 없습니다'); assert.equal(down, '지금은 법제처 자료에 닿지 않습니다'); assert.match(off, /검색할 수 있습니다/); assert.doesNotMatch(off, /없습니다/);
  });
  test(dir + ' similar decisions and judgments stand only where nothing holds every word', async () => {
    const list = (k, near, n) => ({total: n, exact: near ? 0 : n, kinds: [], rows: Array.from({length: n}, (_, i) => ({...row(k, i + 1), near}))});
    const {fillSec, bestCases, casesCount} = await screens({}, {expose: ['fillSec']}), s = sectionOf(); let html = '';
    s.list.insertAdjacentHTML = (w, x) => { html += x; }; await fillSec(s.box, 'hj', async () => list('hj', true, 3), () => true);
    assert.equal(s.n.textContent, '비슷한 결정 3건'); assert.match(html, /모든 낱말이 든 결정은 없어 비슷한 결정을 보입니다/);
    // (three of 헌재's, so the courts' own stand near the top; the rest, and the next page, by 더 보기)
    const two = sectionOf(), at = [], now = () => at.push([two.list.rows.length, two.list.more?.textContent]);
    await fillSec(two.box, 'hj', async (p) => ({...list('hj', true, p === 1 ? 20 : 5), marks: [], total: 25}), () => true); now();
    for (let k = 0; k < 2; k++) { two.list.more.click(); await wait(5); now(); }
    assert.deepEqual(at, [[3, '더 보기 · 3 / 25'], [20, '더 보기 · 20 / 25'], [25, undefined]]);
    // (some hold every word: all of those, three rows at the least, the like ones by 더 보기)
    const first = async (exact, n = 12) => { const x = sectionOf(), r = {...list('hj', false, n), marks: []}; r.rows.forEach((d, i) => { d.near = i >= exact; }); let t = ''; const put = x.list.insertAdjacentHTML; x.list.insertAdjacentHTML = function (w, h) { t += h; put.call(this, w, h); };
      await fillSec(x.box, 'hj', async () => ({...r, exact, near: n - exact}), () => true); const shown = x.list.rows.length, says = () => /여기부터 비슷한 결정/.test(t), before = says(); if (x.list.more) { x.list.more.click(); await wait(5); } return [shown, before, x.list.rows.length, says()]; };
    assert.deepEqual([await first(4), await first(1), await first(12), await first(2, 3)], [[4, false, 12, true], [3, true, 12, true], [12, false, 12, false], [3, true, 3, true]]);
    const of = (hj, court) => { const got = {hj: list('hj', ...hj), court: list('court', ...court)}; return [bestCases(got).map(([k]) => k[0]).join(''), casesCount(got)]; };
    assert.deepEqual(of([true, 9], [true, 9]), ['hhhcc', '비슷한 결정 9건 · 비슷한 판결 9건']);
    assert.deepEqual(of([true, 9], [false, 2]), ['cc', '법원 판결 2건']);
    assert.deepEqual(of([false, 9], [true, 9]), ['hhhhh', '헌재 결정 9건']);
  });
  // 전체 with its three sections played: what each is asked, and where 모두 보기 goes (the screens' clock runs ten times as fast)
  const allOf = async (typed, rows, fixed = null, more = false) => {
    const asked = [], gone = [], secs = [], said = [], states = [], press = {}, fold = {}, quiet = {add() {}, remove() {}, toggle() {}, contains: () => false};
    const sec = (k) => { const at = {hidden: false}, all = {dataset: {of: k}}, node = {dataset: {sec: k}, isConnected: true, classList: quiet, insertAdjacentHTML() {}, getBoundingClientRect: () => ({height: 9, top: 0, bottom: 9}), querySelector: (q) => (q === '.ask-again' ? null : {'.law-list': at, '.of-all': all}[q] || {textContent: ''})}; return {node, all}; };
    const box = {classList: {add() {}, toggle() {}}, addEventListener(t, f) { this.press = f; }, set innerHTML(h) { if (/class="none/.test(h)) states.push('none at all'); for (const m of h.matchAll(/data-sec="(\w+)"/g)) secs.push(sec(m[1])); }, get children() { return secs.map((x) => x.node); }};
    const play = (k) => async (at, q, o) => { asked.push([k, q]); if (o.said) said.push(k + ' ' + o.said.replace(/<[^>]*>/g, '')); const r = await rows[k](q, o); if (r.note != null) return r; return {n: r, label: '', note: '', ...(k === 'papers' ? {fixed} : {})}; };
    const {allView} = await screens({paperRef: () => null, paperLinkText: () => '', elsewhereRow: () => '', $: (q, x) => (x ? x.querySelector(q) : {getBoundingClientRect: () => ({top: 0, bottom: 900})}), srcGo: (k, q) => gone.push([k, q])}, {replace: {papersInto: play('papers'), casesInto: play('cases'), lawsInto: play('law'), slotState: (x, n, note) => states.push([x.dataset.sec, n, note]), slotAgain: (x, fn) => { states.push(x.dataset.sec + ' 다시 시도'); press[x.dataset.sec] = fn; }, slotFold: (x, label, open) => { states.push(x.dataset.sec + ' 보기'); if (open) fold[x.dataset.sec] = open; }, keepAnchor: (c, f) => f()}});
    await allView(box, typed, () => true, () => {}); await wait(60);
    for (const x of secs) box.press({target: {closest: () => x.all}});
    const by = (l, k) => l.filter((x) => x[0] === k).map((x) => x[1]);
    return {asked: ['papers', 'cases', 'law'].map((k) => by(asked, k).join(' ')), gone: ['papers', 'cases', 'law'].map((k) => by(gone, k).join(' ')), said, ...(more ? {states, press, fold} : {})};
  };
  test(dir + ' 전체: papers come after their section was drawn without any are drawn, and what could not be had is asked for again by its button', async () => {
    let come, down = true; const none = {n: 0, note: ''}, why = '지금은 판결 색인에 닿지 않습니다';
    const {states, press} = await allOf('가상의 말', {papers: (q, o) => (come ? 5 : (come = o.again, {n: 0, note: '일부 미확인'})), cases: () => (down ? {n: 0, note: why} : none), law: () => none}, null, true);
    const drawn = states.map(String); assert.deepEqual(drawn, ['papers,0,일부 미확인', 'papers 다시 시도', 'cases,0,' + why, 'cases 다시 시도', 'law,0,없음']);
    states.length = 0; come(); await wait(5); down = false; press.cases(); await wait(5);
    assert.deepEqual(states.map(String), ['papers,5,없음', 'cases,0,없음'], 'and never none at all under the papers');
    assert.deepEqual((await allOf('가상의 말', {papers: () => none, cases: () => none, law: () => none}, null, true)).states.at(-1), 'none at all');
    assert.ok(!(await allOf('가상', {papers: () => ({n: 0, note: '너무 흔한 낱말입니다'}), cases: () => 1, law: () => 1}, null, true)).press.papers, 'a word too common is not asked again');
    // (papersInto itself: none here when it is drawn, then some)
    let recs = [], calls = 0; const f = {hear: new Set(), pool: {recs}}, v = {srcs: [], shown: [], avail: () => recs, cmp: () => 0, lv: () => 0, countLine: () => ''}, {papersInto} = await screens({paperAsk: async () => ({f, v}), S: {index: {files: []}}, ppSearchHidden: () => false, ppWhyNone: () => '일부 미확인'}, {expose: ['papersInto']});
    await papersInto({classList: {add() {}}, isConnected: true}, '가상', {live: () => true, free: () => true, count() {}, again: () => { calls++; }}); recs = [{n: 1}]; for (const h of [...f.hear]) h(); assert.deepEqual([calls, f.hear.size], [1, 0]);
    // (and a section of 판례 or 법령)
    let lost = true; const s = sectionOf(), {fillSec} = await screens({}, {expose: ['fillSec'], replace: {courtSnips() {}}});
    await fillSec(s.box, 'court', async () => { if (lost) throw new Error('lost'); return page('court', 3); }, () => true); assert.equal(s.st.textContent, why);
    lost = false; s.sec.button.remove = () => {}; s.sec.button.onclick(); await wait(5); assert.equal(s.list.rows.length, 3);
  });
  test(dir + ' 전체: a misspelt word that 논문 can read only once the line is back is then asked of the others too; one it knows for no misspelling keeps none waiting', async () => {
    let back = false; const only = (w) => (q) => (q === w ? 3 : 0), cases = only('국가배상'), law = cases, off = '지금은 논문 자료에 닿지 않습니다';
    const {states, press} = await allOf('국가베상', {papers: () => (back ? {n: 5, note: '', fixed: {to: '국가배상', text: '‘국가배상’으로 검색했습니다'}} : {n: 0, note: off}), cases, law}, null, true);
    assert.deepEqual(states.map(String), ['papers,0,' + off, 'papers 다시 시도', 'cases,0,없음', 'law,0,없음']);
    states.length = 0; back = true; press.papers(true); await wait(20); assert.deepEqual(states.filter((x) => Array.isArray(x)).map((x) => x.slice(0, 2).join()).sort(), ['cases,3', 'law,3', 'papers,5']);
    const slow = await allOf('가상의 말', {papers: (q, o) => { o.reads(null); return new Promise(() => {}); }, cases: () => 0, law: () => 0}, null, true); await wait(400);
    assert.deepEqual(slow.states.map(String), ['cases,0,없음', 'law,0,없음']);
  });
  test(dir + ' 전체: a section asked again opens where it was pressed, waits behind 보기 where the line alone came back, and never folds what is read', async () => {
    let back = false; const down = () => (back ? {n: 5, note: ''} : {n: 0, note: '지금은 논문 자료에 닿지 않습니다'}), ask = async (pressed, rows) => { back = false; const r = await allOf('가상의 말', {cases: () => 5, law: () => 1, ...rows}, null, true); r.states.length = 0; back = true; Object.values(r.press)[0](pressed); await wait(20); return r.states.map(String); };
    assert.deepEqual(await ask(true, {papers: down}), ['papers,5,없음']);
    let twice; assert.deepEqual(await ask(true, {papers: (q, o) => { if (back && !twice) { twice = true; o.again(); } return down(); }}), ['papers,5,없음', 'papers,5,없음'], 'though it hears of them by itself too'); assert.deepEqual(await ask(false, {papers: down}), ['papers,5,없음', 'papers 보기']);
    // (one court's rows are read, the other found out to be lost only after they were drawn)
    let lost; const half = (q, o) => { lost ||= o.lost; return {n: 5, note: ''}; }, r = await allOf('가상의 말', {papers: () => 5, cases: half, law: () => 1}, null, true); assert.equal(r.press.cases, undefined);
    lost(); r.states.length = 0; r.press.cases(false); await wait(20); assert.deepEqual(r.states.map(String), ['cases,5,없음']);
    const got = [], s = sectionOf(), {slotAgain} = await screens(); slotAgain(s.sec, (pressed) => got.push(pressed)); s.sec.button.remove = () => {}; s.sec.button.onclick({}); s.sec.button.onclick(); assert.deepEqual(got, [true, false]);
  });
  test(dir + ' 전체: the order of the kinds by a law\'s name, though the index of names is late', async () => {
    const box = {classList: {add() {}, toggle() {}}, addEventListener() {}, children: [], set innerHTML(h) { this.order = [...h.matchAll(/data-sec="(\w+)"/g)].map((m) => m[1]).join(' '); }};
    const {allView} = await screens({paperRef: () => null, paperLinkText: () => '', laws: lawsOf({lawOf: () => new Promise(() => {})})});
    const order = async (q) => { await allView(box, q, () => true, () => {}, () => {}); return box.order.split(' ')[0]; };
    assert.deepEqual([await order('집시법'), await order('가상의 보호에 관한 법률'), await order('행정법'), await order('비례원칙')], ['law', 'law', 'papers', 'papers']);
  });
  test(dir + ' 전체 asks 판례 and 법령 in Hangul, and once more as 논문 read a misspelt word', async () => {
    const only = (w) => (q) => (q === w ? 3 : 0), rows = {papers: () => 5, cases: only('국가배상'), law: only('국가배상')}, fixed = {to: '국가배상', text: '‘국가배상’으로 검색했습니다'};
    assert.deepEqual(await allOf('國家賠償', rows), {asked: ['國家賠償', '국가배상', '국가배상'], gone: ['國家賠償', '國家賠償', '國家賠償'], said: []});
    assert.deepEqual(await allOf('국가베상', rows, fixed), {asked: ['국가베상', '국가베상 국가배상', '국가베상 국가배상'], gone: ['국가베상', '국가배상', '국가배상'], said: ['cases ' + fixed.text, 'law ' + fixed.text]});
    assert.deepEqual((await allOf('국가베상', rows)).asked, ['국가베상', '국가베상', '국가베상']);                                   // (not misspelt: none is none)
    assert.deepEqual((await allOf('국가베상', {...rows, cases: () => 1}, fixed)).asked, ['국가베상', '국가베상', '국가베상 국가배상']);   // (has its own)
    // a footnote read as its paper, or other years, is no misspelling
    const of = async (typed, x) => { const v = {srcs: [], shown: [], avail: () => [], cmp: () => 0, lv: () => 0, fixed: x, countLine: () => ''}, {papersInto} = await screens({paperAsk: async () => ({f: {hear: new Set()}, v}), S: {index: {files: []}}, ppWhyNone: () => ''}, {expose: ['papersInto']}); return !!(await papersInto({classList: {add() {}}}, typed, {live: () => true, free: () => true, count() {}})).fixed; };
    assert.deepEqual([await of('국가베상', {...fixed, author: '', year: ''}), await of('홍길동, "가상의 연구", 2020', {to: '가상의 연구', text: '', author: '홍길동', year: '2020'}), await of('가상의 연구 2020', {to: '가상의 연구', text: '', author: '', year: ''})], [true, false, false]);
  });
  test(dir + ' 전체 asked an article: 판례 first, its papers folded until their 보기 is pressed — then asked, without waiting for a law\'s text that is', async () => {
    const run = async (cases, law) => { const order = [], play = (k, f) => async () => { order.push(k); const r = await f(); order.push(k + '.'); return r; };
      const r = await allOf('가상진흥법 제3조', {law: play('law', law || (() => 1)), cases: play('cases', cases), papers: play('papers', () => 5)}, null, true); await wait(law ? 500 : 60);
      const before = r.asked.filter((x) => /^papers/.test(x)).join(' ');   // (not asked until its 보기 is pressed: no '검색 중' over the answer)
      r.fold.papers(); await wait(law ? 500 : 60);
      return [before, order.indexOf('papers') > Math.max(order.indexOf('cases'), order.indexOf('cases.')), r.states.filter((x) => String(x[0] || x).startsWith('papers') || /^papers/.test(x)).map((x) => (Array.isArray(x) ? x[1] : x))]; };
    assert.deepEqual([await run(() => 3), await run(() => wait(30).then(() => 3)), await run(() => { throw new Error('502'); }), await run(() => 3, () => wait(3000))], [['', true, [1, 'papers 보기', 5]], ['', true, [1, 'papers 보기', 5]], ['', true, [1, 'papers 보기', 5]], ['', true, [1, 'papers 보기', 5]]]);
  });
  test(dir + ' 판례 and 법령 asked in hanja are asked in Hangul', async () => {
    const asked = [], shown = [], ask = async (kind, S) => { const body = {children: [], appendChild() {}}; const {renderLaw} = await screens({S: {view: {kind}, ...S}, el: () => ({}), downNote() {}, setTimeout: () => 0}, {replace: {lawFrame: () => ({body, cols: {}}), setAsked(at, q) { shown.push(q); }, tellSecs() {}, casesView: (b, q) => asked.push(q), lawsView: (b, q) => asked.push(q)}}); await renderLaw({children: []}); };
    await ask('cases', {cq: '國家賠償 公務員'}); await ask('law', {lq: '憲法 第10條'}); assert.deepEqual(shown, ['國家賠償 公務員', '憲法 第10條']);
    assert.deepEqual(asked, ['국가배상 공무원', '헌법 제10조']);
  });
  test(dir + ' marks alone (a quotation mark, its words still to come) ask nothing: the first screen stays', async () => {
    const asked = [], ask = async (kind, typed) => {
      const body = {dataset: {}, children: [], appendChild() {}, querySelector: () => ({})}, S = {view: {kind}, cq: typed, lq: typed, aq: typed}, answer = (b, q) => asked.push(kind + ' ' + q);
      const {renderLaw} = await screens({S, $: (q, x) => x.querySelector(q), el: () => ({}), downNote() {}, paintSteps() {}, setTimeout: () => 0, laws: {...lawsOf(), lawIndex() {}}, research: {mine: async () => null}, ccnews: {mount() {}}, freshStart() {}, searchHome: async (c) => { c.innerHTML = 'first'; return null; }},
        {replace: {lawFrame: () => ({body, cols: {}}), setAsked() {}, tellSecs() {}, cnReady: async () => {}, casesView: answer, lawsView: answer}});
      await renderLaw({children: []}); return body.innerHTML;
    };
    for (const kind of ['cases', 'law']) for (const typed of ['“', '?!', '· · ·']) assert.equal(await ask(kind, typed), 'first', kind + ' ' + typed);
    assert.deepEqual(asked, []);
    assert.equal(await ask('cases', '“형'), undefined); assert.deepEqual(asked, ['cases “형']);
  });
  test(dir + ' the line of sections: there with the answer; one that comes late moves nothing that is read', async () => {
    const content = {scrollTop: 0}, told = {firstChild: null, n: 0, set innerHTML(x) { this.n = (x.match(/<button/g) || []).length; this.firstChild = x || null; }, classList: {contains: () => false}};
    const sec = (name) => ({dataset: {sec: name}, hidden: false, off: true, matches(q) { return q === 'section' || this.off; }, querySelector: () => ({cloneNode: () => ({querySelectorAll: () => [], textContent: name})}), querySelectorAll: () => [{textContent: '3건'}]});
    const a = sec('가'), b = sec('나'), {tellSecs} = await screens({$: (q, x) => (x ? x.querySelector(q) : content), MutationObserver: class { observe() {} disconnect() {} }}, {expose: ['tellSecs']});
    let shown = true;   // (the line stands over the answer, 44 px high, as on a phone)
    const box = {isConnected: true, hidden: false, children: [a, b], getClientRects: () => (shown ? [1] : []), getBoundingClientRect: () => ({top: shown ? 124 + (told.n ? 44 : 0) - content.scrollTop : 0}), querySelector: (s) => (s === '.law-told' ? own : a.off && b.off ? null : {})};
    let own = null;
    const anew = () => { a.off = b.off = true; told.innerHTML = ''; content.scrollTop = 0; return tellSecs({querySelector: () => told}, box, () => true); }, now = () => [told.n, box.getBoundingClientRect().top, content.scrollTop];
    let draw = anew(); a.off = b.off = false; draw(); assert.deepEqual(now(), [2, 168, 0], 'both with the answer');
    draw = anew(); a.off = false; draw(); assert.deepEqual(now(), [0, 124, 0]); b.off = false; draw(); assert.deepEqual(now(), [2, 168, 0], 'the second one late: nothing scrolled yet, the counts stay in sight');
    draw = anew(); a.off = false; draw(); content.scrollTop = 30; b.off = false; draw(); assert.deepEqual(now(), [2, 94, 74], 'read on already: the line read stays where it is');
    b.off = true; draw(); assert.deepEqual(now(), [1, 94, 74], 'one left: the line stays');
    draw = anew(); shown = false; a.off = false; draw(); b.off = false; shown = true; draw(); assert.deepEqual(now(), [2, 168, 0], 'made aside, then shown');
    // 법령 has a place for the line beside the text: written there, and nowhere else
    own = {classList: told.classList, firstChild: null, innerHTML: ''}; draw = anew(); a.off = b.off = false; draw(); assert.deepEqual([own.innerHTML.match(/<button/g).length, told.n], [2, 0]);
  });
  test(dir + ' 판례 on an article or a law: the way to its text is in the first section\'s head, and says which text', async () => {
    const drawn = async (q) => {
      const box = {innerHTML: '', classList: {add() {}, remove() {}}, querySelector: (q) => (/="(?:law|panel)"/.test(q) ? {dataset: {}} : null), querySelectorAll: () => []}, none = async () => ({total: 0, rows: []});
      const {casesView} = await screens({cases: {...cases, byLawAll: none, byLaw: none, byName: none}, hjq: {byArticle: none, search: none}, precq: {citingAll: none, search: none, words: () => []}, moleg: {interps: none}, setTimeout: () => 0}, {expose: ['casesView'], replace: {fillSec: () => new Promise(() => {}), slotState() {}, slotFold() {}}});
      await casesView(box, q, () => true); const heads = box.innerHTML.match(/<h2.*?<\/h2>/g) || [], ways = heads.map((h) => (/data-lq="([^"]*)" aria-label="([^"]*)"/.exec(h) || []).slice(1));
      assert.equal((box.innerHTML.match(/data-lq=/g) || []).length, ways.flat().length / 2); assert.deepEqual(ways.slice(1).flat(), []);
      return ways[0];
    };
    assert.deepEqual(await drawn('가상진흥법 제22조'), ['가상진흥법 제22조', '가상진흥법 제22조 조문 보기']); assert.deepEqual(await drawn('가상의 낱말'), []);
  });
  // (each section told what its answer was; narrowed: a choice kept with the question's place)
  test(dir + ' 판례 with nothing: said once under the heads — but what a source said of itself stays, and a choice that left nothing keeps what undoes it', async () => {
    const PLAIN = '없음', drawn = async (notes, {narrowed = false, off = false, found = 0} = {}) => {
      const secOf = (t) => ({hidden: false, dataset: {}, querySelectorAll: () => [], classList: {contains: () => false}, st: {textContent: t}, querySelector(q) { return q === '.slot-st' ? this.st : null; }}), secs = notes.map(secOf), empty = {hidden: true, textContent: ''};
      const box = {innerHTML: '', classList: {add() {}, remove() {}}, isConnected: true, querySelector: (q) => (q === '.law-empty' ? empty : q === '.cs-nar' ? (narrowed ? {} : null) : q === '[data-off]' ? (off ? {} : null) : /="acrc"|="court"/.test(q) ? null : secOf('')), querySelectorAll: (q) => (/^\.slot\.is-empty/.test(q) ? secs.slice(/:not/.test(q) ? 1 : 0) : [])}, none = async () => ({total: 0, rows: []});
      const {casesView} = await screens({cases: {...cases, byLawAll: none, byLaw: none, byName: none}, hjq: {byArticle: none, search: none}, precq: {citingAll: none, search: none, words: () => []}, moleg: {interps: none}, setTimeout: () => 0}, {expose: ['casesView'], replace: {fillSec: async () => found, slotFold() {}}});
      await casesView(box, '가상의 낱말', () => true); await wait(5); return [secs.map((s) => (s.hidden ? '' : s.st.textContent)), empty.hidden ? '' : 'said'];
    };
    assert.deepEqual(await drawn([PLAIN, PLAIN]), [['', ''], 'said']); assert.deepEqual(await drawn([PLAIN, '일부 미확인']), [['', '일부 미확인'], 'said']);
    assert.deepEqual(await drawn(['없음', PLAIN], {narrowed: true}), [['없음', PLAIN], '']); assert.deepEqual(await drawn([PLAIN, PLAIN], {narrowed: true, off: true}), [[PLAIN, PLAIN], 'said']);
    // (something found: only 헌재's and the courts' own heads say that they have none)
    assert.deepEqual(await drawn([PLAIN, PLAIN, '일부 미확인'], {found: 2}), [[PLAIN, '', '일부 미확인'], '']);
  });
  test(dir + ' an answer put back again and again is watched once', async () => {
    let on = 0; const {tellSecs} = await screens({$: () => null, MutationObserver: class { observe() { on++; } disconnect() { on--; } }}, {expose: ['tellSecs']}), box = {};
    for (let i = 0; i < 5; i++) tellSecs({querySelector: () => null}, box, () => true);
    assert.equal(on, 1);
  });
  test(dir + ' a question on its way: the frame says so until the answer is drawn, its line in the same go', async () => {
    const log = [], was = {matches: () => false, classList: {add: (c) => log.push(c)}, remove: () => log.push('gone')}, body = {dataset: {}, children: [was], appendChild() {}}; let answer = null;
    const {renderLaw} = await screens({S: {view: {kind: 'cases'}, cq: '가상의 물음'}, el: () => ({}), downNote() {}, paintSteps() {}, boxWait: (on) => log.push(on ? 'glass beats' : 'glass still'), setAttr: (x, k, v) => log.push(`${k} ${v}`), setTimeout: () => 0},
      {replace: {lawFrame: () => ({body, cols: {}}), setAsked: () => log.push('asked'), staleAsked() {}, tellSecs: () => () => log.push('line'), casesView: (b, q, live, commit) => { answer = commit; }}});
    await renderLaw({children: []}); assert.deepEqual(log.splice(0), ['is-stale', 'aria-busy true', 'glass beats']);
    answer(); assert.deepEqual(log, ['gone', 'glass still', 'aria-busy null', 'asked', 'line']);
  });
  test(dir + ' 헌재 answering late over the judgments being read: the one at the top of the view stays there', async () => {
    const {box, list} = sectionOf(), at = {scrollTop: 400, isConnected: true, getBoundingClientRect: () => ({top: 0}), querySelectorAll: () => [read]};
    const read = {isConnected: true, getBoundingClientRect: () => { const top = 900 + list.rows.length * 100 - at.scrollTop; return {height: 90, top, bottom: top + 90}; }};   // (a judgment under 헌재's section)
    list.closest = (q) => (q === '.content' ? at : null); box._slots = {shown: true};
    const {fillSec} = await screens({}, {expose: ['fillSec'], replace: {courtSnips() {}}});
    assert.equal(read.getBoundingClientRect().top, 500); await fillSec(box, 'hj', async () => page('hj', 5), () => true);
    assert.deepEqual([list.rows.length, read.getBoundingClientRect().top], [5, 500]);
  });
  test(dir + ' one case asked: its card learns the 등 the court names late, and its book', async () => {
    const d = {no: '2090헌바1', name: '가상 사건', result: '합헌'}, late = () => { let come; return [new Promise((ok) => { come = ok; }), () => come()]; }, [heading, named] = late(), [book, read] = late(), box = {isConnected: true};
    const {caseCard} = await screens({cases: {...cases, decision: async () => d, book: () => book, headingOf: () => heading, citeHtml: (x) => x.no + (x.joined ? '등' : '') + (x.vs || '')}}), said = () => /<span>(.*?)<\/span>/.exec(box.innerHTML)[1].replace(/<[^>]*>/g, '');
    await caseCard(box, d.no, () => true); assert.equal(said(), '2090헌바1\u00a0·\u00a0합헌'); assert.doesNotMatch(box.innerHTML, /cn-hot/);
    d.result = '위헌'; await caseCard(box, d.no, () => true); assert.match(box.innerHTML, /<em class="cn-res cn-hot">위헌<\/em>/); d.result = '합헌'; await caseCard(box, d.no, () => true);   // (red on the card as in its row)
    d.joined = true; named(); await wait(1); assert.equal(said(), '2090헌바1등\u00a0·\u00a0합헌');
    d.vs = ', 판례집 1'; read(); await wait(1); assert.equal(said(), '2090헌바1등, 판례집 1\u00a0·\u00a0합헌');
  });
  test(dir + ' a holding broken in the middle of a word goes on; the items of a list, and a text that is no list, stay as they are', () => {
    const list = '가. 이 사건 조항이 법률우\n위원칙을 위반하는지 여부\n나. 재판관의 의견(가상의\n의견)\n다. 침해하는지\n여부';
    assert.deepEqual(cases.joinPoints(list).split('\n'), ['가. 이 사건 조항이 법률우위원칙을 위반하는지 여부', '나. 재판관의 의견(가상의의견)', '다. 침해하는지여부']);
    for (const t of ['1. 가상의 첫째 여부\n가로등에 관한 사례\n2. 둘째', '이 사건은 끝나지\n않았다']) assert.equal(cases.joinPoints(t), t);
  });
  test(dir + ' one case asked while the court\'s data is out of reach: said, and one press asks again', async () => {
    const box = {isConnected: true}, d = {no: '2090헌바1', name: '가상 사건', result: '합헌'}; let down = true;
    const {caseCard} = await screens({cases: {...cases, decision: async () => { if (down) throw Object.assign(new Error('off'), {code: 'server'}); return d; }, book: async () => null, headingOf: () => null, citeHtml: (x) => x.no, askAgain: (at, fn) => { at.again = fn; }}});
    await caseCard(box, d.no, () => true); assert.match(box.innerHTML, /지금은 헌법재판소 판례정보에 닿지 않습니다/);
    down = false; await box.again(); assert.match(box.innerHTML, /data-case-open="2090헌바1"/);
    // (the index on this device has it: not said to be out of reach while the index is still coming, and there without waiting for the court)
    for (const decision of [async () => { throw Object.assign(new Error('off'), {code: 'server'}); }, async () => null, () => new Promise(() => {})]) {
      let come; const m = await screens({hjq: {decision: () => new Promise((ok) => { come = ok; })}, cases: {...cases, decision, citeHtml: (x) => x.no, askAgain() {}}}), at = {isConnected: true}, drawn = m.caseCard(at, d.no, () => true);
      await wait(5); assert.match(at.innerHTML, /검색 중…/); come(d); assert.notEqual(await Promise.race([drawn, wait(200).then(() => 'waits')]), 'waits'); assert.match(at.innerHTML, /<b>가상 사건<\/b>/);
    }
  });
  test(dir + ' one case asked: what the shelf cites it in joins once its card is there', async () => {
    for (const kind of ['cno', 'court']) {
      const sec = {querySelector: () => ({})}, box = {querySelector: () => ({}), appendChild: (x) => assert.equal(x, sec)}; let come = null;
      const card = () => new Promise((ok) => { come = ok; }), {casesView} = await screens({el: () => sec, courtCard: card, pageHits: async () => {}}, {expose: ['casesView'], replace: {caseCard: card, oneCase: () => ({[kind]: kind === 'cno' ? '2090헌바1' : {no: '2090다1'}})}});
      await casesView(box, '가상', () => true); await wait(5); assert.equal(sec.hidden, true, kind);
      come(); await wait(5); assert.equal(sec.hidden, false, kind);
    }
  });
  test(dir + ' the way from an article\'s cases to its text says the law\'s name as it is written, a name lawyers use as it was asked', async () => {
    const {caseAsks} = await screens({laws: lawsOf({lawOf: async () => ({name: '가상 및 시험에 관한 법률'})})}), head = async (q) => /aria-label="([^"]*) 조문 보기"/.exec((await caseAsks(q)).way)[1];
    assert.deepEqual([await head('가상 및 시험에 관한 법률 제3조 제2항'), await head('구 가상및시험에관한법률 제3조'), await head('가시법 제3조')], ['가상 및 시험에 관한 법률 제3조 제2항', '구 가상 및 시험에 관한 법률 제3조', '가시법 제3조']);
  });
  test(dir + ' 전체, 판례 and 법령 gone back to are put back as they were left; asked anew, or left unfinished, they are asked', async () => {
    for (const [kind, k] of [['all', 'aq'], ['cases', 'cq'], ['law', 'lq']]) {
      let step = false, live; const asked = [], S = {view: {kind}}, c = {children: []}, body = {dataset: {}, children: [], appendChild(x) { this.children.push(x); }, replaceChildren(x) { this.children = [x]; }};
      const list = () => { const b = {textContent: '', wait: false, matches: () => false, classList: {add() {}, remove() {}}, remove: () => body.children.splice(body.children.indexOf(b), 1), querySelectorAll: () => [], querySelector: (q) => (q.includes('.lrow') || (b.wait && q === '.is-wait') ? {} : null)}; return b; };
      const view = (b, q, on, commit) => { asked.push(q); live = on; commit(); };
      const {renderLaw} = await screens({S, el: list, downNote() {}, paintSteps() {}, setTimeout: () => 0, isStep: () => step, allView: view, favShow() {}},
        {replace: {lawFrame: () => ({body, cols: {}}), setAsked() {}, staleAsked() {}, tellSecs: () => () => {}, casesView: view, lawsView: view}});
      const go = async (q, back) => { S[k] = q; step = !!back; c._left = false; await renderLaw(c); return body.children[0]; };
      const a = await go('가상의 물음'); await go('다른 물음'); assert.equal(await go('가상의 물음', true), a, kind); assert.deepEqual([asked, c._left], [['가상의 물음', '다른 물음'], true]);
      await go('다른 물음'); assert.notEqual(await go('가상의 물음'), a, 'asked, not gone back to');
      const left = async (what) => { await go('다른 물음'); const b = await go('셋째 물음'), on = live; what(b); await go('다른 물음'); what(b, on); return (await go('셋째 물음', true)) === b; };
      for (const [name, what, back] of [
        ['a section still waiting', (b) => { b.wait = true; }, false],
        ['불러오는 중', (b) => { b.textContent = '더 보기 불러오는 중…'; }, false],
        ['헌재 out of reach', (b) => { b.textContent = '지금은 헌법재판소 자료에 닿지 않습니다'; }, false],
        ['법제처 alone out of reach', (b) => { b.textContent = '지금은 법제처 자료에 닿지 않습니다'; }, true],
        ['the courts out of reach', (b) => { b.textContent = '헌재 결정 9건 · 법원 미확인'; }, false],
        ['a decision whose result the index does not know', (b) => { b.textContent = '각하 4건 · 결론 미확인 1건'; }, true],
        ['a part that came while another screen was shown', (b, on) => { on?.(); }, false],
        ['a row only gone on being read', (b, on) => { on?.quiet(); }, true],
      ]) assert.equal(await left(what), back, `${kind}: ${name}`);
    }
  });
  test(dir + ' a judgment\'s line for an article: where it is named with its law, not another law\'s article or a word of the name', async () => {
    const {snipAt, artIn} = await screens({}, {expose: ['snipAt', 'artIn']}), line = (names, a, text) => snipAt(text, [artIn(names, a)]).replace(/<mark>/g, '[').replace(/<\/mark>/g, ']');
    const law = ['가상의 집회 및 시위에 관한 법률', '가집법'], far = '다른 말이 길게 이어지는 가상의 판시사항이다 '.repeat(5);
    for (const [names, a, text, want] of [
      [law, {art: 11}, '형벌에 관한 법률조항 · 가상의 집회 및 시위에 관한 법률 제11조 제1호', '형벌에 관한 법률조항 · [가상의 집회 및 시위에 관한 법률 제11조] 제1호'],
      [law, {art: 11}, '구 가상의집회및시위에관한법률(2007. 5. 11. 법률 제1호로 전부 개정되기 전의 것) 제10조, 제11조', '구 [가상의집회및시위에관한법률](2007. 5. 11. 법률 제1호로 전부 개정되기 전의 것) 제10조, [제11조]'],
      [law, {art: 11}, '가집법 제11조의2, 가상도로법 제11조, 가집법 제11조', '가집법 제11조의2, 가상도로법 제11조, [가집법 제11조]'],
      [['가형법'], {art: 92}, '군가형법 제92조', '군가형법 제92조'],
      [['대한민국헌법', '헌법'], {art: 37, para: 2}, '행정법 제3조 제2항, 헌법 제10조, 제37조 제2항', '행정법 제3조 제2항, [헌법] 제10조, [제37조 제2항]'],
    ]) assert.equal(line(names, a, text), want);
    assert.match(line(law, {art: 11}, `${far}가상도로법 제2조 ${far}가집법 제11조의 뜻`), /^… .*\[가집법 제11조\]의 뜻$/);   // (the line begins near it)
    assert.equal(line(law, {art: 11}, '가상도로법 제11조 제1항의 관한 부분'), '가상도로법 제11조 제1항의 관한 부분');
  });
  test(dir + ' an article opened from a citation of its old text, and the same article asked by itself, are two answers', async () => {
    let step = false; const S = {view: {kind: 'law'}, lq: '가상법 제3조'}, c = {children: []}, body = {dataset: {}, children: [], appendChild(x) { this.children.push(x); }, replaceChildren(x) { this.children = [x]; }};
    const list = () => { const b = {textContent: '', matches: () => false, classList: {add() {}, remove() {}}, remove: () => body.children.splice(body.children.indexOf(b), 1), querySelectorAll: () => [], querySelector: (q) => (q.includes('.law-card') ? {} : null)}; return b; };
    const {renderLaw} = await screens({S, el: list, downNote() {}, paintSteps() {}, setTimeout: () => 0, isStep: () => step, favShow() {}},
      {replace: {lawFrame: () => ({body, cols: {}}), setAsked() {}, staleAsked() {}, tellSecs: () => () => {}, lawsView: (b, q, on, commit) => commit()}});
    const go = async (q, old, back) => { S.lq = q; S.lold = old && {q, old}; step = !!back; await renderLaw(c); return body.children[0]; };
    const then = await go('가상법 제3조', '2010. 1. 1. 개정되기 전의 것'), other = await go('가상법 제4조'), now = await go('가상법 제3조');
    assert.equal(await go('가상법 제4조', null, true), other);
    assert.equal(await go('가상법 제3조', '2010. 1. 1. 개정되기 전의 것', true), then);
    await go('가상법 제4조', null, true); assert.equal(await go('가상법 제3조', null, true), now);
    // one after the other, nothing in between: '현행 조문으로 가기' on the card of the old text, and a citation of that text on today's
    const old = await go('가상법 제3조', '2010. 1. 1. 개정되기 전의 것'), today = await go('가상법 제3조'); assert.notEqual(old, now); assert.notEqual(today, old);
    assert.equal(await go('가상법 제3조'), today);   // (the same again: drawn once)
  });
  test(dir + ' 전체 left and put back goes on hearing of its papers; what only goes on later leaves no mark, a part that is lost does', async () => {
    let on = true; const counts = [], lost = [], f = {hear: new Set()}, v = {srcs: [], shown: [], avail: () => [], cmp: () => 0, lv: () => 0, countLine: () => '3편'}, at = {classList: {add() {}}, isConnected: true};
    const live = Object.assign(() => on || !lost.push(1), {quiet: () => on}), heard = () => { for (const h of [...f.hear]) h(); return counts.length; };
    const {papersInto} = await screens({paperAsk: async () => ({f, v}), S: {index: {files: []}}, ppWhyNone: () => ''}, {expose: ['papersInto']});
    await papersInto(at, '가상', {live, free: () => true, count: (t) => counts.push(t)});
    assert.equal(heard(), 1); on = false; assert.equal(heard(), 1); on = true; assert.equal(heard(), 1); assert.deepEqual(lost, []);
    for (const go of at._read) go(); assert.deepEqual([counts.length, heard()], [2, 3]);
    // 국회입법조사처's reports on a law come after its screen was left: lost, and said so though their place is gone from the page
    const {lawSection} = await loadPart(new URL(dir, import.meta.url), 'nars.js', {api: {}, papers: {}}, {replace: {forLaw: async () => { on = false; sec.isConnected = false; return {items: [{}]}; }, paint() {}}}), sec = {isConnected: true, hidden: false, classList: {add() {}}};
    assert.equal(await lawSection(sec, '가상법', {live}), 0); assert.deepEqual([sec.hidden, lost], [true, [1]]);
  });
  test(dir + ' a list left and put back goes on reading its rows', async () => {
    let on = true; const kinds = Array(5).fill('whole'), gate = [], asked = [], io = watcher(), {box, list} = sectionOf();
    const {fillSec, goOnReading} = await screens({laws: lawsOf({courtCase: (ref) => { asked.push(Number(/다(\d+)/.exec(ref)[1])); return new Promise((ok) => gate.push(() => ok({date: '2015. 1. 2.', laws: '', ...TEXT.whole}))); }}), precq: {words: (q) => [q]}, IntersectionObserver: io.IntersectionObserver}, {expose: ['fillSec', 'goOnReading'], replace: {lawQ: () => '공소청'}});
    await fillSec(box, 'court', async () => judgments(kinds), () => on);
    await io.near(1); const first = list.rows[0].snip; on = false; await io.near(2); first.isConnected = false; gate.shift()(); await wait(5);
    assert.deepEqual([asked, !!first.innerHTML], [[1], true], 'what was on its way is kept, nothing more asked');
    on = true; goOnReading({querySelector: () => null, querySelectorAll: (q) => (q === '.law-list' ? [list] : [])}, () => on); await wait(5); assert.deepEqual(asked, [1, 2, 3]);
    gate.shift()(); await io.near(1); assert.deepEqual(asked, [1, 2, 3, 4]);
  });
  const sheet = () => ({innerHTML: '', insertAdjacentHTML(where, html) { assert.equal(where, 'beforeend'); this.innerHTML += html; }, querySelector(q) { return this.innerHTML.includes(q === '.lrow' ? 'class="lrow' : q.slice(1, -1)) || null; }});
  test(dir + ' a court lost only after the other\'s rows stand is told, and asked again comes under them; what is merely not read yet is not lost', async () => {
    let up = false, lost = 0, said; const secs = [['hj', '', async () => page('hj', 9)], ['court', '', () => wait(900).then(() => { if (!up) throw new Error('lost'); return page('court', 558); })]];
    const s = await screens({}, {replace: {caseAsks: async () => ({secs}), courtSnips() {}}}), at = sheet(), ask = () => s.casesInto(at, '가상의 물음', {live: () => true, count: (t) => { said = t; }, seen: () => true, lost: () => { lost++; }});
    const r = await ask(), rows = at.innerHTML, n = (re) => at.innerHTML.match(re)?.length || 0; assert.equal(r.lost, false); await wait(1000);
    assert.deepEqual([lost, r.lost, said, at.innerHTML], [1, true, '헌재 결정 9건 · 법원 미확인', rows]);
    up = true; const again = await ask(); await wait(1000); assert.ok(at.innerHTML.startsWith(rows)); assert.deepEqual([n(/data-case-open/g), n(/data-court-open/g) > 0, lost, again.lost, said], [5, true, 1, false, '헌재 결정 9건 · 법원 판결 558건']);
    for (const [miss, want] of [['soon', false], ['whole', false], ['part', true]]) { const one = await screens({}, {replace: {caseAsks: async () => ({secs: [['court', '', async () => ({...page('court', 3), miss})]]}), courtSnips() {}}}); assert.equal((await one.casesInto(sheet(), '가상의 물음', {live: () => true, count() {}, seen: () => true, lost() {}})).lost, want, miss); }
  });
  test(dir + ' 헌재 answering after the rows were drawn: said to be on its way, then its rows; under those there where they are being read', async () => {
    const run = async (seen, late = () => page('hj', 9)) => {
      const secs = [['hj', '', () => wait(900).then(late)], ['court', '', async () => page('court', 558)]], counts = [], snips = [];
      const s = await screens({}, {replace: {caseAsks: async () => ({secs}), courtSnips: () => snips.push(1)}});
      const at = sheet(), r = await s.casesInto(at, '가상의 물음', {live: () => true, count: (t) => counts.push(t), seen: () => seen, lost() {}}), first = at.innerHTML;
      assert.equal(r.label, '법원 판결 558건 · 헌재 결정 검색 중'); await wait(1000);
      assert.equal(r.label, counts[0], 'a section drawn only now says how it is now');
      return [counts, at.innerHTML.startsWith(first), /2012헌가1/.test(at.innerHTML), snips.length];
    };
    { const counts = []; let drop; const secs = [['hj', '', () => new Promise(() => {})], ['court', '', async () => page('court', 558)]], s = await screens({dropRow() {}}, {replace: {caseAsks: async () => ({secs}), courtSnips: (a, q, l, f) => { drop = f; }}});
      const at = {querySelectorAll: () => [], querySelector: () => ({}), insertAdjacentHTML() {}}; await s.casesInto(at, '가상의 물음', {live: () => true, count: (t) => counts.push(t), seen: () => true}); await drop([{dataset: {courtOpen: '없는 줄'}}]);
      assert.match(counts.join(), /^[^,]*557건 · 헌재 결정 검색 중$/); }
    const [a, b, c] = await Promise.all([run(false), run(true), run(true, () => { throw new Error('none'); })]), both = ['헌재 결정 9건 · 법원 판결 558건'];
    assert.deepEqual(a, [both, false, true, 2]); assert.deepEqual(b, [both, true, true, 2]); assert.deepEqual(c, [['헌재 미확인 · 법원 판결 558건'], true, false, 1]);
  });

  // what the court's own news has and no index yet (fresh.js), given as it gives it
  const posted = (n, day, points, refs, more = {}) => ({news: true, no: `2026다${n}`, nos: `2026다${n}`, court: '대법원', day, name: '가상 사건', cat: '민사', eb: 0, about: points, points, refs, ...more});
  test(dir + ' a judgment only the news has is found by its words and on its article, at its place, and leaves once the index has it', async () => {
    const js = [['대법원', 1, 0, '전합 사건', '가로등 하자', ''], ['대법원', 0, 0, '옛 사건', '가로등 하자', ''], ['가상지방법원', 0, 0, '하급심 사건', '가로등 하자', '']], q = await index(js);
    q.takeNews(async () => []); assert.equal((await q.search('가로등 하자')).total, 3);
    const news = [posted(8, '20261201', '가로등 하자', ['가상법|5']), posted(9, '20261210', '가로등 하자', ['가상법|5']), posted(7, '20261211', '다른 말', [], {eb: 1})]; q.takeNews(async () => news);
    const nos = async (page, size) => (await q.search('가로등 하자', page, size)).rows.map((r) => r.no);
    assert.deepEqual([await nos(1, 2), await nos(2, 2), await nos(3, 2)], [['2015다1', '2026다9'], ['2026다8', '2015다2'], ['2015다3']]);
    q.takeNews(async () => []); assert.deepEqual(await nos(2, 2), ['2026다8', '2015다2'], 'the pages after are of the list shown'); assert.equal((await q.search('가로등 하자')).total, 3);
    const one = (await (q.takeNews(async () => news), q.newOn('가상법|5'))); assert.deepEqual([one.whole, one.rows.map((r) => [r.no, r.date, r.text])], [true, [['2026다9', '2026. 12. 10.', '가로등 하자'], ['2026다8', '2026. 12. 1.', '가로등 하자']]]);
  });
  test(dir + ' on its article a new judgment stands above the leading ones, the newest first; one of an older day the index has taken in late does not', async () => {
    const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10).replace(/-/g, ''), js = Array.from({length: 30}, (_, i) => ['대법원', i < 20 ? 1 : 0, 0, '가상 사건', '다툼', '']);
    const late = {base: 't', have: ['2026다2'], top: 20, docs: [[0, '2010다1', '대법원', day(4000), '가상 사건', '민사', '2010다1', 1, '다툼', '', ['가상법|5']], [30, '2026가합2', '가상지방법원', day(50), '가상 사건', '민사', '2026가합2', 0, '다툼', '', ['가상법|5']]]};
    const q = await index(js, undefined, {'a/0.json': {'가상법|5': js.map((_, i) => i)}, 'late.json': late}); q.takeNews(async () => [posted(3, day(2), '다툼', ['가상법|5'])]);
    const r = await q.citingAll('가상법', 5, 0, 1, 5); assert.deepEqual([r.total, r.now, r.rows.map((x) => x.no)], [33, 33, ['2026다3', '2026가합2', '2010다1', '2015다1', '2015다2']]);
    assert.deepEqual((await q.search('다툼', 1, 2)).rows.map((x) => x.no), ['2010다1', '2015다1'], 'the search by words keeps its order');
  });
  test(dir + ' a row the news alone has shows what was at issue, and asks no one for the judgment', async () => {
    const asked = [], io = watcher(), {box, list} = sectionOf(), {fillSec} = await screens({laws: lawsOf({courtCase: async (r) => { asked.push(r); return null; }}), precq: {words: (q) => [q]}, IntersectionObserver: io.IntersectionObserver}, {expose: ['fillSec'], replace: {lawQ: () => '가로등'}});
    const row = (n, more) => ({no: `2026다${n}`, court: '대법원', date: '2026. 12. 10.', name: '가상 사건', at: 'points', ...more});
    await fillSec(box, 'court', async () => ({total: 2, exact: 2, rows: [row(8, {text: '가로등의 하자가 문제 된 사건'}), row(9)]}), () => true); await io.near(2);
    assert.match(list.rows[0].snip.innerHTML, /<mark>가로등<\/mark>의 하자가 문제 된 사건/); assert.equal(asked.length, 1); assert.match(asked[0], /2026다9/);
  });
}

// 헌재's index (hjq/) made as shipped, by _tools/hj_index.py, of invented answers of the court's service: its list of decisions, its
// leading ones, its digest of holdings
const TOOLS = fileURLToPath(new URL('site/shelf/_tools', import.meta.url)), answer = (rows) => JSON.stringify({header: {resultCode: '0'}, body: {totalCount: rows.length, items: {item: rows}}});
const listed = (eventNo, rstaDate, rstaRsta, eventNm, more = {}) => ({eventNum: '1', eventNo, eventNm, panreType: '판례집', jgdmtCort: '전원재판부', rstaRsta, rstaDate, ...more});
const leading = (eventNo, day, nick, title) => ({seq: '7', nick, title, eventNo, classNm: '가상 영역에 관한 결정', adjudgeDt: day});
const LIST = [
  listed('2091헌바5', '20910301', '합헌', '가상진흥법 제3조 위헌소원'), listed('2090헌가1,2090헌바2(병합)', '20900901', '위헌', '가상집회법 제10조 위헌제청'),
  listed('2089헌마3', '20890801', '기각,각하', '가로등 설치 처분 취소'), listed('2088헌마4', '20880701', '헌법불합치', '가상진흥법 제3조 제2항 위헌확인'), listed('2087헌마6', '20870601', '기각', '다른 처분 취소'),
];
const held = (title, cntntpth, content) => ({seqNo: '1', title, cntntpth, content});
const DIGEST = [
  held('가로등 아래 집회의 자유', '헌법편 > 제2장 > 제21조(언론·출판의 자유) > 제1항 > 【집회의 자유】', '가로등 아래에서 모일 자유는 집회의 자유에 든다.<br>헌재 2090. 9. 1. 2090헌가1등, 판례집 9-1, 1, 5<br>- 반대의견(재판관 가나다)<br>가로등이 어두우면 모일 자유도 없다는 말이다.'),
  held('재산권의 뜻', '헌법편 > 제2장 > 제23조(재산권)', '재판 결과를 심판소에서 다투는 헌법소원 말고 다른 길이 있다.<br>헌재 2089. 8. 1. 2089헌마3, 판례집 8-1, 1, 5'),
  held('재판소원의 허용 여부', '헌법재판소법편 > 제68조(청구 사유)', '재판소원은 허용되지 않는다.<br>헌재 2087. 6. 1. 2087헌마6, 판례집 7-1, 1, 5'),
];
const hjDir = mkdtempSync(path.join(tmpdir(), 'hj-index-')), HJ = path.join(hjDir, 'hjq'); process.on('exit', () => rmSync(hjDir, {recursive: true, force: true}));
mkdirSync(path.join(hjDir, 'od')); for (const [f, rows] of [['full-01', LIST], ['lead', [leading('2090헌가1', '20900901', '가로등 집회 사건', '가상집회법 제10조 위헌제청')]], ['dig-1-1', DIGEST]]) writeFileSync(path.join(hjDir, 'od', f + '.json'), answer(rows));
execFileSync('python3', ['-B', path.join(TOOLS, 'hj_index.py'), path.join(hjDir, 'od'), HJ]);
// (a second one, of a digest as it is written: opinions, slips in a number, an entry on two articles, joined cases, words that only touch)
const src = (no, y, p, more = '') => `헌재 20${y}. 1. 1. ${no}, 판례집 ${y}-1, ${p}, ${p + 5}${more}`, on = (law, title, content) => held(title, `기타 법령편 > 법령편 > <가> > ${law}`, content);
const PLAIN = path.join(hjDir, 'plain'); mkdirSync(path.join(hjDir, 'od2')); for (const [f, rows] of [
  ['full-01', [listed('2080헌가1', '20800101', '위헌', '가상주차법 제5조 위헌제청'), listed('2081헌바2', '20810101', '합헌', '가상주차법 제5조 위헌소원'), listed('2082헌마3', '20820101', '기각', '가상노점법 제7조 위헌확인'),
    listed('2082헌마9', '20820101', '각하', '가상간판법 제2조 위헌확인'), listed('2083헌바4', '20830101', '위헌', '가상벌칙법 제9조 위헌소원'), listed('2084헌마5', '20840101', '기각', '전광판 가산점 사건')]],
  ['lead', [leading('2083헌바4&#8231;15, 2084헌바1(병합)', '20830101', '벌칙 사건', '가상벌칙법 제9조 위헌소원')]],
  ['dig-1-1', [
    on('가상주차법', '제5조(주차)', `주차를 막는 것은 지나치지 않다.<br>${src('2080헌가1', 80, 1)}<br>${src('2081헌바2', 81, 10)}<br>- 반대의견(재판관 나나나)<br>주차할 곳이 사라진다.<br>판례집 81-1, 10, 18`),
    on('가상노점법', '제7조(노점)', `노점을 알리게 한 것은 옳다.<br>${src('2082헌마3', 82, 20)}<br>- 반대의견(재판관 가가가)<br>노점은 살길이다.<br><br>노점의 자리를 정한 것도 옳다.<br>${src('2082헌마3', 82, 20)}<br><br>？ 제7조(노점)【자리】<br>${src('2082헌마3', 82, 20)}`),
    on('가상간판법', '제2조(간판)', `간판의 크기를 정한 것은 옳다.<br>${src('2082헌마9', 82, 90)}`), held('간판의 빛깔', '헌법편 > 제2장 > 제15조(직업선택의 자유)', `간판의 빛깔은 스스로 고른다.<br>${src('2082헌바9', 82, 90)}`),
    on('가상간판법', '제3조(글씨)', `간판의 글씨를 정한 것은 옳다.<br>${src('2082헌마3', 82, 90)}`),
    on('가상벌칙법', '제9조(벌칙) 제1항, 제10조(미수) 제2항 중 제9조에 관한 부분', `2. 재판관 다다다의 별개의견<br>벌칙이 무겁다.<br>${src('2083헌바4', 83, 30)}`),
    held('통신시간과 장소', '헌법편 > 제2장 > 제18조(통신)', `통신시간·통신장소를 적게 한다.<br>${src('2084헌마5', 84, 40)}`), held('성 매매의 뜻', '헌법편 > 제2장 > 제10조(행복추구권)', `성 매매는 거래가 아니다.<br>${src('2084헌마5', 84, 40)}`),
  ]],
]) writeFileSync(path.join(hjDir, 'od2', f + '.json'), answer(rows));
execFileSync('python3', ['-B', path.join(TOOLS, 'hj_index.py'), path.join(hjDir, 'od2'), PLAIN]);
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = new URL(dir, import.meta.url), [real, terms] = await Promise.all([import(`./${dir}/laws.js`), import(`./${dir}/terms.js`)]);
  // (files: put in the place of the index's own; net.up: whether it can be reached; kept: this device's store)
  // (net.slow: ms before it answers; net.lost: what it cannot reach)
  const hjq = (files = {}, net = {up: true}, kept = new Map(), HJ_ = HJ, year = 0) => {
    const fetch = async (u) => {
      const name = String(u).replace(/^.*\/(?:hjq\/|(?=precq\/))/, '').replace(/\?.*$/, ''), f = path.join(net.dir || HJ_, name), b = name in files ? Buffer.from(JSON.stringify(files[name])) : existsSync(f) && readFileSync(f);
      net.asked = [...net.asked || [], name];
      if (net.slow) await new Promise((ok) => setTimeout(ok, net.slow));
      if (!net.up || (net.lost && net.lost.test(name))) throw new TypeError('Failed to fetch');
      return {ok: !!b, json: async () => JSON.parse(b), text: async () => String(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length)};
    };
    return loadPart(at, ['hjq.js', 'precq.js'], {...real, lawOf: async (n) => ({name: n}), terms, fetch, store: {get: async (_, k) => structuredClone(kept.get(k) ?? null), put: async (_, k, v) => { kept.set(k, v); }, keys: async () => [...kept.keys()], del: async (_, k) => { kept.delete(k); }}, navigator: {get onLine() { return net.up; }}, ...(year ? {Date: class extends Date { getFullYear() { return year; } }} : {})});
  };
  const plain = () => hjq({}, undefined, undefined, PLAIN);
  const nos = (r) => r.rows.map((x) => x.no), base = JSON.parse(readFileSync(path.join(HJ, 'v.json'), 'utf8')).v;

  test(dir + ' 헌재 by words: the decisions whose name or digest says them, each with its passage, and the results there are', async () => {
    const q = await hjq(), r = await q.search('가로등 집회'); assert.deepEqual([r.rows[0].no, r.exact, r.kinds], ['2090헌가1', 1, ['위헌']]);
    assert.deepEqual([r.rows[0].result, r.rows[0].date, r.rows[0].nick, r.rows[0].says.op, r.rows[0].says.text], ['위헌', '2090. 9. 1.', '가로등 집회 사건', '', '가로등 아래에서 모일 자유는 집회의 자유에 든다.']);
    const all = await q.search('가로등'); assert.deepEqual([nos(all), all.kinds], [['2090헌가1', '2089헌마3'], ['위헌', '기각', '각하']]);
    assert.deepEqual(nos(await q.search('가로등', 1, {only: {res: '각하'}})), ['2089헌마3']); assert.deepEqual(nos(await q.search('가로등 2089년')), ['2089헌마3']);
    assert.deepEqual((await q.search('가로등 어두우면')).rows[0].says.op, '반대의견', 'said by a dissent: so told'); assert.equal((await q.search('없는낱말')).total, 0);
  });
  test(dir + ' 헌재 narrowed by the kind of case (any of those decided together), by years, and the newest first', async () => {
    const q = await hjq({}, undefined, undefined, HJ, 2090), of = async (only) => nos(await q.search('가로등', 1, {only})), law = async (only) => nos(await q.byArticle({law: '가상진흥법'}, 1, {only}));
    assert.deepEqual((await q.search('가로등')).marks, ['헌가', '헌마', '헌바']);
    assert.deepEqual([await of({kind: '헌바'}), await of({kind: '헌마'}), await of({years: '1'}), await of({years: '3', res: '각하'}), await of({kind: '헌라'})], [['2090헌가1'], ['2089헌마3'], ['2090헌가1'], ['2089헌마3'], []]);
    assert.deepEqual([await law({newest: '1'}), await law({newest: '1', res: '헌법불합치'})], [['2091헌바5', '2088헌마4'], ['2088헌마4']]);
  });
  test(dir + ' 헌재 narrowed by its results: no number is said where the index does not know one decision’s', async () => {
    const q = await hjq({'late.json': {base, rows: ['2089헌마3\t20890801\t\t\t0\t\t\t가로등 설치 처분 취소']}}, undefined, undefined, HJ, 2090), cut = async (only) => { const r = await q.search('가로등', 1, {only}); return [!!r.cut, nos(r)]; };
    assert.deepEqual([await cut(null), await cut({res: '위헌'}), await cut({res: '위헌', years: '1'}), await cut({kind: '헌바', res: '위헌'})], [[false, ['2090헌가1', '2089헌마3']], [true, ['2090헌가1']], [false, ['2090헌가1']], [false, ['2090헌가1']]], 'one that falls outside the years, or is of another kind, does not matter');
  });
  test(dir + ' 헌재 by words: a decision is found by what the papers call it as by its name', async () => {
    const q = await hjq({'precq/v.json': {v: 't', n: 1}, 'precq/called.json': {base: 't', rows: [[0, '밤길 산책'], ['2090헌가1', '밤길 산책과 자유|특별한 사정|판결의 뜻']]}});
    assert.deepEqual([nos(await q.search('밤길 산책')), nos(await q.search('사정판결')), nos(await (await hjq()).search('밤길 산책'))], [['2090헌가1'], [], []]);
  });
  test(dir + ' 헌재 by words: letters that only lie near each other are not the word', async () => {
    const r = await (await hjq()).search('재판소원'); assert.deepEqual([nos(r), r.total], [['2087헌마6'], 1]);
  });
  test(dir + ' 헌재 on an article: what the digest files under it and the cases that name it; its 항 alone; a law by its name', async () => {
    const q = await hjq(), on = async (...a) => nos(await q.byArticle(...a));
    assert.deepEqual([await on({law: '헌법', art: 21, sub: 0, para: 0}), await on({law: '헌법', art: 21, sub: 0, para: 1}), await on({law: '헌법', art: 21, sub: 0, para: 2})], [['2090헌가1'], ['2090헌가1'], []]);
    assert.deepEqual([await on({law: '가상진흥법', art: 3, sub: 0, para: 0}), await on({law: '가상진흥법', art: 3, sub: 0, para: 1}), await on({law: '가상진흥법'}), await on({law: '진흥법'})], [['2091헌바5', '2088헌마4'], ['2091헌바5'], ['2091헌바5', '2088헌마4'], []]);
    assert.deepEqual(await on({law: '가상진흥법'}, 1, {only: {res: '헌법불합치'}}), ['2088헌마4']);
    assert.deepEqual(nos(await q.search('가로등', 1, {among: q.among({law: '헌법', art: 21, sub: 0, para: 0})})), ['2090헌가1']);
  });
  test(dir + ' 헌재 by number: its result and what the digest quotes from it; a number the index has not, nothing', async () => {
    const q = await hjq(), d = await q.decision('2090헌가1'); assert.deepEqual([d.name, d.result, d.joined, d.says.map((x) => x.op)], ['가상집회법 제10조 위헌제청', '위헌', true, ['', '반대의견']]);
    assert.equal(await q.decision('2099헌마1'), null);
  });
  test(dir + ' what the night brought stands in the list, a result put right too; one of another making of the index does not', async () => {
    const rows = ['2091헌마9\t20911001\t인용\t1\t1\t\t\t가로등 철거 처분 취소', '2087헌마6\t20870601\t인용\t1\t1\t\t1\t다른 처분 취소'];
    const q = await hjq({'late.json': {base, rows}}); assert.ok(nos(await q.search('가로등')).includes('2091헌마9')); assert.equal((await q.decision('2087헌마6')).result, '인용');
    const old = await hjq({'late.json': {base: 'x', rows}}); assert.ok(!nos(await old.search('가로등')).includes('2091헌마9')); assert.equal((await old.decision('2087헌마6')).result, '기각');
    q.takeNews(async () => [{no: '2091헌마9', nos: ['2091헌마9'], name: '가로등 철거', date: '2091-10-01', result: '인용'}, {no: '2091헌마10', nos: ['2091헌마10'], name: '가로등 소등', date: '2091-10-02', result: '기각'}]);
    const got = nos(await q.search('가로등')); assert.deepEqual([got.length, got.filter((n) => n === '2091헌마9').length, got.includes('2091헌마10')], [4, 1, true]);
  });
  test(dir + ' a question asked once is answered with no line, and one the line is lost for says so', async () => {
    const net = {up: true}, kept = new Map(); await (await hjq({}, net, kept)).search('가로등'); net.up = false;
    const again = await hjq({}, net, kept); assert.deepEqual(nos(await again.search('가로등')), ['2090헌가1', '2089헌마3']); await assert.rejects((await hjq({}, net)).search('가로등'), {code: 'unavailable'});
  });
  test(dir + ' an opinion stands under the decision whose page it is, said to be one; what the court holds after it is the court\'s', async () => {
    const q = await plain(), says = async (no) => (await q.decision(no)).says.map((x) => [x.op, x.text]);
    assert.deepEqual([await says('2080헌가1'), await says('2081헌바2')], [[['', '주차를 막는 것은 지나치지 않다.']], [['반대의견', '- 반대의견(재판관 나나나)\n주차할 곳이 사라진다.\n판례집 81-1, 10, 18']]]);
    assert.deepEqual((await says('2082헌마3')).map((x) => x[0]), ['', '반대의견', ''], 'the heading of an article alone is no passage');
    const {caseView} = await import(`./${dir}/cases.js`), view = caseView({...await q.decision('2082헌마3'), court: '전원재판부', pending: true}); assert.equal(view.split('<b>제7조(노점)</b>').length, 2, 'the title of several passages once');
    assert.deepEqual((await says('2083헌바4')).map((x) => x[0]), ['별개의견']);
  });
  test(dir + ' a slip in the number a passage is quoted by: it stands under the decision at that page, and no decision is made of the slip', async () => {
    const q = await plain(); assert.deepEqual([nos(await q.search('간판의 빛깔')), nos(await q.search('간판의 글씨')), await q.decision('2082헌바9')], [['2082헌마9'], ['2082헌마9'], null]);
  });
  test(dir + ' an entry on two articles is found on both, each by its own 항', async () => {
    const q = await plain(), at = async (art, para) => nos(await q.byArticle({law: '가상벌칙법', art, sub: 0, para}));
    assert.deepEqual([await at(9, 1), await at(10, 0), await at(10, 2), await at(10, 1)], [['2083헌바4'], ['2083헌바4'], ['2083헌바4'], []]);
  });
  test(dir + ' a joined case is found by every one of its numbers', async () => {
    const q = await plain(); for (const no of ['2083헌바4', '2083헌바15', '2084헌바1']) assert.equal((await q.decision(no)).no, '2083헌바4'); assert.deepEqual((await q.byArticle({law: '가상벌칙법', art: 9, sub: 0, para: 0})).nos, ['2083헌바4', '2083헌바15', '2084헌바1']);
  });
  test(dir + ' 헌재 by words: two letters of two words are not a word; one written apart is', async () => {
    const q = await plain(); assert.equal((await q.search('간통')).total, 0); assert.deepEqual(nos(await q.search('성매매')), ['2084헌마5']);
  });
  test(dir + ' one word nothing says: the decisions that say the end of it, as similar ones; a word whose end only stands inside others, none', async () => {
    const q = await hjq(), r = await q.search('군집회의'); assert.deepEqual([r.exact, r.rows.map((x) => [x.no, x.near])], [0, [['2090헌가1', true]]]); assert.equal((await q.search('없는등아래')).total, 0);
  });
  test(dir + ' the index made again under an open app: asked once more, and never a passage of another decision', async () => {
    const net = {up: true}, q = await hjq({}, net); await q.decision('2099헌마1'); net.dir = PLAIN;   // (its lists read, its passages not yet)
    assert.equal(await q.decision('2090헌가1'), null); assert.deepEqual((await q.decision('2080헌가1')).says.map((x) => x.text), ['주차를 막는 것은 지나치지 않다.']);
    const other = {up: true}, open = await hjq({}, other); await open.decision('2099헌마1'); other.dir = PLAIN; assert.deepEqual((await open.search('벌칙')).rows.map((x) => x.no), ['2083헌바4']);
    // (what is served stays of two makings: the decision stands, without a passage of another's)
    const half = {up: true}, two = await hjq({'v.json': JSON.parse(readFileSync(path.join(HJ, 'v.json'))), 't/0.json': JSON.parse(readFileSync(path.join(PLAIN, 't/0.json')))}, half), d = await two.decision('2090헌가1'); assert.deepEqual([d.name, d.says], ['가상집회법 제10조 위헌제청', []]);
  });
  test(dir + ' a line that answers late: what is kept here answers, not held back; a passage out of reach is asked for again', async () => {
    const net = {up: true}, kept = new Map(); const late = {'late.json': {base, rows: []}}; await (await hjq(late, net, kept)).search('가로등'); net.slow = 6000;
    const t = Date.now(), q = await hjq(late, net, kept); assert.equal(nos(await q.search('가로등')).length, 2); assert.ok(Date.now() - t < 5000, `${Date.now() - t} ms`);
    const poor = {up: true, lost: /^t\//}, p = await hjq({}, poor), first = (await p.search('가로등')).rows[0]; assert.deepEqual([first.no, first.says], ['2090헌가1', undefined]);
    delete poor.lost; assert.ok((await p.search('가로등')).rows[0].says);
  });
  test(dir + ' the names lawyers use, one table: an article asked by one, and a word', async () => {
    for (const [short, name] of [['국보법', '국가보안법'], ['정통망법', '정보통신망 이용촉진 및 정보보호 등에 관한 법률'], ['교특법', '교통사고처리 특례법'], ['성폭법', '성폭력범죄의 처벌 등에 관한 특례법'], ['주임법', '주택임대차보호법'], ['상임법', '상가건물 임대차보호법'], ['도교법', '도로교통법'], ['부경법', '부정경쟁방지 및 영업비밀보호에 관한 법률'], ...terms.SHORT.filter((p) => p[0] === '집시법')]) assert.equal(real.articleQuery(`${short} 제7조`).full?.replace(/\s/g, ''), name.replace(/\s/g, ''), short);
    const rows = ['2091헌마9\t20911001\t인용\t1\t1\t\t\t교통사고처리특례법 제4조 위헌확인']; assert.deepEqual(nos(await (await hjq({'late.json': {base, rows}})).search('교특법')), ['2091헌마9']);
  });
  test(dir + ' the court\'s service silent: 판례 has 헌재\'s decisions all the same, by words and on a statute\'s article', async () => {
    const q = await hjq(), down = async () => { throw new Error('502'); }, known = {...real, lawKey: () => '', lawOf: async (n) => (/법$/.test(n) ? {name: n} : null)};
    const {caseAsks} = await loadShelf(at, ['app-law-screens.js', 'app-find-all.js'], {cases: {...await import(`./${dir}/cases.js`), byLawAll: down, byLaw: down, byName: down, decision: down}, naming: {hangulize: (x) => x}, precq: q, hjq: q, laws: known}, {expose: ['caseAsks']});
    const first = async (typed) => { const [kind, , ask] = (await caseAsks(typed)).secs[0]; return [kind, nos(await ask(1, ''))]; };
    assert.deepEqual([await first('가로등'), await first('가상진흥법 제3조'), await first('가상진흥법')], [['hj', ['2090헌가1', '2089헌마3']], ['hj', ['2091헌바5', '2088헌마4']], ['hj', ['2091헌바5', '2088헌마4']]]);
  });
}
test('헌재\'s nightly part: two calls bring what was decided since and what was put right; a call that fails leaves the file as it was', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hj-late-')); t.after(() => rmSync(dir, {recursive: true, force: true})); for (const f of ['v.json', 'rows.tsv']) writeFileSync(path.join(dir, f), readFileSync(path.join(HJ, f)));
  const night = (list, lead) => execFileSync('python3', ['-B', '-c', `import json, sys\nsys.path.insert(0, sys.argv[1])\nimport hj_fetch as F\nsaid = json.loads(sys.argv[3])\ndef ask(op, params):\n    print(op)\n    return said[op] or sys.exit('no answer')\nF.ask = ask\nF.late(sys.argv[2])`, TOOLS, dir, JSON.stringify({getKorPrcdntList: list && JSON.parse(answer(list)), getRealmMainPrcdntList: lead && JSON.parse(answer(lead))})], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
  const late = () => JSON.parse(readFileSync(path.join(dir, 'late.json'), 'utf8')), lead = [leading('2089헌마3', '20890801', '가로등 사건', '가로등 설치 처분 취소')];
  assert.deepEqual(night(LIST, lead).match(/get\w+/g), ['getKorPrcdntList', 'getRealmMainPrcdntList']); assert.deepEqual(late().rows.map((l) => l.split('\t')[8]), ['가로등 사건']);
  const now = [listed('2091헌마9', '20911001', '인용', '새 처분 취소'), ...LIST.slice(0, 4), listed('2087헌마6', '20870601', '인용', '다른 처분 취소')];
  night(now, lead); assert.deepEqual(late().rows.map((l) => l.split('\t').slice(0, 3)), [['2091헌마9', '20911001', '인용'], ['2089헌마3', '20890801', '기각,각하'], ['2087헌마6', '20870601', '인용']]);
  night([listed('2090헌마8', '20900801', '기각', '늦게 실린 결정')], lead); assert.deepEqual(late().rows.map((l) => l.split('\t')[0]), ['2091헌마9', '2090헌마8', '2089헌마3', '2087헌마6'], 'a part of the list: what the nights before brought stays, and one decided earlier comes in');
  assert.deepEqual(JSON.parse(readFileSync(path.join(dir, 'first.json'), 'utf8')).slice(0, 2).map((r) => r[0]), ['2091헌마9', '2091헌바5'], 'the open search\'s first list: the newest, with the night\'s');
  const before = JSON.stringify(late()); for (const [a, b] of [[null, lead], [now, null]]) assert.throws(() => night(a, b)); assert.equal(JSON.stringify(late()), before);
  assert.throws(() => execFileSync('python3', ['-B', path.join(TOOLS, 'hj_fetch.py'), '--late', dir], {stdio: 'ignore', env: {PATH: process.env.PATH}}), 'no key'); assert.equal(JSON.stringify(late()), before);
});

// The new judgments of the public mirror, played by a small one on this disk: the nightly script beside an index made before
test('the nightly part takes in only what the mirror has got since: found by its words, on its article and by its number', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url)), dir = mkdtempSync(path.join(tmpdir(), 'court-index-')), src = path.join(dir, 'mirror'), at = (f) => path.join(dir, f);
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-C', src, ...a], {encoding: 'utf8'});
  const put = (level, court, day, no, points, laws, text = '') => { const d = path.join(src, '민사', level); mkdirSync(d, {recursive: true}); writeFileSync(path.join(d, `${court}_${day}_${no}.md`), `---\n사건명: 가상 사건\n사건번호: '${no}'\n---\n## 판시사항\n${points}\n\n## 참조조문\n${laws}\n\n## 판례내용\n${text}\n`); };
  const save = (m) => { git('add', '-A'); git('commit', '-qm', m); return git('rev-parse', 'HEAD').trim(); };
  mkdirSync(src); git('init', '-q'); git('config', 'uploadpack.allowFilter', 'true');
  for (let i = 1; i <= 1000; i++) put(i % 2 ? '대법원' : '하급심', i % 2 ? '대법원' : '가상지방법원', `2025-0${1 + i % 9}-1${i % 9}`, `2025다${i}`, '옛 다툼', '가상법 제5조');
  const first = save('first'), py = (...a) => execFileSync('python3', ['-B', path.join(root, '_src/site/shelf/_tools', a[0]), ...a.slice(1)], {encoding: 'utf8'});
  mkdirSync(at('1502/precq'), {recursive: true}); symlinkSync(path.join(root, '_src'), at('_src'));
  py('prec_search.py', src, at('1502/precq'), first);
  writeFileSync(at('files'), git('-c', 'core.quotePath=false', 'ls-files')); py('prec_index.py', at('files'), at('1502/prec'));
  const night = () => execFileSync('bash', [path.join(root, '_src/kci-harvest/court-index.sh')], {cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: {...process.env, PREC_MIRROR: 'file://' + src}});
  const late = () => JSON.parse(readFileSync(at('1502/precq/late.json'), 'utf8'));
  night(); assert.deepEqual([late().docs.length, late().src], [0, first]);
  put('대법원', '대법원', '2026-10-08', '2026다77', '가로등 설치의 하자', '가상법 제5조, 아동ㆍ청소년 가상법 제3조의2'); put('하급심', '가상지방법원', '2026-10-01', '2026가합5', '가로등 설치의 하자', '', '【이 유】 가상법 제6조\n【법령의 적용】\n1. 해당법조：가상벌칙법 제9조 제1항\n【양형의 이유】 가상법 제7조'); save('second');
  const base = statSync(at('1502/precq/v.json')).mtimeMs; night();
  assert.deepEqual([late().docs.map((d) => d[1]), statSync(at('1502/precq/v.json')).mtimeMs], [['2026다77', '2026가합5'], base]);
  assert.match(readFileSync(at('1502/prec/2026.json'), 'utf8'), /"2026다77":"민사\|대법원_2026-10-08_2026다77"/);
  assert.match(night(), /nothing new/);
  const here = new URL('site/shelf/', import.meta.url), [laws, terms] = await Promise.all([import('./site/shelf/laws.js'), import('./site/shelf/terms.js')]), buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const fetch = async (u) => { const f = at('1502/precq/' + String(u).replace(/^.*\/precq\//, '').replace(/\?.*$/, '')), ok = existsSync(f); return {ok, json: async () => JSON.parse(readFileSync(f, 'utf8')), text: async () => readFileSync(f, 'utf8'), arrayBuffer: async () => buf(readFileSync(f))}; };
  const q = await loadPart(here, 'precq.js', {...laws, terms, fetch, store: {get: async () => null, put: async () => {}, keys: async () => []}, navigator: {onLine: true}});
  q.takeNews(async () => [{news: true, no: '2026다77', nos: '2026다77', court: '대법원', day: '20261008', name: '가상 사건', cat: '민사', eb: 0, about: '', points: '가로등 설치의 하자', refs: ['가상법|5']}]);   // (the news of one the mirror has by now)
  assert.deepEqual((await q.search('가로등 하자')).rows.map((r) => [r.no, r.court, r.date]), [['2026다77', '대법원', '2026. 10. 8.'], ['2026가합5', '가상지방법원', '2026. 10. 1.']]);
  const on = await q.citingAll('가상법', 5, 0); assert.deepEqual([on.total, on.rows[0].no], [1001, '2026다77']);
  assert.equal((await q.citingAll('아동ㆍ청소년 가상법', 3, 2)).total, 1);
  // (one with no 참조조문: the articles it punished by, and those alone)
  assert.deepEqual([(await q.citingAll('가상벌칙법', 9, 0)).rows.map((r) => r.no), (await q.citingAll('가상법', 7, 0)).total], [['2026가합5'], 0]);

  // joined numbers, a bench in another city, a branch, a day before the case was filed, and one whose day stands at its end alone:
  // each opens as papers cite it, and what is not surely so is said
  put('대법원', '대법원', '2026-10-09', '2026다81, 82, 2026다90(병합)', '나무 다툼', ''); put('하급심', '부산고등법원창원재판부', '2026-10-02', '2026노5', '나무 다툼', '');
  put('하급심', '춘천지방법원강릉지원', '2026-10-03', '2026고합6', '나무 다툼', ''); put('하급심', '가상지방법원', '2005-01-13', '2026구합7', '나무 다툼', '');
  put('하급심', '가상지방법원', '2005-01-13', '2002구합8', '나무 다툼', ''); put('하급심', '대법관', '0000-00-00', '2026두99', '나무 다툼', '');   // (the day that stands for none; no court's name)
  put('대법원', '대법원', '0000-00-00', '2026다95', '나무 다툼', '', '【이 유】 상고를 기각한다.\n2026. 9. 3.\n재판장 대법관 이가상'); save('third'); night();
  const app = await loadPart(here, 'laws.js', {store: {get: async () => null, put: async () => {}}, navigator: {onLine: true}, fetch: async (u) => {
    const p = decodeURIComponent(String(u)), f = p.includes('/main/') ? path.join(src, p.split('/main/')[1]) : at('1502' + p.slice(p.lastIndexOf('/prec/'))), ok = existsSync(f);
    return {ok, status: ok ? 200 : 404, json: async () => JSON.parse(readFileSync(f, 'utf8')), text: async () => readFileSync(f, 'utf8')}; }});
  const opened = async (cite) => { const d = await app.courtCase(app.scanCourtCases(cite)[0].ref); return d && [d.no, d.filed.no, d.date, d.note || '']; };
  for (const [cite, ...d] of [['대법원 2026. 10. 9. 선고 2026다82 판결', '2026다82', '2026다81', '', ''], ['대법원 2026. 10. 9. 선고 2026다90 판결', '2026다90', '2026다81', '', ''],
    ['부산고법(창원) 2026. 10. 2. 선고 2026노5 판결', '2026노5', '2026노5', '', ''], ['부산고등법원 2026. 10. 2. 선고 (창원)2026노5 판결', '2026노5', '2026노5', '', ''], ['부산고등법원 2026. 10. 2. 선고 2026노5 판결', '2026노5', '2026노5', '', ''],
    ['춘천지법 강릉지원 2026. 10. 3. 선고 2026고합6 판결', '2026고합6', '2026고합6', '', ''], ['가상지방법원 2026. 9. 1. 선고 2026구합7 판결', '2026구합7', '2026구합7', '', '원문에서 선고일을 확인하지 못했습니다. 인용된 선고일은 2026. 9. 1.입니다.'],
    ['대법원 2026. 9. 3. 선고 2026다95 판결', '2026다95', '2026다95', '2026. 9. 3.', '']]) { const got = await opened(cite); assert.deepEqual([got[0], got[1], d[2] ? got[2] : '', got[3]], d, cite); }
  for (const cite of ['부산고법(울산) 2026. 10. 2. 선고 2026노5 판결', '춘천지방법원 2026. 10. 3. 선고 2026고합6 판결', '대구고법 2026. 10. 2. 선고 2026노5 판결']) assert.equal(await opened(cite), null, cite);
  assert.deepEqual((await (await loadPart(here, 'precq.js', {...laws, terms, fetch, store: {get: async () => null, put: async () => {}, keys: async () => []}, navigator: {onLine: true}})).search('나무 다툼')).rows.map((r) => `${r.court} ${r.date} ${r.no}`).sort(),
    ['가상지방법원  2002구합8', '가상지방법원  2026구합7', '대법원 2026. 10. 9. 2026다81', '대법원 2026. 9. 3. 2026다95', '부산고등법원(창원) 2026. 10. 2. 2026노5', '춘천지방법원강릉지원 2026. 10. 3. 2026고합6']);
});
test('what the papers call a judgment, from their titles, without what it is cited by: a lower court\'s where its court or its day is said, 헌재\'s by any of its numbers; and what each weighs', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'called-')), at = (f) => path.join(dir, f), put = (f, x) => writeFileSync(at(f), typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x)); t.after(() => rmSync(dir, {recursive: true, force: true}));
  for (const d of ['precq/m', 'kciq/m', 'hjq']) mkdirSync(at(d), {recursive: true});
  const titles = ['나무 위의 집 — 대법원 2015. 1. 2. 선고 2015다1 판결', '내려간 논문의 이름: 2015다1', '樹木의 집(대법원 2015다1 판결)', '가상지방법원 2015고합7 판결의 검토', '다른 법원의 2015고합7 판결', '밤길의 자유 — 헌재 2090헌바2 결정', '樹木의 집(대법원 2015다1 판결)', '특별한 사정: 대법원 2014다2, 2014다20(병합) 판결의 뜻'];
  const js = ['2015다1\t0\t20150102\t가\t0\t\t\t6', '2014다2\t0\t20140102\t가\t0\t2014다2, 20\t1\t9', '2013다3\t0\t20130102\t가\t0\t\t\t9', '2015고합7\t1\t20150304\t가\t0'];
  put('precq/v.json', {v: 't', n: js.length, block: 1, courts: ['대법원', '가상지방법원']}); js.forEach((x, k) => put(`precq/m/${k}.tsv`, x + '\n')); put('precq/changed.json', {'2014다2': [['2015다1', '20150102', '변경', 1]], '2013다3': [['2014다2', '20140102', '폐기']]});
  put('hjq/rows.tsv', '2090헌가1' + '\t'.repeat(11) + '2090헌바2');
  put('kciq/index.json', {slots: titles.length, block: 4}); put('kciq/order.bin', Buffer.from([2, 6, 0, 1])); [0, 1].forEach((k) => put(`kciq/m/${k}.tsv`, titles.slice(k * 4, k * 4 + 4).map((x) => '\t'.repeat(12) + x + '\n').join('')));
  execFileSync('python3', ['-B', path.join(TOOLS, 'prec_papers.py'), dir]);
  assert.deepEqual(JSON.parse(readFileSync(at('precq/called.json'), 'utf8')), {base: 't', rows: [[0, '수목의 집|판결|나무 위의 집|판결'], [1, '특별한 사정|판결의 뜻'], [3, '판결의 검토'], ['2090헌가1', '밤길의 자유|결정']]});
  // (2015다1: 대법원, cited 6 times, on it 3 papers; 2014다2: 전원합의체, cited 9 times, changed in part, one paper, though it says two of its numbers; 2013다3: as often, given up; one paper)
  const {base, w} = JSON.parse(readFileSync(at('precq/weight.json'), 'utf8')); assert.deepEqual([base, [...w].map((c) => (c.charCodeAt() - 32) / 10)], ['t', [4.6, 6, 2, 1.7]]);
});

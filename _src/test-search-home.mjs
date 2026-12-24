import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';
import * as cases from './site/shelf/cases.js';
import * as laws from './site/shelf/laws.js';
import * as naming from './site/shelf/naming.js';

// The first screens of 검색: what the recommendations are made of (app-seeds.js) and the one frame of 논문 · 판례 · 법령 and 전체
// (app-search-home.js), as shipped. The shelf, its folders, the bookmarks and the lists are played here; every name is invented.
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const flat = (s) => String(s || '').replace(/[^0-9A-Za-z가-힣]/g, '');
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  const at = new URL(dir, import.meta.url);

  /* ---------- the seeds ---------- */
  async function seeding({ files = [], folders = [], favs = [], infos = {}, records = {}, local = true, found = [] } = {}) {
    const words = { on: {} }, asked = [], kept = new Map([['wipKci', records]]), S = { index: { files, folders }, indexSrc: 'server' };
    const keyOf = (x) => (x.kci ? 'k:' + x.kci : 't:' + flat(x.t));
    const m = await loadPart(at, ['app-seeds.js', 'app-wip.js'], {
      S, LOCAL_KCI: local, liveFiles: () => S.index.files.filter((f) => !f.trashed), fileById: (id) => files.find((f) => f.id === id), folderById: (id) => folders.find((f) => f.id === id),
      uiGet: () => words.v, uiSet: (k, v) => { words.v = v; }, toast() {}, store: { get: async (_, k) => kept.get(k), put: async (_, k, v) => { kept.set(k, v); } },
      cases, laws, naming, papers: { norm: flat, mainTitle: (t) => String(t).split(' : ')[0] }, kciq: { article: async (id) => { asked.push(id); return found.find((r) => r.id === id) || null; }, search: async (q) => { asked.push(q); return { rows: found }; } },
      favKey: keyOf, favOf: (x) => favs.some((f) => f.x && keyOf(f.x) === keyOf(x)), favList: () => favs, favXk: (r) => ({ t: r.t, a: r.a, y: r.y, kci: r.id, kw: r.kw, ab: r.ab }), lawSeeds: () => favs,
      hasAuthor: (n) => /^[^_]+_/.test(n), stem: (n) => n.replace(/\.\w+$/, ''), isDoc: (f) => /\.hwpx?$/.test(f.name), infoOf: (f) => infos[f.id], savedKciId: (f) => infos[f.id]?.kci || '', matchingFile: (one, r) => one.get(flat(r.t)) || null,
    });
    await m.recordsReady();
    return { m, S, asked, kept, names: () => m.seeds().map((s) => s.x?.t || s.no || s.law) };
  }
  const file = (id, name, folder = null, added = 1) => ({ id, name: name + '.pdf', folder, added });

  test(`${dir} seeds: a folder under way, by its name or by the word on it, and one file; the word taken back, they go`, async () => {
    const s = await seeding({ folders: [{ id: 'd1', name: '연구 중 선거' }, { id: 'd2', name: '안쪽', parent: 'd1' }, { id: 'd3', name: '읽을 것' }],
      files: [file('a', '홍길동_가상 선거의 원칙', 'd1', 5), file('b', '김가상_가상 투표의 비밀', 'd2', 4), file('c', '이가상_가상 영장의 한계', 'd3', 3), file('e', '박가상_가상 재산권의 보장', null, 2)] });
    assert.deepEqual(s.names(), ['가상 선거의 원칙', '가상 투표의 비밀']);
    s.m.wipToggle({ folder: 'd3' }); s.m.wipToggle({ file: 'e' }); assert.deepEqual(s.names(), ['가상 선거의 원칙', '가상 투표의 비밀', '가상 영장의 한계', '가상 재산권의 보장']);
    s.m.wipToggle({ folder: 'd3' }); s.m.wipToggle({ file: 'e' }); s.m.wipToggle({ file: 'a' }); assert.deepEqual(s.names(), ['가상 투표의 비밀']);
    s.m.wipToggle({ folder: 'd1' }); assert.deepEqual(s.names(), []); assert.equal(s.m.anySeed(), false);
  });
  test(`${dir} seeds: the bookmarks and what is under way take turns; a paper that is both counts once`, async () => {
    const favs = [{ x: { t: '즐겨찾기 하나', kci: '' } }, { no: '2020헌가1' }, { x: { t: '가상 선거의 원칙', kci: '' } }];
    const s = await seeding({ favs, folders: [{ id: 'd', name: '연구 중' }], files: [file('a', '홍길동_가상 선거의 원칙', 'd', 9), file('b', '김가상_가상 투표의 비밀', 'd', 8), file('c', '2020헌가1', 'd', 7), file('e', '이가상_가상 영장의 한계', 'd', 6)] });
    assert.deepEqual(s.names(), ['가상 투표의 비밀', '즐겨찾기 하나', '가상 영장의 한계', '2020헌가1', '가상 선거의 원칙']);
    assert.notEqual(s.m.seedsKey(s.m.seeds()), s.m.seedsKey(favs));
  });
  test(`${dir} seeds: a judgment by its number, a bare name and a document none; twelve of a folder before the others have had their turn`, async () => {
    const many = Array.from({ length: 14 }, (_, i) => file('m' + i, `홍길동_가상 ${'가나다라마바사아자차카타파하'[i]}론`, 'd', 100 - i));
    const s = await seeding({ folders: [{ id: 'd', name: '연구 중 하나' }, { id: 'k', name: '연구 중 둘' }], files: [...many, file('j', '2018헌바48', 'k', 3), file('s', '스캔 자료', 'k', 2), { ...file('h', '홍길동_원고'), name: '홍길동_원고.hwp', folder: 'k' }] });
    const l = s.names(); assert.equal(l.length, 15); assert.equal(l[12], '2018헌바48'); assert.deepEqual(l.slice(13), ['가상 파론', '가상 하론']); assert.ok(s.m.shelfNos().has('2018헌바48'));
  });
  test(`${dir} seeds: the KCI record of a paper under way, asked for once, gives its keywords; nothing leaves the device`, async () => {
    const found = [{ id: 'ART100000001', t: '가상 선거의 원칙', a: ['홍길동'], y: '2024', kw: ['가상선거'], ab: '초록' }];
    const s = await seeding({ found, folders: [{ id: 'd', name: '연구 중' }], files: [file('a', '홍길동_가상 선거의 원칙', 'd', 2), file('b', '김가상_가상 투표의 비밀', 'd', 1)] });
    await s.m.seedsReady(async () => {}); assert.equal(s.asked.length, 2); assert.deepEqual(s.m.seeds()[0].x.kw, ['가상선거']); assert.equal(s.m.seeds()[0].x.kci, 'ART100000001'); assert.equal(s.m.seeds()[1].x.kci, '');
    await s.m.seedsReady(async () => {}); assert.equal(s.asked.length, 2); assert.equal(s.kept.get('wipKci').b.x, null);
  });
  test(`${dir} seeds: a judgment alone is nothing to go by for papers`, async () => {
    const s = await seeding({ folders: [{ id: 'd', name: '연구 중' }], files: [file('a', '2020헌가1', 'd')] }); assert.equal(s.m.anySeed(), true); assert.equal(s.m.anySeed('papers'), false);
  });
  test(`${dir} seeds: none in a room with no index`, async () => {
    const s = await seeding({ local: false, favs: [{ no: '2020헌가1' }], folders: [{ id: 'd', name: '연구 중' }], files: [file('a', '홍길동_가상 선거의 원칙', 'd')] });
    assert.deepEqual(s.m.seeds(), []); assert.equal(s.m.anySeed(), false);
  });

  /* ---------- the frame ---------- */
  const CASE = (i) => ({ no: `2020헌가${i}`, name: `사건 ${i}`, line: '까닭' + i, ...(i === 2 ? { now: '2024헌바9로 변경' } : {}) });
  // (a screen made, and the place it is put in)
  const page = (html) => { const cls = new Set(); return { innerHTML: html, isConnected: true, cls, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle() {} }, querySelectorAll: () => [], querySelector: () => null }; };
  const placed = () => { const c = { children: [], get innerHTML() { return this.children.map((x) => x.innerHTML).join(''); }, take(x) { x.remove = () => { c.children = c.children.filter((y) => y !== x); x.isConnected = false; c.dropped?.(); }; }, replaceChildren(x) { this.take(x); this.children = [x]; }, append(x) { this.take(x); this.children.push(x); }, querySelector() { return this.children.find((x) => !x.cls.has('is-next')) || null; } }; return c; };
  async function framing({ rows = {}, come = {}, reached = true, any = true, local = true, online = true, end = true, papers = true, none = [], saving = false, more = null, then = null, content = null, store: kept = new Map() } = {}) {
    const lists = { papers: [], cases: [], law: [], ...rows }, hid = [], toasts = [], seen = { fresh: 0, mount: 0 }, FV = { open: {} };
    const m = await loadPart(at, 'app-search-home.js', {
      LOCAL_KCI: local, navigator: { onLine: online }, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } }, FV, I: { eyeOff: '' }, S: {}, esc: (s) => String(s), $: (q, el) => (q === '.content' ? content : el?.querySelector?.(q) || null), PAPERS: { id: 'p', unit: '편' }, CASES: { id: 'c', unit: '건' }, ARTICLES: { id: 'l', unit: '개' },
      unreached: (then) => (online ? '서버에 닿지 않습니다' : '인터넷에 연결되면 ' + then), anySeed: (k) => local && any && !(papers === false && k === 'papers'), recNone: (k) => none.includes(k), recordsReady: async () => {}, recReady: async () => {}, shelfTitles: () => new Map(), recentSec: () => '<section class="rc-sec"></section>', cnReady: async () => {}, setAttr() {}, el: (t, c, html) => ({ firstElementChild: page(html) }), watchRowHtml: () => '<i class="watch"></i>', keepAnchor: (c, fn) => fn(),
      recRows: (k) => lists[k].slice(), recCome: async (k) => { await wait(); if (come[k]) lists[k] = come[k]; return reached; }, recOf: (k) => (k === 'papers' ? 'list 1' : null), recSaving: (k) => saving && k === 'papers', recEnd: (of) => end || of === null, recFresh: async () => { seen.fresh++; if (then) Object.assign(lists, then); }, keyOf: (r) => r.no || r.law, document: { activeElement: null }, recHide: (k, x, on) => hid.push([k, x.no, on]), recMore: async (of, n) => { (seen.more ||= []).push(of); return more ? more(of, n) : { of, rows: [] }; },
      caseLine: (r, own, more) => `<div class="kci-item">${r.no}|${r.now || ''}|${r.line || ''}|${more}</div>`, artLine: (r) => `<div class="kci-item">${r.law}</div>`, named: (w, of) => `aria-label="${w}: ${of}"`, nameOfArt: (r) => r.law, recRow: (x) => `<div class="kci-item">${x.t}</div>`, toast: (t, ms, act) => toasts.push({ t, act }),
      freshInto: async () => {}, ccnews: { mount: () => { seen.mount++; } }, shortLaw: (n) => n, research: { FIELDS: [], mine: async () => null }, campusSec() {}, newestInto: async () => {}, favSec() {}, favHomePaint() { seen.paint = (seen.paint || 0) + 1; },
    }, { expose: ['recInto', 'headHtml', 'homeHtml', 'articlesHtml', 'mineInto', 'lawsInto', 'put'] });
    // (a place on the screen: rows are 100 high, what is grey 104, a line of words 30)
    const place = () => { const el = { innerHTML: '', style: {}, isConnected: true, contains: () => !!el.held, querySelectorAll: () => Array.from({ length: n() }, (_, i) => ({ i, focus() {} })), get offsetHeight() { return /sk-list/.test(this.innerHTML) ? 104 * n() : 100 * n() || 30; } }, n = () => (el.innerHTML.match(/kci-item/g) || []).length; return Object.assign(el, { n }); };
    const press = (el, cls, i = 0) => el.onclick({ target: { closest: () => ({ matches: (q) => q === cls, dataset: {}, closest: () => el.row ?? el.querySelectorAll()[i] }) } });
    return { m, FV, hid, toasts, seen, place, press };
  }
  test(`${dir} frame: what is kept is drawn at once, five and 더 보기; what changed a case is always said`, async () => {
    const f = await framing({ rows: { cases: [1, 2, 3, 4, 5, 6, 7].map(CASE) } }), el = f.place(); f.m.recInto(el, 'cases', () => true);
    assert.equal(el.n(), 5); assert.match(el.innerHTML, /2020헌가2\|2024헌바9로 변경\|까닭2/); assert.match(el.innerHTML, /data-rec-x aria-label="관심 없음 · 숨기기: 사건 2"/); assert.equal(f.seen.fresh, 1);
    await f.press(el, '.more'); assert.equal(el.n(), 7); assert.doesNotMatch(el.innerHTML, /더 보기/);
    const three = f.place(); f.m.recInto(three, 'cases', () => true, 3); assert.equal(three.n(), 3); assert.match(three.innerHTML, /2024헌바9로 변경\|\|/); assert.doesNotMatch(three.innerHTML, /data-rec-x|더 보기/);   // (전체: no reason, no buttons but the bookmark)
  });
  test(`${dir} frame: one set aside goes at once, the next takes its place, and 되돌리기 puts it back where it was`, async () => {
    const f = await framing({ rows: { cases: [1, 2, 3, 4, 5, 6].map(CASE) } }), el = f.place(); f.m.recInto(el, 'cases', () => true);
    const items = el.querySelectorAll(); el.querySelectorAll = () => items; el.row = items[1];
    f.press(el, '.kci-x'); assert.deepEqual(f.hid, [['cases', '2020헌가2', true]]); assert.equal(el.n(), 5); assert.doesNotMatch(el.innerHTML, /2020헌가2/);
    f.toasts[0].act.fn(); assert.deepEqual(f.hid.at(-1), ['cases', '2020헌가2', false]); assert.match(el.innerHTML, /2020헌가1[\s\S]*2020헌가2[\s\S]*2020헌가3/);
  });
  test(`${dir} frame: the first time its room is held in grey, and what comes stays within it`, async () => {
    const f = await framing({ come: { cases: [1, 2, 3, 4, 5, 6].map(CASE) } }), el = f.place(), p = f.m.recInto(el, 'cases', () => true);
    assert.match(el.innerHTML, /sk-list[^>]*aria-hidden/); assert.equal(el.n(), 5); const room = el.offsetHeight; await p;
    assert.ok(el.n() >= 3 && el.offsetHeight <= room); assert.equal(el.style.minHeight, room + 'px'); assert.doesNotMatch(el.innerHTML, /sk-list/);
    const gone = f.place(); let live = true; const q = (await framing({ come: { cases: [CASE(1)] } })).m.recInto(gone, 'cases', () => live); live = false; await q; assert.match(gone.innerHTML, /sk-list/);   // (another screen since: nothing drawn)
  });
  test(`${dir} frame: found by the bookmarks alone first, then by the papers for them too: the rest goes under what is there, within the room`, async () => {
    const f = await framing({ come: { cases: [CASE(9)] }, then: { cases: [1, 2, 9, 3].map(CASE) } }), el = f.place(); await f.m.recInto(el, 'cases', () => true); await wait();
    assert.equal(el.n(), 4); assert.match(el.innerHTML, /헌가9\|[\s\S]*헌가1\|[\s\S]*헌가2\|[\s\S]*헌가3\|/); assert.equal((el.innerHTML.match(/헌가9\|/g) || []).length, 1); assert.ok(el.offsetHeight <= parseInt(el.style.minHeight, 10));
    const g = await framing({ come: { cases: [CASE(9)] }, then: { cases: [CASE(1), CASE(9)] } }), under = g.place(); under.held = true; await g.m.recInto(under, 'cases', () => true); await wait(); assert.equal(under.n(), 1);   // (a finger or the keyboard is on it: as it is)
  });
  test(`${dir} frame: nothing alike, not reached, offline: one quiet line; the room once held stays, known beforehand none is held`, async () => {
    const say = async (o, held = '520px') => { const f = await framing(o), el = f.place(); await f.m.recInto(el, 'cases', () => true); assert.equal(el.style.minHeight || '', held); return el.innerHTML; };
    assert.match(await say({ none: ['cases'] }, ''), /추천할 판례가 없습니다/);
    assert.match(await say({}), /^<p class="hm-quiet">추천할 판례가 없습니다/); assert.match(await say({ reached: false }), /서버에 닿지 않습니다/); assert.match(await say({ online: false }, ''), /인터넷에 연결되면 추천합니다/);
  });
  test(`${dir} frame: 더 보기 goes on from the list that is in sight, whatever has been kept behind it since`, async () => {
    const P = (a, n) => Array.from({ length: n }, (_, i) => ({ t: `글 ${a + i}` })), f = await framing({ rows: { papers: P(0, 5) }, end: false, more: (of, n) => ({ of: of + '+', rows: P(5 + 10 * (of.length - 6), n) }) }), el = f.place();
    f.m.recInto(el, 'papers', () => true); await f.press(el, '.more'); await wait(); assert.equal(el.n(), 15); await f.press(el, '.more'); await wait();
    assert.deepEqual(f.seen.more, ['list 1', 'list 1+']);
  });
  test(`${dir} frame: with Data Saver on it is said that no papers are looked for, never that there are none; a kept list still stands`, async () => {
    const f = await framing({ saving: true }), el = f.place(); await f.m.recInto(el, 'papers', () => true); assert.match(el.innerHTML, /데이터 절약 모드에서는 논문을 추천하지 않습니다/); assert.doesNotMatch(el.innerHTML, /추천할 논문이 없습니다/);
    const g = await framing({ saving: true, rows: { papers: [{ t: '글' }] } }), at2 = g.place(); g.m.recInto(at2, 'papers', () => true); assert.equal(at2.n(), 1);
    const all = async (o) => { const h = await framing(o), box = placed(); await h.m.allHome(box, () => true); return box.innerHTML; };
    assert.doesNotMatch(await all({ saving: true }), /추천 논문/); assert.match(await all({ saving: true }), /추천 판례/);
  });
  test(`${dir} frame: 추천 | 즐겨찾기 — one name alone is a heading; the last bookmark gone, 추천 again; without an index the bookmarks alone`, async () => {
    const lay = async (o, n, open = false) => {
      const f = await framing(o), el = () => ({ dataset: {}, innerHTML: '', contains: () => false, hidden: false }), parts = { '.hm-mine': el(), '.hm-h': el(), '.hm-rec': f.place(), '.pp-favs': el() }, bare = { on: null };
      const home = { querySelector: (q) => parts[q], classList: { toggle: (c, v) => { bare.on = v; } } }; parts['.hm-mine'].querySelector = (q) => parts[q]; f.FV.open.c = open;
      f.m.mineInto(home, 'cases', () => true); parts['.pp-favs']._told(n); return { h: parts['.hm-h'].innerHTML, sec: parts['.hm-mine'], rec: parts['.hm-rec'], bare: bare.on, FV: f.FV };
    };
    let l = await lay({}, 2); assert.match(l.h, /aria-pressed="true">추천 판례<.*aria-pressed="false">즐겨찾기 <span class="sec-n">2건/); assert.equal(l.bare, false);
    l = await lay({}, 2, true); assert.match(l.h, /aria-pressed="false">추천 판례.*aria-pressed="true">즐겨찾기/); assert.ok(l.rec.hidden);
    l = await lay({}, 0, true); assert.equal(l.h, '<h2 class="sec-h">추천 판례</h2>'); assert.equal(l.FV.open.c, false); assert.equal(l.rec.hidden, false);
    l = await lay({ any: false }, 0); assert.match(l.rec.innerHTML, /즐겨찾기하거나 ‘연구 중’으로 표시하면 추천합니다/); assert.equal(l.bare, true);
    l = await lay({ local: false, any: false }, 1); assert.match(l.h, /^<h2 class="sec-h">즐겨찾기 <span/); assert.doesNotMatch(l.h, /추천/); assert.equal(l.bare, false);
    l = await lay({ local: false, any: false }, 0); assert.ok(l.sec.hidden); assert.equal(l.bare, true);
  });
  test(`${dir} frame: one and the same for 논문, 판례 and 법령; what was asked lately stands on 전체 alone`, async () => {
    const { m } = await framing(), parts = (k) => (m.homeHtml(k).match(/hm-mine|hm-own|rc-sec|내 논문/g) || []).join(' ');
    for (const k of ['papers', 'cases', 'law']) assert.equal(parts(k), 'hm-mine hm-own');
  });
  test(`${dir} frame: 전체 has 최근 검색 first, then what is watched, then three of each kind, or one quiet line`, async () => {
    const c = async (o) => { const f = await framing(o), el = placed(); await f.m.allHome(el, () => true); return el.innerHTML; };
    const h = await c({}); assert.match(h, /rc-sec"[\s\S]*watch[\s\S]*lw-fresh[\s\S]*추천 논문<[\s\S]*추천 판례<[\s\S]*추천 법령</); assert.equal((h.match(/>모두 보기</g) || []).length, 3);
    for (const [o, line] of [[{ any: false }, /즐겨찾기하거나/], [{ online: false }, /인터넷에 연결되면/]]) { const q = await c(o); assert.match(q, line); assert.equal((q.match(/hm-quiet/g) || []).length, 1); assert.doesNotMatch(q, /hm-three/); }
    const two = await c({ papers: false, none: ['law'] }); assert.match(two, /추천 판례</); assert.doesNotMatch(two, /추천 논문|추천 법령|hm-quiet/);   // (only cases bookmarked: no paper to go by)
    assert.doesNotMatch(await c({ local: false }), /hm-quiet|hm-three/); assert.match(await c({ online: false, rows: { cases: [CASE(1)] } }), /추천 판례/);
  });
  test(`${dir} frame: ↻ — the screen there stays, and the place in it, until the new lists have come; another question asked meanwhile, nothing is drawn`, async () => {
    const at2 = { scrollTop: 480 }, f = await framing({ content: at2 }), c = placed(), go = (live, till) => f.m.put(c, 'new', live, () => till);
    await go(() => true); const first = c.children[0]; assert.equal(c.innerHTML, 'new', 'no screen to keep: drawn at once');
    let came; const again = go(() => true, new Promise((ok) => { came = ok; })); await wait(); assert.deepEqual([c.children[0] === first, c.children.length, c.children[1].cls.has('is-next')], [true, 2, true]);
    c.dropped = () => { at2.scrollTop = 0; }; came(); await again; assert.deepEqual([c.children.length, c.children[0] === first, c.children[0].cls.size, at2.scrollTop], [1, false, 0, 480]);
    const kept = c.children[0]; assert.equal(await go(() => false, wait()), null); assert.equal(c.children[0], kept);
  });
  test(`${dir} frame: 연구 조문 once chosen stands there the next time; with no articles the fields again`, async () => {
    const kept = new Map(), f = await framing({ store: kept }), g = { provisions: [{ group: '선거법', items: [{ law: '공직선거법', arts: ['제59조'], topic: '' }] }] };
    const open = (mine) => { const parts = ['field', 'art'].map((part) => ({ dataset: { part }, classList: { toggle: (c, v) => { parts[part] = v; } } })), h = { innerHTML: '' }; const own = { innerHTML: '', querySelector: (q) => (q === '.hm-h' ? h : { focus() {} }), querySelectorAll: () => parts }; f.m.lawsInto(own, mine); return { own, parts, h }; };
    let o = open(g); assert.equal(o.parts.field, true); assert.equal(o.parts.art, false);
    o.own.onclick({ target: { closest: () => ({ dataset: { hm: 'art' } }) } }); assert.equal(o.parts.art, true); assert.equal(kept.get('shelf.lawView'), 'art');
    o = open(g); assert.equal(o.parts.art, true); assert.equal(open(null).parts.field, true);
  });
  test(`${dir} frame: the owner's articles keep their topics, a law alone when no article of it is named`, async () => {
    const { m } = await framing(), g = { provisions: [{ group: '선거법', items: [{ law: '공직선거법', arts: ['제59조', '제93조'], topic: '선거운동' }, { law: '가상법', arts: ['전체'], topic: '' }] }] };
    const h = m.articlesHtml(g); assert.match(h, /선거법/); assert.equal((h.match(/data-lq=/g) || []).length, 3); assert.equal(m.articlesHtml(null), '');
  });
}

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
for (const dir of ['site/shelf', '../1502', '../0608']) {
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
  // (a screen made, with the parts of 전체 in it, and the place it is put in; a row is 100 high, what is grey 104, a line of words 30)
  const held = (el) => parseInt(/\d+/.exec(el.style.minHeight), 10);   // (its room, at the width it has)
  const place = () => { const el = { innerHTML: '', style: {}, isConnected: true, matches: () => !!el.under, contains: () => !!el.held, querySelectorAll: () => Array.from({ length: n() }, (_, i) => ({ i, focus() {} })), getBoundingClientRect: () => ({ width: 386 }), get offsetHeight() { return /sk-list/.test(this.innerHTML) ? 104 * n() : (el.tall || 100) * n() || 30; } }, n = () => (el.innerHTML.match(/kci-item/g) || []).length; return Object.assign(el, { n }); };
  const page = (html) => { const cls = new Set(), one = (name) => ({ name, innerHTML: '', isConnected: true }), named = new Map(), parts = [...html.matchAll(/<section class="hm" data-of="(\w+)"><div class="hm-h"><h2 class="sec-h">([^<]*)/g)].map(([, of, name]) => { const at = place(), all = {}; return { of, name, dataset: { of }, hidden: false, isConnected: true, at, all, querySelector: (q) => ({ '.hm-rec': at, '.slot-more': all })[q] }; }); return { parts, part: (q) => named.get(q) || named.set(q, one(q)).get(q), innerHTML: html, isConnected: true, style: {}, cls, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle() {} }, querySelectorAll: (q) => (q === '.hm[data-of]' ? parts : []), querySelector(q) { return html.includes(`class="${q.slice(1)}`) ? this.part(q) : null; } }; };
  const placed = () => { const c = { children: [], get innerHTML() { return this.children.map((x) => x.innerHTML).join(''); }, take(x) { x.remove = () => { c.children = c.children.filter((y) => y !== x); x.isConnected = false; c.dropped?.(); }; }, replaceChildren(x) { this.take(x); this.children = [x]; }, append(x) { this.take(x); this.children.push(x); }, querySelector() { return this.children.find((x) => !x.cls.has('is-next')) || null; } }; return c; };
  async function framing({ rows = {}, come = {}, reached = true, any = true, local = true, online = true, end = true, papers = true, none = [], saving = false, more = null, then = null, content = null, store: kept = new Map(), kv = {}, news = {}, fresh = [], onShelf = [], clock = {} } = {}) {
    const lists = { papers: [], cases: [], law: [], ...rows }, hid = [], toasts = [], seen = { fresh: 0, mount: 0, went: [], links: 0 }, line = { onLine: online }, FV = { open: {} }, ears = [];
    // (what is new of each kind: rows, null for a source not reached, or a promise of either)
    const come2 = async (of) => { const l = await news[of]; return l === undefined ? null : l; };
    const m = await loadPart(at, 'app-search-home.js', {
      LOCAL_KCI: local, navigator: line, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } }, FV, I: { eyeOff: '' }, S: {}, esc: (s) => String(s), $: (q, el) => (q === '.content' ? content : el?.querySelector?.(q) || null), PAPERS: { id: 'p', unit: '편' }, CASES: { id: 'c', unit: '건' }, ARTICLES: { id: 'l', unit: '개' },
      unreached: (then) => (online ? '서버에 닿지 않습니다' : '인터넷에 연결되면 ' + then), anySeed: (k) => local && any && !(papers === false && k === 'papers'), recNone: (k) => none.includes(k), recordsReady: async () => {}, recReady: async () => {}, shelfTitles: () => new Map(), store: { get: async (_, k) => structuredClone(kv[k]), put: async (_, k, v) => { kv[k] = structuredClone(v); } }, paint: (at, h) => { at.innerHTML = h; }, OPEN: false, addEventListener: (ev, f) => ears.push([ev, f]), Date: { now: () => clock.now || 0 },
      kciFew: () => come2('newest'), kciTopics: async () => ({ judged: 'match' }), anew: () => { seen.anew = true; }, lastDecided: () => come2('hj'), lastJudged: (match) => { seen.match = match; return come2('ct'); }, recSkip: () => (x) => onShelf.includes(x.t), keepView: (v) => seen.went.push(['view', v]), kciTop: () => seen.went.push(['top']), kciFav: () => { seen.bookmarked = true; }, srcGo: (kind) => seen.went.push([kind]), paperLinks: () => seen.links++, cnReady: async () => {}, setAttr() {}, el: (t, c, html) => ({ firstElementChild: page(html) }), watchRowHtml: () => '<i class="watch"></i>', keepAnchor: (c, fn) => fn(),
      recRows: (k) => lists[k].slice(), recCome: async (k) => { await wait(); if (come[k]) lists[k] = come[k]; return reached; }, recOf: (k) => (k === 'papers' ? 'list 1' : null), recSaving: (k) => saving && k === 'papers', recEnd: (of) => end || of === null, recFresh: async () => { seen.fresh++; if (then) Object.assign(lists, then); }, keyOf: (r) => r.no || r.law, document: { activeElement: null }, recHide: (k, x, on) => hid.push([k, x.no, on]), recMore: async (of, n) => { (seen.more ||= []).push(of); return more ? more(of, n) : { of, rows: [] }; },
      caseLine: (r, own, more) => `<div class="kci-item">${r.no}|${r.now || ''}|${r.line || ''}|${more}</div>`, artLine: (r) => `<div class="kci-item">${r.law}</div>`, named: (w, of) => `aria-label="${w}: ${of}"`, nameOfArt: (r) => r.law, recRow: (x) => `<div class="kci-item">${x.t}</div>`, toast: (t, ms, act) => toasts.push({ t, act }),
      freshInto: async () => { await fresh.wait; if (fresh.fails) throw Error('a row not known'); return fresh; }, ccnews: { mount: () => { seen.mount++; }, turnTo: (...x) => seen.went.push(x), withYear: (d) => d }, shortLaw: (n) => n, research: { FIELDS: [{ name: '정치관계법', laws: [['공직선거법'], ['집시법', '집회 및 시위에 관한 법률']] }] }, campusSec() {}, newestInto: async () => {}, favSec() {}, favHomePaint() { seen.paint = (seen.paint || 0) + 1; },
    }, { expose: ['recInto', 'headHtml', 'homeHtml', 'lawsHtml', 'mineInto', 'put'] });
    const press = (el, cls, i = 0) => el.onclick({ target: { closest: () => ({ matches: (q) => q === cls, dataset: {}, closest: () => el.row ?? el.querySelectorAll()[i] }) } });
    return { m, line, FV, hid, toasts, seen, kv, news, place, press, touch: () => ears.forEach(([ev, f]) => ev === 'online' || f()), online: () => ears.forEach(([ev, f]) => ev === 'online' && f()) };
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
    assert.ok(el.n() >= 3 && el.offsetHeight <= room); assert.equal(held(el), room); assert.doesNotMatch(el.innerHTML, /sk-list/);
    const gone = f.place(); let live = true; const q = (await framing({ come: { cases: [CASE(1)] } })).m.recInto(gone, 'cases', () => live); live = false; await q; assert.match(gone.innerHTML, /sk-list/);   // (another screen since: nothing drawn)
  });
  test(`${dir} frame: found by the bookmarks alone first, then by the papers for them too: the rest goes under what is there, within the room`, async () => {
    const f = await framing({ come: { cases: [CASE(9)] }, then: { cases: [1, 2, 9, 3].map(CASE) } }), el = f.place(); await f.m.recInto(el, 'cases', () => true); await wait();
    assert.equal(el.n(), 4); assert.match(el.innerHTML, /헌가9\|[\s\S]*헌가1\|[\s\S]*헌가2\|[\s\S]*헌가3\|/); assert.equal((el.innerHTML.match(/헌가9\|/g) || []).length, 1); assert.ok(el.offsetHeight <= held(el));
    const g = await framing({ come: { cases: [CASE(9)] }, then: { cases: [CASE(1), CASE(9)] } }), under = g.place(); under.held = true; await g.m.recInto(under, 'cases', () => true); await wait(); assert.equal(under.n(), 1);   // (a finger or the keyboard is on it: as it is)
  });
  test(`${dir} frame: nothing alike, not reached, offline: one quiet line; the room once held stays, known beforehand none is held`, async () => {
    const say = async (o, room = 520) => { const f = await framing(o), el = f.place(); await f.m.recInto(el, 'cases', () => true); assert.equal(held(el) || 0, room); return el.innerHTML; };
    assert.match(await say({ none: ['cases'] }, 0), /추천할 판례가 없습니다/);
    assert.match(await say({}), /^<p class="hm-quiet">추천할 판례가 없습니다/); assert.match(await say({ reached: false }), /서버에 닿지 않습니다/); assert.match(await say({ online: false }, 0), /인터넷에 연결되면 추천합니다/);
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
    l = await lay({ any: false }, 0); assert.deepEqual([l.sec.hidden, l.rec.innerHTML, l.bare], [true, '', true]);   // (how to have some said: once, in 전체)
    l = await lay({ local: false, any: false }, 1); assert.match(l.h, /^<h2 class="sec-h">즐겨찾기 <span/); assert.doesNotMatch(l.h, /추천/); assert.equal(l.bare, false);
    l = await lay({ local: false, any: false }, 0); assert.ok(l.sec.hidden); assert.equal(l.bare, true);
  });
  test(`${dir} frame: one and the same for 논문, 판례 and 법령; what was asked lately stands on 전체 alone`, async () => {
    const { m } = await framing(), parts = (k) => (m.homeHtml(k).match(/hm-mine|hm-own|rc-sec|내 논문/g) || []).join(' ');
    for (const k of ['papers', 'cases', 'law']) assert.equal(parts(k), 'hm-mine hm-own');
  });
  /* 전체: what is new of each kind, the first 추천 of each, the fields' laws */
  const PP = (n, t = '새 글 ' + n) => ({ id: 'ART' + n, t }), HJ = (n) => ({ no: `2026헌가${n}`, name: '결정 ' + n, date: '2026-12-01' }), CT = (n) => ({ no: `2026다${n}`, name: '판결 ' + n, date: '20261202' }), few = (of, n) => Array.from({ length: n }, (_, i) => of(i + 1));
  const NEWS = () => ({ newest: few(PP, 12), hj: few(HJ, 9), ct: few(CT, 8) });
  async function whole(o = {}, settled = true) {
    const f = await framing({ any: false, news: NEWS(), ...o }), c = placed(), open = async () => { await f.m.allHome(c, () => true); if (settled) await wait(5); return c.children[0]; }, home = await open();
    const shown = (h = c.children[0]) => h.parts.filter((p) => !p.hidden).map((p) => p.name), part = (of) => c.children[0].parts.find((p) => p.of === of), rows = (of) => [...part(of).at.innerHTML.matchAll(/kci-item[^>]*>(?:<button[^>]*><b>)?([^<|]*)/g)].map((x) => x[1]);
    return { ...f, c, home, open, shown, part, rows };
  }
  test(`${dir} 전체: the first week, nothing bookmarked: the newest papers, what each court decided and the fields’ laws, no word on how to get 추천`, async () => {
    const w = await whole(); assert.deepEqual(w.shown(), ['최신 논문', '헌법재판소', '대법원']);
    assert.match(w.home.innerHTML, /^<div class="law-home s-all"><div class="lw-watch"[\s\S]*lw-fresh[\s\S]*최신 논문<[\s\S]*헌법재판소<[\s\S]*대법원<[\s\S]*분야별 법령</); assert.doesNotMatch(w.home.innerHTML, /추천|hm-quiet/);
    assert.deepEqual([w.rows('newest').length, w.rows('hj').length, w.rows('ct').length, w.seen.match], [6, 3, 2, 'match']);
    await wait(20); assert.equal(w.seen.links, 1, 'where the originals are is asked for once all of it stands');
  });
  test(`${dir} 전체: 추천 of each kind comes under what is new, where there is something to go by, and then the laws`, async () => {
    const w = await whole({ any: true, rows: { cases: [CASE(1)] } }), h = w.home.innerHTML;
    assert.match(h, /대법원<[\s\S]*추천 논문<[\s\S]*추천 판례<[\s\S]*추천 법령<[\s\S]*분야별 법령</); assert.equal((h.match(/>모두 보기</g) || []).length, 6);
    assert.deepEqual((await whole({ any: true, papers: false, none: ['law'] })).shown(), ['최신 논문', '헌법재판소', '대법원', '추천 판례']);   // (only cases bookmarked: no paper to go by)
    assert.deepEqual((await whole({ any: true, local: false })).shown(), ['최신 논문', '헌법재판소', '대법원']);
  });
  test(`${dir} 전체: what is on the shelf, bookmarked or listed as new on a watched article is not listed again`, async () => {
    const w = await whole({ onShelf: ['새 글 1', '새 글 3'], fresh: ['ART2', '2026헌가1', '2026다2'] });
    assert.deepEqual([w.rows('newest').slice(0, 2), w.rows('hj')[0], w.rows('ct')], [['새 글 4', '새 글 5'], '2026헌가2', ['2026다1', '2026다3']]);
  });
  test(`${dir} 전체: at the next visit the rows of the last stand before anything has answered; the first time their room is held`, async () => {
    const kv = {}; await whole({ kv }); let go; const hang = new Promise((ok) => { go = ok; });
    const two = await whole({ kv, news: { newest: hang, hj: hang, ct: hang } }, false); assert.deepEqual([two.rows('newest').length, two.rows('hj').length, two.rows('ct').length], [6, 3, 2]); go();
    let gathered; const slow = await framing({ any: false, news: NEWS(), fresh: Object.assign([], { wait: new Promise((ok) => { gathered = ok; }) }) }), box = placed(), opened = slow.m.allHome(box, () => true); await wait(5); assert.equal(box.children[0].style.visibility, 'hidden', 'no half of it is seen'); gathered(); await opened; assert.equal(box.children[0].style.visibility, '');
    let come; const first = await whole({ news: { ...NEWS(), newest: new Promise((ok) => { come = ok; }) } }), at2 = first.part('newest').at; assert.match(at2.innerHTML, /aria-hidden/); assert.equal(at2.n(), 6);
    come(few(PP, 12)); await wait(5); assert.equal(first.rows('newest').length, 6); assert.ok(at2.offsetHeight <= held(at2));
  });
  test(`${dir} 전체: what comes late takes the place of the kept rows only while no one has touched the screen, and where it fits; else it stands there at the next visit`, async () => {
    const kv = {}; await whole({ kv }); const later = () => { let go; return { hj: new Promise((ok) => { go = () => ok([HJ(20), ...few(HJ, 9)]); }), go: () => go() }; };
    const visit = async (act) => { const l = later(), w = await whole({ kv: structuredClone(kv), news: { ...NEWS(), hj: l.hj } }, false); act(w); l.go(); await wait(5); return w; };
    assert.equal((await visit(() => {})).rows('hj')[0], '2026헌가20');
    const clock = { now: 0 }, slow = later(), s = await whole({ kv: structuredClone(kv), clock, content: {}, news: { ...NEWS(), hj: slow.hj } }, false); clock.now = 2500; slow.go(); await wait(5); assert.equal(s.rows('hj')[0], '2026헌가1', 'a finger may be on its way'); await s.open(); assert.equal(s.rows('hj')[0], '2026헌가20');
    const touched = await visit((w) => w.touch()); assert.equal(touched.rows('hj')[0], '2026헌가1'); touched.news.hj = [HJ(20)]; await touched.c.children[0].remove(); await touched.open(); assert.equal(touched.rows('hj')[0], '2026헌가20');
    assert.equal((await visit((w) => { w.part('hj').at.under = true; })).rows('hj')[0], '2026헌가1', 'a mouse is on it');
    const l = later(), w = await whole({ kv: structuredClone(kv), news: { ...NEWS(), hj: l.hj } }, false), at2 = w.part('hj').at; Object.defineProperty(at2, 'tall', { get: () => (/헌가20/.test(at2.innerHTML) ? 140 : 100) }); l.go(); await wait(5); assert.deepEqual(w.rows('hj'), ['2026헌가1', '2026헌가2', '2026헌가3'], 'taller than the room there is');
  });
  test(`${dir} 전체: ↻ brings what is new, touched or not, and keeps the place in the screen`, async () => {
    const at2 = { scrollTop: 300 }, w = await whole({ content: at2 }); w.touch(); w.news.hj = [HJ(20), ...few(HJ, 9)]; await w.open();
    assert.deepEqual([w.c.children.length, w.rows('hj')[0], w.rows('hj').length, at2.scrollTop], [1, '2026헌가20', 3, 300]);
  });
  test(`${dir} 전체: a source that does not answer is said in its own place, the others stand; with rows kept, those stay`, async () => {
    const news = { newest: null, hj: null, ct: few(CT, 8) }, w = await whole({ news }), line = (of) => w.part(of).at.innerHTML.replace(/<[^>]*>/g, '');
    assert.deepEqual([line('newest'), line('hj'), w.rows('ct').length], ['지금은 최신 논문을 불러오지 못했습니다 · 다시 시도', '지금은 헌법재판소 소식을 불러오지 못했습니다 · 다시 시도', 2]);
    Object.assign(w.news, NEWS()); w.online(); await wait(20); assert.deepEqual([w.rows('newest').length > 0, w.rows('hj').length > 0], [true, true], 'connected again, they come');
    const kv = {}; await whole({ kv }); const k = await whole({ kv, news }); assert.deepEqual([k.rows('newest').length, k.rows('hj').length], [6, 3]); assert.equal(k.kv.newest.hj.length, 9);
    assert.deepEqual((await whole({ news: { ...NEWS(), ct: [] } })).shown(), ['최신 논문', '헌법재판소'], 'a month with none: no empty part');
  });
  test(`${dir} 전체: a source that did not answer is asked again by 다시 시도 alone, its room held while it is under way`, async () => {
    const news = { newest: null, hj: null, ct: few(CT, 8) }, w = await whole({ news }), at2 = w.part('newest').at, press = (q) => at2.onclick({ target: { closest: (x) => (x === q ? { dataset: {} } : null) } });
    assert.match(at2.innerHTML, /<button type="button" class="law-eg" data-again>다시 시도<\/button>/);
    w.news.newest = few(PP, 12); press('[data-again]'); assert.match(at2.innerHTML, /sk-list/, 'its room is held in grey while it is asked again');
    await wait(20); assert.deepEqual([w.rows('newest').length, /data-again|hm-quiet/.test(at2.innerHTML), w.rows('hj').length], [6, false, 0], 'only that part is asked again');
    press('[data-fav]'); assert.equal(w.seen.bookmarked, true, 'the rest of its press is as it was');
  });
  test(`${dir} 전체: offline, what is kept stands; with nothing kept one line says so, and the laws are there`, async () => {
    const kv = {}; await whole({ kv }); const news = { newest: null, hj: null, ct: null };
    const k = await whole({ kv, online: false, news }); assert.deepEqual([k.shown(), k.rows('ct').length], [['최신 논문', '헌법재판소', '대법원'], 2]); assert.doesNotMatch(k.home.innerHTML, /인터넷에/);
    const w = await whole({ online: false, any: true, news, content: {} }); assert.deepEqual(w.shown(), []); assert.equal((w.home.innerHTML.match(/hm-quiet/g) || []).length, 1); assert.match(w.home.innerHTML, /인터넷에 연결되면 최신 논문과 판례를 보여 드립니다[\s\S]*분야별 법령</);
    assert.ok((await whole({ online: false, any: true, news, rows: { cases: [CASE(1)] } })).shown().includes('추천 판례'));
    w.line.onLine = true; Object.assign(w.news, NEWS()); w.online(); await wait(20); assert.deepEqual(w.shown().slice(0, 3), ['최신 논문', '헌법재판소', '대법원'], 'connected again, it does what the line says'); assert.ok(w.seen.anew, 'the courts asked at once, though not reached a moment ago'); assert.doesNotMatch(w.c.innerHTML, /인터넷에/);
  });
  test(`${dir} 전체: what is new on the watched articles not drawn, the rest of the screen stands and is seen`, async () => {
    const w = await whole({ fresh: Object.assign([], { fails: true }) }); assert.deepEqual([w.shown(), w.rows('newest').length, w.home.style.visibility], [['최신 논문', '헌법재판소', '대법원'], 6, '']);
  });
  test(`${dir} 전체: 모두 보기 opens the very list its rows are from; a 선고일 whose results are awaited opens that day; a bookmark opens nothing`, async () => {
    const w = await whole({ news: { ...NEWS(), hj: [{ due: '2026-12-23', n: 38 }, ...few(HJ, 9)] } }), went = (f) => { w.seen.went.length = 0; f(); return w.seen.went; };
    assert.deepEqual(went(() => w.part('newest').all.onclick()), [['view', 'new'], ['top'], ['papers']]); assert.deepEqual(went(() => w.part('ct').all.onclick()), [['ct', 'top'], ['cases']]); assert.deepEqual(went(() => w.part('hj').all.onclick()), [['cc', 'sun', '2026-12-01'], ['cases']]);
    assert.match(w.part('hj').at.innerHTML, /2026-12-23 선고 38건<\/b>[\s\S]*결과는 아직 반영되지 않았습니다/); const press = (q, dataset) => w.part('hj').at.onclick({ target: { closest: (x) => (x === q ? { dataset } : null) } });
    assert.deepEqual(went(() => press('[data-due]', { due: '2026-12-23' })), [['cc', 'sun', '2026-12-23'], ['cases']]); assert.deepEqual(went(() => press('[data-fav]', {})), []); assert.ok(w.seen.bookmarked);
  });
  test(`${dir} frame: ↻ — the screen there stays, and the place in it, until the new lists have come; another question asked meanwhile, nothing is drawn`, async () => {
    const at2 = { scrollTop: 480 }, f = await framing({ content: at2 }), c = placed(), go = (live, till) => f.m.put(c, 'new', live, () => till);
    await go(() => true); const first = c.children[0]; assert.equal(c.innerHTML, 'new', 'no screen to keep: drawn at once');
    let came; const again = go(() => true, new Promise((ok) => { came = ok; })); await wait(); assert.deepEqual([c.children[0] === first, c.children.length, c.children[1].cls.has('is-next')], [true, 2, true]);
    c.dropped = () => { at2.scrollTop = 0; }; came(); await again; assert.deepEqual([c.children.length, c.children[0] === first, c.children[0].cls.size, at2.scrollTop], [1, false, 0, 480]);
    const kept = c.children[0]; assert.equal(await go(() => false, wait()), null); assert.equal(c.children[0], kept);
  });
  test(`${dir} frame: 법령's own is each field's laws alone, under one name that is no button`, async () => {
    const { m } = await framing(), h = m.lawsHtml();
    assert.match(h, /<h2 class="sec-h">분야별 법령<\/h2>/); assert.doesNotMatch(h, /연구 조문|data-hm/); assert.match(h, /data-lq="집회 및 시위에 관한 법률">집시법/);
  });
}

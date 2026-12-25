import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

// 연구 중 (app-wip.js) as shipped, on a shelf of invented papers
async function shelfOf(dir) {
  const ui = {}, toasts = [];
  const S = { indexSrc: 'server', index: {
    folders: [['d1', '연구 중 - 관습헌법', null], ['d2', '참고', 'd1'], ['d3', '선거법', null], ['d4', '연구중: 우주법', null], ['d5', '연구 중단', null]].map(([id, name, parent]) => ({ id, name, parent })),
    files: [['f1', 'd1'], ['f2', 'd2'], ['f3', 'd3']].map(([id, folder]) => ({ id, folder })) } };
  const m = await loadPart(new URL(dir, import.meta.url), 'app-wip.js', {
    S, fileById: (id) => S.index.files.find((f) => f.id === id), folderById: (id) => S.index.folders.find((d) => d.id === id && !d.trashed),
    uiGet: (k, d) => (k in ui ? ui[k] : d), uiSet: (k, v) => { ui[k] = v; }, toast: (t, ms, act) => toasts.push({ t, fn: act && act.fn }) });
  const change = (f) => { S.index = { ...S.index }; f(S.index); };   // (a changed shelf is a new index object, as from the server)
  return { ...m, S, ui, toasts, change, file: (id) => S.index.files.find((f) => f.id === id) };
}
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const shelf = () => shelfOf(dir);
  test(dir + ' a folder named 연구 중 is so with all inside; another name is not', async () => {
    const s = await shelf();
    assert.deepEqual(['d1', 'd2', 'd3', 'd4', 'd5'].map(s.wipFolder), [true, true, false, true, false]);
    assert.ok(s.wipFile(s.file('f2')) && !s.wipFile(s.file('f3')));
    assert.match(s.wipTag(s.S.index.folders[0], true), /연구 중/);
    assert.equal(s.wipTag(s.S.index.folders[1], true) + s.wipTag(s.file('f1')), '');   // (what follows from the folder is not said again)
  });
  test(dir + ' a file saved anew under another id keeps its word', async () => {
    const s = await shelf(); s.wipToggle({ file: 'f3' }); s.change((i) => { i.files.push({ id: 'n', folder: 'd3' }, { id: 'n2', folder: 'd3' }); }); s.wipCarry('f3', 'n'); s.wipCarry('d5', 'n2'); assert.deepEqual([s.wipFile(s.file('n')), s.wipFile(s.file('n2'))], [true, false]);
  });
  test(dir + ' the owner\'s word: on, off, taken back, and a named folder off', async () => {
    const s = await shelf();
    s.wipToggle({ file: 'f3' });
    assert.ok(s.wipFile(s.file('f3')) && s.wipTag(s.file('f3')));
    s.toasts.at(-1).fn();
    assert.ok(!s.wipFile(s.file('f3')));
    s.wipToggle({ folder: 'd1' });
    assert.ok(!s.wipFolder('d1') && !s.wipFile(s.file('f2')));
    assert.equal(s.wipTag(s.S.index.folders[0], true), '');
    s.wipToggle({ folder: 'd1' });
    assert.ok(s.wipFolder('d1') && s.ui.wip.on.d1[1] === null);
    s.wipToggle({ file: 'f1' });
    assert.ok(!s.wipFile(s.file('f1')) && s.wipFile(s.file('f2')));
  });
  test(dir + ' words of what is gone are let go, only once the server told of the shelf', async () => {
    const s = await shelf();
    s.wipToggle({ file: 'f3' });
    s.change((x) => { x.files = x.files.filter((f) => f.id !== 'f3'); });
    s.S.indexSrc = 'cache'; s.wipToggle({ folder: 'd3' });
    assert.ok('f3' in s.ui.wip.on);
    s.S.indexSrc = 'server'; s.wipToggle({ folder: 'd3' });
    assert.ok(!('f3' in s.ui.wip.on));
  });
}
// Two devices and the server's ui, as app-prefs.js and app-wip.js are shipped: the server keeps the newest value of a key whole
for (const dir of ['site/shelf', '../1502']) {
  async function pair() {
    const server = { ui: {}, clash: null }, index = { folders: ['d1', 'd2'].map((id) => ({ id, name: '폴더 ' + id, parent: null })), files: ['f1', 'f2'].map((id) => ({ id, name: id + '.pdf', folder: null })) };
    const copy = (v) => JSON.parse(JSON.stringify(v));
    const device = async () => {
      let undo; const m = await loadPart(new URL(dir, import.meta.url), ['app-prefs.js', 'app-wip.js'], {
        S: { indexSrc: 'server', index }, I: {}, shortLaw: (x) => x, laws: { LAWS: {}, artLabel: (a) => `제${a.art}조`, oldLaw: () => null, lawOf: async () => null }, bills: { byAssembly: () => false }, hjq: { byArticle: async () => ({ total: 5, miss: '' }) }, precq: { NEW_DAYS: 91, citingAll: async () => ({ total: 7, miss: '' }) }, newOn: async () => ({ list: [], whole: true }), kciq: { dropped: async () => ({}) }, document: { querySelectorAll: () => [] }, liveFiles: () => index.files, fileById: (id) => index.files.find((f) => f.id === id), folderById: (id) => index.folders.find((d) => d.id === id), recSoon() {}, toast: (t, ms, o) => { if (o) undo = o.fn; }, isDoc: () => false,
        $: () => null, renderBg() {}, favShow() {}, kciMerge() {}, favMerge() {}, favPush() {}, FV: { q: {} }, navigator: { onLine: true }, store: { get: async () => null, put: async () => {} },
        api: { base: () => 'http://x', hasToken: () => true, getPrefs: async () => { const v = copy({ ui: server.ui }); if (server.clash) await server.clash(); return v; },
          ask: async (path, ms, o) => { for (const [k, x] of Object.entries(JSON.parse(o.body).ui)) if (!server.ui[k] || x.at >= server.ui[k].at) server.ui[k] = x; return { ok: true, json: async () => copy({ ui: server.ui }) }; } },
        setTimeout: () => 0, clearTimeout() {},
      }, { expose: ['uiPull', 'uiPush'] });
      return { ...m, undo: () => undo(), on: () => [...index.folders.map((d) => d.id).filter(m.wipFolder), ...index.files.filter(m.wipFile).map((f) => f.id)] };
    };
    return { server, a: await device(), b: await device() };
  }
  test(dir + ' two devices: a word given on one stays when the other, not told of it, gives another', async () => {
    const { a, b } = await pair();
    a.wipToggle({ folder: 'd1' }); await a.uiPush();
    b.wipToggle({ folder: 'd2' }); await b.uiPush();
    await a.uiPull();
    assert.deepEqual([a.on(), b.on()], [['d1', 'd2'], ['d1', 'd2']]);
    a.wipToggle({ folder: 'd1' }); await a.uiPush(); await b.uiPull();   // (taken back on one, it does not come back from the other)
    assert.deepEqual([a.on(), b.on()], [['d2'], ['d2']]);
  });
  test(dir + ' two devices: an article watched or let go on one is so on both, whatever the other counts from its older list', async () => {
    const { server, a, b } = await pair(), names = (d) => d.watchList().map((w) => w.art), of = (art) => ({ law: '가상법', art });
    await a.watchToggle(of(1)); await a.watchToggle(of(3)); await a.uiPush(); await b.uiPull(); assert.deepEqual(names(b), [3, 1]);
    await a.watchToggle(of(22)); await a.watchToggle(of(3)); await a.uiPush();   // (one more, one less)
    b.watchSeen(of(1), { hj: 9, ct: 9, bl: null }); b.watchSeen(of(3), { hj: 9, ct: 9, bl: null }); await b.uiPush(); await a.uiPull();
    assert.deepEqual([names(a), names(b)], [[22, 1], [22, 1]]); assert.equal(a.watchList()[1].seen.hj, 9);
    a.undo(); await a.uiPush(); await b.uiPull(); assert.deepEqual([names(a), names(b)], [[3, 22, 1], [3, 22, 1]]);   // (되돌리기)
    const { at } = server.ui.watch; for (const d of [a, b]) { await d.uiPull(); await new Promise(setImmediate); } assert.equal(server.ui.watch.at, at);
    for (let n = 101; n < 140; n++) { await a.watchToggle(of(n)); if (n % 2) await a.watchToggle(of(n)); } assert.deepEqual([names(a).length, names(a).includes(1), names(a).includes(138), names(a).includes(139)], [22, true, true, false]);   // (those let go take no one's place)
  });
  test(dir + ' two devices: what is seen last on one is seen on both, in the same moment or by a clock that is behind', async () => {
    const real = Date.now, t0 = real(), one = { law: '가상법', art: 1 };
    try {
      for (const behind of [0, 3000]) {
        const { a, b } = await pair(); Date.now = () => t0;
        await a.watchToggle(one); await a.uiPush(); Date.now = () => t0 - behind; await b.uiPull();
        b.watchSeen(one, { hj: 9, ct: 9, bl: null }); await b.uiPush(); await a.uiPull();
        assert.deepEqual([a, b].map((d) => d.watchList()[0].seen.hj), [9, 9], behind + ' ms behind');
      }
    } finally { Date.now = real; }
  });
  // the first screen's list, on one device or two: on: what is new on each article (by its number), reached: every source answered
  async function newOnes(watch, server = {}) {
    const day = (n) => new Date(Date.now() - n * 864e5 + 9 * 3600e3).toISOString().slice(0, 10), kv = { uiPrefs: { v: { watch }, at: {}, q: {} } }, w = { on: { 1: [], 2: [] }, reached: true, slow: null, kept: 0, kv, boxes: [] };
    w.court = (n, d, name = `다툼 ${n}`) => ({ id: 'c' + n, day: day(d), kind: 'court', x: { no: n, day: '선고일', name } }); w.paper = (n, d) => ({ id: 'p' + n, day: day(d), kind: 'paper', x: { id: n, t: '가상 논문 ' + n } });
    w.start = async () => {
      const p = await loadPart(new URL(dir, import.meta.url), 'app-prefs.js', { S: {}, I: {}, esc: (x) => x, laws: { LAWS: {}, artLabel: (a) => `제${a.art}조`, oldLaw: () => null, lawOf: async () => null }, bills: { byAssembly: () => false }, hjq: { byArticle: async () => ({ total: 1, miss: '' }) }, precq: { NEW_DAYS: 91, citingAll: async () => ({ total: 1, miss: '' }) },
        KH: {}, FV: { q: {} }, kciNew() {}, kciMerge() {}, kciq: { dropped: async () => ({ x2: 1 }) }, kciHidden: (id) => id === 'x1', recRow: (x) => `<div><button class="lrow"><b>${x.t}</b><span>학술지</span></button></div>`, caseLine: (r) => `<div><button class="lrow"><b>${r.name}</b><span class="lrow-end">${r.date} ${r.res || ''}</span>${r.line ? `<em>${r.line}</em>` : ''}</button></div>`, kciFav: () => w.kept++, ccnews: { nameParts: (s) => s.split(' / ') }, shelfTitles: () => null, shortLaw: (x) => x,
        newOn: async (a, read, wait) => { if (wait) await w.slow; return { list: w.on[a.art], whole: !!wait && w.reached }; },
        paint: (at, h) => { at.html = h; }, toast() {}, $: () => w.boxes[0], document: { querySelectorAll: (q) => (q === '.lw-watch' ? w.boxes.map((b) => b.head) : []) }, navigator: { onLine: !!server.ui }, setTimeout: (f, ms) => (ms ? 0 : setImmediate(f)), clearTimeout() {},
        api: { base: () => 'http://x', hasToken: () => true, getPrefs: async () => structuredClone(server), ask: async (path, ms, o) => { Object.assign(server.ui, JSON.parse(o.body).ui); return { ok: true, json: async () => structuredClone(server) }; } },
        store: { get: async (s, k) => structuredClone(kv[k]), put: async (s, k, v) => { kv[k] = structuredClone(v); } } }, { expose: ['uiPull', 'uiPush'] });
      await p.uiLoad(); return p;
    };
    // a visit to the first screen, its head over it; anew: by 새로고침, what is new waited for; then what is gathered in it has come
    w.visit = async (p, anew = true) => { const box = { html: '' }; box.head = { html: '', nextElementSibling: box }; box.querySelectorAll = () => (box.html.match(/class="lrow"/g) || []).map((_, i) => ({ contains: (t) => t.i === i })); w.boxes = [box]; box.on = await p.freshInto(box, anew); await new Promise((r) => setTimeout(r, 5)); return box; };
    w.press = async (box, i, of = 'a, button') => { box.onclick({ target: { i, closest: (q) => (q === 'a, button' || q === of ? {} : null) } }); await new Promise((r) => setTimeout(r, 5)); };
    return w;
  }
  const watched = (art, ago, more) => ({ k: `가상법|${art}|0|0`, law: '가상법', art, sub: 0, para: 0, label: `가상법 제${art}조`, v: 2, chk: 1, at: Date.now() - ago * 864e5, ...more });
  const rows = (box) => [...box.html.matchAll(/<b>([^<]*)<\/b><span[^>]*>([^<]*)/g)].map((m) => m[1] + ' | ' + m[2].trim());
  test(dir + ' what is new on the articles watched: newest first, once; what was there when one was first watched and what was opened from the list, no more', async () => {
    const w = await newOnes([watched(2, 9)]), { court, paper, on } = w, p = await w.start(), art = (n) => ({ law: '가상법', art: n });
    on[1] = [court('가', 0)]; assert.equal((await w.visit(p)).html, '');
    await p.watchToggle(art(1)); assert.deepEqual(rows(await w.visit(p)), []);   // (there already, though of the same day)
    const both = court('나', 1); on[1] = [both, court('가', 0)]; on[2] = [both, paper('a', 2), paper('x1', 2), paper('x2', 2)];
    let box = await w.visit(p); assert.deepEqual(rows(box), ['다툼 나 | 가상법 제1조, 가상법 제2조 · 선고일', '가상 논문 a | 가상법 제2조 · 학술지']); assert.deepEqual(box.on, ['나', 'a']); assert.match(box.head.html, /지켜보는 조문<[\s\S]*가상법 제1조[\s\S]*새 자료 2건/);
    await w.press(box, 0, '[data-fav]'); assert.deepEqual([w.kept, rows(box).length], [1, 2], 'a bookmark leaves the row where it is');
    await w.press(box, 0); assert.deepEqual(rows(box), ['가상 논문 a | 가상법 제2조 · 학술지']);
    p.watchSeen(art(2), await p.watchCounts(art(2))); assert.deepEqual(rows(await w.visit(p)), ['가상 논문 a | 가상법 제2조 · 학술지'], 'the article opened takes no row away');
    on[2] = Array.from({ length: 7 }, (_, i) => paper('n' + i, 0)); box = await w.visit(p); assert.equal(rows(box).length, 3); assert.match(box.head.html, /새 자료 8건/); assert.match(box.html, /더 보기/);
    await w.press(box, 99); assert.equal(rows(box).length, 8);
  });
  test(dir + ' a new row says which of the articles it is on only where that is not plain already: one article watched, or its own name says it', async () => {
    const w = await newOnes([watched(1, 9, { had: [] })]), { court, on } = w; on[1] = [court('가', 1)]; assert.deepEqual(rows(await w.visit(await w.start())), ['다툼 가 | 선고일']);
    const v = await newOnes([watched(1, 9, { had: [] }), watched(2, 8, { had: [] })]), name = '구 가상법 제2조 제1항 위헌제청'; v.on[1] = [v.court('나', 1)]; v.on[2] = [v.court('다', 2, name), { id: 'h라', kind: 'law', x: { no: '라', name: name + ' / 가상의 사건', date: '선고일', result: '위헌' } }].map((n, i) => ({ ...n, day: v.court('', i + 2).day }));
    const box = await v.visit(await v.start()); assert.deepEqual(rows(box), ['다툼 나 | 가상법 제1조 · 선고일', name + ' | 선고일', name + ' | 선고일 위헌']); assert.match(box.html, /<em>가상의 사건<\/em>/);
    v.on[1] = [v.court('마', 1, '')]; assert.ok(rows(await v.visit(await v.start())).includes(' | 가상법 제1조 · 선고일'), 'a judgment without a name');
  });
  test(dir + ' an article watched before this was kept: what its night brings later is new whatever its date; one watched while a source is silent loses nothing and gains nothing old', async () => {
    const w = await newOnes([watched(1, 10), watched(2, 11)]), { court, paper, on } = w;   // (a day apart: the one watched last is named first)
    on[1] = [court('옛', 30)]; w.reached = false; let p = await w.start(); assert.deepEqual(rows(await w.visit(p)), []); assert.equal(p.watchList()[0].had, undefined);
    on[1].push(paper('b', 1)); let box = await w.visit(p); await w.press(box, 0); assert.deepEqual(rows(await w.visit(p)), [], 'one opened while a source is silent: gone, and the old ones are not new for it');
    w.reached = true; await w.visit(p); on[1].push(court('밤', 48)); on[2] = [court('밤', 48)];
    assert.deepEqual(rows(await w.visit(p)), ['다툼 밤 | 가상법 제1조, 가상법 제2조 · 선고일']);
  });
  test(dir + ' the list stands with the first screen, from this device; the papers do not wait for the courts; what comes late moves nothing, touched or not, and stands there at the next visit', async () => {
    const w = await newOnes([watched(1, 40, { had: [] })]), { court, paper, on } = w; let p = await w.start(), go; const hang = () => { w.slow = new Promise((r) => { go = r; }); };
    on[1] = [paper('a', 3)]; hang(); await w.visit(p, false); assert.equal(rows(await w.visit(p, false)).length, 1, 'the courts silent, the paper there'); on[1].push(court('나', 2)); go(); await new Promise((r) => setTimeout(r, 5));
    p = await w.start(); hang(); const box = await w.visit(p, false); assert.equal(rows(box).length, 2, 'the app opened again: at once');
    on[1].push(court('다', 1)); go(); await new Promise((r) => setTimeout(r, 5)); assert.equal(rows(box).length, 2); assert.equal(rows(await w.visit(p, false)).length, 3);
  });
  test(dir + ' two devices: each opens another row, both are gone on both; as many as the server has room for are kept, and none of them comes back', async () => {
    const server = { ui: {} }, two = await Promise.all([0, 1].map(() => newOnes([watched(1, 40, { had: [] })], server))), at = Date.now() - 40 * 864e5; for (const w of two) { w.kv.uiPrefs.v.watch[0].at = at; w.on[1] = [w.paper('a', 1), w.paper('b', 2)]; }
    const [p, q] = await Promise.all(two.map((w) => w.start())), [x, y] = [await two[0].visit(p), await two[1].visit(q)];
    await two[0].press(x, 0); await p.uiPush(); await two[1].press(y, 1); await q.uiPush(); await p.uiPull();
    assert.deepEqual([rows(await two[0].visit(p)), rows(await two[1].visit(q))], [[], []]);
    const sent = server.ui.watch.at; await p.uiPull(); await q.uiPull(); await p.uiPull(); assert.equal(server.ui.watch.at, sent, 'nothing sent for ever');
    const one = await newOnes(Array.from({ length: 30 }, (_, i) => ({ ...watched(i + 1, 40, { had: [] }), law: '가'.repeat(24), k: '가'.repeat(24) + `|${i + 1}|0|0`, label: '가'.repeat(24), now: { hj: 1234, ct: 12345, bl: 12 }, seen: { hj: 1234, ct: 12345, bl: 12 } }))), list = Array.from({ length: 30 }, (_, i) => one.court(`2026다${900000 + i}`, 60 - i));
    for (let i = 1; i <= 30; i++) one.on[i] = list; const r = await one.start(); for (let i = 0; i < 30; i++) await one.press(await one.visit(r), 0);
    assert.deepEqual(rows(await one.visit(r)), []); assert.ok(JSON.stringify(r.watchList()).length < 32 * 1024, 'within what the server takes of one key');
  });
  test(dir + ' two devices at the same moment: both words are kept in the end, and nothing is sent for ever', async () => {
    const { server, a, b } = await pair();
    a.wipToggle({ folder: 'd1' }); b.wipToggle({ file: 'f2' });
    server.clash = async () => { server.clash = null; await b.uiPush(); };   // (b's is written between a's look and a's word)
    await a.uiPush();
    for (const d of [a, b, a]) { await d.uiPull(); await new Promise(setImmediate); }
    assert.deepEqual([a.on(), b.on()], [['d1', 'f2'], ['d1', 'f2']]);
    const { at } = server.ui.wip;
    for (const d of [a, b]) { await d.uiPull(); await new Promise(setImmediate); }
    assert.equal(server.ui.wip.at, at);
  });
}
for (const dir of ['site/shelf', '../1502', '../0608']) test(dir + ' a mark is called by its own sign until the owner names it', async () => {
  const kv = { uiPrefs: { v: {}, at: {}, q: {} } }, m = await loadPart(new URL(dir, import.meta.url), 'app-prefs.js', { S: {}, FV: { q: {} }, store: { get: async (s, k) => kv[k] } }, { expose: ['MFS'] });
  await m.uiLoad();
  assert.deepEqual([m.marksNamed(), ...m.MARKS.map(([g]) => m.markName(g))], [false, '★', '★★', '★★★', '✓', '△', '✕']);
  assert.deepEqual(Object.values(m.MFS).map(m.mfLabel), ['★ 이상', '✓', '△', '✕', '연구 중']);
  m.UI.v.markNames = { 1: ' 인용할 것 ', '-3': '발표함' };
  assert.deepEqual([m.marksNamed(), ...m.MARKS.map(([g]) => m.markName(g))], [true, '인용할 것', '★★', '★★★', '발표함', '△', '✕']);
  assert.deepEqual(Object.values(m.MFS).map(m.mfLabel), ['★ 인용할 것 이상', '✓ 발표함', '△', '✕', '연구 중']);
});

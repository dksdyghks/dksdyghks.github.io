import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

// 연구 중 (app-wip.js) with the bookmarks (app-favs.js) as shipped, on a shelf of invented papers
async function shelfOf(dir, search = null) {
  const path = (f) => new URL(dir + '/' + f, import.meta.url);
  const [papers, naming] = await Promise.all([import(path('papers.js')), import(path('naming.js'))]);
  const ui = {}, toasts = [], opened = [], kv = {};
  const S = { indexSrc: 'server', index: {
    folders: [['d1', '연구 중 - 관습헌법', null], ['d2', '참고', 'd1'], ['d3', '선거법', null], ['d4', '연구중: 우주법', null], ['d5', '연구 중단', null]].map(([id, name, parent]) => ({ id, name, parent })),
    files: [['f1', '홍길동_불문헌법의 성립 근거.pdf', 'd1', 5], ['f2', '김시험_수도 이전과 국민투표.pdf', 'd2', 4], ['f3', '이검토_선거구 획정의 기준.pdf', 'd3', 3], ['f4', '홍길동_초안.hwp', 'd1', 2], ['f5', '발표문_관습헌법.pdf', 'd1', 1], ['f6', '스캔 자료.pdf', 'd1', 0], ['f7', '최공저_입법 형성의 자유와 그 한계.pdf', 'd5', 0]]
      .map(([id, name, folder, added]) => ({ id, name, folder, added, paper: ['f4', 'f6', 'f7'].includes(id) ? null : { journal: '가상법학', issue: '제3권 제2호', date: '2023-05' } })) } };
  const m = await loadPart(new URL(dir, import.meta.url), ['app-wip.js', 'app-favs.js'], {
    papers, naming, S, LOCAL_KCI: !!search, kciq: { search }, liveFiles: () => S.index.files.filter((f) => !f.trashed),
    fileById: (id) => S.index.files.find((f) => f.id === id), folderById: (id) => S.index.folders.find((d) => d.id === id && !d.trashed),
    uiGet: (k, d) => (k in ui ? ui[k] : d), uiSet: (k, v) => { ui[k] = v; }, recSoon() {}, savedKciId: () => '', infoOf: (f) => f.paper, hasAuthor: (n) => n.includes('_'),
    isDoc: (f) => /\.hwp$/.test(f.name), stem: (n) => n.replace(/\.\w+$/, ''), toast: (t, ms, act) => toasts.push({ t, fn: act && act.fn }), openFile: (id) => opened.push(id),
    matchingFile: (one, x) => one.get(papers.norm(papers.mainTitle(x.t))), kciHidden: () => false,
    store: { updateFavorites: async () => {}, get: async (s, k) => kv[k], put: async (s, k, v) => { kv[k] = v; } }, setTimeout: () => 0, clearTimeout() {},
  }, { expose: ['favList', 'favToggle', 'favSet', 'FV'] });
  const change = (f) => { S.index = { ...S.index }; f(S.index); };   // (a changed shelf is a new index object, as from the server)
  return { ...m, S, ui, toasts, kv, change, keys: () => m.favList().map((e) => e.k), file: (id) => S.index.files.find((f) => f.id === id) };
}
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const shelf = () => shelfOf(dir);
  test(dir + ' a folder named 연구 중 is so with all inside; another name is not', async () => {
    const s = await shelf();
    assert.deepEqual(['d1', 'd2', 'd3', 'd4', 'd5'].map(s.wipFolder), [true, true, false, true, false]);
    assert.ok(s.wipFile(s.file('f2')) && !s.wipFile(s.file('f3')));
    assert.deepEqual(s.wipTopics(), ['관습헌법', '우주법']);
    assert.match(s.wipTag(s.S.index.folders[0], true), /연구 중/);
    assert.equal(s.wipTag(s.S.index.folders[1], true) + s.wipTag(s.file('f1')), '');   // (what follows from the folder is not said again)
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
  test(dir + ' its papers are bookmarks by themselves, after those by hand; no draft, talk or note', async () => {
    const s = await shelf();
    assert.deepEqual(s.keys(), ['w:f1', 'w:f2']);
    assert.equal(Object.keys(s.FV.map).length, 0);
    const k = s.favToggle({ t: '다른 논문', a: ['박가상'], y: '2020', kind: 'ARTICLE', kci: 'ART000000001' }).key;
    assert.deepEqual(s.keys(), [k, 'w:f1', 'w:f2']);
    assert.ok(s.favOf({ t: '불문헌법의 성립 근거', a: ['홍길동'], y: '2023', kind: 'ARTICLE', kci: 'ART000000002' }));
    s.change((x) => { x.files = x.files.map((f) => (f.id === 'f1' ? { ...f, trashed: 1 } : f.id === 'f2' ? { ...f, folder: 'd3' } : f)); });
    assert.deepEqual(s.keys(), [k]);
  });
  test(dir + ' one taken off stays off, and comes back with 되돌리기', async () => {
    const s = await shelf(), e = s.favList()[0], r = s.favToggle(e.x, e.k);
    assert.equal(r.on, false);
    assert.deepEqual(s.keys(), ['w:f2']);
    assert.equal(s.ui.wip.off.f1[1], 1);
    s.change(() => {});
    assert.deepEqual(s.keys(), ['w:f2']);
    r.back();
    assert.deepEqual(s.keys(), ['w:f1', 'w:f2']);
  });
  test(dir + ' the same paper bookmarked by hand is listed once', async () => {
    const s = await shelf(), x = { t: '불문헌법의 성립 근거', a: ['홍길동'], y: '2023', kind: 'ARTICLE', kci: 'ART000000002' };
    s.favSet('k:ART000000002', true, x);
    assert.deepEqual(s.keys(), ['k:ART000000002', 'w:f2']);
    s.favToggle(x);
    assert.deepEqual(s.keys(), ['w:f2']);   // (off is off, both ways)
  });
}
for (const dir of ['site/shelf', '../1502']) test(dir + ' a paper known only by its name (author_title) is a bookmark too; a scan with no name is not', async () => {
  const s = await shelfOf(dir);
  s.wipToggle({ file: 'f7' });
  const e = s.favList().find((x) => x.k === 'w:f7');
  assert.equal(e.x.t, '입법 형성의 자유와 그 한계');
  assert.deepEqual([...e.x.a, e.x.journal, e.x.y], ['최공저', '', '']);
  assert.ok(!s.keys().includes('w:f6'));
});

// Two devices and the server's ui, as app-prefs.js and app-wip.js are shipped: the server keeps the newest value of a key whole
for (const dir of ['site/shelf', '../1502']) {
  async function pair() {
    const server = { ui: {}, clash: null }, index = { folders: ['d1', 'd2'].map((id) => ({ id, name: '폴더 ' + id, parent: null })), files: ['f1', 'f2'].map((id) => ({ id, name: id + '.pdf', folder: null })) };
    const copy = (v) => JSON.parse(JSON.stringify(v));
    const device = async () => {
      let undo; const m = await loadPart(new URL(dir, import.meta.url), ['app-prefs.js', 'app-wip.js'], {
        S: { indexSrc: 'server', index }, I: {}, shortLaw: (x) => x, laws: { LAWS: {}, artLabel: (a) => `제${a.art}조`, oldLaw: () => null, lawOf: async () => null }, bills: { byAssembly: () => false }, cases: { byLawAll: async () => ({ total: 5, miss: '' }) }, precq: { citingAll: async () => ({ total: 7, miss: '' }) }, document: { querySelectorAll: () => [] }, liveFiles: () => index.files, fileById: (id) => index.files.find((f) => f.id === id), folderById: (id) => index.folders.find((d) => d.id === id), recSoon() {}, toast: (t, ms, o) => { if (o) undo = o.fn; }, isDoc: () => false,
        $: () => null, renderBg() {}, favShow() {}, kciMerge() {}, favMerge() {}, favPush() {}, FV: { q: {} }, navigator: { onLine: true }, store: { get: async () => null, put: async () => {} },
        api: { base: () => 'http://x', hasToken: () => true, authHeader: () => ({}), getPrefs: async () => { const v = copy({ ui: server.ui }); if (server.clash) await server.clash(); return v; } },
        fetch: async (u, o) => { for (const [k, x] of Object.entries(JSON.parse(o.body).ui)) if (!server.ui[k] || x.at >= server.ui[k].at) server.ui[k] = x; return { ok: true, json: async () => copy({ ui: server.ui }) }; },
        setTimeout: () => 0, clearTimeout() {},
      }, { expose: ['uiPull', 'uiPush'] });
      return { ...m, undo: () => undo(), on: () => [...index.folders.map((d) => d.id).filter(m.wipFolder), ...index.files.filter(m.wipFile).map((f) => f.id)] };
    };
    return { server, a: await device(), b: await device() };
  }
  test(dir + ' two devices: a word given on one stays when the other, not told of it, gives another', async () => {
    const { a, b } = await pair();
    a.wipToggle({ folder: 'd1' }); await a.uiPush();
    b.wipToggle({ folder: 'd2' }); b.wipOff(['f1'], true); await b.uiPush();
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
test('the KCI record is taken only for the same title and author, and kept', async () => {
  const dir = 'site/shelf';
  let asked = 0;
  const papers = await import('./site/shelf/papers.js'), naming = await import('./site/shelf/naming.js');
  const files = [['f1', '홍길동_불문헌법의 성립 근거.pdf'], ['f2', '김시험_수도 이전과 국민투표.pdf']].map(([id, name]) => ({ id, name, folder: 'd1', added: 1, paper: { journal: '가상법학', date: '2023-05' } }));
  const S = { indexSrc: 'server', index: { folders: [{ id: 'd1', name: '연구 중 - 가상', parent: null }], files } }, kv = {};
  const m = await loadPart(new URL(dir, import.meta.url), ['app-wip.js', 'app-paper-sheet.js'], {
    papers, naming, S, LOCAL_KCI: true, liveFiles: () => files, fileById: (id) => files.find((f) => f.id === id), folderById: () => S.index.folders[0], uiGet: (k, d) => d, uiSet() {}, recSoon() {}, isDoc: () => false,
    stem: (n) => n.replace(/\.\w+$/, ''), infoOf: (f) => f.paper, hasAuthor: () => true, favXk: (x) => ({ t: x.t, kci: x.id }), kci: { artiIdOf: () => '' }, store: { get: async () => null, put: async (s, k, v) => { kv[k] = v; } },
    kciq: { search: async () => { asked++; return { rows: [{ id: 'ART000000002', t: '불문헌법의 성립 근거', a: ['홍길동'], y: '2023' }, { id: 'ART000000003', t: '수도 이전과 국민투표', a: ['다른이'], y: '2023' }] }; } },
  });
  await m.wipFind(async () => {});
  assert.equal(kv.wipKci.f1.x.kci, 'ART000000002');
  assert.equal(kv.wipKci.f2.x, null);
  assert.deepEqual(m.wipPapers().map((e) => e.x.kci).sort(), ['', 'ART000000002']);
  await m.wipFind(async () => {});
  assert.equal(asked, 2);
});

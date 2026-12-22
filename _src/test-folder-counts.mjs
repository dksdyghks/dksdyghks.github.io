import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

// Use the actual per-draw list builder (app-shelf.js, with app.js's liveFiles), substituting only the DOM patch and
// unrelated file controls.
async function shelf(dir) {
  const S = { index: { files: [], folders: [] }, view: { kind: 'home' }, select: null };
  const env = { isDoc: () => false, wipFile: () => false, wipTag: () => '', folderIcon: () => '', asIcons: () => false, keepColors() {}, held: () => false, holdStill() {},
    S, esc: x => x, I: {}, boxes: () => false, fileRow: f => f.name,
    patchList: (list, items, key, html) => items.forEach(item => list.set(key(item), html(item)))
  };
  const { liveFiles, patchShelfRows } = await loadShelf(new URL(dir, import.meta.url), 'app-shelf.js', env, { swapDeclared: true });
  const draw = (folders, matches = []) => {
    const list = new Map();
    patchShelfRows(list, folders, matches, liveFiles());
    return list;
  };
  return { draw, index: S.index };
}

for (const dir of ['site/shelf', '../1502', '../0608']) {
  test(dir + ' filtered rows retain the selected file, active filter and folder without a scan per result', async () => {
    let checks = 0;
    const files = Array.from({ length: 50 }, (_, i) => ({ id: String(i), name: '논문' + i, folder: 'law', stars: 1,
      get trashed() { checks++; return false; } }));
    const S = { index: { files, folders: [{ id: 'law', name: '공법' }] }, view: { kind: 'home' },
      select: { files: new Set(['0']) }, state: { files: {} }, cached: new Set(), q: '' };
    const frame = { head: {}, resume: {}, grid: {}, list: [] };
    const env = { isDoc: () => false, wipFile: () => false, wipTag: () => '', folderIcon: () => '', asIcons: () => false, keepColors() {}, held: () => false, holdStill() {},
      S, I: {}, MI: {}, esc: x => x, localStorage: { getItem: () => 'star' }, markName: () => '인용',
      sorted: a => a, libFrame: () => frame, narrow: () => false, listHeadInner: x => x, setAttr() {}, paint() {},
      readingWidget() {}, boxes: () => false, subBits: (f, where) => where, nameHtml: f => f.name, titleText: f => f.name, authorText: () => '',
      drawNow() {}, coverMark: () => '', readBar: () => '', isScan: () => false,
      patchList: (list, items, key, html) => items.forEach(item => list.push(html(item)))
    };
    // (renderFolder and fileRow from app-shelf.js, the mark filter from app-prefs.js, as shipped)
    const { renderFolder, mfHtml, fileRow } = await loadShelf(new URL(dir, import.meta.url), ['app-shelf.js', 'app-prefs.js'], env, { swapDeclared: true });
    renderFolder({}, null);
    assert.equal(frame.list.length, 50);
    assert.match(frame.list[0], /row file sel/);
    assert.ok(frame.list.every(row => row.includes('공법')));
    const controls = mfHtml();
    assert.match(controls, /data-mf="star" class="on" aria-pressed="true"/);
    assert.match(controls, /50편/);
    assert.ok(checks <= 3 * files.length);
    // inside a folder only its papers are counted (its folders' too), a mark none of them has is not offered, and a folder with nothing marked shows no filter
    S.index.folders.push({ id: 'cases', name: '판례', parent: 'law' }, { id: 'etc', name: '기타' });
    files.push({ id: 'a', name: 'a', folder: 'cases', stars: 2 }, { id: 'b', name: 'b', folder: 'etc', stars: -3 });
    S.view.folder = 'cases'; assert.match(mfHtml(), /★.*1편|1편.*★/); assert.doesNotMatch(mfHtml(), /✓/);
    S.view.folder = 'law'; assert.match(mfHtml(), /51편/);
    S.view.folder = 'etc'; assert.match(mfHtml(), /0편/); assert.match(mfHtml(), /data-mf="ok"/);   // (the mark filtered by stays, to be let go of)
    S.view.folder = null; files.length = 50; S.index.folders.length = 1;
    assert.doesNotMatch(fileRow(files[0]), /공법/);
    S.q = '논문';
    assert.match(fileRow(files[0]), /공법/);
  });
  test(dir + ' counts all direct items in a folder hit, including nonmatching files, and refreshes on move and restore', async () => {
    const { draw, index } = await shelf(dir);
    const a = { id: 'a', name: '헌법' }, b = { id: 'b', name: '행정법' };
    const child = { id: 'c', name: '각론', parent: 'a' };
    const trashed = { id: 'd', name: '이전', parent: 'a', trashed: true };
    index.folders.push(a, b, child, trashed);
    const paper = { id: 'p', name: '평등권', folder: 'a' };
    index.files.push(paper, { id: 'q', folder: 'c' }, { id: 'r', folder: 'a', trashed: true });
    const hits = draw([a, b]);
    assert.match(hits.get('d:a'), />2개</);
    assert.match(hits.get('d:b'), />비어 있음</);
    paper.folder = 'b';
    assert.match(draw([a]).get('d:a'), />1개</);
    trashed.trashed = false;
    const next = draw([b, a], [paper]);
    assert.deepEqual([...next.keys()], ['d:b', 'd:a', 'f:p']);
    assert.match(next.get('d:a'), />2개</);
    assert.match(next.get('d:b'), />1개</);
    assert.equal(draw([], [paper]).get('f:p'), '평등권');
  });
  test(dir + ' folder counts do not rescan the library for every row', async () => {
    const { draw, index } = await shelf(dir);
    let checks = 0;
    for (let i = 0; i < 100; i++) {
      index.folders.push({ id: String(i), name: '주제 ' + i });
      index.files.push({ id: 'paper' + i, folder: String(i), get trashed() { checks++; return false; } });
    }
    const rows = draw(index.folders);
    assert.equal(rows.size, 100);
    assert.equal(checks, 100);
    for (const row of rows.values()) assert.match(row, />1개</);
  });
}

for (const dir of ['site/shelf/', '../1502/', '../0608/']) test(dir + ' a paper\'s menu offers 표시 모두 지우기 unless this device knows there is none', async () => {
  let rec, rows = [];
  const no = () => false, { fileMenu } = await loadShelf(new URL(dir, import.meta.url), 'app-list.js', {
    fileById: (id) => ({ id, name: '홍길동_논문.pdf', stars: 0 }), citeReady: no, citeOf: no, offerOf: no, wipFile: no, isDoc: no, needsOcr: no, isScan: no, stem: (n) => n, paperLineText: () => '',
    store: { get: async () => { if (rec instanceof Error) throw rec; return rec; } }, itemMenu: async (at, r) => { rows = r.map((x) => x[0]); return null; },
  }, { swapDeclared: true });
  for (const [r, offered] of [[undefined, true], [new Error('storage'), true], [{ marks: [{ id: 'a' }] }, true], [{ marks: [{ id: 'a', del: true }] }, false], [{ marks: [] }, false]]) {
    rec = r; await fileMenu('p1', 0, 0);
    assert.equal(rows.includes('clear'), offered); assert.ok(rows.includes('trash'));
  }
});

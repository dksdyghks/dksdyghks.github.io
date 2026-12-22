import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

// Use the actual per-draw list builder (app-shelf.js, with app.js's liveFiles), substituting only the DOM patch and
// unrelated file controls.
async function shelf(dir) {
  const S = { index: { files: [], folders: [] }, view: { kind: 'home' }, select: null };
  const env = { isDoc: () => false, wipFile: () => false, wipTag: () => '',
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
    const frame = { head: {}, list: [] };
    const env = { isDoc: () => false, wipFile: () => false, wipTag: () => '',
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

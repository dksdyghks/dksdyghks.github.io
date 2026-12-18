import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appText } from './lib-app-source.mjs';

// Use the actual per-draw list builder, substituting only the DOM patch and unrelated file controls.
function shelf(dir) {
  const src = appText(new URL(dir + '/app.js', import.meta.url));
  const part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
  const code = part('const liveFiles =', 'function folderPath(') + part('function patchShelfRows(', 'function fileRow(');
  const S = { index: { files: [], folders: [] }, view: { kind: 'home' }, select: null };
  const env = {
    S, esc: x => x, I: {}, boxes: () => false, fileRow: f => f.name,
    patchList: (list, items, key, html) => items.forEach(item => list.set(key(item), html(item)))
  };
  const { liveFiles, patchShelfRows } = Function(...Object.keys(env), code + 'return {liveFiles, patchShelfRows};')(...Object.values(env));
  const draw = (folders, matches = []) => {
    const list = new Map();
    patchShelfRows(list, folders, matches, liveFiles());
    return list;
  };
  return { draw, index: S.index };
}

for (const dir of ['site/shelf', '../1502', '../0608']) {
  test(dir + ' filtered rows retain the selected file, active filter and folder without a scan per result', () => {
    const src = appText(new URL(dir + '/app.js', import.meta.url));
    const part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
    const code = part('const liveFiles =', 'function folderPath(') + part('const MF =', "uiWhen('markNames'")
      + part('function renderFolder(', 'const boxes =') + part('function fileRow(', '// the line under a paper');
    let checks = 0;
    const files = Array.from({ length: 50 }, (_, i) => ({ id: String(i), name: '논문' + i, folder: 'law', stars: 1,
      get trashed() { checks++; return false; } }));
    const S = { index: { files, folders: [{ id: 'law', name: '공법' }] }, view: { kind: 'home' },
      select: { files: new Set(['0']) }, state: { files: {} }, cached: new Set(), q: '' };
    const frame = { head: {}, list: [] };
    const env = {
      S, I: {}, MI: {}, esc: x => x, localStorage: { getItem: () => 'star' }, markName: () => '인용',
      sorted: a => a, libFrame: () => frame, narrow: () => false, listHeadInner: x => x, setAttr() {}, paint() {},
      readingWidget() {}, boxes: () => false, subBits: (f, where) => where, nameHtml: f => f.name,
      drawNow() {}, coverMark: () => '', readBar: () => '', isScan: () => false,
      patchList: (list, items, key, html) => items.forEach(item => list.push(html(item)))
    };
    const { renderFolder, mfHtml, fileRow } = Function(...Object.keys(env), code + 'return {renderFolder, mfHtml, fileRow};')(...Object.values(env));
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
  test(dir + ' counts all direct items in a folder hit, including nonmatching files, and refreshes on move and restore', () => {
    const { draw, index } = shelf(dir);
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
  test(dir + ' folder counts do not rescan the library for every row', () => {
    const { draw, index } = shelf(dir);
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

// The menu's 옮기기 (app-move.js): a folder can never go into itself or what is inside it, 되돌리기 returns each thing to
// where it was, nothing is sent for what is there already, and the menus that wait are answered when the history closes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

for (const room of ['./site/shelf/', '../1502/', '../0608/']) {
  const setup = async () => {
    const folders = [['a', null], ['b', 'a'], ['c', 'b'], ['d', null]].map(([id, parent]) => ({ id, parent, name: id.toUpperCase() }));
    const files = [{ id: 'f1', folder: null }, { id: 'f2', folder: 'a' }];
    const S = { index: { folders, files }, select: { files: new Set(['f1']), folders: new Set() }, view: { folder: null } }, sent = [], said = [];
    const fileById = (id) => files.find((f) => f.id === id), folderById = (id) => (id ? folders.find((f) => f.id === id) : null);
    const env = { addEventListener() {}, matchMedia: () => ({ matches: true }), document: { querySelector: () => null, querySelectorAll: () => [] }, $: () => null, S, fileById, folderById,
      childFolders: (id) => folders.filter((f) => f.parent === id), render() {}, toast: (m, ms, act) => said.push([m, act]),
      doOps: async (ops, done, draw) => { sent.push(ops); for (const o of ops) { if (o.op === 'updateFile') fileById(o.id).folder = o.set.folder; else folderById(o.id).parent = o.parent; } if (draw) draw(() => {}); return { results: ops.map(() => ({ ok: true })) }; } };
    const m = await loadShelf(new URL(room, import.meta.url), 'app-move.js', env, { expose: ['below', 'moveTo'] });
    return { ...m, S, sent, said, fileById, folderById };
  };
  test(room + ' a folder is kept out of itself and of what is inside it', async () => {
    const { below } = await setup();
    assert.deepEqual([...below(['a'])], ['a', 'b', 'c']);
    assert.deepEqual([...below([])], []);
  });
  test(room + ' a move sends only what moves, says where, and is undone to each own place', async () => {
    const { moveTo, sent, said, fileById, S } = await setup();
    await moveTo(['f1', 'f2'], ['d'], 'a');
    assert.deepEqual(sent[0].map((o) => o.id), ['d', 'f1']);   // f2 is in it already
    assert.equal(said[0][0], '2개를 ‘A’ 폴더로 옮겼습니다');
    assert.equal(S.select, null);
    await said[0][1].fn();
    assert.equal(fileById('f1').folder, null);
    assert.deepEqual(sent[1].find((o) => o.id === 'd'), { op: 'moveFolder', id: 'd', parent: null });
    await moveTo(['f2'], [], null);
    assert.equal(said.at(-1)[0], '책장 맨 위로 옮겼습니다');
    const n = sent.length; await moveTo(['f2'], [], null);
    assert.equal(sent.length, n);
  });
  test(room + ' a menu asked at a point opens there, as in Windows; from a button under it; by the keys at what they are on', async () => {
    const { placeMenu, menuAt } = await loadShelf(new URL(room, import.meta.url), 'app-ui.js', { innerWidth: 1536, innerHeight: 730 });
    const at = (r, w = 240, h = 430) => { const m = { offsetWidth: w, offsetHeight: h, style: {} }; placeMenu(m, r); return [parseInt(m.style.left), parseInt(m.style.top), m.style.transformOrigin]; };
    const click = (x, y) => menuAt({ clientX: x, clientY: y }, false);
    assert.deepEqual(at(click(700, 200)), [700, 200, '0px 0px']);
    assert.deepEqual(at(click(1530, 200)), [1288, 200, '240px 0px']);   // no room to the right: to the left, only as far as it must
    assert.deepEqual(at(click(700, 640)), [700, 210, '0px 430px']);     // none below: over the point
    assert.deepEqual(at(click(700, 400)), [700, 292, '0px 108px']);     // neither: moved up only as far as it must
    assert.deepEqual(at(click(700, 292)), [700, 292, '0px 0px']);
    assert.deepEqual(at({ left: 1400, right: 1440, top: 100, bottom: 140 }), [1200, 146, '240px 0px']);
    assert.deepEqual(at({ left: 1400, right: 1440, top: 600, bottom: 640 }), [1200, 164, '240px 430px']);
    const row = { getBoundingClientRect: () => ({ left: 260, right: 1200, top: 180, bottom: 250 }) };
    assert.deepEqual(at(menuAt({ target: row, clientX: 0, clientY: 0 }, true)), [260, 250, '0px 0px']);
  });
  test(room + ' a right press beside an open menu goes on to what is under it; a finger only closes the menu', async () => {
    for (const [lastPointer, inside, want] of [['mouse', false, ['shut', 'gone', 'asked 700 200']], ['touch', false, ['shut']], ['mouse', true, []]]) {
      const log = [], heard = {}, w = { addEventListener: (k, f) => { heard[k] = f; }, remove: () => log.push('gone') };
      const { pressOn } = await loadShelf(new URL(room, import.meta.url), 'app-ui.js', { lastPointer,
        MouseEvent: class { constructor(type, o) { Object.assign(this, o, { type }); } },
        document: { elementFromPoint: () => ({ dispatchEvent: (e) => log.push(`${e.type === 'contextmenu' && e.bubbles ? 'asked' : 'no'} ${e.clientX} ${e.clientY}`) }) } });
      pressOn(w, () => log.push('shut')); let own = false;
      heard.contextmenu({ clientX: 700, clientY: 200, preventDefault: () => { own = true; }, target: { closest: () => (inside ? {} : null) } });
      assert.deepEqual(log, want); assert.equal(own, true);   // (never the browser's own menu over it)
    }
  });
}

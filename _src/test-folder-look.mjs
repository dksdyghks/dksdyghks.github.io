import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

// The folders as they look (app-folders.js): the colours given and taken in turn, two devices' words joined, the drawing
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  const shelf = async (folders, ui = {}, src = 'server') => {
    const S = { indexSrc: src, view: { kind: 'home', folder: null }, index: { folders, files: [] } }, set = [];
    const m = await loadPart(new URL(dir, import.meta.url), ['app-folders.js'], { S, esc: (x) => x, uiGet: (k, d) => (k in ui ? ui[k] : d), uiSet: (k, v, quiet) => { ui[k] = v; set.push([k, quiet]); }, render() {} }, { expose: ['lookSave', 'shades', 'palette', 'glyphOf', 'GLYPH'] });
    return { ...m, S, ui, set };
  };
  const F = (id, created, parent = null) => ({ id, name: '폴더 ' + id, created, parent });
  test(dir + ' folders without a colour take the six in turn, the oldest first, each level by itself, whatever their order', async () => {
    const list = [F('c', 30), F('a', 10), F('b', 20), F('d', 40, 'a'), F('e', 50), F('f', 60), F('g', 70), F('h', 80)];
    const of = async (l) => { const m = await shelf(l); return Object.fromEntries(l.map((f) => [f.id, m.colorOf(f)])); };
    const one = await of(list);
    assert.deepEqual(one, { a: 'blue', b: 'yellow', c: 'lilac', e: 'green', f: 'orange', g: 'rose', h: 'blue', d: 'blue' });
    assert.deepEqual(await of(list.slice().reverse()), one);
  });
  test(dir + ' the colours are written down once, and a new folder takes one its level lacks', async () => {
    const list = [F('a', 10), F('b', 20)], m = await shelf(list);
    m.keepColors(); m.keepColors();
    assert.deepEqual(m.set, [['folderColor', true]]);
    assert.deepEqual(m.ui.folderColor, { a: [1, 'blue'], b: [1, 'yellow'] });
    m.lookSave('folderColor', { a: [5, 'green'] });
    m.S.index = { files: [], folders: [...list, F('z', 5)] };
    assert.deepEqual(m.S.index.folders.map(m.colorOf), ['green', 'yellow', 'blue']);
    const away = await shelf(list, {}, 'store'); away.keepColors();
    assert.equal(away.set.length, 0);   // (only on the server's own shelf)
  });
  test(dir + ' two devices: the later word for each folder wins, a colour given beats one taken in turn, the same either way round', async () => {
    const { colorJoin } = await shelf([]);
    const a = { x: [1, 'blue'], y: [7, '#123456'], z: [1, 'rose'] }, b = { x: [4, 'glass'], y: [5, 'gray'], z: [1, 'green'], w: [1, 'lilac'] };
    const j = colorJoin(a, b);
    assert.deepEqual(j, { x: [4, 'glass'], y: [7, '#123456'], z: [1, 'rose'], w: [1, 'lilac'] });
    assert.equal(JSON.stringify(j), JSON.stringify(colorJoin(b, a)));
    assert.equal(JSON.stringify(colorJoin(j, j)), JSON.stringify(j));
    const many = Object.fromEntries(Array.from({ length: 700 }, (_, i) => ['f_' + String(i).padStart(10, '0'), [1700000000000 + i, '#abcdef']]));
    const kept = colorJoin(many, {});
    assert.equal(Object.keys(kept).length, 500); assert.ok(kept.f_0000000699); assert.ok(JSON.stringify(kept).length < 32 * 1024);
  });
  test(dir + ' a colour of the owner\'s own, one not known, and the drawing', async () => {
    const m = await shelf([F('a', 1), F('b', 2)], { folderColor: { a: [2, '#ffffff'], b: [2, 'url(x)'] } });
    assert.equal(m.colorOf({ id: 'a' }), '#ffffff'); assert.equal(m.colorOf({ id: 'b' }), 'blue');   // (not a colour: as if none was given)
    const lum = (h) => [1, 3, 5].reduce((s, i) => s + parseInt(h.slice(i, i + 2), 16), 0);
    assert.ok(lum(m.shades('#ffffff')[2]) < 300); assert.ok(lum(m.shades('#101840')[2]) > 500);   // (the sign: dark on light, light on dark)
    const sheets = (n) => (m.folderArt(n, 'blue', 'u').match(/<rect/g) || []).length / 2;
    assert.deepEqual([0, 1, 6, 21].map(sheets), [0, 1, 2, 3]);
    assert.doesNotMatch(m.folderArt(3, 'glass', 'u') + m.folderArt(3, '#abcdef', 'u'), /undefined|NaN/);
  });
  test(dir + ' the picture on a folder: none, or the one chosen, kept through a new name and the bin', async () => {
    const m = await shelf([F('a', 1), F('b', 2)]);
    const a = { id: 'a', name: '선거법' }, has = (html, g) => html.includes(`d="${m.GLYPH[g][1]}"`), bare = (html) => !Object.keys(m.GLYPH).some((g) => has(html, g));
    assert.ok(bare(m.folderIcon(a, 0)));
    m.lookSave('folderGlyph', { a: [5, 'shield'] });
    assert.ok(has(m.folderIcon({ ...a, name: '형법', trashed: 9 }, 0), 'shield')); assert.ok(bare(m.folderIcon({ id: 'b', name: '원고' }, 0)));
    m.lookSave('folderColor', { a: [5, 'glass'] }); assert.ok(has(m.folderIcon(a, 0), 'shield'));   // (clear glass too)
    m.lookSave('folderColor', { a: [6, 'blue'] }); assert.ok(has(m.folderIcon(a, 0), 'shield'));
    m.lookSave('folderGlyph', { a: [7, 'none'] }); assert.ok(bare(m.folderIcon(a, 0)));
    m.lookSave('folderGlyph', { a: [4, 'box'] }); assert.equal(m.glyphOf(a), 'none');   // (an older word)
    for (const x of ['auto', '"><script>', 'constructor', 3, null]) { m.ui.folderGlyph = { a: [9, x] }; assert.equal(m.glyphOf(a), 'none'); }   // (not a picture: as if none was chosen)
  });
  test(dir + ' the colours to choose from: those in use first, the most used before, one mixed by hand among them; each once', async () => {
    const m = await shelf([F('a', 1), F('b', 2), F('c', 3)], { folderColor: { a: [2, '#123456'], b: [2, 'teal'], c: [2, 'teal'] } });
    const [used, rest] = m.palette(), all = [...used, ...rest];
    assert.deepEqual(used, ['teal', '#123456']); assert.equal(new Set(all).size, all.length); assert.equal(all.length, 13);
  });
  test(dir + ' the pictures given on two devices are joined, and one the server has not is sent on', async () => {
    const { colorJoin } = await shelf([]), kept = {};
    const m = await loadPart(new URL(dir, import.meta.url), ['app-prefs.js'], { S: {}, colorJoin, store: { put: async (a, b, v) => { kept[b] = v; }, get: async () => null } }, {});
    m.UI.v.folderGlyph = { a: [5, 'none'], b: [2, 'law'] }; m.UI.at.folderGlyph = 5;
    m.uiMerge({ folderGlyph: { at: 9, v: { b: [8, 'book'], c: [9, 'pen'] } } });
    assert.deepEqual(m.uiGet('folderGlyph'), { a: [5, 'none'], b: [8, 'book'], c: [9, 'pen'] });
    assert.equal(m.UI.q.folderGlyph, 1);
  });
}

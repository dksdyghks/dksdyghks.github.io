// 책장 자유 배치 (arrange.js): lines of folders on a grid of C columns — how it is read, shown, dragged in and kept. Each rule by
// an example drawn as text ('a.b' = a, a free cell, b; '|' between lines), then all of them together on random arrangements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './lib-module-harness.mjs';

for (const room of ['./site/shelf/', '../1502/', '../0608/', '../0224/']) await rules(room, await loadModule(new URL(room + 'arrange.js', import.meta.url)));
async function rules(room, { cellOf, arranged, seen, same, record, pour, hold, aim, put }) {
const lines = (s) => (s ? s.split('|').map((l) => [...l].flatMap((c, i) => (c === '.' ? [] : [[c, i]]))) : []);
const text = (ls) => ls.map((l) => l.reduce((s, [id, k]) => s.padEnd(k, '.') + id, '')).join('|');
const pic = (rows) => rows.map((r) => text([r])).join('/');   // ('/' between the rows of the screen)
const view = (s, C) => pic(seen(lines(s), C));
const kept = (ls, C) => { const { ids, cells } = JSON.parse(JSON.stringify(record(ls))); return arranged(ids, cells, C); };
// id brought to a cell of a row, or (gap) to a new line above that row: what is seen, and the lines after
const drop = (s, id, C, to) => { const base = hold(lines(s), id, C), out = put(base, to); return { base: pic(base.rows.map((r) => r.row)), rows: pic(out.rows), lines: text(out.lines), at: out.at, out }; };

test(room + ' kept: cells only for an arrangement that is more than a plain order', () => {
  assert.deepEqual(record(lines('abc')), { ids: ['a', 'b', 'c'] });
  assert.deepEqual(record([]), { ids: [] });
  assert.deepEqual(record(lines('a.b')), { ids: ['a', 'b'], cells: { a: [0, 0], b: [0, 2] } });
  assert.deepEqual(record(lines('a|bc')), { ids: ['a', 'b', 'c'], cells: { a: [0, 0], b: [1, 0], c: [1, 1] } });
  assert.deepEqual(record([[['a', 0], ['b', 1000]]]).cells, { a: [0, 0] });   // (past what the server takes: loose)
});
test(room + ' read: lines by number (numbers may skip), columns made to rise; not arranged: one line of all', () => {
  assert.equal(text(arranged(['a', 'b', 'c'], undefined, 3)), 'abc'); assert.equal(text(arranged(['a', 'b'], {}, 3)), 'ab'); assert.deepEqual(arranged([], { a: [0, 0] }, 3), []);
  assert.equal(text(arranged(['c', 'a', 'b'], { a: [4, 0], b: [4, 2], c: [2, 1] }, 6)), '.c|a.b');
  assert.equal(text(arranged(['a', 'b', 'c'], { a: [0, 2], b: [0, 2], c: [0, 3] }, 6)), '..abc');
  for (const v of [[0], [0, 1, 2], [-1, 0], [0, 1000], [0, .5], ['0', 0], '00', null, { 0: 0, 1: 0, length: 2 }]) assert.equal(cellOf({ a: v }, 'a'), null);
  assert.equal(cellOf(Object.create({ a: [0, 0] }), 'a'), null); assert.deepEqual(cellOf({ a: [0, 999] }, 'a'), [0, 999]);
});
test(room + ' wider: with more columns than it was put on, every folder stays in its own cell', () => {
  for (const [s, C] of [['abc|.d|e.f', 3], ['a..d|.b|c', 4], ['a...e|bcd.f', 5], ['.....f|a', 6]]) for (let more = C; more <= C + 3; more++) assert.equal(view(s, more), view(s, C), s + ' ' + more);
});
test(room + ' read: a folder without a cell follows the last one on the screen and wraps at the edge, and stays so once kept', () => {
  const loose = (s, more, C) => { const { ids, cells } = record(lines(s)), a = arranged([...ids, ...more], cells || Object.fromEntries(ids.map((id, i) => [id, [0, i]])), C); assert.deepEqual(seen(kept(a, C), C), seen(a, C)); return pic(seen(a, C)) + ' ' + text(a); };
  assert.equal(loose('a|b', 'xy', 4), 'a/bxy a|bxy');
  assert.equal(loose('a|b.c', 'x', 4), 'a/b.cx a|b.cx');
  assert.equal(loose('a|b..c', 'xy', 4), 'a/b..c/xy a|b..c|xy');
  assert.equal(loose('a|b.c', 'xyz', 4), 'a/b.cx/yz a|b.cx|yz');
  assert.equal(loose('a|bcd', 'xyz', 4), 'a/bcdx/yz a|bcdxyz');   // (a full row goes on, one line)
  assert.equal(loose('a|bcdef', 'xyzw', 4), 'a/bcde/fxyz/w a|bcdefxyzw');
  assert.equal(loose('a|b......c', 'x', 4), 'a/b..c/x a|b......c|x');
  assert.equal(loose('a|b..c', 'x', 2), 'a/bc/x a|b..cx');   // (narrow: the wide line keeps its gap)
});
test(room + ' shown at C columns: gaps as far as there is room, the order kept; longer than the row, it wraps without them', () => {
  assert.equal(view('a.b..c', 6), 'a.b..c'); assert.equal(view('a.b..c', 5), 'a.b.c'); assert.equal(view('a.b..c', 4), 'a.bc'); assert.equal(view('a.b..c', 3), 'abc'); assert.equal(view('a.b..c', 2), 'ab/c');
  assert.equal(view('......a', 3), '..a'); assert.equal(view('a|.b', 1), 'a/b'); assert.equal(view('abcdefg|h', 3), 'abc/def/g/h');
});
test(room + ' held: the run after it closes up; its row stays, empty, when it stood there alone or the wrapped line no longer fills it', () => {
  const base = (s, id, C) => { const b = hold(lines(s), id, C); return pic(b.rows.map((r) => r.row)) + ' ' + text(b.lines); };
  assert.equal(base('abcd.e', 'b', 8), 'acd..e acd..e'); assert.equal(base('ab.cd', 'b', 8), 'a..cd a..cd');
  assert.equal(base('a|b|c', 'b', 4), 'a//c a||c'); assert.equal(base('abcdefg', 'b', 3), 'acd/efg/ acdefg'); assert.equal(base('abcde', 'b', 3), 'acd/e acde');
});
test(room + ' where the pointer is: the row within a third of its middle, else the boundary; the cell it is over, clamped', () => {
  const b = hold(lines('ab|x|c'), 'x', 4), at = (x, y, base = b) => aim(base, x, y);
  assert.deepEqual(at(1.9, .33), { row: 0, col: 1 }); assert.deepEqual(at(-3, -.33), { row: 0, col: 0 }); assert.deepEqual(at(99, 2.2), { row: 2, col: 3 });
  assert.deepEqual(at(1, -.34), { gap: 0, col: 1 }); assert.deepEqual(at(1, -9), { gap: 0, col: 1 }); assert.deepEqual(at(2.5, 2.34), { gap: 3, col: 2 }); assert.deepEqual(at(2.5, 50), { gap: 3, col: 2 });
  assert.deepEqual(at(2, .5), { row: 1, col: 2 }); assert.deepEqual(at(2, 1.5), { row: 1, col: 2 });   // (beside the row it left empty: that row)
  const c = hold(lines('ab|cx|d'), 'x', 4); assert.deepEqual(at(2, .5, c), { gap: 1, col: 2 }); assert.deepEqual(at(2, 1.5, c), { gap: 2, col: 2 });
});
test(room + ' put into a row: a free cell exactly; a taken one gives way to the right, else to the left; a full row wraps', () => {
  const r = (s, col, C) => { const o = drop(s + '|x', 'x', C, { row: 0, col }); assert.deepEqual(o.at[0] * C + o.at[1], col); return o.rows + ' ' + o.lines; };
  assert.equal(r('ab', 4, 6), 'ab..x/ ab..x'); assert.equal(r('ab.c', 2, 6), 'abxc/ abxc'); assert.equal(r('..a', 0, 6), 'x.a/ x.a');
  assert.equal(r('ab.c', 0, 6), 'xabc/ xabc'); assert.equal(r('ab.cd.e', 1, 8), 'axbcd.e/ axbcd.e');
  assert.equal(r('.abc', 2, 4), 'abxc/ abxc'); assert.equal(r('.abc', 3, 4), 'abcx/ .abcx');   // (the others keep their columns when that shows the same)
  assert.equal(r('ab.d', 3, 4), 'abdx/ ab.dx');
  assert.equal(r('abcd', 1, 4), 'axbc/d/ axbcd'); assert.equal(r('abcd', 3, 4), 'abcx/d/ abcxd');
});
test(room + ' put into a wrapped line: its place in the sequence, the next free cell, or past it a line of its own', () => {
  const r = (row, col) => { const o = drop('abcde|x', 'x', 3, { row, col }); assert.deepEqual(o.at, [row, col]); return o.rows + ' ' + o.lines; };
  assert.equal(r(0, 1), 'axb/cde/ axbcde'); assert.equal(r(1, 0), 'abc/xde/ abcxde'); assert.equal(r(1, 1), 'abc/dxe/ abcdxe'); assert.equal(r(1, 2), 'abc/dex/ abcdex');
  const wide = drop('abcdefgh|x', 'x', 6, { row: 1, col: 4 });
  assert.equal(wide.rows + ' ' + wide.lines, 'abcdef/gh..x/ abcdef|gh..x');
  const own = drop('abcdefx', 'x', 6, { row: 1, col: 3 });   // (it was the last row, alone)
  assert.equal(own.base, 'abcdef/'); assert.equal(own.rows + ' ' + own.lines, 'abcdef/...x abcdef|...x');
});
test(room + ' a new line: above the first, between two, inside a wrapped one, below the last', () => {
  const g = (s, id, C, gap, col) => { const o = drop(s, id, C, { gap, col }); assert.deepEqual(o.at, [gap, col]); return o.rows + ' ' + o.lines; };
  assert.equal(g('abx', 'x', 6, 0, 0), 'x/ab x|ab'); assert.equal(g('ab|cx', 'x', 6, 1, 2), 'ab/..x/c ab|..x|c'); assert.equal(g('ab|cx', 'x', 6, 2, 1), 'ab/c/.x ab|c|.x');
  assert.equal(g('abcdefghx', 'x', 6, 1, 0), 'abcdef/x/gh abcdef|x|gh'); assert.equal(g('abcdefghijklmnx', 'x', 6, 1, 0), 'abcdef/x/ghijkl/mn abcdef|x|ghijklmn');
  assert.equal(g('ab.cdefgx', 'x', 3, 1, 0), 'abc/x/def/g ab.c|x|defg');
});
test(room + ' alone in its line: moved along it; one folder alone too', () => {
  assert.equal(drop('ab|x|c', 'x', 6, { row: 1, col: 3 }).lines, 'ab|...x|c');
  assert.equal(drop('x', 'x', 6, { row: 0, col: 4 }).lines, '....x');
  assert.ok(same(put(hold(lines('x'), 'x', 6), { row: 0, col: 0 }).lines, lines('x'), 6));
});
test(room + ' arranged on the phone, a line laid out wide on the PC keeps its columns there', () => {
  assert.equal(drop('a..b...c|x', 'x', 3, { row: 0, col: 1 }).lines, 'ax.b...c');       // (a free one after a)
  assert.equal(drop('ab...cd|x', 'x', 3, { row: 0, col: 1 }).lines, 'axb..cd');          // (none: b gives way there too, up to the gap)
  assert.equal(drop('a..b...c|x', 'x', 3, { gap: 0, col: 2 }).lines, '..x|a..b...c');   // (a line not touched)
  assert.equal(drop('ax..b...c', 'x', 3, { gap: 0, col: 0 }).lines, 'x|a...b...c');
  assert.equal(drop('a.....b|x', 'x', 4, { row: 0, col: 1 }).lines, 'ax....b');
});
test(room + ' poured: another sequence into the same cells; none for a plain order; one more than the cells is loose', () => {
  const { ids, cells } = record(lines('a|b.c'));
  assert.equal(text(arranged(['c', 'a', 'b'], pour(ids, cells, ['c', 'a', 'b']), 6)), 'c|a.b');
  assert.equal(pour(ids, undefined, ['c', 'a', 'b']), undefined); assert.equal(pour(ids, {}, ['c']), undefined);
  assert.deepEqual(pour(['a', 'b', 'c', 'n'], cells, ['n', 'c', 'b', 'a']), { n: [0, 0], c: [1, 0], b: [1, 2] });
});

/* ---------- all of it together ---------- */
let seed = 7 + room.length * 31 + room.charCodeAt(4); const rnd = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646, int = (n) => Math.floor(rnd() * n);
const some = () => {   // a level: up to 6 lines of up to 14, with gaps; a few folders without a cell
  let n = 0; const id = () => 'f' + n++;
  const ls = Array.from({ length: 1 + int(6) }, () => { let c = int(3) ? 0 : int(4); return Array.from({ length: 1 + int(int(3) ? 5 : 14) }, () => { const k = c; c += 1 + (int(4) ? 0 : int(4)); return [id(), k]; }); });
  const { ids, cells } = record(ls);
  return { ids: [...ids, ...Array.from({ length: int(3) ? 0 : int(9) }, id)], cells };
};
const rising = (ls) => ls.every((l) => l.length && l.every(([, k], i) => k >= 0 && (!i || k > l[i - 1][1])));
const names = (ls) => ls.flat().map(([id]) => id).sort().join();
test(room + ' any arrangement, any width, any drop', () => {
  let gaps = 0, wraps = 0;
  for (let t = 0; t < 5000; t++) {
    const { ids, cells } = some(), C = 1 + int(9), was = arranged(ids, cells, C), id = ids[int(ids.length)], base = hold(was, id, C), R = base.rows.length;
    const say = () => JSON.stringify({ ids, cells, C, id, to }), rows = seen(was, C);
    let to = null;
    assert.ok(rising(was), say()); assert.equal(names(was), ids.slice().sort().join()); assert.equal(R, rows.length, say());   // (no row goes while it is held)
    assert.ok(rows.every((r) => r.length && r.length <= C && r.at(-1)[1] < C) && rising(rows), say());
    assert.deepEqual(seen(kept(was, C), C), rows, say());
    // brought back to where it was: no change
    const r0 = rows.findIndex((r) => r.some(([d]) => d === id)), c0 = rows[r0].find(([d]) => d === id)[1];
    to = aim(base, c0 + .5, r0); const home = put(base, to);
    assert.ok(same(home.lines, was, C), say()); assert.deepEqual(home.at, [r0, c0]); assert.deepEqual(home.rows.filter((r) => r.length), rows, say());
    // let go anywhere
    to = aim(base, rnd() * (C + 2) - 1, rnd() * (R + 2) - 1.5);
    const free = to.row !== undefined && !base.rows[to.row].row.some(([, k]) => k === to.col), out = put(base, to), fin = seen(kept(out.lines, C), C);
    assert.ok(rising(out.lines), say()); assert.equal(names(out.lines), names(was), say());
    assert.deepEqual(out.at, [to.gap ?? to.row, to.col], say());                                    // (in the very cell the pointer is over)
    assert.deepEqual(out.rows[out.at[0]].find(([d]) => d === id), [id, to.col], say());
    assert.deepEqual(fin, out.rows.filter((r) => r.length), say());                                 // (what is seen is what is kept)
    if (to.gap !== undefined) { gaps++; assert.deepEqual(out.rows.filter((_, i) => i !== to.gap), base.rows.map((r) => r.row), say()); }   // (a new line moves nobody along a row)
    else if (free && out.rows.length === R) assert.deepEqual(out.rows.map((r) => r.filter(([d]) => d !== id)), base.rows.map((r) => r.row), say());   // (a free cell: nobody else moves)
    else wraps++;
    // the lines neither left nor entered keep their stored columns
    const from = was.findIndex((l) => l.some(([d]) => d === id)), into = to.gap === undefined ? base.rows[to.row].line : base.rows[to.gap] && to.gap && base.rows[to.gap - 1].line === base.rows[to.gap].line ? base.rows[to.gap].line : -1;
    was.forEach((l, i) => { if (i !== from && i !== into) assert.ok(out.lines.some((x) => JSON.stringify(x) === JSON.stringify(l)), say()); });
  }
  assert.ok(gaps > 500 && wraps > 250);
});
}

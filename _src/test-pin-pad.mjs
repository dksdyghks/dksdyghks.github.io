// The pad of the PIN (app.js wirePad): each digit counts once, however it comes, and its key shows that it was pressed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

const noop = () => {};
const setUp = async (dir) => {
  const timers = [], got = [];
  const app = await loadShelf(new URL(dir, import.meta.url), [], { setTimeout: (f) => timers.push(f), document: { querySelector: () => null, querySelectorAll: () => [] } },
    { expose: ['wirePad'], appEnv: { api: { setSignedOutHandler: noop, setReachHandler: noop, loadToken: () => new Promise(noop) } } });
  const keys = Object.fromEntries([...'0123456789', 'del'].map((d) => {
    const on = new Set(), key = { dataset: { d }, on, classList: { add: (c) => on.add(c), remove: (c) => on.delete(c) } };
    key.closest = () => key; return [d, key];
  }));
  const pad = { querySelector: (q) => keys[/"(.+)"/.exec(q)[1]] }, typed = app.wirePad(pad, (d) => got.push(d));
  return { pad, keys, got, typed, later: () => timers.splice(0).forEach((f) => f()), gap: { closest: () => null } };
};
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  test(dir + ' a tap is one digit, though a click follows it; two thumbs that overlap are two', async () => {
    const { pad, keys, got, gap, later } = await setUp(dir);
    const down = (k, button = 0) => pad.onpointerdown({ target: k, button }), up = (k) => pad.onpointerup({ target: k }), click = (k) => pad.onclick({ target: k });
    down(keys[1]); up(keys[1]); click(keys[1]);
    down(keys[2]); down(keys[3]); up(keys[3]); up(keys[2]);          // the first stays the first; no click comes for overlapping fingers
    down(keys.del); up(keys.del); click(keys.del);
    down(gap); up(gap); click(gap); down(keys[4], 2); up(keys[4]);    // between the keys; the right button
    assert.deepEqual(got, ['1', '2', '3', 'del']);
    down(keys[7]); assert.ok(keys[7].on.has('down')); pad.onpointerout({ target: keys[7] }); up(keys[7]); later(); assert.equal(got.length, 4); assert.ok(!keys[7].on.has('down'));   // held, then slid away
  });
  test(dir + ' a click alone (keyboard, screen reader) and digits typed count too, and every key shows it was pressed', async () => {
    const { pad, keys, got, typed, later } = await setUp(dir);
    pad.onclick({ target: keys[5] }); pad.onclick({ target: keys[5] });
    typed({ key: '6' }); typed({ key: 'Backspace' }); typed({ key: 'F6' }); typed({ key: 'a' });
    assert.deepEqual(got, ['5', '5', '6', 'del']);
    assert.deepEqual(Object.keys(keys).filter((d) => keys[d].on.has('down')), ['5', '6', 'del']);
    later(); assert.ok(Object.values(keys).every((k) => !k.on.size));
  });
}

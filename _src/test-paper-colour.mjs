// 종이색: the light warm paper is what a paper opens in; an off kept from before it became the default is let go once, an off chosen
// after that stays; the stylesheet's pages have the very colour the reader draws with. (PAPER-COLOUR-20261225.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart, READER_PARTS } from './lib-module-harness.mjs';

for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  const at = (f) => new URL(dir + f, import.meta.url);
  test(dir + ' 종이색 is on by default and an old off is let go once', async () => {
    const { migratePrefs, PAPER } = await loadPart(at(''), ['reader.js', ...READER_PARTS], { localStorage: { length: 0 } });
    const old = migratePrefs({ rdV: 2, paper: false, fitText: false, contrast: true });
    assert.deepEqual(old, { rdV: 3, fitText: false, contrast: true });   // (여백 맞춤 turned off since it became the default: stays)
    assert.deepEqual(migratePrefs({ paper: false, fitText: false }), { rdV: 3 });
    assert.equal(migratePrefs({ ...old, paper: false }), null);
    assert.match(readFileSync(at('reader.js'), 'utf8'), /this\.paper = pref\.paper !== false;/);
    const css = readFileSync(at('app.css'), 'utf8');
    for (const rule of ['.rd.paper .pg { background-color: ', '.rd.paper .ec-pg { background: ']) assert.ok(css.includes(rule + PAPER), rule);
  });
}

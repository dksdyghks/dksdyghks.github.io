// 글 크기: every text of the app follows --fs, a paper's own page does not; the choice is this device's
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { plainCss } from './plain-css.mjs';
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
for (const room of ['1502', '0608', '0224']) test(room + ': every plain text size is multiplied once, and nothing else is changed', () => {
  for (const f of ['app.css', 'labnext.css']) {
    const css = read('../' + room + '/' + f);
    assert.equal(plainCss(css), read('site/shelf/' + f));
    assert.doesNotMatch(css, /font-size:\s*[\d.]+px/);
    assert.doesNotMatch(css, /calc\(calc|var\(--fs, 1\)\) \* var\(--fs/);
  }
  const css = read('../' + room + '/app.css');
  assert.match(css, /max\(16px, calc\(16px \* var\(--fs, 1\)\)\)/, 'a box typed into never falls under 16px (iOS zooms it)');
  for (const m of css.matchAll(/max\(([\d.]+)px, calc\(([\d.]+)px/g)) assert.ok(m[1] === m[2] && (+m[1] <= 12 || +m[1] === 16));
  assert.match(css, /calc\(var\(--z\) \* 13\.3px\)/, 'a 한글 page keeps its own scale');
});
test('the setting: four steps, 보통 leaves the page alone until another was chosen, an unknown word is 보통', () => {
  const app = read('site/shelf/app.js'), from = app.indexOf('const SIZE_OPTS'), to = app.indexOf('\n}\n', app.indexOf('function sizeText')) + 3;
  const set = [], S = { prefs: {} };
  const f = Function('S', 'document', app.slice(from, to) + 'return { SIZE_OPTS, textSize, sizeText };')(S, { documentElement: { style: { setProperty: (k, v) => set.push([k, v]) } } });
  assert.deepEqual(f.SIZE_OPTS.map((x) => x[1]), ['작게', '보통', '크게', '아주 크게']);
  f.sizeText(); S.prefs.textSize = 'huge'; assert.equal(f.textSize(), 'm'); f.sizeText(); assert.deepEqual(set, []);
  S.prefs.textSize = 'x'; f.sizeText(); S.prefs.textSize = 'm'; f.sizeText(); assert.deepEqual(set, [['--fs', 1.2], ['--fs', 1]]);
});

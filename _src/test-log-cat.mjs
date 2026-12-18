// 로그의 고양이와 홈페이지 책장의 고양이는 같은 선 그림이다: 그림을 이루는 선(path d)이 하나도 다르지 않은지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const paths = (s) => new Set([...s.matchAll(/\bd="([^"]+)"/g)].map((m) => m[1]));
const sameSet = (a, b, what) => assert.deepEqual([...a].sort(), [...b].sort(), what);

test('the Log\'s cat and the homepage\'s cat are one drawing', () => {
  const build = read('./site/build.py');
  const home = /def _cat\(scarf(?:, g)?\):\n(?:    #[^\n]*\n)*    return \(([\s\S]*?)\)\ndef /.exec(build);
  assert.ok(home, 'the homepage draws its cat in build.py _cat()');
  // the homepage may lay a faint light line along the scarf (a highlight, not part of the drawing); leave it out
  const homeCat = paths(home[1].replace(/<path d="[^"]*" stroke="#FFF4D8"[^>]*\/>/g, ''));
  assert.equal(homeCat.size, 10);
  const js = read('./site/log/log.js');
  const cat = /const CAT = \(cls\) => `([^`]+)`;/.exec(js);
  assert.ok(cat, 'the Log draws its cat in log.js CAT');
  sameSet(paths(cat[1]), homeCat, 'log.js CAT');
  // the cats at the Log's foot (the one always there and the one that comes for an unread note)
  const html = read('./site/log/index.html');
  const foot = /<footer[\s\S]*?<\/footer>/.exec(html)[0];
  const groups = [...foot.matchAll(/<g[^>]*>((?:(?!<g[ >]|<\/g>)[\s\S])*)<\/g>/g)].filter((g) => g[1].includes('M62 60c'));
  assert.ok(groups.length >= 2, 'two cats at the foot');
  for (const g of groups) sameSet(paths(g[1]), homeCat, 'a cat at the Log\'s foot');
});

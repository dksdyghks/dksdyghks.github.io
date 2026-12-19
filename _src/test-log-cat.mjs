// 로그의 고양이는 하나의 선 그림이다: 로그 본문(log.js CAT)과 로그 맨 아래 그림의 고양이가 선(path d) 하나 다르지 않은지 본다.
// (12.19, 소유자) 홈페이지 맨 아래의 고양이와 책장은 지웠다: 홈페이지에는 고양이 그림이 없어야 한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const paths = (s) => new Set([...s.matchAll(/\bd="([^"]+)"/g)].map((m) => m[1]));
const sameSet = (a, b, what) => assert.deepEqual([...a].sort(), [...b].sort(), what);

test('the Log\'s cats are one drawing, and the homepage draws none', () => {
  const js = read('./site/log/log.js');
  const cat = /const CAT = \(cls\) => `([^`]+)`;/.exec(js);
  assert.ok(cat, 'the Log draws its cat in log.js CAT');
  const drawing = paths(cat[1]);
  // (12.19, the owner) the body one closed shape: its two halves met with a sliver between them, which read as a mark
  assert.equal(drawing.size, 9);
  // the cats at the Log's foot (the one always there and the one that comes for an unread note)
  const html = read('./site/log/index.html');
  const foot = /<footer[\s\S]*?<\/footer>/.exec(html)[0];
  const groups = [...foot.matchAll(/<g[^>]*>((?:(?!<g[ >]|<\/g>)[\s\S])*)<\/g>/g)].filter((g) => g[1].includes('M62 60c'));
  assert.ok(groups.length >= 2, 'two cats at the foot');
  for (const g of groups) sameSet(paths(g[1]), drawing, 'a cat at the Log\'s foot');
  // the homepage: no cat function in the build, and no cat's head in either built page
  assert.ok(!/def _cat\(/.test(read('./site/build.py')), 'the homepage draws no cat');
  for (const p of ['../index.html', '../ko/index.html']) assert.ok(!read(p).includes('M62 60c'), `${p} has no cat`);
});

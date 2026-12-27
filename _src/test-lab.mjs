// 연구실 관리 (0128.kr/lab/): the page itself moved to shelf-1502.pages.dev/lab/ (비공개 저장소 shelf-1502). 0128.kr keeps one page
// that sends one on there with whatever followed the address (search and hash), and hands over the mark the homepage's door 28 left
// for it (sessionStorage 'lab:tools') in window.name. The homepage's menu tests that came with this file stay here too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), read = (p) => readFileSync(at(p), 'utf8');
const links = (html) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, a, t]) => [/href="([^"]*)"/.exec(a)[1], t.replace(/<[^>]+>/g, '')]);

test('lab/ is what its source makes (else: python3 -B _src/site/make_lab.py)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lab-'));
  try {
    execFileSync('python3', ['-B', '-c', 'import sys, pathlib; sys.path.insert(0, sys.argv[1]); import make_lab; make_lab.build(pathlib.Path(sys.argv[2]))', at('_src/site'), dir]);
    assert.equal(read('lab/index.html'), readFileSync(join(dir, 'lab', 'index.html'), 'utf8'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('lab/ only sends one on to shelf-1502.pages.dev/lab/, with the search and the hash; the door 28 mark goes in window.name; the fallback link goes there too', () => {
  const html = read('lab/index.html');
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /location\.replace\('https:\/\/shelf-1502\.pages\.dev\/lab\/' \+ location\.search \+ location\.hash\)/);
  assert.match(html, /sessionStorage\.getItem\('lab:tools'\) === '1'\) window\.name = 'lab:tools'/);
  assert.match(html, /<a id="go" href="https:\/\/shelf-1502\.pages\.dev\/lab\/">/);
  assert.match(html, /getElementById\('go'\)\.href = 'https:\/\/shelf-1502\.pages\.dev\/lab\/' \+ location\.search \+ location\.hash/);
  assert.doesNotMatch(html, /own\.js|own\.css|lab\.css/);   // (the app of lab/ is not here any more)
  assert.doesNotMatch(read('sitemap.xml'), /\/lab\//);
});

for (const page of ['index.html', 'ko/index.html']) test(page + ': LOG alone leads away, in the Korean menu only; nothing leads to /lab/', () => {
  const [ko, en] = [/<nav class="links" aria-label="목차">.*?<\/nav>/s, /<nav class="links" aria-label="Contents">.*?<\/nav>/s].map((re) => links(re.exec(read(page))[0]));
  assert.deepEqual(ko.filter(([href]) => !href.startsWith('#')), [['/log/', 'LOG']]); assert.ok(!links(read(page)).some(([href]) => href.startsWith('/lab')));
  assert.ok(en.every(([href]) => href.startsWith('#')));
});

// A phone's menu row, by its measures at 384px (left, width): where it comes to rest as each section is read
const ROW = [['학력', 0, 48], ['경력', 50, 48], ['연구논문', 100, 72], ['연구과제', 174, 72], ['발표·토론', 248, 74], ['수상', 324, 48], ['LOG', 375, 53, 1]];
for (const file of ['_src/site/script.js', 'index.html', 'ko/index.html']) test(file + ': with the last section LOG stands whole on a phone; every other section keeps the middle', () => {
  const src = read(file), mark = /function mark\(v\) \{[\s\S]*?\n *ends\(links\);\n *\}/.exec(src)[0];
  const rest = (row, on) => {
    const as = row.map(([, offsetLeft, offsetWidth, away]) => ({ offsetLeft, offsetWidth, classList: { contains: (c) => c === 'nav-ext' && !!away } }));
    as.forEach((a, i) => { a.nextElementSibling = as[i + 1] || null; });
    const [, left, width] = row.at(-1), links = { clientWidth: 243, scrollWidth: left + width - 1, scrollLeft: 0, scrollTo(o) { this.scrollLeft = o.left; } };
    links.querySelector = (s) => (s === '.ind' ? { style: {} } : as[row.findIndex(([w]) => w === on)]);
    Function('seen', 'ends', 'matchMedia', 'getComputedStyle', mark + '\nreturn mark;')(() => true, () => {}, () => ({ matches: false }), () => ({ paddingLeft: '12px' }))({ querySelector: () => links });
    return [links.scrollLeft, links.scrollWidth - links.clientWidth];
  };
  assert.deepEqual(rest(ROW, '수상'), [184, 184]);
  for (const [word, x] of [['학력', 0], ['연구논문', 14.5], ['연구과제', 88.5], ['발표·토론', 163.5]]) assert.equal(rest(ROW, word)[0], x);
  assert.deepEqual(rest(ROW.slice(0, 6), '연구논문')[0], 14.5);   // (a menu without it, as the English one)
});

const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (...hex) => { const [a, b] = hex.map((h) => lum([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))).sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };

test('LOG is legible on the menu bar once it has shrunk (its grey: about #E7E7E6), in all three places', () => {
  for (const file of ['_src/site/style.css', 'index.html', 'ko/index.html']) {
    const gold = /\.links a\.nav-ext, \.stk \.nav:not\(\.sm\) \.links a\.nav-ext \{ color: (#[0-9A-F]{6}); \}/.exec(read(file))[1];
    assert.ok(contrast(gold, '#E7E7E6') >= 4.5, file);
  }
});

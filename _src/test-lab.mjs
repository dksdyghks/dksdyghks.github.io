// 연구실 (0128.kr/lab/): the page of all rooms is made from _src/rooms.json, and the Korean menu leads to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), read = (p) => readFileSync(at(p), 'utf8');
const links = (html) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, a, t]) => [/href="([^"]*)"/.exec(a)[1], t.replace(/<[^>]+>/g, '')]);

test('lab/ is what its source and rooms.json make (else: python3 -B _src/site/make_lab.py)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lab-'));
  try {
    execFileSync('python3', ['-B', '-c', 'import sys, pathlib; sys.path.insert(0, sys.argv[1]); import make_lab; make_lab.build(pathlib.Path(sys.argv[2]))', at('_src/site'), dir]);
    assert.equal(read('lab/index.html'), readFileSync(join(dir, 'lab/index.html'), 'utf8'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the page has one line for each room of rooms.json, in its order, and each leads to a room that is there', () => {
  const { rooms } = JSON.parse(read('_src/rooms.json')), html = read('lab/index.html');
  const lines = links(html.slice(html.indexOf('<ol>'), html.indexOf('</ol>')));
  assert.deepEqual(lines, rooms.map((r) => ['/' + r.dir + '/', Number(r.room) + '호']));
  for (const [href] of lines) assert.ok(existsSync(at(href + 'index.html')), href);
});

// (a room put on a home screen has its own folder, worker and manifest: this page has none that could reach them)
test('the page asks for nothing but itself and its icon, installs nothing, and stays out of the search engines', () => {
  const html = read('lab/index.html');
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /<script|rel="(?:stylesheet|manifest)"|\bsrc=|url\((?!["']?data:)/);
  assert.doesNotMatch(read('sitemap.xml'), /\/lab\//);
});

for (const page of ['index.html', 'ko/index.html']) test(page + ': 연구실 stands at the left of LOG in the Korean menu only', () => {
  const [ko, en] = [/<nav class="links" aria-label="목차">.*?<\/nav>/s, /<nav class="links" aria-label="Contents">.*?<\/nav>/s].map((re) => links(re.exec(read(page))[0]));
  assert.deepEqual(ko.slice(-2), [['/lab/', '연구실'], ['/log/', 'LOG']]);
  assert.ok(en.every(([href]) => href.startsWith('#')));
});

// A phone's menu row, by its measures at 384px (left, width): where it comes to rest as each section is read
const ROW = [['학력', 0, 48], ['경력', 50, 48], ['연구논문', 100, 72], ['연구과제', 174, 72], ['발표·토론', 248, 74], ['수상', 324, 48], ['연구실', 375, 60, 1], ['LOG', 437, 53, 1]];
for (const file of ['_src/site/script.js', 'index.html', 'ko/index.html']) test(file + ': with the last section 연구실 and LOG stand whole on a phone; every other section keeps the middle', () => {
  const src = read(file), mark = /function mark\(v\) \{[\s\S]*?\n *ends\(links\);\n *\}/.exec(src)[0];
  const rest = (row, on) => {
    const as = row.map(([, offsetLeft, offsetWidth, away]) => ({ offsetLeft, offsetWidth, classList: { contains: (c) => c === 'nav-ext' && !!away } }));
    as.forEach((a, i) => { a.nextElementSibling = as[i + 1] || null; });
    const [, left, width] = row.at(-1), links = { clientWidth: 243, scrollWidth: left + width - 1, scrollLeft: 0, scrollTo(o) { this.scrollLeft = o.left; } };
    links.querySelector = (s) => (s === '.ind' ? { style: {} } : as[row.findIndex(([w]) => w === on)]);
    Function('seen', 'ends', 'matchMedia', mark + '\nreturn mark;')(() => true, () => {}, () => ({ matches: false }))({ querySelector: () => links });
    return [links.scrollLeft, links.scrollWidth - links.clientWidth];
  };
  assert.deepEqual(rest(ROW, '수상'), [246, 246]);
  for (const [word, x] of [['학력', 0], ['연구논문', 14.5], ['연구과제', 88.5], ['발표·토론', 163.5]]) assert.equal(rest(ROW, word)[0], x);
  assert.deepEqual(rest(ROW.slice(0, 6), '연구논문')[0], 14.5);   // (a menu without the two, as the English one)
});

const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (...hex) => { const [a, b] = hex.map((h) => lum([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))).sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };

test('연구실 and LOG are legible on the menu bar once it has shrunk (its grey: about #E7E7E6), in all three places', () => {
  for (const file of ['_src/site/style.css', 'index.html', 'ko/index.html']) {
    const gold = /\.links a\.nav-ext, \.stk \.nav:not\(\.sm\) \.links a\.nav-ext \{ color: (#[0-9A-F]{6}); \}/.exec(read(file))[1];
    assert.ok(contrast(gold, '#E7E7E6') >= 4.5, file);
  }
});

test('lab/: the way back can be called by what is seen, the ring is seen, and a focused room does not stop under the bar', () => {
  const [, name, seen] = /<a class="home" href="\/ko\/" aria-label="([^"]*)">(.*?)<\/a>/.exec(read('lab/index.html')), css = read('_src/site/lab/lab.css');
  for (const word of seen.replace(/<[^>]+>/g, ' ').match(/[0-9가-힣]+/g)) assert.ok(name.includes(word), word);
  assert.ok(contrast(/:focus-visible \{ outline: 2px solid (#[0-9A-F]{6})/.exec(css)[1], '#FAF8F4') >= 3);
  assert.match(css, /html \{[^}]*scroll-padding-top: calc\(92px/);
});

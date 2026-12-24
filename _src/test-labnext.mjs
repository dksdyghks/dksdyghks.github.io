// the door (labnext.js) to 그때 조문, 인용 관계 지도, 내 원고 창 and 참고문헌 내보내기: the hooks the app carries are few and marked
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { appText } from './lib-app-source.mjs';
import { loadPart } from './lib-module-harness.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const dirs = ['site/shelf', '../1502', '../0608'].map((d) => path.join(here, d)).filter((d) => fs.existsSync(path.join(d, 'labnext.js')));
for (const dir of dirs) {
  const name = path.relative(here, dir);
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  test(`${name}: the app's hooks are few, marked, and every new module is saved for use without a connection`, () => {
    const app = appText(path.join(dir, 'app.js')), release = fs.existsSync(path.join(dir, 'release.json')) ? JSON.parse(read('release.json')).files : null;
    assert.equal((app.match(/LABNEXT-HOOK/g) || []).length, 5);
    assert.deepEqual([...app.matchAll(/LABNEXT-HOOK (\d)\/4/g)].map((m) => m[1]).sort().join(''), '01234');
    assert.equal((app.match(/import\('\.\/labnext\.js(?:\?v=[a-f0-9]{10})?'\)/g) || []).length, 1, 'one door');
    assert.equal((read('index.html').match(/labnext\.css\?v=/g) || []).length, 1);
    const mine = ['labnext.js', 'lawtime.js', 'citemap.js', 'refs.js', 'refexport.js', 'docmodel.js', 'docxkit.js', 'hwpxkit.js', 'draftmodel.js', 'sidedraft.js'];
    // 한글 first: the owner writes in 한글, so .hwpx leads both export lists and Word comes last
    const order = (src, attr) => [...src.matchAll(new RegExp(attr + '="(\\w+)"', 'g'))].map((m) => m[1]).filter((k) => ['hwpx', 'txt', 'copy', 'ris', 'bib', 'docx'].includes(k));
    assert.deepEqual(order(read('sidedraft.js'), 'data-out'), ['hwpx', 'txt', 'ris', 'bib', 'docx']);
    assert.deepEqual(order(read('labnext.js'), 'data-rx'), ['hwpx', 'copy', 'ris', 'bib', 'docx']);
    assert.ok(!/HWPX_EXPORT|hwpxOn/.test(read('docmodel.js') + read('sidedraft.js') + read('labnext.js')), 'no switch hides 한글');
    for (const f of mine) {
      if (release) assert.ok(Object.keys(release).some((k) => k.startsWith(f + '?v=')), f + ' in release.json');
      const src = read(f);
      assert.ok(!/manuscript/i.test(src), f + ' passes the sync guard');
      assert.ok(!/\bAI\b|인공지능/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), f + ' carries no AI label');
      assert.ok(!/import\(\s*[^'")\s]/.test(src), f + ': every dynamic import is a literal the build can stamp');
      for (const [, dep] of src.matchAll(/(?:from|import\()\s*'\.\/([\w-]+\.js)(?:\?v=[a-f0-9]{10})?'/g)) assert.ok(fs.existsSync(path.join(dir, dep)), `${f} imports ${dep}`);
    }
    assert.ok(!/manuscript/i.test(read('labnext.css')));
  });

  test(`${name}: a page read anew gives the writing pane back with its paper; put away, it stays away; 원고 without a paper gives way to one and is there again after it`, async () => {
    const kept = new Map(), sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
    const tick = () => new Promise((ok) => setTimeout(ok, 5));
    let lab, panes, reading, classes, late = false;   // (reading: the page's class changed; late: the reader ends while the pane is being opened)
    const anew = async () => {
      panes = []; classes = new Set(['reading']); reading = () => {};
      lab = await loadPart(pathToFileURL(dir), 'labnext.js', { sessionStorage, MutationObserver: class { constructor(f) { reading = f; } observe() {} disconnect() {} },
        document: { body: { classList: { contains: (c) => classes.has(c) } }, createElement: () => ({ setAttribute() {}, append() {} }) },
        './sidedraft.js': { open: async (o) => { if (late) return null; const p = { id: o.fileId, reveal(...x) { p.at = x; }, close() { panes.splice(panes.indexOf(p), 1); o.onClose(); } }; panes.push(p); return p; } } });
    };
    const read = async (id) => { const rd = { o: {}, tab: 'memos', root: { querySelector: () => ({ querySelector: () => null, append: (b) => { rd.open = b; } }) } }; lab.reader({ room: 'r' }, rd, { id }); await tick(); return rd; };
    const press = async (rd) => { rd.open.onclick({ stopPropagation() {} }); await tick(); };
    const beside = () => panes.map((p) => p.id).join();

    await anew(); await press(await read('a')); assert.equal(beside(), 'a');
    await anew(); await read('a'); assert.equal(beside(), 'a', 'given back');
    panes[0].close(); await anew(); await read('a'); assert.equal(beside(), '', 'put away by ✕');
    // (another tab: the pane goes with it)
    let rd = await read('a'); await press(rd); rd.dead = true; panes[0].close(); await read('b'); assert.equal(beside(), 'b');
    await anew(); await read('a'); assert.equal(beside(), ''); await read('b'); assert.equal(beside(), '', 'another paper first: forgotten');
    rd = await read('a'); await press(rd); rd.dead = true; panes[0].close(); classes.clear(); reading(); await anew(); await read('a'); assert.equal(beside(), '', 'the paper was closed with it');
    // (or left before the pane was there, on a slow line)
    await press(await read('a')); await anew(); late = true; await read('a'); classes.clear(); reading(); late = false; await anew(); await read('a'); assert.equal(beside(), '', 'the paper was left before it came');

    // 원고 from the menu: without a paper; a paper opened takes the pane beside it (on a phone it is put away), and the stand is back after it
    let narrow = false; const seen = [];
    const env = { room: 'r', narrow: () => narrow, keyboardRoom: () => () => {}, draftStands: (host, close) => seen.push(!!close), toast: (x) => seen.push(x) };
    const left = async () => { rd.dead = true; panes[0]?.close(); classes.clear(); reading(); classes.add('reading'); await tick(); };
    const paper = async (id) => { rd = { o: {}, tab: 'memos', root: { querySelector: () => ({ querySelector: () => null, append() {} }) } }; lab.reader(env, rd, { id }); await tick(); };
    await anew(); await lab.writing(env); assert.deepEqual([panes.length, beside(), seen], [1, '', [true]]);
    await paper('a'); assert.equal(beside(), 'a', 'beside the paper'); await left(); assert.deepEqual([panes.length, beside()], [1, ''], 'without it again');
    await lab.writing(env); assert.equal(panes.length, 0, 'pressed again: away');
    narrow = true; await lab.writing(env); await paper('a'); assert.equal(panes.length, 0, 'a phone shows the paper alone'); await left(); assert.equal(panes.length, 1, 'and the writing after it');
    await lab.writing(env, { id: 'd', link: 'k' }); assert.deepEqual(panes[0].at, ['d', 'k'], 'at the footnote asked for'); assert.ok(!seen.some((x) => typeof x === 'string'));
  });
}

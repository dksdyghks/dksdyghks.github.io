// 시작하기 (startlist.js) and the door (labnext.js): the list is read from real state, and the hooks the app carries are few and marked
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { appText } from './lib-app-source.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const dirs = ['site/shelf', '../1502', '../0608'].map((d) => path.join(here, d)).filter((d) => fs.existsSync(path.join(d, 'startlist.js')));
for (const dir of dirs) {
  const name = path.relative(here, dir);
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  test(`${name}: 시작하기 follows what is really there`, async () => {
    const m = await import(pathToFileURL(path.join(dir, 'startlist.js')).href);
    const none = m.steps({});
    assert.deepEqual(none.map((s) => s.done), [false, false, false, false, false]);
    assert.equal(m.progress(none).next, 'upload');
    assert.equal(none[1].act, '', 'nothing to open on an empty shelf');
    assert.equal(none[4].act, '', 'nothing to export from an empty 근거함');
    const some = m.steps({ files: 3, marked: 0, evidence: 2, notes: 0, exported: false });
    assert.deepEqual(m.progress(some), { done: 2, total: 5, next: 'mark' });
    assert.equal(some[4].act, 'refs');
    const html = m.html(some);
    assert.match(html, /2 \/ 5/); assert.match(html, /aria-valuenow="2"/); assert.match(html, /3편/); assert.match(html, /data-st="hide"/);
    assert.equal(m.html(m.steps({ files: 1, marked: 1, evidence: 1, notes: 1, exported: true })), '', 'all done: gone');
    assert.deepEqual(m.steps({ files: NaN, marked: -1 }).map((s) => s.done), [false, false, false, false, false]);

    // facts: only this room's records, only files still on the shelf
    const D = await import(pathToFileURL(path.join(dir, 'draftmodel.js')).href);
    let d = D.create('글'); d.blocks[1] = D.addLink(D.setText(d.blocks[1], '본문.'), { cite: '헌재 2021. 2. 25. 2018헌바357' });
    const kv = new Map([[D.keyOf('1502', d.id), d], [D.keyOf('0608', 'x'), { ...d, id: 'x' }], [D.keyOf('1502', 'bad'), { v: 9 }]]);
    const store = {
      entries: async (s) => (s === 'marks' ? [['a', { marks: [{ id: 1 }] }], ['b', { marks: [{ id: 2, del: true }] }], ['gone', { marks: [{ id: 3 }] }]] : [...kv.entries()]),
      readingMemoRecords: async () => [{ fileId: 'a', notes: [{}] }, { fileId: 'c', notes: [{}] }],
      evidenceRows: async () => ['k1', 'k2'], get: async (st, k) => kv.get(k), keys: async () => [...kv.keys(), 'case:2018헌바357'],
    };
    globalThis.localStorage = { getItem: () => null };
    const f = await m.facts({ store, room: '1502', files: () => [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
    delete globalThis.localStorage;
    assert.deepEqual(f, { files: 3, marked: 2, evidence: 2, notes: 1, exported: false });
    // no draft on this device (the first visit): no draft is read, and the draft model is not loaded for it
    let reads = 0;
    const bare = { ...store, keys: async () => ['case:2018헌바357'], get: async () => { reads++; } };
    globalThis.localStorage = { getItem: () => null };
    const g = await m.facts({ store: bare, room: '1502', files: () => [] });
    delete globalThis.localStorage;
    assert.equal(g.notes, 0); assert.equal(reads, 0);
    assert.match(read('startlist.js'), /if \(drafts\.length\) \{\s*const \{ prefix, check, count \} = await import\('\.\/draftmodel\.js/);
  });
  test(`${name}: the app's hooks are few, marked, and every new module is saved for use without a connection`, () => {
    const app = appText(path.join(dir, 'app.js')), release = fs.existsSync(path.join(dir, 'release.json')) ? JSON.parse(read('release.json')).files : null;
    assert.equal((app.match(/LABNEXT-HOOK/g) || []).length, 8);
    assert.deepEqual([...app.matchAll(/LABNEXT-HOOK (\d)\/7/g)].map((m) => m[1]).sort().join(''), '01234567');
    assert.equal((app.match(/import\('\.\/labnext\.js(?:\?v=[a-f0-9]{10})?'\)/g) || []).length, 1, 'one door');
    // nothing of labnext is asked for on the way in: 시작하기 waits for the drawn shelf, and not at all once put away
    assert.match(app, /function labStart\(c\) \{\s*try \{ if \(localStorage\.getItem\('lab-start-hidden:' \+ ROOM\) === '1'\) return;/);
    assert.equal((read('evidence.js').match(/LABNEXT-HOOK/g) || []).length, 1);
    assert.equal((read('index.html').match(/labnext\.css\?v=/g) || []).length, 1);
    const mine = ['labnext.js', 'lawtime.js', 'citemap.js', 'refs.js', 'refexport.js', 'docmodel.js', 'docxkit.js', 'hwpxkit.js', 'draftmodel.js', 'sidedraft.js', 'startlist.js'];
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
}

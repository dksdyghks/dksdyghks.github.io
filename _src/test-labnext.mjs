// the door (labnext.js) to 그때 조문, 인용 관계 지도, 내 원고 창 and 참고문헌 내보내기: the hooks the app carries are few and marked
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appText } from './lib-app-source.mjs';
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
    assert.equal((read('evidence.js').match(/LABNEXT-HOOK/g) || []).length, 1);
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
}

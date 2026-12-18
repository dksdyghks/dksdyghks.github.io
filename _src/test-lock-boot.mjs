// 잠금 화면은 필요한 것만: app.js 가 처음부터 불러오는 모듈은 셋뿐이고, 나머지는 비밀번호를 넣는 동안 받아 책장 전에 들인다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const DEFERRED = ['pdfkit', 'A', 'Reader', 'gradeSVG', 'penDraw', 'readOrder', 'isMark', 'migratePrefs', 'naming', 'cases', 'laws', 'papers',
  'research', 'biblio', 'bills', 'kci', 'moleg', 'rules', 'precq', 'kciq', 'pfind', 'ccnews', 'verify', 'bulk', 'write'];
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const app = readFileSync(new URL(dir + '/app.js', import.meta.url), 'utf8');
  test(dir + ' the lock screen needs only notebook-sync, api and store', () => {
    const statics = [...app.matchAll(/^import .* from '\.\/([\w-]+)\.js(?:\?v=\w+)?';$/gm)].map((m) => m[1]);
    assert.deepEqual(statics, ['notebook-sync', 'api', 'store']);
    // what runs before the shelf (start, first PIN, sign-in, lock) uses none of the modules that come later
    const gate = app.slice(app.indexOf('/* ================= start ================= */'), app.indexOf('/* ================= library ================= */'));
    assert.ok(gate.length > 5000);
    const used = DEFERRED.filter((n) => new RegExp('(?<![\\w.$\'"])' + n + '(?:\\.|\\()').test(gate));
    assert.deepEqual(used, []);
    // the shelf waits for them, and the PIN pad starts fetching them at the first digit
    assert.match(app, /async function startLibrary\(\) \{\n  document\.onkeydown = null;\n  await loadRest\(\);\n  \{ const up = migratePrefs\(S\.prefs\);/);
    assert.equal(gate.split('loadRest().catch(() => {});').length - 1, 3);
    // top-level code never reads them while the module is evaluated
    for (const line of app.split('\n').map((l) => l.replace(/\s\/\/ .*$/, '')).filter((l) => /^(?:const|let|var) /.test(l) && !/=>|function/.test(l))) {
      assert.ok(!DEFERRED.some((n) => new RegExp('[=(,\\s]' + n + '\\.').test(line)), line.slice(0, 80));
    }
  });
  test(dir + ' 다듬기 (write.js) is fetched only while it is turned on, and its drafts are left as they are', () => {
    assert.match(app, /^const WRITE_ON = false;$/m);
    assert.match(app, /WRITE_ON \? import\('\.\/write\.js(?:\?v=\w+)?'\) : null,/);
    assert.equal(app.match(/import\('\.\/write\.js/g).length, 1);
    assert.doesNotMatch(app.slice(app.indexOf('function loadRest()'), app.indexOf('/* ================= start')), /write:draft|shelf:write/);
  });
}

// 오류 기록: 이 기기에서 빠져나간 오류(페이지 오류, 처리되지 않은 약속)를 최근 50건까지 이 브라우저에만 남기고 보내지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadShelf, browserDefaults } from './lib-module-harness.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const read = (n) => readFileSync(new URL(dir + '/' + n, import.meta.url), 'utf8');
  // (for the check that nothing is sent: the error log's code in app.js, and its view in 설정 (app-settings.js))
  const app = read('app.js'), settingsJs = read('app-settings.js');
  const a = app.indexOf("const ERR_KEY = 'shelf:errs'"), b = app.indexOf('\n', app.indexOf("window.addEventListener('unhandledrejection'", a));
  const code = app.slice(a, b);
  const view = settingsJs.slice(settingsJs.indexOf('const errWhen ='), settingsJs.indexOf('async function settings() {'));
  // the error log as shipped: app.js keeps it (its window listeners, errList), 설정 shows it (app-settings.js)
  async function setup() {
    const data = new Map(), on = {};
    const localStorage = { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
    const window = { addEventListener: (t, f) => { if (t === 'error' || t === 'unhandledrejection') on[t] = f; } };
    const document = browserDefaults().document; document.documentElement.dataset.v = 'v1';
    const api = await loadShelf(new URL(dir, import.meta.url), 'app-settings.js', { localStorage, window, document, location: { origin: 'https://0128.kr' }, esc: (s) => String(s) },
      { expose: ['errHtml', 'errText'] });
    return { errList: api.errList, errHtml: api.errHtml, errText: api.errText, on, data };
  }
  test(dir + ' keeps the last 50 errors on this device, said once with a count when repeated', async () => {
    const { on, errList, errHtml, errText, data } = await setup();
    assert.equal(errHtml(), '', 'no error: no section');
    on.error({ error: new TypeError('a is undefined'), filename: 'https://0128.kr/1502/app.js?v=abc', lineno: 12, colno: 3 });
    on.error({ error: new TypeError('a is undefined'), filename: 'https://0128.kr/1502/app.js?v=abc', lineno: 12, colno: 3 });
    on.unhandledrejection({ reason: new Error('late') });
    on.error({ message: 'ResizeObserver loop completed with undelivered notifications.' });
    on.error({ error: new Error('x'), filename: 'chrome-extension://abc/content.js', lineno: 1 });
    const l = errList();
    assert.equal(l.length, 2);
    assert.deepEqual([l[0].k, l[0].m, l[0].at, l[0].n, l[0].v], ['오류', 'a is undefined', 'app.js:12:3', 2, 'v1']);
    assert.equal(l[1].k, '처리되지 않은 약속');
    assert.match(errHtml(), /^<section class="errs"><h3>오류 기록 [\s\S]*late[\s\S]*a is undefined[\s\S]*err-copy/);
    assert.match(errText(), /오류 ×2 · app\.js:12:3 · v1\na is undefined/);
    assert.ok(errText().indexOf('late') < errText().indexOf('a is undefined'), 'newest first');
    for (let i = 0; i < 80; i++) on.unhandledrejection({ reason: 'r' + i });
    assert.equal(errList().length, 50);
    assert.equal(errList().at(-1).m, 'r79');
    assert.deepEqual([...data.keys()], ['shelf:errs']);
  });
  test(dir + ' the error log sends nothing and goes with the rest at sign-out', async () => {
    assert.doesNotMatch(code + view, /fetch|sendBeacon|XMLHttpRequest|api\./);
    const { localKeys } = await import(new URL(dir + '/store.js', import.meta.url));
    const st = { k: ['shelf:errs', 'other'], get length() { return this.k.length; }, key(i) { return this.k[i]; } };
    assert.deepEqual(localKeys(st), ['shelf:errs']);
  });
}

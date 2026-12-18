// 오류 기록: 이 기기에서 빠져나간 오류(페이지 오류, 처리되지 않은 약속)를 최근 50건까지 이 브라우저에만 남기고 보내지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const app = appText(new URL(dir + '/app.js', import.meta.url));
  const a = app.indexOf("const ERR_KEY = 'shelf:errs'"), b = app.indexOf('\n', app.indexOf("window.addEventListener('unhandledrejection'", a));
  const code = app.slice(a, b);
  const view = app.slice(app.indexOf('const errWhen ='), app.indexOf('async function settings() {'));
  function setup() {
    const data = new Map(), on = {};
    const localStorage = { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
    const window = { addEventListener: (t, f) => { on[t] = f; } };
    const f = Function('localStorage', 'window', 'location', 'VERSION', 'esc', code + '\n' + view + ';return {errList,errHtml,errText}');
    const api = f(localStorage, window, { origin: 'https://0128.kr' }, 'v1', (s) => String(s));
    return { ...api, on, data };
  }
  test(dir + ' keeps the last 50 errors on this device, said once with a count when repeated', () => {
    const { on, errList, errHtml, errText, data } = setup();
    assert.match(errHtml(), /최근 오류 없음/);
    on.error({ error: new TypeError('a is undefined'), filename: 'https://0128.kr/1502/app.js?v=abc', lineno: 12, colno: 3 });
    on.error({ error: new TypeError('a is undefined'), filename: 'https://0128.kr/1502/app.js?v=abc', lineno: 12, colno: 3 });
    on.unhandledrejection({ reason: new Error('late') });
    on.error({ message: 'ResizeObserver loop completed with undelivered notifications.' });
    on.error({ error: new Error('x'), filename: 'chrome-extension://abc/content.js', lineno: 1 });
    const l = errList();
    assert.equal(l.length, 2);
    assert.deepEqual([l[0].k, l[0].m, l[0].at, l[0].n, l[0].v], ['오류', 'a is undefined', 'app.js:12:3', 2, 'v1']);
    assert.equal(l[1].k, '처리되지 않은 약속');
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

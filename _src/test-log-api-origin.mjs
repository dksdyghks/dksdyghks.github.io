// 로그의 API 주소 덮어쓰기(shelf:api)는 우리 Worker 와 로컬 개발 서버(localhost·127.0.0.1)만 허용한다.
// 다른 호스트를 가리키면 무시하고 기본 Worker 주소로 돌아간다 — 출시본(log/)과 원본(site/log/) 모두.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';

const BASE = 'https://bookshelf.yhahn0128.workers.dev';
const cases = [
  [null, BASE],
  ['', BASE],
  [BASE, BASE],
  [BASE + '/', BASE],
  ['http://localhost', 'http://localhost'],
  ['http://localhost:8787/', 'http://localhost:8787'],
  ['http://127.0.0.1:5500', 'http://127.0.0.1:5500'],
  ['https://evil.example', BASE],
  ['https://evil.example/' + BASE, BASE],
  ['https://' + 'bookshelf.yhahn0128.workers.dev' + '.evil.example', BASE],
  ['https://evil@bookshelf.yhahn0128.workers.dev', BASE],
  ['https://bookshelf.yhahn0128.workers.dev:8443', BASE],
  ['http://localhost.evil.example', BASE],
  ['http://evil.example/?u=http://localhost', BASE],
  ['javascript:alert(1)', BASE],
  ['not a url', BASE],
];

for (const path of ['site/log', '../log']) {
  test(path + ' log.js: shelf:api allows only our Worker and local developer servers', () => {
    const js = readFileSync(new URL(path + '/log.js', import.meta.url), 'utf8');
    const head = js.slice(0, js.indexOf('const app ='));
    assert.ok(head.includes('const allowedApi'), 'the whitelist is in this build');
    for (const [value, want] of cases) {
      const API = new Function('localStorage', 'URL', head + '\nreturn API;')(
        { getItem: (k) => (k === 'shelf:api' ? value : null) }, URL);
      assert.equal(API, want + '/api', String(value));
    }
  });

  test(path + ' index.html: the early fetch also ignores a foreign shelf:api host', () => {
    const html = readFileSync(new URL(path + '/index.html', import.meta.url), 'utf8');
    const a = html.indexOf("/* (only our own Worker");
    const b = html.indexOf("a = (ok || '" + BASE + "').replace", a);
    assert.ok(a >= 0 && b > a, 'the early fetch guard is in this page');
    const guard = html.slice(a, b);
    for (const [value, want] of cases) {
      const base = new Function('a', 'URL',
        guard + "\na = (ok || '" + BASE + "').replace(/\\/+$/, ''); return a;")(value, URL);
      assert.equal(base, want, String(value));
    }
    assert.doesNotMatch(html, /a = \(a \|\| 'https:\/\/bookshelf\.yhahn0128\.workers\.dev'\)/,
      'the unvalidated override line is gone');
  });
}

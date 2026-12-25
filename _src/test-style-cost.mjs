// Turning a page puts a few elements into the document. A style rule that has the browser look over the whole page at each of
// them (':has' on the body, or ':last-child' behind ':not(:has(…))') cost 40 ms a time on a phone: it stays out of app.css.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  const read = (f) => fs.readFileSync(new URL(dir + f, import.meta.url), 'utf8');
  test(`${dir} 화면 규칙이 쪽을 넘길 때마다 앱 전체를 다시 계산하게 하지 않는다`, () => {
    const css = read('app.css').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.deepEqual(css.match(/body:has\(> \.hw-host\)[^{]*/g), null);
    assert.deepEqual([...css.matchAll(/[^{},]*:not\(:has\([^{},]*[>+~ ]:last-child[^{},]*/g)].map((m) => m[0].trim()), []);
  });
  test(`${dir} 논문이든 한글 파일이든 읽는 동안에는 그 아래 책장이 키보드와 화면 읽기에서 빠지고, 알림만 남는다`, () => {
    assert.match(read('app.css'), /\nbody\.reading > \.app > :not\(\.toast\) \{ interactivity: inert; \}/);
    for (const f of ['app.css', 'app-reading.js']) assert.ok(!read(f).includes('hw-open'), f);
  });
}

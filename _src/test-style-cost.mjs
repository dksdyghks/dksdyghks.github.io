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
  test(`${dir} 한글 파일 화면의 표시는 열 때 켜지고, 책장으로 돌아오면 읽기 표시와 함께 꺼진다`, () => {
    const js = read('app-reading.js');
    assert.match(js, /classList\.toggle\('hw-open', isDoc\(f\)\)/); assert.match(read('app.css'), /body\.hw-open > \.app > :not\(\.toast\)/);
    const off = js.match(/body\.classList\.remove\([^)]*'reading'[^)]*\)/g); assert.ok(off.length >= 3);
    for (const x of off) assert.match(x, /'hw-open'/);
  });
}

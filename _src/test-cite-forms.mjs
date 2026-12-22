// 인용 복사 (papers.citeOf): the forms Korean law journals print, and no stray punctuation when a field is unknown
import assert from 'node:assert/strict';
import { test } from 'node:test';
for (const dir of ['site/shelf', '../1502', '../0608']) {
  // citeOf as shipped (papers.js), with the journals' own units (naming.js: 공법연구 제…집, 행정법연구 제…호)
  const { citeOf } = await import(new URL(dir + '/papers.js', import.meta.url));
  const R = await import(new URL(dir + '/refs.js', import.meta.url));
  const base = { authors: ['김서연'], title: '허위사실공표죄 :사실과 의견', journal: '헌법학연구', publisher: '한국헌법학회', year: '2025', kind: 'ARTICLE' };
  test(dir + ' 논문 · 단행본 · 학위논문', () => {
    assert.equal(citeOf(base, { volume: '31', issue: '2', pages: '133-160' }).text, '김서연, "허위사실공표죄 - 사실과 의견 -", 『헌법학연구』 제31권 제2호, 한국헌법학회, 2025, 133-160면.');
    assert.equal(citeOf({ ...base, journal: '공법연구' }, { volume: '50', issue: '3' }).text, '김서연, "허위사실공표죄 - 사실과 의견 -", 『공법연구』 제50집 제3호, 한국헌법학회, 2025.');
    assert.deepEqual(citeOf(base, null), { text: '김서연, "허위사실공표죄 - 사실과 의견 -", 『헌법학연구』, 한국헌법학회, 2025.', partial: true });
    assert.equal(citeOf({ ...base, kind: 'BOOK', title: '헌법학', publisher: '법문사' }).text, '김서연, 『헌법학』, 법문사, 2025.');
    assert.equal(citeOf({ ...base, kind: 'THESIS', title: '선거범죄 조사권의 한계', school: '서울대학교', degree: '박사' }).text, '김서연, "선거범죄 조사권의 한계", 서울대학교 박사학위논문, 2025.');
    assert.equal(citeOf({ ...base, authors: ['가', '나', '다', '라'] }, null).text.startsWith('가 외, "'), true);
  });
  test(dir + ' quotation marks inside a title, and unknown fields', () => {
    assert.equal(citeOf({ ...base, title: '"공표"의 의미' }, { volume: '1', issue: '1' }).text, '김서연, "‘공표’의 의미", 『헌법학연구』 제1권 제1호, 한국헌법학회, 2025.');
    assert.equal(citeOf({ ...base, kind: 'BOOK', title: '헌법학', publisher: '', year: '' }).text, '김서연, 『헌법학』.');
    assert.equal(citeOf({ ...base, authors: [], publisher: '', year: '' }, null).text, '"허위사실공표죄 - 사실과 의견 -", 『헌법학연구』.');
    assert.equal(citeOf({ ...base, kind: 'THESIS', school: '', publisher: '', degree: '', year: '' }).text, '김서연, "허위사실공표죄 - 사실과 의견 -", 학위논문.');
  });
  test(dir + ' a subtitle already closed with a dash, spaced or not, gets no second one', () => {
    for (const title of ['운행자개념에 관한 연구 - 대법원판례를 통한 분석-', '漁村의 所有權 紛爭 ― 孟骨島文書를 中心으로―']) assert.ok(citeOf({ ...base, title }, null).text.startsWith(`김서연, "${title}", `));
  });
  test(dir + ' every line it writes is read back by refs.parse and written the same', () => {
    for (const [p, so] of [[base, { volume: '31', issue: '2', pages: '133-160' }], [{ ...base, journal: '행정법연구' }, { volume: '', issue: '68', pages: '1-30' }], [base, null],
      [{ ...base, kind: 'BOOK', title: '헌법학', publisher: '법문사' }, null], [{ ...base, kind: 'THESIS', title: '선거범죄 조사권의 한계', school: '서울대학교', degree: '석사' }, null]]) {
      const line = citeOf(p, so).text, r = R.parse(line);
      assert.notEqual(r.type, 'misc', line);
      assert.equal(R.full(r), line);
    }
  });
}

// 인용 복사 on the shelf (app-paper-info.js): one paper as a footnote, several as a 참고문헌 list, in the words of the app's own
// formatter — and never from a line that is not known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const naming = await import(new URL(dir + '/naming.js', import.meta.url)), refs = await import(new URL(dir + '/refs.js', import.meta.url));
  const said = [], copied = [];
  const S = { info: {}, index: { files: [], folders: [] }, prefs: {} };
  const { citeOf, citeCopy } = await loadShelf(new URL(dir, import.meta.url), 'app-paper-info.js', {
    S, naming, citedY: { old: [2024, 2022] }, isDoc: (f) => !!f.doc, stem: (n) => n.replace(/\.pdf$/, ''), toast: (m) => said.push(m),
    copyText: (t, note) => copied.push([t, note]), citeReady: async () => refs,
  }, { swapDeclared: true });
  const paper = (id, name, p, more = {}) => ({ id, name, paper: p, ...more });
  const full = { journal: '공법연구', issue: '제51집 제3호', society: '한국공법학회', date: '2023-02' };
  const A = paper('a', '홍길동_비례대표제의 헌법적 의의.pdf', full);

  test(dir + ' one paper: a footnote', async () => {
    copied.length = 0;
    await citeCopy([A]);
    assert.deepEqual(copied, [['홍길동, "비례대표제의 헌법적 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2023.', undefined]]);
    await citeCopy([paper('n', '비례대표제의 의의.pdf', full)]);
    assert.equal(copied[1][0], '"비례대표제의 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2023.');
  });
  test(dir + ' several: one list in the order of the names, the ones without a line said and left out', async () => {
    copied.length = 0;
    await citeCopy([A, paper('x', '스캔본.pdf', null), paper('b', '김가상_선거운동의 자유.pdf', { ...full, issue: '제50집 제1호', date: '2021-10' }), A], true);
    assert.deepEqual(copied, [[`[논문]\n김가상, "선거운동의 자유", 『공법연구』 제50집 제1호, 한국공법학회, 2021.\n홍길동, "비례대표제의 헌법적 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2023.`, '참고문헌 2편 · 정보 없는 1편 제외']]);
  });
  test(dir + ' no line, no journal, a line the paper itself refutes, a 한글 document: nothing to cite; no 권호: it says so', async () => {
    assert.equal(citeOf(paper('x', '스캔본.pdf', null)), '');
    assert.equal(citeOf(paper('x', '홍길동_제목.pdf', { date: '2023-02' })), '');
    assert.equal(citeOf(paper('old', '홍길동_제목.pdf', { ...full, date: '2001-02' })), '');
    assert.ok(citeOf(paper('old', '홍길동_제목.pdf', { ...full, date: '2001-02' }, { paperLock: 1 })));
    assert.equal(citeOf({ ...A, doc: true }), '');
    assert.match(refs.full(refs.parse(citeOf(paper('p', '홍길동_제목.pdf', { ...full, issue: '' })))), /권호 확인 필요/);
    copied.length = said.length = 0;
    await citeCopy([paper('x', '스캔본.pdf', null)]);
    assert.deepEqual([copied, said], [[], ['복사하지 못했습니다']]);
  });
}

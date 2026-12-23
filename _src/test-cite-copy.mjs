// 인용 복사 on the shelf (app-paper-info.js): one paper as a footnote, several as a 참고문헌 list, in the words of the app's own
// formatter — and never from a line that is not known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const part = (n) => import(new URL(dir + '/' + n, import.meta.url)), naming = await part('naming.js'), refs = await part('refs.js');
  const said = [], copied = [];
  const S = { info: {}, index: { files: [], folders: [] }, prefs: {} };
  const { citeOf, citeCopy, citeName, nameOf } = await loadShelf(new URL(dir, import.meta.url), ['app-paper-info.js', 'kci-match.js'], {
    S, naming, biblio: await part('biblio.js'), papers: await part('papers.js'), kci: await part('kci.js'), shownName: (f) => f.name.replace(/\.pdf$/, '').replace('_', ', '), citedY: { old: [2024, 2022] }, isDoc: (f) => !!f.doc, stem: (n) => n.replace(/\.pdf$/, ''), toast: (m) => said.push(m),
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
  test(dir + ' the whole title its record gave stands in the citation, the name as it is', async () => {
    const whole = '비례대표제의 헌법적 의의 - 독일의 "초과의석"을 중심으로 -', W = { ...A, title: whole };
    copied.length = 0;
    await citeCopy([W]);
    assert.equal(copied[0][0], '홍길동, "비례대표제의 헌법적 의의 - 독일의 ‘초과의석’을 중심으로 -", 『공법연구』 제51집 제3호, 한국공법학회, 2023.');
    assert.equal(citeName(W), '홍길동, 비례대표제의 헌법적 의의 - 독일의 ‘초과의석’을 중심으로 -');
    await citeCopy([paper('n', '비례대표제의 헌법적 의의.pdf', full, { title: whole }), W], true);
    assert.match(copied[1][0], /^\[논문\]\n(?:.*초과의석’을 중심으로 -", 『공법연구』.*\n?){2}$/);
    // (the name says all of it; a name of the owner's own, or of another paper: the name)
    for (const [name, title] of [[A.name, ''], ['홍길동_수업용 자료.pdf', whole], ['홍길동_비례대표제의 헌법적 의의(하).pdf', whole], ['스캔본.pdf', whole]]) assert.equal(citeOf(paper('m', name, full, { title })), citeOf(paper('m', name, full)), name);
    // (a name cut short for want of room is still that paper's)
    const long = '가상 제도의 연혁과 전망에 관한 비교법적 고찰 및 그 시사점 '.repeat(6).trim();
    assert.match(citeOf(paper('l', nameOf(['홍길동'], long) + '.pdf', full, { title: long + ' - 부제 -' })), /시사점 - 부제 -"/);
  });
  test(dir + ' a name put right by hand is cited in its own spelling: the record only adds the subtitle it lacks', async () => {
    const cited = (name, title, lock = true) => /"(.*)"/.exec(citeOf(paper('h', `홍길동_${name}.pdf`, full, { title, nameLock: lock })))[1];
    for (const [name, title, want] of [
      ['행정행위의 취소와 철회에 관한 연구', '행정행위의 취소 와 철회 에 관한 연구 - 판례를 중심으로 -', '행정행위의 취소와 철회에 관한 연구 - 판례를 중심으로 -'],
      ['행정행위의 취소와 철회에 관한 연구', '행정행위의 취소 와 철회 에 관한 연구', '행정행위의 취소와 철회에 관한 연구'],
      ['헌법상 기본권의 효력', '憲法上 基本權의 效力', '헌법상 기본권의 효력'], ['국가의 기본권 보호의무', '국가의 기본권보호의무 : 헌법재판소 판례를 중심으로', '국가의 기본권 보호의무 : 헌법재판소 판례를 중심으로'],
      // (the app's own name of a paper put in from its sheet is locked as well: it lacks only the marks a file's name cannot hold)
      ['비례대표제의 헌법적 의의', '비례대표제의 헌법적 의의 - 독일의 판례 -', '비례대표제의 헌법적 의의 - 독일의 판례 -'], ['공표 의 의미', '"공표"의 의미', '‘공표’의 의미'],
      ['소설 에 나타난 법적 쟁점', '소설 <칠드런>에 나타난 법적 쟁점', '소설 <칠드런>에 나타난 법적 쟁점'],
      ['공표의 의미', '"공표"의 의미', '‘공표’의 의미'], ['국가 권한과 한계', '국가: 권한과 한계?', '국가: 권한과 한계?'],
      // (a sign a file's name can hold is the owner's, not the record's)
      ['자유·평등의 이념과 한계', '자유․평등의 이념과 한계', '자유·평등의 이념과 한계'], ['자유·평등의 이념과 한계', '자유, 평등의 이념과 한계 - 비교법적 검토 -', '자유·평등의 이념과 한계 - 비교법적 검토 -'],
      ['COVID-19와 기본권', 'COVID 19와 기본권', 'COVID-19와 기본권'], ['「행정기본법」의 처분 개념', '<행정기본법>의 처분 개념 - 비판적 검토 -', '「행정기본법」의 처분 개념 - 비판적 검토 -'],
    ]) assert.equal(cited(name, title), want);
    assert.equal(cited('행정행위의 취소와 철회에 관한 연구', '행정행위의 취소 와 철회 에 관한 연구', false), '행정행위의 취소 와 철회 에 관한 연구');
  });
  test(dir + ' several: one list in the order of the names, the ones without a line said and left out', async () => {
    copied.length = 0;
    await citeCopy([A, paper('x', '스캔본.pdf', null), paper('b', '김가상_선거운동의 자유.pdf', { ...full, issue: '제50집 제1호', date: '2021-10' }), A], true);
    assert.deepEqual(copied, [[`[논문]\n김가상, "선거운동의 자유", 『공법연구』 제50집 제1호, 한국공법학회, 2021.\n홍길동, "비례대표제의 헌법적 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2023.`, '참고문헌 2편 · 정보 없는 1편 제외']]);
  });
  test(dir + ' foreign authors: however long, and written Family, Given, they stand in the footnote and in their place in the list', async () => {
    copied.length = 0;
    const long = 'Maximiliana Featherstonehaugh·Bartholomew Cholmondeley', line = '『공법연구』 제51집 제3호, 한국공법학회, 2023.';
    await citeCopy([paper('l', long + '_Shared Powers.pdf', full)]);
    assert.equal(copied[0][0], `${long.replace('·', ' & ')}, "Shared Powers", ${line}`);
    await citeCopy(['Doe, Jane', 'Doe, Jane·Roe, Zed', '도우, 제인 메리', 'Doe, Jane·김가상', '김가상, 이가상'].map((who, i) => paper('d' + i, `${who}_Trial ${i}.pdf`, full)), true);
    assert.deepEqual(copied[1][0].split('\n').map((l) => l.replace(/, "Trial \d", /, '|').replace('|' + line, '')), ['[논문]', '김가상·이가상', '도우, 제인 메리', 'Doe, Jane', 'Doe, Jane & Roe, Zed', 'Doe, Jane·김가상']);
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

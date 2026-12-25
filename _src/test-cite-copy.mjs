// 인용 복사 on the shelf (app-paper-info.js): one paper as a footnote, several as a 참고문헌 list, in the words of the app's own
// formatter — and never from a line that is not known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const part = (n) => import(new URL(dir + '/' + n, import.meta.url)), naming = await part('naming.js'), refs = await part('refs.js');
  const said = [], copied = [];
  const S = { info: {}, index: { files: [], folders: [] }, prefs: {} };
  let box = null; const sent = [];   // (이름 바꾸기: what is typed, what goes to the server)
  const { citeOf, citeCopy, citeName, citeFile, renameFile, nameOf } = await loadShelf(new URL(dir, import.meta.url), ['app-paper-info.js', 'kci-match.js'], {
    S, naming, biblio: await part('biblio.js'), papers: await part('papers.js'), kci: await part('kci.js'), shownName: (f) => f.name.replace(/\.pdf$/, '').replace('_', ', '), citedY: { old: [2024, 2022] }, isDoc: (f) => !!f.doc, stem: (n) => n.replace(/\.pdf$/, ''), toast: (m) => said.push(m),
    promptBox: async () => box, doOps: async (ops) => sent.push(ops[0].set), fileById: (id) => S.index.files.find((f) => f.id === id),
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
  test(dir + ' its pages and all its authors stand in the citation and in the list, where its record gave them', async () => {
    const line = '『공법연구』 제51집 제3호, 한국공법학회, 2023, 65-88면.', cited = async (f) => { copied.length = 0; await citeCopy([f]); return copied[0][0]; };
    assert.equal(await cited({ ...A, title: '', authors: '', span: '65-88' }), `홍길동, "비례대표제의 헌법적 의의", ${line}`);
    const many = (name, authors, more) => paper('m', name + '.pdf', full, { title: '', authors, span: '65-88', ...more }), four = '홍길동·김가상·이가상·박가상';
    assert.equal(await cited(many('홍길동 외_비례대표제의 의의', four)), `${four}, "비례대표제의 의의", ${line}`);
    assert.equal(await cited(many('홍길동 외_비례대표제의 의의', four, { title: '비례대표제의 의의 - 부제 -' })), `${four}, "비례대표제의 의의 - 부제 -", ${line}`);
    assert.equal(await cited(many('비례대표제의 의의', '홍길동·김가상')), `홍길동·김가상, "비례대표제의 의의", ${line}`);
    assert.match(await cited(many('최가상_비례대표제의 의의', four)), /^최가상, /);   // (put right by hand: the name)
    assert.equal(await cited(many('홍길동_비례대표제의 의의', '', { span: '7' })), '홍길동, "비례대표제의 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2023, 7면.');
    // (a line without its month, which the shelf writes 2016.)
    assert.equal(await cited(many('홍길동_비례대표제의 의의', '', { paper: { ...full, date: '2016' } })), '홍길동, "비례대표제의 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2016, 65-88면.');
    copied.length = 0;
    await citeCopy([many('홍길동 외_비례대표제의 의의', four), A], true);
    assert.deepEqual(copied[0][0].split('\n').slice(1).sort(), ['홍길동, "비례대표제의 헌법적 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2023.', `${four}, "비례대표제의 의의", ${line}`]);
    // (메모 puts the page of the passage after it: none of the paper's own there)
    assert.equal(citeFile(many('홍길동 외_비례대표제의 의의', four)), `${four}, "비례대표제의 의의", 『공법연구』 제51집 제3호, 한국공법학회, 2023. 2.`);
  });
  test(dir + ' 이름 바꾸기: an author typed as the shelf shows one, before a comma, is the author; a title with a comma is a title', async () => {
    const said = async (typed, name = '홍길동_예전 제목', more = {}) => { S.index.files = [{ ...paper('r', name + '.pdf', full), ...more }]; box = typed; await renameFile('r'); S.index.files = []; return sent.pop().name.replace('.pdf', ''); };
    const same = (t) => [t, t], many = { authors: '홍길동·김가상·이가상' };
    for (const [typed, want, name, more] of [
      ['홍길동, 비례대표제의 의의', '홍길동_비례대표제의 의의'], ['홍길동 , 표현의 자유, 그 한계', '홍길동_표현의 자유, 그 한계'], ['홍길동,새 제목', '홍길동_새 제목'],
      ['홍길동·김가상, 제목', '홍길동·김가상_제목', '홍길동·김가상_예전 제목'], ['홍길동, 제목', '홍길동_제목', '홍길동·김가상_예전 제목'],
      ['홍길동 외, 제목', '홍길동 외_제목', '홍길동 외_예전 제목'], ['홍길동·김가상·이가상, 제목', '홍길동·김가상·이가상_제목', '홍길동 외_예전 제목', many], ['김가상, 제목', '김가상_제목', '예전 제목', many],
      // (several, parted by commas as well; an author put right over the title the file has, whole or without its subtitle)
      ['홍길동, 김가상, 둘이 쓴 글의 제목', '홍길동·김가상_둘이 쓴 글의 제목', '홍길동·김가상_예전 제목'], ['이가상, 면책의 한계', '이가상_면책의 한계', '김가상_면책의 한계'], ['이가상, 박가상, 면책의 한계', '이가상·박가상_면책의 한계', '김가상_면책의 한계'],
      ['홍길동·이가상, 표현의 자유, 그 한계', '홍길동·이가상_표현의 자유, 그 한계', '홍길동_표현의 자유, 그 한계'], ['이가상, 면책의 한계 - 판례 -', '이가상_면책의 한계 - 판례 -', '김가상_면책의 한계', { title: '면책의 한계 - 판례 -' }],
      ['Doe, Jane, Shared Powers', 'Doe, Jane_Shared Powers', 'Roe_Shared Powers'],
      ['홍길동, 제목', '홍길동_제목', '예전 제목', { suggest: { name: '홍길동_제목' } }], ['홍길동, 제목', '홍길동_제목', '예전 제목', { orig: '홍길동_원래 제목.pdf' }],
      // (as typed)
      same('표현의 자유, 그 한계'), same('자유, 평등, 박애'), same('헌법재판소, 그 30년'), same('홍길동_표현의 자유, 그 한계'), same('김다른, 비례대표제의 의의'), same('홍길동·김다른, 제목'),
      same('비례대표제의 의의'), same('홍길동,'), same('홍길동 교수, 그의 헌법학'), [...same('홍길동, 제목'), 'KCI_FI001234567'],
    ]) assert.equal(await said(typed, name, more), want, typed);
  });
  test(dir + ' 이름 바꾸기: to another title, the pages and authors of the first one\'s record go; to the same title, they stay', async () => {
    const after = async (typed, more) => {
      const f = { ...paper('r', '홍길동 외_가처분 재판의 동향.pdf', full), title: '', authors: '홍길동·김가상·이가상', span: '141-184', ...more };
      S.index.files = [f]; box = typed; await renameFile('r'); S.index.files = [];
      const set = sent.pop(), g = { ...f, ...set }; if (set.title === null) for (const k of ['title', 'authors', 'span']) delete g[k];   // (as the server takes it)
      return citeOf(g).replace(/, 『.*, 2023\. 2\./, ' …');
    };
    const whole = { title: '가처분 재판의 동향 - 최근의 판례 -' };
    assert.equal(await after('박가상_행정벌의 이론'), '박가상, "행정벌의 이론" …');
    assert.equal(await after('박가상_행정벌의 이론', whole), '박가상, "행정벌의 이론" …');
    assert.equal(await after('홍길동·김가상·이가상_가처분 재판의 동향'), '홍길동·김가상·이가상, "가처분 재판의 동향" …, 141-184면');
    assert.equal(await after('박가상_가처분재판의 동향', whole), '박가상, "가처분재판의 동향 - 최근의 판례 -" …, 141-184면');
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

// What a footnote points to (reader-cite.js, noteLinks): the papers it names by title and the earlier notes of this paper.
// The forms are those the leading law journals print; every name and title is invented.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPart} from './lib-module-harness.mjs';
import {indexWith} from './lib-kci-index.mjs';

const ROOMS = ['site/shelf', '../1502', '../0608'];
const papers = [   // [note, its links: [title, authors, year]]
  ['헌법학연구', '홍길동, “집회의 자유와 사전신고”, 『헌법학연구』 제20권 제3호, 한국헌법학회, 2014, 45면.', [['집회의 자유와 사전신고', '홍길동', '2014']]],
  ['공법연구', '홍길동, “집회의 자유와 사전신고”, 「공법연구」 제40집 제1호, 2011, 12면 이하.', [['집회의 자유와 사전신고', '홍길동', '2011']]],
  ['서울대 법학', '홍길동, “위임입법의 한계와 통제”, 서울대학교 법학 제50권 제1호(2009. 3), 12-15면.', [['위임입법의 한계와 통제', '홍길동', '2009']]],
  ['저스티스, 부제', '홍길동/김시험, “비례의 원칙 - 침해의 최소성을 중심으로 -”, 저스티스 통권 제146-2호(2015. 2), 100면.', [['비례의 원칙 - 침해의 최소성을 중심으로 -', '홍길동·김시험', '2015']]],
  ['헌법재판연구, 외 2인', '이검토 외 2인, “재판소원의 허용 여부”, 『헌법재판연구』 제1권 제1호, 2014, 3면 참조.', [['재판소원의 허용 여부', '이검토', '2014']]],
  ['낫표 논문', '홍길동, 「입법부작위의 위헌심사」, 『입법학연구』 제12집 제1호, 2015, 33면.', [['입법부작위의 위헌심사', '홍길동', '2015']]],
  ['낫표 논문, 학술지는 맨글자', '홍길동, 「입법부작위의 위헌심사」, 헌법논총 제10집(1999), 33면.', [['입법부작위의 위헌심사', '홍길동', '1999']]],
  ['겹낫표 논문', '홍길동, 『입법부작위의 위헌심사』, 공법연구 제30집 제2호, 2001, 3면.', [['입법부작위의 위헌심사', '홍길동', '2001']]],
  ['헌법논총, 부호 없음', '홍길동, 입법부작위의 위헌심사, 헌법논총 제10집(1999), 33면.', [['입법부작위의 위헌심사', '홍길동', '1999']]],
  ['부호 없이 책 뒤에', '홍길동, 헌법학원론, 법문사, 2014, 45면. 김시험, 입법부작위의 위헌심사, 공법연구 제3집, 1999, 3면.', [['입법부작위의 위헌심사', '김시험', '1999']]],
  ['부호 없이 말 뒤에', '이에 관하여는 홍길동, 입법부작위의 위헌심사, 헌법논총 제10집(1999), 33면.', [['입법부작위의 위헌심사', '홍길동', '1999']]],
  ['연도를 이름 뒤에', '홍길동(2014), “집회의 자유와 사전신고”, 헌법학연구 20(3), 45-60면.', [['집회의 자유와 사전신고', '홍길동', '']]],
  ['부호 없는 제목, 부호 있는 학술지', '홍길동, 입법부작위의 위헌심사, 『공법연구』 제40집 제1호, 2011, 12면.', [['입법부작위의 위헌심사', '홍길동', '2011']]],
  ['한자', '洪吉童, “特別權力關係의 再檢討”, 公法硏究 第15輯, 1987, 30면.', [['特別權力關係의 再檢討', '洪吉童', '1987']]],
  ['학위논문', '홍길동, “재산권 보장의 구조”, 서울대학교 박사학위논문, 2010, 55면.', [['재산권 보장의 구조', '홍길동', '2010']]],
  ['앞의 말 뒤', '이에 관한 상세는 홍길동, "집회의 자유와 사전신고", 헌법학연구 제20권 제3호, 2014, 45면 참조.', [['집회의 자유와 사전신고', '홍길동', '2014']]],
  ['여러 편', '홍길동, “집회의 자유와 사전신고”, 헌법학연구 제20권 제3호, 2014, 45면; 김시험·이검토, “표현의 자유의 한계”, 공법연구 제41집 제2호, 2012, 7면; 헌재 2009. 9. 24. 2008헌가25.', [['집회의 자유와 사전신고', '홍길동', '2014'], ['표현의 자유의 한계', '김시험·이검토', '2012']]],
  ['서로 다른 부호로 여러 편', '김시험, 「표현의 자유의 한계」, 『헌법학연구』 제28권 제4호, 2022, 112면; 홍길동, “집회의 자유와 사전신고”, 「공법연구」 제34집 제3호, 2006, 51면.', [['표현의 자유의 한계', '김시험', '2022'], ['집회의 자유와 사전신고', '홍길동', '2006']]],
  ['제목 안의 작은따옴표와 사건', '홍길동, “‘알 권리’의 근거 - 헌재 2004. 10. 21. 2004헌마554 결정의 평석 -”, 법조 제60권 제5호(통권 제656호), 2011, 45면.', [['‘알 권리’의 근거 - 헌재 2004. 10. 21. 2004헌마554 결정의 평석 -', '홍길동', '2011']]],
  ['제목 안의 같은 따옴표', '홍길동, “이른바 “알 권리”의 근거”, 『헌법학연구』 제20권 제3호, 2014, 45면.', [['이른바 “알 권리”의 근거', '홍길동', '2014']]],
  ['제목 안의 법률 이름', '홍길동, 「「가상특례법」의 위헌심사」, 『법조』 제74권 제2호, 2025, 259면.', [['「가상특례법」의 위헌심사', '홍길동', '2025']]],
  ['부호 없는 제목 안의 따옴표와 법률 이름', '홍길동, 부동산 이중매매와 “재산적 이익”의 의미, 가상법학 제22권 제2호(2020), 129면; 김시험, 「가상특례법」의 구조와 쟁점, 가상법학 제47호(2016), 63면.', [['부동산 이중매매와 “재산적 이익”의 의미', '홍길동', '2020'], ['「가상특례법」의 구조와 쟁점', '김시험', '2016']]],
  ['가운뎃점 ・', '홍길동, “책임구조・의무층위의 문제”, 가상법학 제9권 제1호, 2026, 9면.', [['책임구조・의무층위의 문제', '홍길동', '2026']]],
  ['줄 끝에서 갈린 권수', '홍길동, “집회의 자유와 사전신고”, 가상법학 제4 0집, 2014, 45면.', [['집회의 자유와 사전신고', '홍길동', '2014']]],
  ['학술지가 괄호 안에', '홍길동, “집회의 자유와 사전신고”(헌법학연구 제20권 제3호, 2014), 45면.', [['집회의 자유와 사전신고', '홍길동', '2014']]],
  ['학술지 없이 연도', '홍길동(2014), “집회의 자유와 사전신고”, 45면; 김시험, “표현의 자유의 한계”(2012), 7면; 이검토, “입법부작위의 위헌심사”, 한국가상법학회 학술대회 발표문, 2014. 5. 2., 45면.', [['집회의 자유와 사전신고', '홍길동', ''], ['표현의 자유의 한계', '김시험', '2012'], ['입법부작위의 위헌심사', '이검토', '2014']]],
  ['조문으로 시작하는 제목', '홍길동, “행정소송법 제12조 후문의 법률상 이익”, 가상법학 제9권 제1호, 2019, 9면.', [['행정소송법 제12조 후문의 법률상 이익', '홍길동', '2019']]],
  ['부호 없는 제목이 다른 말 뒤에', '물론 “원칙과 예외의 전도”라는 비판, 즉 허가제와 다르지 않다는 비판도 있다(2003년 이후 그러하다). 홍길동, 가상적 영업제한과 손실보상, 가상법학 제42집 제4호, 2023, 103면.', [['가상적 영업제한과 손실보상', '홍길동', '2023']]],
  ['줄 끝에서 갈린 제목', '홍길동, “집회의 자 유와 사전신 고”, 『헌법학연구』 제20권 제3호, 2014, 45면.', [['집회의 자 유와 사전신 고', '홍길동', '2014']]],
];
const none = [   // nothing to open: no link
  ['따온 말', '헌법재판소는 “기본권 제한의 한계를 벗어났다”고 하였다. 헌재 2009. 9. 24. 2008헌가25, 판례집 21-2상, 427면.'],
  ['판결이 한 말', '대법원은 “신의성실의 원칙에 반한다”(대법원 2010. 4. 22. 선고 2008다38288 판결)고 하였다. 헌재는 “한계를 벗어났다”(헌재 2009. 9. 24. 2008헌가25).'],
  ['학술지만', '「공법연구」 제40집 제1호, 2011, 12면.'],
  ['법률', '「개인정보 보호법」, 법률 제10465호, 2011. 3. 29. 제정.'],
  ['법률안', '「집회 및 시위에 관한 법률 일부개정법률안」, 의안번호 제2100123호.'],
  ['기관', '헌법재판소, 결정의 이유와 해설, 결정해설집 제5집, 2006, 45면.'],
  ['신문', '홍길동, “집회의 자유를 다시 묻는다”, 한국신문, 2014. 3. 2.자 5면.'],
  ['따온 말 뒤의 면', '이에 대하여 김시험은 “재량권이 영으로 수축된 상태에 이르지 않는 한 이를 물을 수 없다”(45면)고 한다. 다만 후자는 “공익의 우위를 전제하지 않는다”(75면)고 한다.'],
  ['줄 끝에서 갈린 따온 말', '홍길동, 앞의 글(주 3), 45면은 “재량권이 영으로 수축된 상태”(45 면) 라고 한다.'],
  ['학술지에서 따온 말', '홍길동은 “재량이 영으로 수축되지 않는다”(가상공법연구 제12권 제1호, 2019, 12면)고 한다.'],
  ['판례집에서 따온 말', '헌법재판소는 이를 “최소한의 보장”(판례집 26-2상, 668면)이라고 하였다. 그 뒤에도 이를 “최소한의 보장”, 판례집 제26권 2집 상, 668면으로 본다.'],
  ['따온 말, 즉', '이는 이른바 “수인한도론”, 즉 2003년 이후의 판례가 취하는 입장이다(45면).'],
  ['같은 조 제2호', '이는 “직접 관련된 자”, 같은 조 제2호의 자를 말한다(2019년 개정).'],
  ['신문 이름이 앞에', '가상일보, “수면점용 허가 다시 논란”, 2023. 5. 2.자, 3면; 가상일보 2023. 5. 2.자, “수면점용 허가 다시 논란”, 3면.'],
  ['신문 이름 없이 그날', '가온누리, “수면점용 허가 다시 논란”, 2023. 5. 2., 3면.'],
  ['외국 글', 'John Roe, “The Limits of Delegation,” 100 Harv. L. Rev. 1, 12 (1987).'],
  ['일본 글', '山田太郎, 「委任立法の限界」, 『公法研究』 第30号, 1968, 3頁.'],
];
const back = [   // [note 45, its links: [words, number, author]]
  ['홍길동, 앞의 글(주 31), 45면.', [['앞의 글(주 31)', 31, '']]],
  ['홍길동, 앞의 논문(각주 31), 45면; 김시험, 앞의 책(주12), 3면.', [['앞의 논문(각주 31)', 31, ''], ['앞의 책(주12)', 12, '']]],
  ['홍길동, 전게논문(주 31), 45면.', [['전게논문(주 31)', 31, '']]],
  ['洪吉童, 前揭論文(註 31), 45면.', [['前揭論文(註 31)', 31, '']]],
  ['각주 31 참조.', [['각주 31', 31, '']]],
  ['앞의 주 31) 및 그 본문 참조.', [['주 31)', 31, '']]],
  ['위의 글, 47면.', [['위의 글', 0, '']]],
  ['위의 논문, 47면; 같은 글, 50면.', [['위의 논문', 0, '']]],
  ['홍길동, 앞의 글, 47면.', [['앞의 글', 0, '홍길동']]],
  ['홍길동, 전게서, 47면.', [['전게서', 0, '홍길동']]],
];
const noBack = [   // not a note of this paper before this one
  '홍길동, 『헌법학』, 2014, 45면 각주 12.', '주 52시간 근로제를 말한다.', '광주 31번지.', '주 3일 근무.', '아래 각주 77 참조.', '같은 법 제3조.', '앞의 글자를 가리킨다.', 'United States v. Carolene Products Co., 304 U.S. 144, 152, 각주 4.', '위 판결의 각주 4 참조.', '미주 31 참조.',
];

for (const dir of ROOMS) {
  await import(new URL(dir + '/reader.js', import.meta.url));
  const { noteLinks } = await import(new URL(dir + '/reader-cite.js', import.meta.url));
  const cited = (t) => noteLinks(t, 45).filter((x) => x.cited).sort((a, b) => a.i - b.i);
  const said = (t) => noteLinks(t, 45).filter((x) => x.note).map((x) => [t.slice(x.i, x.i + x.len), x.note.no, x.note.by.join('·')]);
  for (const [name, note, want] of papers) test(`${dir} 논문 제목: ${name}`, () => {
    assert.deepEqual(cited(note).map((x) => [x.cited.title, x.cited.by.join('·'), x.cited.y]), want);
    for (const x of cited(note)) assert.equal(note.slice(x.i, x.i + x.len), x.cited.title);
    assert.ok(cited(note).every((x) => !x.cited.book));
  });
  for (const [name, note] of none) test(`${dir} 이을 것이 없음: ${name}`, () => assert.deepEqual(cited(note).filter((x) => !x.cited.book), []));
  test(dir + ' 책은 책으로', () => {
    assert.deepEqual(cited('홍길동, “집회의 자유와 사전신고”, 김시험 편, 『가상기본권론』, 가상출판사, 2014, 45면.').map((x) => [x.cited.title, x.cited.book]), [['집회의 자유와 사전신고', false], ['가상기본권론', true]]);
    for (const note of ['홍길동, 『헌법학원론』, 법문사, 2014, 12면.', '홍길동, 「헌법학원론」, 법문사, 2014, 12면.', '홍길동, 『헌법학원론』(제3판), 박영사, 2014.']) assert.deepEqual(cited(note).map((x) => [x.cited.title, x.cited.book]), [['헌법학원론', true]]);
  });
  test(dir + ' 앞의 각주', () => { for (const [note, want] of back) assert.deepEqual(said(note), want, note); });
  test(dir + ' 앞의 각주가 아닌 것', () => { for (const note of noBack) assert.deepEqual(said(note), [], note); });
}

// A title that begins with an article, or names a decision, is one link in the note's box
for (const dir of ROOMS) test(dir + ' 조문으로 시작하는 제목은 통째로 하나', async () => {
  await import(new URL(dir + '/reader.js', import.meta.url));
  const { noteLinks } = await import(new URL(dir + '/reader-cite.js', import.meta.url)), { linkCases } = await import(new URL(dir + '/cases.js', import.meta.url));
  const T = '행정소송법 제12조 후문의 법률상 이익 - 대법원 2017. 12. 5. 선고 2016두42913 판결 -', note = `행정소송법 제12조; 홍길동, “${T}”, 가상법학 제9권 제1호, 2019, 9면.`;
  const got = [...linkCases(note, 'paper', null, '', '', noteLinks(note, 9)).matchAll(/<span class="case-ln"[^>]* data-(\w+)="[^>]*>(.*?)<\/span>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(got, [['art', '행정소송법 제12조'], ['cited', T]]);
});

// Which paper of the index it is: title and name agree, or nothing is said
for (const dir of ROOMS) test(dir + ' 인용한 논문을 색인에서', async () => {
  const at = new URL('./' + dir + '/', import.meta.url), mod = (n) => import(new URL(n + '.js', at));
  const row = { id: 'ART009000001', t: '집회의 자유와 사전신고 - 외국의 제도를 중심으로 -', a: ['홍길동'], journal: '가상법학', publisher: '한국가상법학회', v: '17', i: '1', y: '2025', m: '3' };
  const rows = [row, { ...row, id: 'ART009000002', t: '집회의 자유와 사전신고(Ⅱ)', y: '2024' }, { ...row, id: 'ART009000003', t: '위임입법의 한계', a: ['김시험'], y: '2010' }, { ...row, id: 'ART009000004', t: '위임입법의 한계', a: ['김시험'], y: '2020' }];
  const [naming, biblio, papers, kci, cite] = await Promise.all(['naming', 'biblio', 'papers', 'kci', 'cite'].map(mod));
  const { cited } = await loadPart(at, 'kci-match.js', { naming, biblio, papers, printedCitation: cite.printedCitation, kci, kciq: indexWith(rows) });
  const id = async (title, by, y = '') => (await cited({ title, by, y }))?.id || null;
  assert.equal(await id(row.t, ['홍길동'], '2025'), row.id);
  assert.equal(await id('집회의 자 유와 사전신 고', ['홍길동'], '2025'), row.id);
  assert.equal(await id('집회의 자유와 사전신고', ['洪吉童'], '2025'), row.id);
  assert.equal(await id('집회의 자유와 사전신고 - 독일을 중심으로 -', ['홍길동'], '2025'), null);
  assert.equal(await id('집회의 자유와 사전신고', ['박다른'], '2025'), null);
  assert.equal(await id('집회의 자유와 사전신고', [], '2025'), row.id);
  assert.equal(await id('집회의 자유와 사전신고', [], '1999'), null);
  assert.equal(await id('위임입법의 한계', ['김시험'], '2020'), 'ART009000004');
  assert.equal(await id('위임입법의 한계', ['김시험'], '1999'), null);
  // the title as it is written before the one with a subtitle; that one never for a paper of long before
  rows.push({ ...row, id: 'ART009000005', t: '재판소원의 허용 여부 - 외국을 중심으로 -', y: '2015' });
  assert.equal(await id('재판소원의 허용 여부', ['홍길동'], '1998'), null);
  assert.equal(await id('재판소원의 허용 여부', ['홍길동'], '2015'), 'ART009000005');
  rows.push({ ...row, id: 'ART009000006', t: '재판소원의 허용 여부', y: '2015', i: '2' });
  assert.equal(await id('재판소원의 허용 여부', ['홍길동'], '2015'), 'ART009000006');
});

// The note meant, on the pages before; the box goes on to it and says so when it is not there
for (const dir of ROOMS) test(dir + ' 앞의 각주를 같은 칸에', async () => {
  const { Reader } = await import(new URL(dir + '/reader.js', import.meta.url));
  const notes = [[[1, '홍길동, “집회의 자유”, 공법연구 제1집 제1호, 2001, 1면.'], [2, '김시험, 『헌법학』, 2003, 5면.']], [[3, '홍길동, 앞의 글, 3면.'], [4, '위의 글, 4면.']], [], [[5, '위의 글, 6면.'], [6, '홍길동, 앞의 글, 7면; 각주 2 참조.']]];
  const told = [], shown = [];
  const rd = Object.assign(Object.create(Reader.prototype), {
    o: { toast: (t) => told.push(t) }, A: { footnotes: (p) => p.data }, lineEnds: () => ({}), noteForward: (to) => shown.push([to.no, to.page, to.text]),
    pages: notes.map((l, n) => ({ n, items: { W: 100, H: 200, data: { notes: l.map(([no, text]) => ({ no, text, x0: 10, x1: 90, y0: 100 + no })), refs: [] } } })),
  });
  const { noteLinks } = await import(new URL(dir + '/reader-cite.js', import.meta.url));
  const press = async (page, k, which) => {
    const [no, text] = notes[page][k];
    rd.noteView = { kind: 'footnote', no, text, page, links: noteLinks(text, no) };
    await rd.citedGo(rd.noteView, { dataset: { cited: String(which) } });
    return shown.at(-1)?.slice(0, 2);
  };
  assert.deepEqual(await press(1, 0, 0), [1, 0]);   // 홍길동's own note, over two pages
  assert.deepEqual(await press(1, 1, 0), [1, 0]);   // 위의 글 → 홍길동, 앞의 글 → the note that names it, at one press
  assert.deepEqual(await press(3, 0, 0), [1, 0]);
  assert.deepEqual(await press(3, 1, 0), [1, 0]);
  assert.deepEqual(await press(3, 1, 1), [2, 0]);
  notes[0].length = 0; rd.pages[0].items.data.notes.length = 0; rd.pages[0].footData = null;
  assert.deepEqual(await press(3, 0, 0), [3, 1]);   // a way that ends nowhere: the nearest note, as it stands
  const n = shown.length; await press(3, 1, 1);
  assert.equal(shown.length, n); assert.deepEqual(told, ['각주 2번을 확인하지 못했습니다']);
});

// 앞의 책, 앞의 글: that author's own book or paper, of the year given — else nothing is shown
for (const dir of ROOMS) test(dir + ' 앞의 책과 앞의 글은 그 사람의 그 글', async () => {
  const { Reader } = await import(new URL(dir + '/reader.js', import.meta.url)), { noteLinks } = await import(new URL(dir + '/reader-cite.js', import.meta.url));
  const to = async (...texts) => {
    const shown = [], notes = texts.map((text, k) => ({ no: k + 1, text, x0: 10, x1: 90, y0: 100 + k })), last = notes.at(-1);
    const rd = Object.assign(Object.create(Reader.prototype), { o: { toast: () => shown.push(0) }, A: { footnotes: () => ({ notes, refs: [] }) }, lineEnds: () => ({}), noteForward: (n) => shown.push(n.no), pages: [{ n: 0, items: { W: 100, H: 200 } }] });
    rd.noteView = { kind: 'footnote', no: last.no, text: last.text, page: 0, links: noteLinks(last.text, last.no) };
    await rd.citedGo(rd.noteView, { dataset: { cited: '0' } }); return shown[0];
  };
  const book = '홍길동, 『헌법학원론』, 법문사, 2014, 45면.', bare = '홍길동, 헌법학원론, 법문사, 2014, 45면.', one = '홍길동, “표현의 자유의 한계”, 공법연구 제1집, 2010, 45면.', two = '홍길동, “집회의 자유”, 공법연구 제3집, 2015, 3면.';
  assert.equal(await to('허영, 『한국헌법론』, 박영사, 2020, 45면.', '허영민, “집회의 자유”, 공법연구 제3집, 2010, 3면.', '허영, 앞의 책, 50면.'), 1);
  assert.equal(await to(book, two, '홍길동, 앞의 책, 50면.'), 1);
  assert.equal(await to(bare, two, '홍길동, 전게서, 50면.'), 1);
  assert.equal(await to(one, two, book, '홍길동, 앞의 글, 50면.'), 2);
  assert.equal(await to(one, two, '홍길동, 앞의 글(2010), 50면.'), 1);
  assert.equal(await to(one, two, '홍길동, 앞의 글(1999), 50면.'), 0);
  assert.equal(await to(one, '이에 반대하는 홍길동 교수의 견해는, 여기서 다루지 않는다.', '홍길동, 앞의 글, 50면.'), 1);
  assert.equal(await to('김시험·홍 길 동, 「입법부작위의 위헌심사」, 『입법학연구』 제12집 제1호, 2015, 33면.', '홍길동, 앞의 논문, 50면.'), 1);
  assert.equal(await to(two, '홍길동, 앞의 책, 50면.'), 0);
  // 위의 책: past the notes that only point on, to the work; no further than one that has more in it, and never to another's
  const near = '홍길동, 위의 책, 60면.';
  assert.equal(await to(book, two, '홍길동, 앞의 책, 50면.', near), 1);
  assert.equal(await to(book, two, '자세히는 홍 길 동, 앞의 책, 50면 이하 참조.', near, near), 1);
  assert.equal(await to(book, two, '홍길동, 앞의 책, 50면. 다만 헌재 2004. 10. 21. 2004헌마554는 다르다.', near), 3);
  assert.equal(await to(book, two, '홍길동, 앞의 책, 50면; 김시험, 헌법, 가상사, 7면.', near), 3);
  assert.equal(await to(book, one, '김시험, 위의 책, 3면.', '김시험, 위의 책, 60면.'), 3);
  assert.equal(await to(book, two, '홍길동, 앞의 책, 50면.', '앞의 책(주 3), 60면.'), 3);   // a note asked by its number is that note
  // … 홍길동, 위의 글, right after another's: 홍길동's own last paper; the one before where there is none of his
  assert.equal(await to(one, two, '김시험, “재판의 전제성”, 공법연구 제4집, 2016, 3면.', '홍길동, 위의 글, 81면.'), 2);
  assert.equal(await to(one, '김시험, “재판의 전제성”, 공법연구 제4집, 2016, 3면.', '홍길동, 위의 글, 81면.', '위의 글, 83면.'), 1);
  assert.equal(await to(book, two, '박다른, 위의 글, 81면.'), 2);
});

// Pressed: the file on the shelf as a tab, else its record's sheet, else its title searched
for (const dir of ROOMS) test(dir + ' 책장, 자료 창, 검색의 차례', async () => {
  const at = new URL('./' + dir + '/', import.meta.url), mod = (n) => import(new URL(n + '.js', at));
  const [papers, naming] = await Promise.all(['papers', 'naming'].map(mod));
  const files = [{ id: 'f1', name: '홍길동_집회의 자유와 사전신고.pdf' }, { id: 'f2', name: '허영민_헌법재판의 한계.pdf' }, { id: 'f3', name: '홍길동_재판의 전제성 Ⅰ.pdf' }, { id: 'f4', name: '입법의 한계.pdf' }], went = [];
  const { bears } = await mod('kci-match');
  const m = await loadPart(at, ['app-reading.js', 'app-paper-sheet.js'], { papers, naming, kci: await mod('kci'), liveFiles: () => files, isDoc: () => false, stem: (n) => n.replace(/\.pdf$/, ''), hasAuthor: () => true,
    match: { bears, cited: async (w) => (w.title === '표현의 자유의 한계' ? { id: 'ART1', t: w.title } : null) } },
  { expose: ['openCited', 'shelfCopy'], replace: { openFile: (id, o) => went.push(['책장', id, o]), kciSheet: (x) => went.push(['자료', x.id]), relatedSheet: (q, now) => went.push(['검색', q, now]) } });
  const go = async (title, by, live = true) => { went.length = 0; await m.openCited({ title, by, y: '2014' }, () => live); return went; };
  assert.deepEqual(await go('집회의 자 유와 사전신고', ['홍길동']), [['책장', 'f1', { tab: true }]]);
  assert.deepEqual(await go('집회의 자유와 사전신고', ['洪吉童', '김시험']), [['책장', 'f1', { tab: true }]]);
  assert.deepEqual(await go('집회의 자유와 사전신고', ['박다른']), [['검색', '집회의 자유와 사전신고', true]]);
  assert.deepEqual(await go('표현의 자유의 한계', ['홍길동']), [['자료', 'ART1']]);
  // another's name with the same beginning, another part of a series, no name on either side: never opened as if it were the one
  for (const [t, by] of [['헌법재판의 한계', ['허영']], ['재판의 전제성 Ⅱ', ['홍길동']], ['재판의 전제성', ['홍길동']], ['입법의 한계', ['홍길동']], ['집회의 자유와 사전신고', []]]) assert.deepEqual(await go(t, by), [['검색', t, true]], t);
  assert.equal((await go('재판의 전제성 Ⅰ', ['홍길동']))[0][1], 'f3');
  assert.deepEqual(await go('표현의 자유의 한계', ['홍길동'], false), []);
});

// Words of a linked title chosen with the mouse: the click that ends the drawing opens nothing; a press, and Enter, do
for (const dir of ROOMS) test(dir + ' 제목 안의 말을 고르면 열지 않는다', async () => {
  const { Reader } = await import(new URL(dir + '/reader.js', import.meta.url)), went = [];
  const part = () => ({ dataset: {}, classList: { add() {}, toggle() {}, contains: () => false }, removeAttribute() {}, querySelector: () => part() });
  const box = part(), rd = Object.assign(Object.create(Reader.prototype), { o: { onCited: () => {}, onShelf: () => false }, root: part(), $: () => box, noteTrail: [], notePlace() {}, citedGo: () => went.push(1) });
  rd.noteShow({ kind: 'footnote', no: 1, text: '홍길동, “집회의 자유”, 공법연구 제1집 제1호, 2001, 1면.' });
  const link = { dataset: { cited: '0' } }, click = (x, detail = 1) => { box.onclick({ clientX: x, clientY: 9, detail, target: { closest: (q) => (q.includes('[data-cited]') ? link : null) } }); return went.length; };
  box.onpointerdown({ clientX: 10, clientY: 9 });
  assert.deepEqual([click(90), click(12), click(0, 0)], [0, 1, 2]);
});

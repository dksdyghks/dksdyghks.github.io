// What a footnote points to (reader-cite.js, noteLinks): the papers it names by title and the earlier notes of this paper.
// Web addresses, and what a number leads to: a bill, a judgment of another country, an interpretation of 법제처.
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
  ['권-호만', '홍길동, 입법부작위의 위헌심사, 공법연구 28-2, 1999, 3면; 홍길동, 재산권의 심사, 판례집 9-2, 1997, 4면.', [['입법부작위의 위헌심사', '홍길동', '1999']]],
  ['제목 뒤에 마침표', '홍길동, 입법부작위의 위헌심사. 헌법학연구, 20(3), 2014, 45-60면.', [['입법부작위의 위헌심사', '홍길동', '2014']]],
  ['학술지 뒤에 쉼표', '홍길동, 입법부작위의 위헌심사, 『헌법학연구』, 제20권 제3호, 2014, 45면.', [['입법부작위의 위헌심사', '홍길동', '2014']]],
  ['연도 없이, 뒤에 다른 글', '홍길동, “집회의 자유와 사전신고”, 45면. 이에 반대하는 글로 김시험, “표현의 자유의 한계”, 가상법학 제4권 제1호, 2016.', [['집회의 자유와 사전신고', '홍길동', ''], ['표현의 자유의 한계', '김시험', '2016']]],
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
  ['기호와 숫자가 떨어져 나간 제목', '홍길동, “4 , 적 영향평가의 한계”, 가상법학 제4권, 2020, 3면.'],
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
  // a word before the name is none of the authors; a foreign name, as it is printed
  ['이에 반대하는 견해로는, 홍길동, 앞의 글, 47면.', [['앞의 글', 0, '홍길동']]],
  ['이와 같은 견해로, 홍길동, 앞의 글, 47면.', [['앞의 글', 0, '홍길동']]],
  ['Jean Roe, 앞의 책, p. 47; Roe & Doe, 앞의 글, 3면.', [['앞의 책', 0, 'Jean·Roe'], ['앞의 글', 0, 'Roe·Doe']]],
  // (the number after the page is a note of 홍길동's paper)
  ['김시험, “재판의 전제성”, 7면[홍길동, 앞의 논문, 각주 9에서 재인용].', [['앞의 논문', 0, '홍길동']]],
];
const noBack = [   // not a note of this paper before this one
  '홍길동, 『헌법학』, 2014, 45면 각주 12.', '주 52시간 근로제를 말한다.', '광주 31번지.', '주 3일 근무.', '아래 각주 77 참조.', '같은 법 제3조.', '앞의 글자를 가리킨다.', 'United States v. Carolene Products Co., 304 U.S. 144, 152, 각주 4.', '위 판결의 각주 4 참조.', '미주 31 참조.',
  '홍길동, 재산권의 구조, 가상대학교 석사학위논문, 2010, 5면.', '이는 앞서 본 바와 같다.', '홍길동, 『헌법학』, 2014, 45면, 각주 12, 각주 13.', '홍길동, 『헌법학』, 2014, 36면 중 각주 30.',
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
  // a slip in the title, cited or registered: a particle, a word, hanja; never another number or part, another's, a year far off, or one of two
  const of = (n, t, more) => rows.push({ ...row, id: 'ART00900001' + n, t, a: ['이검토'], y: '2018', ...more });
  of(0, '국가배상책임의 성립요건에 관한 비교법적 고찰(상)'); of(1, '국가배상책임의 성립요건에 관한 비교법적 고찰(하)'); of(2, '정보공개청구권의 헌법적 근거와 그 한계에 관한 소고'); of(3, '행정조사의 법적 통제와 절차적 권리의 보장 Ⅱ');
  of(4, '지방자치단체의 조례제정권의 헌법적 근거와 그 실질적 한계에 대한 비교 연구'); of(5, '지방자치단체의 조례제정권의 헌법적 근거와 그 실질적 한계에 관한 비교 연구', { y: '2019' });
  assert.equal(await id('국가배상책임의 성립요건에 대한 비교법적 고찰(상)', ['이검토'], '2018'), 'ART009000010');
  assert.equal(await id('국가배상책임의 성립요건에 대한 비교법적 고찰(하)', ['이검토'], '2018'), 'ART009000011');
  assert.equal(await id('국가배상책임의 성립요건에 대한 비교법적 고찰', ['이검토'], '2018'), null);
  assert.equal(await id('情報公開請求權의 憲法的 根據와 그 限界에 대한 소고', ['李檢討'], '2019'), 'ART009000012');
  assert.equal(await id('정보공개청구권의 헌법상 근거와 그 한계에 관한 소고', ['이검토'], ''), 'ART009000012');
  // … nor another country's, or another law's
  of(6, '미국의 자치경찰제도에 관한 헌법적 고찰과 그 시사점'); of(7, '민사소송법상 증거개시제도에 관한 비교법적 고찰과 그 시사점');
  assert.equal(await id('민사소송법상 증거개시제도에 대한 비교법적 고찰과 시사점', ['이검토'], '2018'), 'ART009000017');
  for (const t of ['영국의 자치경찰제도에 관한 헌법적 고찰과 그 시사점', '형사소송법상 증거개시제도에 관한 비교법적 고찰과 그 시사점']) assert.equal(await id(t, ['이검토'], '2018'), null, t);
  for (const [t, by, y] of [['정보공개청구권의 헌법적 근거와 그 한계에 대한 소고', '박다른', '2018'], ['정보공개청구권의 헌법적 근거와 그 한계에 대한 소고', '이검토', '2012'], ['정보공개청구권의 행정법적 근거와 그 의의', '이검토', '2018'],
    ['행정조사의 법적 통제와 절차적 권리의 보장 Ⅰ', '이검토', '2018'], ['지방자치단체의 조례제정권의 헌법적 근거와 그 실질적 한계의 비교 연구', '이검토', '2018']]) assert.equal(await id(t, [by], y), null, t);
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
  // (named again, it is his work, whatever else that note holds; with no name, that note)
  for (const more of ['. 다만 헌재 2004. 10. 21. 2004헌마554는 다르다.', '; 김시험, 헌법, 가상사, 7면.']) for (const [then, want] of [[near, 1], ['위의 책, 60면.', 3]]) assert.equal(await to(book, two, '홍길동, 앞의 책, 50면' + more, then), want, then);
  assert.equal(await to(book, one, '김시험, 위의 책, 3면.', '김시험, 위의 책, 60면.'), 3);
  assert.equal(await to(book, two, '홍길동, 앞의 책, 50면.', '앞의 책(주 3), 60면.'), 3);   // a note asked by its number is that note
  // … 홍길동, 위의 글, right after another's: 홍길동's own last paper; the one before where there is none of his
  assert.equal(await to(one, two, '김시험, “재판의 전제성”, 공법연구 제4집, 2016, 3면.', '홍길동, 위의 글, 81면.'), 2);
  assert.equal(await to(one, '김시험, “재판의 전제성”, 공법연구 제4집, 2016, 3면.', '홍길동, 위의 글, 81면.', '위의 글, 83면.'), 1);
  // … and no other's note, where he is named in none
  assert.equal(await to(book, two, '박다른, 위의 글, 81면.'), 0);
  // a foreign author, by the names of the note; a work whose signs are lost, or that names no journal: his last one, never a note that only points on
  const roe = 'Roe, Jean, “The Limits of Delegation”, 100 Harv. L. Rev. 1 (1987), p. 3.';
  assert.equal(await to(roe, one, 'Roe, 앞의 글, p. 5.', two, 'Jean Roe, 위의 글, p. 7.'), 1);
  assert.equal(await to(roe, one, 'Roe & Doe, 앞의 글, p. 5.'), 0);
  assert.equal(await to(roe, 'Jean Roe, 위의 글, 2017, p. 5.', 'Jean Roe, 위의 글, p. 7.', '이는 재량이다(Doe v. Poe, 2001). Jean Roe, 위의 글, p. 8.', 'Jean Roe, 위의 글, p. 9.'), 1);
  // … a book is what 앞의 글 means only where no paper of his is cited
  assert.equal(await to(one, '홍길동, 『헌법학원론』, 법문사, 2014, 45면.', '홍길동, 앞의 글, 50면.'), 1);
  assert.equal(await to('김시험, “재판의 전제성”, 공법연구 제4집, 2016, 3면.', '홍길동, 『헌법학원론』, 법문사, 2014, 45면.', '홍길동, 앞의 글, 50면.'), 2);
  assert.equal(await to('이에 관해서는Doe교수의 설명이 있다. Jean Doe, Of Laws, 2003, p. 5; 홍길동, ”위임의 한계“, 12면.', two, 'Doe, 앞의 책, p. 7.'), 1);
  for (const lost of ['김시험, 재판의 전제성, 3면 이하.', '김시험 외, ”재판의 전제성,“ 가상법학 제4집, 2016, 3면.', '김시험, 『재판의 전제성』, 가상대학교 석사학위논문, 2016, 3면.']) assert.equal(await to(lost, two, '이검토, 앞의 글, 5면. 이와 달리 김시험은, 이를 부정한다.', '김시험, 앞의 글, 81면.'), 1, lost);
});

// The author named in the lines of a note that stand on the next page
for (const dir of ROOMS) test(dir + ' 다음 면으로 넘어간 각주의 저자', async () => {
  const { Reader } = await import(new URL(dir + '/reader.js', import.meta.url));
  const notes = [[{ no: 1, text: '이에 관한 논의는 많다. 예컨대', run: { col: 0, end: 1 } }], [{ no: 2, text: '홍길동, 앞의 글, 3면.' }]];
  const rd = Object.assign(Object.create(Reader.prototype), { A: { footnotes: (p) => p.data, twoColumns: () => false, noteRest: () => ({ text: '홍길동, “집회의 자유”, 공법연구 제1집 제1호, 2001, 1면.' }) }, lineEnds: () => ({}),
    pages: notes.map((l, n) => ({ n, items: { W: 100, H: 200, data: { notes: l.map((x) => ({ ...x, x0: 10, x1: 90, y0: 100 })), refs: [] } } })) });
  const to = await rd.earlierNote({ kind: 'footnote', no: 2, page: 1 }, { no: 0, by: ['홍길동'], who: ['홍길동'], y: '', book: false }, () => true);
  assert.deepEqual([to?.no, to?.page, /집회의 자유/.test(to?.text)], [1, 0, true]);
});

// Pressed: the file on the shelf as a tab, else its record's sheet, else its title searched
for (const dir of ROOMS) test(dir + ' 책장, 자료 창, 검색의 차례', async () => {
  const at = new URL('./' + dir + '/', import.meta.url), mod = (n) => import(new URL(n + '.js', at));
  const [papers, naming] = await Promise.all(['papers', 'naming'].map(mod));
  const files = [{ id: 'f1', name: '홍길동_집회의 자유와 사전신고.pdf' }, { id: 'f2', name: '허영민_헌법재판의 한계.pdf' }, { id: 'f3', name: '홍길동_재판의 전제성 Ⅰ.pdf' }, { id: 'f4', name: '입법의 한계.pdf' }, { id: 'f5', name: '홍길동_판례의 동향.pdf' }], went = [];
  const { bears } = await mod('kci-match'), box = { isConnected: true, '.link': {} }; let line = '';
  const m = await loadPart(at, ['app-reading.js', 'app-paper-sheet.js'], { papers, naming, kci: await mod('kci'), liveFiles: () => files, isDoc: () => false, stem: (n) => n.replace(/\.pdf$/, ''), hasAuthor: () => true,
    match: { bears, cited: async (w) => { if (line === 'late') await new Promise((ok) => setTimeout(ok, 60)); if (line === 'down') throw new Error('lost'); return w.title === '표현의 자유의 한계' ? { id: 'ART1', t: w.title } : w.title === '판례의 동향' && +w.y === 2018 ? { id: 'ART2', t: w.title, y: 2018 } : null; } }, infoOf: (f) => (f.id === 'f5' ? { date: '2013. 6.' } : null),
    esc: String, setTimeout: (f, ms) => setTimeout(f, ms / 50), sheet: (h) => { went.push(['창', h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()]); return box; }, $: (q, b) => b[q] },
  { expose: ['openCited', 'shelfCopy'], replace: { openFile: (id, o) => went.push(['책장', id, o]), kciSheet: (x) => went.push(['자료', x.id]), relatedSheet: (q, now) => went.push(['검색', q, now]) } });
  const go = async (title, by, live = true, y = '2014') => { went.length = 0; await m.openCited({ title, by, y }, () => live); return went; };
  assert.deepEqual(await go('집회의 자 유와 사전신고', ['홍길동']), [['책장', 'f1', { tab: true }]]);
  assert.deepEqual(await go('집회의 자유와 사전신고', ['洪吉童', '김시험']), [['책장', 'f1', { tab: true }]]);
  assert.deepEqual(await go('집회의 자유와 사전신고', ['박다른']), [['검색', '집회의 자유와 사전신고', true]]);
  assert.deepEqual(await go('표현의 자유의 한계', ['홍길동']), [['자료', 'ART1']]);
  // another's name with the same beginning, another part of a series, no name on either side: never opened as if it were the one
  for (const [t, by] of [['헌법재판의 한계', ['허영']], ['재판의 전제성 Ⅱ', ['홍길동']], ['재판의 전제성', ['홍길동']], ['입법의 한계', ['홍길동']], ['집회의 자유와 사전신고', []]]) assert.deepEqual(await go(t, by), [['검색', t, true]], t);
  assert.equal((await go('재판의 전제성 Ⅰ', ['홍길동']))[0][1], 'f3');
  assert.deepEqual(await go('표현의 자유의 한계', ['홍길동'], false), []);
  // a survey under one title every year: the year cited, when KCI has it; else (a misprint, a reprint, no year, out of reach) the one here
  for (const [y, ...to] of [['2018', '자료', 'ART2'], ['2017', '책장', 'f5'], ['2014', '책장', 'f5'], ['', '책장', 'f5']]) assert.deepEqual((await go('판례의 동향', ['홍길동'], true, y))[0].slice(0, 2), to, y);
  line = 'down'; assert.equal((await go('판례의 동향', ['홍길동'], true, '2018'))[0][1], 'f5'); line = '';
  // the index slow, or out of reach: said as that, never as a paper it does not hold; the sheet closed meanwhile, nothing opens
  const t = '표현의 자유의 한계', wait = ['창', t + ' 검색 중…'];
  line = 'late'; assert.deepEqual(await go(t, ['홍길동']), [wait, ['자료', 'ART1']]);
  box.isConnected = false; assert.deepEqual(await go(t, ['홍길동']), [wait]); box.isConnected = true;
  line = 'down'; assert.deepEqual(await go(t, ['홍길동']), [['창', t + ' 지금은 논문 자료에 닿지 않습니다 · 다시 시도']]);
  line = ''; went.length = 0; await box['.link'].onclick(); assert.deepEqual(went, [['자료', 'ART1']]);
});

// Words of a linked title chosen with the mouse: the click that ends the drawing opens nothing; a press, and Enter, do
for (const dir of ROOMS) test(dir + ' 제목 안의 말을 고르면 열지 않는다', async () => {
  const { Reader } = await import(new URL(dir + '/reader.js', import.meta.url)), went = [];
  const part = () => ({ dataset: {}, classList: { add() {}, toggle() {}, contains: () => false }, removeAttribute() {}, querySelector: () => part() });
  const box = part(), rd = Object.assign(Object.create(Reader.prototype), { o: { onCited: () => {}, onShelf: () => false }, root: part(), $: () => box, noteTrail: [], notePlace() {}, citedGo: () => went.push(1) });
  rd.noteShow({ kind: 'footnote', no: 1, text: '홍길동, “집회의 자유”, 공법연구 제1집 제1호, 2001, 1면.' });
  const link = { dataset: { cited: '0' } }; let held = 0;
  const click = (x, detail = 1, to = '[data-cited]') => { box.onclick({ clientX: x, clientY: 9, detail, preventDefault() { held++; }, target: { closest: (q) => (q.includes(to) ? link : null) } }); return went.length; };
  box.onpointerdown({ clientX: 10, clientY: 9 });
  assert.deepEqual([click(90), click(12), click(0, 0)], [0, 1, 2]);
  // (an address is the browser's to open: kept from it only after words were chosen)
  held = 0; click(12, 1, 'a.case-ln'); assert.equal(held, 0); click(90, 1, 'a.case-ln'); assert.equal(held, 1);
});

// Web addresses as printed, a line's end a space (a whole address, or no link): [note, [what is underlined, where it goes when that is not the same]…]
const G = 'https://www.example.or.kr/';
const web = [
  [`홍길동, “가상의 기사”, 가상신문, ${G}news/12.html.`, [`${G}news/12.html`]],
  [`${G}news/12, 2020. 5. 1. 방문; www.example.go.kr/a_b(2023. 5. 1. 방문)`, [`${G}news/12`, ['www.example.go.kr/a_b', 'http://www.example.go.kr/a_b']]],
  [`(${G}view?id=12&p=3) 참조, <${G}a>, “${G}b”, 「${G}c」`, [`${G}view?id=12&p=3`, `${G}a`, `${G}b`, `${G}c`]],
  [`${G}a에서 볼 수 있다. ${G}b,2023.5.1. 방문`, [`${G}a`, `${G}b`]],
  [`${G}act/E-2.01 2023. 5. 1. 최종방문`, [`${G}act/E-2.01`]],
  // over a line's end, where that is plain
  [`https:// www.example.or.kr/ news/view.html, 2023. 5. 1. 방문.`, [['https:// www.example.or.kr/ news/view.html', `${G}news/view.html`]]],
  [`${G}news/view.do?id= 202305010001 (2023. 5. 1. 방문)`, [[`${G}news/view.do?id= 202305010001`, `${G}news/view.do?id=202305010001`]]],
  [`${G}bill?id=PRC_A1B2C3D4E5F6 G7H8J9, 2023. 5. 1. 방문`, [[`${G}bill?id=PRC_A1B2C3D4E5F6 G7H8J9`, `${G}bill?id=PRC_A1B2C3D4E5F6G7H8J9`]]],
  [`https://www.example. or.kr/a/final- report-2020.pdf.`, [['https://www.example. or.kr/a/final- report-2020.pdf', `${G}a/final-report-2020.pdf`]]],
  // not sure where it ends: none
  [`${G}news/14896 2, 2023. 5. 1. 방문`, []], [`${G}house/226 2’에서`, []], [`${G}supreme. htm`, []], [`${G}board/ view`, []], [`${G}법령/가상법`, []], [`${G}wiki/a_(b c)`, []],
  // more of it stands right after, in Hangul, in brackets or past a dot: the first half alone would open another page
  ...['wiki/n번방 사건, 2023. 5. 1. 방문', 'files/2020년도보고서.pdf 참조', 'wiki/2023년_가상법_개정', '검색/자료', 'wiki/검색엔진, 2023', 'wiki/3·1운동', 'wiki/5·18_기념', 'files/report(1).pdf', 'files/report (1).pdf', 'files/report[1].pdf', 'files/report(최종).pdf', 'files/2023 보고서.pdf', 'view.php?bo[no]=12',
    'wiki/Foo(bar)', 'wiki/Rule_ (law)', 'search?q= 가상법원', 'wiki/ 가상법원 참조', 'wiki/ Federalism, 2023', 'wiki/abc…', 'wiki/abc... 참조', 'list.do?country=de&page=', 'model_rules_'].map((x) => [G + x, []]),
  // a word of the text as well as of the address: none
  ...['news COVID-19 관련 보도', 'news 5/1/2023 방문', 'news and/or', 'news A/B 시험', 'news R&D 사업', 'news Kim/Lee, 3면', 'a. example.org 참조', 'a/b.html pp.12-15', 'a/b A/HRC/22/53'].map((x) => [G + x, []]),
  [`${G}blog/ 2019-05-01-title.html 참조`, [[`${G}blog/ 2019-05-01-title.html`, `${G}blog/2019-05-01-title.html`]]],
  [`${G}a를 보라. ${G}b에서는 ${G}c최종접속일 2023. 5. 1. ${G}d참조. ${G}e/ 참조, ${G} 누리집`, ['a', 'b', 'c', 'd', 'e/', ''].map((x) => G + x)],
  [`${G}list.do?no=12&word= (검색일: 2023. 5. 1.), ${G}view?id=12(2023. 5. 1. 방문).`, [`${G}list.do?no=12&word=`, `${G}view?id=12`]],
  // what comes next is not of it
  [`${G}a 2023. 5. 1. 방문`, [`${G}a`]], [`${G}a, ${G}b`, [`${G}a`, `${G}b`]], [`${G}a ${G}b`, [`${G}a`, `${G}b`]], [`${G}a. 홍길동`, [`${G}a`]],
  // no address of the web: a program, a user's name in it, a machine of one's own
  ['javascript:alert(1), data:text/html,1, file:///C:/a.pdf, ftp://example.or.kr/a', []], ['https://www.example.or.kr@evil.example/a', []], ['http://user:pw@example.or.kr/', []],
  ['http://localhost/a, http://127.0.0.1/a, http://192.168.0.1/, http://[::1]/a, http://printer.local/a, http://intranet/a', []], [`${G}%zz`, []], ['a@www.example.or.kr', []],
];
const numbered = [
  ['가상법 일부개정법률안(홍길동의원 대표발의, 의안번호 2108015).', ['2108015', 'https://opinion.lawmaking.go.kr/gcom/nsmLmSts/out/2108015/detailRP']],
  ['의안번호: 제2210730호', ['2210730', 'https://opinion.lawmaking.go.kr/gcom/nsmLmSts/out/2210730/detailRP']],
  ['의안번호 210801, 의안번호 21080155, 의안번호 1908015', null],
  ['United States v. Carolene Products Co., 304 U.S. 144, 152 (1938).', ['304 U.S. 144', 'https://www.govinfo.gov/content/pkg/USREPORTS-304/pdf/USREPORTS-304-144.pdf']],
  ['384 U.S.436 (1966)', ['384 U.S.436', 'https://www.govinfo.gov/content/pkg/USREPORTS-384/pdf/USREPORTS-384-436.pdf']],
  ['590 U.S. 1 (2020), 42 U.S.C. 1983, cert. denied, 520 U.S. 1210; cert denied 520 U.S. 1210; cert. granted, 520 U.S. 1210', null],
  ['약 10 US 100달러, 500 US 100 companies, G20 US 2019, 2020', null],
  ['378 US 184 (1964)', ['378 US 184', 'https://www.govinfo.gov/content/pkg/USREPORTS-378/pdf/USREPORTS-378-184.pdf']],
  ['BVerfGE 122, 63 (89 f.).', ['BVerfGE 122, 63', 'https://www.servat.unibe.ch/dfr/bv122063.html']],
  ['BVerfGE 122, 63; 12, 45면', ['BVerfGE 122, 63', 'https://www.servat.unibe.ch/dfr/bv122063.html']],
  ['BVerfGE 3, 377, 381; 18, 241, 255; 홍길동, 3, 5면', ['BVerfGE 3, 377', 'https://www.servat.unibe.ch/dfr/bv003377.html'], ['18, 241', 'https://www.servat.unibe.ch/dfr/bv018241.html']],
];
for (const dir of ROOMS) {
  const { Reader } = await import(new URL(dir + '/reader.js', import.meta.url)), { noteLinks } = await import(new URL(dir + '/reader-cite.js', import.meta.url)), { linkCases } = await import(new URL(dir + '/cases.js', import.meta.url));
  const urls = (t, cut) => noteLinks(t, 45, cut).filter((x) => x.url).sort((a, b) => a.i - b.i).map((x) => [t.slice(x.i, x.i + x.len), x.url]);
  test(dir + ' 각주의 주소', () => { for (const [note, want] of web) assert.deepEqual(urls(note), want.map((w) => (Array.isArray(w) ? w : [w, w])), note); });
  test(dir + ' 각주의 번호: 의안, 미국·독일 판례', () => { for (const [note, ...want] of numbered) assert.deepEqual(urls(note), want[0] ? want : [], note); });
  test(dir + ' 끊긴 각주의 끝 주소와 스캔한 글의 주소는 잇지 않는다', () => {
    assert.deepEqual(urls(`${G}a, ${G}news/12`, 1), [[`${G}a`, `${G}a`]]); assert.equal(urls(`${G}news/12.`, 1).length, 1);
    assert.deepEqual(noteLinks(`${G}a; 의안번호 2108015; 304 U.S. 144; 법제처 25-0393`, 3, 2), []);
  });
  test(dir + ' 각주 창에서는 브라우저가 여는 진짜 링크, 다른 링크는 그대로', () => {
    const note = `홍길동, “집회의 자유와 사전신고”, 공법연구 제1집 제1호, 2001, 1면; 헌재 2009. 9. 24. 2008헌가25; ${G}view?a=1&b=2; 홍길동, 앞의 글, 3면.`;
    const html = linkCases(note, 'paper', null, '', '', noteLinks(note, 9));
    assert.ok(html.includes(`<a class="case-ln" href="${G}view?a=1&amp;b=2" target="_blank" rel="noopener noreferrer" draggable="false">${G}view?a=1&amp;b=2</a>`), html);
    assert.deepEqual([...html.matchAll(/<span class="case-ln"[^>]* data-(\w+)="[^>]*>(.*?)<\/span>/g)].map((m) => [m[1], m[2]]), [['cited', '집회의 자유와 사전신고'], ['case', '2008헌가25'], ['cited', '앞의 글']]);
  });
  test(dir + ' 줄 끝에서 끊긴 주소는 각주 창에 이어진 글자로 보이고 복사된다', () => {
    const part = () => ({ dataset: {}, classList: { add() {}, toggle() {}, contains: () => false }, removeAttribute() {}, querySelector: (q) => (q === '.note-t' ? body : part()) }), body = {}, box = part();
    const v = { kind: 'footnote', no: 3, page: 0, text: `가상청, ${G}archives/publicat ions-2022/rule.pdf, 3면; 304 U.S. 144.` };
    Object.assign(Object.create(Reader.prototype), { o: {}, root: part(), $: () => box, noteTrail: [], notePlace() {} }).noteShow(v);
    assert.equal(v.copy, `가상청, ${G}archives/publications-2022/rule.pdf, 3면; 304 U.S. 144.`); assert.equal(body.innerHTML.replace(/<[^>]+>/g, ''), v.copy);
    assert.equal(body.innerHTML.match(/<a /g).length, 2);
  });
  // (Safari may block a window opened once the wait for a second tap is over)
  test(dir + ' 지면의 주소를 누르면 그 각주의 창이 열리고 새 창은 열지 않는다', async () => {
    globalThis.document ||= { hidden: false, addEventListener() {}, removeEventListener() {} };
    const shown = [], had = globalThis.open, text = `가상청, ${G}a 참조.`; let opened = 0; globalThis.open = () => { opened++; };
    try {
      const notes = [{ no: 4, text: '홍길동, 앞의 글, 3면.', x0: 1, x1: 9, y0: 8 }, { no: 5, text, x0: 1, x1: 9, y0: 9 }];
      const rd = Object.assign(Object.create(Reader.prototype), { o: {}, A: { footnotes: () => ({ notes, refs: [] }) }, lineEnds: () => ({}), pages: [{ n: 0, items: { W: 10, H: 10 } }], hidePop() {}, noteShow: (v) => shown.push([v.kind, v.no, v.page, v.text]) });
      await rd.printedGo({ kind: 'cited', url: `${G}a`, no: 5, page: 0 }, 5, 9);
    } finally { globalThis.open = had; }
    assert.deepEqual(shown, [['footnote', 5, 0, text]]); assert.equal(opened, 0);
  });

  // 법제처's interpretations: a link only once the text itself was read, of that number and, where one is printed, that day
  test(dir + ' 법제처 해석례는 번호와 날이 맞을 때만', async () => {
    const at = new URL('./' + dir + '/', import.meta.url), kv = new Map();
    const head = (no, day, seq = '900001') => `---\n안건명: 가상시 - 가상시설의 범위(「가상법」 제3조 관련)\n법령해석례일련번호: '${seq}'\n${day ? `회신일자: '${day}'\n` : ''}안건번호: ${no}\n질의기관명: 가상시\n---\n\n# 가상시 - 가상시설의 범위\n`;
    const files = { '0000/24-0101.md': head('24-0101') + '\n## 질의요지\n\n가상시설에 창고가 포함되는지?\n\n## 회답\n\n포함됩니다.\n', '2024/24-0101.md': head('24-0101', '2024-05-02'), '2023/23-0101.md': head('23-0101', '2023-05-02', '900003') };
    const fetch = async (u) => { const f = files[String(u).split('/interpretation-kr/main/kr/')[1]]; return f ? { ok: true, status: 200, text: async () => f } : { ok: false, status: 404 }; };
    const rules = await loadPart(at, 'rules.js', { store: { get: async (_, k) => kv.get(k), put: async (_, k, v) => { kv.set(k, v); } }, linkCases: (x) => x, fetch, navigator: { onLine: true } });
    const ask = (t) => noteLinks(t, 3).filter((x) => x.ask).map((x) => [t.slice(x.i, x.i + x.len), x.ask.date]);
    assert.deepEqual(ask('법제처 2024. 5. 2. 회신 24-0101 해석례 참조.'), [['24-0101', '2024. 5. 2.']]);
    const from = performance.now(); assert.deepEqual(ask('법제처 ' + '2024. 5. 2 '.repeat(24) + '참조'), []); assert.ok(performance.now() - from < 100, 'at once, however many days follow');
    assert.deepEqual(ask('법제처 2024. 5. 2. 해석, 24-0101; 법제처 안건번호 24-0102(2024. 6. 3.)'), [['24-0101', '2024. 5. 2.'], ['24-0102', '2024. 6. 3.']]);
    for (const t of ['법제처 2024. 5. 2. 의견제시 24-0101', '법제처 24-0101 의견제시', '법제처 의견 24-0101', '법제처 24-0101(2024. 5.)', '법제처 24-01012', '국토교통부 24-0101']) assert.deepEqual(ask(t), [], t);
    const name = async (no, date = '') => (await rules.interp({ no, date }))?.seq || null;
    assert.equal(await name('24-0101'), '900001'); assert.equal(await name('24-0101', '2024. 5. 2.'), '900001');
    assert.equal(await name('24-0101', '2024. 5. 3.'), null); assert.equal(await name('24-0101', '2023. 5. 2.'), null); assert.equal(await name('24-0109'), null);
    assert.equal(await name('23-0101', '2023. 5. 2.'), null);   // (its text is not there)
    const text = rules.view({ date: '2024. 5. 2.', ...await rules.open('expc', { no: '24-0101', seq: '900001' }) });
    for (const part of ['안건번호 24-0101 · 질의 가상시 · 2024. 5. 2. 회신', '가상시설에 창고가 포함되는지?', '포함됩니다.']) assert.ok(text.includes(part), part);
    kv.clear(); assert.equal(await rules.open('expc', { no: '24-0101', seq: '900002' }), null, 'another answer of the same number');

    // the lines of the law screens open it here; one without a number of that form, at 국가법령정보센터 as before
    const { lawRow } = await loadPart(at, 'app-law-screens.js', { esc: (x) => String(x), moleg: { page: { expc: (q) => 'https://www.law.go.kr/' + q } }, rules });
    const row = { seq: '900001', title: '가상시설의 범위', no: '24-0101 · 24-0102', nos: ['24-0101', '24-0102'], asker: '가상시', date: '2024. 5. 2.' };
    assert.match(lawRow.expc(row), /^<button [^>]*data-rule="expc:900001"><b>가상시설의 범위<\/b><span>안건번호 24-0101 · 24-0102 · 질의 가상시 · 2024\. 5\. 2\. 회신<\/span><\/button>$/);
    assert.match(lawRow.expc({ ...row, no: '', nos: [] }), /^<a [^>]*href="https:\/\/www\.law\.go\.kr\/900001" target="_blank"/);

    // in the note: no link until the text was read; then the same press as the other links
    const v = { kind: 'footnote', no: 3, text: '법제처 24-0101; 법제처 24-0109.' }, body = {}, drawn = [], seen = [];
    const rd = Object.assign(Object.create(Reader.prototype), { o: { interp: rules.interp, onInterp: (r) => seen.push(r.name) }, pages: [{ tl: {}, casesSrc: 'x', flat: '법제처 24-\n0101' }, { tl: {}, casesSrc: 'x', flat: '가상법' }, {}], casesFor: (p, src, again) => drawn.push([p.flat, again]), noteView: v, $: () => body });
    assert.equal(rd.noteHtml(v), v.text);
    for (let k = 0; k < 40 && !body.innerHTML; k++) await new Promise((ok) => setTimeout(ok, 5));
    assert.match(body.innerHTML, /^법제처 <span class="case-ln"[^>]*data-cited="0">24-0101<\/span>; 법제처 24-0109\.$/); assert.deepEqual(drawn, [['법제처 24-\n0101', true]], 'the pages it is not on are left as they are');
    await rd.citedGo(v, { dataset: { cited: '0' } }); assert.deepEqual(seen, ['가상시 - 가상시설의 범위(「가상법」 제3조 관련)']);
  });

  // a judgment pressed in a paper stands at the words the paper took from it: those by that number first
  test(dir + ' 판결은 논문이 옮긴 대목에서 열린다', async () => {
    const { placesOf } = await import(new URL(dir + '/quoted.js', import.meta.url));
    const one = '가상시설을 설치한 사람이 이용자의 안전을 위하여 필요한 조치를 다하였는지는 그 시설의 성질과 이용 상황을 함께 살펴 구체적으로 판단하여야 한다', two = '손해를 입은 사람에게도 잘못이 있으면 배상액을 정할 때에 그 정도를 참작하되 그 비율은 형평의 원칙에 비추어 정하여야 한다';
    const fill = '이 글은 지어낸 시험용 글이다. '.repeat(30), judgment = `[1] ${two}.\n[2] ${one}. 가상시설에 관한 법률 제12조 제3항에 의하여 그러하다.`;
    const broken = (t) => t.replace(/(.{17})/g, '$1\n').replace('안전', '안 전');   // (as a page breaks its lines, a word with it)
    const body = `법원은 “${broken(one)}”고 한다.3) ${fill}“${broken(two)}”고도 한다.4) ${fill}`, notes = '3) 대법원 2031. 1. 2. 선고 2030다1 판결.\n4) 위 2030다1 판결.\n', page = `${body}\n${notes}`;
    const at = (n) => page.split('2030다1', n).join('2030다1').length, first = (said) => placesOf(said, judgment).map((x) => x.parts.map(([a, b]) => judgment.slice(a, b)).join('…'));
    assert.deepEqual(first({ text: page, at: at(1) }), [one, two]);
    assert.deepEqual(first({ text: page, at: at(2) }), [two], 'the other is far from it');
    // pressed in the note's box, whose words the page may not have yet
    const rd = Object.assign(Object.create(Reader.prototype), { pages: [{ flat: body }] });
    assert.deepEqual(first(rd.saidIn({ kind: 'footnote', no: 4, text: '위 2030다1 판결.', page: 0 })), [two]); assert.equal(rd.saidIn({ kind: 'court', no: '2030다1' }), undefined);
    // something left out in the middle: one place, in two parts; elsewhere on the page: found all the same
    assert.deepEqual(first({ text: `“${one.slice(0, 40)} … ${one.slice(44)}” ${fill}${fill}2030다1`, at: 1e4 }), [`${one.slice(0, 40).trim()}…${one.slice(44).trim()}`]);
    // words any two texts share are no passage: a law and its article, a day and a number, fewer than 24 letters
    for (const t of ['가상시설에 관한 법률 제12조 제3항에 의하여 그러하다', `${one.slice(0, 28)} 2030다1`, fill]) assert.deepEqual(first({ text: t, at: 0 }), [], t);
    assert.deepEqual(placesOf({ text: '대법원 2031. 1. 2. 선고 2030다1 전원합의체 판결 참조', at: 0 }, '대법원 2031. 1. 2. 선고 2030다1 전원합의체 판결 참조'), []);
    // (the paper writes the word in 漢字: the mark begins with a whole word, not with what is left of that one)
    assert.deepEqual(placesOf({ text: `違法性은 ${one} 2030다1`, at: 0 }, `위법성은 ${one}.`).map((x) => x.parts), [[[5, 5 + one.length]]]);
  });

  test(dir + ' 각주에서 누른 판결과 결정은 그 각주의 말을 가지고 열린다', async () => {
    const part = () => ({ dataset: {}, classList: { add() {}, toggle() {}, contains: () => false }, removeAttribute() {}, querySelector: () => part(), append() {} }), box = part(), went = [], stood = [], d = { no: '2030다1', courtName: '대법원', date: '2031. 1. 2.', reason: '', decision: '' };
    const rd = Object.assign(Object.create(Reader.prototype), { o: { courtCase: async () => d, decision: async () => ({ no: '2030헌마1', src: 'x' }) }, pages: [{ flat: '가상의 본문' }], root: part(), $: () => box, noteTrail: [], notePlace() {}, reasoningPanel() {}, noteForward: (to) => went.push(to), standAtSaid: (_, v) => stood.push(v.said?.text) });
    rd.noteShow({ kind: 'footnote', no: 7, page: 0, text: '대법원 2031. 1. 2. 선고 2030다1 판결; 헌재 2031. 1. 2. 2030헌마1.' });
    for (const k of ['court', 'case']) box.onclick({ detail: 0, target: { closest: (q) => (q.includes(`[data-${k}]`) ? { dataset: { [k]: '1' } } : null) } });
    assert.deepEqual(went.map((x) => [x.kind, x.said.text.startsWith('가상의 본문\n7) 대법원'), x.said.at]), [['court', true, 7], ['case', true, 7]]);
    const body = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    for (const [fill, v] of [['courtFill', went[0]], ['caseFill', went[1]]]) { rd.noteView = v; await rd[fill](v, {}, body); }
    assert.deepEqual(stood, went.map((x) => x.said.text));
  });

  // the same on the screen: marked, the place by the number pressed in view, the whole text opened where it alone has the words
  test(dir + ' 옮긴 대목을 칠하고 그 자리를 보인다', async () => {
    const { show } = await import(new URL(dir + '/quoted.js', import.meta.url)), had = { ...globalThis }, was = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
    const a = '가상시설을 설치한 사람은 이용자의 안전을 위하여 필요한 조치를 모두 다하였는지를 스스로 밝혀야 할 책임을 진다', b = '손해를 입은 사람에게도 잘못이 있으면 배상액을 정할 때에 그 정도를 참작하되 비율은 형평의 원칙에 비추어 정한다', c = '가상시장은 신고를 받은 날부터 이레 안에 그 수리 여부를 신고한 사람에게 서면으로 알려 주어야 할 의무가 있다';
    const far = '이 글은 지어낸 시험용 글이다. '.repeat(60), marks = new Map(), top = 100, said = (text) => ({ text, at: text.length }), both = said(`“${a}” ${far.slice(0, 300)}“${b}” 2030다1`);
    // (a box where each paragraph is 1000 high, seen from the third of its own scrolling)
    const box = ({ safari = false, scroll = 0 } = {}) => {
      const sc = { isConnected: true, scrollTop: scroll, clientHeight: 400, heard: {}, shift: 0, closest: (q) => (q.includes('.note-t') ? sc : null), getBoundingClientRect: () => ({ top }), addEventListener: (e, fn) => { sc.heard[e] = fn; },
        prepend: (x) => { sc.bar = x; sc.shift = 36; }, querySelectorAll: (q) => (q === 'p' ? ps : open), querySelector: () => fold };
      const p = (t, i, inFold) => { const x = { closest: (q) => (inFold && q === 'details' ? fold : null), getBoundingClientRect: () => ({ top: top + sc.shift + i * 1000 - sc.scrollTop, bottom: top + sc.shift + (i + 1) * 1000 - sc.scrollTop }) }; x.words = { data: t, parentElement: x }; return x; };
      const open = [`[1] ${a}.`, `[2] ${b}.`].map((t, i) => p(t, i)), fold = { open: false, fill() { ps.push(...this.querySelectorAll()); }, querySelectorAll: () => (fold.ps ||= [p('주문과 이유', 2, true), p(`나아가 ${c}.`, 3, true)]) }, ps = [...open];
      Object.defineProperty(globalThis, 'CSS', { configurable: true, value: { highlights: marks, supports: () => !safari } });
      return Object.assign(sc, { fold });
    };
    Object.assign(globalThis, { NodeFilter: { SHOW_TEXT: 4 }, StaticRange: class { constructor(x) { Object.assign(this, x); } }, Highlight: class { constructor(...r) { this.words = r.map((x) => x.startContainer.data.slice(x.startOffset, x.endOffset)); } }, requestAnimationFrame: (fn) => setTimeout(fn),
      document: { createTreeWalker: (e) => { let i = 0; return { nextNode() { this.currentNode = e.words; return !i++; } }; }, createRange: () => ({ setStart(n) { this.n = n; }, setEnd() {}, getBoundingClientRect() { return this.n.parentElement.getBoundingClientRect(); } }),
        createElement: () => ({ children: [{}, {}, {}] }) } });
    try {
      const d = { reason: `주문과 이유\n나아가 ${c}.` };
      // both of the open part's: the one by the number pressed first, counted down the text
      let sc = box(); await show(sc, d, said(`“${a}” ${far}“${b}” 2030다1`)); assert.deepEqual([sc.scrollTop, marks.get('cs-said').words.at(-1), sc.bar], [1000 - 100, b, undefined]);
      sc = box(); await show(sc, d, both);
      const [count, back, next] = sc.bar.children; assert.equal(count.textContent, '논문과 같은 대목 2/2'); assert.equal(sc.scrollTop, 1000 + 36 - 100); assert.deepEqual(marks.get('cs-said').words.slice(-2).sort(), [a, b]);
      back.onclick(); assert.deepEqual([count.textContent, sc.scrollTop], ['논문과 같은 대목 1/2', 36 - 100]); next.onclick(); next.onclick(); assert.equal(count.textContent, '논문과 같은 대목 1/2'); assert.equal(sc.fold.open, false);
      sc = box(); await show(sc, d, said(`“${b}” ${far.slice(0, 300)}“${a}” 2030다1`)); assert.deepEqual([sc.bar.children[0].textContent, sc.scrollTop], ['논문과 같은 대목 1/2', 36 - 100]);
      // in the closed whole text alone: it opens there
      sc = box(); await show(sc, d, said(`“${c}” 2030다1`)); assert.deepEqual([sc.fold.open, sc.scrollTop, marks.get('cs-said').words.at(-1)], [true, 3000 - 100, c]);
      // nothing in common, or already moved by hand: where it was; on Safari too, the bar pushes nothing
      sc = box(); await show(sc, d, said(far)); assert.deepEqual([sc.scrollTop, sc.fold.open, sc.bar], [0, false, undefined]);
      sc = box(); { const done = show(sc, d, said(`“${b}” 2030다1`)); sc.heard.touchstart(); await done; } assert.equal(sc.scrollTop, 0);
      sc = box({ safari: true, scroll: 300 }); await show(sc, d, both); assert.equal(sc.scrollTop, 336);
      sc = box({ scroll: 300 }); await show(sc, d, both); assert.equal(sc.scrollTop, 300);
      // opened from an answer: the words asked, wherever they stand in what is open, and nothing moves
      sc = box(); await show(sc, d, { words: /조치를\s*모두|형평의\s*원칙|이레\s*안/g }); assert.deepEqual([marks.get('cs-said').words.slice(-2), sc.scrollTop, sc.fold.open, sc.bar], [['조치를 모두', '형평의 원칙'], 0, false, undefined]);
    } finally {
      for (const k of ['NodeFilter', 'StaticRange', 'Highlight', 'requestAnimationFrame', 'document']) if (k in had) globalThis[k] = had[k]; else delete globalThis[k];
      if (was) Object.defineProperty(globalThis, 'CSS', was); else delete globalThis.CSS;
    }
  });
}

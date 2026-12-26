// 참고문헌·각주: reading the app's own citation lines back, footnote forms, the 참고문헌 list, RIS and BibTeX round trips
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { risParse, bibtexParse } from './lib-refread.mjs';
const dirs = ['site/shelf', '../1502', '../0608'].filter((d) => fs.existsSync(new URL(d + '/refs.js', import.meta.url)));
for (const dir of dirs) {
  const R = await import(new URL(dir + '/refs.js', import.meta.url));
  const X = await import(new URL(dir + '/refexport.js', import.meta.url));
  const LINES = {
    article: '김서연·박민재, "허위사실공표죄에서 ‘사실’과 ‘의견’의 구별", 『헌법학연구』 제31권 제2호, 한국헌법학회, 2025, 133-160면.',
    jip: '이공법, "행정조사의 한계 - 영장주의를 중심으로 -", 『공법연구』 제50집 제3호, 한국공법학회, 2022, 153-187면.',
    issueOnly: '최행정, "처분사유의 추가·변경", 『행정법연구』 제68호, 행정법이론실무학회, 2022, 1-30면.',
    noIssue: '정미상, "권호를 모르는 글", 『법학논총』, 어느대학교 법학연구소, 2019.',
    book: '성낙인, 『헌법학』, 제24판, 법문사, 2024.',
    thesis: '한박사, "선거범죄 조사권의 헌법적 한계", 서울대학교 박사학위논문, 2020.',
    court: '대법원 2022. 3. 17. 선고 2021도4472 전원합의체 판결',
    order: '대법원 2006. 3. 16.자 2005마1078 결정',
    lower: '서울고등법원 2019. 5. 30. 선고 2018노3606 판결',
    cc: '헌재 2021. 2. 25. 2018헌바223등, 판례집 33-1, 123',
    ccBare: '헌재 2004. 10. 21. 2004헌마554',
    law: '공직선거법 제250조 제1항 (판본 시행일 2026. 1. 1.)',
    oldLaw: '구 공직선거법(2015. 12. 24. 법률 제13617호로 개정되기 전의 것) 제250조 제1항',
    bill: '「공직선거법 일부개정법률안」(김영배 의원 대표발의, 의안번호 2222931, 2026. 11. 18.)',
  };
  const rec = Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, R.parse(v)]));

  test(dir + ' reads the app\'s citation lines back into their parts', () => {
    assert.deepEqual([rec.article.type, rec.article.authors, rec.article.journal, rec.article.volume, rec.article.issue, rec.article.publisher, rec.article.year, rec.article.pages],
      ['article', ['김서연', '박민재'], '헌법학연구', '31', '2', '한국헌법학회', '2025', { first: 133, last: 160 }]);
    assert.equal(rec.article.title, '허위사실공표죄에서 ‘사실’과 ‘의견’의 구별');
    assert.deepEqual([rec.jip.volume, rec.jip.volWord, rec.jip.issue], ['50', '집', '3']);
    assert.equal(rec.jip.title, '행정조사의 한계 - 영장주의를 중심으로 -');
    assert.deepEqual([rec.issueOnly.volume, rec.issueOnly.issue], [undefined, '68']);
    assert.deepEqual([rec.noIssue.type, rec.noIssue.journal, rec.noIssue.year], ['article', '법학논총', '2019']);
    assert.deepEqual([rec.book.type, rec.book.title, rec.book.edition, rec.book.publisher, rec.book.year], ['book', '헌법학', '제24판', '법문사', '2024']);
    assert.deepEqual([rec.thesis.type, rec.thesis.school, rec.thesis.degree], ['thesis', '서울대학교', '박사']);
    assert.deepEqual([rec.court.type, rec.court.court, rec.court.date, rec.court.no, rec.court.enbanc, rec.court.kindWord], ['case', '대법원', '2022. 3. 17.', '2021도4472', true, '판결']);
    assert.deepEqual([rec.order.kindWord, rec.order.by, rec.order.no], ['결정', '자', '2005마1078']);
    assert.equal(rec.lower.court, '서울고등법원');
    assert.deepEqual([rec.cc.type, rec.cc.date, rec.cc.no, rec.cc.joined, rec.cc.reporter], ['ccase', '2021. 2. 25.', '2018헌바223', true, '판례집 33-1, 123']);
    assert.deepEqual([rec.ccBare.no, rec.ccBare.joined, rec.ccBare.reporter], ['2004헌마554', false, '']);
    assert.deepEqual([rec.law.type, rec.law.law, rec.law.article, rec.law.old], ['statute', '공직선거법', '제250조 제1항', false]);
    assert.deepEqual([rec.oldLaw.old, rec.oldLaw.oldNote, rec.oldLaw.article], [true, '2015. 12. 24. 법률 제13617호로 개정되기 전의 것', '제250조 제1항']);
    assert.deepEqual([rec.bill.type, rec.bill.title, rec.bill.no, rec.bill.date, rec.bill.by], ['bill', '공직선거법 일부개정법률안', '2222931', '2026. 11. 18.', '김영배 의원 대표발의']);
  });
  test(dir + ' a line it cannot read stays whole, never half-read', () => {
    for (const line of ['어느 PDF의 제목, 출처 미상, 12쪽', '관습헌법', '2021도4472', '']) {
      const r = R.parse(line);
      assert.equal(r.type, 'misc');
      assert.equal(R.full(r), line);
    }
    // a thesis the older lines wrote in book brackets is still a thesis, and is written the usual way
    const old = R.parse('한박사, 『선거범죄 조사권의 헌법적 한계』, 서울대학교 박사학위논문, 2020.');
    assert.equal(old.type, 'thesis');
    assert.equal(R.full(old), LINES.thesis);
  });
  test(dir + ' writes each back as it was (the law card\'s own note aside)', () => {
    for (const k of ['article', 'jip', 'issueOnly', 'noIssue', 'book', 'thesis', 'court', 'order', 'lower', 'cc', 'ccBare', 'oldLaw', 'bill']) assert.equal(R.full(rec[k]), LINES[k], k);
    for (const line of [LINES.law, '공직선거법 제250조 제1항 (2026. 1. 1. 시행)', '공직선거법 제250조 제1항 (2027. 1. 1. 시행 예정)']) assert.equal(R.full(R.parse(line)), '공직선거법 제250조 제1항');   // (the older notes of the app's own too)
  });
  test(dir + ' a pinpoint replaces the span in a footnote; the list keeps the span', () => {
    assert.equal(R.full(rec.article, { pin: '137' }), '김서연·박민재, "허위사실공표죄에서 ‘사실’과 ‘의견’의 구별", 『헌법학연구』 제31권 제2호, 한국헌법학회, 2025, 137면.');
    assert.match(R.full(rec.article, { pin: '137-138', list: true }), /133-160면\.$/);
    assert.equal(R.full(rec.book, { pin: '120' }), '성낙인, 『헌법학』, 제24판, 법문사, 2024, 120면.');
    assert.equal(R.full(rec.cc, { pin: '130' }), '헌재 2021. 2. 25. 2018헌바223등, 판례집 33-1, 123, 130');
    assert.equal(R.full(rec.article, { pin: '137', style: { journal: '「」', page: '쪽' } }), '김서연·박민재, "허위사실공표죄에서 ‘사실’과 ‘의견’의 구별", 「헌법학연구」 제31권 제2호, 한국헌법학회, 2025, 137쪽.');
    assert.match(R.full(rec.article, { style: { journal: 'none', page: 'none' } }), /", 헌법학연구 제31권 제2호, 한국헌법학회, 2025, 133-160\.$/);
  });
  test(dir + ' a work is cited with all its authors, and by the first when it is cited again; a year alone, written 2016., is the year', () => {
    const r = R.parse('홍길동·김가상·이가상·박가상, "가상 제도의 연구", 『가상법학』 제3권 제1호, 한국가상법학회, 2016., 65면.', 'PDF');
    assert.deepEqual([r.year, r.publisher, r.pin], ['2016', '한국가상법학회', '65']);
    assert.equal(R.full(r), '홍길동·김가상·이가상·박가상, "가상 제도의 연구", 『가상법학』 제3권 제1호, 한국가상법학회, 2016, 65면.');
    assert.equal(R.short(r, { note: 3, pin: '70' }), '홍길동 외, 앞의 글(주 3), 70면.');
  });
  test(dir + ' double quotation marks inside a quoted title become single ones', () => {
    const r = R.parse('김갑, ""공표"의 의미", 『법조』 제73권 제2호, 법조협회, 2024, 1-20면.');
    assert.equal(R.full({ ...rec.article, title: '"공표"의 의미' }).includes('"‘공표’의 의미"'), true);
    assert.equal(R.innerQuotes("''관습헌법''의 효력"), '‘관습헌법’의 효력');
    assert.ok(r);
  });
  test(dir + ' later footnotes: 위의 글, 앞의 글(주 N), 앞의 책, and the year when one author has two works', () => {
    const other = R.parse('김서연·박민재, "후보자 토론회 발언과 공표", 『공법연구』 제49집 제1호, 한국공법학회, 2020, 1-25면.');
    const notes = R.footnotes([
      { rec: rec.article, pin: '137' }, { rec: rec.article, pin: '140' }, { rec: rec.book, pin: '120' }, { rec: rec.article, pin: '141-142' },
      { rec: rec.court }, { rec: rec.court }, { rec: rec.cc, pin: '130' }, { rec: rec.book }, { rec: rec.court, pin: '' }, { rec: rec.cc, pin: '131' }, { rec: rec.oldLaw }, { rec: rec.oldLaw },
    ]);
    assert.equal(notes[0], R.full(rec.article, { pin: '137' }));
    assert.equal(notes[1], '위의 글, 140면.');
    assert.equal(notes[3], '김서연·박민재, 앞의 글(주 1), 141-142면.');
    assert.equal(notes[4], LINES.court);
    assert.equal(notes[5], '위 2021도4472 전원합의체 판결');
    assert.equal(notes[7], '성낙인, 앞의 책(주 3).');
    assert.equal(notes[8], '대법원 2021도4472 전원합의체 판결');
    assert.equal(notes[9], '헌재 2018헌바223등, 판례집 33-1, 123, 131');
    assert.equal(notes[10], LINES.oldLaw); assert.equal(notes[11], LINES.oldLaw);   // (a statute is written again as it is)
    const two = R.footnotes([{ rec: rec.article }, { rec: other }, { rec: rec.article, pin: '150' }, { rec: other, pin: '3' }]);
    assert.equal(two[2], '김서연·박민재, 앞의 글(2025)(주 1), 150면.');
    assert.equal(two[3], '김서연·박민재, 앞의 글(2020)(주 2), 3면.');
    assert.equal(R.footnotes([{ rec: rec.article }, { rec: rec.article }], { start: 5 })[1], '위의 글.');
    const west = R.parse('John Hart Ely, 『Democracy and Distrust』, Harvard University Press, 1980.');
    assert.equal(R.short(west, { note: 2, pin: '73' }), 'Ely, 앞의 책(주 2), 73면.');
  });
  test(dir + ' a shelf paper known by its author and title alone is cited again as 앞의 글, its page once; words typed before a quotation are no author', () => {
    const line = '이검토, "입법 형성의 자유와 그 한계"', bare = R.parse(line, 'PDF'), paged = R.parse(line + ', 12면', 'PDF');
    assert.deepEqual(R.footnotes([{ rec: bare }, { rec: rec.court }, { rec: paged, pin: paged.pin }, { rec: bare }]), [line + '.', LINES.court, '이검토, 앞의 글(주 1), 12면.', '위의 글.']);
    assert.equal(R.footnotes([{ rec: paged, pin: paged.pin }])[0], line + ', 12면.');
    assert.deepEqual(R.bibliography([bare, paged]).map((g) => [g.name, g.items.map((x) => x.text)]), [['논문', [line + '.']]]);
    const club = R.parse('가나 공법학회, "학회 자료집"', 'PDF'); assert.deepEqual(R.footnotes([{ rec: club }, { rec: rec.court }, { rec: club, pin: '2' }]).pop(), '가나 공법학회, 앞의 글(주 1), 2면.');
    for (const own of ['이에 대해서는, "명확성 원칙", 3면', '"제목만 있는 자료", 3면', '예컨대, "명확성 원칙", 3면', '반대, "명확성 원칙"']) { const r = R.parse(own); assert.equal(r.type, 'misc'); assert.deepEqual(R.footnotes([{ rec: r, pin: r.pin }, { rec: r, pin: r.pin }]), [own, own]); }
  });
  test(dir + " a law's name typed in 「 」 keeps them in a footnote; the list and the app's own lines have none, and it is the same law", () => {
    for (const [typed, list] of [['「행정소송법」 제27조', '행정소송법 제27조'], ['｢행정소송법｣ 제27조', '행정소송법 제27조'], ['구 「행정소송법」 제27조', '구 행정소송법 제27조'], ['「행정소송법」', '행정소송법']]) {
      const r = R.parse(typed), own = R.parse(list, '법령');
      assert.deepEqual([r.type, R.full(r), R.full(r, { list: true }), R.full(own), R.keyOf(r)], ['statute', typed, list, list, R.keyOf(own)]);
    }
  });
  test(dir + ' 참고문헌: each once; books, then papers; 가나다 then alphabet; judgments only when asked', () => {
    const west = R.parse('John Hart Ely, 『Democracy and Distrust』, Harvard University Press, 1980.');
    const kang = R.parse('강헌법, 『헌법강의』, 박영사, 2023.');
    const all = [rec.article, rec.court, rec.book, west, rec.jip, rec.article, kang, rec.cc, rec.thesis, rec.oldLaw];
    const b = R.bibliography(all);
    assert.deepEqual(b.map((g) => g.name), ['단행본', '논문']);
    assert.deepEqual(b[0].items.map((x) => (x.rec.authors || [])[0]), ['강헌법', '성낙인', 'John Hart Ely']);
    assert.deepEqual(b[1].items.map((x) => x.rec.authors[0]), ['김서연', '이공법', '한박사']);
    assert.match(b[1].items[0].text, /133-160면\.$/);
    const c = R.bibliography(all, { cases: true });
    assert.deepEqual(c.map((g) => g.name), ['단행본', '논문', '판례', '법령']);
    assert.deepEqual(c[2].items.map((x) => x.rec.type), ['ccase', 'case']);
    assert.match(R.bibliographyText(all), /^\[단행본\]\n강헌법, 『헌법강의』/);
  });
  test(dir + ' the list has two issues of one column twice, and one paper written in two ways once, by its fuller line', () => {
    const list = (...lines) => R.bibliography(lines.map((l) => R.parse(l, '논문'))).flatMap((g) => g.items).map((x) => x.rec.title);
    const by = (who, where, sub = '', pages = '1-20') => `${who}, "행정판례의 동향${sub}", ${where}, 가상학회, 2018, ${pages}면.`, at = '『가상행정법』 제7권 제2호', paper = by('김시험·이가상', at);
    for (const [where, pages] of [['『가상행정법』 제7권 제3호'], ['『가상행정법』 제8권 제2호'], ['『모의법학』 제7권 제2호', '31-50']]) assert.equal(list(paper, by('김시험·이가상', where, '', pages)).length, 2, where);
    for (const [who, where] of [['김시험 외', at], ['김시험·이가상', '『가상행정법』 제7집 제2호 (통권 제53호)'], ['김시험·이가상', '『가상대학교 가상행정법』 제7권 제2호'],
      ['김시험·이가상', '『가상행정법』 (권호 확인 필요)'], ['김시험·이가상', '『가상행정법』 7(2)'], ['김시험·이가상', '『가상행정법』 제7-2호'], ['김시험·이가상', '『가상행정법』 제7권 제2-3호'], ['김시험·이가상', '가상행정법 Ⅶ-2'], ['김시험·이가상', '『假想行政法』 제7권 제2호']]) assert.equal(list(paper, by(who, where)).length, 1, who + ' ' + where);
    assert.equal(list(...['제2권 제2호', '제2권 제1호', '제12호'].map((no) => by('김시험', '『가상행정법』 ' + no))).length, 3);
    assert.deepEqual(['『假想行政法』 제7권 제2호', '『모의법학』 제3권 제1호'].map((where) => list(paper, by('김시험', where).replace(', 1-20면', '')).length), [1, 2]);   // (no pages to go by)
    // (its subtitle left out in one of the two; two of a column under two subtitles; two parts in one issue)
    const whole = by('김시험·이가상', at, ' - 가상허가를 중심으로 -');
    for (const two of [[paper, whole], [whole, paper]]) assert.deepEqual(list(...two), ['행정판례의 동향 - 가상허가를 중심으로 -']);
    for (const other of [by('김시험·이가상', at, ' - 가상신고를 중심으로 -'), by('김시험·이가상', at, '', '21-40')]) assert.equal(list(whole, other).length, 2, other);
    assert.equal(list('김시험, 『가상헌법』, 가상사, 2018.', '김시험, 『가상헌법 - 총론 -』, 가상사, 2018.').length, 2);
  });
  test(dir + ' what a typed citation holds is written whole: issue, 통권, 이하, places that are no plain page, a paper in 「 」', () => {
    const same = ['홍길동, "제목", 『저스티스』 통권 제150호, 한국법학원, 2015, 5-40면.',
      '홍길동, "제목", 『헌법학연구』 제30권 제4-1호, 한국헌법학회, 2024, 1-30면.',
      '홍길동, "제목", 『공법연구』 제30집 특별호, 한국공법학회, 2022, 1-30면.',
      '홍길동, "제목", 『Journal of Korean Law』 Vol. 28, No. 2, 서울대학교 법학연구소, 2025, 3면.',
      '홍길동, "제목", 『헌법논총』 제35집, 헌법재판소, 2024, 45면 이하.',
      '성낙인, 『헌법학』, 제24판, 법문사, 2024, 45, 47면.',
      '홍길동, "제목", 『헌법학연구』 제28권 제1·2호, 한국헌법학회, 2022, 15면 각주 3.',
      'Robert Alexy, 『Theorie der Grundrechte』, Suhrkamp, 1985, S. 75.',
      'Cass R. Sunstein & Adrian Vermeule, "Interpretation and Institutions", 101 Mich. L. Rev. 885 (2003).',
      '홍길동, "제목", 서울대학교 법학박사학위논문, 2019, 45면.', '홍길동, "제목", 서울대학교 박사학위논문(법학), 2019, 45면.',
      '홍길동, "신문 기사 제목", 법률신문, 2022. 3. 5.', '대법원 2021. 2. 25. 선고 2020도12927 판결(공2021상, 123)',
      '헌법 제10조', '민법 제750조'];
    for (const line of same) { const r = R.parse(line); assert.notEqual(r.type, 'misc', line); assert.equal(R.full(r), line); }
    // written the usual way: 제, a paper's title in " ", hanja numbering
    const usual = '홍길동·김철수, "제목", 『헌법학연구』 제28권 제1호, 한국헌법학회, 2022, 15면.';
    for (const line of ['홍길동·김철수, "제목", 『헌법학연구』 제28권 1호, 한국헌법학회, 2022, 15면.', '홍길동, 김철수, 「제목」, 『헌법학연구』 28권 1호, 한국헌법학회, 2022, 15면.',
      '홍길동·김철수, "제목", 헌법학연구 第28卷 第1號, 한국헌법학회, 2022. 3., 15쪽.']) assert.equal(R.full(R.parse(line)), usual, line);
    // one typed page is the page meant, never the paper's span in the list; a line the app wrote keeps what it said
    assert.equal(R.full(R.parse(usual), { list: true }), usual.replace(', 15면', ''));
    assert.deepEqual(R.parse(usual, '논문').pages, { first: 15, last: 0 });
    // a law or a bill keeps the place given beside it
    assert.equal(R.full(rec.law, { pin: '제2호' }), '공직선거법 제250조 제1항 제2호');
    assert.match(R.full(rec.bill, { pin: '3' }), /\), 3면$/);
  });
  test(dir + ' commas and quotation marks inside a title do not part the citation', () => {
    // (real titles of the KCI index: 743 of its 92,512 papers were not read back before)
    for (const [who, title, want] of [
      ['문종욱', '칼 슈미트 法哲學上의 “合法性과 正當性”', '칼 슈미트 法哲學上의 ‘合法性과 正當性’'],
      ['박진호', '현행법상 임금의 본질과 통상임금에 관한 연구 ― “임금”, “근로시간”, “소정근로”의 개념적 도구를 통한 분석 ―', '현행법상 임금의 본질과 통상임금에 관한 연구 ― ‘임금’, ‘근로시간’, ‘소정근로’의 개념적 도구를 통한 분석 ―'],
      ['김성수', '우리 민법의 착오론에 관한 최근 연구동향 - 송덕수, “민법상의 착오에 관한 연구”, 서울대 법학박사학위논문, 1989의 분석을 포함하여 -', '우리 민법의 착오론에 관한 최근 연구동향 - 송덕수, ‘민법상의 착오에 관한 연구’, 서울대 법학박사학위논문, 1989의 분석을 포함하여 -']]) {
      const r = R.parse(`${who}, "${title}", 『법학연구』 제7권 제1호, 법학연구소, 1996, 141-175면.`);
      assert.deepEqual([r.type, r.title, r.volume, r.pages], ['article', title, '7', { first: 141, last: 175 }]);
      assert.equal(R.full(r), `${who}, "${want}", 『법학연구』 제7권 제1호, 법학연구소, 1996, 141-175면.`);
    }
  });

  const strip = (r) => { const o = {}; for (const [k, v] of Object.entries(r)) if (k !== 'raw' && k !== 'appNote' && v !== '' && v != null && !(Array.isArray(v) && !v.length) && v !== false) o[k] = v; return o; };
  const sample = Object.values(rec).filter((r) => r.type !== 'misc');
  test(dir + ' RIS: every record comes back as it went out', () => {
    const text = X.ris(sample);
    assert.equal(text.charCodeAt(0), 0xfeff);
    assert.equal((text.match(/^\ufeff?TY  - /gm) || []).length, sample.length);
    assert.equal((text.match(/^ER  - $/gm) || []).length, sample.length);
    assert.ok(text.split('\r\n').every((l) => l === '' || l === '\ufeffTY  - JOUR' || /^[A-Z][A-Z0-9]  - /.test(l)), 'every line is a tag line');
    const back = risParse(text);
    assert.deepEqual(back.map(strip), sample.map(strip));
    assert.deepEqual(back.map((r) => R.full(r)), sample.map((r) => R.full(r)));
    assert.match(text, /^TY  - CASE\r\n(?:.*\r\n)*?N1  - 대법원 2022\. 3\. 17\. 선고 2021도4472 전원합의체 판결\r\n/m);
  });
  test(dir + ' an issue that is more than numbers goes out with the record', () => {
    const r = R.parse('홍길동, "제목", 『공법연구』 제30집 특별호, 한국공법학회, 2022, 1-30면.');
    assert.match(X.ris([r]), /^IS  - 제30집 특별호\r$/m);
    assert.match(X.bibtex([r]), /number = \{제30집 특별호\}/);
  });
  test(dir + ' RIS from another tool is read (T1, A1, JF, a folded line, no BOM, LF)', () => {
    const got = risParse('TY  - JOUR\nA1  - 홍길동\nT1  - 긴 제목의\n   둘째 줄\nJF  - 법조\nVL  - 73\nIS  - 2\nSP  - 122\nEP  - 147\nPY  - 2024/04/28/\nER  - \n');
    assert.equal(R.full(got[0]), '홍길동, "긴 제목의 둘째 줄", 『법조』 제73권 제2호, 2024, 122-147면.');
  });
  test(dir + ' BibTeX: ASCII keys, escaped marks, and every record back as it went out', () => {
    const odd = { type: 'article', authors: ['Doe, John', '김갑'], more: '', title: '50% of {law} & $order_#1 ~x^y \\z', journal: 'A_B', volume: '1', issue: '2', year: '2020', pages: { first: 1, last: 9 }, raw: '' };
    const list = [...sample, odd, { ...rec.article, title: '같은 해의 다른 글' }];
    const text = X.bibtex(list);
    const keys = [...text.matchAll(/^@\w+\{([^,]+),/gm)].map((m) => m[1]);
    assert.equal(keys.length, list.length);
    assert.equal(new Set(keys).size, keys.length, 'keys are unique');
    assert.ok(keys.every((k) => /^[a-z0-9]+$/.test(k)), 'keys are ASCII: ' + keys.join(' '));
    assert.equal(keys[0], 'gimseoyeon2025');
    assert.equal(keys[keys.length - 1], 'gimseoyeon2025a');
    assert.match(text, /author = \{\{김서연\} and \{박민재\}\}/);
    assert.match(text, /title = \{50\\% of \\\{law\\\} \\& \\\$order\\_\\#1 \\textasciitilde\{\}x\\textasciicircum\{\}y \\textbackslash\{\}z\}/);
    let depth = 0; for (const ch of text.replace(/\\[{}]/g, '')) { if (ch === '{') depth++; if (ch === '}') depth--; assert.ok(depth >= 0); } assert.equal(depth, 0, 'braces balance');
    const back = bibtexParse(text);
    assert.deepEqual(back.map(strip), list.map(strip));
    assert.equal(X.romanize('한국헌법학회'), 'hangukheonbeophakhoe');
  });
  test(dir + ' BibTeX from another tool is read ("…" values, bare numbers, name lists)', () => {
    const got = bibtexParse('@Article{x1,\n author = "Hong, Gildong and Kim, Cheolsu",\n title = "A {B}ig Title",\n journal = {Law J.}, volume = 7, number = 1, pages = {10--20}, year = 2019 }\n@book{b, author={성낙인}, title={헌법학}, publisher={법문사}, year={2024}}');
    assert.deepEqual(got[0].authors, ['Hong, Gildong', 'Kim, Cheolsu']);
    assert.deepEqual([got[0].volume, got[0].issue, got[0].year, got[0].pages], ['7', '1', '2019', { first: 10, last: 20 }]);
    assert.equal(R.full(got[1]), '성낙인, 『헌법학』, 법문사, 2024.');
  });
}

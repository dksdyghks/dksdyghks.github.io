// Public catalogue title examples and synthetic records. Check only the URL
// handed to the reader, never request Scholar or assume its results include PDF.
import test from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const { elsewhere, tidyTitle } = await import(new URL(dir + '/papers.js', import.meta.url));
  const link = p => elsewhere(p).find(([, url]) => new URL(url).hostname === 'scholar.google.com');
  const query = p => new URL(link(p)[1]).searchParams.get('q');

  test(dir + ' Scholar keeps the distinguishing subtitle and excludes author, notes and footnotes', t => {
    const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network'));
    const p = { title: '헌법재판과 평등원칙 - 독일을 중심으로 -', authors: ['서지상 이름'], notes: '비공개', footnote: '각주' };
    assert.equal(query(p), '"헌법재판과 평등원칙" "독일을 중심으로"');
    assert.notEqual(query(p), query({...p, title: p.title.replace('독일', '한국')}));
    assert.equal(query(p), query({title: tidyTitle('헌법재판과 평등원칙 :독일을 중심으로')}));
    assert.equal(fetch.mock.callCount(), 0);
  });

  test(dir + ' Scholar retains case identifiers, handles parallel titles and does not create an empty query', () => {
    const title = '선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구 -미국과 호주의 사례를 중심으로-';
    assert.equal(query({title}), '"선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구" "미국과 호주의 사례를 중심으로"');
    assert.equal(query({title:'기본권과 법치 = A Study of Fundamental Rights'}), '"기본권과 법치"');
    assert.equal(query({title:'A = B'}), '"A = B"');
    assert.equal(query({title:'표현의 "자유"와 A & B: 대법원 2021두12345 (제3조)'}), '"표현의 자유와 A & B" "대법원 2021두12345 (제3조)"');
    assert.equal(link({title:'  ', authors:[]}), undefined);
  });

  test(dir + ' Scholar is a manual search after direct sources, before RISS', () => {
    const p = {title:'사법의 독립', page:'https://dl.nanet.go.kr/', doi:'10.1000/demo', authors:['김연구']};
    const rows = elsewhere(p);
    assert.deepEqual(rows.map(r => r[0]), ['국회전자도서관', 'DOI', '구글 학술검색 · PDF 찾기', 'RISS']);
    const url = new URL(rows[2][1]);
    assert.equal(url.origin + url.pathname, 'https://scholar.google.com/scholar');
    assert.deepEqual([...url.searchParams], [['hl', 'ko'], ['q', '"사법의 독립"']]);
    assert.equal(new URL(rows[3][1]).searchParams.get('query'), p.title);
  });
}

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

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const { elsewhere } = await import(new URL(dir + '/papers.js', import.meta.url));
  const links = doi => elsewhere({title:'행정법 연구', doi});
  const resolver = doi => links(doi).find(([label]) => label === 'DOI')?.[1];

  test(dir + ' catalogue DOI links retain case and punctuation without resolver parameters', () => {
    const id = '10.18018/HYLR.2015.32.1.233';
    for (const value of [id, 'doi: '+id, 'DOI：'+id, '(https://doi.org/'+id+').', 'doi.org/'+id,
      'http://dx.doi.org/'+id.replace('/', '%2F')+'?ref=catalogue#page']) {
      assert.equal(resolver(value), 'https://doi.org/'+id);
    }
    assert.equal(resolver('10.1234/A%23B'), 'https://doi.org/10.1234/A%23B');
    assert.equal(resolver('10.1234/Law(2).'), 'https://doi.org/10.1234/Law(2).');
    assert.equal(resolver('https://doi.org/10.1234/A%23B%3Fx?x=1'), 'https://doi.org/10.1234/A%23B%3Fx');
  });
  test(dir + ' ambiguous catalogue identifiers leave the other lookup routes intact', () => {
    for (const doi of ['N/A', '10.1234/', '10.1234/../b', '10.1234/a/%2e%2e/b',
      '10.1234/A?x', '10.1234/a#frag', '10.1234/a;10.1234/b', '10.1234/a 10.1234/b',
      'https://doi.org.invalid/10.1234/A', 'https://doi.org/10.1234/%xx', 'https://doi.org/10.1234/%2e%2e/b']) {
      assert.deepEqual(links(doi), links(''), doi);
    }
  });
}

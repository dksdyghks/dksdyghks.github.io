// The papers older than KCI's numbers: told by journal, title, author and year, and led to their own page at the society's DBpia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const url = (n, pub) => `https://www.dbpia.co.kr/Society/articleDetail/NODE${n}?pubId=${pub}&selPid=&isView=N`;
for (const dir of ['site/shelf', '../1502']) {
  const m = await import(new URL(dir + '/early-papers.js', import.meta.url));
  test(dir + ' an old paper leads to its own page, and only when it is surely that one', () => {
    const ask = (t, a, y, journal = '行政法硏究', publisher = '행정법이론실무학회') => m.earlyPaper({ t, a, y, journal, publisher })?.url;
    assert.equal(ask('裁量의 限界', ['洪吉東'], '1998'), undefined);   // (before the list is there)
    m.read({ journals: [['행정법연구', '행정법이론실무학회', 10675], ['법학연구', '인하대학교 법학연구소', 12366]], papers: [
      [0, '재량의한계와통제에관한연구', '홍길동', 1998, '00000001'], [0, '판례평석', '홍길동', 1998, '00000002'], [0, '판례평석', '성춘향', 1998, '00000003'],
      [0, '행정지도의성질에관한한고찰', '', 1999, '00000004'], [1, '재량의한계와통제에관한연구', '홍길동', 1998, '00000005']] });
    assert.equal(ask('裁量의 限界와 統制에 관한 硏究', ['洪吉東'], '1998'), url('00000001', 10675));
    assert.equal(ask('재량의 한계와 통제에 관한 연구 : 독일법을 중심으로', ['홍길동'], '1999', '행정법연구'), url('00000001', 10675));
    assert.equal(ask('재량의 한계와 통제에 관한 연구', ['이몽룡'], '1998'), undefined);
    assert.equal(ask('재량의 한계와 통제에 관한 연구', ['홍길동'], '2004'), undefined);
    assert.equal(ask('재량의 한계와 통제에 관한 연구', ['홍길동'], '1998', '법학연구', '仁荷大學校 法學硏究所'), url('00000005', 12366));
    assert.equal(ask('재량의 한계와 통제에 관한 연구', ['홍길동'], '1998', '법학연구', '부산대학교 법학연구소'), undefined);
    assert.equal(ask('재량의 한계와 통제에 관한 연구', ['홍길동'], '1998', '법학연구', ''), undefined);
    assert.equal(ask('판례평석', ['성춘향'], '1998'), url('00000003', 10675));
    assert.equal(ask('판례평석', [], '1998'), undefined);
    assert.equal(ask('행정지도의 성질에 관한 한 고찰', ['성춘향'], '1999'), url('00000004', 10675));   // (the society's list names nobody)
    assert.equal(ask('재량의 한계와 통제에 관한 연구', ['홍길동'], '1998', '공법연구'), undefined);
    m.read({ journals: [['교육법학연구', '대한교육법학회', [3023, 2124]], ['계간 저작권', '한국저작권위원회', 'kyobo']], papers: [
      [0, '학교규칙의법적성질', '홍길동', 1995, '2490001'], [1, '저작권법개정의방향', '성춘향', 1990, '4010025780001 10330001']] });
    const at = (t, a, y, journal) => m.earlyPaper({ t, a, y, journal }) || {}, ed = at('學校規則의 法的 性質', ['홍길동'], '1995', '敎育法學硏究'), kc = at('저작권법 개정의 방향', ['성춘향'], '1990', '계간 저작권');
    assert.deepEqual([ed.type, ed.label, ed.url], ['article', '대한교육법학회 논문 페이지', 'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=3023&pubKey=2124&detailKEYN=2490001']);
    assert.deepEqual([kc.type, kc.label, kc.url], ['pdf', '계간 저작권 PDF · 교보 스콜라', 'https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010025780001&artlNum=10330001&mmbrId=external&termlDvsnCode=P']);
  });
}
test('the list served has the shape the app reads', { skip: !existsSync(new URL('../1502/kci/early.json', import.meta.url)) }, () => {
  const d = JSON.parse(readFileSync(new URL('../1502/kci/early.json', import.meta.url), 'utf8')), seen = new Set();
  assert.ok(d.papers.length > 3000);
  for (const [name, society, pub] of d.journals) assert.ok(name && society && (Number.isInteger(pub) || pub === 'kyobo' || pub.length === 2));
  for (const [j, key, by, year, node] of d.papers) {
    assert.ok(d.journals[j] && key.length > 1 && typeof by === 'string' && year > 1949 && year < 2030, node);
    assert.match(node, d.journals[j][2] === 'kyobo' ? /^40\d{11} \d{6,10}$/ : Array.isArray(d.journals[j][2]) ? /^\d{6,8}$/ : /^\d{8}$/); assert.ok(!seen.has(node), node); seen.add(node);
  }
});

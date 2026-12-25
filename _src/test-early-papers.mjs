// The papers older than KCI's numbers: told by journal, title, author and year, and led to their own page at the society's DBpia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
const url = (n, pub) => `https://www.dbpia.co.kr/Society/articleDetail/NODE${n}?pubId=${pub}&selPid=&isView=N`;
for (const dir of ['site/shelf', '../1502']) {
  const m = await import(new URL(dir + '/early-papers.js', import.meta.url)), { personName } = await import(new URL(dir + '/naming.js', import.meta.url));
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
    // one title issue after issue, by the same people: volume, issue and first page decide, and without them none does
    m.read({ journals: [['행정법연구', '행정법이론실무학회', 10675]], papers: [[0, '최근행정판례의동향', '홍길동', 2000, '00000011', '4-1-199'], [0, '최근행정판례의동향', '홍길동', 2000, '00000012', '4-2-199'], [0, '최근행정판례의동향', '홍길동', 2001, '00000013', '5-1-199'], [0, '중국적중재', '', 2001, '00000014', '5-1-9']] });
    const issue = (v, i, fp = '199', y = '2000', t = '最近 行政判例의 動向', a = ['洪吉東']) => m.earlyPaper({ t, a, y, v, i, fp, journal: '행정법연구' })?.url;
    assert.deepEqual([issue('4', '1'), issue('4', '2'), issue('5', '1', '199', '2001')], ['00000011', '00000012', '00000013'].map((n) => url(n, 10675)));
    assert.deepEqual([issue('4', '3'), issue('4', '1', '17'), issue('5', '1'), ask('最近 行政判例의 動向', ['洪吉東'], '2000')], [undefined, undefined, undefined, undefined]);
    assert.deepEqual([issue('5', '1', '9', '2001', '中国的仲裁', ['刘晓岗']), issue('5', '2', '9', '2001', '中国的仲裁', ['刘晓岗'])], [url('00000014', 10675), undefined]);   // (a short title, and a name read as nobody's)
    // a library's hanja names, read as names; a subtitle one list sets off by a colon and the other by nothing
    m.read({ journals: [['행정법연구', '행정법이론실무학회', 10675]], papers: [[0, '행정재량의통제독일법을중심으로', '김길진', 1998, '00000006'], [0, '행정지도론', '홍지열', 1998, '00000007']] });
    assert.equal(ask('行政裁量의 統制 :獨逸法을 中心으로', ['金吉\uf971'], '1998'), url('00000006', 10675));
    assert.equal(ask('行政裁量의 統制 :獨逸法을 中心으로', ['李吉\uf971'], '1998'), undefined);
    assert.equal(ask('行政指導論', ['洪智烈'], '1998'), url('00000007', 10675));
    // one list in hanja, the other in Hangul: 沈 is 심, 樂 락 · 낙, 龍 룡 · 용 in a name, whichever of its codes is used
    assert.deepEqual(['沈吉東', '\uf972吉東', '洪樂賢', '\uf90a吉東', '李石\uf9c4', '兪宅東'].map(personName), ['심길동', '심길동', '홍낙현', '김길동', '이석용', '유택동']);
    m.read({ journals: [['행정법연구', '행정법이론실무학회', 10675]], papers: [['沈吉東', 1], ['成樂賢', 2], ['洪石龍', 3], ['俞吉鎮', 4]].map(([a, n]) => [0, '행정지도론', m.personKey(a), 1998, '0000000' + n]) });
    assert.deepEqual(['심길동', '성낙현', '성락현', '홍석용', '홍석룡', '유길진', '沈吉東', '침길동'].map((a) => ask('行政指導論', [a], '1998')?.match(/NODE0*(\d)/)[1]), ['1', '2', '2', '3', '3', '4', '1', undefined]);
    m.read({ journals: [['교육법학연구', '대한교육법학회', [3023, 2124]], ['계간 저작권', '한국저작권위원회', 'kyobo']], papers: [
      [0, '학교규칙의법적성질', '홍길동', 1995, '2490001'], [1, '저작권법개정의방향', '성춘향', 1990, '4010025780001 10330001']] });
    const at = (t, a, y, journal) => m.earlyPaper({ t, a, y, journal }) || {}, ed = at('學校規則의 法的 性質', ['홍길동'], '1995', '敎育法學硏究'), kc = at('저작권법 개정의 방향', ['성춘향'], '1990', '계간 저작권');
    assert.deepEqual([ed.type, ed.label, ed.url], ['article', '대한교육법학회 논문 페이지', 'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=3023&pubKey=2124&detailKEYN=2490001']);
    // a paper KCI's yearly list knows without a number: the record of its own file, opened as the numbered ones' are
    m.read({ journals: [['가상매체법', '가상위원회', 'pac'], ['Journal of Imagined Studies', '가상연구소', 'ks'], ['가상심리법', '가상학회', 'accesson']], papers: [[2, '진술의평가', '홍길동', 2021, '13406 12-1-75'], [0, '초상권의범위', '홍길동', 2025, '8001'], [0, '성명권의범위', '홍길동', 2025, '1100 2'], [1, 'imaginedopinion', 'hansmuster', 2024, '202400000000001']] });
    assert.deepEqual(['초상권의 범위', '성명권의 범위'].map((t) => at(t, ['홍길동'], '2025', '가상매체법').record), [['pac', '8001', '1'], ['pac', '1100', '2']]);
    assert.deepEqual(at('진술의 평가', ['홍길동'], '2021', '가상심리법').record, ['accesson', '13406', '12-1-75']);
    assert.deepEqual(at('Imagined Opinion', ['Hans Muster'], '2024', 'Journal of Imagined Studies'), { record: ['ks', '202400000000001', '1'] });
    // a translator, marked so, is still the person the other list names plainly; two of one title are told by the whole list of authors
    m.read({ journals: [['가상법학', '가상연구소', 'snu']], papers: [[0, '원칙의무게', 'hansmuster·홍길동', 1972, '1234 1/law_v1n2_3'], [0, '상속법의개정', '홍길동', 1972, '1235 1/a%20b'], [0, '상속법의개정', '홍길동·성춘향', 1972, '1236 2/c']] });
    assert.deepEqual(at('원칙의 무게', ['홍길동(역)'], '1972', '가상법학').record, ['snu', '1234', '1/law_v1n2_3']);
    assert.deepEqual([['홍길동'], ['홍길동', '성춘향'], ['성춘향', '이몽룡']].map((a) => at('상속법의 개정', a, '1972', '가상법학').record?.[1]), ['1235', '1236', '1236']);
    assert.equal(at('상속법의 개정', ['홍길동', '이몽룡'], '1972', '가상법학').record, undefined);
    assert.deepEqual([kc.type, kc.label, kc.url], ['pdf', '계간 저작권 PDF · 교보 스콜라', 'https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010025780001&artlNum=10330001&mmbrId=external&termlDvsnCode=P']);
  });
}
test('the list that did not come is asked for again a minute later, and once it is here no more', async () => {
  const m = await import(new URL('site/shelf/early-papers.js?again', import.meta.url)), was = [globalThis.fetch, Date.now]; let now = 1e12, asked = 0, there = false, done = 0;
  globalThis.fetch = async () => (asked++, { ok: there, json: async () => ({ journals: [], papers: [] }) }); Date.now = () => now;
  try {
    const ask = async (after) => { now += after; await m.load(() => done++); return [asked, m.told(), done].join(); };
    assert.deepEqual([await ask(0), await ask(30000)], ['1,false,0', '1,false,0']); there = true; assert.deepEqual([await ask(31000), await ask(9e5)], ['2,true,1', '2,true,1']);
  } finally { [globalThis.fetch, Date.now] = was; }
});
test('the list is made from a society\'s rows: titles without occasion, series and repeated hanja, names without their Latin form', () => {
  const dir = mkdtempSync(tmpdir() + '/early-'), row = (code, title, authors, year = '1990') => ({ journal: '가상법학', title, authors, year, code, art: '1' });
  writeFileSync(dir + '/rows.json', JSON.stringify([
    row('100001', '상법상의 (商法上) 공정 (公正) 타당한 회계', '홍길동 ( Gil Dong Hong ), 성춘향(역)'), row('100002', '가상 교수 화갑기념 : 환경권의 성질 ( 한국가상법학회 , 가상법학 , 제 8 권 )', '( Hans Muster )'),
    row('100003', '특집 1 : 폐기물 ; 물(水)의 법리', '이몽룡'), row('100004', '창간사', '홍길동'),
    row('100006', '상법 (商法) 총칙 (總則) [ 판례평석 ] : 표견지배인의 책임', '홍길동'), row('100007', '不動產과 價值 1)', '洪吉東'), row('100005', '이미 KCI에 있는 논문', '홍길동', '2002')]));
  writeFileSync(dir + '/lists.json', JSON.stringify([{ rows: dir + '/rows.json', society: '한국가상법학회', place: [3999, 11111], before: 2002 }]));
  execFileSync(process.execPath, [new URL('site/shelf/_tools/early_papers.mjs', import.meta.url).pathname, dir + '/early.json', dir + '/lists.json', dir + '/rows.jsonl']);
  // (and as printed, for the index of words)
  assert.deepEqual(JSON.parse(readFileSync(dir + '/rows.jsonl', 'utf8').split('\n')[2]), { t: '상법상의 공정 타당한 회계', a: ['홍길동', '성춘향'], j: '가상법학', p: '한국가상법학회', y: '1990', open: 1 });
  assert.ok(readFileSync(dir + '/rows.jsonl', 'utf8').split('\n').slice(0, -1).every((l) => JSON.parse(l).open));   // (a title with its note's number too, '… 1)')
  assert.deepEqual(JSON.parse(readFileSync(dir + '/early.json', 'utf8')), { journals: [['가상법학', '한국가상법학회', [3999, 11111]]],
    papers: [[0, '상법상의공정타당한회계', '홍길동·성춘향', 1990, '100001'], [0, '환경권의성질', 'hansmuster', 1990, '100002'], [0, '물수의법리', '이몽용', 1990, '100003'],
      [0, '표견지배인의책임', '홍길동', 1990, '100006'], [0, '부동산과가치', '홍길동', 1990, '100007']] });
});
test('the list served has the shape the app reads', { skip: !existsSync(new URL('../1502/kci/early.json', import.meta.url)) }, () => {
  const d = JSON.parse(readFileSync(new URL('../1502/kci/early.json', import.meta.url), 'utf8')), seen = new Set();
  assert.ok(d.papers.length > 3000);
  for (const [name, society, pub] of d.journals) assert.ok(name && society && (Number.isInteger(pub) || ['kyobo', 'pac', 'ks', 'accesson', 'snu'].includes(pub) || (Array.isArray(pub) && pub.length === 2)));
  for (const [j, key, by, year, node, spot] of d.papers) {
    assert.match(spot ?? '--1', /^\d*-[\d·]*-\d+$/, node);   // (only where one title comes back)
    assert.ok(d.journals[j] && key.length > 1 && typeof by === 'string' && year > 1949 && year < 2030, node);
    const place = d.journals[j][2];
    assert.match(node, { kyobo: /^40\d{11} \d{6,10}$/, pac: /^\d{4,5}(?: 2)?$/, ks: /^20\d{13}$/, accesson: /^\d{4,6} \d{2}-\d-\d{1,3}(?:-20\d{13})?$/, snu: /^\d{4,6} \d\/[^\s"'<>\\]+$/ }[place] || (Array.isArray(place) ? /^\d{6,8}$/ : /^\d{8}$/)); assert.ok(!seen.has(node), node); seen.add(node);
  }
});

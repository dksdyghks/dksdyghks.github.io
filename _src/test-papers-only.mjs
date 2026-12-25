// 논문 검색 shows papers alone: journals told from magazines by their names, papers from an issue's own pieces by their
// titles, in the list, its counts and its journals, and the index's list of such pieces as the rule gives it now
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';
import { device, indexOf, published } from './lib-kciq.mjs';
import { aside, listed, scholarly as byName } from './site/shelf/paperonly.js';
import * as naming from './site/shelf/naming.js';

const shelf = new URL('site/shelf/', import.meta.url);
const listOf = (s) => s.trim().split('\n').map((l) => l.trim().split(' / '));

// name / publisher, none of them in KCI's list of journals
const JOURNALS = listOf(`
  한빛법학 / 한빛대학교 법학연구소
  法學論叢 / 漢陽大學校 法學硏究所
  대학원논총 / 경남대학교 언론출판국
  사법논집 / 법원도서관
  사법연구자료 / 법원행정처
  재판자료 / 법원도서관
  대법원판례해설 / 법원도서관
  헌법재판소결정해설집 / 헌법재판소
  헌법재판자료집 / 헌법재판소
  판례월보 / 판례월보사
  판례연구 / 서울지방변호사회
  부산판례연구회 판례연구 / 부산판례연구회
  민사재판의 제문제 / 한국사법행정학회
  형사재판의 제문제 / 형사실무연구회
  사법행정 / 한국사법행정학회
  변호사 / 서울지방변호사회
  특별법연구 / 사법발전재단
  재판실무연구 / 광주지방법원
  법학평론 / 서울대학교 법학평론 편집위원회
  공법이론과 판례연구 / 공법이론과판례연구회
  국제인권법 / 국제인권법학회
  인권과 평화 / 성공회대 인권평화연구소
  人道法論叢 / 대한적십자사 인도법연구소
  法史學論集 / 가상대학교 출판부
  법률논집 / 가상대학교
  법과 정책 / 제주대학교 법과정책연구원
  법과 현대 / 가상대학교 법학연구원
  환경과 법 / 가상대학교 환경법센터
  입법정책 / 한국입법정책학회
  의회정치연구 / 한국의회정치학회
  정치비평 / 한국정치연구회
  정치와 평론 / 한국정치평론학회
  사회과학 / 가상대학교 사회과학연구소
  사회과학연구 / 가상대학교 사회과학연구원
  행정논집 / 가상대학교 행정대학원
  행정논총 / 서울대학교 한국행정연구소
  행정문제연구 / 가상대학교 행정문제연구소
  지역정책연구 / 지역정책연구원
  통일문제연구 / 평화문제연구소
  교육법학평론 / 가상교육법학회
  동서문화 / 계명대학교 인문과학연구소
  논문집 / 한국방송통신대학교
  교수논문집 / 가상사관학교
  학술논집 / 가상교육대학교
  한국정치학회보 / 한국정치학회
  신문학보 / 한국신문학회
  사회보장법학 / 한국사회보장법학회
  사회보험연구 / 국민연금연구원
  공보험법연구 / 가상대학교 법학연구소
  시사법학 / 가상법학회
  형사법의 신동향 / 대검찰청
  Seoul Law Review / Seoul National University
  Journal of Constitutional Studies / 가상헌법학회
  Yale Law Journal / Yale Law Journal Company
  Proceedings of the Korean Society / Korean Society of Law`);
const MAGAZINES = listOf(`
  폴리피플 / 폴리피플사
  미래한국 / 미래한국미디어
  주간동아 / 동아일보사
  주간경향 / 경향신문사
  월간조선 / 조선뉴스프레스
  월간중앙 / 중앙일보플러스
  월간고시 / 법지사
  신동아 / 동아일보사
  시사저널 / 독립신문사
  시사IN / 참언론
  한겨레21 / 한겨레신문사
  이코노미스트 / 중앙일보플러스
  매경이코노미 / 매일경제신문사
  동아비즈니스리뷰 / 동아일보사
  Harvard Business Review Korea / 동아일보사
  Newsweek 한국판 / 중앙일보플러스
  법률신문 / 법률신문사
  법률저널 / 법률저널
  대한변협신문 / 대한변호사협회
  월간 노동법률 / 중앙경제
  노동법률 / 중앙경제사
  고시계 / 고시계사
  考試硏究 / 考試硏究社
  국회보 / 국회사무처
  이달의 입법민원 / 전국시도의회의장협의회
  국회도서관보 / 국회도서관
  지방행정 / 대한지방행정공제회
  자치행정 / 지방행정연구소
  지방자치 / 현대사회연구소
  대학교육 / 한국대학교육협의회
  대학신문 / 서울대학교 대학신문사
  정책포커스 / 가상정책원
  정책뉴스레터 / 한국행정연구원
  행정포커스 / 한국행정연구원
  국토정책 Brief / 국토연구원
  이슈와 논점 / 국회입법조사처
  선거관리 / 중앙선거관리위원회
  정치경제신문 / 가상언론
  정책브리핑 / 문화체육관광부
  과학기술정책 / 과학기술정책연구원
  나라경제 / 한국개발연구원
  통일한국 / 평화문제연구소
  북한 / 북한연구소
  정세와 정책 / 세종연구소
  신문과 방송 / 한국언론진흥재단
  방송과 인권 이슈 / 가상미디어센터
  인권 / 국가인권위원회
  시민과 변호사 / 서울지방변호사회
  법무사 / 대한법무사협회
  법원사람들 / 법원행정처
  생활법률 / 가상출판사
  소비자시대 / 한국소비자원
  노동동향 / 한국노동연구원
  학회 소식 / 한국공법학회
  공법학회 뉴스레터 / 한국공법학회
  변호사회 회보 / 가상지방변호사회
  문학공간 / 문학공간사
  프레지던트 / 프레지던트미디어
  대학정치 / 가상출판
  관보 / 행정안전부`);
test('a journal is told from a magazine by its name and publisher', () => {
  const told = ([name, pub]) => byName(naming.hangulize(name), naming.hangulize(pub));
  assert.ok(JOURNALS.length + MAGAZINES.length >= 80);
  assert.deepEqual(JOURNALS.filter((x) => !told(x)).map((x) => x.join(' / ')), [], 'journals taken for magazines');
  assert.deepEqual(MAGAZINES.filter(told).map((x) => x.join(' / ')), [], 'magazines taken for journals');
});
test('a journal KCI lists passes whatever its name says', async () => {
  const p = await import('./site/shelf/pfind.js?papers-only');
  const names = JSON.parse(readFileSync(new URL('kci-journals.json', shelf), 'utf8'));
  p.setJournals(names);
  assert.deepEqual(names.filter((j) => j.k && !p.scholarly(j.k, j.p || '')), []);
});

const ASIDE = `
  하사 | 賀辭 | 創刊祝辭 | 頌功辭 | 刊行辞 | 출간사 | 開會式 | 머릿말 | 討論 | 討論 答辯 要旨 | Opening Address | 저작권 등록현황 | 해외 著作權 소식 | 최근해외동향 | 창간 10주년을 맞이하며 |
  발간사 | 發刊辭 | 권두언 | 권두언: 변화를 위한 시도 | [권두언] 새 호를 열며 | 편집후기 | 편집 후기 | 축사 | [축사] | 개회사 | 간행사 및 목차 | 간행사 등 | 목차 | 차례
  | 제46호 - 차례 | 한빛법학 64호 목차 | 한빛법학 제3호 총목차 | 인권논집 4권 1호 권두언 | 『한빛법학』 제92호를 발간하며 | 한빛법학 제79호를 내면서 | 특집에 부쳐 | 휘보 | 학회 소식 | 학회소식 | 회칙
  | 투고규정 | 논문투고규정 | 논문 투고 및 심사규정 | 원고 작성 요령 | 편집위원회 규정 외 | 부록 - 편집위원회 규정 등 | 세계헌법연구 간행 규정 | 연구윤리규정 | 편집위원, 판권 등 | 가상법평론회 판권
  | 토론문 | 토론문(1) | 권한쟁의의 구조(지정토론문) | 헌법학 교육 (토론요지) | 한빛법학 총목차 | 지정토론문 | [토론문] 선거권의 뜻 | “소의 변경”에 대한 토론문 | 指定討論 要旨 | 헌법 - 座長의 말씀, 指定討論要旨 | Erratum : 위헌심사의 구조 | Corrigendum: 위헌심사의 구조 | Foreword | Opening Remarks
  | 기획의 글 | 들어가는 글 | 발간사(제34권2호) | 발간사(發刊辭) | 제1분과 토의 | 민법분과 토론요지 | 선거구 획정의 기준; 제2주제 지정토론 1 | 가상 홍길동 교수 근영 | 가상 홍길동 선생을 추모함
  | 홍길동 교수 연보 및 주요업적 | 신진학술상 수상 소감 | 제12회 동아시아행정법학회 참관기 | 제6회 민사소송법 국제학술대회 참석 후기 | 법안의 졸속 처리를 규탄한다`.split('|').map((s) => s.trim());
const PAPERS = `
  討論民主主義의 憲法的 意味 | 하사품의 소유권 | 저작권등록의 효력 | 최근 해외동향으로 본 저작권법 | 刊行物의 事前審議 |
  축사의 악취 규제 | 축사 신축허가의 재량 | 축사(畜舍)의 법적 규제 | 축사와 축사부지 관련 제도의 재검토 | 축사 거리제한 조례의 위법성 | 축사·돈사의 가축분뇨 규제
  | 기획의 자유와 편성권 | 토의민주주의의 두 얼굴 | 분과위원회의 토론권 | 교수 임용의 재량
  | 회칙의 법적 성질 | 회칙 변경과 회원의 권리 | 정관의 변경 | 정관 자치의 한계 | 차례상속의 역사 | 목차가 없는 법전의 해석 | 편집저작물의 창작성 | 편집저작물에 관한 법적 고찰 | 편집권의 독립
  | 투고된 원고의 저작권 | 간행물 심의의 위헌성 | 발간물 배포와 선거운동 | 심사규정의 법규성 | 연구윤리위반행위에 대한 법적 규율 | 연구윤리의 법제화 | 공고의 효력 | 안내견 출입거부의 차별 | 서문당 사건의 재조명
  | 명단공표의 법적 성격 | 명단 공개와 인격권 | 부록된 지도의 증거능력 | 소식지 발행과 노동조합 활동 | 헌법 서문의 규범력 | 학회 회칙의 구속력 | 토론의 자유 | 선거방송 토론회의 공정성 | 토론회 참여 기회의 균등 | 상대적 토론문화와 민주주의
  | 성명표시권의 침해 | 성명권의 보호 | 결의안의 구속력 | 청원권의 실효성 | 사형제는 폐지되어야 한다 | 유언의 철회를 인정해야 한다 | 추모공간의 법적 지위 | 판권의 양도 | 기념사업과 국가의 의무 | 머리말뚝 판결 평석 | 회원제 골프장의 회생
  | 창간호 보존의무 | 공지예외 제도 | 권두 광고의 규제 | 부정경쟁행위의 유형 - 회칙을 중심으로 - | Contents Regulation in Korea | Editorial Independence and the Constitution`.split('|').map((s) => s.trim());
test("an issue's own pieces are told by their titles, and papers about such things stay", () => {
  assert.deepEqual(ASIDE.filter((t) => !aside({ t })), [], 'taken for papers');
  assert.deepEqual(PAPERS.filter((t) => aside({ t })), [], 'papers hidden');
});
test('a statement is told by its sentence only when the piece is short and has no abstract', () => {
  const t = '차별금지법을 제정해야 한다', at = (more) => aside({ t, journal: '한빛법학', fp: '11', lp: '13', ...more });
  assert.equal(at({}), true);
  assert.equal(at({ lp: '40' }), false);
  assert.equal(at({ ab: '이 글은 차별금지법을 다룬다.' }), false);
  assert.equal(at({ kw: ['평등'] }), false);
  assert.equal(aside({ t: '학문의 자유를 위한 공동선언문', journal: '민주법학', fp: '11', lp: '18' }), true);
  assert.equal(aside({ t: '공론화위원회의 실험', journal: '공법연구', fp: '9', lp: '9' }), false);   // (a page range KCI cut short)
  assert.equal(aside({ t: '무거운 걸음에 즈음하여', journal: '민주법학', fp: '9', lp: '11' }), true);
  // (its '자료:' is a study once others have cited it, and only then)
  for (const [c, out] of [[0, true], ['', true], [9, false]]) assert.equal(aside({ t: '자료: 위헌심판사건 참고인 의견서', journal: '민주법학', fp: '297', lp: '332', c }), out);
  assert.equal(aside({ t: '자료집의 자료: 공동선언문', journal: '민주법학', c: 9 }), true);
});

test("the index's list is what the rule gives, row by row", (t) => {
  const manifest = JSON.parse(published('index.json')), { upto, rows } = listed(manifest), want = [];
  if (!upto) return t.skip('the index was numbered anew: run _src/site/shelf/_tools/kci_aside.mjs');   // (no fault of the night that did it)
  assert.ok(upto <= manifest.slots && rows.length > 400);
  for (let b = 0; b * manifest.block < upto; b++) published(`m/${b}.tsv`).toString().split('\n').slice(0, -1).forEach((line, k) => {
    const r = line.split('\t'), id = b * manifest.block + k;
    if (id < upto && aside({ t: r[12], journal: manifest.journals[Number(r[2])][0], fp: r[6], lp: r[7], ab: r[13], kw: r[14] ? [r[14]] : [], c: Number(r[9]) })) want.push(id);
  });
  assert.deepEqual(rows, want, 'run _src/site/shelf/_tools/kci_aside.mjs');
});
test('a search of the index for papers leaves them out of its rows, its count and its journals; any other keeps them', async () => {
  const row = (n, t, more = []) => [`ART00000${n}`, '', 0, 202601, 1, 1, 10 * n, 10 * n + 9, 0, '', '', '홍길동', t, '', ...more];
  const { search } = await loadPart(shelf, ['kciq.js', 'paperonly.js'], device(indexOf([row(1001, '평등원칙의 심사'), row(1002, '권두언: 평등'), row(1003, '“평등원칙”에 대한 토론문')])).env);
  const all = await search('평등', { facets: true }), only = await search('평등', { facets: true, papers: true });
  assert.equal(all.total, 3);
  assert.equal(only.total, 1);
  assert.deepEqual(only.rows.map((r) => r.t), ['평등원칙의 심사']);
  assert.deepEqual(only.jFacet.map(([, n]) => n), [1]);
});
test("a journal's page and its list count the same papers, whatever the index took in since the list of such pieces was made", async () => {
  // (three rows in the index's files, one after them; the list was made when there was one)
  const row = (n, t) => [`ART00000${n}`, '', 0, 202601, 1, 1, 10 * n, 10 * n + 9, 0, '', '', '홍길동', t, ''], at = indexOf([row(1001, '목차'), row(1002, '권두언'), row(1003, '평등원칙의 심사'), row(1004, '편집후기')], { base: 3 });
  const small = await loadPart(shelf, 'kciq.js', { ...device(at).env, paperonly: { listed: () => ({ upto: 1, rows: [0] }), aside, scholarly: byName } });
  const whole = await loadPart(shelf, ['kciq.js', 'paperonly.js'], device().env);
  for (const [k, names] of [[small, ['학술지\u0001학회']], [whole, (await whole.journals()).filter(([j]) => ['민주법학', '인권과 정의', '가족법연구', '법철학연구', '인권연구'].includes(j)).map(([j, p]) => j + '\u0001' + p)]]) for (const journal of names) {
    const { issues, count } = await k.issues(journal), n = (o) => k.search('', { sort: 'issue', journal, size: 1, papers: true, ...o }).then((r) => r.total);
    assert.equal(await n({}), count, journal);
    for (const y of new Set(issues.map((g) => g.date.slice(0, 4)))) assert.equal(await n({ y0: +y, y1: +y }), issues.filter((g) => g.date.startsWith(y)).reduce((a, g) => a + g.n, 0), journal + ' ' + y);
  }
});

const loadFind = async () => {
  const papers = await loadPart(shelf, 'papers.js', { api: {}, naming });
  return { papers, p: await loadPart(shelf, ['pfind.js', 'paperonly.js'], { api: {}, papers, naming, kciq: { words: (s) => s.split(' '), bare: (s) => s, paperFilter: () => null },
    terms: { expand: () => [], isLegalTerm: () => false }, './kci.js': { journals: async () => [{ k: '국회월보' }] } }, { expose: ['Feed', 'ASK'] }) };
};
const row = (title, journal, publisher, kind = 'ARTICLE') => ({ id: title, kind, title, authors: ['홍길동'], ids: {}, journal, publisher, year: '2020', keywords: [] });
const ROWS = [row('선거제도의 개혁', '한빛법학', '한빛대학교 법학연구소'), row('선거제도의 역사', '한빛법학', '한빛대학교 법학연구소'), row('선거제도 개혁의 승자', '주간동아', '동아일보사'), row('권두언: 선거제도', '한빛법학', '한빛대학교 법학연구소'),
  row('선거제도 개편 촉구 건의안', '의정소식지', '가상의회'), row('선거제도와 정당', '국회월보', '국회사무처'), row('선거제도 단행본', '', '가상출판사', 'BOOK')];
test('the list, its counts, its journals and 더 보기 hold papers only; a kind chosen by name stays', async () => {
  const { p } = await loadFind();
  p.setJournals([{ k: '국회월보' }]);
  const made = (kind, rows) => {
    const f = new p.Feed('선거제도', kind), v = p.view(f, 'rel', '', []);
    for (const s of v.srcs) { s.state = 'ok'; s.more = false; s.page = 1; if (s.base === 'nanet') s.total = 700; }
    for (const x of rows) f.pool.add(p.partOf.nanet(x), f.seq++);
    return { f, v };
  };
  const { f, v } = made('ARTICLE', ROWS.slice(0, 6)), shown = v.next(20);
  assert.deepEqual(shown.map((r) => r.t).sort(), ['선거제도와 정당', '선거제도의 개혁', '선거제도의 역사']);
  assert.equal(v.countLine(), '3편');
  assert.equal(v.hasMore(), false);
  assert.deepEqual([...p.journalCounts(f).values()].map((e) => e.n).sort(), [1, 2]);
  assert.deepEqual(new Set(shown.map((r) => v.label(v.g(r)))), new Set(['']));
  // (the library's own count holds magazine pieces: while it has pages left, what is here is a floor)
  v.srcs.find((s) => s.base === 'nanet').more = true;
  assert.equal(v.countLine(), '3편 이상');
  const book = made('BOOK', ROWS.slice(6));
  assert.deepEqual(book.v.next(20).map((r) => r.t), ['선거제도 단행본']);
  assert.equal(book.v.count().n, 700);
});
test("a researcher's page keeps papers, theses and books, not magazine pieces", async () => {
  const { papers } = await loadFind();
  const p = await loadPart(shelf, ['pfind.js', 'paperonly.js'], { api: {}, naming, papers: { ...papers, search: async () => ({ total: 7, rows: ROWS }) }, kciq: { search: async () => null }, terms: {}, './kci.js': { journals: async () => [{ k: '국회월보' }] } });
  const { groups } = await p.researcherWorks('홍길동');
  assert.deepEqual(groups.map((g) => [g.label, g.rows.length]), [['학술논문', 3], ['단행본·기타', 1]]);
});
test("the paper search shows nothing of the shelf's own by keyword, only the mark on a found paper", () => {
  const src = readFileSync(new URL('app-papers-find.js', shelf), 'utf8');
  assert.doesNotMatch(src, /내 책장에서|mineSec|pageHits/);
  assert.match(src, /pp-mine">내 책장</);
});
test("the first drawing waits for the index's answer in the order asked", async () => {
  const papers = await loadPart(shelf, 'papers.js', { api: {}, naming });
  const search = () => new Promise((ok) => setTimeout(() => ok({ total: 1, journals: [], jFacet: null, rows: [{ id: 'ART009000001', t: '선거제도의 뼈대', a: ['홍길동'], journal: '공법연구', y: '2009', c: 30 }] }), 60));
  const p = await loadPart(shelf, ['pfind.js', 'paperonly.js'], { api: { kci: () => new Promise(() => {}), kciSearch: () => new Promise(() => {}) }, papers: { ...papers, search: () => new Promise(() => {}) }, naming,
    kciq: { words: (s) => s.split(' '), bare: (s) => s, paperFilter: () => null, ready: async () => true, search }, terms: { expand: () => [], isLegalTerm: () => false }, './kci.js': { journals: async () => [] } }, { expose: ['Feed'] });
  const f = new p.Feed('선거제도', 'ARTICLE'), v = p.view(f, 'cited', '', []);
  f.pool.add(p.partOf.idx({ id: 'ART009000002', t: '선거제도의 오늘', a: ['김시험'], journal: '공법연구', y: '2026', c: 1 }), f.seq++);
  v.start();
  await v.settle(410, 1, 850);
  assert.equal(v.next(20)[0].t, '선거제도의 뼈대');
});

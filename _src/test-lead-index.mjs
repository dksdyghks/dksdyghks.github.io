import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadModule, loadPart } from './lib-module-harness.mjs';
import { device } from './lib-kciq.mjs';

// 추천 판례·법령 over the index as shipped (1502/lead) with papers of the KCI index as bookmarks (over invented decisions:
// test-recommend-law.mjs). Tried on every night's index before it is taken (kci-harvest/lead-index.sh). LEAD_KEPT: that night
// has none of its own (check-index.sh), and the one before it is not asked about the night's papers.
if (process.env.LEAD_KEPT) test('the index is that of an earlier night', { skip: true }, () => {});
else {
  const at = (f) => new URL(f, import.meta.url), text = (f) => fs.readFileSync(at('../1502/' + f), 'utf8');
  const [papers, naming, terms, paperonly] = await Promise.all(['papers', 'naming', 'terms', 'paperonly'].map((f) => import(at(`site/shelf/${f}.js`))));
  const kci = await loadPart(at('site/shelf/'), ['kciq.js', 'recommend.js', 'laws.js'], { ...device().env, papers, naming, terms, paperonly, aside: paperonly.aside, api: {} });
  const { leadIndex, decisions, laws } = await loadModule(at('site/shelf/recommend-law.js'), { papers, naming, terms, recommend: kci, laws: kci }), year = 2026;
  const got = { n: 0, gz: 0 }, reset = () => Object.assign(got, { n: 0, gz: 0 });
  const read = async (name) => { const s = text('lead/' + name); got.n++; got.gz += zlib.gzipSync(s, { level: 9 }).length; return s; };
  const paper = (t, kw = []) => ({ x: { t, kw, ab: '', a: ['홍길동'], kci: '', y: '2024', journal: '공법연구' } }), nos = (l) => l.map((r) => r.no);

  // (one paper for each question: a third of the way down the newest with it in their titles; kept as app-favs keeps it)
  const one = async ([q, a, b]) => { const l = (await kci.search(q, { size: 100, sort: 'new', y0: a, y1: b })).rows.filter((x) => x.at === 'title' && /^ART/.test(x.id)); return l[Math.floor(l.length / 3)]; };
  const fav = (r) => ({ x: { t: r.t.slice(0, 300), a: r.a.slice(0, 6), kw: r.kw.slice(0, 12), ab: r.ab.slice(0, 300), kci: r.id, journal: r.journal, y: r.y } });
  // twelve invented scholars, by what they mark
  const S = {
    '선거법': [['선거운동 기간', 2020, 2024], ['선거범죄에 의한 당선무효', 2020, 2023], ['인터넷 실명제 헌법', 2015, 2020], ['정치자금법', 2015, 2024], ['비례대표 의석', 2020, 2025], ['여론조사 공표', 2010, 2025], ['사전투표', 2015, 2025], ['선거관리위원회', 2018, 2025]],
    '헌법재판': [['재판의 전제성', 2010, 2016], ['헌법불합치 입법개선의무', 2020, 2026], ['권한쟁의심판 당사자능력', 2015, 2026], ['헌법재판소 가처분', 2010, 2026], ['한정위헌 기속력', 2010, 2026]],
    '집회의 자유': [['집회의 자유 신고', 2015, 2020], ['야간옥외집회금지', 2009, 2013], ['집회 금지통고', 2014, 2018], ['집회 소음', 2010, 2026]],
    '경찰·검찰법': [['불심검문', 2015, 2026], ['검사의 수사지휘', 2009, 2022], ['고위공직자범죄수사처', 2019, 2026], ['경찰 직무집행 손실보상', 2010, 2026], ['경찰 물리력', 2015, 2026], ['공소권 남용', 2005, 2026]],
    '행정소송': [['원고적격 확대', 2010, 2023], ['처분성', 2015, 2024], ['집행정지 요건', 2015, 2026], ['거부처분 신청권', 2005, 2026], ['부작위위법확인소송', 2005, 2026], ['재량권 일탈 남용', 2005, 2026], ['소의 이익', 2010, 2026]],
    '환경법': [['환경영향평가 주민', 2005, 2026], ['오염원인자 토양환경보전법', 2010, 2026], ['기후소송 헌법', 2020, 2026], ['환경권', 2005, 2026]],
    '개인정보': [['개인정보자기결정권', 2012, 2022], ['통신사실확인자료', 2010, 2026], ['잊힐 권리', 2012, 2026], ['주민등록번호', 2010, 2026]],
    '형사절차': [['위법수집증거', 2010, 2024], ['전자정보 압수수색', 2014, 2026], ['진술거부권', 2005, 2026], ['영장주의', 2015, 2026], ['피의자신문 변호인 참여', 2005, 2026], ['전문법칙', 2010, 2026], ['공소시효', 2010, 2026], ['구속영장 실질심사', 2005, 2026], ['함정수사', 2005, 2026], ['국민참여재판', 2010, 2026], ['재심사유', 2005, 2026], ['증거개시제도', 2005, 2026]],
    '비교헌법': [['정당해산 독일', 2010, 2026], ['낙태 연방대법원', 2010, 2026], ['연방헌법재판소 기후보호', 2020, 2026], ['프랑스 헌법재판소', 2005, 2026]],
    '사회권': [['인간다운 생활을 할 권리', 2005, 2026], ['국민기초생활보장법', 2005, 2026], ['국민연금', 2010, 2026], ['교육을 받을 권리', 2005, 2026], ['장애인 이동권', 2005, 2026]],
    '노동법': [['쟁의행위 업무방해죄', 2010, 2026], ['통상임금', 2013, 2026]],
    '세법': [['실질과세원칙', 2010, 2026]],
  };
  const ix = await leadIndex(read), hjAll = new Set(text('hjq/rows.tsv').split('\n').map((l) => l.split('\t')[0]));
  const sets = await Promise.all(Object.entries(S).map(async ([name, qs]) => { const s = (await Promise.all(qs.map(one))).filter(Boolean).map(fav); return { name, s, d: await decisions(ix, s, { year }), l: await laws(ix, s, { year }) }; }));
  const asked = async (qs, o = {}) => { const s = (await Promise.all(qs.map((q) => one([q, 2005, 2026])))).filter(Boolean).map(fav); return { s, d: await decisions(ix, s, { year, ...o }), l: await laws(ix, s, { year }) }; };
  const GENERAL = '표현의 자유,직업의 자유,평등원칙,재산권,과잉금지원칙,명예훼손,선거권,국회의원,대통령 탄핵,지방자치,조례,행정지도,국가배상,정보공개,행정조사,영업정지,과징금,건축허가,병역,공무원 징계,교원,사립학교,방송,언론중재,저작권,성범죄,보안처분,양형,벌금형,집회의 자유'.split(',');
  test('papers: every decision and article given is in the indexes, in force, once, with its reason; 30 bookmarks do', async () => {
    for (const qs of [GENERAL.slice(0, 1), GENERAL.slice(3, 6), GENERAL]) {
      const { s, d, l } = await asked(qs);
      assert.ok(d.length <= 10 && l.length <= 8); assert.equal(new Set(nos(d)).size, d.length); assert.equal(new Set(l.map((r) => r.label)).size, l.length);
      for (const r of d) { assert.ok(ix.at.has(r.no)); if (r.court === '헌법재판소') assert.ok(hjAll.has(r.no), r.no); assert.ok(r.line && s[r.of]); }
      for (const r of l) { const w = ix.laws.find((x) => x.name === r.law); assert.ok(w && !w.gone, r.law); assert.notEqual(w.heads.get(r.art + (r.sub ? '의' + r.sub : '')), '-'); assert.ok(r.line && s[r.of]); }
      if (l.length) assert.ok(!/^헌법 제(?:10|11|37)조/.test(l[0].label));
    }
    assert.ok((await asked(GENERAL)).d.length === 10);
  });
  test('papers of other countries and times that share no more than a word: next to nothing', async () => {
    const { d, l } = await asked(['상속법 프랑스', '미국 연방대법원 총기', '영국 헌법개혁', '조선시대 형벌', '로마법', '경국대전']);
    assert.ok(d.length <= 1, nos(d).join()); assert.equal(l.length, 0);
  });
  test('the same bookmarks give the same list; what is given once and skipped does not come again', async () => {
    const a = await asked(['선거운동 기간', '불심검문', '환경권']), b = await decisions(ix, a.s, { year }); assert.deepEqual(b, a.d);
    const had = new Set(nos(a.d)), c = await decisions(ix, a.s, { year, skip: (r) => had.has(r.no) }); assert.ok(c.every((r) => !had.has(r.no)));
  });
  test('cost: 400 KB and 60 files at most, whatever the bookmarks', async () => {
    for (const qs of [GENERAL, GENERAL.slice(10, 20), ['사전투표']]) { const s = (await Promise.all(qs.map((q) => one([q, 2005, 2026])))).filter(Boolean).map(fav); reset(); const own = await leadIndex(read); await decisions(own, s, { year }); await laws(own, s, { year }); assert.ok(got.gz <= 400 * 1024, String(got.gz)); assert.ok(got.n <= 60, String(got.n)); }
  });
  test('twelve scholars: ten and eight at most, none twice, most with some', () => {
    for (const { name, d, l } of sets) { assert.ok(d.length <= 10 && l.length <= 8, name); assert.equal(new Set(nos(d)).size, d.length, name); assert.equal(new Set(l.map((r) => r.label)).size, l.length, name); }
    assert.ok(sets.filter((x) => x.d.length >= 5).length >= 9, sets.map((x) => x.d.length).join()); assert.ok(sets.filter((x) => x.l.length >= 3).length >= 7, sets.map((x) => x.l.length).join());
  });

  const real = async (ps) => ({ d: await decisions(ix, ps, { year }), l: await laws(ix, ps, { year }) });
  test('every article much decided on, bookmarked alone, has decisions; the well known ones have three', async () => {
    const count = new Map(); for (const r of ix.rows) for (const a of r.arts) if (!/\*$/.test(a.key)) count.set(a.key, (count.get(a.key) || 0) + 1);
    const most = [...count].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([key]) => { const [l, art] = key.split('.'), [n, sub = 0] = art.split('의').map(Number); return { law: ix.laws[l].name, art: n, sub }; });
    for (const s of [...most, { law: '행정소송법', art: 12, sub: 0 }, { law: '국가배상법', art: 2, sub: 0 }]) { const d = await decisions(ix, [s], { year }); assert.ok(d.length >= 2, `${s.law} ${s.art}: ${d.length}`); }
  });
  test('탄핵, 간통, 사형제 have their leading decisions; 한자 title read; history and another country’s law bring no article', async () => {
    const has = async (p, ...want) => { const n = nos((await real([p])).d); for (const w of want) assert.ok(n.includes(w), `${p.x.t}: ${n}`); };
    await has(paper('대통령 탄핵에서의 제도적 구조와 파면 결정', ['양당제', '가중다수']), '2004헌나1', '2016헌나1', '2024헌나8');
    await has(paper('2015년 간통죄 헌재 결정과 성적 자기결정권의 범주', ['간통', '성적 자기결정권']), '2009헌바17'); await has(paper('사형제도를 완전히 폐지합시다'), '2008헌가23', '95헌바1'); await has(paper('社會保護法上 保護監護의 問題點'), '88헌가5');
    for (const t of ['『고려사』 형법지를 통해 본 간통법의 정착과정', '프랑스 표현의 자유의 현대적 의미']) assert.equal((await real([paper(t, ['표현의 자유'])])).l.length, 0, t);
  });
  /* What papers were given for one word in another sense, or for their very widest one (수용 of a prisoner to 헌법적 수용; 과태료 → 인사청문회; '선거보도' cut to '선거보' →
     선거구획정), as readers saw it; and what they are to go on getting */
  test('a word of the title in another sense, or as wide as 지방자치단체, brings nothing of its own; what is on the subject stays', async () => {
    const of = async (q, re) => { const r = (await kci.search(q, { size: 40 })).rows.find((x) => /^ART/.test(x.id) && re.test(x.t)); assert.ok(r, q); const { d, l } = await real([fav(r)]); return { d: nos(d), l: l.map((x) => x.label) }; };
    const none = (l, ...no) => { for (const x of no) assert.ok(!l.some((y) => y.startsWith(x)), `${x}: ${l}`); };
    let r = await of('자연물의 법인격과 인간존엄', /^자연물의 법인격/); assert.deepEqual([r.d, r.l.filter((x) => !x.startsWith('헌법'))], [[], []]);
    r = await of('지방자치단체 부단체장 임명제도의 공법적 과제', /부단체장 임명제도/); none(r.d, '2010헌라2', '2005헌라3', '2016헌라8'); none(r.l, '지방자치법 제3조', '지방자치법 제5조', '헌법 제111조'); assert.ok(r.d.includes('2002헌마699')); assert.ok(r.l.some((x) => x.startsWith('지방자치법 제124조')) && r.l.some((x) => x.startsWith('헌법 제117조')), r.l.join());
    r = await of('과태료 질서위반행위규제법', /^현행 과태료/); none(r.l, '지방자치법 제47조의2');
    r = await of('의사의 설명의무', /^우리나라 판례에 나타난 의사의 설명의무/); none(r.l, '약관', '상법'); none(r.d, '2023다250746', '2024다223949'); assert.ok(r.d.includes('2005다5867') && r.d.length > 3, r.d.join());
    r = await of('선거보도 공정성 심의기준', /^선거보도 공정성 심의기준/); none(r.d, '2012헌마190'); none(r.l, '공직선거법 제25조');
    r = await of('지방자치에서의 직접민주제', /^지방자치에서의 직접민주제/); assert.ok(r.d.length > 1 && r.l.some((x) => x.startsWith('지방자치법 제22조')) && r.l.some((x) => x.startsWith('헌법 제117조')), [r.d, r.l].join('|'));
  });
  /* What three readers, professors of public and criminal law, found wrong or missing in the lists of 60 made-up sets of bookmarks */
  test('another country’s constitution is not ours, a law only among the keywords is no subject, and a leading case or the article a paper turns on is not left out', async () => {
    const of = async (q, re) => { const r = (await kci.search(q, { size: 40 })).rows.find((x) => /^ART/.test(x.id) && re.test(x.t)); assert.ok(r, q); const { d, l } = await real([fav(r)]); return { d: nos(d), l: l.map((x) => x.label) }; };
    const none = (l, ...no) => { for (const x of no) assert.ok(!l.some((y) => y.startsWith(x)), `${x}: ${l}`); }, has = (l, ...yes) => { for (const x of yes) assert.ok(l.some((y) => y.startsWith(x)), `${x}: ${l}`); };
    let r = await of('이탈리아 헌법개정 경제헌법', /^2022년 이탈리아 헌법개정/); none(r.l, '헌법 제41조', '헌법 제9조'); has(r.l, '헌법 제119조');
    r = await of('형법원칙과 국회 의사자율권', /^형법원칙과 국회 의사자율권/); none(r.d, '2004헌마654', '2014헌마621', '2018헌마460');
    r = await of('정당의 후보자 선정방식', /^정당의 후보자 선정방식/); none(r.d.slice(0, 5), '93헌가4'); has(r.d.slice(0, 5), '2007헌마1412');
    r = await of('재판소원에 있어 한국과 독일의 비교연구', /^재판소원에 있어 한국과 독일/); has(r.d.slice(0, 5), '96헌마172');
    r = await of('한정위헌결정은 변형결정인가', /^한정위헌결정은 변형결정인가/); has(r.l, '헌법재판소법 제68조');
    r = await of('금융거래정보요구권과 영장주의', /^금융거래정보요구권과 영장주의/); has(r.l, '금융실명거래 및 비밀보장에 관한 법률 제6조');
  });
  const WORDS = '탄핵 탄핵심판 대통령탄핵 양심적병역거부 병역거부 표현의자유 표현자유 직업의자유 직업자유 평등원칙 평등권 재산권 과잉금지원칙 비례원칙 명예훼손 선거권 피선거권 공무담임권 영장주의 적법절차 적법절차원칙 재판전제성 권한쟁의 권한쟁의심판 헌법소원 헌법불합치 한정위헌 기속력 가처분 낙태죄 간통죄 사형제 호주제 정당해산 정당 신체자유 사생활 개인정보자기결정권 통신비밀 집회자유 결사자유 종교자유 양심자유 학문자유 대학자율성 교육받을권리 인간다운생활 사회적기본권 환경권 근로3권 노동3권 단체행동권 쟁의행위 조례 자치권 지방자치 의회유보 법률유보 명확성원칙 죄형법정주의 소급입법 신뢰보호원칙 이중처벌금지 무죄추정 진술거부권 변호인조력 위법수집증거 전자정보 원고적격 처분성 거부처분 재량권 국가배상 손실보상 정보공개 행정입법 부진정입법부작위 비례대표 선거구획정 사전투표 여론조사 선거운동 당선무효 정치자금 정치자금법 국가긴급권 비상계엄 계엄 통치행위 국무총리 감사원 사면권 국회의원 면책특권 불체포특권 국정조사 수사권 공수처 기본권보호의무 인간존엄 일반적행동자유권 성적자기결정권 혼인과가족 외국인기본권 난민 평화통일 국가보안법';
  test('107 basic subject words, no more than one in twenty without a decision', async () => {
    const ws = WORDS.split(' '), none = []; assert.ok(ws.length > 100);
    for (const w of ws) { const [t] = kci.terms({ t: '', kw: [w] }, 1), x = t && await ix.word(t.key); if (!x || x.loose || !(x.told.length + x.head.length + x.body.length)) none.push(w); }
    assert.ok(none.length <= ws.length / 20 + 1, none.join());
  });
  test('헌법 only with its 항 where it has any; an article with no heading and no decision wants more than one paper', async () => {
    for (const s of sets) for (const r of s.l) if (r.law === '헌법') assert.ok(r.para || ix.one.has(String(r.art)), r.label);
  });
  test('one overturned stands only marked, by who names it or for a part of it', () => {
    for (const s of sets) for (const r of s.d) assert.ok(!r.now || /일부 변경/.test(r.now) || r.why === 'case', r.no);
  });
  test('what changed a decision that is in no row is known by its number', () => {
    assert.equal(ix.was['2004헌바61'], '2011헌바379 헌법불합치'); assert.ok(Object.keys(ix.was).length > 40); for (const no of Object.keys(ix.was)) assert.ok(!ix.at.has(no), no);
    const now = (no) => ix.rows[ix.at.get(no)].now; for (const no of ['2018헌바90', '2014헌마189']) assert.equal(now(no), '', no);   // (another 호 of the same article was struck down)
  });
}

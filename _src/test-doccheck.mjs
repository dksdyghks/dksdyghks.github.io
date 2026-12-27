// 문서 점검 (doccheck.js): 인용 추출(법령 조문·헌재 결정·법원 판결) and 각주 검증(빈 각주·중복 인용·'앞의 글/위의 글' 참조·
// 동명·이종 학술지 출처 대조). Pure functions — no page, no server. Documents and names here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractCitations, scanCitations, parseWork, workRelation, checkNotes, citeText, citeMeta, reportText, foldWidth } from './site/shelf/doccheck.js';

const keys = (text) => scanCitations(text).map((c) => c.key);
const issuesOf = (notes) => checkNotes(notes).issues.map((it) => [it.kind, it.no, it.reason || '', it.of || '', it.target || '']);

/* ---------------- 1. 인용 추출 ---------------- */

test('한 문단에서 법령 조문·헌재 결정·법원 판결을 뽑고, 중복은 위치와 횟수로 묶는다', () => {
  const body = '국가배상법 제5조 제1항에 따라 대법원 2025. 12. 18. 선고 2025다211131 판결과 헌재 2026. 12. 23. 2026헌마1247 결정을 본다. 이 사건에서도 국가배상법 제5조가 문제된다.';
  const cs = extractCitations([{ part: 'body', text: body }, { part: 'note', text: '국가배상법 제5조 제2항; 헌재 2026. 12. 23. 2026헌마1247 결정' }]);
  assert.deepEqual(cs.map((c) => [c.kind, c.label, c.key, c.count, c.body, c.note]), [
    ['law', '국가배상법 제5조', 'law:국가배상법:5', 3, 2, 1],
    ['court', '대법원 2025다211131', 'court:2025다211131', 1, 1, 0],
    ['case', '헌재 2026헌마1247', 'case:2026헌마1247', 2, 1, 1],
  ]);
  assert.equal(cs[0].para, 1, 'the first citation keeps the paragraph it named');
  assert.equal(cs[0].hits.length, 3);
  assert.ok(cs[0].hits[0].at < cs[1].hits[0].at && cs[1].hits[0].at < cs[2].hits[0].at, 'in the order they stand');
  assert.deepEqual([citeText(cs[0]), citeText(cs[1]), citeText(cs[2])], ['「국가배상법」 제5조 제1항', '대법원 2025. 12. 18. 선고 2025다211131 판결', '헌재 2026. 12. 23. 2026헌마1247 결정']);
  assert.match(citeMeta(cs[0]), /^조문 · 본문 2 · 각주 1$/);
  assert.match(citeMeta(cs[1]), /^대법원 · 2025\. 12\. 18\. 선고 · 판결 · 본문 1회$/);
  assert.match(citeMeta(cs[2]), /^헌재 결정 · 2026\. 12\. 23\. · 본문 1 · 각주 1$/);
});

test('법령 조문: 「」·조의N·항·띄어 쓴 법령 이름을 읽고, 대명사·다른 낱말은 법령으로 읽지 않는다', () => {
  assert.deepEqual(keys('「국가배상법」 제5조 제1항과 국가배상법 제5조의2 제1항, 헌법 제37조 제2항'), ['law:국가배상법:5', 'law:국가배상법:5-2', 'law:헌법:37']);
  const long = extractCitations([{ part: 'body', text: '공익사업을 위한 토지 등의 취득 및 보상에 관한 법률 제81조에 따른다.' }]);
  assert.equal(long[0].law, '공익사업을 위한 토지 등의 취득 및 보상에 관한 법률');
  assert.equal(long[0].art, 81);
  assert.equal(long[0].label, '공익사업을 위한 토지 등의 취득 및 보상에 관한 법률 제81조');
  assert.equal(extractCitations([{ part: 'body', text: '이 법 제5조, 같은 법 제6조, 동법 제7조, 방법 제3조, 적법 제4조' }]).length, 0, 'no law is named');
  assert.deepEqual(keys('그러므로 국가배상법 제5조를 본다'), ['law:국가배상법:5'], 'the word before the name is not swept in');
  assert.deepEqual(keys('국가배상법 시행령 제3조'), ['law:국가배상법시행령:3']);
  assert.deepEqual(keys('제5조에 따른다'), [], 'an article without its law is not a citation');
  const dup = extractCitations([{ part: 'body', text: '「국가배상법」 제5조와 국가배상법 제5조' }]);
  assert.equal(dup.length, 1); assert.equal(dup[0].count, 2);
});

test('헌재 사건번호: 네 자리·두 자리 연도, 날짜, 병합 표시, 연도 범위', () => {
  assert.deepEqual(keys('헌재 2026. 12. 23. 2026헌마1247 결정'), ['case:2026헌마1247']);
  assert.equal(scanCitations('헌재 2026. 12. 23. 선고 2026헌마1247 결정')[0].date, '2026. 12. 23.');
  assert.deepEqual(keys('89헌가113, 2004헌마554·566, 2015헌바123'), ['case:89헌가113', 'case:2004헌마554', 'case:2015헌바123']);
  assert.equal(scanCitations('2004헌마554·566')[0].no, '2004헌마554', 'the lead number of a joined case');
  assert.deepEqual(keys('2099헌마1'), [], 'a year to come is no case');
  assert.deepEqual(keys('1234헌마12'), [], 'not a year the Court uses');
  assert.deepEqual(keys('헌재 2026헌마1247'), ['case:2026헌마1247']);
});

test('법원 사건번호: 대법원·하급심, 날짜와 법원, 다/도/두/누/후/허, 흔치 않은 종류는 맥락을 함께', () => {
  const [c] = extractCitations([{ part: 'body', text: '대법원 2025. 12. 18. 선고 2025다211131 판결' }]);
  assert.deepEqual([c.kind, c.no, c.court, c.date, c.label, c.ref], ['court', '2025다211131', '대법원', '2025. 12. 18.', '대법원 2025다211131', '대법원 2025. 12. 18. 선고 2025다211131']);
  assert.deepEqual(keys('2019도1234, 2018두4321, 2017누123, 2016후12, 2015허34, 2020다98765'), ['court:2019도1234', 'court:2018두4321', 'court:2017누123', 'court:2016후12', 'court:2015허34', 'court:2020다98765']);
  const low = extractCitations([{ part: 'body', text: '서울행정법원 2020구합1234 판결' }])[0];
  assert.deepEqual([low.court, low.no, low.label], ['서울행정법원', '2020구합1234', '서울행정법원 2020구합1234']);
  assert.deepEqual(keys('2019가합123'), [], 'a rare kind with no court or 판결 beside it is left alone');
  assert.deepEqual(keys('2019가합123 판결'), ['court:2019가합123']);
  assert.deepEqual(keys('2020다14321'), ['court:2020다14321'], '다 needs no court name');
});

test('본문과 각주가 같은 인용을 말해도 한 줄이다; 각주에만 있는 인용은 각주로 센다', () => {
  const cs = extractCitations([{ part: 'body', text: '국가배상법 제5조' }, { part: 'note', text: '국가배상법 제5조 제1항.' }]);
  assert.equal(cs.length, 1);
  assert.deepEqual([cs[0].body, cs[0].note, cs[0].count], [1, 1, 2]);
});

/* ---------------- 2. 문헌 동일성 (출처 대조) ---------------- */

const A = '김가상, 「위원회의 독립성」, 『가상법학』 제1권 제1호, 갑학회, 2025, 1~20면 중 7면.';
const B = '김가상, 「위원회의 독립성」, 『모의공법』 제3권 제2호, 을학회, 2025, 81~99면 중 85면.';

test('문헌 동일성: 저자·제목·연도가 같아도 학술지·권호가 다르면 다른 문헌이다', () => {
  const wa = parseWork(A), wb = parseWork(B);
  assert.deepEqual([wa.kind, wa.who, wa.title, wa.year, wa.journal, wa.vol, wa.issue, wa.range, wa.pin], ['article', '김가상', '위원회의독립성', '2025', '가상법학', '1', '1', { from: 1, to: 20 }, 7]);
  assert.deepEqual([wb.journal, wb.vol, wb.issue, wb.range, wb.pin], ['모의공법', '3', '2', { from: 81, to: 99 }, 85]);
  assert.equal(workRelation(wa, wb), 'clash');
  const same = parseWork('김가상, 「위원회의 독립성」, 『가상법학』 제1권 제1호, 갑학회, 2025, 15면.');
  assert.equal(workRelation(wa, same), 'same', 'a different page of the same article');
  const otherVol = parseWork('김가상, 「위원회의 독립성」, 『가상법학』 제2권 제1호, 갑학회, 2025, 7면.');
  assert.equal(workRelation(wa, otherVol), 'clash', 'same journal, another volume');
  const otherTitle = parseWork('김가상, 「위원회의 책임성」, 『모의공법』 제3권 제2호, 을학회, 2025, 85면.');
  assert.equal(workRelation(wb, otherTitle), 'different');
  assert.equal(workRelation(parseWork('홍길동, 『행정법론』, 박영사, 2014, 45면.'), parseWork('홍길동, 『행정법론』, 박영사, 2014, 50면.')), 'same');
  assert.equal(workRelation(parseWork('대법원 2020. 1. 30. 선고 2019다12345 판결'), parseWork('대법원 2020. 1. 30. 선고 2019다12345 판결')), 'same');
  assert.equal(workRelation(parseWork('「국가배상법」 제5조 제1항.'), parseWork('국가배상법 제5조 제2항.')), 'same');
  assert.equal(workRelation(parseWork('김가상, 위의 글, 7면.'), wa), 'unknown', 'a short form names no work of its own');
  assert.equal(parseWork('「국가배상법」 제5조 제1항.').kind, 'law', 'a quoted law name is not a title');
  assert.equal(parseWork('대법원 2025. 12. 18. 선고 2025다211131 판결, 판례집 37-2, 123면.').kind, 'court');
});

test('반례 A → B → A: 같은 저자·제목·연도, 다른 학술지·권호는 별개 문헌 — 중복 오탐 0', () => {
  const notes = [
    { no: 1, text: A },
    { no: 2, text: B },
    { no: 3, text: '김가상, 앞의 글(주 1), 12면.' },
  ];
  const r = checkNotes(notes);
  assert.equal(r.issues.filter((it) => it.kind === 'duplicate').length, 0, 'never a duplicate');
  assert.equal(r.issues.filter((it) => it.kind === 'ref').length, 0, 'the short form still points at A (주 1), the first citation of A');
  assert.equal(r.refs, 1);
  const src = r.issues.filter((it) => it.kind === 'source');
  assert.equal(src.length, 1, 'the pair is named once, for 대조');
  assert.match(src[0].headline, /^출처 대조 필요 — 주 2$/);
  assert.match(src[0].detail, /가상법학/); assert.match(src[0].detail, /모의공법/); assert.match(src[0].detail, /별개 문헌/);
  // B → A → B, with the short form on B
  const flipped = checkNotes([{ no: 1, text: B }, { no: 2, text: A }, { no: 3, text: '김가상, 앞의 글(주 1), 86면.' }]);
  assert.equal(flipped.issues.filter((it) => it.kind === 'duplicate').length, 0);
  assert.equal(flipped.issues.filter((it) => it.kind === 'ref').length, 0);
  assert.equal(flipped.issues.filter((it) => it.kind === 'source').length, 1);
  // A → B → A again in full (a second page of A): still no duplicate, B stays its own work
  const full = checkNotes([{ no: 1, text: A }, { no: 2, text: B }, { no: 3, text: '김가상, 「위원회의 독립성」, 『가상법학』 제1권 제1호, 갑학회, 2025, 15면.' }]);
  assert.deepEqual(full.issues.map((it) => [it.kind, it.no]), [['source', 2]]);
  assert.equal(full.refs, 0);
});

test("'위의 글'이 다른 학술지의 논문을 가리키면: 출처 대조 필요 또는 범위 밖 면수", () => {
  // A → '위의 글, 85면.': 85면 is outside A's 1~20면
  const page = checkNotes([{ no: 1, text: A }, { no: 2, text: '위의 글, 85면.' }]);
  assert.deepEqual(page.issues.map((it) => [it.kind, it.reason, it.target]), [['ref', 'page', 1]]);
  assert.match(page.issues[0].detail, /1~20면/); assert.match(page.issues[0].detail, /85면/);
  // A → B → '위의 글, 7면.': 7면 belongs to A (its pin), not B — 출처 대조
  const clash = checkNotes([{ no: 1, text: A }, { no: 2, text: B }, { no: 3, text: '위의 글, 7면.' }]);
  assert.deepEqual(clash.issues.filter((it) => it.kind === 'duplicate').length, 0);
  const ref = clash.issues.filter((it) => it.i === 2);
  assert.equal(ref.length, 1); assert.equal(ref[0].kind, 'source');
  assert.match(ref[0].detail, /7면/); assert.match(ref[0].detail, /주 1/);
  // A → B → '앞의 글(주 2), 7면.': points at B, but 7면 is A's — never merged with A silently
  const n3 = checkNotes([{ no: 1, text: A }, { no: 2, text: B }, { no: 3, text: '김가상, 앞의 글(주 2), 7면.' }]);
  assert.equal(n3.issues.filter((it) => it.kind === 'duplicate').length, 0);
  assert.ok(n3.issues.some((it) => it.kind === 'source' && it.i === 2));
});

/* ---------------- 3. 각주 검사: 빈 각주 · 중복 · 앞의 글/위의 글 ---------------- */

test('빈 각주: 공백·구두점만 있는 각주만 잡는다', () => {
  const r = checkNotes([{ no: 1, text: '국가배상법 제5조.' }, { no: 2, text: '   ' }, { no: 3, text: ' … . ' }, { no: 4, text: '—' }, { no: 5, text: '12면.' }]);
  assert.deepEqual(r.issues.filter((it) => it.kind === 'empty').map((it) => it.no), [2, 3, 4]);
  assert.match(r.issues[0].headline, /^빈 각주 — 주 2$/);
  assert.deepEqual(r.issues[0].detail, '내용이 비어 있습니다. 채우거나 각주를 지우세요.');
});

test('중복 인용: 공백·점·인용부호만 다른 같은 각주를 선행 번호와 함께 표시한다; 면수가 다르면 중복이 아니다', () => {
  const r = checkNotes([
    { no: 1, text: '홍길동, 「행정법론」, 박영사, 2014, 45면.' },
    { no: 2, text: '홍길동, 「행정법론」, 박영사, 2014, 50면.' },
    { no: 3, text: '홍길동,「행정법론」,박영사,2014,45면.' },
    { no: 4, text: '“홍길동”, 「행정법론」, 박영사, 2014, 45면' },
  ]);
  const dup = r.issues.filter((it) => it.kind === 'duplicate');
  assert.deepEqual(dup.map((it) => [it.no, it.of]), [[3, 1], [4, 1]]);
  assert.match(dup[0].headline, /^중복 인용 — 주 3 = 주 1$/);
});

test("'앞의 글(주 N)': 변형을 읽고, 없는 주·자기 자신·뒤쪽 주를 잡는다", () => {
  const base = [
    { no: 1, text: '홍길동, 『행정법론』, 박영사, 2014, 45면.' },
    { no: 2, text: '김철수, 『민법론』, 박영사, 2019, 12면.' },
  ];
  for (const form of ['홍길동, 앞의 글(주 1), 50면.', '홍길동, 앞의 글(주1), 50면.', '홍길동, 앞의 글[각주 1], 50면.', '홍길동, 앞의 글 주 1, 50면.', '홍길동, 앞글(주 1), 50면.']) {
    const r = checkNotes([...base, { no: 3, text: form }]);
    assert.deepEqual(r.issues.filter((it) => it.no === 3), [], form);
    assert.equal(r.refs, 1, form);
  }
  const missing = checkNotes([...base, { no: 3, text: '홍길동, 앞의 글(주 9), 50면.' }]);
  assert.deepEqual(issuesOf([...base, { no: 3, text: '홍길동, 앞의 글(주 9), 50면.' }]), [['ref', 3, 'missing', '', 9]]);
  assert.match(missing.issues[0].detail, /없습니다/);
  assert.deepEqual(issuesOf([...base, { no: 3, text: '홍길동, 앞의 글(주 3), 50면.' }])[0].slice(0, 3), ['ref', 3, 'self']);
  assert.deepEqual(issuesOf([{ no: 1, text: '홍길동, 『행정법론』, 2014, 45면. 앞의 글(주 2).' }, ...base.slice(1)])[0].slice(0, 3), ['ref', 1, 'forward']);
});

test("'앞의 글' 첫 인용 번호: 같은 문헌의 첫 인용이 아닌 주를 가리키면 그 첫 인용을 알려 준다", () => {
  const notes = [
    { no: 1, text: '홍길동, 『행정법론』, 박영사, 2014, 45면.' },
    { no: 2, text: '김철수, 『민법론』, 박영사, 2019, 12면.' },
    { no: 3, text: '홍길동, 『행정법론』, 박영사, 2014, 50면.' },
    { no: 4, text: '김철수, 『민법론』, 박영사, 2019, 15면. 앞의 글(주 3)을 따른다.' },
  ];
  const r = checkNotes(notes);
  const it = r.issues.find((x) => x.no === 4 && x.kind === 'ref');
  assert.deepEqual([it.reason, it.target, it.first], ['first', 3, 2]);
  assert.equal(it.detail, '‘주 3’을 가리키지만 같은 문헌의 첫 인용은 주 2입니다.');
  // pointing at the first citation is fine
  const ok = checkNotes([...notes.slice(0, 3), { no: 4, text: '김철수, 『민법론』, 박영사, 2019, 15면. 앞의 글(주 2)을 따른다.' }]);
  assert.equal(ok.issues.filter((x) => x.no === 4).length, 0);
  assert.equal(ok.refs, 1);
});

test("'앞의 글'이 다른 문헌을 가리키면 다른 문헌이라고 말한다", () => {
  const r = checkNotes([
    { no: 1, text: '홍길동, 『행정법론』, 박영사, 2014, 45면.' },
    { no: 2, text: '김철수, 앞의 글(주 1), 12면.' },
  ]);
  assert.deepEqual(r.issues.map((it) => [it.kind, it.reason, it.no]), [['ref', 'different', 2]]);
  assert.match(r.issues[0].detail, /홍길동/); assert.match(r.issues[0].detail, /김철수/);
});

test("'위의 글': 바로 앞 각주와 같은 문헌이면 정상, 다른 문헌·첫 각주면 불일치", () => {
  const ok = checkNotes([
    { no: 1, text: '홍길동, 『행정법론』, 박영사, 2014, 45면.' },
    { no: 2, text: '위의 글, 48면.' },
  ]);
  assert.deepEqual(ok.issues, []); assert.equal(ok.refs, 1);
  const diff = checkNotes([
    { no: 1, text: '홍길동, 『행정법론』, 박영사, 2014, 45면.' },
    { no: 2, text: '위의 글, 48면.' },   // 위의 글 = note 1 (same work) is fine
    { no: 3, text: '김철수, 『민법론』, 2019, 12면.' },
    { no: 4, text: '홍길동, 위의 글, 50면.' },   // note 3 is 김철수's book → differs from 홍길동
  ]);
  const it = diff.issues.find((x) => x.no === 4);
  assert.equal(it.kind, 'ref'); assert.equal(it.reason, 'different');
  const first = checkNotes([{ no: 1, text: '위의 글, 45면.' }]);
  assert.deepEqual(first.issues.map((x) => [x.kind, x.reason]), [['ref', 'none']]);
});

test("'앞의 글' (번호 없이): 같은 문헌의 첫 인용이 있으면 정상, 없으면 불일치", () => {
  const ok = checkNotes([
    { no: 1, text: '홍길동, 『행정법론』, 박영사, 2014, 45면.' },
    { no: 2, text: '김철수, 『민법론』, 박영사, 2019, 12면.' },
    { no: 3, text: '홍길동, 『행정법론』, 박영사, 2014, 48면 앞의 글, 50면.' },
  ]);
  assert.equal(ok.issues.length, 0); assert.equal(ok.refs, 1);
  const none = checkNotes([
    { no: 1, text: '김철수, 『민법론』, 박영사, 2019, 12면.' },
    { no: 2, text: '홍길동, 『행정법론』, 박영사, 2014, 48면 앞의 글.' },
  ]);
  assert.deepEqual(none.issues.map((x) => [x.kind, x.reason]), [['ref', 'none']]);
});

test('번호 순서와 통과 줄, 보고서 텍스트', () => {
  const ok = checkNotes([{ no: 1, text: '가상법 제5조.' }, { no: 2, text: '가상법 제6조.' }]);
  assert.deepEqual([ok.need, ok.ok, ok.numbering, ok.pass], [0, true, '1–2', '번호 순서 1–2']);
  const r = checkNotes([{ no: 1, text: '가상법 제5조.' }, { no: 2, text: '  ' }, { no: 3, text: '가상법 제5조.' }]);
  assert.equal(r.ok, false); assert.equal(r.need, 2);
  const cites = extractCitations([{ part: 'body', text: '가상법 제5조' }]);
  const text = reportText(r, { title: '가상 논문', cites });
  assert.match(text, /^연구실 1502호 · 문서 점검 보고서\n문서: 가상 논문\n각주 3 · 인용 1 · 확인 필요 2/);
  assert.match(text, /■ 원문 바로 확인 \(인용 1\)\n1\. 가상법 제5조 — 조문 · 본문 1회/);
  assert.match(text, /! 빈 각주 — 주 2: 내용이 비어 있습니다/);
  assert.match(text, /! 중복 인용 — 주 3 = 주 1:/);
  assert.match(text, /✓ 번호 순서 1–3/);
});

test('foldWidth keeps offsets: full-width digits and punctuation read as ascii', () => {
  const t = '２０２５다２１１１３１';
  assert.equal(foldWidth(t), '2025다211131');
  assert.equal(foldWidth(t).length, t.length);
});

/* ---------------- 4. 편집기 연결 (app-hwp.js): 패널 · ＋ 각주 · 되돌리기 · 이동 ---------------- */

import { openHwp, visible, walk } from './site/shelf/hwpfile.js';
import * as FILE from './site/shelf/hwpfile.js';
import * as FACES from './site/shelf/hwpfaces.js';
import * as M from './site/shelf/docmodel.js';
import { hwpxBytes } from './site/shelf/hwpxkit.js';
import { smallPage } from './lib-small-page.mjs';
import { loadShelf } from './lib-module-harness.mjs';

const join = (list) => { const out = new Uint8Array(list.reduce((n, x) => n + x.byteLength, 0)); let i = 0; for (const x of list) { out.set(new Uint8Array(x.buffer || x, x.byteOffset || 0, x.byteLength), i); i += x.byteLength; } return out; };
const docBytes = () => join(hwpxBytes(M.textDoc('가상의 의견서', [
  { kind: 'heading', parts: ['Ⅰ. 쟁점'] },
  { kind: 'body', parts: ['국가배상법 제5조 제1항에 따라 대법원 2025. 12. 18. 선고 2025다211131 판결을 본다.', { note: '「국가배상법」 제5조 제1항.' }, ' 이어지는 문장.'] },
  { kind: 'body', parts: ['헌재 2026. 12. 23. 2026헌마1247 결정도 참고한다.', { note: '  ' }, ' 끝.'] },
  { kind: 'body', parts: ['둘째 문단.'] },
])));

test('편집기 문서 점검 패널: 인용 3개와 빈 각주를 보여 주고, ＋ 각주는 한 단계로 되돌려진다', async () => {
  const page = smallPage(), { document, getSelection } = page, said = []; let copied = '';
  const d = await openHwp(docBytes());
  const { HwpView } = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'doccheck.js'], {
    ...FILE, ...FACES, ...page, window: { CompressionStream: 1 }, navigator: { clipboard: { writeText: async (t) => { copied = t; } } }, isIOS: () => false, S: {}, I: { back: '' },
    uiGet: (k, v) => v, uiSet: () => {}, menu: async () => null, noNet: () => false, toast: (t) => said.push(t), renderBg: () => {},
    esc: (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    ResizeObserver: class { observe() {} disconnect() {} }, matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (f) => setTimeout(() => f(0), 0), cancelAnimationFrame: (id) => clearTimeout(id),
  });
  const host = page.el('div', 'hw-host'); document.body.append(host);
  const v = new HwpView(host, { id: 'f', name: '가상의 의견서.hwpx' }, d, null);
  await v.render(); await new Promise((r) => setTimeout(r, 30));
  assert.equal(v.panel.hidden, true, 'the panel is shut until asked for');
  assert.equal(v.checkData.cites.length, 3);
  assert.deepEqual(v.checkData.cites.map((c) => c.label), ['국가배상법 제5조', '대법원 2025다211131', '헌재 2026헌마1247']);
  assert.deepEqual(v.checkData.result.issues.map((it) => [it.kind, it.no]), [['empty', 2]]);
  v.act('check'); await new Promise((r) => setTimeout(r, 20));
  assert.equal(v.panel.hidden, false);
  const panelText = v.panel.textContent;
  for (const t of ['문서 점검', '원문 바로 확인', '＋ 각주', '원문', '인용 3', '빈 각주 — 주 2', '확인 필요 1', '점검 보고서 복사']) assert.ok(panelText.includes(t), t);
  assert.equal(v.panel.querySelectorAll('.hw-pc-cite').length, 3, 'three citation rows');
  assert.equal(v.panel.querySelectorAll('.hw-pc-iss').length, 1, 'one issue row');
  assert.equal(host.querySelector('.hw-pc-toggle').getAttribute('aria-pressed'), 'true');
  assert.equal(host.querySelector('.hw-pc-n').textContent, '1', 'the count shows on the toggle too');

  // ＋ 각주 at the caret: the note is written with the citation, numbered like the rest, and undone in one step
  v.setEditing(true);
  const l = d.sections[0].list, i2 = l.paras.findIndex((p) => p.c.includes('헌재')), b2 = [...v.arts[0]._body.children].find((b) => b._p === l.paras[i2]);
  v.caret(b2, visible(b2._p).length);
  v.selected();
  const steps0 = v.undo.length;
  const add = v.panel.querySelector('[data-add="law:국가배상법:5"]');
  assert.ok(add, 'the ＋ 각주 button of the law citation');
  const pBefore = l.paras[i2];
  v.onCheck({ target: add });
  const q = l.paras[i2], a = q.at.find((x) => x && x.k === 'note' && !pBefore.at.includes(x));
  assert.ok(a, 'a footnote stands in the paragraph');
  assert.equal(a.no, 3, 'numbered after the two notes already there');
  const text = [...walk(a.lists[0])].map((p) => p.c.replace(/\uFFFC/g, '')).join('').trim();
  assert.equal(text, '「국가배상법」 제5조 제1항');
  assert.equal(v.undo.length, steps0 + 1, 'one step of 되돌리기');
  assert.match(said.at(-1), /각주를 넣었습니다/);
  v.back(false);
  assert.equal(l.paras[i2].at.some((x) => x && x.k === 'note' && !pBefore.at.includes(x)), false, 'Ctrl+Z puts the whole note back');
  assert.equal(l.paras[i2], pBefore, 'the paragraph before the change stays');
  v.back(true);
  assert.ok(l.paras[i2].at.some((x) => x && x.k === 'note' && !pBefore.at.includes(x)), 'redo puts it back again');
  await new Promise((r) => setTimeout(r, 260));
  assert.equal(v.checkData.result.total, 3);

  // 이동: the caret goes into the note the issue names
  v.refreshCheck(); v.renderCheck();
  const go = v.panel.querySelector('[data-go="1"]'); assert.ok(go);
  v.onCheck({ target: go });
  const inb = v.inBlock(); assert.ok(inb && inb.closest && inb.closest('.hw-note') !== null, 'the caret stands in the note');

  // 점검 보고서 복사
  await v.copyReport();
  assert.match(copied, /^연구실 1502호 · 문서 점검 보고서\n문서: 가상의 의견서/);
  assert.match(copied, /■ 원문 바로 확인 \(인용 3\)/);
  assert.match(copied, /! 빈 각주 — 주 2/);

  // the panel closes again
  v.onCheck({ target: v.panel.querySelector('[data-pc="x"]') });
  assert.equal(v.panel.hidden, true); assert.equal(host.querySelector('.hw-pc-toggle').getAttribute('aria-pressed'), 'false');
});

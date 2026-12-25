// 판결문 from a file (judgment.js, judg-read.js, judg.js): what is a judgment and which, its text letter for letter in the fields
// the judgment window draws, and why a file is not taken. Courts, numbers, days, people and texts are invented; the files are made here
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { from } from './lib-pdf-node.mjs';
import { hwpxBytes } from './site/shelf/hwpxkit.js';
import { textDoc } from './site/shelf/docmodel.js';

const { judgmentOf } = await from('judgment.js'), { judgmentFile } = await from('judg.js'), { judgmentView, partHeads } = await from('cases.js');
const { PDFDocument } = await from('vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
const quiet = console.log; console.log = (...a) => (/^Warning: /.test(a[0]) ? 0 : quiet(...a));

/* ---- a PDF as a typesetter tags it: every glyph one em wide, a line cut at 34 of them, a space at its end kept ---- */
const WIDE = 34, TALL = 14, hex = (s) => [...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
function cutLines(text, wide) {
  const out = [];
  for (const line of text.split('\n')) {
    let rest = line;
    while (rest.length > wide) {
      let n = wide; while (rest[n - 1] !== ' ' && /[^\s가-힣]/.test(rest[n] + rest[n - 1])) n--;   // (a number, a mark: never first or parted)
      if (rest[n] === ' ') n++;
      out.push(rest.slice(0, n)); rest = rest.slice(n);
    }
    out.push(rest);
  }
  return out;
}
// blocks: 'a paragraph' ('\n' ends a line in it, ^1 a note's mark) · { h } a heading · { rows: [[cell | { s, down, wide }]] } · { pic: true }
function pdfOf(blocks, { tree = true, lock = '' } = {}) {
  const objs = [null, '<< /Type /Catalog /Pages 2 0 R /MarkInfo << /Marked true >> /StructTreeRoot 6 0 R >>', '', '<< /Type /Font /Subtype /Type0 /BaseFont /Made /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 5 0 R >>',
    '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Made /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 1000 /FontDescriptor << /Type /FontDescriptor /FontName /Made /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >> >>'];
  const stream = (s) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`, put = (s) => objs.push(s) - 1;
  put(stream('/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <0000> <FFFF> <0000> endbfrange endcmap end')); put('');
  const pages = [], kids = [];
  let page = null, row = 0;
  const turn = () => { page = { no: objs.push('') - 1, body: '', marks: 0 }; pages.push(page); row = 0; };
  const draw = (into, runs, x, size) => {   // one line's runs, each a numbered piece
    for (const [s, up] of runs) {
      const id = page.marks++;
      page.body += `/P << /MCID ${id} >> BDC BT /F ${up ? size / 2 : size} Tf 1 0 0 1 ${x} ${760 - row * 44 + (up ? 4 : 0)} Tm <${hex(s)}> Tj ET EMC\n`;
      const mcr = `<< /Type /MCR /Pg ${page.no} 0 R /MCID ${id} >>`;
      into.push(up ? `<< /Type /StructElem /S /Span /K ${mcr} >>` : mcr); x += s.length * size;
    }
  };
  const step = (n = 1) => { if (!page || row + n > TALL) turn(); };
  const elem = (role, k, more = '') => `<< /Type /StructElem /S /${role} ${more} /K [${k.join(' ')}] >>`;
  for (const b of blocks) {
    if (b.rows) {
      kids.push(elem('Table', b.rows.map((r) => {
        step(3); let deep = 1;
        const cells = r.map((c, i) => {
          const into = [], start = row, x = 100 + i * Math.floor(WIDE / r.length) * 10, ls = cutLines(c.s ?? c, i + 1 < r.length ? 10 : (100 + WIDE * 10 - x) / 10); deep = Math.max(deep, ls.length);
          ls.forEach((l) => { draw(into, [[l, false]], x, 10); row++; }); row = start;
          return elem('TD', into, `/A [<< /O /Table /RowSpan ${c.down || 1} /ColSpan ${c.wide || 1} >>]`);
        });
        row += deep; return elem('TR', cells);
      })));
      continue;
    }
    if (b.pic) { step(); page.body += `q 100 0 0 30 100 ${740 - row++ * 44} cm BI /W 1 /H 1 /CS /G /BPC 8 ID \x80 EI Q\n`; continue; }
    const into = [];
    for (const l of cutLines(b.h || b, b.h ? WIDE * 10 / 13 | 0 : WIDE)) { step(); draw(into, l.split(/(\^\d)/).filter(Boolean).map((s) => (s[0] === '^' ? [s[1], true] : [s, false])), 100, b.h ? 13 : 10); row++; }
    kids.push(elem('P', into));
  }
  pages.forEach((p, i) => {
    p.body += `/Artifact BMC BT /F 9 Tf 1 0 0 1 300 40 Tm <${hex(`- ${i + 1} -`)}> Tj ET EMC\n`;
    objs[p.no] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> >> /Contents ${put(stream(tree ? p.body : p.body.replace(/\/P << \/MCID \d+ >> BDC|\/Artifact BMC|EMC/g, '')))} 0 R >>`;
  });
  objs[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((p) => p.no + ' 0 R').join(' ')}] >>`;
  objs[6] = `<< /Type /StructTreeRoot /K [${elem('Document', kids)}] >>`;
  if (!tree) objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  let out = '%PDF-1.7\n'; const at = [];
  objs.forEach((o, i) => { if (i) { at[i] = out.length; out += `${i} 0 obj\n${o}\nendobj\n`; } });
  const start = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n${at.slice(1).map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size ${objs.length} /Root 1 0 R${lock} >>\nstartxref\n${start}\n%%EOF`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}

/* ---- an invented judgment ---- */
const LONG = '가상도시진흥법 제12조 제1항에 따른 가상시설 설치신고는 행정청의 수리를 필요로 하는 신고라고 보아야 하므로, 행정청이 “수리하지 아니한다.”라고 통지한 것은 항고소송의 대상이 되는 처분에 해당한다(가상대법원 2029. 3. 4. 선고 2028두1234 판결 등 참조). ';
const HEAD = { rows: [['사 건', '2030누101, 102(병합) 가상시설 설치신고 수리거부처분 취소'], ['원고, 항소인', '갑 주식회사\n소송대리인 법무법인 나래'], ['피고, 피항소인', '을시장'], ['판 결 선 고', '2031. 6. 25.']] };
const JUDGMENT = [
  { h: '가온고등법원 2031. 6. 25. 선고 2030누101 판결' }, '[가상시설설치신고수리거부처분취소]', '미간행 · 가상 자료실',
  { h: '판시사항' }, '[1] 가상시설 설치신고가 수리를 필요로 하는 신고인지 여부(적극)', '[2] 가상의 사례', { h: '판결요지' }, '[1] ' + LONG, { h: '참조조문' }, '가상도시진흥법 제12조', { h: '참조판례' }, '대법원 2029. 3. 4. 선고 2028두1234 판결',
  { h: '덧붙인 자료' }, '자료실에서 붙인 말', { h: '가 온 고 등 법 원' }, { h: '제　2　부' }, { h: '판　　결' }, HEAD,
  { h: '주　　　문' }, '원고의 항소를 기각한다.', { h: '청 구 취 지 및 항 소 취 지' }, '제1심판결을 취소한다.', { h: '이　　　유' },
  '1. 처분의 경위', LONG.repeat(6).trim(), '가. 원고의 신고 내용은 다음과 같다.', { rows: [['구분', '신고한 날', '비고'], [{ s: '갑', down: 2 }, '2030. 1. 2.', '첫째 시설'], ['2030. 3. 4.', '둘째 시설은 도로에 잇닿아 있다'], [{ s: '합계 두 건', wide: 2 }, '']] },
  '배치도는 아래와 같다.', { pic: true }, '2. 판단', '피고의 주장은 이유 없다^1. 다툼이 없다.', '재판장 판사 가나다 판사 라마바 판사 사아자',
  '^1 가상 규칙 제3조는 “신고한 날부터 7일 안에 통지한다.”라고 정한다.',
];
const REASON = `가온고등법원 제2부 판결
【사 건】 2030누101, 102(병합) 가상시설 설치신고 수리거부처분 취소
【원고, 항소인】 갑 주식회사 소송대리인 법무법인 나래
【피고, 피항소인】 을시장
【판 결 선 고】 2031. 6. 25.
【주문】
원고의 항소를 기각한다.
【청구취지 및 항소취지】
제1심판결을 취소한다.
【이유】
1. 처분의 경위
${LONG.repeat(6).trim()}
가. 원고의 신고 내용은 다음과 같다.
· 구분 | 신고한 날 | 비고
· 갑 | 2030. 1. 2. | 첫째 시설
· 〃 | 2030. 3. 4. | 둘째 시설은 도로에 잇닿아 있다
· 합계 두 건
배치도는 아래와 같다.
[그림: 원본 PDF 6쪽]
2. 판단
피고의 주장은 이유 없다¹. 다툼이 없다.
재판장 판사 가나다 판사 라마바 판사 사아자
【각주】
1) 가상 규칙 제3조는 “신고한 날부터 7일 안에 통지한다.”라고 정한다.`;

test('a tagged judgment: its parts, every letter and space, the table, the picture and the note, as the window draws them', async () => {
  const { row, d, why } = await judgmentFile(pdfOf(JUDGMENT));
  assert.equal(why, undefined);
  assert.deepEqual(row, { court: '가온고등법원', day: '2031-06-25', no: '2030누101', nos: ['2030누101', '2030누102'], kind: '판결', enbanc: false, name: '가상시설 설치신고 수리거부처분 취소' });
  assert.equal(d.reason.replace('사 건】', '사건】').replace('판 결 선 고】', '판결선고】'), REASON.replace('사 건】', '사건】').replace('판 결 선 고】', '판결선고】'));
  const { reason: _, ...rest } = d;
  assert.deepEqual(rest, { no: '2030누101', court: true, name: row.name, date: '2031. 6. 25.', courtName: '가온고등법원', kind: '판결', points: '[1] 가상시설 설치신고가 수리를 필요로 하는 신고인지 여부(적극)\n[2] 가상의 사례', summary: '[1] ' + LONG.trim(), laws: '가상도시진흥법 제12조', cites: '대법원 2029. 3. 4. 선고 2028두1234 판결', url: '', src: 'own' });
  assert.ok(!judgmentView({ ...d, own: 'a', summary: '[1] 가상시설\n설치신고' }).includes('가상시설 설치신고</p>'));   // (the window joins no two of its paragraphs)
  assert.match(judgmentView(d), /판시사항<\/h4>.*가온고등법원|가온고등법원.*판시사항<\/h4>/s);
  assert.deepEqual(partHeads(d.reason.split('\n')).filter(Boolean).map((h) => h.name), ['주문', '청구취지 및 항소취지', '이유', '1. 처분의 경위', '2. 판단', '각주']);
});
test('the same file not tagged: every letter there, and read as the same judgment', async () => {
  const { row, d, why } = await judgmentFile(pdfOf(JUDGMENT, { tree: false }));
  assert.equal(why, undefined);
  assert.deepEqual([row.court, row.day, row.nos], ['가온고등법원', '2031-06-25', ['2030누101', '2030누102']]);
  assert.ok(d.reason.includes(LONG.repeat(6).trim()));
  const letters = (t) => [...t.replace(/[\s·|〃【】]|^가온.*$|^\[그림.*$|각주/gm, '').replace(/¹|1\)/g, '1')].sort().join('');
  assert.equal(letters(d.reason), letters(REASON));
});
test('전원합의체, 결정, one page, a day of long ago', async () => {
  const short = (cite, head, order = '상고를 기각한다.') => [{ h: cite }, '[가상사건]', ...head, { h: '주　문' }, order, { h: '이　유' }, '이유 없다. 그러므로 주문과 같이 정한다.', '대법관 가나다(재판장) 라마바'];
  const whole = await judgmentFile(pdfOf(short('대법원 2031. 6. 25. 선고 2030두7 전원합의체 판결', [{ h: '대 법 원' }, { h: '판 결' }, { rows: [['사건', '2030두7 가상사건']] }])));
  assert.deepEqual([whole.row.enbanc, whole.row.kind, whole.d.kind], [true, '판결', '전원합의체 판결']);
  const order = await judgmentFile(pdfOf(short('대법원 2031. 6. 25.자 2030마8 결정', [{ h: '대 법 원' }, { h: '결 정' }], '재항고를 기각한다.')));
  assert.deepEqual([order.row.kind, order.d.date], ['결정', '2031. 6. 25.']);
  const asks = await judgmentFile(pdfOf(short('가온고등법원 2031. 7. 3.자 2030누9 위헌제청결정', [{ h: '가온고등법원' }, { h: '위헌제청결정' }], '위헌 여부에 관한 심판을 제청한다.')));
  assert.deepEqual([asks.row?.kind, asks.row?.no, asks.row?.day], ['결정', '2030누9', '2031-07-03']);
  const old = await judgmentFile(pdfOf(short('대법원 1962. 3. 4. 선고 4294행상12 판결', [{ h: '대 법 원' }])));
  assert.deepEqual([old.row.day, old.row.no], ['1962-03-04', '4294행상12']);
});
test('as the court prints it: the day from its head, a 결정 from its end, none otherwise', async () => {
  const print = (kind, more, end) => ['가 온 지 방 법 원', '제 3 부', kind, '사 건 2030카합9 가상처분효력정지', '신 청 인 갑', ...more, '주 문', '신청을 기각한다.', '이 유', LONG + '그러므로 주문과 같이 결정한다.', ...end, '재판장 판사 가나다'];
  assert.deepEqual((await judgmentFile(pdfOf(print('판 결', ['판 결 선 고 2031. 7. 1.'], []), { tree: false }))).row, { court: '가온지방법원', day: '2031-07-01', no: '2030카합9', nos: ['2030카합9'], kind: '판결', enbanc: false, name: '가상처분효력정지' });
  assert.equal((await judgmentFile(pdfOf(print('결 정', [], ['2031. 7. 2.']), { tree: false }))).d.date, '2031. 7. 2.');
  assert.equal((await judgmentFile(pdfOf(print('위 헌 제 청 결 정', [], ['2031. 7. 2.']), { tree: false }))).row?.kind, '결정');
  assert.equal((await judgmentFile(pdfOf([...print('결 정', [], ['2031. 7. 2.']), '별지', '처분 목록', '2019. 3. 4.'], { tree: false }))).d.date, '2031. 7. 2.');   // (not a day of what is annexed)
  for (const more of [[], ['판 결 선 고 2029. 7. 1.']]) assert.equal((await judgmentFile(pdfOf(print('결 정', more, []), { tree: false }))).why, '선고일을 읽지 못했습니다');   // (none, or one before it was filed)
});
test('a 한글 file (hwpx) reads the same way', async () => {
  const lines = ['가 온 행 정 법 원', '판 결', '사 건 2030구합11 가상허가취소', '판 결 선 고 2031. 5. 6.', '주 문', '원고의 청구를 기각한다.', '이 유', '1. 결론', '주문과 같이 판결한다.'];
  const parts = hwpxBytes(textDoc('가상', lines.map((t) => ({ kind: 'body', parts: [t] }))));
  const { row, d, why } = await judgmentFile(new Uint8Array(await new Blob(parts).arrayBuffer()), '판결문.hwpx');
  assert.equal(why, undefined);
  assert.deepEqual([row.no, row.day, row.name], ['2030구합11', '2031-05-06', '가상허가취소']);
  assert.match(d.reason, /^가온행정법원 판결\n+사 건 2030구합11 가상허가취소[^]*【주문】\n원고의 청구를 기각한다\.\n【이유】\n1\. 결론\n주문과 같이 판결한다\.$/);
});
test('why a file is not taken', async () => {
  const why = async (bytes) => (await judgmentFile(bytes)).why, whole = pdfOf(JUDGMENT), cut = '끝까지 담기지 않은 판결문입니다';
  const less = await PDFDocument.load(whole); less.removePage(less.getPageCount() - 1);
  assert.equal(await why(await less.save()), cut);   // (its last page gone, its feet still 1, 2, 3 …)
  const some = await PDFDocument.create(), from1 = await PDFDocument.load(whole);
  for (const p of await some.copyPages(from1, [0, 1, 2, 3])) some.addPage(p);
  assert.equal(await why(await some.save()), cut);
  assert.equal(await why(pdfOf(JUDGMENT.slice(0, -4), { tree: false })), cut);
  assert.equal(await why(pdfOf(JUDGMENT.filter((b) => b.h !== '이　　　유'))), cut);
  const front = JUDGMENT.slice(0, JUDGMENT.findIndex((b) => b.h === '이　　　유') + 1);
  assert.equal(await why(pdfOf([...front, '1. 처분의 경위', LONG.repeat(3).slice(0, -40).trim()])), cut);   // (the first pages printed anew: whole as a file)
  assert.equal(await why(pdfOf([...front, '1. 결론', '항소를 기각한다.'])), undefined);
  assert.equal(await why(pdfOf([{ pic: true }, { pic: true }])), '글자가 없는 파일입니다');
  assert.equal(await why(whole.slice(0, whole.length >> 1)), '열 수 없는 파일입니다');
  assert.equal(await why(pdfOf(JUDGMENT, { lock: ` /ID [<00> <00>] /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${'0a'.repeat(32)}> /U <${'0b'.repeat(32)}> >>` })), '암호가 걸린 파일입니다');
  assert.equal(await why(new TextEncoder().encode('가상의 글')), '열 수 없는 파일입니다');
  assert.equal(await why(pdfOf(['헌 법 재 판 소', '결 정', '사 건 2030헌마5 가상 위헌확인', '선 고 일 2031. 5. 29.', '주 문', '심판청구를 기각한다.', '이 유', LONG])), '헌법재판소 결정은 넣지 않습니다');
  assert.equal(await why(pdfOf([{ h: '가온고등법원 2031. 6. 25. 선고 2030누101 판결' }, '가나다', { h: '판시사항' }, '[1] 가상시설', { h: '연구' }, LONG])), '판결문이 아닙니다');
});
test('a table that says it is a hundred million cells wide is read as one of a hundred', async () => {
  const { d } = await judgmentFile(pdfOf([...JUDGMENT.slice(0, -4), { rows: [[{ s: '가', wide: 1e8 }, '나']] }, '주문과 같이 판결한다.']));
  assert.match(d.reason, /\n· 가[ |〃]*\| 나\n/);
});
test('a paper about a judgment is none, in whatever way it opens', () => {
  const cite = '대법원 2031. 6. 25. 선고 2030두4995 전원합의체 판결';
  for (const t of [
    ['판례평석', cite, '가나다*', '[사실관계]', '[판결요지]'], ['신고의 수리와 행정소송', cite, '가나다(가온대학교 법학전문대학원 교수)', 'Ⅰ. 사건의 개요', '판결요지'],
    [cite, '가나다', '판시사항', '[1] 신고', '판결요지'], [cite, '【판시사항】', '[1] 신고', '* 가온대학교 법학전문대학원 교수, 법학박사'], [cite, '대상판결의 의의', '주문'],
    ['집회의 자유', '가나다', '목차', cite + '은'], ['헌재 2031. 5. 29. 2028헌마1234 결정', '가나다', '결정요지'], ['헌법재판소 2031. 5. 29. 선고 2028헌마1234 결정', '[위헌확인]', '【판시사항】'],
    ['대법원 2001. 6. 25. 선고 2030두4995 판결', '[가상]', '【주문】'], [cite], [],
  ]) assert.equal(judgmentOf(t), null, t.join(' / '));
});
test('the citation in its forms: joined numbers, 지원, 재판부 도시, brackets', () => {
  const nos = (t) => judgmentOf([t, '[가상]', '【주문】'])?.nos;
  assert.deepEqual(nos('가온고등법원(나래) 2031. 6. 25. 선고 2030나4995, 5001(병합), 2031나3(반소) 판결'), ['2030나4995', '2030나5001', '2031나3']);
  assert.deepEqual(nos('가온지방법원 나래지원 2031. 3. 2. 선고 2029고단12, 2030고단7 판결'), ['2029고단12', '2030고단7']);
  assert.deepEqual(nos('가온지법 2031. 3. 2. 선고 95초기17 판결'), ['95초기17']);
  assert.equal(judgmentOf(['가상허가취소', '[대법원 2031. 6. 25. 선고 2030두1 판결]', '【판시사항】']).name, '가상허가취소');
  assert.equal(judgmentOf(['가온행정법원 2031. 5. 10. 선고 2030구합5 판결 [처분취소]', '주문']).name, '처분취소');
  assert.equal(judgmentOf(['대법원 2031. 6. 25. 선고 2030두1 판결', '[가상허가취소][공2031하,1000]', '【전문】']).name, '가상허가취소');
});

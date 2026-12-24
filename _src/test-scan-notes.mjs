// The notes of a scan: the engine reads the numbers at the foot, and hardly ever the raised ones in the text. Those are found in
// the picture and read apart; one left unread is told by the two beside it where it can be no other; else nothing opens.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const row = (y, text, { x0 = 0.12, x1 = 0.88, h = 0.015, up } = {}) => [x0, y, x1, y + h, text.split(' ').map((w, i, a) => [x0 + ((x1 - x0) * i) / a.length, x0 + ((x1 - x0) * (i + 0.9)) / a.length, w]), ...(up ? [up.map(([x, t]) => [x, y, x + 0.018, y + 0.008, t])] : [])];
const TEXT = '입법자는 평등심사의 기준을 정하면서 과거의 결정과 달리 현실의 변화를 이유로 결론을 바꾸었다.';
// a page: ten lines of text, the raised pieces on some; a space; the notes in smaller print, closer together
const page = (up, notes, foot = '- 101 -') => [
  ...Array.from({ length: 10 }, (_, i) => row(0.1 + i * 0.025, TEXT, { up: up[i] })),
  ...notes.map(([t, short], i) => row(0.42 + i * 0.016, t, { h: 0.011, x1: short ? 0.5 : 0.88 })), row(0.95, foot, { x0: 0.47, x1: 0.53 })];
const NOTES = [['28) 한가상, 재산권의 사회적 기속과 그 한계', 1], ['29) 홍길동, 선거제도와 대표성에 관한 연구, 공법연구 제51집 제3호, 한국공'], ['법학회, 2023, 33면.', 1], ['30) 위의 글, 216면.', 1]];

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const at = (f) => new URL(dir + f, import.meta.url), A = await import(at('analyze.js')), { Reader } = await import(at('reader.js')), O = await import(at('ocr.js'));
  const nos = (lines) => A.scanFootnotes(lines).refs.map((r) => [r.no, Math.round(r.y * 1000)]);

  test(dir + ' the raised numbers of a scan are those of its notes, in their order', () => {
    const f = A.scanFootnotes(page({ 1: [[0.4, '28)']], 4: [[0.3, '']], 7: [[0.7, '30)']] }, NOTES));
    assert.deepEqual(f.notes.map((n) => [n.no, n.text]), [[28, '한가상, 재산권의 사회적 기속과 그 한계'], [29, '홍길동, 선거제도와 대표성에 관한 연구, 공법연구 제51집 제3호, 한국공 법학회, 2023, 33면.'], [30, '위의 글, 216면.']]);
    assert.deepEqual(f.refs.map((r) => [r.no, r.x]), [[28, 0.4], [29, 0.3], [30, 0.7]]);
    // (the first and the last on the page likewise)
    assert.deepEqual(nos(page({ 1: [[0.4, '']], 4: [[0.3, '29']], 7: [[0.7, '0)']] }, NOTES)), [[28, 125], [29, 200], [30, 275]]);
    // (two on one line, left to right)
    assert.deepEqual(A.scanFootnotes(page({ 1: [[0.7, '29'], [0.4, '28']], 7: [[0.7, '']] }, NOTES)).refs.map((r) => [r.no, r.x]), [[28, 0.4], [29, 0.7], [30, 0.7]]);
  });

  test(dir + ' what is not sure is left: one too many or too few with hardly any read, none read, a list in the text, two columns', () => {
    assert.deepEqual(nos(page({ 1: [[0.4, '']], 4: [[0.3, '']], 7: [[0.7, '']] }, NOTES)), [], 'none read');
    assert.deepEqual(nos(page({ 1: [[0.4, '']], 2: [[0.4, '']], 4: [[0.3, '29)']], 7: [[0.7, '']], 8: [[0.7, '']] }, NOTES)), [[29, 200]], 'only the one read');
    assert.deepEqual(nos(page({ 4: [[0.3, '29)']], 7: [[0.7, '29)']] }, NOTES)), [], 'read twice');
    // as many as the notes, but a speck is one of them and the note 30 was not found: 29 must not open 30
    assert.deepEqual(nos(page({ 1: [[0.4, '28)']], 2: [[0.2, '']], 5: [[0.6, '']] }, NOTES)), [[28, 125]], 'two side by side unread');
    // a note with a word the engine did not believe in itself (it keeps how sure it was): not shown, the others are
    const odd = page({ 1: [[0.4, '28)']], 4: [[0.3, '29)']], 7: [[0.7, '30)']] }, NOTES); odd.at(-2)[4].push([0.4, 0.45, '8800따', 0]);
    assert.deepEqual(A.scanFootnotes(odd).notes.map((n) => n.no), [28, 29]);
    const list = Array.from({ length: 12 }, (_, i) => row(0.1 + i * 0.025, i > 8 ? `${i - 8}) ${TEXT}` : TEXT, { up: i === 2 ? [[0.4, '2)']] : undefined }));
    assert.deepEqual(A.scanFootnotes(list).notes, [], 'a list set as the text is');
    const two = page({ 1: [[0.4, '28)']], 4: [[0.3, '29)']], 7: [[0.7, '30)']] }, NOTES).map((l) => [...l.slice(0, 4), [[0.12, 0.47, '왼쪽 단의 글'], [0.52, 0.88, '오른쪽 단의 글']], ...l.slice(5)]);
    assert.deepEqual(A.scanFootnotes(two).refs, [], 'read across two columns');
    // (a note whose number was not read: the one before it is not shown with the other's words)
    const lost = [NOTES[0], ['같은 취지로 최가상, 집회의 자유와 사전신고제', 1], ['또 다른 글, 33면.', 1], NOTES[3]];
    assert.deepEqual(A.scanFootnotes(page({}, lost)).notes.map((n) => n.no), [30]);
    assert.deepEqual(A.scanFootnotes([]).refs, []);
  });

  test(dir + ' a tap on the raised number of a scan opens its note, with what stands of it on the next page', async () => {
    const run = [['31) 헌법재판소는 위임입법의 한계를 판단하면서 규범의 문언뿐 아니라 입법 연혁과']], next = [['체계적 지위를 함께 고려하여야 한다고 본다.', 1], ['32) 위의 글, 10면.', 1], ['33) 앞의 책, 45면.', 1], ['34) 위의 책, 46면.', 1]];
    const ocr = [page({ 2: [[0.5, '31)']] }, run), page({ 1: [[0.4, '32)']], 5: [[0.4, '33)']] }, next)];
    const rd = Object.assign(Object.create(Reader.prototype), { A, ocr, lineEnds: () => ({ inWord: () => false }), pages: ocr.map((_, n) => ({ n, items: { n, W: 500, H: 700, items: [] } })) });
    const p = rd.pages[0], n = rd.localFoot(p, 0.51 * 500, 0.153 * 700, 4);
    assert.equal(n.no, 31); assert.equal(rd.localFoot(p, 0.2 * 500, 0.153 * 700, 4), undefined);
    assert.equal(await rd.wholeNote(p, n), '헌법재판소는 위임입법의 한계를 판단하면서 규범의 문언뿐 아니라 입법 연혁과 체계적 지위를 함께 고려하여야 한다고 본다.');
    let shown; Object.assign(rd, { scale: 1, scroller: { scrollTop: 0, scrollLeft: 0 }, hideNote() {}, noteShow: (x) => { shown = x; } });
    const was = globalThis.document; globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
    try { assert.equal(rd.footTap(p, 0.51, 0.153, 1, 1, 'touch'), true); assert.equal(rd.footTap({ ...p }, 0.2, 0.9, 1, 1, 'touch'), undefined); rd.footTap(p, 0.51, 0.153, 1, 1, 'touch'); await new Promise((ok) => setTimeout(ok, 420)); } finally { globalThis.document = was; }
    assert.equal(shown.no, 31);
  });

  test(dir + ' the small ink over a line is found; a quotation mark, a part of a letter and a full stop are not', () => {
    const W = 500, H = 60, px = new Uint8ClampedArray(W * H * 4).fill(240), box = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px[(y * W + x) * 4] = 40; };
    // letters 26 tall on the foot at 45; after the fourth ".12)", after the sixth a quotation mark; the seventh is one read without its left part
    const symbols = [];
    for (let i = 0; i < 8; i++) { const x = 20 + i * 40 + (i > 3 ? 40 : 0); if (i < 6) box(x, 19, x + 24, 45); else { box(x, 21, x + 12, 34); box(x + 14, 19, x + 18, 45); } symbols.push({ text: '다', bbox: { x0: i < 6 ? x : x + 14, y0: 19, x1: i < 6 ? x + 24 : x + 18, y1: 45 } }); }
    box(168, 42, 171, 45); box(173, 18, 179, 31); box(181, 18, 187, 31); box(189, 17, 192, 34); box(285, 18, 287, 26); box(289, 18, 291, 26);
    const ln = { bbox: { x0: 20, y0: 17, x1: 380, y1: 45 }, baseline: { x0: 20, y0: 45, x1: 380, y1: 45 }, words: [{ symbols }] };
    const got = O.raisedIn(px, W, H, ln);
    assert.equal(got.length, 1); assert.ok(Math.abs(got[0].x0 - 173) < 2 && Math.abs(got[0].x1 - 192) < 2, JSON.stringify(got));
    assert.deepEqual(O.raisedIn(px, W, H, { ...ln, baseline: null }), []);
  });
}

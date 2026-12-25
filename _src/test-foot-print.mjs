// The foot of a page: a passage quoted in small print there is the text's and no note; a page number printed on the line of the
// notes is no part of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const W = 480, H = 680, X = 60, CW = 360;   // the column
const BODY = '입법자는 평등심사의 기준을 정하면서 과거의 결정과 달리 결론을 바꾸었다고 본다', QUOTE = ['대법원은 재산권의 사회적 기속을 설명하면서 법익의', '균형성 단계에서 비로소 공익의 무게를 실질적으로', '저울질하는 태도를 보인다'];
const line = (s, x, y, h, w) => ({ s, x, y, w, h, f: 'f' });
const note = (no, y, t = '홍길동, 가상의 논문, 33면.') => line(`${no}) ${t}`, X, y, 8, 300);
// page n: the text with one raised number, then what `low` gives
const page = (n, no, low, two) => ({ n, W: two ? 2 * W - 80 : W, H, items: [
  ...Array.from({ length: 24 }, (_, i) => line(BODY, X, 80 + i * 18, 11, CW)), ...(no ? [line(`${no})`, X + CW + 1, 80 + 9 * 18 - 4, 6, 9)] : []), ...low] });
const quoted = (y, x = X + 20, w = CW - 40) => [line(QUOTE[0], x, y, 8.5, w), line(QUOTE[1], x, y + 12, 8.5, w), line(QUOTE[2], x, y + 24, 8.5, w * 0.6)];
const flat = (t) => t.replace(/\s/g, '');

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const A = await import(new URL(dir + 'analyze.js', import.meta.url));
  const parts = (p, st) => A.pageText(p, st).split('\n\n').map(flat), q = flat(QUOTE.join(''));

  test(dir + ' a passage quoted in small print at the foot is the text, with notes under it or none; the rest of a note is not', () => {
    const plain = page(0, 5, [note(5, 610)]), alone = page(1, 0, quoted(520)), over = page(2, 6, [...quoted(520), note(6, 560), note(7, 571)]);
    const rest = page(3, 7, [line('이 점은 앞서 본 바와 같이 입법자의 형성의 자유와 관련하여 여러 차례 다루어진 바 있으며', X + 12, 560, 8, CW - 12), line('학설도 대체로 이를 따르고 있으나 근거는 서로 다르다고 하겠고 그 한계를', X + 12, 571, 8, CW - 14), line('어디에 둘 것인지는 더 살펴야 한다.', X + 12, 582, 8, 150), note(7, 593)]);
    const st = A.docStats([plain, alone, over, rest]);
    let [text, notes = ''] = parts(alone, st); assert.ok(text.endsWith(q)); assert.equal(notes, '');
    [text, notes] = parts(over, st); assert.ok(text.endsWith(q)); assert.ok(!notes.includes(q) && notes.startsWith('6)'));
    assert.deepEqual(A.footnotes(over, st).refs.map((r) => r.no), [6]);
    [text, notes] = parts(rest, st); assert.ok(notes.startsWith('이점은앞서'), 'set in at the left alone: a note going on');
    assert.deepEqual(A.footQuotes(alone, st).map((b) => b.map((v) => Math.round(v * 100))), [[17, 75, 83, 80]]); assert.deepEqual(A.footQuotes(rest, st), []);
    // two lines may be anything: left with the notes, as before
    assert.equal(parts(page(4, 0, quoted(520).slice(1)), st).length, 2);
  });

  test(dir + ' a page number printed on the line of the notes is left out of them, and they are linked', () => {
    const last = 600, no = (n, s, x = 232, y = last + 2) => line(s ?? String(101 + n), x, y, 11, 16);
    const pages = Array.from({ length: 6 }, (_, n) => page(n, 10 + n, [note(10 + n, last, '홍길동, 가상의 논문, 공법연구 제51집 제3호, 33면.'), no(n)]));
    const st = A.docStats(pages); assert.equal(st.folio.off, 101);
    for (const p of pages) {
      const f = A.footnotes(p, st); assert.deepEqual([f.refs.map((r) => r.no), f.notes.map((n) => n.text)], [[10 + p.n], ['홍길동, 가상의 논문, 공법연구 제51집 제3호, 33면.']]);
      assert.ok(!A.pageText(p, st).includes(String(101 + p.n)));
      assert.ok(!A.pageTextParts(p, st).some(([k]) => p.items[k].s === String(101 + p.n)));
    }
    // the same number at that very place, but a part of the words around it
    const words = { ...pages[2], items: [...pages[2].items.slice(0, -2), line('12) 가상법 제', X, last, 8, 172), line('103', 232, last, 8, 16), line('조 참조.', 248, last, 8, 40)] };
    assert.match(A.footnotes(words, st).notes[0].text, /제 ?103 ?조/);
    // a number that does not go up with the pages is none
    const still = pages.map((p) => ({ ...p, items: [...p.items.slice(0, -1), no(0)] })); assert.equal(A.docStats(still).folio, null);
  });

  test(dir + ' the page number set as the notes are, right under them, is no part of the last one; the last figures of a note are', () => {
    const last = 610, low = (n, s = String(255 + n), x = X, y = last + 13) => line(s, x, y, 8, 14);
    const paper = (count, foot) => Array.from({ length: count }, (_, n) => page(n, 10 + n, [note(10 + n, last, '홍길동, 가상의 논문, 공법연구 제51집 제3호, 33면 참조.'), foot(n)]));
    // at the outer edge of even pages, in the middle on odd ones; with dashes; a paper too short to tell its numbering
    for (const [count, foot] of [[8, (n) => low(n, undefined, n % 2 ? 232 : X)], [8, (n) => low(n, `- ${255 + n} -`)], [2, (n) => low(n)]]) {
      const pages = paper(count, foot), st = A.docStats(pages); assert.equal(!!st.folio, count > 2);
      for (const p of pages) { assert.deepEqual(A.footnotes(p, st).notes.map((n) => n.text), ['홍길동, 가상의 논문, 공법연구 제51집 제3호, 33면 참조.']); assert.ok(!/25\d|26\d/.test(A.pageText(p, st))); }
    }
    const pages = paper(8, (n) => line(String(255 + n), 232, 660, 8, 14)), st = A.docStats(pages), broken = page(3, 13, [note(13, last, '헌재 2014. 10. 30. 2012헌마190등, 판례집 26-2상, 668,'), low(0, '676'), line('258', 232, 660, 8, 14)]);
    assert.equal(A.footnotes(broken, st).notes[0].text, '헌재 2014. 10. 30. 2012헌마190등, 판례집 26-2상, 668, 676');
  });

  test(dir + ' two columns are told where one is full of notes, and on a last page with a line or two in the right one', () => {
    const at = (x, k, s, h = 10, w = 222) => line(s, x, 90 + 16 * k, h, w), text = (x, from, to) => Array.from({ length: to - from }, (_, i) => at(x, from + i, `단의 본문 ${from + i}번째 줄에서 이어지는 글`));
    const small = (x, from, ls) => ls.map((s, i) => line(s, x, 90 + 16 * from + 12 * i, 8, 222)), two = (n, items) => ({ n, W: 595, H: 842, items });
    const full = two(4, [...text(56, 0, 34), ...text(315, 0, 4), line('7)', 278, 86, 5, 8), line('8)', 537, 86, 5, 8), ...small(56, 35, ['7) 왼쪽 단의 짧은 각주이다.']), ...small(315, 5, ['8) 오른쪽 단을 채우는 긴 각주이다.', ...Array.from({ length: 36 }, (_, i) => `그 긴 각주가 ${i}번째 줄로 이어진다`)])]);
    const plain = (n) => two(n, [...text(56, 0, 40), ...text(315, 0, 40)]), papers = [0, 1, 2, 3, 5].map(plain);
    const end = two(6, [...text(56, 0, 30), line('9)', 278, 86, 5, 8), ...small(56, 32, ['9) 왼쪽 단의 마지막 각주가 옆 단으로']), ...small(315, 32, ['넘어가서 끝난다.'])]);
    const st = A.docStats([...papers, full, end]), f = A.footnotes(full, st);
    assert.deepEqual(f.notes.map((n) => [n.no, n.text.slice(0, 11)]), [[7, '왼쪽 단의 짧은 각주'], [8, '오른쪽 단을 채우는 ']]); assert.ok(!f.notes[1].text.includes('본문'));
    assert.equal(A.twoColumns(end, st), true); assert.deepEqual(A.footnotes(end, st).notes.map((n) => n.text), ['왼쪽 단의 마지막 각주가 옆 단으로']);
    // a page read straight across in such a paper stays so
    assert.equal(A.twoColumns(two(8, Array.from({ length: 30 }, (_, i) => line('두 단을 가로지르는 초록의 한 줄이 이 쪽을 채운다', 56, 90 + 16 * i, 10, 480))), st), false);
  });

  test(dir + ' a note asked from a passage quoted in small print opens; a number of a table does not take its place', () => {
    const q = (y, no) => [...quoted(y), line(`${no})`, X + 20 + (CW - 40) * 0.6 + 1, y + 20, 5, 8)], notes = [note(5, 610), note(6, 621), note(7, 632)];
    const with_ = (n, items, no = 5) => { const p = page(n, no, notes); p.items = p.items.filter((it) => it.h !== 11 || it.y < 330).concat(items); return p; };
    const quote = with_(0, [...q(350, 6), line(BODY, X, 420, 11, CW), line('7)', X + CW + 1, 416, 6, 9)]), table = with_(1, [line('구분 2020년', X + 40, 350, 8.5, 80), line('5)', X + 121, 346, 5, 8), line(BODY, X, 420, 11, CW)]), order = with_(2, [...q(350, 6), line(BODY, X, 420, 11, CW)], 7);
    const st = A.docStats([quote, table, order]), nos = (p) => A.footnotes(p, st).refs.map((r) => r.no);
    assert.deepEqual(nos(quote), [5, 6, 7]); assert.deepEqual(Object.keys(A.footnotes(quote, st).refs[0]), ['no', 'x', 'y', 'w', 'h', 'ks']);
    assert.deepEqual(nos(table), [5]); assert.deepEqual(nos(order), [7], 'after the 7: a number of something else');
  });
}

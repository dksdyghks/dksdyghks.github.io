// 한글 files on the shelf (hwpfile.js): read, changed and written back, with what was not touched left as it was. Both kinds are
// made here: .hwpx by the app's own writer, .hwp as the smallest file of its records (no one's document is in the repository).
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { openHwp, edit, split, merge, walk, isHwp, counted, setChar, setPara, setBreak, insertNote, removeAt, insertTable, addRow, addCol, delRow, delCol, slice, paste, pages, cut, typed, visible, lookAt, notesOf, OBJ } from './site/shelf/hwpfile.js';
import * as FILE from './site/shelf/hwpfile.js';
import * as FACES from './site/shelf/hwpfaces.js';
import * as M from './site/shelf/docmodel.js';
import { hwpxBytes, hwpxParts } from './site/shelf/hwpxkit.js';
import { ZipWriter, crc32 } from './site/shelf/zipkit.js';
import { loadShelf } from './lib-module-harness.mjs';
import { smallPage } from './lib-small-page.mjs';

const join = (list) => { const out = new Uint8Array(list.reduce((n, x) => n + x.byteLength, 0)); let i = 0; for (const x of list) { out.set(new Uint8Array(x.buffer || x, x.byteOffset || 0, x.byteLength), i); i += x.byteLength; } return out; };
const le = (n, ...v) => { const b = new Uint8Array(n * v.length), d = new DataView(b.buffer); v.forEach((x, i) => (n === 4 ? d.setUint32(i * 4, x >>> 0, true) : d.setUint16(i * 2, x, true))); return b; };
const rec = (tag, level, data) => join([le(4, (tag | level << 10 | 0xfff << 20)), le(4, data.length), data]);
const chars = (s) => le(2, ...[...s].map((c) => c.charCodeAt(0)));
// the shapes a document has: a face for each script, a border, two character shapes (the second as files carry a line that is not drawn), a paragraph shape and a 각주 style
const name = (s) => join([le(2, s.length), chars(s)]), INFO = (begin = 1) => join([rec(16, 0, join([le(2, 1, begin), new Uint8Array(22)])), rec(17, 0, le(4, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 0, 0, 0, 1, 1, 0, 0, 0)), ...Array.from({ length: 7 }, () => rec(19, 1, join([new Uint8Array([1]), name('바탕')]))), rec(20, 1, new Uint8Array(40)),
  ...[0, 1 << 18 | 15 << 26].map((bits) => { const d = new Uint8Array(74); d.set(le(4, 1000, bits), 42); d.set(le(4, 0xffffffff), 60); return rec(21, 1, d); }), rec(25, 1, join([le(4, 0, 0, 0, 0, 0, 0, 160), new Uint8Array(18), le(4, 0, 160)])), rec(26, 1, join([name('각주'), name('Footnote'), new Uint8Array(4), le(2, 0, 1)]))]);
// (marks: the controls before its text, [code, record, the records under it]; line: how 한글 laid it out)
const turned = (id) => new Uint8Array([...id].reverse().map((c) => c.charCodeAt(0)));
function para(text, last, level = 0, { marks = [], line = false } = {}) {
  const u = join([...marks.map(([code, d]) => join([le(2, code), d.subarray(0, 4), new Uint8Array(8), le(2, code)])), chars(text + '\r')]), n = u.length / 2;
  return join([rec(66, level, join([le(4, (n | (last ? 0x80000000 : 0)), marks.reduce((m, [c]) => m | 1 << c, 0)), le(2, 0, marks.length ? 0x300 : 0, 1, 0, line ? 1 : 0), le(4, 0), le(2, 0)])), rec(67, level + 1, u), rec(68, level + 1, le(4, 0, 0)), ...(line ? [rec(69, level + 1, le(4, 0, 0, 1000, 1000, 850, 600, 0, 42520, 0x60000))] : []), ...marks.map(([, d, k = []]) => join([rec(71, level + 1, d), ...k.map((x) => (x.byteLength ? x : rec(x[0], level + 2, x[1])))]))]);
}
function hwp(paras, flags = 0, tail = new Uint8Array(0), deep = 0, begin = 1) {   // (tail: records that stand under the last paragraph; deep: so does what fills the file up; begin: the document's first page)
  // a compound file: three streams, each of 4096 bytes or more (so no small-stream table)
  const pad = (b) => (b.length < 4096 ? join([b, new Uint8Array(4096 - b.length)]) : b), small = flags & 1, filler = (deep) => rec(900, deep, Uint8Array.from({ length: 6000 }, (_, i) => (small ? (i * i * 31 + i * 7) >> 5 & 255 : 0))), pack = (b) => (small ? new Uint8Array(deflateRawSync(b)) : pad(b));
  const head = new Uint8Array(4096); head.set(new TextEncoder().encode('HWP Document File')); head.set(le(4, 0x05000300, flags), 32);
  const streams = [['FileHeader', head], ['DocInfo', pack(join([INFO(begin), filler(0)]))], ['Section0', pack(join([...paras.map((t, i) => para(t.text ?? t, i === paras.length - 1, 0, t)), tail, filler(deep)]))]];
  const fat = [0xfffffffd], body = [], at = []; const chain = (b) => { const n = Math.ceil(b.length / 512), s = fat.length; for (let i = 0; i < n; i++) fat.push(i === n - 1 ? 0xfffffffe : s + i + 1); const p = new Uint8Array(n * 512); p.set(b); body.push(p); return s; };
  for (const [, b] of streams) at.push(chain(b));
  const entry = (name, type, left, right, child, start, size) => { const e = new Uint8Array(128); e.set(chars(name)); e.set(le(2, (name.length + 1) * 2), 64); e[66] = type; e[67] = 1; e.set(le(4, left, right, child), 68); e.set(le(4, start, size), 116); return e; };
  const no = 0xffffffff, dir = chain(join([entry('Root Entry', 5, no, no, 2, 0xfffffffe, 0), entry('FileHeader', 2, no, no, no, at[0], streams[0][1].length), entry('DocInfo', 2, no, 3, no, at[1], streams[1][1].length), entry('BodyText', 1, no, 1, 4, 0, 0), entry('Section0', 2, no, no, no, at[2], streams[2][1].length), new Uint8Array(384)]));
  assert.ok(fat.length <= 128); while (fat.length < 128) fat.push(no);
  const h = new Uint8Array(512); h.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); h.set(le(2, 0x3e, 3, 0xfffe, 9, 6), 24); h.set(le(4, 1, dir, 0, 4096, 0xfffffffe, 0, 0xfffffffe, 0, 0), 44); h.fill(255, 80); h.set(le(4, 0), 76);
  return join([h, le(4, ...fat), ...body]);
}
const hwpx = () => join(hwpxBytes(M.textDoc('가상의 의견서', [{ kind: 'heading', parts: ['Ⅰ. 쟁점'] }, { kind: 'body', parts: ['첫째 문단이다.', { note: '홍길동, 앞의 글, 3면.' }, ' 이어지는 문장.'] }, { kind: 'body', parts: ['둘째 & <문단>'] }])));
const texts = (d) => [...walk(d.sections[0].list)].map((p) => p.c);

for (const [name, make] of [['.hwpx', hwpx], ['.hwp', () => hwp(['Ⅰ. 쟁점', '첫째 문단이다. 이어지는 문장.', '둘째 & <문단>'])]]) {
  test(name + ' changed, saved and opened again says the same, and only what was changed differs', async () => {
    const bytes = make(), doc = await openHwp(bytes), list = doc.sections[0].list, before = texts(doc);
    assert.equal(doc.changed(), false);
    assert.deepEqual(texts(await openHwp(await doc.save())), before);
    const p = list.paras.find((x) => x.c.startsWith('첫째')), i = list.paras.indexOf(p);
    list.paras = list.paras.map((x) => (x === p ? edit(p, 0, 2, '세 번째 <새> &') : x));
    assert.equal(p.c.slice(0, 2), '첫째', 'the paragraph before the change stays, for 되돌리기');
    split(list, i, 9); assert.equal(texts(doc).length, before.length + 1);
    assert.ok(doc.changed());
    const again = await openHwp(await doc.save());
    assert.deepEqual(texts(again), texts(doc));
    assert.ok(texts(again).includes('세 번째 <새> &'.slice(0, 9)));
    const l2 = again.sections[0].list; merge(l2, i + 1);
    assert.ok(texts(await openHwp(await again.save())).some((t) => t.startsWith('세 번째 <새> &')));
  });
}
test('a note stays with its place in the text', async () => {
  const doc = await openHwp(hwpx()), list = doc.sections[0].list, i = list.paras.findIndex((p) => p.at.some((a) => a && a.k === 'note'));
  assert.ok(i >= 0); list.paras = list.paras.map((p, k) => (k === i ? edit(p, 0, 0, '앞에 넣은 말 ') : p));
  const p = (await openHwp(await doc.save())).sections[0].list.paras[i], at = p.at.findIndex((a) => a && a.k === 'note');
  assert.ok(p.c.slice(0, at).endsWith('첫째 문단이다.')); assert.match(p.at[at].lists[0].paras.map((x) => x.c).join(''), /홍길동, 앞의 글, 3면/);
});
test('a file that cannot be read says why', async () => {
  await assert.rejects(openHwp(hwp(['가'], 2)), (e) => e.hwp && /암호/.test(e.message));
  await assert.rejects(openHwp(hwp(['가'], 4)), (e) => e.hwp && /배포용/.test(e.message));
  await assert.rejects(openHwp(new TextEncoder().encode('%PDF-1.7 not a document')), (e) => e.hwp === true);
  assert.ok(isHwp('가.HWP') && isHwp('나.hwpx') && !isHwp('다.hwp.pdf'));
});
test('numbers in front of a paragraph are written as 한글 writes them', () => {
  assert.deepEqual([[3, 0], [2, 1], [4, 2], [2, 8], [21, 12], [3, 13]].map(([n, f]) => counted(n, f)), ['3', '②', 'IV', '나', '이십일', '三']);
});

const packed = (parts) => { const z = new ZipWriter({ asciiOnly: true }), out = []; for (const [path, text] of Object.entries(parts)) { const b = new TextEncoder().encode(text); out.push(z.head(path, b.length, crc32(b)), b); } return join([...out, z.end()]); };
const MADE = [['.hwpx', hwpx], ['.hwp', () => hwp(['Ⅰ. 쟁점', '첫째 문단이다. 이어지는 문장.', '둘째 & <문단>'])]];
const start = async (make) => { const d = await openHwp(make()), l = d.sections[0].list, i = l.paras.findIndex((p) => p.c.startsWith('첫째')); return { d, s: d.sections[0], l, i, put: (k, p) => { assert.ok(p); l.paras = l.paras.map((x, n) => (n === k ? p : x)); } }; };
const again = async (d) => { const back = await openHwp(await d.save()); assert.equal(back.changed(), false); return back.sections[0].list.paras.map((p) => Object.assign(p, { d: back })); };
const count = (d) => d.bank.ids('char').length + d.bank.ids('para').length;
for (const [name, make] of MADE) {
  test(name + ' letters and paragraphs take a new look, which the file has only while it is in use', async () => {
    const { d, l, i, put } = await start(make), before = l.paras, had = count(d), look = { b: true, i: true, u: true, s: true, sup: true, size: 13.5, color: '#cc2200', shade: '#ffee00', font: '가상명조' };
    put(i, setChar(d, l.paras[i], 0, 2, look)); put(i, setPara(d, l.paras[i], { align: 'center', lh: 1.8, left: 10, indent: -12.5, next: 6 }));
    assert.equal(before[i].ch[0].id, before[i].ch[2].id, 'the paragraph before stays'); const n = count(d);
    assert.equal(d.withChar(before[i].ch[0].id, look), l.paras[i].ch[0].id); assert.equal(d.withChar(before[i].ch[0].id, { b: false }), before[i].ch[0].id); assert.equal(count(d), n, 'the same shape is made once');
    const p = (await again(d))[i], c = p.d.char(p.ch[0].id), q = p.d.para(p.pid);
    for (const k of Object.keys(look)) assert.equal(c[k], look[k], k);
    assert.deepEqual([q.align, q.lh, q.left, q.indent, q.next, q.right], ['center', 1.8, 10, -12.5, 6, 0]); assert.equal(p.d.char(p.ch[2].id).b, false); assert.equal(count(p.d), had + 2);
    const plain = setChar(d, l.paras[i], 0, 2, { s: false, sub: true }); assert.deepEqual([d.char(plain.ch[0].id).s, d.char(plain.ch[0].id).sup, d.char(plain.ch[0].id).sub], [false, false, true]);
    l.paras = before; assert.equal(d.changed(), false); assert.equal(count(await openHwp(await d.save())), had);
    assert.equal(d.char(setChar(d, edit(l.paras[i], 0, 99, ''), 0, 0, { b: true }).end.id).b, true, 'an empty line, for what is typed next');
  });
  test(name + ' notes are put in, numbered in order and taken out', async () => {
    const { d, s, l, i, put } = await start(make), was = l.paras[i].at.filter((a) => a && a.k === 'note').length;
    put(i, insertNote(d, s, l.paras[i], 2)); put(i, insertNote(d, s, l.paras[i], 1)); put(i, insertNote(d, s, l.paras[i], 0, { end: true }));
    const inner = l.paras[i].at[2].lists[0]; assert.equal(insertNote(d, s, inner.paras[0], 1), false, 'no note in a note'); inner.paras = [edit(inner.paras[0], 2, 0, '김시험, 앞의 책, 5면.')];
    const notes = (ps) => ps.flatMap((p) => p.at).filter((a) => a && a.k === 'note'); let got = notes(await again(d));
    assert.deepEqual(got.filter((a) => !a.end).map((a) => a.was), Array.from({ length: was + 2 }, (_, k) => k + 1)); assert.deepEqual(got.filter((a) => a.end).map((a) => a.was), [1]);
    const p = got.find((a) => a.was === 1 && !a.end).lists[0].paras[0], no = p.at[0]; assert.equal(p.c.slice(1), ' 김시험, 앞의 책, 5면.'); assert.deepEqual([no.k, no.of, no.no, no.text, no.pre, no.post], ['num', 'fn', 1, '1', '', ')']);
    put(i, removeAt(l.paras[i], 2)); assert.equal(removeAt(l.paras[i], 1), false); got = notes(await again(d)).filter((a) => !a.end); assert.deepEqual(got.map((a) => a.was), Array.from({ length: was + 1 }, (_, k) => k + 1));
  });
  test(name + ' a table is made, its rows and columns added and taken out, each step to be put back', async () => {
    const { d, s, l, i, put } = await start(make), t = insertTable(d, s, l.paras[i], 2, 3), size = (p) => [p.at[0].table.rows.length, p.at[0].table.cols], total = (p) => p.at[0].table.rows[0].reduce((x, c) => x + c.w, 0);
    l.paras = [...l.paras.slice(0, i + 1), t, ...l.paras.slice(i + 1)]; const cell = t.at[0].table.rows[1][1].list; cell.paras = [edit(cell.paras[0], 0, 0, '홍길동 <1>')]; const first = l.paras;
    put(i + 1, addRow(d, l.paras[i + 1], 0, 0)); put(i + 1, addCol(d, l.paras[i + 1], 0, 1, false)); assert.deepEqual(size(l.paras[i + 1]), [3, 4]); assert.equal(total(l.paras[i + 1]), total(t));
    let p = (await again(d))[i + 1]; assert.deepEqual(size(p), [3, 4]); assert.equal(p.at[0].table.rows[2][2].list.paras[0].c, '홍길동 <1>'); assert.ok(p.d.border(p.at[0].table.rows[0][0].bid).l);
    put(i + 1, delRow(d, l.paras[i + 1], 0, 0)); put(i + 1, delCol(d, l.paras[i + 1], 0, 0)); p = (await again(d))[i + 1]; assert.deepEqual(size(p), [2, 3]); assert.equal(p.at[0].table.rows[1][1].list.paras[0].c, '홍길동 <1>');
    l.paras = first; assert.deepEqual(size((await again(d))[i + 1]), [2, 3]); put(i + 1, delRow(d, delRow(d, l.paras[i + 1], 0, 0) && l.paras[i + 1], 0, 0)); assert.equal(delRow(d, l.paras[i + 1], 0, 0), false, 'the last row stays');
  });
  test(name + ' a stretch with its note and table is put elsewhere, in a cell too; a page begins where it is told', async () => {
    const { d, s, l, i, put } = await start(make); put(i, insertNote(d, s, l.paras[i], 2)); l.paras = [...l.paras.slice(0, i + 1), insertTable(d, s, l.paras[i], 1, 1), ...l.paras.slice(i + 1)];
    const cut = slice(d, l, i, 1, i + 1, 1), cell = l.paras[i + 1].at[0].table.rows[0][0].list, last = l.paras.length - 1; assert.deepEqual(paste(d, l, last, 2, cut), [last + 1, 1]); paste(d, cell, 0, 0, cut);
    const marks = l.paras[0].at.filter((a) => a && a.k === 'hid').length; assert.deepEqual(paste(d, l, 0, 0, slice(d, l, last, 0, last, 2)), [0, marks + 2]); put(last, setBreak(l.paras[last], true));
    const ps = await again(d); assert.ok(ps[0].c.startsWith(l.paras[0].c.slice(0, marks) + '둘째') && ps[0].at.slice(0, marks).every((a) => a.k === 'hid')); assert.ok(ps[last].brk && !ps[last + 1].brk && ps[last].c.startsWith('둘째째\uFFFC') && ps[last + 1].at[0].k === 'table'); assert.ok(ps[i + 1].at[0].table.rows[0][0].list.paras.length === 2);
    paste(d, cell, 0, 0, cut, { notes: false }); assert.deepEqual(cell.paras.map((p) => p.at.some((a) => a && a.k === 'note')), [false, true, false]);
  });
}
test('a merged cell grows with a row put across it, and keeps a row it begins in; lines and pages as 한글 left them', async () => {
  const parts = hwpxParts(M.textDoc('가상', [{ kind: 'body', parts: ['하나 둘 셋'] }, { kind: 'body', parts: ['넷'] }])), key = 'Contents/section0.xml', line = (at, y) => `<hp:lineseg textpos="${at}" vertpos="${y}" vertsize="1000" textheight="1000" baseline="850" spacing="600" horzpos="0" horzsize="42520" flags="393216"/>`;
  const cell = (t, c, r, cs, rs) => `<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="1"><hp:subList id=""><hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:t>${t}</hp:t></hp:run></hp:p></hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/><hp:cellSpan colSpan="${cs}" rowSpan="${rs}"/><hp:cellSz width="${1000 * cs}" height="${500 * rs}"/><hp:cellMargin left="0" right="0" top="0" bottom="0"/></hp:tc>`;
  const lines = [[[0, 0]], [[0, 1600], [3, 3200]], [[0, 0]]]; let n = 0;
  parts[key] = parts[key].replace(/<\/hp:p>(?=<hp:p |<\/hs:sec>)/g, () => `<hp:linesegarray>${lines[n++].map(([a, y]) => line(a, y)).join('')}</hp:linesegarray></hp:p>`)
    .replace('</hs:sec>', `<hp:p id="9" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:tbl id="7" rowCnt="2" colCnt="2" borderFillIDRef="1"><hp:sz width="2000" height="1000"/><hp:tr>${cell('가', 0, 0, 1, 2)}${cell('나', 1, 0, 1, 1)}</hp:tr><hp:tr>${cell('다', 1, 1, 1, 1)}</hp:tr></hp:tbl></hp:run></hp:p></hs:sec>`);
  parts['Contents/header.xml'] = parts['Contents/header.xml'].replace('<hh:strikeout shape="NONE"', '<hh:strikeout shape="3D"');
  const d = await openHwp(packed(parts)), l = d.sections[0].list, p = l.paras[3]; assert.equal(d.char('0').s, false);
  assert.deepEqual(pages(d.sections[0]), [{ start: 0, end: 0, breaks: [] }, { start: 0, end: 0, breaks: [] }, { start: 1, end: 1, breaks: [] }, null]); assert.deepEqual(l.paras[1].lines.map((x) => [x.at, x.y]), [[0, 1600], [3, 3200]]); assert.equal(edit(l.paras[1], 0, 0, '가').lines, null);
  const q = addRow(d, p, 0, 0); assert.deepEqual(q.at[0].table.rows.map((r) => r.map((c) => [c.col, c.rs, c.list.paras[0].c])), [[[0, 3, '가'], [1, 1, '나']], [[1, 1, '']], [[1, 1, '다']]]);
  assert.equal(delRow(d, p, 0, 0), false); assert.equal(delRow(d, delRow(d, q, 0, 1), 0, 1).at[0].table.rows.length, 1); assert.equal(p.at[0].table.rows.length, 2);
});
test('a line files carry but 한글 does not draw is no line', async () => { const d = await openHwp(hwp(['가'])); assert.equal(d.char(1).s, false); assert.equal(d.char(d.withChar(1, { s: true })).s, true); });

for (const [name, make] of MADE) {
  test(name + ' what is typed goes in where it was typed, and takes nothing with it', async () => {
    const { d, s, l, i, put: set } = await start(make), body = edit(l.paras[i], 0, l.paras[i].c.length, '첫 문단 헌법 제10조_제1항__제2항'); set(i, body); set(i, insertNote(d, s, body, 7)); set(i, insertNote(d, s, l.paras[i], 3)); const base = l.paras[i], ids = visible(base).filter((k) => base.at[k]?.k === 'note'), see = (p) => p.c.replaceAll(OBJ, '@');
    const p = { ...base, c: base.c.replace('__', '\u200b\u00a0').replace('_', '\u00a0') }, on = visible(p).map((k) => p.c[k]).join('').replaceAll('\u00a0', ' ');
    const put = (now, o, at = ids) => typed(d, p, now, at, o); let q = put('첫X' + on.slice(1)).p;   // (a space that does not part a line, a letter that shows nothing: both after the notes)
    assert.equal(see(q), '첫X' + see(p).slice(1)); assert.equal(q.at.filter((a) => a?.k === 'note').length, 2); assert.equal(put(on).p, p, 'nothing typed, nothing changed');
    q = put('첫' + on.slice(ids[0]).replace('제10', '제20')).p; assert.equal(q.at.filter((a) => a?.k === 'note').length, 2, 'changed on both sides of the notes'); assert.match(see(q), /^첫@/); assert.match(see(q), /제20조/);
    q = put(on.slice(0, ids[0]) + on.slice(ids[0] + 1), {}, [ids[1]]).p; assert.equal(q.at.filter((a) => a?.k === 'note').length, 1, 'a note taken out on the page'); assert.equal(put(on, {}, [ids[1], ids[0]]), null); assert.equal(put(on, {}, [ids[0]]), null);
    const bold = setChar(d, edit(body, 0, body.c.length, '가나다라'), 1, 2, { b: true }), is = (x, k) => !!d.char(x.ch[k].id).b, off = visible(bold)[0];
    q = typed(d, bold, '가새말라', []).p; assert.deepEqual([0, 1, 2, 3].map((k) => is(q, off + k)), [false, true, true, false], 'letters put in place of others look as the first of them');
    q = typed(d, bold, '가나다라마', [], { pend: { i: 4, set: { i: true } } }); assert.ok(q.pend && d.char(q.p.ch[off + 4].id).i && !d.char(q.p.ch[off + 3].id).i); assert.equal(lookAt(bold, 2), bold.ch[off + 1]);
  });
  test(name + ' a note keeps its number whatever is written over it', async () => {
    const { d, s, l, i } = await start(make), a = insertNote(d, s, l.paras[i], 2).at.find((x) => x?.k === 'note'), p = edit(a.lists[0].paras[0], 2, 0, '홍길동'), at = p.at.findIndex((x) => x?.k === 'num'), first = (r) => [r.p.at[0].k, r.p.c.slice(1), r.num];
    assert.equal(at, 0); assert.deepEqual(first(typed(d, p, '새', [], { lead: 1 })), ['num', '새', -1]); assert.deepEqual(first(typed(d, p, '앞' + OBJ + ' 홍길동', [0], { lead: 1 })), ['num', '앞 홍길동', 1]); assert.deepEqual(first(typed(d, p, OBJ + ' 홍길', [0], { lead: 1 })), ['num', ' 홍길', null]);
  });
  test(name + ' letters of two halves are never parted', async () => {
    const { d, s, l, i, put } = await start(make), A = '\u{20000}', B = '\u{20001}', p = edit(l.paras[i], 0, 99, B + '가'), k = visible(p)[0]; let q = typed(d, p, A + B + '가', []).p;
    assert.ok(q.c.endsWith(A + B + '가')); assert.ok(typed(d, p, A + '가', []).p.c.endsWith(A + '가')); assert.ok(edit(p, k + 1, 0, '나').c.endsWith('나' + B + '가')); assert.ok(!/[\ud800-\udfff]/.test(edit(p, k, 1, '').c));
    q = setChar(d, q, k + 1, 1, { b: true }); put(i, q); put(i, insertNote(d, s, q, k + 1)); split(l, i, k + 4); assert.ok((await again(d))[i].c.endsWith(OBJ + A));
  });
  test(name + ' the notes are numbered in the order of their places, one in a table where the table stands', async () => {
    const { d, s, l, i, put } = await start(make), n = l.paras[i].c.length, t = insertTable(d, s, l.paras[i], 1, 1), cell = t.at[0].table.rows[0][0].list; l.paras = [...l.paras.slice(0, i + 1), t, ...l.paras.slice(i + 1)]; merge(l, i + 1);
    const was = [...notesOf(l)].length; cell.paras = [edit(cell.paras[0], 0, 0, '칸')]; cell.paras = [insertNote(d, s, cell.paras[0], 1)]; put(i, edit(l.paras[i], n + 1, 0, '뒤')); put(i, insertNote(d, s, l.paras[i], n + 2));
    const e = await openHwp(await d.save()), s2 = e.sections[0], l2 = s2.list; l2.paras = l2.paras.map((p, k) => (k === i ? insertNote(e, s2, p, 1) : p)); assert.deepEqual([...notesOf((await openHwp(await e.save())).sections[0].list)].map((a) => a.was), Array.from({ length: was + 3 }, (_, k) => k + 1));
  });
  test(name + ' a stretch with a table in it is taken out with the table; a new line goes on in the look before it; a break stays', async () => {
    const { d, s, l, i, put } = await start(make); l.paras = [...l.paras.slice(0, i + 1), insertTable(d, s, l.paras[i], 1, 1), ...l.paras.slice(i + 1)]; const before = l.paras;
    cut(l, i, 1, i + 2, 1); assert.equal(l.paras.length, before.length - 2); assert.equal(l.paras[i].c, '첫째 & <문단>'); assert.ok(!l.paras[i].at.some((a) => a?.k === 'table'));
    l.paras = before; cut(l, 0, 0, l.paras.length - 1, 99, true); assert.equal(l.paras.length, 1); assert.equal(visible(l.paras[0]).length, 0); await again(d);
    l.paras = before; const n = l.paras[i].c.length; put(i, setChar(d, l.paras[i], n - 1, 1, { b: true })); split(l, i, n); assert.equal(d.char(l.paras[i + 1].end.id).b, true);
    const ask = l.paras.findIndex((p) => p.at.some((a) => a?.k === 'table')), k = l.paras[ask].at.findIndex((a) => a?.k === 'table'); assert.deepEqual([addRow(d, l.paras[ask], k, 0, true, true), delRow(d, l.paras[ask], k, 0, true), delCol(d, l.paras[ask], k, 0, true)], [true, false, false]);
  });
  test(name + ' a table with a note goes into a note without it; a tab is written as 한글 writes one', async () => {
    const { d, s, l, i, put } = await start(make); put(i, edit(l.paras[i], 1, 0, '\t')); put(i, insertNote(d, s, l.paras[i], 2)); const note = l.paras[i].at.find((a) => a?.k === 'note').lists[0], t = insertTable(d, s, l.paras[i], 1, 1), cell = t.at[0].table.rows[0][0].list;
    l.paras = [...l.paras, t]; cell.paras = [insertNote(d, s, cell.paras[0], 0), insertTable(d, s, cell.paras[0], 1, 1, 9000)]; paste(d, note, 0, 2, slice(d, { paras: [t] }, 0, 0, 0, 1), { notes: false }); assert.equal([...notesOf(note)].length, 0); paste(d, l, i, 0, slice(d, l, l.paras.length - 1, 0, l.paras.length - 1, 1));
    const back = await openHwp(await d.save()), tab = back.sections[0].list.paras[i].at.find((a) => a?.k === 'ch' && (a.code === 9 || /tab/.test(a.src?.slice?.(a.s, a.e)))); assert.ok(tab.raw ? tab.raw[7] === 1 && tab.raw[2] + tab.raw[3] * 256 === 4000 : /width="4000" leader="0" type="1"/.test(tab.src.slice(tab.s, tab.e)));
    if (name === '.hwpx') { const id = [...back.sections[0].x.matchAll(/<hp:tbl\b[^>]*?\sid="(\d+)"/g)].map((m) => m[1]); assert.equal(id.length, 6); assert.equal(new Set(id).size, 6, 'a table in a table has a number of its own'); }
  });
}
test('.hwp a 바탕쪽 for the last page stays at the end of the section, whichever paragraph is last', async () => {
  const head = new Uint8Array(34); head[0] = 1; const tail = join([rec(72, 1, head), para('가상의 바탕쪽', true, 1)]), made = () => hwp(['첫째 문단', '둘째 문단', '끝 문단'], 0, tail);
  for (const change of [(l) => split(l, 2, 4), (l) => merge(l, 2), (l) => { l.paras = l.paras.slice(0, 2); }, (l, d) => { l.paras = [...l.paras, insertTable(d, d.sections[0], l.paras[2], 1, 2)]; }]) {
    const d = await openHwp(made()), l = d.sections[0].list; change(l, d); const want = l.paras.map((p) => p.c), s = (await openHwp(await d.save())).sections[0]; assert.deepEqual(s.list.paras.map((p) => p.c), want); assert.deepEqual([...s.b.slice(s.list.e, s.list.e + tail.length)], [...tail]);
  }
});
test('.hwpx the mark of a field that runs over paragraphs is not left without its other', async () => {
  const parts = hwpxParts(M.textDoc('가상', ['하나', '둘', '셋', '넷'].map((t) => ({ kind: 'body', parts: [t] })))), key = 'Contents/section0.xml', mark = (x) => `<hp:ctrl><hp:field${x}/></hp:ctrl>`;
  parts[key] = parts[key].replace(/(<hp:t>둘)/, (m) => mark('Begin id="7" type="CLICK_HERE"') + m).replace(/(<hp:t>넷)/, (m) => mark('End beginIDRef="7"') + m);
  const marks = (l) => l.paras.flatMap((p) => p.at.filter((a) => a?.field).map((a) => a.field)), at = (l, t) => l.paras.findIndex((p) => p.c.includes(t));
  for (const [a, z, left] of [['하나', '셋', [1, -1]], ['둘', '넷', [1, -1]], ['하나', '넷', [1, -1]]]) { const d = await openHwp(packed(parts)), l = d.sections[0].list, i = at(l, a), j = at(l, z); assert.deepEqual(marks(l), [1, -1]); cut(l, i, l.paras[i].c.length, j, 1); assert.deepEqual(marks((await openHwp(await d.save())).sections[0].list), left); }
  const all = parts[key].replace(/(<hp:t>셋)/, (m) => mark('End beginIDRef="7"') + m).replace(mark('End beginIDRef="7"') + '<hp:t>넷', '<hp:t>넷'), d = await openHwp(packed({ ...parts, [key]: all })), l = d.sections[0].list; cut(l, at(l, '하나'), 1, at(l, '넷'), 0); assert.deepEqual(marks(l), [], 'a whole field goes whole');
});
// the view (app-hwp.js) as far as it stands without a page: what is saved, and what is kept on the device
const VIEW = { ...FILE, ...FACES, uiGet: (k, d) => d, uiSet: () => {}, menu: async () => null };
test('저장 puts up what is on the screen, also when all was undone; what is written meanwhile is kept for the new file', async () => {
  const store = new Map(), up = [], told = [], S = { index: {}, written: new Map() }, files = new Map([['old', { id: 'old', name: '가상.hwpx', folder: null, stars: [0] }]]), says = []; let meanwhile = null;
  const { HwpView } = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'app-paper-info.js'], { S, takeIndex: async (i) => { S.index = i; }, fileById: (id) => files.get(id), noNet: () => false, toast: (t) => says.push(t), renderBg: () => {}, wipCarry: () => {}, navigator: { userAgent: '' },
    document: { createElement: () => ({ getContext: () => ({}) }) }, history: { replaceState: () => {} }, pdfkit: { sha256id: async (b) => 'id' + crc32(new Uint8Array(b)), gzipJSON: async () => new Blob([]) },
    store: { get: async (k, id) => store.get(id), put: async (k, id, v) => { store.set(id, v); }, del: async (k, id) => { store.delete(id); } },
    api: { uploadFile: async (id, b) => { up.push([id, new Uint8Array(await b.arrayBuffer())]); files.set(id, { id, name: '가상.hwpx', folder: null }); if (meanwhile) meanwhile(); }, putMeta: async () => {}, opsTogether(o) { return this.ops(o); }, ops: async (o) => { told.push(o.map((x) => [x.op, x.id || x.file.id, ...(x.set?.stars ? ['stars'] : [])])); return { results: o.map(() => ({ ok: true })), index: {} }; } } });
  S.cached = new Set();
  const bytes = hwpx(), doc = await openHwp(bytes), l = doc.sections[0].list, v = Object.assign(Object.create(HwpView.prototype), { file: files.get('old'), doc, was: bytes, undo: [], redo: [], rev: 0, saved: true, touched: new Set(), arts: [], entitle: () => {}, paint: () => {}, flush: () => {} }), had = l.paras;
  const write = (t) => { l.paras = l.paras.map((p, k) => (k === 1 ? edit(p, 0, 0, t) : p)); v.saved = false; v.rev++; }, last = async () => texts(await openHwp(up.at(-1)[1]))[1];
  write('고침'); await v.save(); assert.ok(v.saved); assert.match(await last(), /^고침/); const now = v.file.id; assert.deepEqual(told, [[['addFile', now], ['updateFile', now], ['updateFile', now, 'stars'], ['trashFile', 'old']]], 'one word: never both of them on the shelf, nor neither');
  l.paras = had; v.saved = false; v.rev++; await v.save(); assert.equal(up.length, 2); assert.equal(await last(), had[1].c, 'undone, and saved so');
  write('하나'); meanwhile = () => { meanwhile = null; write('나중'); v.keeping = v.rev; }; await v.save(); assert.equal(v.saved, false); for (let k = 0; k < 100 && !store.has('hwp:draft:' + v.file.id); k++) await new Promise((r) => setTimeout(r, 20));
  const kept = store.get('hwp:draft:' + v.file.id); assert.ok(kept, 'by the new file'); assert.match(texts(await openHwp(kept.bytes))[1], /^나중하나/); assert.match(await last(), /^하나/);
});
test('a judgment in a 한글 file is named by its case as it is put in; saved again, it keeps the name it has', async () => {
  const lines = ['서울행정법원', '제3부', '판결', '사건 2031구합123 가상허가취소처분취소', '원고 갑', '피고 가온시장', '판결선고 2032. 2. 6.', '주문', '이 사건 소를 각하한다.', '이유'], cite = '서울행정법원 2032. 2. 6. 선고 2031구합123 판결', told = [];
  const bytes = packed(hwpxParts(M.textDoc('가상', lines.map((t) => ({ kind: 'body', parts: [t] }))))), S = { index: {}, written: new Map(), prefs: {}, cached: new Set() };
  const { putHwp } = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'app-paper-info.js'], { S, document: { createElement: () => ({ getContext: () => ({}) }) }, takeIndex: async () => {}, wipCarry: () => {}, renderBg: () => {}, fileById: () => null, pdfkit: { sha256id: async () => 'id', gzipJSON: async () => new Blob([]) }, store: { get: async () => null, put: async () => {}, del: async () => {} },
    api: { uploadFile: async () => {}, putMeta: async () => {}, opsTogether: async (o) => { told.push(o); return { results: o.map(() => ({ ok: true })), index: {} }; } } });
  await putHwp(bytes, '처분 사건.hwpx', null, await openHwp(bytes)); await putHwp(bytes, '처분 사건.hwpx', null, await openHwp(bytes), { old: { id: 'old' } });
  assert.deepEqual(told.map(([add, set]) => [add.file.name, add.file.orig, set.set.name, set.set.title, set.set.paperLock]), [[cite + '.hwpx', '처분 사건.hwpx', cite + '.hwpx', cite + ' [가상허가취소처분취소]', true], ['처분 사건.hwpx', '처분 사건.hwpx', '처분 사건.hwpx', cite + ' [가상허가취소처분취소]', true]]);
});
test('저장 on a device with no room left: the file is on the shelf, so it is saved, and once', async () => {
  const files = new Map([['old', { id: 'old', name: '가상.hwpx', folder: null }]]), says = [], S = { index: {}, written: new Map(), cached: new Set() }, full = async () => { throw new Error('full'); };
  const { HwpView } = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'app-paper-info.js'], { S, fileById: (id) => files.get(id), noNet: () => false, toast: (t) => says.push(t), renderBg: () => {}, wipCarry: () => {}, takeIndex: async (i) => { S.index = i; }, navigator: { userAgent: '' }, document: { createElement: () => ({ getContext: () => ({}) }) }, history: { replaceState: () => {} },
    pdfkit: { sha256id: async (b) => 'id' + crc32(new Uint8Array(b)), gzipJSON: async () => new Blob([]) }, store: { get: async () => null, put: full, del: full },
    api: { uploadFile: async () => {}, putMeta: async () => {}, opsTogether(o) { return this.ops(o); }, ops: async (o) => { for (const x of o) x.op === 'addFile' ? files.set(x.file.id, x.file) : x.op === 'trashFile' && files.delete(x.id); return { results: o.map(() => ({ ok: true })), index: {} }; } } });
  const bytes = hwpx(), doc = await openHwp(bytes), l = doc.sections[0].list, v = Object.assign(Object.create(HwpView.prototype), { file: files.get('old'), doc, was: bytes, undo: [], redo: [], rev: 0, saved: true, touched: new Set(), arts: [], entitle: () => {}, paint: () => {}, flush: () => {} });
  for (const t of ['하나', '둘', '셋']) {
    l.paras = l.paras.map((p, k) => (k === 1 ? edit(p, 0, 0, t) : p)); v.saved = false; v.rev++; await v.save();
    assert.match(says.pop(), /^저장했습니다/); assert.ok(v.saved); assert.deepEqual([...files.keys()], [v.file.id], 'one file, the one that is open'); assert.equal(S.cached.size, 0, 'not on this device');
  }
});
// the view on a small page (lib-small-page.mjs): the test sets the caret and puts letters where a browser would, and the shipped listeners do the rest
async function opened(make, build, iPad = false) {
  const page = smallPage(), { document, getSelection, el } = page, d = await openHwp(make()), s = d.sections[0], l = s.list, table = (t) => { const q = insertTable(d, s, l.paras[1], 1, 2), rows = q.at.find((a) => a?.table).table.rows; rows[0].forEach((c, k) => { c.list.paras = [edit(c.list.paras[0], 0, 0, t[k])]; }); return q; };
  l.paras = build(l.paras, table);
  const { HwpView } = await loadShelf(new URL('./site/shelf/', import.meta.url), 'app-hwp.js', { ...VIEW, ...page, window: { CompressionStream: 1 }, navigator: {}, isIOS: () => iPad, S: {}, noNet: () => false, toast: () => {}, renderBg: () => {}, esc: (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) });
  const host = el('div', 'hw-host'), v = Object.assign(Object.create(HwpView.prototype), { doc: d, file: { id: 'f' }, host, scroll: el('div', 'hw-scroll', '<style></style>'), arts: [], undo: [], redo: [], rev: 0, saved: true, touched: new Set(), pics: new Map(), urls: [], editing: true });
  for (const k of ['paint', 'relay', 'soon', 'mind', 'number', 'size', 'showState', 'keep', 'grown']) v[k] = () => {}; host.append(v.scroll); document.body.append(host); await v.render(); const art = v.arts[0], sel = getSelection();
  const put = (t) => { const n = sel.focusNode, o = sel.focusOffset; if (n.nodeType === 3) { n.data = n.data.slice(0, o) + t + n.data.slice(o); sel.collapse(n, o + t.length); return; } const x = document.createTextNode(t), at = n.childNodes[o] || null; n.insertBefore(x, at); if (at && at.tagName === 'BR') at.remove(); sel.collapse(x, t.length); };
  const fire = (k, e = {}) => { v.shift = false; return art.fire(k, { cancelable: true, getTargetRanges: () => [], preventDefault() { this.stopped = true; }, ...e }); };
  return { v, d, l, art, sel, fire, put, was: l.paras, go: (n, o) => { sel.collapse(n, o); v.selected(); }, shown: () => art._body.children.map((b) => [v.chars(b.querySelector('.hw-p')), b.querySelector('table') ? 'T' : ''].join('')), say: () => l.paras.map((p) => [visible(p).map((k) => p.c[k]).join(''), p.at.some((a) => a?.table) ? 'T' : ''].join('')),
    type: (t) => { if (!fire('beforeinput', { inputType: 'insertText', data: t }).stopped) { put(t); fire('input', { inputType: 'insertText' }); } } };
}
// a document opened as the app opens it, with a store as slow as the test wants and the window's own listeners
async function room(bytes = hwpx(), more = {}) {
  const page = smallPage(), win = {}, S = { index: null, written: new Map(), cached: new Set() }, kv = new Map(), files = new Map(), shelf = { files: [] }, gone = [], said = [], out = [], ears = {}, clock = { now: 1000, wait: 0 }, slow = { go: null }, on = { addEventListener: (k, f) => { (ears[k] ||= new Set()).add(f); }, removeEventListener: (k, f) => { ears[k]?.delete(f); } }; Object.assign(page.document, on);
  S.index = shelf;
  const m = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'app-hwp-win.js', 'app-paper-info.js'], { ...VIEW, ...page, './app-hwp-win.js': win, backCloses: (f) => { clock.back = f; return () => { clock.back = null; }; }, REST: 864e6, I: {}, S, keyboardRoom: () => () => {}, renderBg: () => {}, fileById: (id) => files.get(id), noteGone: (...a) => gone.push(a), window: { CompressionStream: 1 }, navigator: { userAgent: '' }, noNet: () => !!clock.off, toast: (t, ms, act) => { said.push(t); clock.act = act; }, confirmBox: async () => true, getBytes: async () => new Blob([bytes]), saveFile: (b, name) => { out.push(name); return !clock.shares; },
    ...on, ResizeObserver: class { observe() {} disconnect() {} }, matchMedia: () => ({ matches: clock.mouse }), Date: { now: () => clock.now }, setTimeout: (f, ms) => { clock.wait = ms; }, clearTimeout: () => {},
    store: { get: async (k, id) => kv.get(id), put: async (k, id, v) => { await slow.go; kv.set(id, v); }, del: async (k, id) => { kv.delete(id); } }, ...more }); Object.assign(win, m);
  const fresh = (id = 'new-1') => m.openHwpFile(page.el('div', 'hw-host'), { id, name: '새 문서.hwpx', folder: null, fresh: true });
  const open = (at) => m.openHwpFile(page.el('div', 'hw-host'), shelf.files.find((x) => x.id === 'f') || { id: 'f', name: '가상.hwpx' }, at), write = (v, t) => { const l = v.doc.sections[0].list; l.paras = l.paras.map((p, k) => (k === 1 ? edit(p, 0, 0, t) : p)); v.dirty(); };
  return { open, fresh, S, write, clock, slow, kv, files, shelf, gone, said, out, page, mod: m, tell: (k, e = {}) => { for (const f of ears[k] || []) f({ type: k, target: page.document.body, ...e }); }, leave: () => { let asked = false; for (const f of ears.beforeunload || []) f({ preventDefault() { asked = true; } }); return asked; }, says: (v) => texts(v.doc)[1] };
}
test('a 한글 file opens at the line it was left at, whatever the height of its paragraphs is by then; at a word looked for, there', async () => {
  const r = await room(), at = { top: 0, tall: 100 };
  // (laid as a browser would: one paragraph under another, the page moved up by what was scrolled)
  const lay = (v) => { Object.defineProperty(v.scroll, 'scrollTop', { get: () => at.top, set: (y) => { at.top = y; } }); v.scroll.getBoundingClientRect = () => ({ top: 50 });
    v.paras = () => v.arts[0]._body.children.map((b, i) => ({ top: 50 + i * at.tall - at.top, height: at.tall })); return v; };
  const v = lay(await r.open()); await v.render(); assert.equal(at.top, 0);
  at.top = 139; v.destroy(); at.top = 0; at.tall = 200;
  const w = lay(await r.open()); await w.render(); assert.equal(at.top, 279, 'as far into the same paragraph');
  // (not read for ten days: from its first page, the place left kept until it is read on, and gone back to at a press)
  w.destroy(); r.clock.now += 11 * 864e5; for (const press of [false, true]) { at.top = 0; const z = lay(await r.open()); await z.render(); assert.deepEqual([at.top, r.said.at(-1), r.clock.act.label], [0, '첫 면부터 열었습니다', '읽던 곳으로']); if (press) { r.clock.act.fn(); assert.equal(at.top, 279); } z.destroy(); }
  at.top = 0; r.said.length = 0; const y = lay(await r.open()); await y.render(); assert.deepEqual([at.top, r.said], [279, []], 'read since');
  // (with words written and not saved it goes on where they are, and its notice stays that of the words)
  r.write(y, '하나'); await y.due; y.destroy(); r.clock.now += 11 * 864e5; at.top = 0; r.said.length = 0; const u = lay(await r.open()); await u.render(); assert.deepEqual([at.top, r.said], [279, ['저장하지 않은 내용을 이어서 엽니다']]); assert.match(r.says(u), /하나/); u.destroy(); r.kv.delete('hwp:draft:f');
  const found = lay(await r.open()); at.top = 0; found.query = '없는 말'; found.find = () => {}; await found.render(); assert.equal(at.top, 0);
  at.top = -1; w.keepPlace(); at.top = 0; const x = lay(await r.open()); await x.render(); assert.equal(at.top, 0, 'left at its top');
});
test('the browser asks before the page goes only while something written is not on this device yet; a document closed and opened again at once has it', async () => {
  const r = await room(), v = await r.open(); assert.equal(r.leave(), false, 'nothing written');
  r.write(v, '하나'); assert.equal(r.leave(), true); await v.due; assert.equal(r.leave(), false, 'it is kept'); r.write(v, '둘'); assert.equal(r.leave(), true); await v.due;
  let done; r.slow.go = new Promise((f) => { done = f; }); r.write(v, '셋'); v.destroy(); assert.equal(r.leave(), true, 'closed, and not kept yet'); const again = r.open(); await new Promise((f) => setTimeout(f, 40)); done(); const w = await again;
  assert.match(r.says(w), /^셋둘하나/); assert.equal(r.leave(), false); r.write(w, '넷'); r.slow.go = Promise.reject(new Error('full')); r.slow.go.catch(() => {}); assert.equal(r.leave(), true); await w.due; assert.equal(r.leave(), true, 'it could not be kept'); assert.match(w.state.textContent, /남기지 못했습니다/);
});
test('what this device has no room for, or takes none of (a private window), is there again when the file is opened again, and the browser still asks', async () => {
  const r = await room(), v = await r.open(); r.slow.go = Promise.reject(new Error('full')); r.slow.go.catch(() => {});
  r.write(v, '하나'); await v.due; v.destroy(); const w = await r.open(); assert.match(r.says(w), /^하나/); assert.equal(r.said.at(-1), '저장하지 않은 내용을 이어서 엽니다'); assert.equal(w.state.textContent, '이 기기에 남기지 못했습니다'); w.destroy(); await r.open({ again() {} }); assert.equal(r.leave(), true, 'closed, and nowhere but here');
  await r.clock.act.fn(); assert.equal(r.leave(), false, '원래 파일 열기'); assert.doesNotMatch(r.says(await r.open()), /하나/);
  const x = await r.open(); r.write(x, '둘'); await x.keep(); r.slow.go = null; r.write(x, '셋'); await x.keep(); assert.equal(x.state.textContent, '저장 전'); x.destroy(); assert.equal(r.leave(), false, 'there was room again'); assert.match(r.says(await r.open()), /^셋둘/);
});
test('another device saved the file, which is a new one now: what was written here and not saved is opened in its place, however often it saved, and saved beside it', async () => {
  const r = await room(), v = await r.open(), f = (id, added, trashed = null, name = '가상.hwpx') => ({ id, name, added, trashed });
  r.write(v, '하나'); await v.due; v.destroy(); await r.open(); const words = r.kv.get('hwp:draft:f');   // (which waits until the words are kept)
  for (const [what, was, reopens] of [['saved there', [f('w', 1, 50)], true], ['by an older app, which told it in two words', [f('w', 1, 52)], true], ['saved there three times', [f('w', 1, 20), f('m', 20, 30), f('n', 30, 50)], true],
    ['thrown away the day before', [f('w', 1, 40)], false], ['thrown away long after', [f('w', 1, 90000)], false], ['another file of that name, on the shelf', [f('w', 1)], false], ['a file of another name', [f('w', 1, 50, '다른.hwpx')], false]]) {
    r.kv.clear(); r.kv.set('hwp:draft:w', words); r.shelf.files = [...was, f('f', 50)];
    let again = 0; const v = await r.open({ again: () => { again++; } }); assert.equal(/하나/.test(r.says(v)), reopens, what); assert.equal(v.file.id, reopens ? 'w' : 'f', what + ': the file a 저장 here puts in the trash'); assert.deepEqual([...r.kv.keys()], ['hwp:draft:w'], what);
    if (reopens) { await r.clock.act.fn(); assert.deepEqual([r.kv.size, again], [0, 1], '원래 파일 열기'); assert.ok(!/하나/.test(r.says(await r.open()))); }
  }
});
test('내보내기 of an open 한글 file: said where it is a download, nothing where a share sheet took it', async () => {
  const r = await room(), v = await r.open(); await v.out(); r.clock.shares = true; await v.out(); assert.deepEqual([r.out, r.said], [['가상.hwpx', '가상.hwpx'], ['내려받았습니다']]);
});
test('a 저장 that fails says that the words are on this device only when they are', async () => {
  const r = await room(), v = await r.open(), kept = () => [/고친 내용은 이 기기에 남아 있습니다/.test(r.said.pop()), !!r.kv.get('hwp:draft:f')];
  r.write(v, '하나'); await v.save(); assert.match(r.said[0], /^저장하지 못했습니다/); assert.deepEqual(kept(), [true, true]);
  r.kv.clear(); r.slow.go = Promise.reject(new Error('full')); r.slow.go.catch(() => {});   // (no room left on the device)
  r.write(v, '둘'); await v.save(); assert.deepEqual(kept(), [false, false]); assert.match(v.state.textContent, /남기지 못했습니다/);
  r.clock.off = true; r.write(v, '셋'); await v.save(); assert.match(r.said[0], /^인터넷에 연결되면/); assert.deepEqual(kept(), [false, false]);
  r.slow.go = null; r.write(v, '넷'); await v.save(); assert.deepEqual(kept(), [true, true]);
});
test('a document whose file another device has put in the trash: left or closed with words not saved, it is said; saved, or its file on the shelf, not', async () => {
  const r = await room(), v = await r.open(); r.files.set('f', { id: 'f' }); r.write(v, '하나'); await v.keep(); assert.equal(r.leave(), false, 'on the shelf, and kept');
  r.files.set('f', { id: 'f', trashed: 5 }); assert.equal(r.leave(), true, 'kept, but where nobody looks'); await v.due; v.destroy(); assert.deepEqual(r.gone, [[false, true]], 'closed: said again, with its 되살리기');
  const w = await r.open(); w.saved = true; assert.equal(r.leave(), false); w.destroy(); assert.equal(r.gone.length, 1, 'nothing of it is lost');
});
test('what is written without a pause is kept too, and what is written while it is being kept does not stop it', async () => {
  const r = await room(), v = await r.open(), waits = []; for (let i = 0; i < 16; i++, r.clock.now += 1000) { r.write(v, 'ㄱ'); waits.push(r.clock.wait); }
  assert.equal(waits[0], 2500); assert.deepEqual(waits.slice(12), [2500, 2000, 1000, 0]); const kept = v.keep(); r.write(v, '뒤'); await kept; assert.match(texts(await openHwp(r.kv.get('hwp:draft:f').bytes))[1], /^ㄱ{16}[^ㄱ]/); assert.equal(r.leave(), true, 'the last letter is not');
});
test('the caret goes to its line when the button of the mouse is let go: a selection drawn from beside a table is not broken off; a finger that scrolls has pressed nothing', async () => {
  const d = await openHwp(hwpx()), l = d.sections[0].list; l.paras = [l.paras[1], insertTable(d, d.sections[0], l.paras[1], 1, 1), l.paras[2]]; const r = await room(await d.save()), v = await r.open(), sel = r.page.getSelection(), n = v.doc.sections[0].list.paras.length;
  for (const k of ['relay', 'mind', 'grown']) v[k] = () => {}; await v.render(); v.setEditing(true); const art = v.arts[0], w = art.querySelector('.hw-tw'), text = [...art.querySelectorAll('.hw-p')].at(-1).firstChild.firstChild; w.firstChild.rect = { left: 0, right: 50, top: 10, bottom: 20 };
  const down = (y) => { r.tell('pointerdown'); art.fire('pointerdown', { clientX: 90, clientY: y, pointerType: 'mouse' }); sel.collapse(w, 1); v.selected(); }; down(15); assert.ok(sel.focusNode === w, 'not while it is held'); sel.setBaseAndExtent(w, 1, text, 2); v.selected(); r.tell('pointerup'); assert.ok(sel.anchorNode === w && sel.focusNode === text, 'drawn');
  down(15); r.tell('pointerup'); assert.ok(sel.focusNode !== w && w.contains(sel.focusNode), 'a press beside a row: into the row'); art.fire('pointerdown', { clientX: 90, clientY: 900, pointerType: 'touch' }); r.tell('pointercancel'); assert.equal(v.press, null); assert.equal(v.doc.sections[0].list.paras.length, n);
});
test('a button of the head pressed with the mouse leaves the caret in the text', async () => {
  const r = await room(), v = await r.open(), press = (sel) => { let held = false; const b = v.host.querySelector(sel); assert.ok(b, sel); v.host.querySelector('.hw-acts').fire('mousedown', { target: b, preventDefault() { held = true; } }); return held; };
  r.clock.mouse = true; for (const s of ['[data-a=more]', '[data-a=out]', '.hw-main']) assert.equal(press(s), true, s); r.clock.mouse = false; assert.deepEqual(['[data-a=less]', '.hw-main'].map(press), [true, false]);
});
for (const [name, make] of MADE) test(name + ' an iPad joins 한글 letters by taking the last one out: the look chosen before the word stays on all of it', async () => {
  const h = await opened(make, (p, T) => [p[1], p[2], T('가나')], true), line = h.art.querySelector('.hw-p'), n = visible(h.l.paras[0]).length, look = () => { const p = h.l.paras[0]; return visible(p).slice(n).map((k) => p.c[k] + (h.d.char(p.ch[k].id).b ? '굵게' : '')); };
  const back = () => { const x = h.sel.focusNode, o = h.sel.focusOffset; x.data = x.data.slice(0, o - 1) + x.data.slice(o); h.sel.collapse(x, o - 1); h.fire('input', { inputType: 'deleteContentBackward' }); }, ipad = (...t) => t.forEach((x, i) => { if (i) back(); h.type(x); });
  h.go(...h.v.point(line, n)); h.v.pend = { line, i: n, set: { b: true } }; ipad('ㅎ', '하', '한'); ipad('ㄱ', '그', '글'); assert.deepEqual(look(), ['한굵게', '글굵게']);
  const first = () => { const p = h.l.paras[0]; return p.ch[visible(p)[0]].id; }, was = first(); h.go(...h.v.point(line, 0)); ipad('ㄱ', '가'); assert.equal(first(), was, 'elsewhere: as its neighbour');
});
test('the keys go to the document that is open, from its opening and after 고치기; a caret set meanwhile stays', async () => {
  const r = await room(), v = await r.open(), at = () => r.page.document.activeElement; for (const k of ['relay', 'mind', 'grown']) v[k] = () => {}; await v.render(); assert.ok(at() === v.scroll);
  v.setEditing(true); v.caret(v.arts[0].querySelector('.hw-b'), 0); assert.ok(at() === v.arts[0]); v.saved = false; r.tell('keydown', { key: 'Escape' }); assert.ok(at() === v.scroll, 'Esc: out of the text');
  const was = r.says(v); r.tell('keydown', { key: 'Tab', preventDefault() { assert.fail('Tab writes nothing there'); } }); assert.equal(r.says(v), was); v.saved = true; v.setEditing(false); assert.ok(at() === v.scroll);
  const w = await r.open(); for (const k of ['relay', 'mind', 'grown']) w[k] = () => {}; const box = r.page.el('input'); w.host.append(box); box.focus(); await w.render(); assert.ok(at() === box, 'a search begun while it was being drawn');
});
for (const [name, make] of MADE) test(name + ' a letter looks as it is in the file, whatever the last one of its paragraph looks like, and one written after a change of look in a new paragraph too', async () => {
  // (as the browser has it: what an element round it sets counts, unless it sets its own)
  const slant = (h, n) => { const css = h.v.scroll.querySelector('style').childNodes.map((x) => x.data).join(''); for (let e = n.parentNode; !e.matches('.hw-b'); e = e.parentNode) for (const c of e.classList) if (new RegExp(`\\.${c}\\{[^}]*font-style:italic`).test(css)) return true; return false; };
  const looks = (h, k) => { const out = [], go = (n) => { for (const c of n.childNodes) if (c.nodeType === 3) out.push([c.data.replace(/\u200b/g, ''), slant(h, c)]); else go(c); }; go(h.art.querySelectorAll('.hw-p')[k]); return out.filter(([t]) => t); };
  const h = await opened(make, (p) => [p[1], p[2]]), [[text]] = looks(h, 0), want = [[text, false], ['기운', true], ['바른', false]];
  h.go(...h.v.point(h.art.querySelector('.hw-p'), text.length)); h.v.char({ i: true }); h.type('기운'); h.v.char({ i: false }); h.type('바른'); assert.deepEqual(looks(h, 0), want);
  h.v.char({ i: true }); h.type('끝'); h.v.draw([h.l]); assert.deepEqual(looks(h, 0), [...want, ['끝', true]], 'the file opened again');
  h.go(...h.v.point(h.art.querySelector('.hw-p'), text.length + 5)); h.fire('beforeinput', { inputType: 'insertParagraph' }); h.type('가나'); assert.deepEqual(looks(h, 1), [['가나', true]]); h.v.char({ i: false }); h.type('다라'); assert.deepEqual(looks(h, 1), [['가나', true], ['다라', false]]);
  assert.deepEqual(h.say().slice(0, 2), [text + '기운바른끝', '가나다라']);
});
for (const [name, make] of MADE) test(name + ' the number before a heading looks as the heading does, and its letters each their own way', async () => {
  const h = await opened(make, (p) => [p[1], p[2]]), line = () => h.art.querySelector('.hw-p'), css = () => h.v.scroll.querySelector('style').childNodes.map((x) => x.data).join('');
  const number = () => [...line().classList].some((c) => new RegExp(`\\.${c}(::before)?\\{[^}]*color:#c00000;font-weight:700`).test(css())), n = h.say()[0].length; assert.equal(number(), false);
  h.sel.setBaseAndExtent(...h.v.point(line(), 0), ...h.v.point(line(), n)); h.v.selected(); h.v.char({ b: true, color: '#c00000' }); h.v.draw([h.l]); assert.equal(number(), true);
});
for (const [name, make] of MADE) test(name + ' the caret that a browser puts in the mark of a note, where nothing can be written (an iPad, beside a line that begins with one), stands beside that', async () => {
  const h = await opened(make, (p) => [p[1], p[2]]), line = () => h.art.querySelector('.hw-p'), first = h.say()[0]; h.go(...h.v.point(line(), 0)); h.v.addNote(); const mark = line().querySelector('.hw-fn'), words = () => visible(h.l.paras[0]).map((k) => h.l.paras[0].c[k]).join('');
  for (const [at, want] of [[0, '앞' + OBJ + first], [1, '앞' + OBJ + '뒤' + first]]) { h.go(line().querySelector('.hw-fn').firstChild, at); h.type(at ? '뒤' : '앞'); assert.equal(words(), want); } assert.ok(mark);
});
const beside = (h, n, end) => { const w = h.art.querySelectorAll('.hw-tw')[n]; return [w, end ? w.childNodes.length : 0]; };   // where a browser lets the caret stand by a table
for (const [name, make] of MADE) {
  test(name + ' what is written beside a table is in the document, on a line of its own where there is none (an arrow out of a cell)', async () => {
    const all = (p, T) => [T('가나'), p[1], T('다라'), T('마바'), p[2], T('사아')];
    for (const [at, end, want] of [[0, false, ['글', 'T', 0, 'T', 'T', 1, 'T']], [0, true, ['T', '글0', 'T', 'T', 1, 'T']], [1, false, ['T', '0글', 'T', 'T', 1, 'T']], [1, true, ['T', 0, 'T', '글', 'T', 1, 'T']], [2, true, ['T', 0, 'T', 'T', '글1', 'T']], [3, true, ['T', 0, 'T', 'T', 1, 'T', '글']]]) {
      const h = await opened(make, all), t = [h.was[1], h.was[4]].map((p) => visible(p).map((k) => p.c[k]).join('')), as = want.map((x) => (typeof x === 'number' ? t[x] : x.replace(/\d/, (n) => t[n]))), first = h.say();
      h.go(h.art.querySelectorAll('.hw-tw')[at].querySelector('.hw-p span').firstChild, 1); h.go(...beside(h, at, end)); assert.ok(h.sel.focusNode.nodeType === 3 || h.sel.focusNode.matches('.hw-p'), 'the caret is in a line'); h.type('글'); h.type('자'); as.forEach((x, k) => { as[k] = x.replace('글', '글자'); });
      assert.deepEqual(h.say(), as, `${at} ${end}`); assert.deepEqual(h.shown(), as); const back = await openHwp(await h.d.save()); assert.ok([...walk(back.sections[0].list)].some((p) => p.c.includes('글자')), 'in the file');
      h.v.back(); h.v.back(); assert.deepEqual([h.say(), h.v.undo.length], [first, 0], 'one step takes the line back with what is on it'); h.v.back(true); assert.deepEqual(h.say(), as);
    }
  });
  test(name + ' a word composed letter by letter beside a table stands in one line from its first letter', async () => {
    const h = await opened(make, (p, T) => [p[1], T('가나')]), step = (t, last) => { h.fire('beforeinput', { inputType: 'insertCompositionText', data: t, isComposing: true, cancelable: false }); if (last) { h.sel.focusNode.data = t; h.sel.collapse(h.sel.focusNode, t.length); } else h.put(t); h.fire('input', { inputType: 'insertCompositionText', isComposing: true }); };
    h.sel.collapse(...beside(h, 0, true)); h.fire('compositionstart'); const line = h.sel.focusNode.closest('.hw-p'); assert.ok(line, 'before a letter is there'); step('ㄱ'); step('그', true); step('글', true); assert.equal(line.textContent, '글', 'nothing drawn anew under the keyboard'); h.fire('compositionend'); await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(h.say().slice(1), ['T', '글']); h.v.back(); assert.equal(h.l.paras, h.was);
  });
  test(name + ' a line laid beside a table goes when the caret leaves it with nothing on it, and is in no file', async () => {
    const h = await opened(make, (p, T) => [p[1], T('가나')]), text = h.art.querySelector('.hw-p').firstChild.firstChild, end = beside(h, 0, true); h.go(...end);
    assert.deepEqual(h.say().slice(1), ['T', '']); assert.equal(h.v.unlaid(() => h.l.paras), h.was); h.go(text, 1); assert.deepEqual([h.l.paras === h.was, h.art._body.children.length, h.v.undo.length], [true, 2, 0]);
    h.go(...end); h.fire('beforeinput', { inputType: 'insertParagraph' }); h.go(text, 1); assert.deepEqual(h.say().slice(1), ['T', '', ''], 'Enter on it makes it one of the text'); h.v.back(); assert.equal(h.l.paras, h.was);
    h.go(...end); h.fire('compositionstart'); h.put('글'); h.fire('input', { inputType: 'insertCompositionText', isComposing: true }); h.go(text, 1); assert.deepEqual(h.say().slice(1), ['T', '글'], 'a word half composed stays');
  });
  test(name + ' a press under a table that ends the text gives a line there, one beside a row goes into the row; Enter and Backspace there harm nothing', async () => {
    const h = await opened(make, (p, T) => [T('가나'), p[1], T('다라')]), end = beside(h, 1, true), press = (y) => h.art.fire('pointerdown', { clientX: 5, clientY: y }), text = () => [h.art.querySelectorAll('.hw-p')[3], 0]; h.art.querySelectorAll('table')[1].rect = { left: 0, right: 100, top: 10, bottom: 50 };
    press(30); h.go(...end); assert.equal(h.sel.focusNode.textContent, '라'); assert.equal(h.l.paras, h.was); press(300); h.go(...end); h.type('글'); assert.deepEqual(h.say().slice(2), ['T', '글']); h.v.back();
    for (const [n, e] of [[1, true], [0, false]]) for (const t of ['insertParagraph', 'insertLineBreak', 'deleteContentBackward', 'deleteContentForward']) { h.go(...text()); h.sel.collapse(...beside(h, n, e)); assert.equal(h.fire('beforeinput', { inputType: t }).stopped, true); h.go(...text()); assert.deepEqual([h.l.paras === h.was, h.v.undo.length], [true, 0], t); }
    const w = end[0]; h.sel.setBaseAndExtent(w, 0, w, 1); h.v.selected(); h.type('글'); assert.deepEqual(h.say().slice(2), ['T', '글'], 'a table picked out by presses is not written over');
  });
  test(name + ' letters the browser puts in no line, or where the model has none, are taken into the document', async () => {
    const all = (p, T) => [p[1], p[2], T('가나')], h = await opened(make, all), [a, b] = h.say(), stray = async (at) => { h.sel.collapse(...at); h.put('떠도는 말'); h.fire('input', { inputType: 'insertText' }); const back = await openHwp(await h.d.save()); assert.ok([...walk(back.sections[0].list)].some((p) => p.c.includes('떠도는 말'))); assert.ok(h.shown().join().includes('떠도는 말')); const got = h.say(); h.v.back(); assert.deepEqual(h.say(), [a, b, 'T']); return got; };
    assert.deepEqual(await stray(beside(h, 0, true)), [a, b, 'T', '떠도는 말']); assert.deepEqual(await stray([h.art._body, 1]), [a, '떠도는 말' + b, 'T']);
    const [x, y] = h.art.querySelectorAll('.hw-p'); x.append('넣은 말', ...y.childNodes); y.parentNode.remove(); h.sel.collapse(x, 1); h.fire('input', { inputType: 'insertText' }); assert.deepEqual(h.say(), [a + '넣은 말', b, 'T'], 'two lines run into one'); assert.deepEqual(h.shown(), h.say()); h.v.back(); assert.deepEqual(h.say(), [a, b, 'T']);
  });
  test(name + ' a paragraph whose own line the browser took away is drawn again, with the words written meanwhile', async () => {
    const h = await opened(make, (p, T) => [p[1], T('가나'), p[2]]), first = h.say(), line = h.art.querySelector('.hw-p'), t = line.firstChild.firstChild; h.sel.collapse(t, 2); h.art._body.children[1].firstElementChild.remove(); h.type('글');
    assert.equal(h.say()[0], first[0].slice(0, 2) + '글' + first[0].slice(2)); assert.deepEqual(h.say().slice(1), first.slice(1)); assert.deepEqual(h.art._body.children.map((b) => b.firstElementChild.matches('.hw-p')), [true, true, true]); h.v.back(); assert.deepEqual(h.say(), first);
  });
  test(name + ' the look of a text with a table in it changed all at once: the table is drawn anew once, the selection stays, one step takes it back, and what is written next is all in the file', async () => {
    const h = await opened(make, (p, T) => [p[1], T('가나'), p[2]]), first = h.say(), bold = () => [...walk(h.l, false)].map((p) => !!h.d.char(p.ch[visible(p)[0]]?.id ?? p.end.id).b), css = (x) => new RegExp(`\\.${x.className.split(' ')[0]}\\{[^}]*font-weight:700`).test(h.v.scroll.querySelector('style').childNodes.map((n) => n.data).join(''));
    const plain = bold(); h.go(...h.v.point(h.art.querySelector('.hw-p'), 1)); for (const set of [{ b: true }, { size: 20 }]) { h.v.whole(); h.v.selected(); h.v.char(set); }
    assert.ok(bold().every(Boolean)); assert.ok([...h.art.querySelectorAll('td span')].every(css), 'in the cells too'); assert.deepEqual([h.shown(), h.v.undo.length, h.art.querySelectorAll('table').length], [first, 2, 1]);
    const r = h.v.range(); assert.ok(r.cross && r.a.i === 0 && r.a.b._p === h.l.paras[0] && r.z.b._p === h.l.paras[2], 'all of it is selected still'); h.v.back(); h.v.back(); assert.equal(h.l.paras, h.was); assert.deepEqual(bold(), plain);
    h.v.whole(); h.v.selected(); h.v.char({ b: true }); h.go(...h.v.point(h.art.querySelector('.hw-p'), 1)); h.type('글'); assert.deepEqual([h.say(), h.shown()], [[first[0][0] + '글' + first[0].slice(1), ...first.slice(1)], h.say()]); const back = await openHwp(await h.d.save()); assert.equal(says(back).flat().length, says(h.d).flat().length);
  });
  test(name + ' a look chosen while the caret stands between two paragraphs is for what is written on the line there', async () => {
    const h = await opened(make, (p, T) => [p[1], p[2], T('가나')]), [a, b] = h.say(); h.sel.collapse(h.art._body, 1); h.v.char({ b: true }); h.type('굵'); h.v.back(); assert.deepEqual([h.say(), h.shown()], [[a, b, 'T'], [a, b, 'T']]); assert.ok([...h.art.querySelectorAll('.hw-l')].every((x) => x._l), 'no list the document has not');
  });
  test(name + ' End has a place to stand after a note number; all of a text that ends with a table is taken out and put back', async () => {
    const h = await opened(make, (p, T) => [p[1], T('가나')]), n = visible(h.l.paras[0]).length; h.v.toNote = () => {}; h.go(...h.v.point(h.art.querySelector('.hw-p'), n)); h.l.paras = [insertNote(h.d, h.d.sections[0], h.l.paras[0], h.l.paras[0].c.length), h.l.paras[1]]; h.v.draw([h.l]);
    const line = h.art.querySelector('.hw-p'); assert.equal(line.lastChild.tagName, 'BR'); assert.deepEqual(h.v.point(line, n + 1), [line, line.childNodes.length - 1]); h.sel.collapse(line, line.childNodes.length - 1); h.type('뒤'); assert.ok(h.say()[0].endsWith(OBJ + '뒤'));
    const was = h.say(); let clip = ''; h.sel.setBaseAndExtent(h.art._body, 0, h.art._body, 2); const data = { setData: (k, t) => { clip = t; }, getData: () => clip }; h.fire('cut', { clipboardData: data, defaultPrevented: true }); assert.deepEqual(h.say(), ['']); h.fire('paste', { clipboardData: data }); assert.deepEqual(h.say().filter(Boolean), was);
  });
}
test('.hwp what is written while the file is being made does not break it', async () => {
  const d = await openHwp(hwp(['첫째 문단이다.', '둘째 문단이다.'], 1)), l = d.sections[0].list, put = (f) => { l.paras = [f(l.paras[0]), ...l.paras.slice(1)]; };
  put((p) => setChar(d, p, 0, 2, { b: true })); const first = d.save(); put((p) => setChar(d, edit(p, 0, 0, '나중'), 3, 2, { i: true })); const e = await openHwp(await first), p = e.sections[0].list.paras[0], look = (d, p, k) => d.char(p.ch[visible(p)[k]].id);
  assert.equal(p.c, '첫째 문단이다.'); assert.equal(!!look(e, p, 0).b, true); const f = await openHwp(await d.save()), q = f.sections[0].list.paras[0]; assert.equal(q.c, '나중첫째 문단이다.'); assert.equal(!!look(f, q, 3).i, true);
});
test('what is written on a table’s own empty line stands before the table', async () => {
  for (const [, make] of MADE) { const { d, s, l, i } = await start(make), t = insertTable(d, s, l.paras[i], 1, 1), q = typed(d, t, '글', []).p, k = q.at.findIndex((a) => a?.table); assert.ok(q.c.indexOf('글') < k); }
});
for (const [name, make] of MADE) test(name + ' the keys and the buttons of the strip change what is selected, and Ctrl+Z takes it back', async () => {
  const h = await opened(make, (p) => [p[1], p[2]]), line = h.art.querySelector('.hw-p'), n = visible(h.l.paras[0]).length; h.v.showState = (r) => { h.v.now = h.v.stateOf(r); }; h.v.shut = () => false;
  const all = () => { h.sel.setBaseAndExtent(...h.v.point(h.art.querySelector('.hw-p'), 0), ...h.v.point(h.art.querySelector('.hw-p'), n)); h.v.selected(); }, look = () => { const p = h.l.paras[0]; return { ...h.d.char(p.ch[visible(p)[0]].id), ...h.d.para(p.pid) }; };
  const press = (key, code, o = {}) => { let held = false; all(); h.v.key({ key, code, target: line, preventDefault() { held = true; }, ...o }); return held; }, ctrl = { ctrlKey: true }, alt = { altKey: true, shiftKey: true }, first = look();
  for (const [key, code, k] of [['b', 'KeyB', 'b'], ['ㅑ', 'KeyI', 'i'], ['u', 'KeyU', 'u']]) { assert.ok(press(key, code, ctrl), key); assert.equal(!!look()[k], !first[k]); press(key, code, ctrl); assert.equal(!!look()[k], !!first[k], 'and off again'); }
  press(']', 'BracketRight', ctrl); assert.equal(look().size, first.size + 1); press('r', 'KeyR', alt); press('r', 'KeyR', alt); assert.equal(look().size, first.size - 1); press('p', 'KeyP', alt); assert.ok(look().sup); press('s', 'KeyS', alt); assert.ok(look().sub && !look().sup);
  press('ㅠ', 'KeyB', ctrl); assert.equal(!!look().b, !first.b); assert.ok(press('ㅋ', 'KeyZ', ctrl)); assert.equal(!!look().b, !!first.b, '한글 on: taken back all the same');
  press('z', 'KeyZ', alt); const lh = look().lh; press('a', 'KeyA', alt); assert.ok(look().lh < lh); press('l', 'KeyL', { ctrlKey: true, shiftKey: true }); assert.equal(look().align, 'left');
  const tool = (t, v) => { all(); h.v.tool(t, v); return look(); }; assert.equal(tool('align', 'center').align, 'center'); assert.equal(tool('size', '14').size, 14); assert.equal(tool('color', '#c00000').color, '#c00000'); assert.equal(tool('lh', '200%').lh, 2); assert.equal(tool('left+').left, (first.left || 0) + 10); assert.equal(tool('left-').left, first.left || 0);
  assert.equal(press('b', 'KeyB', { ctrlKey: true, altKey: true }), false, 'not ours'); assert.equal(press('b', 'KeyB', { target: { closest: () => ({}) }, ...ctrl }), false, 'in the search box'); while (h.v.undo.length) press('z', 'KeyZ', ctrl); assert.deepEqual(look(), first);
});
test('the 한글 screen says 검색 as the rest of the app does', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('./site/shelf/app-hwp.js', import.meta.url), 'utf8');
  const said = [...src.matchAll(/(?:aria-label|title|placeholder)="([^"$]+)"|\bt\('\w+', '([^']+)'/g)].map((m) => m[1] || m[2]);
  assert.deepEqual(said.filter((w) => w.includes('찾')), []); for (const w of ['검색', '검색·바꾸기', '검색 (Ctrl+F)', '검색어', '바꿀 말']) assert.ok(said.includes(w), w);
});

/* ---------- a section's page, its notes and page numbers, sections themselves, faces ---------- */
const { setPage, setNotes, noteLook, setPageNumbers, pageNumbers, splitSection, joinSection, sectionBar, margins, restamp, NUMBERED } = FILE;
// the same made-up document in both kinds, set up as 한글 sets one up; more: what else stands in its first paragraph
const SECD = [2, join([turned('secd'), new Uint8Array(14), le(2, 1), new Uint8Array(18)]), [[73, le(4, 59528, 84188, 8504, 8504, 5668, 4252, 4252, 4252, 0, 0)], ...[-1, -4].map((rule) => [74, join([le(4, 0), le(2, 0, 0, 41, 1), le(4, rule), le(2, 850, 567, 283), new Uint8Array([1, 1, 0, 0, 0, 0])])])]], COLD = [2, join([turned('cold'), le(2, 1 << 2), new Uint8Array(10)])];
const XML = { pages: (pos, form, side) => `<hp:ctrl><hp:pageNum pos="${pos}" formatType="${form}" sideChar="${side}"/></hp:ctrl>`, start: (n) => `<hp:ctrl><hp:newNum num="${n}" numType="PAGE"/></hp:ctrl>`, hide: (b) => `<hp:ctrl><hp:pageHiding hideHeader="${b & 1}" hideFooter="0" hideMasterPage="0" hideBorder="0" hideFill="0" hidePageNum="${b >> 5}"/></hp:ctrl>`,
  foot: () => '<hp:ctrl><hp:footer id="1" applyPageType="BOTH"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="BOTTOM" linkListIDRef="0" linkListNextIDRef="0" textWidth="42520" textHeight="4252" hasTextRef="0" hasNumRef="0"><hp:p id="9" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:ctrl><hp:autoNum num="1" numType="PAGE"><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar="" supscript="0"/></hp:autoNum></hp:ctrl></hp:run></hp:p></hp:subList></hp:footer></hp:ctrl>' };
const REC = { pages: (pos, form, side) => [21, join([turned('pgnp'), le(4, NUMBERED.forms.indexOf(form) < 0 ? 0 : form | FILE.PLACES.indexOf(pos) << 8), le(2, 0, 0, 0, side ? side.charCodeAt(0) : 0)])], start: (n) => [21, join([turned('nwno'), le(4, 0), le(2, n)])], hide: (b) => [21, join([turned('pghd'), le(4, b)])],
  foot: () => [16, join([turned('foot'), le(4, 0, 1)]), [[72, join([le(4, 1, 0, 42520, 4252), new Uint8Array(18)])], para('', true, 2, { marks: [[18, join([turned('atno'), le(4, 0), le(2, 1, 0, 0, 0)])]] })]] };
const SEGS = '<hp:linesegarray><hp:lineseg textpos="0" vertpos="0" vertsize="1000" textheight="1000" baseline="850" spacing="600" horzpos="0" horzsize="42520" flags="393216"/></hp:linesegarray>';
const LINES = ['Ⅰ. 쟁점', '첫째 문단이다. 이어지는 문장.', '둘째 문단이다.', '셋째 문단이다.'];
const SETS = [['.hwpx', (more = [], begin = 1) => { const parts = hwpxParts(M.textDoc(LINES[0], LINES.slice(1).map((l) => ({ kind: 'body', parts: [l] })))), k = 'Contents/section0.xml', X = { ...XML, pages: (p, f, s) => XML.pages(p, { 0: 'DIGIT', 2: 'ROMAN_CAPITAL' }[f], s) }, H = 'Contents/header.xml'; parts[H] = parts[H].replace('beginNum page="1"', `beginNum page="${begin}"`); parts[k] = parts[k].replace(/(<hp:colPr [^>]*\/><\/hp:ctrl>)/, (m) => m + more.map(([w, ...v]) => X[w](...v)).join('')).replace(/<\/hp:p>/g, SEGS + '</hp:p>'); return packed(parts); }],
  ['.hwp', (more = [], begin = 1) => hwp(LINES.map((text, i) => ({ text, line: true, marks: i ? [] : [SECD, COLD, ...more.map(([w, ...v]) => REC[w](...v))] })), 1, undefined, 1, begin)]];
const same = (a, b, why) => assert.ok(Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0, why), undo = (parts) => { for (const { l, before } of [...parts].reverse()) l.paras = before; };
const says = (d) => d.sections.map((s) => s.list.paras.map((p) => p.c.replaceAll(OBJ, ''))), marksOf = (s, k) => s.list.paras.flatMap((p) => p.at).filter((a) => a && a[k] !== undefined).length;
// an act done: given back opened from what is saved; then taken back, and the file is as it was, byte for byte
async function acted(d, act) {
  const was = await d.save(), had = d.changed(), parts = act(); assert.ok(Array.isArray(parts), String(parts)); const out = await d.save(), e = await openHwp(out); assert.equal(e.changed(), false); same(await e.save(), out, 'saved again, unchanged');
  undo(parts); assert.equal(d.changed(), had); same(await d.save(), was, 'taken back'); for (const { l, after } of parts) l.paras = after; return e;
}
for (const [name, make] of SETS) {
  test(name + ' page numbers are put where there are none: at a place, from 231, not on the first page, and are taken out', async () => {
    const d = await openHwp(make()), [s] = d.sections; assert.deepEqual(pageNumbers(s), { pos: 'NONE', form: 0, side: '', start: 0, hide: false, hand: false });
    const e = await acted(d, () => setPageNumbers(d, d.sections, { pos: 'BOTTOM_CENTER', form: 0, side: '-', start: 231, hide: true })), [q] = e.sections;
    assert.deepEqual(pageNumbers(q), { pos: 'BOTTOM_CENTER', form: 0, side: '-', start: 231, hide: true, hand: false }); assert.deepEqual(says(e), [LINES]); assert.deepEqual(['pages', 'start', 'hide'].map((k) => q.list.paras[0].at.findIndex((a) => a && a[k] !== undefined)), [2, 3, 4], 'in the order of 한글’s own files');
    const f = await acted(e, () => setPageNumbers(e, e.sections, { pos: 'NONE', start: 0, hide: false })); assert.deepEqual(['pages', 'start', 'hide'].map((k) => marksOf(f.sections[0], k)), [0, 0, 0]); assert.deepEqual(says(f), [LINES]);
    assert.deepEqual(setPageNumbers(d, d.sections, { pos: 'BOTTOM_CENTER', side: '-', start: 231, on: true }), [], 'all so already'); assert.match(setPageNumbers(d, d.sections, { start: 12000 }), /9999/);
  });
  test(name + ' numbers that are there already are changed in their own control, and what else it hides stays hidden', async () => {
    const d = await openHwp(make([['pages', 'BOTTOM_LEFT', 0, '-'], ['start', 57], ['hide', 33]])), [s] = d.sections; assert.deepEqual(pageNumbers(s), { pos: 'BOTTOM_LEFT', form: 0, side: '-', start: 57, hide: true, hand: false });
    const e = await acted(d, () => setPageNumbers(d, d.sections, { pos: 'BOTTOM_RIGHT', form: 2 })); assert.deepEqual(pageNumbers(e.sections[0]), { pos: 'BOTTOM_RIGHT', form: 2, side: '-', start: 57, hide: true, hand: false }); assert.equal(marksOf(e.sections[0], 'pages'), 1, 'never a second beside it');
    const f = await acted(e, () => setPageNumbers(e, e.sections, { hide: false, start: 231 })); assert.equal(margins(f.sections[0]).hide, 1); assert.deepEqual([pageNumbers(f.sections[0]).start, marksOf(f.sections[0], 'start')], [231, 1]);
  });
  test(name + ' a number put by hand in the foot of the page is told, and left as it is', async () => {
    const d = await openHwp(make([['foot']])), foot = (x) => margins(x.sections[0]).foots[0].lists[0].paras[0], was = foot(d); assert.deepEqual(pageNumbers(d.sections[0]), { pos: 'NONE', form: 0, side: '', start: 0, hide: false, hand: true });
    const e = await acted(d, () => setPageNumbers(d, d.sections, { start: 231 })); assert.deepEqual([pageNumbers(e.sections[0]).start, pageNumbers(e.sections[0]).hand, foot(e).at[0].k], [231, true, 'num']); assert.equal(foot(d), was);
  });
  test(name + ' a document that says itself which number its pages begin at: told, begun at 1 only when that is asked, and a mark of 한글’s own not named stays', async () => {
    const d = await openHwp(make([], 5)), now = (x) => pageNumbers(x.sections[0]).start; assert.equal(now(d), 5);
    const e = await acted(d, () => setPageNumbers(d, d.sections, { pos: 'BOTTOM_CENTER', start: 1 })); assert.deepEqual([now(e), marksOf(e.sections[0], 'start')], [1, 1]); const f = await acted(e, () => setPageNumbers(e, e.sections, { start: 5 })); assert.equal(now(f), 5);
    for (const begin of [1, 5]) { const h = await openHwp(make([['start', 1]], begin)), k = await acted(h, () => setPageNumbers(h, h.sections, { pos: 'BOTTOM_LEFT', start: 1 })); assert.deepEqual([now(k), marksOf(k.sections[0], 'start')], [1, 1]); }
    const two = await openHwp(make([], 5)); splitSection(two, two.sections[0], 2, 0); assert.deepEqual(two.sections.map((s) => pageNumbers(s).start), [5, 0], 'only the first of all');
  });
  test(name + ' 감추기 in a cell of the table a document begins with is told, never written twice, and taken out there', async () => {
    const d = await openHwp(make([['hide', 33]])), [s] = d.sections, l = s.list, home = l.paras[0], k = home.at.findIndex((a) => a?.hide), mark = home.at[k], off = (x) => x.filter((_, i) => i !== k), t = insertTable(d, s, l.paras[1], 1, 2), cell = t.at[0].table.rows[0][1].list, c = edit(cell.paras[0], 0, 0, '표지');
    cell.paras = [{ ...c, c: OBJ + c.c, ch: [c.ch[0], ...c.ch], at: [mark, ...c.at] }]; l.paras = [{ ...edit(home, home.c.length, 0, ' '), c: off([...home.c]).join('') + ' ', ch: [...off(home.ch), home.end], at: [...off(home.at), null] }, t, ...l.paras.slice(1)]; merge(l, 1);
    const all = (x) => [...walk(x.sections[0].list)].flatMap((p) => p.at).filter((a) => a?.hide !== undefined).map((a) => a.hide), e = await openHwp(await d.save()); assert.deepEqual([pageNumbers(e.sections[0]).hide, marksOf(e.sections[0], 'hide'), all(e)], [true, 0, [33]]);
    assert.deepEqual(setPageNumbers(e, e.sections, { hide: true }), []); const f = await acted(e, () => setPageNumbers(e, e.sections, { pos: 'BOTTOM_CENTER', hide: false })); assert.deepEqual([pageNumbers(f.sections[0]).hide, pageNumbers(f.sections[0]).pos, all(f)], [false, 'BOTTOM_CENTER', [1]]);
    const g = await acted(f, () => setPageNumbers(f, f.sections, { hide: true })); assert.deepEqual([pageNumbers(g.sections[0]).hide, all(g)], [true, [33]]);
  });
  test(name + ' three sections: page numbers go on through them, begin anew in each, or end in one', async () => {
    const bytes = make(), one = await openHwp(bytes), made = [...splitSection(one, one.sections[0], 2, 3), ...splitSection(one, one.sections[1], 1, 0)]; assert.equal(one.sections.length, 3); const want = says(one), d = await openHwp(await one.save());
    const e = await acted(d, () => setPageNumbers(d, d.sections, { pos: 'BOTTOM_CENTER', side: '', form: 3, start: 231, hide: true, on: true })); assert.deepEqual(says(e), want); assert.deepEqual(e.sections.map((s) => [pageNumbers(s).pos, pageNumbers(s).start, pageNumbers(s).hide]), [231, 0, 0].map((n) => ['BOTTOM_CENTER', n, n > 0]), 'the first page of all is the one without');
    const f = await acted(e, () => setPageNumbers(e, e.sections, { on: false, start: 1, hide: true })); assert.deepEqual(f.sections.map((s) => [pageNumbers(s).start, pageNumbers(s).hide]), [[0, true], [1, true], [1, true]]); const v = await acted(f, () => setPageNumbers(f, f.sections, { hide: false })); assert.ok(v.sections.every((s) => !pageNumbers(s).hide));
    const g = await acted(e, () => setPageNumbers(e, [e.sections[1]], { pos: 'NONE' })); assert.deepEqual(g.sections.map((s) => pageNumbers(s).pos), ['BOTTOM_CENTER', 'NONE', 'BOTTOM_CENTER']); assert.equal(marksOf(g.sections[1], 'pages'), 1, 'said in so many words, or those before run on');
    undo(made); assert.equal(one.changed(), false); same(await one.save(), await (await openHwp(bytes)).save());
  });
  test(name + ' the paper: only what is changed is written, and the lines laid out by the old page go', async () => {
    const two = await openHwp(make()), [s] = two.sections, h = s.page.h; splitSection(two, s, 3, 0); const d = await openHwp(await two.save());
    const e = await acted(d, () => setPage(d, [d.sections[0]], { w: 51591, h: 72850, l: 5669 })), [a, b] = e.sections; assert.deepEqual([a.page.w, a.page.h, a.page.l, a.page.r, a.page.t], [51591, 72850, 5669, 8504, 5668]); assert.deepEqual([b.page.w, b.page.h, b.page.l], [59528, h, 8504]); assert.ok(a.list.paras.every((p) => !p.lines));
    const lone = await openHwp(make()); assert.ok(lone.sections[0].list.paras[1].lines); assert.deepEqual(setPage(lone, lone.sections, { w: 59528, h: h === 84188 ? 84186 : 84188 }), [], 'A4 is A4'); assert.equal(lone.changed(), false);
    const wide = await acted(lone, () => setPage(lone, lone.sections, { land: true })); assert.deepEqual([wide.sections[0].page.land, wide.sections[0].page.w, FILE.textOf(wide.sections[0].page).w], [true, 59528, h - 17008]);
    assert.match(setPage(lone, lone.sections, { l: 40000, r: 40000 }), /자리/); assert.equal(setPage(lone, lone.sections, { l: 8504 }).length, 0);
  });
  test(name + ' a table made as wide as the text of its page, its columns in proportion and the lines in its cells laid out anew', async () => {
    const d = await openHwp(make()), [s] = d.sections, l = s.list; l.paras = [...l.paras.slice(0, 2), insertTable(d, s, l.paras[1], 2, 3), ...l.paras.slice(2)]; const e = await openHwp(await d.save()), [q] = e.sections, at = (x) => x.sections[0].list.paras[2], of = (x) => at(x).at[0].table, W = () => FILE.textOf(q.page).w - 566;
    q.list.paras = q.list.paras.map((p, i) => (i === 2 ? addCol(e, p, 0, 0) : p)); const was = of(e).rows[0].map((c) => c.w); setPage(e, e.sections, { land: true });
    const f = await acted(e, () => { const before = q.list.paras, p = FILE.fitTable(e, at(e), 0, W()); q.list.paras = before.map((x, i) => (i === 2 ? p : x)); return [{ l: q.list, before, after: q.list.paras }]; });
    assert.equal(of(f).w, W()); for (const r of of(f).rows) { assert.equal(r.reduce((n, c) => n + c.w, 0), W()); r.forEach((c, i) => assert.ok(Math.abs(c.w / was[i] - W() / was.reduce((n, x) => n + x, 0)) < 0.001)); } assert.equal(f.sections[0].list.paras.length, e.sections[0].list.paras.length);
    assert.equal(FILE.fitTable(f, at(f), 0, W(), true), false, 'so already');
  });
  test(name + ' the notes: their number’s look in all of its places, the rule, the room, the letters; bold in them stays', async () => {
    const d = await openHwp(make()), [s] = d.sections, l = s.list, note = (i, t) => { let p = insertNote(d, s, l.paras[i], 3); const k = p.at.findIndex((a) => a?.k === 'note'), [x] = p.at[k].lists; x.paras = [setChar(d, edit(x.paras[0], x.paras[0].c.length, 0, t), 2, 2, { b: true })]; l.paras = l.paras.map((q, n) => (n === i ? p : q)); }; note(1, '김가상, 앞의 글.'); note(2, '이가상, 위의 책.');
    const own = await openHwp(await d.save()), e = await acted(own, () => setNotes(own, own.sections, { form: 1, pre: '', post: '', rule: -4, above: 900, below: 400, between: 200, start: 5, size: 8.5, lh: 1.4 })), look = noteLook(e, e.sections);
    for (const [k, v] of Object.entries({ form: 1, pre: '', post: '', rule: -4, above: 900, below: 400, between: 200, start: 5, each: 'section', size: 8.5, lh: 1.4 })) assert.equal(look[k], v, k);
    const all = [...notesOf(e.sections[0].list)]; assert.deepEqual(all.map((a) => [a.was, a.pre, a.post]), [[5, '', ''], [6, '', '']]); for (const a of all) { const p = a.lists[0].paras[0], n = p.at.find((x) => x?.k === 'num'), at = visible(p); assert.deepEqual([n.form, n.pre, n.post], [1, '', '']); assert.deepEqual([2, 3, 4].map((k) => !!e.char(p.ch[at[k]].id).b), [true, true, false]); }
    const f = await acted(e, () => setNotes(e, e.sections, { start: 1, each: '' })); assert.deepEqual([...notesOf(f.sections[0].list)].map((a) => a.was), [1, 2]); assert.deepEqual(setNotes(e, e.sections, { form: 1, pre: '', post: '' , rule: -4 }), []);
  });
  test(name + ' a section is begun in the middle of a line, has a page of its own, and is put together with the one before', async () => {
    const d = await openHwp(make([['pages', 'BOTTOM_LEFT', 0, '-'], ['start', 231]])), [s] = d.sections; s.list.paras = s.list.paras.map((p, i) => (i === 1 || i === 3 ? insertNote(d, s, p, 2) : p)); const from = await openHwp(await d.save()), s1 = from.sections[0]; assert.equal(sectionBar(from, s1, 1, 4), '');
    const e = await acted(from, () => splitSection(from, s1, 1, 4)); assert.deepEqual(says(e), [[LINES[0], LINES[1].slice(0, 3)], [LINES[1].slice(3), ...LINES.slice(2)]]); const [a, b] = e.sections;
    assert.deepEqual([pageNumbers(b).pos, pageNumbers(b).start, b.page.w, marksOf(b, 'cols')], ['BOTTOM_LEFT', 0, a.page.w, 1]); assert.deepEqual(e.sections.map((x) => [...notesOf(x.list)].map((n) => n.was)), [[1], [2]], 'notes go on'); assert.ok(b.list.paras.every((p) => !p.lines));
    const f = await acted(e, () => [...setPage(e, [b], { land: true }), ...splitSection(e, a, 0, 0)]); assert.deepEqual(f.sections.map((x) => x.page.land), [false, false, true]);
    const g = await acted(f, () => joinSection(f, 1)); assert.deepEqual(g.sections.map((x) => x.page.land), [false, true]); const h = await acted(g, () => joinSection(g, 1)); assert.equal(h.sections.length, 1); assert.deepEqual(says(h).flat().join(''), LINES.join('')); assert.deepEqual([marksOf(h.sections[0], 'sec'), marksOf(h.sections[0], 'pages'), marksOf(h.sections[0], 'cols')], [1, 1, 1]);
    assert.match(joinSection(h, 0), /앞에/);
  });
  test(name + ' 신명조 and the like are the seven faces 한글 writes, not a name; a face of 영어 alone stays', async () => {
    const d = await openHwp(make()), [s] = d.sections, set = (p, c) => setChar(d, p, 0, 4, c), l = s.list; l.paras = l.paras.map((p, i) => [p, set(p, { font: '신명조' }), set(set(p, { latin: 'Times New Roman' }), { font: '휴먼명조' }), set(set(p, { latin: 'Times New Roman' }), { latin: '' })][i]);
    const e = await openHwp(await d.save()), look = (i) => { const p = e.sections[0].list.paras[i]; return e.char(p.ch[visible(p)[0]].id); }, SM = '한양신명조';
    assert.equal(FACES.shownFace(look(1).font), '신명조'); assert.deepEqual(['HCR Batang', 'Malgun Gothic', '가상체'].map(FACES.shownFace), ['함초롬바탕', '맑은 고딕', '가상체']); assert.deepEqual(FACES.drawnBy('HCR Dotum'), FACES.drawnBy('함초롬돋움')); assert.deepEqual(look(1).seven, [...Array(6).fill([SM, true]), ['명조', true]]); assert.deepEqual(look(2).seven, [['휴먼명조', false], ['Times New Roman', false], ...Array(4).fill([SM, true]), ['명조', true]]); assert.deepEqual([look(2).font, look(2).latin], ['휴먼명조', 'Times New Roman']); assert.equal(look(3).latin, ''); assert.equal(look(3).seven[1][0], look(3).seven[0][0]);
  });
  test(name + ' the same document as other bytes', async () => {
    const b = make(), x = restamp(b, 1.7e12), y = restamp(x); assert.notDeepEqual(x, b); assert.notDeepEqual(y, x); assert.deepEqual(says(await openHwp(y)), [LINES]);
  });
}
// (a document whose note 한글 has laid out, in both kinds)
const LAID = [['.hwpx', () => { const parts = hwpxParts(M.textDoc(LINES[0], [{ kind: 'body', parts: ['첫째 문단이다.', { note: '김가상, 앞의 글.' }] }, { kind: 'body', parts: [LINES[2]] }])), k = 'Contents/section0.xml'; parts[k] = parts[k].replace(/<\/hp:p>/g, SEGS + '</hp:p>'); return packed(parts); }],
  ['.hwp', () => hwp([{ text: LINES[0], line: true, marks: [SECD, COLD] }, { text: '첫째 문단이다.', line: true, marks: [[17, join([turned('fn  '), le(4, 1), le(2, 0, 41), le(4, 0, 77)]), [[72, join([le(4, 1), new Uint8Array(12)])], para('김가상, 앞의 글.', true, 2, { line: true, marks: [[18, join([turned('atno'), le(4, 1), le(2, 1, 0, 0, 41)])]] })]]] }, { text: LINES[2], line: true }], 1, undefined, 1)]];
for (const [name, make] of LAID) test(name + ' a note that gets another number is laid out anew, as is the line its mark stands in; the other lines stay as 한글 left them', async () => {
  const d = await openHwp(make()), laid = (x) => [...walk(x.sections[0].list)].map((p) => !!p.lines); assert.deepEqual(laid(d), [true, true, true, true]); const e = await acted(d, () => setNotes(d, d.sections, { start: 100 })); assert.deepEqual([...notesOf(e.sections[0].list)].map((a) => a.was), [100]); assert.deepEqual(laid(e), [false, false, false, true]);
  const two = await openHwp(make()); splitSection(two, two.sections[0], 1, 0); const f = await openHwp(await two.save()); assert.deepEqual(setNotes(f, [f.sections[0]], { rule: -4 }).length, 1, 'no other number: no other line');
});
test('what a file cannot hold rightly is refused, and nothing is changed', async () => {
  const hx = SETS[0][1], master = async () => { const z = hx(), parts = hwpxParts(M.textDoc('가나다', [])), k = 'Contents/section0.xml'; parts[k] = parts[k].replace('masterPageCnt="0"', 'masterPageCnt="1"').replace('</hp:secPr>', '<hp:masterPage idRef="masterpage0"/></hp:secPr>'); assert.ok(z); return openHwp(packed(parts)); };
  const d = await master(); assert.match(splitSection(d, d.sections[0], 0, 1), /바탕쪽/); assert.equal(d.changed(), false);
  const parts = hwpxParts(M.textDoc('가나다', [])), k = 'Contents/section0.xml'; parts[k] = parts[k].replace('<hp:t>가나다</hp:t>', '<hp:ctrl><hp:fieldBegin id="1" type="HYPERLINK" name="" editable="0" dirty="0" zorder="-1" fieldid="2"/></hp:ctrl><hp:t>가나다</hp:t><hp:ctrl><hp:fieldEnd beginIDRef="1" fieldid="2"/></hp:ctrl>');
  const e = await openHwp(packed(parts)), [s] = e.sections, at = s.list.paras[0].c.indexOf('나'); assert.match(splitSection(e, s, 0, at), /링크/); assert.equal(e.changed(), false); assert.ok(Array.isArray(splitSection(e, s, 0, s.list.paras[0].c.length)));
  const bare = await openHwp(hwp(['가나다'])); assert.match(setPageNumbers(bare, bare.sections, { pos: 'BOTTOM_CENTER' }), /쪽 번호/); assert.match(setPage(bare, bare.sections, { w: 51591 }), /./); assert.equal(bare.changed(), false);
});
test('a new document opens, is written in, takes a note and page numbers, and saves', async () => {
  const { blankHwpx } = await import('./site/shelf/hwpxkit.js'), d = await openHwp(await blankHwpx('가상 초고')), [s] = d.sections, l = s.list; assert.deepEqual(says(d), [['']]); const { font, size } = d.char(l.paras[0].end.id); assert.deepEqual([font, size, d.para(l.paras[0].pid).lh, s.page.w, s.page.land], ['함초롬바탕', 10, 1.6, 59528, false]);
  l.paras = [edit(l.paras[0], 0, 0, '첫 줄이다.')]; l.paras = [insertNote(d, s, l.paras[0], 3)]; const w = await openHwp(await d.save()), e = await acted(w, () => setPageNumbers(w, w.sections, { pos: 'BOTTOM_CENTER' }));
  assert.deepEqual([says(e), [...notesOf(e.sections[0].list)].length, pageNumbers(e.sections[0]).pos], [[['첫 줄이다.']], 1, 'BOTTOM_CENTER']);
});
test('on the page: numbers from where they begin, none where 감추기 says so', async () => {
  const h = await opened(() => SETS[1][1]([['pages', 'BOTTOM_CENTER', 0, '-'], ['start', 231], ['hide', 32]]), (p) => p.map((x, i) => (i ? setBreak(x, true) : x))), { v, art } = h;
  Object.assign(v, { flow: false, tall: () => 100 }); art._g = { z: 1, cap: 800, min: 1000, pt: 100, pb: 100, desk: 20, sep: 10, gap: 5, rule: 5, left: 100, tw: 600, pw: 800, top: 50, foot: 50, hd: 50, ft: 50 };
  assert.equal(v.layout(art, art._marg.start || 1), 234); assert.deepEqual(art._sheets.children.map((x) => x.querySelector('.hw-pn')?.textContent || ''), ['', '- 232 -', '- 233 -', '- 234 -']);
});
test('the pieces of the faces lie where their style sheet says, under names of their own, each with its licence', async () => {
  const fs = await import('node:fs'), at = new URL('../fonts/hwp/', import.meta.url), css = fs.readFileSync(new URL('hwp.css', at), 'utf8'), named = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]), there = fs.readdirSync(at);
  assert.deepEqual(there.filter((n) => n.endsWith('.woff2')).sort(), named.sort()); assert.deepEqual([...new Set([...css.matchAll(/font-family:"([^"]+)"/g)].map((m) => m[1]))], ['Lab Myeongjo A', 'Lab Myeongjo B', 'Lab Marks']); assert.equal(there.filter((n) => n.endsWith('.OFL.txt')).length, 3);
});
// the windows (app-hwp-win.js) over a document opened as the app opens it. at: where the caret is, [which paragraph, how far into it]
async function shown(bytes, at = [1, 2]) {
  const r = await room(bytes), v = await r.open(); for (const k of ['relay', 'mind', 'grown']) v[k] = () => {}; r.page.document.body.append(v.host); v.scroll.clientWidth = 1000; await v.render(); v.setEditing(true); v.stand([v.doc.sections[0].list, ...at]);
  const press = (s) => { const b = v.win.box.querySelector(s); assert.ok(b && !b.disabled, s); v.win.box.onclick({ target: b }); }, type = (k, t) => { const i = v.win.box.querySelector(`input[data-k=${k}]`); i.value = t; v.win.box.onchange({ target: i }); };
  return { r, v, press, type, secs: () => v.doc.sections, ask: async (kind) => { await v.window(kind); return v.win.box; } };
}
for (const [name, make] of SETS) test(name + ' 쪽 번호 and 각주 모양 are on the page as they are set; 취소 and the way back leave every byte as it was, 설정 is one step, and what is kept meanwhile has none of it', async () => {
  for (const [kind, now, first, last, other, then] of [['num', (s) => { const n = pageNumbers(s); return n.pos + n.side; }, 'BOTTOM_CENTER-', '[data-v=BOTTOM_LEFT]', '[data-v=BOTTOM_RIGHT]', 'BOTTOM_RIGHT-'], ['fn', (s, d) => { const n = noteLook(d, [s]); return n.pre + n.form + n.post; }, '0)', '[data-v="0||."]', '[data-v="0|(|)"]', '(0)']]) {
    const bytes = make(), { r, v, press, secs, ask } = await shown(bytes), is = () => now(secs()[0], v.doc), was = is();
    for (const leave of [() => press('[data-w=no]'), () => r.clock.back()]) { await ask(kind); assert.equal(is(), first); press(other); assert.equal(is(), then); assert.deepEqual([v.undo.length, v.saved], [0, true]); same(await v.bytes(), bytes, 'nothing of it is kept or saved yet'); leave(); assert.deepEqual([is(), v.undo.length, v.saved, v.win], [was, 0, true, null]); same(await v.bytes(), bytes); }
    await ask(kind); press(other); press(last); press(other); press('[data-w=ok]'); assert.deepEqual([is(), v.undo.length, v.saved], [then, 1, false]);
    v.back(false); assert.equal(is(), was); same(await v.bytes(), bytes, 'one step, and all of it is back'); v.back(true); assert.equal(is(), then);
  }
});
test('쪽 번호 in a document of several sections: through all of them, or from this one on anew; 편집 용지 is written at 설정 only, for this section or from the caret on, and not where no text would fit', async () => {
  const { r, v, press, type, secs, ask } = await shown(SETS[0][1]()), firsts = () => secs().map((s) => pageNumbers(s).start), wide = () => secs().map((s) => s.page.land), top = (i) => v.stand([secs()[i].list, 1, 2]);
  await ask('paper'); press('[data-v=true]'); assert.deepEqual([wide(), v.saved], [[false], true]); type('l', '150'); assert.equal(v.win.box.querySelector('[data-w=ok]').disabled, false); type('r', '150'); assert.deepEqual([v.win.box.querySelector('[data-w=ok]').disabled, v.win.box.querySelector('.hw-no').textContent], [true, '글이 들어갈 자리가 모자랍니다']); type('l', '20'); type('r', '20');
  press('[data-v=on]'); press('[data-w=ok]'); assert.deepEqual([wide(), secs()[1].page.l, v.undo.length], [[false, true], 5669, 1]); assert.deepEqual(says(v.doc), [[LINES[0], LINES[1].slice(0, 2)], [LINES[1].slice(2), ...LINES.slice(2)]]); assert.ok(v.arts.length === 2 && v.arts.every((a) => a._g.pw > 0), 'each is laid out on its own paper');
  v.back(false); assert.deepEqual([wide(), v.arts.length, v.doc.changed()], [[false], 1, false]); v.back(true); assert.deepEqual([wide(), v.arts.length], [[false, true], 2]);
  for (const k of ['148x210', '210x297']) { await ask('paper'); v.win.box.onchange({ target: Object.assign(v.win.box.querySelector('select[data-k=kind]'), { value: k }) }); press('[data-w=ok]'); } assert.deepEqual([secs()[1].page.w, secs()[1].page.h], [59528, 84188], 'A4 as 한글 writes it'); v.back(false); v.back(false);
  top(1); await ask('num'); press('[data-w=ok]'); assert.deepEqual([secs().map((s) => pageNumbers(s).pos), firsts()], [['BOTTOM_CENTER', 'BOTTOM_CENTER'], [0, 0]]);
  top(1); await ask('num'); press('[data-v=one]'); assert.equal(v.win.box.querySelector('input[data-k=start]').disabled, true, 'it runs on'); press('[data-k=on] [data-v=false]'); type('start', '7'); press('[data-w=ok]'); assert.deepEqual([firsts(), v.undo.length], [[0, 7], 3]);
  v.joinSec(1); assert.deepEqual([secs().length, says(v.doc)[0].join('')], [1, LINES.join('')]); assert.deepEqual(r.said, []);
});
for (const [name, make] of SETS) test(name + ' 실행 취소 of the system does nothing behind a window or a sheet, and takes a step back once it is gone', async () => {
  const { r, v, press, secs, ask } = await shown(make()), back = () => v.before({ inputType: 'historyUndo', preventDefault() {} }), form = () => noteLook(v.doc, secs()).form, was = form();
  v.tool('brk'); const n = secs()[0].list.paras.length; await ask('fn'); press('[data-v="1||"]'); back(); assert.deepEqual([form(), v.undo.length, secs()[0].list.paras.length], [1, 1, n]); press('[data-w=ok]'); assert.deepEqual([form(), v.undo.length], [1, 2]);
  const over = r.page.el('div', 'sheet-wrap'); r.page.document.body.append(over); back(); assert.deepEqual([form(), v.undo.length], [1, 2]); over.remove(); back(); assert.deepEqual([form(), v.undo.length], [was, 1]); back(); assert.equal(v.doc.changed(), false);
});
for (const [name, make] of SETS) test(name + ' where a number stands by hand in the foot of the page, the number it begins at can be set in 쪽 번호, and nothing that would not touch it', async () => {
  const { v, type, press, secs, ask } = await shown(make([['foot']])), off = (s) => v.win.box.querySelector(s).disabled; await ask('num'); assert.deepEqual([off('input[data-k=start]'), off('[data-k=hide] [data-v=true]'), off('[data-k=side] [data-v="-"]')], [false, true, true]);
  type('start', '231'); press('[data-w=ok]'); const n = pageNumbers(secs()[0]); assert.deepEqual([n.pos, n.start], ['NONE', 231]); assert.equal(v.arts[0].querySelector('.hw-foot, .hw-ft, .hw-sheet') !== null, true);
});
for (const [name, make] of SETS) test(name + ' 각주 모양 asks for no letters of notes there are none of; with one, a step goes on from its size', async () => {
  const { v, press, secs, ask } = await shown(make()), has = (k) => !!v.win.box.querySelector(`[data-k=${k}]`); await ask('fn'); assert.deepEqual(['font', 'size', 'lh', 'start', 'rule'].map(has), [false, false, false, true, true]); press('[data-w=no]');
  v.addNote(); await ask('fn'); assert.deepEqual(['font', 'size', 'lh'].map(has), [true, true, true]); const { size } = noteLook(v.doc, secs()); v.win.press(v.win.box.querySelector('input[data-k=size]').parentNode.lastElementChild); assert.equal(noteLook(v.doc, secs()).size, (Math.floor(size * 2) + 1) / 2);
});
for (const [name, make] of SETS) test(name + ' 본문 너비에 맞추기 in the 표 window: one step, for a table wider or narrower than the text; not in a document of several columns', async () => {
  const { v, press, secs, ask } = await shown(make()), t = () => secs()[0].list.paras.flatMap((p) => p.at).find((a) => a?.table)?.table, can = () => v.tableTools(v.arts[0].querySelector('td')).find(([k]) => k === 'tblw')[2](true); v.addTable(2, 3); const W = t().w;
  await ask('paper'); press('[data-v=true]'); press('[data-w=ok]'); assert.equal(t().w, W); assert.ok(can()); v.stand([t().rows[0][0].list, 0, 0]); v.tool('tblw'); assert.equal(t().w, FILE.textOf(secs()[0].page).w - 566); assert.equal(can(), false); v.back(false); assert.equal(t().w, W); v.back(false); v.back(false); assert.equal(v.doc.changed(), false);
  v.addTable(2, 3); const l = secs()[0].list, cold = l.paras[0].at.find((a) => a?.cols); cold.cols = 2; setPage(v.doc, secs(), { land: true }); assert.ok(!can());
});
test('구역 나누기 is one step, on a page of its own at once; a .hwp says that it is not for it', async () => {
  const { r, v, secs } = await shown(SETS[0][1]()); v.tool('sec'); assert.deepEqual([secs().length, v.arts.length, v.undo.length], [2, 2, 1]); assert.ok(v.arts.every((a) => a._g), 'drawn'); assert.ok(v.arts[1].contains(r.page.getSelection().focusNode), 'the caret goes with it');
  v.back(false); assert.deepEqual([secs().length, v.arts.length, v.doc.changed()], [1, 1, false]);
  const old = await shown(SETS[1][1]()); old.v.tool('sec'); assert.deepEqual([old.secs().length, old.v.undo.length, old.r.said.length], [1, 0, 1]); old.v.open('page'); assert.ok(old.v.popup.querySelector('[data-t=sec]')); old.v.shut(); old.v.tool('brk'); assert.equal(old.v.undo.length, 1);
});
// what the shelf does with a file, told: [what, which, its name, whether 문서 shows it]
const { blankHwpx } = await import('./site/shelf/hwpxkit.js');
const shelving = (told, S) => ({ blankHwpx, matchMedia: () => ({ matches: false }), judged: () => ({}), caseName: () => '', wipCarry: () => {}, history: { replaceState: () => {} }, takeIndex: async () => {}, liveFiles: () => S.files, childFolders: (id) => (id ? [] : [{ id: 'd', name: '초고' }]), pdfkit: { sha256id: async (b) => 'id' + crc32(new Uint8Array(b)), gzipJSON: async () => new Blob([]) },
  api: { uploadFile: async () => {}, putMeta: async () => {}, opsTogether: async (o) => { told.push(...o.filter((x) => x.op !== 'updateFile').map((x) => [x.op, x.id || x.file.name, x.file?.folder])); return { results: o.map(() => ({ ok: true })), index: {} }; } } });
async function writing(files = [], bytes) {
  const told = [], S = { files, box: null }, r = await room(bytes, { ...shelving(told, S), sheet: (html) => { const w = S.r.page.el('div', 'sheet-wrap'), b = S.r.page.el('div', 'sheet', html); w.append(b); S.box = b; b.querySelector('select').value = ''; b.querySelector('input').value = b.querySelector('input').getAttribute('value'); return b; }, closeSheet: () => { S.box = null; } }); S.r = r; r.shelf.files = files;
  const put = (v, t) => { const l = v.doc.sections[0].list; l.paras = [edit(l.paras[0], 0, 0, t), ...l.paras.slice(1)]; v.dirty(); }, name = (t, folder = '') => { const i = S.box.querySelector('input'); i.value = t; S.box.querySelector('select').value = folder; i.oninput(); return [S.box.querySelector('.hw-no').textContent, S.box.querySelector('.ok').disabled]; };
  return { r, told, put, name, box: () => S.box, go: () => S.box.querySelector('.ok').onclick() };
}
test('a new document: left empty, nothing of it is kept; with words in it, they are there again; its first 저장 puts it on the shelf under its first line, in the folder chosen, and 문서 has it', async () => {
  const w = await writing([{ id: 'x', name: '가상의 첫 줄.hwpx', folder: null }]), { r, told, put, name } = w, open = async () => { const v = await r.fresh(); await v.render(); return v; };
  let v = await open(); assert.equal(v.editing, true); assert.ok(v.arts[0].contains(r.page.getSelection().focusNode), 'to be written in at once'); v.destroy(); await r.fresh(); assert.deepEqual([r.kv.size, r.S.written.size], [0, 0]);
  v = await open(); put(v, '지울 말'); await v.keep(); assert.equal(r.kv.size, 1); const l = v.doc.sections[0].list; l.paras = [edit(l.paras[0], 0, l.paras[0].c.length, '')]; v.dirty(); await v.keep(); assert.equal(r.kv.size, 0, 'taken out again: empty');
  put(v, '가상의 첫 줄'); await v.keep(); v.destroy(); assert.deepEqual([r.S.written.get('new-1').name, r.S.written.get('new-1').kind], ['가상의 첫 줄', 'hwpx']); v = await open(); assert.deepEqual([says(v.doc), v.saved], [[['가상의 첫 줄']], false]);
  r.clock.off = true; await v.save(); assert.deepEqual([w.box(), r.said.at(-1)], [null, '인터넷에 연결되면 저장할 수 있습니다. 고친 내용은 이 기기에 남아 있습니다.']); r.clock.off = false;
  await v.save(); assert.equal(w.box().querySelector('input').value, '가상의 첫 줄 (2)'); assert.deepEqual(name('가상의 첫 줄'), ['이 폴더에 같은 이름이 있습니다.', true]); assert.deepEqual(name(' '), ['', true]); assert.deepEqual(name('가상의 첫 줄', 'd'), ['', false]);
  await w.go(); assert.deepEqual(told, [['addFile', '가상의 첫 줄.hwpx', 'd']]); assert.deepEqual([w.box(), v.saved, r.kv.has('hwp:draft:new-1'), r.S.written.size, r.said.at(-1)], [null, true, false, 0, '책장에 저장했습니다']); assert.match(v.file.id, /^id/);
});
test('다른 이름으로 저장: the file it was opened from stays as it is, and the next 저장 is of the new one', async () => {
  const bytes = hwpx(), w = await writing([{ id: 'f', name: '가상.hwpx', folder: null, stars: [1] }], bytes), { r, told, put } = w, v = await r.open(); r.files.set('f', { id: 'f', name: '가상.hwpx', folder: null, stars: [1] }); await v.render(); v.setEditing(true);
  await v.saveAs(); assert.equal(w.box().querySelector('input').value, '가상 (2)'); await w.go(); assert.deepEqual(told, [['addFile', '가상 (2).hwpx', null]], 'nothing is told of the first'); assert.equal(r.said.at(-1), '새 파일로 저장했습니다. 처음 파일은 그대로 있습니다.');
  const now = v.file.id; assert.notEqual(now, 'id' + crc32(bytes), 'nothing changed in it, and still another file to the shelf'); r.files.set(now, { id: now, name: '가상 (2).hwpx', folder: null }); put(v, '또 '); await v.save(); assert.deepEqual(told.slice(1), [['addFile', '가상 (2).hwpx', null], ['trashFile', now, undefined]]);
});
for (const [name, make] of SETS) test(name + ' ①②③ put in one after another from the window that stays open: three steps back', async () => {
  const { v } = await shown(make()), line = () => v.doc.sections[0].list.paras[1].c, was = line();
  for (const c of '①②③') v.tool('sym', c); assert.equal(line(), was.slice(0, 2) + '①②③' + was.slice(2)); assert.equal(v.undo.length, 3);
  v.back(false); assert.equal(line(), was.slice(0, 2) + '①②' + was.slice(2)); v.back(false); v.back(false); assert.equal(line(), was);
});
test('문서: every 한글 file, whether written here or put in, and those with words not saved, the last written first, the old 원고 among them; a search takes every word, from the name or the text; a new one not saved is thrown away only when asked', async () => {
  const hwp = (id, name, added, more = {}) => ({ id, name: name + '.hwpx', added, folder: null, ...more }), files = [hwp('own', '선거와 자유', 30, { pages: 3, folder: 'd' }), hwp('given', '받은 글', 90), hwp('mended', '고치던 글', 10), { id: 'pdf', name: '논문.pdf', added: 99 }];
  const S = { view: { kind: 'docs' }, indexKnown: true, written: new Map([['mended', { at: 50, pages: 7 }], ['new-1', { at: 40, name: '첫 줄' }]]) }, gone = [], ui = { head: null, sure: true }, texts = { own: '평등선거 원칙', mended: '재외국민' };
  let old = [{ id: 'x', title: '옛 글', at: 20 }], rows = [], line = '';
  const m = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-docs.js'], { S, I: {}, ROOM: '1502', $: () => null, esc: String, liveFiles: () => files, folderById: (id) => (id === 'd' ? { name: '초고' } : null), freshOf: (id) => (id.startsWith('new-') ? { id, name: S.written.get(id).name + '.hwpx', folder: null, fresh: true } : null), hasDrafts: () => old.length > 0, './drafts.js': { readAll: async () => old },
    paint: (c, h) => { rows = []; c.said = h; }, patchList: (b, l, key, html) => { rows = l.map((x) => [key(x), html(x).replace(/<[^>]+>/g, '')]); }, renderBg: () => m.renderDocs(box), loadWritten: async () => { if (ui.reads) S.written = new Map([['new-2', { at: 60, name: '둘째 글' }]]); }, boxFor: (o) => { ui.head = o; }, headFor() {}, lineFor: (t) => { line = t; }, told: String, onTools() {}, openFile() {}, fileRow: (f, a, b, sub) => sub, hdIcon: () => '', backCloses: () => () => {}, menu: async () => 'trash', confirmBox: async () => ui.sure, rid: () => '1',
    date: () => '어제', ago: (n) => n + '전', isDoc: (f) => /\.hwpx?$/.test(f.name), titleText: (f) => f.name.replace(/\.\w+$/, ''), wordsOf: (q) => q.split(' ').filter(Boolean), hasWords: (t, ws) => ws.every((w) => t.includes(w)), textOf: async (f) => ({ pages: [texts[f.id] || ''] }), addEventListener() {}, store: { del: async (k, id) => { gone.push(id); } } });
  const box = { firstElementChild: {}, querySelector: () => ({}) }, settled = () => new Promise((r) => setTimeout(r, 5)), look = async (q) => { await ui.head.ask(q); await settled(); return rows.map((x) => x[0]); };
  m.docsHead(); m.renderDocs(box); await settled(); assert.deepEqual(rows, [['given', '90전'], ['mended', '저장 전 · 50전 · 7쪽'], ['new-1', '저장 전 · 40전 · 이 기기에만 있음'], ['own', '30전 · 3쪽 · 초고'], ['x', '옛 글원고 · 어제']]); assert.equal(line, '전체 5개');
  assert.deepEqual([await look('선거'), await look('자유 평등선거'), await look('재외국민'), await look('자유 재외국민')], [['own'], ['own'], ['mended'], []]); assert.match(box.said, /검색 결과가 없습니다/); assert.equal((await look('')).length, 5);
  ui.sure = false; await m.freshMenu('new-1', {}); assert.deepEqual([gone, S.written.has('new-1')], [[], true]); ui.sure = true; await m.freshMenu('own', {}); assert.deepEqual(gone, [], 'one on the shelf has the shelf’s own'); await m.freshMenu('new-1', {}); assert.deepEqual([gone, rows.length], [['hwp:draft:new-1'], 4]);
  files.length = 0; S.written.clear(); old = []; m.renderDocs(box); assert.match(box.said, /아직 문서가 없습니다.*새 문서.*파일 올리기.*data-t="newdraft">새 원고/);
  // (what this device would not read is not said to be none, and is read again)
  ui.reads = false; S.written.lost = true; m.renderDocs(box); await settled(); assert.match(box.said, /저장 전 문서를 불러오지 못했습니다.*새 문서/);
  files.push(hwp('own', '선거와 자유', 30)); m.renderDocs(box); assert.equal(line, '전체 1개 · 저장 전 문서를 불러오지 못했습니다');
  ui.reads = true; m.renderDocs(box); await settled(); assert.deepEqual([line, rows.map((x) => x[0])], ['전체 2개', ['new-2', 'own']]);
});

/* ---------- Phase 1: data safety and what the screen says while writing ---------- */
test('save({ verify: false }) writes the file without reading it back; save() reads it back and refuses what does not say the same', async () => {
  const d = await openHwp(hwpx()), l = d.sections[0].list, real = d.write, words = texts(d);
  l.paras = l.paras.map((p, k) => (k === 1 ? edit(p, 0, 0, '새 ') : p));
  d.write = async (...a) => { const out = await real(...a), bad = out.slice(); bad[0] ^= 0xff; return bad; };
  await assert.rejects(d.save(), /열 수 없는|확인하지/);
  assert.ok((await d.save({ verify: false })).length > 0, 'kept without reading back');
  d.write = real; const quick = texts(await openHwp(await d.save({ verify: false })));
  assert.equal(quick[1], '새 ' + words[1]); assert.deepEqual(texts(await openHwp(await d.save())), quick);
});
async function conflictRoom({ allow = true, files = [] } = {}) {
  const told = [], asks = [], uploaded = []; let r, n = 0;
  r = await room(hwpx(), {
    confirmBox: async (title, text, ok) => { asks.push([title, text, ok]); return allow; },
    wipCarry: () => {}, renderBg: () => {}, history: { replaceState() {} }, takeIndex: async (i) => { r.S.index = i; },
    pdfkit: { sha256id: async (b) => 'id' + (++n) + crc32(new Uint8Array(b)), gzipJSON: async () => new Blob([]) },
    api: {
      uploadFile: async (id, blob) => { uploaded.push([id, new Uint8Array(await blob.arrayBuffer())]); }, putMeta: async () => {},
      opsTogether: async (o) => {
        told.push(o); const next = { files: (r.S.index.files || []).map((x) => ({ ...x })) };
        for (const x of o) {
          if (x.op === 'addFile') { const rec = { ...x.file, added: 100 + next.files.length }; next.files.push(rec); r.files.set(rec.id, rec); }
          if (x.op === 'trashFile') { const f = next.files.find((y) => y.id === x.id); if (f) f.trashed = 100; }
        }
        return { results: o.map(() => ({ ok: true })), index: next };
      },
    },
  });
  r.S.index.files = files.map((x) => ({ ...x }));
  return { r, mod: r.mod, told, asks, uploaded };
}
test('another device saved the file: 저장 asks, and this device’s words go beside it as a 충돌 사본; the file there is left as it is', async () => {
  const initial = [{ id: 'f', name: '가상.hwpx', folder: null, added: 10, trashed: 20 }, { id: 'g', name: '가상.hwpx', folder: null, added: 20 }];
  const { r, told, asks, uploaded } = await conflictRoom({ files: initial }), v = await r.open(); r.write(v, '고친 내용');
  await v.save();
  assert.equal(asks.length, 1); assert.match(asks[0][0], /다른 기기에서 이 문서를 저장했습니다/); assert.match(asks[0][1], /충돌 사본/); assert.equal(asks[0][2], '충돌 사본으로 저장');
  assert.deepEqual(told.map((o) => o.map((x) => x.op)), [['addFile', 'updateFile']]);
  assert.deepEqual([told[0][0].file.name, told[0][0].file.orig, told[0][0].file.folder], ['가상 (충돌 사본).hwpx', '가상 (충돌 사본).hwpx', null]);
  assert.deepEqual([v.file.name, v.file.id !== 'f', v.saved, r.said.at(-1)], ['가상 (충돌 사본).hwpx', true, true, '충돌 사본으로 저장했습니다. 다른 기기에서 저장한 파일은 그대로 있습니다.']);
  assert.deepEqual(r.S.index.files.map((x) => [x.id === 'g' || x.id === 'f' ? x.id : 'copy', !!x.trashed]).sort(), [['copy', false], ['f', true], ['g', false]]);
  assert.equal(uploaded.length, 1);
});
test('a 충돌 사본 asked and cancelled: nothing is sent, and the document stays unsaved', async () => {
  const initial = [{ id: 'f', name: '가상.hwpx', folder: null, added: 10, trashed: 20 }, { id: 'g', name: '가상.hwpx', folder: null, added: 20 }];
  const { r, told, asks, uploaded } = await conflictRoom({ files: initial, allow: false }), v = await r.open(); r.write(v, '고친 내용');
  await v.save();
  assert.equal(asks.length, 1); assert.deepEqual([told.length, uploaded.length, v.saved, v.file.id, r.said], [0, 0, false, 'f', []]);
});
test('a 충돌 사본 name keeps the extension, numbers a name already taken, and does not double the suffix', async () => {
  const { r, mod } = await conflictRoom();
  assert.equal(mod.conflictName('가상.hwpx'), '가상 (충돌 사본).hwpx');
  assert.equal(mod.conflictName('가상.hwp', ['가상 (충돌 사본).hwp']), '가상 (충돌 사본) 2.hwp');
  assert.equal(mod.conflictName('가상 (충돌 사본).hwpx'), '가상 (충돌 사본).hwpx');
  assert.equal(mod.conflictName('메모 없는 문서'), '메모 없는 문서 (충돌 사본)');
  assert.ok(r);
});
test('autosave is lighter: no reading back, and a large document is kept less often; a real 저장 reads it back', async () => {
  const big = packed(hwpxParts(M.textDoc('큰 문서', Array.from({ length: 1000 }, (_, i) => ({ kind: 'body', parts: [`${i + 1}번째 문단입니다.`] }))))), r = await room(big), v = await r.open();
  const paras = v.doc.sections.reduce((n, s) => n + s.list.paras.length, 0), scale = r.mod.keepScale(paras, v.was.byteLength);
  assert.ok(paras >= 1000 && scale >= 2, `${paras} ${scale}`); r.write(v, 'ㄱ'); assert.equal(r.clock.wait, 2500 * scale);
  const calls = [], save = v.doc.save; v.doc.save = async (o) => { calls.push(o); return save.call(v.doc, o); };
  r.write(v, 'ㄴ'); await v.keep(); assert.deepEqual(calls, [{ verify: false }]);
  await v.bytes(); assert.equal(calls.length, 2); assert.equal(calls[1], undefined);
  assert.deepEqual([[0, 0], [500, 0], [1000, 0], [0, 1024 * 1024], [0, 2 * 1024 * 1024], [100000, 0]].map(([a, b]) => r.mod.keepScale(a, b)), [1, 1, 2, 1, 2, 8]);
});
test('the status line shows 글자 수(공백 포함), 쪽, and 선택 N자, counted a moment after typing', async () => {
  const h = await opened(hwpx, (p) => p), n = (x) => x.toLocaleString('ko-KR');
  h.v.countEl = { textContent: '' }; h.v.leaves = () => 3; h.v.showCount();
  const chars = h.d.text().reduce((s, t) => s + t.replace(/[\u200b\ufeff]/g, '').length, 0);
  assert.equal(h.v.countEl.textContent, `3쪽 · ${n(chars)}자`); assert.ok(chars > 0);
  const line = h.art.querySelector('.hw-p'), len = visible(h.l.paras[0]).length;
  h.sel.setBaseAndExtent(...h.v.point(line, 0), ...h.v.point(line, len)); h.v.selected(); h.v.showCount();
  assert.equal(h.v.selCount(), len); assert.equal(h.v.countEl.textContent, `3쪽 · ${n(chars)}자 · 선택 ${n(len)}자`);
  h.v.countEl.textContent = ''; h.v.charCount = () => 1234; h.v.leaves = () => 2; h.v.selCount = () => 0; h.v.countLater(); assert.equal(h.v.countEl.textContent, '');
  await new Promise((ok) => setTimeout(ok, 240)); assert.equal(h.v.countEl.textContent, '2쪽 · 1,234자');
});
test('a paste from another program says what it leaves behind: shapes, a table or a note; plain text and notes of our own are silent', async () => {
  const { mod } = await room(), say = '서식·표·각주 없이 글자만 붙였습니다.';
  for (const [html, text, out] of [
    ['<table><tr><td>칸</td></tr></table>', '칸', say], ['<p><span style="font-weight:700">굵게</span> 말</p>', '굵게 말', say], ['<sup>1</sup> 표시', '1 표시', say],
    ['<span>그냥 글</span>', '그냥 글', ''], ['', '그냥 글', ''], ['', '본문 문장[1]입니다.\n[1] 김가상, 앞의 글, 3면.', say], ['', '1) 첫째\n2) 둘째', ''],
  ]) assert.equal(mod.pasteLost(html, text), out, `${html} ${text}`);
  const r = await room(), v = await r.open(), taken = [];
  for (const k of ['relay', 'mind', 'grown']) v[k] = () => {}; await v.render(); v.setEditing(true); v.take = (t) => taken.push(t);
  const art = v.arts[0], paste = (html, text) => art.fire('paste', { preventDefault() {}, clipboardData: { getData: (k) => (k === 'text/html' ? html : text) } });
  paste('<table><tr><td>표</td></tr></table>', '표'); assert.deepEqual([taken.at(-1), r.said.at(-1)], ['표', say]);
  r.said.length = 0; paste('<span>평문</span>', '평문'); assert.deepEqual([taken.at(-1), r.said], ['평문', []]);
});

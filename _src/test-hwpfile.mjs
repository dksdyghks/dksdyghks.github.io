// 한글 files on the shelf (hwpfile.js): read, changed and written back, with what was not touched left as it was. Both kinds are
// made here: .hwpx by the app's own writer, .hwp as the smallest file of its records (no one's document is in the repository).
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { openHwp, edit, split, merge, walk, isHwp, counted, setChar, setPara, setBreak, insertNote, removeAt, insertTable, addRow, addCol, delRow, delCol, slice, paste, pages, cut, typed, visible, lookAt, notesOf, OBJ } from './site/shelf/hwpfile.js';
import * as FILE from './site/shelf/hwpfile.js';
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
const name = (s) => join([le(2, s.length), chars(s)]), INFO = () => join([rec(17, 0, le(4, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 0, 0, 0, 1, 1, 0, 0, 0)), ...Array.from({ length: 7 }, () => rec(19, 1, join([new Uint8Array([1]), name('바탕')]))), rec(20, 1, new Uint8Array(40)),
  ...[0, 1 << 18 | 15 << 26].map((bits) => { const d = new Uint8Array(74); d.set(le(4, 1000, bits), 42); d.set(le(4, 0xffffffff), 60); return rec(21, 1, d); }), rec(25, 1, join([le(4, 0, 0, 0, 0, 0, 0, 160), new Uint8Array(18), le(4, 0, 160)])), rec(26, 1, join([name('각주'), name('Footnote'), new Uint8Array(4), le(2, 0, 1)]))]);
function para(text, last, level = 0) { const u = chars(text + '\r'), n = u.length / 2; return join([rec(66, level, join([le(4, (n | (last ? 0x80000000 : 0)), 0), le(2, 0, 0, 1, 0, 0), le(4, 0), le(2, 0)])), rec(67, level + 1, u), rec(68, level + 1, le(4, 0, 0))]); }
function hwp(paras, flags = 0, tail = new Uint8Array(0)) {   // (tail: records that stand under the last paragraph)
  // a compound file: three streams, each of 4096 bytes or more (so no small-stream table)
  const pad = (b) => (b.length < 4096 ? join([b, new Uint8Array(4096 - b.length)]) : b), small = flags & 1, filler = rec(900, 0, Uint8Array.from({ length: 6000 }, (_, i) => (small ? (i * i * 31 + i * 7) >> 5 & 255 : 0))), pack = (b) => (small ? new Uint8Array(deflateRawSync(b)) : pad(b));
  const head = new Uint8Array(4096); head.set(new TextEncoder().encode('HWP Document File')); head.set(le(4, 0x05000300, flags), 32);
  const streams = [['FileHeader', head], ['DocInfo', pack(join([INFO(), filler]))], ['Section0', pack(join([...paras.map((t, i) => para(t, i === paras.length - 1)), tail, filler]))]];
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
test('저장 puts up what is on the screen, also when all was undone; what is written meanwhile is kept for the new file', async () => {
  const store = new Map(), up = [], told = [], S = { index: {} }, files = new Map([['old', { id: 'old', name: '가상.hwpx', folder: null, stars: [0] }]]), says = []; let meanwhile = null;
  const { HwpView } = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'app-paper-info.js'], { S, takeIndex: async (i) => { S.index = i; }, fileById: (id) => files.get(id), noNet: () => false, toast: (t) => says.push(t), renderBg: () => {}, wipCarry: () => {}, navigator: { userAgent: '' },
    document: { createElement: () => ({ getContext: () => ({}) }) }, history: { replaceState: () => {} }, pdfkit: { sha256id: async (b) => 'id' + crc32(new Uint8Array(b)), gzipJSON: async () => new Blob([]) },
    store: { get: async (k, id) => store.get(id), put: async (k, id, v) => { store.set(id, v); }, del: async (k, id) => { store.delete(id); } },
    api: { uploadFile: async (id, b) => { up.push([id, new Uint8Array(await b.arrayBuffer())]); files.set(id, { id, name: '가상.hwpx', folder: null }); if (meanwhile) meanwhile(); }, putMeta: async () => {}, opsTogether(o) { return this.ops(o); }, ops: async (o) => { told.push(o.map((x) => [x.op, x.id || x.file.id, ...(x.set?.stars ? ['stars'] : [])])); return { results: o.map(() => ({ ok: true })), index: {} }; } } });
  S.cached = new Set();
  const bytes = hwpx(), doc = await openHwp(bytes), l = doc.sections[0].list, v = Object.assign(Object.create(HwpView.prototype), { file: files.get('old'), doc, was: bytes, undo: [], redo: [], rev: 0, saved: true, touched: new Set(), paint: () => {}, flush: () => {} }), had = l.paras;
  const write = (t) => { l.paras = l.paras.map((p, k) => (k === 1 ? edit(p, 0, 0, t) : p)); v.saved = false; v.rev++; }, last = async () => texts(await openHwp(up.at(-1)[1]))[1];
  write('고침'); await v.save(); assert.ok(v.saved); assert.match(await last(), /^고침/); const now = v.file.id; assert.deepEqual(told, [[['addFile', now], ['updateFile', now], ['updateFile', now, 'stars'], ['trashFile', 'old']]], 'one word: never both of them on the shelf, nor neither');
  l.paras = had; v.saved = false; v.rev++; await v.save(); assert.equal(up.length, 2); assert.equal(await last(), had[1].c, 'undone, and saved so');
  write('하나'); meanwhile = () => { meanwhile = null; write('나중'); v.keeping = v.rev; }; await v.save(); assert.equal(v.saved, false); for (let k = 0; k < 100 && !store.has('hwp:draft:' + v.file.id); k++) await new Promise((r) => setTimeout(r, 20));
  const kept = store.get('hwp:draft:' + v.file.id); assert.ok(kept, 'by the new file'); assert.match(texts(await openHwp(kept.bytes))[1], /^나중하나/); assert.match(await last(), /^하나/);
});
test('a judgment in a 한글 file is named by its case as it is put in; saved again, it keeps the name it has', async () => {
  const lines = ['서울행정법원', '제3부', '판결', '사건 2031구합123 가상허가취소처분취소', '원고 갑', '피고 가온시장', '판결선고 2032. 2. 6.', '주문', '이 사건 소를 각하한다.', '이유'], cite = '서울행정법원 2032. 2. 6. 선고 2031구합123 판결', told = [];
  const bytes = packed(hwpxParts(M.textDoc('가상', lines.map((t) => ({ kind: 'body', parts: [t] }))))), S = { index: {}, prefs: {}, cached: new Set() };
  const { putHwp } = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'app-paper-info.js'], { S, document: { createElement: () => ({ getContext: () => ({}) }) }, takeIndex: async () => {}, wipCarry: () => {}, renderBg: () => {}, fileById: () => null, pdfkit: { sha256id: async () => 'id', gzipJSON: async () => new Blob([]) }, store: { get: async () => null, put: async () => {}, del: async () => {} },
    api: { uploadFile: async () => {}, putMeta: async () => {}, opsTogether: async (o) => { told.push(o); return { results: o.map(() => ({ ok: true })), index: {} }; } } });
  await putHwp(bytes, '처분 사건.hwpx', null, await openHwp(bytes)); await putHwp(bytes, '처분 사건.hwpx', null, await openHwp(bytes), null, { id: 'old' });
  assert.deepEqual(told.map(([add, set]) => [add.file.name, add.file.orig, set.set.name, set.set.title, set.set.paperLock]), [[cite + '.hwpx', '처분 사건.hwpx', cite + '.hwpx', cite + ' [가상허가취소처분취소]', true], ['처분 사건.hwpx', '처분 사건.hwpx', '처분 사건.hwpx', cite + ' [가상허가취소처분취소]', true]]);
});
test('저장 on a device with no room left: the file is on the shelf, so it is saved, and once', async () => {
  const files = new Map([['old', { id: 'old', name: '가상.hwpx', folder: null }]]), says = [], S = { index: {}, cached: new Set() }, full = async () => { throw new Error('full'); };
  const { HwpView } = await loadShelf(new URL('./site/shelf/', import.meta.url), ['app-hwp.js', 'app-paper-info.js'], { S, fileById: (id) => files.get(id), noNet: () => false, toast: (t) => says.push(t), renderBg: () => {}, wipCarry: () => {}, takeIndex: async (i) => { S.index = i; }, navigator: { userAgent: '' }, document: { createElement: () => ({ getContext: () => ({}) }) }, history: { replaceState: () => {} },
    pdfkit: { sha256id: async (b) => 'id' + crc32(new Uint8Array(b)), gzipJSON: async () => new Blob([]) }, store: { get: async () => null, put: full, del: full },
    api: { uploadFile: async () => {}, putMeta: async () => {}, opsTogether(o) { return this.ops(o); }, ops: async (o) => { for (const x of o) x.op === 'addFile' ? files.set(x.file.id, x.file) : x.op === 'trashFile' && files.delete(x.id); return { results: o.map(() => ({ ok: true })), index: {} }; } } });
  const bytes = hwpx(), doc = await openHwp(bytes), l = doc.sections[0].list, v = Object.assign(Object.create(HwpView.prototype), { file: files.get('old'), doc, was: bytes, undo: [], redo: [], rev: 0, saved: true, touched: new Set(), paint: () => {}, flush: () => {} });
  for (const t of ['하나', '둘', '셋']) {
    l.paras = l.paras.map((p, k) => (k === 1 ? edit(p, 0, 0, t) : p)); v.saved = false; v.rev++; await v.save();
    assert.match(says.pop(), /^저장했습니다/); assert.ok(v.saved); assert.deepEqual([...files.keys()], [v.file.id], 'one file, the one that is open'); assert.equal(S.cached.size, 0, 'not on this device');
  }
});
// the view on a small page (lib-small-page.mjs): the test sets the caret and puts letters where a browser would, and the shipped listeners do the rest
async function opened(make, build, iPad = false) {
  const page = smallPage(), { document, getSelection, el } = page, d = await openHwp(make()), s = d.sections[0], l = s.list, table = (t) => { const q = insertTable(d, s, l.paras[1], 1, 2), rows = q.at.find((a) => a?.table).table.rows; rows[0].forEach((c, k) => { c.list.paras = [edit(c.list.paras[0], 0, 0, t[k])]; }); return q; };
  l.paras = build(l.paras, table);
  const { HwpView } = await loadShelf(new URL('./site/shelf/', import.meta.url), 'app-hwp.js', { ...FILE, ...page, window: { CompressionStream: 1 }, navigator: {}, isIOS: () => iPad, S: {}, noNet: () => false, toast: () => {}, renderBg: () => {}, esc: (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]) });
  const host = el('div', 'hw-host'), v = Object.assign(Object.create(HwpView.prototype), { doc: d, file: { id: 'f' }, host, scroll: el('div', 'hw-scroll', '<style></style>'), arts: [], undo: [], redo: [], rev: 0, saved: true, touched: new Set(), pics: new Map(), urls: [], editing: true });
  for (const k of ['paint', 'relay', 'soon', 'mind', 'number', 'size', 'showState', 'keep', 'grown']) v[k] = () => {}; host.append(v.scroll); document.body.append(host); await v.render(); const art = v.arts[0], sel = getSelection();
  const put = (t) => { const n = sel.focusNode, o = sel.focusOffset; if (n.nodeType === 3) { n.data = n.data.slice(0, o) + t + n.data.slice(o); sel.collapse(n, o + t.length); return; } const x = document.createTextNode(t), at = n.childNodes[o] || null; n.insertBefore(x, at); if (at && at.tagName === 'BR') at.remove(); sel.collapse(x, t.length); };
  const fire = (k, e = {}) => { v.shift = false; return art.fire(k, { cancelable: true, getTargetRanges: () => [], preventDefault() { this.stopped = true; }, ...e }); };
  return { v, d, l, art, sel, fire, put, was: l.paras, go: (n, o) => { sel.collapse(n, o); v.selected(); }, shown: () => art._body.children.map((b) => [v.chars(b.querySelector('.hw-p')), b.querySelector('table') ? 'T' : ''].join('')), say: () => l.paras.map((p) => [visible(p).map((k) => p.c[k]).join(''), p.at.some((a) => a?.table) ? 'T' : ''].join('')),
    type: (t) => { if (!fire('beforeinput', { inputType: 'insertText', data: t }).stopped) { put(t); fire('input', { inputType: 'insertText' }); } } };
}
// a document opened as the app opens it, with a store as slow as the test wants and the window's own listeners
async function room(bytes = hwpx()) {
  const page = smallPage(), kv = new Map(), files = new Map(), shelf = { files: [] }, gone = [], said = [], out = [], ears = {}, clock = { now: 1000, wait: 0 }, slow = { go: null }, on = { addEventListener: (k, f) => { (ears[k] ||= new Set()).add(f); }, removeEventListener: (k, f) => { ears[k]?.delete(f); } }; Object.assign(page.document, on);
  const m = await loadShelf(new URL('./site/shelf/', import.meta.url), 'app-hwp.js', { ...FILE, ...page, REST: 864e6, I: {}, S: { index: shelf }, keyboardRoom: () => () => {}, fileById: (id) => files.get(id), noteGone: (...a) => gone.push(a), window: { CompressionStream: 1 }, navigator: { userAgent: '' }, noNet: () => !!clock.off, toast: (t, ms, act) => { said.push(t); clock.act = act; }, confirmBox: async () => true, getBytes: async () => new Blob([bytes]), saveFile: (b, name) => { out.push(name); return !clock.shares; },
    ...on, ResizeObserver: class { observe() {} disconnect() {} }, matchMedia: () => ({ matches: clock.mouse }), Date: { now: () => clock.now }, setTimeout: (f, ms) => { clock.wait = ms; }, clearTimeout: () => {},
    store: { get: async (k, id) => kv.get(id), put: async (k, id, v) => { await slow.go; kv.set(id, v); }, del: async (k, id) => { kv.delete(id); } } });
  const open = (at) => m.openHwpFile(page.el('div', 'hw-host'), shelf.files.find((x) => x.id === 'f') || { id: 'f', name: '가상.hwpx' }, at), write = (v, t) => { const l = v.doc.sections[0].list; l.paras = l.paras.map((p, k) => (k === 1 ? edit(p, 0, 0, t) : p)); v.dirty(); };
  return { open, write, clock, slow, kv, files, shelf, gone, said, out, page, tell: (k, e = {}) => { for (const f of ears[k] || []) f({ type: k, target: page.document.body, ...e }); }, leave: () => { let asked = false; for (const f of ears.beforeunload || []) f({ preventDefault() { asked = true; } }); return asked; }, says: (v) => texts(v.doc)[1] };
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

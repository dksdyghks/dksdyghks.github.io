// 한글 files on the shelf (hwpfile.js): read, changed and written back, with what was not touched left as it was. Both kinds are
// made here: .hwpx by the app's own writer, .hwp as the smallest file of its records (no one's document is in the repository).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openHwp, edit, split, merge, walk, isHwp, counted } from './site/shelf/hwpfile.js';
import * as M from './site/shelf/docmodel.js';
import { hwpxBytes } from './site/shelf/hwpxkit.js';

const join = (list) => { const out = new Uint8Array(list.reduce((n, x) => n + x.byteLength, 0)); let i = 0; for (const x of list) { out.set(new Uint8Array(x.buffer || x, x.byteOffset || 0, x.byteLength), i); i += x.byteLength; } return out; };
const le = (n, ...v) => { const b = new Uint8Array(n * v.length), d = new DataView(b.buffer); v.forEach((x, i) => (n === 4 ? d.setUint32(i * 4, x >>> 0, true) : d.setUint16(i * 2, x, true))); return b; };
const rec = (tag, level, data) => join([le(4, (tag | level << 10 | 0xfff << 20)), le(4, data.length), data]);
const chars = (s) => le(2, ...[...s].map((c) => c.charCodeAt(0)));
function para(text, last) { const u = chars(text + '\r'), n = u.length / 2; return join([rec(66, 0, join([le(4, (n | (last ? 0x80000000 : 0)), 0), le(2, 0, 0, 1, 0, 0), le(4, 0), le(2, 0)])), rec(67, 1, u), rec(68, 1, le(4, 0, 0))]); }
function hwp(paras, flags = 0) {   // a compound file: three streams, each of 4096 bytes or more (so no small-stream table)
  const pad = (b) => (b.length < 4096 ? join([b, new Uint8Array(4096 - b.length)]) : b), filler = rec(900, 0, new Uint8Array(4200));
  const head = new Uint8Array(4096); head.set(new TextEncoder().encode('HWP Document File')); head.set(le(4, 0x05000300, flags), 32);
  const streams = [['FileHeader', head], ['DocInfo', pad(join([rec(17, 0, new Uint8Array(72)), filler]))], ['Section0', pad(join([...paras.map((t, i) => para(t, i === paras.length - 1)), filler]))]];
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

// 메모의 한글 파일 (labnext.js memoFile): opened again by the app's own reader (hwpfile.js), every word is there, every source a
// real footnote at its passage. And 원고's place in the menus (app-draw.js noteDrafts): only where something is written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { loadPart, loadShelf } from './lib-module-harness.mjs';
import { openHwp, notesOf, OBJ } from './site/shelf/hwpfile.js';

const text = (p) => p.c.replaceAll(OBJ, '');
const paper = { file: 'p1', kind: 'PDF', cite: '홍길동, "가상의 선거제도 — ‘대표’와 “비례”", 『가상공법연구』 제51집 제3호, 가상공법학회, 2023', there: true };
const odd = '平等選擧 𠮷 & <b>"인용"</b> ]]> 2024‘가’\t탭';
// forty of every kind, with the footnote each should have ('': none)
function memos() {
  const list = [];
  for (let i = 0; i < 40; i++) {
    const n = i + 1, base = { apart: '', where: '', title: '자료 ' + n, issues: ['비례대표제'] }, long = '긴 문장입니다. '.repeat(600).trim();
    const row = (kind, cite) => ({ kind, cite });
    list.push([
      [{ ...paper, cite: `${paper.cite}, ${n + 50}면`, where: n + 50 + '면', quote: `대목 ${n} ${odd}`, body: `첫 줄 ${n}\n\n둘째 줄 ${odd}` }, `『가상공법연구』 제51집 제3호, 가상공법학회, 2023, ${n + 50}면.`],
      [{ ...paper, where: `PDF ${n}쪽`, quote: `두 줄\n대목 ${n}`, body: '' }, `2023, PDF ${n}쪽.`],
      [{ ...row('헌재결정', '헌재 2020. 5. 27. 2099헌마1, 판례집 32-1, 100'), quote: `판시 ${n} “안의 따옴표”`, body: long }, '헌재 2020. 5. 27. 2099헌마1, 판례집 32-1, 100.'],
      [{ kind: '메모', quote: '', body: `출처 없는 생각 ${n}\r\n이어서`, apart: '다른 글' }, ''],
      [{ ...row('법령', '헌법 제41조 제3항'), quote: '', body: `조문에 붙인 말 ${n}` }, '헌법 제41조 제3항.'],
    ].map(([c, note]) => [{ ...base, ...c }, note])[i % 5]);
  }
  return list;
}
const words = (c) => [c.quote && '“' + c.quote + '”', ...[c.body, c.apart].filter(Boolean).join('\n').split(/\r?\n/)].filter((x) => x && x.trim());

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const at = new URL(dir, import.meta.url);
  const made = async (groups, only, share) => {
    const files = [], said = [], sent = [], real = globalThis.URL;
    const { memoFile } = await loadPart(at, 'labnext.js', { URL: Object.assign(function (...x) { return new real(...x); }, { createObjectURL: (b) => { files.push(b); return ''; }, revokeObjectURL() {} }),
      document: { createElement: () => ({ click() { files.push(this.download); }, remove() {} }), body: { append() {} } }, setTimeout: () => 0,
      matchMedia: () => ({ matches: !!share }), navigator: { canShare: () => true, share: async ({ files: [f] }) => { sent.push(f); await share(); } } });
    assert.equal(await memoFile({ toast: (t) => said.push(t) }, groups, only), true);
    return { blob: files[0], name: files[1], said, sent };
  };
  const read = async (blob) => (await openHwp(new Uint8Array(await blob.arrayBuffer()))).sections[0].list;

  test(dir + ' forty mixed memos: every word in its order, every footnote at the end of its passage with its own source', async () => {
    const all = memos(), { blob, name, said } = await made([{ name: '비례대표제', cards: all.map(([c]) => c) }], '비례대표제');
    assert.deepEqual([name, said], ['비례대표제-메모.hwpx', ['한글 파일을 만들었습니다']]);
    const list = await read(blob), paras = list.paras.filter((p) => text(p));
    assert.deepEqual(paras.map(text), ['비례대표제', ...all.flatMap(([c]) => words(c))]);
    // (the paragraph its footnote stands in, and that it stands at its end)
    const want = all.flatMap(([c, note]) => (note ? [[c.quote ? words(c)[0] : words(c).at(-1), note]] : []));
    const got = list.paras.flatMap((p) => [...notesOf({ paras: [p] })].map((a) => [text(p), text(a.lists[0].paras[0]).trim(), p.at.indexOf(a) === p.c.length - 1]));
    assert.equal(got.length, 32); assert.equal(got.length, want.length);
    got.forEach(([where, note, last], i) => { assert.equal(where, want[i][0]); assert.ok(note.endsWith(want[i][1]), note); assert.ok(last); });
    assert.ok(!got.some(([, note]) => /앞의 글|위의 글/.test(note)), 'each in full: carried into another text it still says what it is');
  });

  test(dir + ' a law that is not in force says so in its footnote; what the app says of its own copy stays out', async () => {
    const { footnote } = await loadPart(at, 'refs.js');
    for (const [cite, note] of [['구 가상집회법 제3조 (1989. 3. 29. 전부개정 전 조문)'], ['구 가상법 제3조 (2001. 1. 1. 폐지된 법률의 조문)'], ['공직선거법 제250조 (시행 예정 조문 · 조문 시행일 2027. 1. 1.)'], ['공직선거법 제250조 (판본 시행일 2026. 1. 1.)', '공직선거법 제250조'],
      ['공직선거법 제250조 (현행 조회용 조문 · 판본 시행일 2026. 1. 1.)', '공직선거법 제250조'], ['구 공직선거법(2020. 1. 14. 법률 제16864호로 개정되기 전의 것) 제250조']]) assert.equal(footnote(cite, '법령'), (note || cite) + '.');
  });

  test(dir + ' a phone: the file goes to its own window; shut there, nothing more; not taken there, it is a download', async () => {
    const no = (name) => async () => { throw Object.assign(new Error(name), { name }); }, all = [{ name: '가', cards: [memos()[0][0]] }];
    const a = await made(all, '가', async () => {}); assert.deepEqual([a.sent[0].name, a.blob, a.said], ['가-메모.hwpx', undefined, []]); assert.ok((await read(a.sent[0])).paras.length > 2);
    const b = await made(all, '가', no('AbortError')); assert.deepEqual([b.blob, b.said], [undefined, []]);
    const c = await made(all, '가', no('NotAllowedError')); assert.deepEqual([c.name, c.said], ['가-메모.hwpx', ['한글 파일을 만들었습니다']]); assert.ok(c.blob.size > 1000);
  });

  test(dir + ' the parts are well-formed XML', { skip: spawnSync('python3', ['--version']).status !== 0 }, async () => {
    const { blob } = await made([{ name: '쟁점 & <하나>', cards: memos().map(([c]) => c) }], '');
    const py = 'import sys,io,zipfile\nfrom xml.dom import minidom\nz=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))\nassert z.testzip() is None\n[minidom.parseString(z.read(n)) for n in z.namelist() if n.endswith((".xml",".hpf",".rdf"))]\nprint(len(z.namelist()))';
    const r = spawnSync('python3', ['-c', py], { input: Buffer.from(await blob.arrayBuffer()) });
    assert.equal(r.status, 0, String(r.stderr)); assert.equal(String(r.stdout).trim(), '10');
  });

  test(dir + ' several sections stand under their names; a source kept with no words is its own line; the name of a file is safe', async () => {
    const law = { kind: '법령', cite: '헌법 제41조', title: '헌법 제41조', quote: '', body: '', apart: '' };
    const { blob, name } = await made([{ name: '가', cards: [law] }, { name: '나', cards: [{ kind: '메모', quote: '', body: '생각' }] }], '');
    assert.equal(name, '메모.hwpx'); assert.deepEqual((await read(blob)).paras.map(text), ['메모', '', '가', '헌법 제41조.', '', '나', '생각']);
    assert.equal((await made([{ name: 'a/b: "c"?', cards: [law] }], 'a/b: "c"?')).name, 'a_b_ _c__-메모.hwpx');
    const long = (await made([{ name: '긴 쟁점 '.repeat(16), cards: [law] }], '긴 쟁점 '.repeat(16))).name; assert.ok(long.endsWith('-메모.hwpx') && Buffer.byteLength(long) < 200);
  });

  test(dir + ' 원고 in the menus: none at first and none without a draft; there once one is known, at once the next time; gone with the last one, never from under an open pane', async () => {
    const kept = new Map(), localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }, desk = { pane: null };
    let written = false;
    const start = async () => {
      const navs = [0, 1].map(() => ({ b: null, querySelector() { return this.b; }, insertAdjacentHTML(w, h) { assert.match(h, /data-writing/); this.b = { remove: () => { this.b = null; } }; } }));
      const m = await loadShelf(at, ['app-draw.js'], { ROOM: '1502', S: { view: {}, reader: true }, I: {}, $: () => ({}), localStorage, store: {}, requestAnimationFrame: () => 1, './drafts.js': { desk, written: async () => written },
        document: { addEventListener() {}, createElement: () => ({}), querySelectorAll: () => navs } }, { expose: ['placeWriting'] });
      return { ...m, seen: () => { m.placeWriting(); return navs.map((n) => !!n.b).join(); } };
    };
    let m = await start(); assert.equal(m.seen(), 'false,false'); await m.noteDrafts(); assert.deepEqual([m.seen(), m.hasDrafts(), kept.size], ['false,false', false, 0]);
    written = true; await m.noteDrafts(); assert.deepEqual([m.seen(), m.hasDrafts()], ['true,true', true]);
    m = await start(); assert.equal(m.seen(), 'true,true');
    written = false; desk.pane = {}; await m.noteDrafts(); assert.equal(m.hasDrafts(), true);
    desk.pane = null; await m.noteDrafts(); assert.deepEqual([m.seen(), kept.size], ['false,false', 0]);
  });
}

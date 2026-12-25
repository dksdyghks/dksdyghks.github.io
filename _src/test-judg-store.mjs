// 판결문 of our own on a device (judg-store.js) against the room's own server code: put in on one, found and read on another by its
// number, its name, its words and its article; never by a wrong court or day; and nothing of it where it has no business.
// Courts, days, numbers and texts are invented; nothing is asked of any server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { loadPart } from './lib-module-harness.mjs';
import { MockR2 } from './site/shelf-server/mock.mjs';
import worker from './site/shelf-server/worker.js';

const PIN = '739164', wait = (ms) => new Promise((r) => setTimeout(r, ms)), sha = (s) => createHash('sha256').update(s).digest('hex');
const until = async (f) => { for (let i = 0; i < 400; i++) { if (await f()) return; await wait(5); } assert.fail('never: ' + f); };
// the courts' index, small: [court, 전원합의체, day, number, 사건명, 판시사항], in the index's order (대법원, 고등법원, the rest; newest first)
const COURTS = ['대법원', '가상고등법원', '가상지방법원'];
const LINES = [['대법원', 1, '20290101', '2028두1', '가상처분취소', '가상허가의 취소'], ['대법원', 0, '20300301', '2029두2', '가상처분취소', '가상허가의 취소'], ['대법원', 0, '20100301', '2009두3', '가상처분취소', '가상허가의 취소'],
  ['가상고등법원', 0, '20300201', '2029누4', '가상처분취소', '가상허가의 취소'], ['가상지방법원', 0, '20300101', '2029구합5', '가상처분취소', '가상허가의 취소'], ['가상지방법원', 0, '20090101', '2008구합6', '가상처분취소', '가상허가의 취소']];
function index() {
  const held = new Map();
  LINES.forEach((l, i) => [l[4], l[5]].forEach((t, f) => { const w = t.replace(/\s/g, ''); for (let k = 0; k + 1 < w.length; k++) { const p = w.slice(k, k + 2), e = held.get(p) || held.set(p, [[], [], []]).get(p); if (!e.some((x) => x.includes(i))) e[f].push(i); } }));
  const all = [...held], buf = new ArrayBuffer(2 + all.length * 28 + all.reduce((n, [, l]) => n + l.flat().length, 0)), dv = new DataView(buf);
  let off = 2 + all.length * 28; dv.setUint16(0, all.length, true);
  all.forEach(([p, lists], i) => { const o = 2 + i * 28; dv.setUint16(o, p.charCodeAt(0), true); dv.setUint16(o + 2, p.charCodeAt(1), true); lists.forEach((l, f) => { dv.setUint32(o + 4 + f * 8, l.length, true); dv.setUint32(o + 8 + f * 8, l.length, true); l.forEach((x, k) => dv.setUint8(off++, x - (l[k - 1] || 0))); }); });
  return { 'v.json': { v: 't', fmt: 2, n: LINES.length, shards: 1, block: 128, arts: 1, courts: COURTS, cats: ['일반행정'], lead: 10 }, 'late.json': { base: 't', have: [], docs: [], top: 1 }, 'changed.json': {}, 'p/0.bin': buf, 'a/0.json': {},
    'm/0.tsv': LINES.map(([c, eb, day, no, name]) => [no, COURTS.indexOf(c), day, name, 0, '', eb || '', 0].join('\t')).join('\n') };
}
// 법제처's: the same number at two courts, and one of ours that it has published since
const MIRROR = { '2030누7': '일반행정|가상고등법원_20310110_2030누7', '2030구합9': '일반행정|가상지방법원_20310111_2030구합9' };
const mirrored = (no, court, day) => `---\n사건번호: ${no}\n사건명: 다른 가상 사건\n법원명: ${court}\n선고일자: '${day}'\n---\n\n## 판시사항\n다른 판시\n\n## 판례내용\n다른 이유\n`;

const made = ({ court = '대법원', day = '2031-06-25', no = '2030두101', nos = [no], name = '가상시설설치허가취소처분취소', enbanc = false, laws = '가상진흥법 제12조', reason = '【주문】\n상고를 기각한다.\n\n【이유】\n별빛 관측소의 소음 기준을 넘었다고 볼 수 없다.', points = '' } = {}) => ({
  row: { court, day, no, nos, name, kind: '판결', enbanc },
  d: { no, court: true, name, date: day.split('-').map(Number).join('. ') + '.', courtName: court, kind: (enbanc ? '전원합의체 ' : '') + '판결', points, summary: '', laws, cites: '', reason, url: '', src: 'own' },
  file: new Blob(['%PDF-1.7 ' + no], { type: 'application/pdf' }),
});

for (const [dir, room] of [['site/shelf', ''], ['../1502', ''], ['../0608', '/r/0608']]) {
  const at = new URL(dir, import.meta.url), { gzipJSON, sha256id } = await import(new URL(at.href + '/pdfkit.js')), terms = await import(new URL(at.href + '/terms.js'));
  async function world(t, base = room) {
    const tmp = mkdtempSync(join(tmpdir(), 'judg-store-')), w = { asked: [], files: index() };
    t.after(() => rmSync(tmp, { recursive: true, force: true }));
    const env = { BUCKET: new MockR2(tmp), ALLOWED_ORIGINS: 'http://localhost', PEPPER: 'p', PIN_HASH: sha('p:' + PIN) }, pend = [];
    w.env = env;
    const serve = async (url, { method = 'GET', body, headers = {} } = {}) => {
      const sent = body instanceof Blob ? await body.arrayBuffer() : body;
      const res = await worker.fetch(new Request(url, { method, body: sent, headers: { origin: 'http://localhost', ...(sent ? { 'content-length': String(sent.byteLength ?? Buffer.byteLength(sent)) } : {}), ...headers } }), env, { waitUntil: (p) => pend.push(p) });
      await Promise.allSettled(pend.splice(0));
      return res;
    };
    const ask = async (path, body, key) => (await serve('http://localhost' + path, { method: 'POST', body: JSON.stringify(body), headers: key ? { authorization: 'Bearer ' + key } : {} })).json();
    if (base) {   // (the room as the owner opens it: invited, its PIN set)
      const { key } = await ask('/api/lab/open', { pin: PIN }), id = base.slice(3), guest = !/^\d/.test(id), x = await ask('/api/lab/rooms' + (guest ? '' : `/${id}/invite`), { no: '0305' }, key);
      base = '/r/' + x.id;
      await ask(base + '/api/setup', { pin: '482957', device: '기기', code: x.link.split('#i=')[1] });
    }
    w.device = async ({ kv = new Map(), start = true, imports = {} } = {}) => {
      const token = kv.get('token') || (await ask(base + '/api/login', { pin: base ? '482957' : PIN, device: '기기' })).token, d = { kv, line: true, seen: null };
      kv.set('token', token);
      const copy = (v) => structuredClone(v), begin = (p) => [...kv.keys()].filter((k) => k.startsWith(p));
      const store = { get: async (s, k) => copy(kv.get(k)), put: async (s, k, v) => { kv.set(k, copy(v)); }, del: async (s, k) => { kv.delete(k); }, delAll: async (s, l) => l.forEach((k) => kv.delete(k)), keys: async () => [...kv.keys()],
        entries: async (s, p) => begin(p).map((k) => [k, copy(kv.get(k))]) };
      const fetch = async (u, o = {}) => {
        const url = decodeURIComponent(String(u)), part = /\/precq\/([^?]+)/.exec(url), give = (x) => (x === undefined ? new Response('', { status: 404 }) : new Response(typeof x === 'string' || x instanceof ArrayBuffer ? x : JSON.stringify(x)));
        if (!d.line) throw new TypeError('Failed to fetch');
        if (part) { if (d.shut?.(part[1])) throw new TypeError('Failed to fetch'); return give(w.files[part[1]]); }
        if (/\/prec\/\d+\.json/.test(url)) return give(MIRROR);
        const md = /precedent-kr\/main\/.*\/(.+?)_(\d{4})(\d\d)(\d\d)_(.+)\.md/.exec(url);
        if (md) return give(mirrored(md[5], md[1], `${md[2]}-${md[3]}-${md[4]}`));
        if (!url.startsWith('http://localhost')) throw new TypeError('Failed to fetch');
        w.asked.push([(o.method || 'GET'), url.replace('http://localhost' + base + '/api', '')]);
        await d.before?.(url);
        return serve(String(u), o);
      };
      class XMLHttpRequest {
        constructor() { this.upload = {}; this.headers = {}; }
        open(m, u) { Object.assign(this, { m, u }); }
        setRequestHeader(k, v) { this.headers[k] = v; }
        send(body) { fetch(this.u, { method: this.m, body, headers: this.headers }).then(async (r) => { this.status = r.status; this.responseText = await r.text(); this.onload(); }, () => this.onerror()).then(() => this.onloadend()); }
      }
      globalThis.SHELF_CONFIG = { api: 'http://localhost' + base };
      const nav = { get onLine() { return d.line; }, locks: { request: (n, f) => { const p = (kv.lock || Promise.resolve()).then(f); Object.defineProperty(kv, 'lock', { value: p.catch(() => {}), configurable: true, writable: true }); return p; } } };
      const document = { hidden: false, addEventListener: (type, f) => { if (type === 'visibilitychange') d.back = f; } };
      const m = await loadPart(at, ['judg-store.js', 'precq.js', 'laws.js', 'api.js'], { store, terms, fetch, XMLHttpRequest, navigator: nav, document, window: { requestIdleCallback: true }, requestIdleCallback: (f) => setTimeout(f, 1), gzipJSON, sha256id,
        articlesOf: async (text) => [...text.matchAll(/([가-힣]+법)\s*제(\d+)조/g)].map((x) => `${x[1]}|${x[2]}`) }, { importsFor: { 'precq.js': imports } });
      delete globalThis.SHELF_CONFIG;
      await m.loadToken();
      if (start) { m.start(); await m.sync(); }
      const words = () => [...kv.keys()].filter((k) => k.startsWith('judg:w:')).length;
      return Object.assign(d, { m, words, has: (n) => until(() => words() === n), nos: async (q, only) => (await m.search(q, 1, 20, null, only)).rows.filter((r) => !r.near).map((r) => r.no) });
    };
    return w;
  }

  test(dir + ' put in on one device, found and read on another, without a line once it is here', async (t) => {
    const w = await world(t), a = await w.device(), x = await a.m.put(made({ nos: ['2030두101', '2030두102'], enbanc: true }));
    assert.deepEqual([x.court, x.day, x.no, x.also, x.eb, x.refs, x.pdf > 0], ['대법원', '20310625', '2030두101', ['2030두102'], 1, ['가상진흥법|12'], true]);
    assert.deepEqual(await a.nos('관측소의 소음'), ['2030두101']);   // (at once, where it was put in)
    const b = await w.device();
    await b.has(1); await b.m.search('가상허가'); b.line = false;
    for (const ref of ['대법원 2030두101', '대법원 2031. 6. 25. 선고 2030두101 판결', '대법원 2031. 6. 25. 선고 2030두102 전원합의체 판결']) {
      const d = await b.m.courtCase(ref);
      assert.deepEqual([d.name, d.date, d.courtName, d.kind, d.enbanc, d.src, d.own, d.pdf], ['가상시설설치허가취소처분취소', '2031. 6. 25.', '대법원', '판결', true, 'own', x.id, x.pdf], ref);
      assert.match(d.reason, /별빛 관측소/);
    }
    b.line = true;
    for (const [q, place] of [['가상시설설치허가', 'name'], ['소음 기준을 넘었다', 'text'], ['관측소 소음', 'text'], ['별빛', 'text']]) {
      const [r] = (await b.m.search(q)).rows;
      assert.deepEqual([r.no, r.at, r.own, r.nos, r.court, r.date, r.enbanc, r.word], ['2030두101', place, x.id, '2030두101 등', '대법원', '2031. 6. 25.', true, undefined], q);
    }
    assert.deepEqual((await b.m.citing('가상진흥법', 12, 0)).rows.map((r) => r.no), ['2030두101']);
    assert.deepEqual(await b.nos('별빛 천문대'), []);
    const pdf = await b.m.pdf(x.id);
    assert.deepEqual([pdf.name, pdf.type, await pdf.text()], ['대법원 2030두101.pdf', 'application/pdf', '%PDF-1.7 2030두101']);
    assert.equal((await a.m.put({ ...made({ no: '2030두103', reason: '한글 문서' }), file: new Blob(['PK hwpx']) })).pdf, 0);   // (of a 한글 file the text alone)
  });

  test(dir + ' a court or a day that is not its own opens nothing; a number alone only what it can mean', async (t) => {
    const w = await world(t), a = await w.device(), text = async (ref) => { const d = await a.m.courtCase(ref); return d && [d.courtName, d.src]; };
    await a.m.put(made({ court: '가상지방법원', no: '2030누7' })); await a.m.put(made({ court: '가상지방법원', no: '2030구합8' })); await a.m.put(made({ court: '가상지방법원', day: '2031-01-11', no: '2030구합9' }));
    for (const ref of ['대법원 2030구합8', '가상지방법원 2031. 6. 26. 선고 2030구합8 판결', '가상고등법원 2031. 6. 25. 선고 2030구합8 판결', '가상지방법원 2030구합88', '2030누7']) assert.equal(await text(ref), null, ref);
    assert.deepEqual(await text('2030구합8'), ['가상지방법원', 'own']);
    assert.deepEqual(await text('가상지방법원 2030누7'), ['가상지방법원', 'own']);
    assert.deepEqual(await text('가상고등법원 2030누7'), ['가상고등법원', 'legalize-kr']);
    assert.deepEqual(await text('2030구합9'), ['가상지방법원', 'legalize-kr']);   // (published since: one, not two)
    assert.ok(![...a.kv.keys()].some((k) => /^court:2030(?:구합8|누7)$/.test(k)), 'what one of ours has part in is not kept as 법제처\'s');
    await a.m.remove((await a.m.courtCase('가상지방법원 2030구합8')).own);
    assert.equal(await text('2030구합8'), null);
  });

  test(dir + ' without a line a number alone opens the one of ours that has it, where two have it none; and whether one is ours', async (t) => {
    const w = await world(t), a = await w.device();
    for (const x of [{ no: '2030두101' }, { no: '2030누7' }, { no: '2030누7', court: '가상지방법원' }]) await a.m.put(made(x));
    a.line = false;
    assert.deepEqual((await a.m.courtCase('2030두101')).courtName, '대법원');
    for (const ref of ['2030누7', '2030두999', '대법원 2031. 6. 26. 선고 2030두101 판결']) await assert.rejects(a.m.courtCase(ref), { code: 'offline' }, ref);
    const mine = (court, no, date) => a.m.isOwn({ court, no, date });
    assert.deepEqual(await Promise.all([mine('대법원', '2030두101', '2031-06-25'), mine('대법원', '2030두101'), mine('대법원', '2030두101', '2031-06-26'), mine('가상고등법원', '2030두101')]), [true, true, false, false]);
  });

  test(dir + ' one not told apart from others of its number: all it may be are named, and a wrong day opens none', async (t) => {
    const w = await world(t), a = await w.device(), near = async (ref) => (await a.m.courtNear(ref)).map((g) => [g.say, !!g.own, ...g.list.map((x) => `${x.court} ${x.date} ${x.no}`)]);
    await a.m.put(made({ court: '가상지방법원', no: '2030누7' })); await a.m.put(made({ no: '2030두101' }));
    const both = ['같은 번호의 판결이 여럿입니다.', true, '가상고등법원 2031. 1. 10. 2030누7', '가상지방법원 2031. 6. 25. 2030누7'];
    assert.equal(await a.m.courtCase('2030누7'), null); assert.deepEqual(await near('2030누7'), [both]);
    for (const row of both.slice(2)) assert.ok(await a.m.courtCase(row), row);   // (each of them opens)
    assert.deepEqual(await near('대법원 2031. 6. 26. 선고 2030두101 판결'), [['이 번호의 판결은 선고일이 다릅니다.', true, '대법원 2031. 6. 25. 2030두101']]);
    assert.deepEqual(await near('대법원 2030누7'), [['같은 번호의 다른 법원 판결이 있습니다.', false, ...both.slice(2)]]);
    assert.deepEqual(await near('대법원 2030두999'), []);
    assert.deepEqual(await a.m.courtHeld({ no: '2030누7', court: '가상지방법원', date: '' }), { no: '2030누7', court: '가상지방법원', date: '2031-06-25' });   // (in another's 1심 › 2심 › 3심 it is pressed)
  });

  test(dir + ' among the others: 대법원 first, then as the courts go; narrowed by court and years, newest first', async (t) => {
    const w = await world(t), a = await w.device(), y = new Date().getFullYear();
    await a.m.put(made({ day: '1999-05-05', no: '98두11', name: '가상처분취소' })); await a.m.put(made({ court: '가상고등법원', day: `${y}-01-02`, no: '2025누12', name: '가상처분취소' })); await a.m.put(made({ court: '가상지방법원', day: '2001-02-03', no: '2000구13', name: '가상처분취소' }));
    await a.m.search('가상처분취소');
    assert.deepEqual(await a.nos('가상처분취소'), ['2028두1', '98두11', '2029두2', '2009두3', '2025누12', '2029누4', '2000구13', '2029구합5', '2008구합6']);
    assert.deepEqual(await a.nos('가상처분취소', { court: '대법원' }), ['2028두1', '98두11', '2029두2', '2009두3']);
    assert.deepEqual(await a.nos('가상처분취소', { court: '하급심' }), ['2025누12', '2029누4', '2000구13', '2029구합5', '2008구합6']);
    assert.deepEqual(await a.nos('가상처분취소', { newest: true }), ['2029두2', '2029누4', '2029구합5', '2028두1', '2025누12', '2009두3', '2008구합6', '2000구13', '98두11']);
    assert.deepEqual(await a.nos('가상처분취소', { years: 3 }), ['2028두1', '2029두2', '2025누12', '2029누4', '2029구합5']);
    assert.deepEqual(await a.nos('가상허가의 취소'), LINES.map((l) => l[3]));
  });

  test(dir + ' one more word that its text alone says does not lose it: it stays among the like ones', async (t) => {
    const w = await world(t), a = await w.device();
    await a.m.put(made({ name: '별빛처분취소', reason: '【주문】\n기각한다.\n\n【이유】\n가상허가의 취소에서 관측소의 소음을 본다.' }));
    assert.deepEqual((await a.m.search('가상허가 관측소 별똥')).rows.map((x) => [x.no, x.near, x.at]), [['2030두101', true, 'text']]);
  });

  test(dir + ' the index out of reach: ours are found by their words and it says the rest was not looked at; none of ours, why', async (t) => {
    const w = await world(t), a = await w.device(); await a.m.put(made());
    a.shut = (f) => f !== 'v.json';
    const r = await a.m.search('별빛 관측소');
    assert.deepEqual([r.rows.map((x) => x.no), r.miss], [['2030두101'], 'part']);
    await assert.rejects(a.m.search('없는 낱말'));
    a.shut = null;
    const all = await a.m.search('별빛 관측소');   // (what came short is not kept as the answer)
    assert.deepEqual([all.rows.map((x) => x.no), all.miss], [['2030두101'], undefined]);
  });

  test(dir + ' on an article wholly revised since: ours by its own day, the others as they were', async (t) => {
    const w = await world(t), whole = { days: ['2021-01-12'], ends: ['2022-01-13'], by: ['2022-01-13'] };
    w.files['a/0.json'] = { '가상진흥법|12': [0, 1, 2, 3, 4, 5] };
    const all = async (own) => {
      const a = await w.device({ imports: { wholeOf: async () => whole, wasArticles: () => [], oldArticlesOf: () => [], oldLaw: () => null, courtCase: async () => null } });
      if (own) for (const [no, day] of [['98두11', '1999-05-05'], ['2030두12', '2024-06-25']]) await a.m.put(made({ no, day }));
      const r = await a.m.citingAll('가상진흥법', 12, 0);
      return [r.total, r.now, r.rows.map((x) => [x.no, !!x.was])];
    };
    assert.deepEqual(await all(false), [6, 4, [['2028두1', false], ['2029두2', false], ['2029누4', false], ['2029구합5', false], ['2009두3', true], ['2008구합6', true]]]);
    assert.deepEqual(await all(true), [8, 5, [['2028두1', false], ['2030두12', false], ['2029두2', false], ['2029누4', false], ['2029구합5', false], ['98두11', true], ['2009두3', true], ['2008구합6', true]]]);
  });

  test(dir + ' the texts come a few at a time and go on from where the line was lost; one put again is brought anew', async (t) => {
    const w = await world(t), a = await w.device();
    for (let i = 1; i <= 45; i++) { const { id, row, z } = await a.m.packed(made({ no: '2030두' + i })); assert.match(id, /^[0-9a-f]{24}$/); await a.m.judgAdd(new Blob([JSON.stringify({ row, n: z.size }) + '\n', z])); }
    const b = await w.device({ start: false }), texts = () => w.asked.filter(([, u]) => u.startsWith('/judg/texts')).map(([, u]) => u.split(',').length);
    w.asked.length = 0; b.before = (u) => { if (u.includes('/judg/texts') && texts().length === 2) { b.line = false; throw new TypeError('Failed to fetch'); } };
    b.m.start(); await until(() => !b.line); await wait(20);
    assert.equal(b.words(), 20);
    b.before = null; b.line = true; w.asked.length = 0;
    const d = await b.m.courtCase('대법원 2030두44');   // (one pressed before its turn: at once)
    assert.equal(d.no, '2030두44'); assert.deepEqual(texts(), [1]);
    await b.m.sync(); await b.has(45);
    assert.deepEqual(texts(), [1, 20, 4]);
    w.asked.length = 0; await b.m.sync(); await wait(20);
    assert.deepEqual(w.asked.map(([, u]) => u.replace(/=.*/, '=')), ['/judg?tag=']);
    await a.m.put(made({ no: '2030두3', reason: '【주문】\n고친 글이다.' })); await a.m.remove((await a.m.courtCase('대법원 2030두4')).own);
    w.asked.length = 0; b.m.anew(); await b.has(44);
    assert.deepEqual(texts(), [1]);
    assert.match((await b.m.courtCase('대법원 2030두3')).reason, /고친 글/); assert.deepEqual(await b.nos('고친 글이다'), ['2030두3']);
    assert.equal(await b.m.courtCase('대법원 2030두4'), null);
    assert.equal([...b.kv.keys()].filter((k) => /^judg:[tw]:/.test(k)).length, 88);
  });

  test(dir + ' what is here is not kept waiting for a server that does not answer', async (t) => {
    const w = await world(t), a = await w.device(); await a.m.put(made());
    const b = await w.device({ kv: a.kv, start: false }); let answer; b.before = (u) => (/\/judg\?/.test(u) ? new Promise((r) => { answer = r; }) : null);
    b.m.start();
    const from = performance.now();
    assert.equal((await b.m.courtCase('대법원 2030두101')).src, 'own'); assert.deepEqual(await b.nos('별빛 관측소'), ['2030두101']);
    const ms = performance.now() - from; answer(); assert.ok(ms < 600, `${ms} ms`);
  });

  test(dir + ' two tabs of one device bring each text once', async (t) => {
    const w = await world(t), a = await w.device();
    for (let i = 1; i <= 25; i++) await a.m.put({ ...made({ no: '2030두' + i }), file: null });
    w.asked.length = 0;
    const kv = new Map(), one = await w.device({ kv }), two = await w.device({ kv });
    await one.has(25); await kv.lock;
    assert.equal(w.asked.filter(([, u]) => u.startsWith('/judg/texts')).length, 2);
    for (const x of [one, two]) assert.equal((await x.m.search('별빛 관측소')).exact, 25);
  });

  test(dir + ' a room of somebody else has none and keeps none; signing out leaves none; a full server says so', async (t) => {
    const other = await world(t, '/r/other'), guest = await other.device();
    assert.deepEqual([...guest.kv.keys()].filter((k) => k.startsWith('judg:')), []);
    assert.equal(await guest.m.courtCase('대법원 2030두101'), null);
    await assert.rejects(guest.m.put(made()), { status: 404 });
    // (a room the owner's no longer: what was here goes at the next look)
    guest.kv.set('judg:list', { tag: 'x', rows: [] }); guest.kv.set('judg:t:1:1', {});
    await guest.m.sync();
    assert.deepEqual([...guest.kv.keys()].filter((k) => k.startsWith('judg:')), []);
    const w = await world(t), a = await w.device();
    await a.m.put(made());
    const b = await w.device({ start: false });
    b.before = async (u) => { if (u.includes('/judg/texts')) { b.kv.clear(); await b.m.loadToken(); } };   // (signed out while the texts were on their way)
    b.m.start(); await b.m.sync(); await wait(30);
    assert.deepEqual([...b.kv.keys()].filter((k) => k.startsWith('judg:t') || k.startsWith('judg:w')), []);
    const c = await w.device({ start: false }), put = c.kv.set;   // (or while they were being kept)
    c.kv.set = function (k, v) { put.call(this, k, v); if (k.startsWith('judg:t')) { this.clear(); this.set = put; c.gone = c.m.loadToken(); } return this; };
    c.m.start(); await c.m.sync(); await wait(30); await c.gone;
    assert.deepEqual([...c.kv.keys()].filter((k) => k.startsWith('judg:t') || k.startsWith('judg:w')), []);
    const kept = /const KEPT_AT_SIGNOUT = (\/.*\/);/.exec(readFileSync(new URL(at.href + '/app.js'), 'utf8'))[1];
    for (const k of a.kv.keys()) if (k.startsWith('judg:')) assert.ok(!new RegExp(kept.slice(1, -1)).test(k), k);
    await w.env.BUCKET.put('lab/space.json', JSON.stringify({ of: { 1502: { own: 6 * 1024 ** 3, all: 6 * 1024 ** 3, at: Date.now() } } }));
    await assert.rejects(a.m.put(made({ no: '2030두999' })), { code: 'full' });
    assert.equal(await a.m.courtCase('대법원 2030두999'), null);
  });

  test(dir + ' only the library opened by a signed-in device starts it: no module the public search loads takes it in', async (t) => {
    const w = await world(t), a = await w.device();
    await a.m.put(made());
    w.asked.length = 0;
    const b = await w.device({ start: false });
    assert.equal(await b.m.courtCase('대법원 2030두101'), null); assert.deepEqual(await b.nos('별빛 관측소'), []); assert.deepEqual(w.asked, []);
    const by = readdirSync(at).filter((f) => /\.js$/.test(f)).filter((f) => /^import[^\n]*'\.\/judg-store\.js/m.test(readFileSync(new URL(at.href + '/' + f), 'utf8')));
    assert.deepEqual(by, ['app-judg.js']);
    const app = readFileSync(new URL(at.href + '/app.js'), 'utf8'), start = app.indexOf("import('./app-judg.js')");
    assert.ok(start > app.indexOf('async function openLibrary') && start < app.indexOf('function openHash') && app.indexOf("import('./app-judg.js')", start + 1) < 0);
    assert.deepEqual(readdirSync(at).filter((f) => /\.js$/.test(f)).filter((f) => /^import[^\n]*'\.\/app-judg\.js/m.test(readFileSync(new URL(at.href + '/' + f), 'utf8'))), []);
  });
}

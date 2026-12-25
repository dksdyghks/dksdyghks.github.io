// 판결문 of our own (/api/judg): who reaches them, what is kept, and what happens when something goes wrong halfway.
// The judgments, courts' days and numbers are invented; nothing leaves this machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { MockR2 } from './mock.mjs';
import worker from './worker.js';

const PIN = '739164', ROOM_PIN = '482957', GB = 1024 ** 3;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const idOf = (x) => sha([x.court, x.day, x.no].join('|')).slice(0, 24);
const ROW = { court: '대법원', day: '20310625', no: '2030두101', also: ['2030두102'], name: '가상처분취소', kind: '판결', eb: 1, refs: ['가상법|제1조|'] };
const A = idOf(ROW), PDF = '%PDF-1.7\n' + 'x'.repeat(500) + '\n%%EOF';

function world(t, more = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'test-judg-')), bucket = new MockR2(dir), pend = [], w = { bucket };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  w.env = { BUCKET: bucket, ALLOWED_ORIGINS: 'http://localhost', PEPPER: 'p', PIN_HASH: sha('p:' + PIN), ...more };
  const ctx = { waitUntil: (p) => pend.push(p) };
  w.raw = async (method, path, body, key, headers = {}) => {
    const sent = body === undefined || typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    const res = await worker.fetch(new Request('http://localhost' + path, { method, body: sent, headers: { origin: 'http://localhost', 'cf-connecting-ip': '10.0.0.1',
      ...(sent === undefined ? {} : { 'content-length': String(Buffer.byteLength(sent)) }), ...(key ? { authorization: 'Bearer ' + key } : {}), ...headers } }), w.env, ctx);
    const bytes = Buffer.from(await res.arrayBuffer());
    while (pend.length) await Promise.allSettled(pend.splice(0));
    let data = bytes; try { data = JSON.parse(bytes); } catch { /* a PDF, or texts */ }
    return { status: res.status, data, h: res.headers };
  };
  w.main = async () => (await w.raw('POST', '/api/login', { pin: PIN, device: '기기' })).data.token;
  // a room as the owner makes one, or an old one invited anew: its device
  w.room = async (no, old) => {
    const lab = (await w.raw('POST', '/api/lab/open', { pin: PIN })).data.key;
    const { id, link } = (await w.raw('POST', '/api/lab/rooms' + (old ? '/' + old + '/invite' : ''), { no }, lab)).data;
    return { id, key: (await w.raw('POST', '/r/' + id + '/api/setup', { pin: ROOM_PIN, device: '기기', code: link.split('#i=')[1] })).data.token };
  };
  w.keys = async (prefix) => (await bucket.list({ prefix, limit: 1e6 })).objects.map((o) => o.key);
  w.rows = async (key, pre = '') => (await w.raw('GET', pre + '/api/judg', undefined, key)).data;
  return w;
}
const post = (list) => Buffer.concat(list.flatMap(([row, text]) => { const z = gzipSync(JSON.stringify(text)); return [Buffer.from(JSON.stringify({ row, n: z.length }) + '\n'), z]; }));
const frames = (b) => { const out = {}; for (let at = 0; at < b.length;) { const end = b.indexOf(10, at), head = JSON.parse(b.subarray(at, end)); at = end + 1; if (!head.id) { out.none = head.none; continue; } out[head.id] = JSON.parse(gunzipSync(b.subarray(at, at + head.n))); at += head.n; } return out; };
const SERVICE = JSON.parse(readFileSync(new URL('../../rooms.json', import.meta.url), 'utf8')).rooms[0].judgments;
const word = (r) => [r.status, r.data.error];
const put = async (w, key, row = ROW, text = { reason: ['가상의 이유'] }, pre = '') => {
  assert.equal((await w.raw('PUT', pre + '/api/judg/f/' + idOf(row), PDF, key)).status, 200);
  return w.raw('POST', pre + '/api/judg', post([[row, text]]), key);
};

test('kept from one of the owner\'s rooms, read in another: row, text and PDF as they came', async (t) => {
  const w = world(t), main = await w.main(), r608 = await w.room('0608', '0608');
  assert.deepEqual(await w.rows(main), { tag: '0', v: 1, rows: [] });
  const kept = (await put(w, r608.key, ROW, { reason: ['가상의 이유'] }, '/r/0608')).data.rows;
  assert.equal(kept.length, 1);
  assert.deepEqual({ ...kept[0], at: 0, n: 0 }, { id: A, ...ROW, at: 0, n: 0, pdf: PDF.length });
  assert.deepEqual((await w.keys('judg/')).sort(), ['judg/f/' + A + '.pdf', 'judg/index.json', 'judg/t/' + A + '.json.gz']);
  assert.deepEqual(await w.keys('rooms/0608/judg'), []);
  const { tag, rows } = await w.rows(main);
  assert.deepEqual(rows, kept);
  assert.deepEqual((await w.raw('GET', '/api/judg?tag=' + tag, undefined, main)).data, { tag, same: true });
  const none = 'f'.repeat(24);
  assert.deepEqual(frames((await w.raw('GET', '/api/judg/texts?ids=' + A + ',' + none + ',../x', undefined, main)).data), { [A]: { reason: ['가상의 이유'] }, none: [none] });
  const pdf = await w.raw('GET', '/api/judg/f/' + A, undefined, main);
  assert.equal(String(pdf.data), PDF); assert.equal(pdf.h.get('content-type'), 'application/pdf'); assert.equal(pdf.h.get('cache-control'), 'no-store');
  const part = await w.raw('GET', '/api/judg/f/' + A, undefined, main, { range: 'bytes=0-7' });
  assert.deepEqual([part.status, String(part.data)], [206, '%PDF-1.7']);
  assert.equal((await w.raw('HEAD', '/api/judg/f/' + A, undefined, main)).h.get('content-length'), String(PDF.length));
});

test('nobody else reaches them: not signed in, a locked device, a share key, another\'s room, the room\'s own keys', async (t) => {
  const w = world(t), main = await w.main(), guest = await w.room('0305');
  await put(w, main);
  assert.match(guest.id, /^[a-z]{8}$/);
  const calls = [['GET', ''], ['GET', '/texts?ids=' + A], ['GET', '/f/' + A], ['HEAD', '/f/' + A], ['PUT', '/f/' + A, PDF], ['POST', '', post([[ROW, {}]])], ['DELETE', '/' + A]];
  const share = (await w.raw('POST', '/api/devices/sharekey', {}, main)).data.token, before = await w.keys('');
  const locked = await w.main();
  await w.raw('POST', '/api/lock', {}, locked);
  const rec = 'auth/devices/' + sha(locked);
  await w.bucket.put(rec, JSON.stringify({ ...await (await w.bucket.get(rec)).json(), unlocked: 1 }));
  for (const [m, path, body] of calls) {
    assert.equal((await w.raw(m, '/api/judg' + path, body)).status, 401, m + path);
    assert.equal((await w.raw(m, '/r/0608/api/judg' + path, body, main)).status, 401, m + path);
    assert.equal((await w.raw(m, '/api/judg' + path, body, share)).status, 403, m + path);
    assert.equal((await w.raw(m, '/api/judg' + path, body, locked)).status, 423, m + path);
    assert.equal((await w.raw(m, '/r/' + guest.id + '/api/judg' + path, body, guest.key)).status, 404, m + path);
    assert.equal((await w.raw(m, '/r/' + guest.id + '/api/judg' + path, body, main)).status, 401, m + path);
  }
  assert.deepEqual((await w.keys('')).filter((k) => /judg/.test(k)), before.filter((k) => /judg/.test(k)));
  assert.equal((await w.raw('GET', '/api/files/../judg/f/' + A, undefined, main)).status, 200);   // (the address as the browser makes it: the owner's own)
  assert.equal((await w.raw('GET', '/r/' + guest.id + '/api/files/..%2Fjudg%2Ff%2F' + A, undefined, guest.key)).status, 400);
});

test('a room of the owner\'s given up for another: the judgments go along only when the owner says that the room is his', async (t) => {
  for (const own of [undefined, false, 'true', 1, true]) {
    const w = world(t), main = await w.main(), old = await w.room('0224', '0224'), lab = (await w.raw('POST', '/api/lab/open', { pin: PIN })).data.key, his = own === true;
    await put(w, main);
    const { id, link } = (await w.raw('POST', '/api/lab/rooms/0224/user', { pin: PIN, no: '0412', own, empty: true }, lab)).data, pre = '/r/' + id, open = JSON.stringify([await w.raw('GET', '/api/lab'), await w.raw('GET', '/api/lab/no/0412'), await w.raw('GET', pre + '/api/room'), await w.raw('GET', pre + '/app.webmanifest')].map((r) => r.data));
    const first = (await w.raw('POST', pre + '/api/setup', { pin: ROOM_PIN, device: '기기', code: link.split('#i=')[1] })).data, next = first.token;
    assert.deepEqual(word(await w.raw('GET', '/r/0224/api/judg', undefined, old.key)), [401, 'given']);
    assert.deepEqual(word(await w.raw('GET', pre + '/api/judg', undefined, next)), his ? [200, undefined] : [404, 'not_found'], String(own));
    if (his) assert.equal((await w.rows(next, pre)).rows.length, 1);
    // told to a signed-in device, at its sign-in and whenever it asks, and to the owner's page; in no answer that anyone can have
    const told = { no: '0412', cap: 5 * GB, own: his, ...(his ? { judgments: SERVICE } : {}) }, about = ({ token: _t, device: _d, ...rest }) => rest;
    assert.deepEqual([first, (await w.raw('POST', pre + '/api/login', { pin: ROOM_PIN })).data, (await w.raw('GET', pre + '/api/me', undefined, next)).data].map(about), [told, told, told]);
    assert.equal((await w.raw('GET', '/api/lab/rooms', undefined, lab)).data.rooms.find((x) => x.id === id).own, his);
    assert.ok(!/own|judg/.test(open) && !open.includes(SERVICE.name), open);
    assert.deepEqual(word(await w.raw('GET', pre + '/api/judg')), [401, 'auth']); assert.deepEqual(word(await w.raw('GET', pre + '/api/me')), [401, 'auth']);
    // handed on: his no more
    if (!his) continue;
    const last = (await w.raw('POST', '/api/lab/rooms/' + id + '/user', { pin: PIN, empty: true }, lab)).data, key = (await w.raw('POST', '/r/' + last.id + '/api/setup', { pin: ROOM_PIN, code: last.link.split('#i=')[1] })).data;
    assert.deepEqual([key.own, key.judgments], [false, undefined]); assert.equal((await w.raw('GET', '/r/' + last.id + '/api/judg', undefined, key.token)).status, 404);
  }
  const w = world(t), main = await w.main(), r608 = await w.room('0608', '0608');
  assert.deepEqual([(await w.raw('GET', '/api/me', undefined, main)).data, (await w.raw('GET', '/r/0608/api/me', undefined, r608.key)).data].map((d) => [d.no, d.own, d.judgments]), [['1502', true, SERVICE], ['0608', true, SERVICE]]);
});

test('the same judgment twice is one, where it was, as it came last', async (t) => {
  const w = world(t), key = await w.main(), other = { ...ROW, no: '2030두201', also: [], eb: 0 };
  const first = (await put(w, key)).data.rows[0];
  await put(w, key, other);
  await put(w, key, { ...ROW, name: '가상처분무효' }, { reason: ['다시'] });
  const { rows } = await w.rows(key);
  assert.deepEqual(rows.map((x) => [x.no, x.name]).sort(), [['2030두101', '가상처분무효'], ['2030두201', '가상처분취소']]);
  assert.ok(rows.find((x) => x.id === A).at > first.at);
  assert.equal((await w.keys('judg/')).length, 5);
  const corrected = PDF.replace('xx', 'yy');   // (another PDF of the same length is not taken for the same)
  assert.equal((await w.raw('PUT', '/api/judg/f/' + A, corrected, key)).status, 200);
  assert.equal(String((await w.raw('GET', '/api/judg/f/' + A, undefined, key)).data), corrected);
  // two devices at once: neither row is lost
  const more = Array.from({ length: 4 }, (_, i) => ({ ...ROW, no: '2030두30' + i, also: [] }));
  await Promise.all(more.map((x) => put(w, key, x)));
  assert.equal((await w.rows(key)).rows.length, 6);
  assert.equal((await w.raw('DELETE', '/api/judg/' + A, undefined, key)).status, 200);
  assert.equal((await w.rows(key)).rows.length, 5);
  assert.deepEqual((await w.keys('judg/')).filter((k) => k.includes(A)), []);
  assert.equal((await w.raw('GET', '/api/judg/f/' + A, undefined, key)).status, 404);
  assert.equal((await w.raw('DELETE', '/api/judg/' + A, undefined, key)).status, 200);   // (gone already)
});

test('a row only when all of it came: a broken PDF, a cut or senseless text, a court or day that cannot be', async (t) => {
  const w = world(t), key = await w.main();
  const cut = await w.raw('PUT', '/api/judg/f/' + A, PDF, key, { 'content-length': String(PDF.length + 50) });
  assert.deepEqual([cut.status, cut.data.error], [400, 'incomplete']);
  assert.equal((await w.raw('PUT', '/api/judg/f/zz', PDF, key)).status, 404);
  const good = post([[ROW, { reason: ['x'] }]]);
  for (const body of [good.subarray(0, good.length - 5), Buffer.from('{"row":{}}\n'), Buffer.from('x'), post(Array.from({ length: 21 }, (_, i) => [{ ...ROW, no: '2030두' + (i + 1) }, {}])),
    ...[{ court: '' }, { court: '대 법원' }, { day: '' }, { day: '2031-06-25' }, { no: '제101호' }, { no: undefined }, { court: ['대법원'] }, { day: ['20310625'] }, { no: ['2030두101'] }].map((x) => post([[{ ...ROW, ...x }, {}]]))]) assert.ok((await w.raw('POST', '/api/judg', body, key)).status >= 400);
  assert.deepEqual((await w.keys('')).filter((k) => /judg/.test(k)), []);   // (no space left counted either)
  const { rows } = (await w.raw('POST', '/api/judg', post([[{ ...ROW, name: 'a\nb', extra: 1, refs: ['가상법|제1조|', 7] }, {}]]), key)).data;
  assert.deepEqual([rows[0].pdf, rows[0].name, rows[0].extra, rows[0].refs], [0, 'a b', undefined, ['가상법|제1조|']]);
});

test('counted in 1502\'s space, whichever room it came from; a full one takes nothing more and keeps what it has', async (t) => {
  const w = world(t), main = await w.main(), r608 = await w.room('0608', '0608');
  const used = async (pre, key) => (await w.raw('GET', pre + '/api/space', undefined, key)).data.used;
  await put(w, r608.key, ROW, { reason: ['x'] }, '/r/0608');
  assert.ok(await used('', main) > PDF.length); assert.equal(await used('/r/0608', r608.key), 0);
  await worker.scheduled({ scheduledTime: Date.now() }, w.env, { waitUntil() {} });
  const measured = await used('', main);
  assert.ok(measured > PDF.length);
  assert.deepEqual((await w.keys('lab/space/')).filter((k) => /judg/.test(k)), []);   // (in the measuring now)
  const full = { of: { 1502: { own: 5 * GB, all: 5 * GB, at: Date.now() } } }, next = { ...ROW, no: '2030두999' };
  await w.bucket.put('lab/space.json', JSON.stringify(full));
  const before = await w.keys('judg/');
  assert.equal((await w.raw('PUT', '/r/0608/api/judg/f/' + idOf(next), PDF, r608.key)).status, 507);
  assert.equal((await w.raw('POST', '/r/0608/api/judg', post([[next, {}]]), r608.key)).status, 507);
  assert.deepEqual(await w.keys('judg/'), before);
  assert.equal((await w.rows(main)).rows.length, 1);
  // a room past its own share still puts one in: it is not counted there
  await w.bucket.put('lab/space.json', JSON.stringify({ of: { '0608': { own: 6 * GB, all: 6 * GB, at: Date.now() } } }));
  assert.equal((await put(w, r608.key, next, {}, '/r/0608')).status, 200);
});

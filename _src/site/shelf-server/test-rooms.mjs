// The 연구실: their list, ids and numbers, invitations, the owner's key,
// the shares of the bucket and of the day's questions, and the tries at the PIN. Everything here is made up; nothing leaves this machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { MockR2 } from './mock.mjs';
import worker from './worker.js';

const PIN = '739164', ROOM_PIN = '482957', NEW_PIN = '519374', GB = 1024 ** 3, DAY = 86400e3, clock = Date.now;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const file = (n, size) => ({ id: String(n).padStart(24, '0'), name: n + '.pdf', size, folder: null, added: 1, trashed: null });
const paper = '%PDF-1.7\n' + 'x'.repeat(200) + '\n%%EOF';

function world(t, more = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'test-rooms-')), bucket = new MockR2(dir), pend = [];
  const real = globalThis.fetch, w = { bucket, late: 0, asked: 0 };
  Date.now = () => clock() + w.late;
  globalThis.fetch = async () => { w.asked++; return w.outside ? w.outside() : new Response('offline', { status: 503 }); };
  t.after(() => { Date.now = clock; globalThis.fetch = real; rmSync(dir, { recursive: true, force: true }); });
  w.env = { BUCKET: bucket, ALLOWED_ORIGINS: 'http://localhost', PEPPER: 'p', PIN_HASH: sha('p:' + PIN), ...more };
  w.settle = async () => { while (pend.length) await Promise.allSettled(pend.splice(0)); };
  const ctx = { waitUntil: (p) => pend.push(p) };
  w.raw = async (method, path, body, key, ip = '10.0.0.1') => {
    const res = await worker.fetch(new Request('http://localhost' + path, { method, body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
      headers: { origin: 'http://localhost', 'content-type': typeof body === 'string' ? 'application/pdf' : 'application/json', 'cf-connecting-ip': ip, ...(typeof body === 'string' ? { 'content-length': String(Buffer.byteLength(body)) } : {}), ...(key ? { authorization: 'Bearer ' + key } : {}) } }), w.env, ctx);
    const text = await res.text();
    await w.settle();
    let data = text; try { data = JSON.parse(text); } catch { /* a PDF */ }
    return { status: res.status, data, res };
  };
  w.get = (path, key, ip) => w.raw('GET', path, undefined, key, ip);
  w.post = (path, body, key, ip) => w.raw('POST', path, body, key, ip);
  w.cron = async (at = Date.now()) => { await worker.scheduled({ scheduledTime: at }, w.env, ctx); await w.settle(); };
  w.keys = async (prefix = '') => (await bucket.list({ prefix, limit: 1e6 })).objects.map((o) => o.key);
  w.json = async (key) => { const o = await bucket.get(key); return o && o.json(); };
  w.put = (key, x) => bucket.put(key, typeof x === 'string' ? x : JSON.stringify(x));
  // the owner's page: its key, and what it does with it
  w.owner = async () => (await w.post('/api/lab/open', { pin: PIN })).data.key;
  w.lab = async (path, body = {}, method = 'POST') => w.raw(method, '/api/lab/rooms' + path, body, (w.key ||= await w.owner()));
  w.rows = async () => (await w.get('/api/lab/rooms', (w.key ||= await w.owner()))).data;
  w.make = async (no) => { const { data } = await w.lab('', { no }); return { ...data, code: codeOf(data) }; };
  w.enter = async (id, code, pin = ROOM_PIN) => (await w.post('/r/' + id + '/api/setup', { pin, device: '기기', code })).data.token;
  // a write that answers only when let go, or an act of someone else just before the first call that matches
  w.before = (op, match, act) => { const f = bucket[op].bind(bucket); let done = false; bucket[op] = async (...a) => { if (!done && match(...a)) { done = true; await act(); } return f(...a); }; };
  w.send = async (pre, key, n) => { const pdf = paper + n, r = await w.raw('PUT', pre + '/api/files/' + sha(pdf).slice(0, 24), pdf, key); return [r.status, r.data.error || '', !!r.data.all]; };
  w.main = async (ip) => (await w.post('/api/login', { pin: PIN, device: '기기' }, null, ip)).data.token;
  w.add = (pre, key, id, size) => w.post(pre + '/api/lib/ops', { ops: [{ op: 'addFile', file: { id, name: '가상 논문.pdf', size } }] }, key);
  w.empty = (pre, key, id) => w.post(pre + '/api/lib/ops', { ops: [{ op: 'trashFile', id }, { op: 'emptyTrash' }] }, key);
  w.used = async (pre, key) => (await w.get(pre + '/api/space', key)).data.used;
  w.room = async (no) => { const r = await w.make(no); return { ...r, key: await w.enter(r.id, r.code) }; };
  return w;
}
const codeOf = (d) => d.link.split('#i=')[1];
const signIn = async (w, id, pin = ROOM_PIN) => (await w.post('/r/' + id + '/api/login', { pin, device: '기기' })).data.token;

test('without a list, 0608 and 0224 are as they were and there is no other room', async (t) => {
  const w = world(t);
  for (const id of ['0608', '0224']) {
    const url = '/r/' + id + '/api/';
    assert.deepEqual((await w.get(url + 'room')).data, { pin: false });
    assert.equal((await w.post(url + 'login', { pin: ROOM_PIN })).data.error, 'no_pin');
  }
  // rooms begun before today, a PIN and a device there and no list
  const old = await w.enter('0608', codeOf((await w.lab('/0608/invite')).data));
  await w.bucket.delete('lab/rooms.json');
  assert.deepEqual((await w.get('/r/0608/api/room')).data, { pin: true });
  assert.deepEqual((await w.get('/api/lab/no/608')).data, { id: '0608', pin: true, invited: false, at: '/0608/' });
  assert.equal((await w.get('/r/0608/api/lib', old)).status, 200);
  assert.equal((await w.raw('PUT', '/r/0608/api/files/' + sha(paper).slice(0, 24), paper, old)).status, 200);
  assert.equal(typeof (await signIn(w, '0608')), 'string');
  assert.equal((await w.post('/r/0608/api/setup', { pin: NEW_PIN })).data.error, 'pin_set');
  await w.cron();
  assert.equal(await w.bucket.head('lab/rooms.json'), null);   // (the hourly run makes no list of its own)
  assert.equal((await w.get('/r/0608/api/lib', old)).status, 200);
  for (const no of ['0305', '1502', 'abcdefgh', '608', '0608%2F']) assert.equal((await w.get('/r/' + no + '/api/room')).status, 404, no);
  for (const no of ['0305', '1502']) assert.equal((await w.get('/api/lab/no/' + no)).status, 404, no);
  assert.deepEqual((await w.get('/api/lab')).data, { rooms: ['0224', '0608'] });
});

test('a PIN is set only with the invitation that stands, once', async (t) => {
  const w = world(t), a = await w.make('0305'), url = '/r/' + a.id + '/api/setup';
  assert.match(a.id, /^[a-z]{8}$/); assert.equal(a.code.length, 22);
  assert.ok(!JSON.stringify(await w.json('lab/rooms.json')).includes(a.code));   // (kept as a digest only)
  assert.deepEqual((await w.get('/api/lab/no/0305')).data, { id: a.id, pin: false, invited: true });
  for (const [m, x] of [['GET', 'room'], ['POST', 'setup']]) assert.equal((await w.raw(m, '/r/0305/api/' + x, m === 'POST' ? { pin: ROOM_PIN, code: a.code } : undefined)).status, 404);   // (a number is no room's address)
  const no = async (code) => { const r = await w.post(url, { pin: ROOM_PIN, code }); assert.deepEqual([r.status, r.data.error], [403, 'invite'], String(code)); };
  for (const code of [undefined, '', 'x'.repeat(22), a.code.slice(1), { a: 1 }]) await no(code);
  const b = codeOf((await w.lab('/' + a.id + '/invite')).data);
  await no(a.code);   // (made again: the one before is dead)
  w.late = 7 * DAY + 1000; await no(b); w.late = 0;   // (ended)
  await no(codeOf(await w.make('0306').then((r) => ({ link: '#i=' + r.code }))));   // (another room's)
  for (const pin of ['123456', '850314', '140385', '031485', '000229']) assert.equal((await w.post(url, { pin, code: b })).data.error, 'weak_pin', pin);   // (a birthday, in three orders; refused, and the invitation is not spent)
  const two = await Promise.all([w.post(url, { pin: ROOM_PIN, code: b }), w.post(url, { pin: NEW_PIN, code: b })]);
  assert.equal(two.filter((r) => r.status === 200).length, 1);
  assert.equal((await w.get('/r/' + a.id + '/api/lib', two.find((r) => r.status === 200).data.token)).status, 200);
  assert.equal((await w.post(url, { pin: ROOM_PIN, code: b })).data.error, 'pin_set');   // (used)
  for (const late of [0, 2 * 60e3]) { w.late = late; assert.equal((await w.lab('/' + a.id + '/invite')).data.error, 'pin_set'); }
  w.late = 0;
  assert.deepEqual((await w.get('/api/lab/no/305')).data, { id: a.id, pin: true, invited: false });
});

test('a link replaced while the old one is being used: one of the two is good, never both, never neither', async (t) => {
  const w = world(t), a = await w.make('0305'), url = '/r/' + a.id + '/api/setup', claim = (code) => w.post(url, { pin: ROOM_PIN, code });
  // replaced before the old one is struck out: the old one loses, the new one is good
  let made; w.before('put', (k) => k === 'lab/rooms.json', async () => { made = await w.lab('/' + a.id + '/invite'); });
  assert.equal((await claim(a.code)).data.error, 'invite');
  // pressed after that, before the PIN is written: the owner hears that it is taken
  let late; w.before('put', (k) => k.endsWith('/auth/pin.json'), async () => { late = await w.lab('/' + a.id + '/invite'); });
  assert.equal((await claim(codeOf(made.data))).status, 200);
  assert.equal(late.data.error, 'pin_set');
  // cut off between the two writes: neither PIN nor invitation, and a minute later a new link works
  const b = await w.make('0306'), put = w.bucket.put.bind(w.bucket);
  w.bucket.put = async (k, ...r) => { if (k.endsWith('/auth/pin.json')) throw new Error('down'); return put(k, ...r); };
  assert.equal((await w.post('/r/' + b.id + '/api/setup', { pin: ROOM_PIN, code: b.code })).status, 500);
  w.bucket.put = put; w.late = 61e3;
  assert.ok(await w.enter(b.id, codeOf((await w.lab('/' + b.id + '/invite')).data)));
});

test('numbers: one room each, three or four digits, twelve rooms at most', async (t) => {
  const w = world(t); await w.owner();
  const two = await Promise.all([w.lab('', { no: '0305' }), w.lab('', { no: 305 })]);
  assert.deepEqual(two.map((r) => r.status).sort(), [200, 409]);
  assert.equal(two.find((r) => r.status === 409).data.error, 'taken');
  for (const no of ['1502', '0608']) assert.equal((await w.lab('', { no })).data.error, 'taken');
  for (const no of ['', '12', '12345', '0000', '000', '12a4', null, undefined, '../1']) assert.equal((await w.lab('', { no })).data.error, 'bad_no', String(no));
  for (let i = 1; i <= 8; i++) assert.equal((await w.lab('', { no: 400 + i })).status, 200);
  assert.equal((await w.lab('', { no: '0500' })).data.error, 'too_many');
  assert.equal((await w.rows()).rooms.length, 11);
});

test('the owner\'s key: half an hour, opens no library; no other key opens these routes', async (t) => {
  const w = world(t), key = await w.owner(), room = await w.room('0305');
  const mine = (await w.post('/api/login', { pin: PIN, device: '기기' })).data.token;
  for (const path of ['/api/lib', '/api/me', '/api/space', '/r/0608/api/lib', '/r/' + room.id + '/api/lib']) assert.equal((await w.get(path, key)).status, 401, path);
  for (const k of [undefined, mine, room.key, 'x']) {
    assert.equal((await w.get('/api/lab/rooms', k)).status, 401);
    assert.equal((await w.post('/api/lab/rooms', { no: '0306' }, k)).status, 401);
    assert.equal((await w.post('/api/lab/rooms/0608/link', {}, k)).status, 401);
  }
  for (const path of ['', '/rooms', '/open']) assert.equal((await w.get('/r/' + room.id + '/api/lab' + path, room.key)).status, 404);
  assert.equal((await w.post('/r/' + room.id + '/api/lab/open', { pin: PIN }, room.key)).status, 404);
  for (const pin of ['000000', ROOM_PIN, undefined]) assert.equal((await w.post('/api/lab/open', { pin })).status, 401);
  for (const [m, path] of [['GET', '/x'], ['POST', '/rooms/0608'], ['POST', '/rooms/0608/__proto__'], ['PUT', '/rooms/0608/link'], ['POST', '/rooms/0608/link/x'], ['POST', '/rooms/0608/user'], ['POST', '/rooms/0608/close'], ['DELETE', '/rooms/0608'], ['GET', '/rooms/0608']])
    assert.equal((await w.raw(m, '/api/lab' + path, m === 'GET' ? undefined : {}, key)).status, 404, path);
  assert.equal((await w.get('/api/lab/rooms', key)).status, 200);
  w.late = 30 * 60e3 + 1000;
  assert.equal((await w.get('/api/lab/rooms', key)).status, 401);
  w.late = 0;
});

test('the owner sees numbers, states and bytes: no name, device or content', async (t) => {
  const w = world(t), room = await w.room('0305');
  await w.add('/r/' + room.id, room.key, file(1).id, 10);
  await w.put('lab/space.json', { of: { [room.id]: { own: 3 * GB, all: 3 * GB, at: Date.now() } } });
  const d = await w.rows(), row = d.rooms.find((x) => x.no === '0305');
  assert.deepEqual(Object.keys(row).sort(), ['at', 'cap', 'id', 'no', 'state', 'used']);
  assert.deepEqual([row.state, row.used, row.cap, d.main.cap, d.all.used, d.all.cap, d.max], ['open', 3 * GB, 5 * GB, 5 * GB, 3 * GB, 9 * GB, 12]);
  assert.ok(!/가상|기기/.test(JSON.stringify(d)));
  await w.make('0306');
  assert.deepEqual((await w.get('/api/lab')).data, { rooms: ['0224', '0305', '0608'] });   // (one only invited is not in the open list)
});

test('a list that cannot be read is a failure, never "no such room"', async (t) => {
  const w = world(t), room = await w.room('0305'), get = w.bucket.get.bind(w.bucket), url = '/r/' + room.id + '/api/lib';
  w.bucket.get = async (k, o) => { if (k === 'lab/rooms.json') throw new Error('down'); return get(k, o); };
  w.late = 10 * 60e3;
  assert.equal((await w.get(url, room.key)).status, 200);   // (the copy in memory)
  const before = await w.keys();
  const fresh = Object.assign(Object.create(w.bucket), { get: w.bucket.get });   // (a machine just started: nothing in memory)
  for (const f of ['head', 'put', 'list', 'delete']) fresh[f] = w.bucket[f].bind(w.bucket);
  w.env.BUCKET = fresh;
  assert.equal((await w.get(url, room.key)).status, 500);
  assert.equal((await w.lab('', { no: '0306' })).status, 500);
  await w.cron();
  assert.deepEqual((await w.keys()).filter((k) => k.startsWith('rooms/')), before.filter((k) => k.startsWith('rooms/')));
  fresh.get = get;
  for (const bad of ['{broken', '{}', '[]', 'null', '{"v":1,"rooms":[]}']) {   // (no list: a failure too, and the rest of the hourly run goes on)
    await w.bucket.put('lab/rooms.json', bad);
    w.env.BUCKET = Object.assign(Object.create(fresh), {});
    assert.equal((await w.get(url, room.key)).status, 500, bad);
    const at = Date.now() + 3600e3; await w.cron(at);
    assert.equal((await w.json('cron/state.json')).last.at, at, bad);
  }
});

test('five gigabytes for a 연구실, nine for all: two kinds of full', async (t) => {
  const w = world(t), a = await w.room('0305'), b = await w.room('0306'), mine = await w.main();
  let n = 0; const held = {};
  const hold = (id, size, all = size) => { held[id] = { own: size, all, at: Date.now() }; return w.put('lab/space.json', { of: held }); };   // (as if measured)
  const send = (pre, key) => w.send(pre, key, n++), rA = '/r/' + a.id, rB = '/r/' + b.id;
  await hold(a.id, 5 * GB - 10);
  assert.deepEqual(await send(rA, a.key), [507, 'full', false]);
  assert.deepEqual((await w.get(rA + '/api/space', a.key)).data, { used: 5 * GB - 10, cap: 5 * GB });
  await hold('1502', 5 * GB - 10); await hold(a.id, 0);
  assert.deepEqual(await send('', mine), [507, 'full', false]);   // (1502 too)
  assert.equal((await send(rA, a.key))[0], 200);
  await hold(a.id, 4 * GB + 10);
  assert.deepEqual(await send(rB, b.key), [507, 'full', true]);   // (its own share is empty: everything together is past nine)
  assert.equal((await w.lab('', { no: '0500' })).data.all, true);
  await hold('1502', 1 * GB);
  assert.equal((await send(rB, b.key))[0], 200);
  await hold('1502', 1 * GB, 6 * GB);   // (what lies in the attics counts for the whole, 0.75 GB later, and in nobody's share)
  assert.deepEqual(await send(rB, b.key), [507, 'full', true]);
  await hold('1502', 1 * GB);
  assert.equal((await w.lab('/' + a.id + '/cap', { cap: 2 * GB })).status, 404);   // (five for each, nobody's more or less)
  // the last gigabyte is 1502's: the rooms stop at eight, in shelves and with the attics alike
  await hold('1502', 0.5 * GB); await hold(a.id, 4.9 * GB); await hold(b.id, 2.7 * GB);
  assert.deepEqual([await send(rB, b.key), (await send('', mine))[0]], [[507, 'full', true], 200]);
  await hold(b.id, 0.1 * GB, 3.4 * GB);
  assert.deepEqual([await send(rB, b.key), (await send('', mine))[0]], [[507, 'full', true], 200]);
  await hold(b.id, 0); await hold('1502', 1 * GB);
  // a paper that still fitted gets its text, 200 MB past the share; then neither text nor marks
  const text = () => w.raw('PUT', rA + '/api/meta/' + file(1).id + '/text', 'x', a.key), marks = () => w.raw('PUT', rA + '/api/marks/' + file(1).id, { marks: [] }, a.key);
  await hold(a.id, 5 * GB + 10); assert.deepEqual([(await text()).status, (await marks()).status], [200, 200]);
  await hold(a.id, 5.2 * GB); assert.deepEqual([(await text()).status, (await marks()).status], [507, 507]);
  assert.equal((await w.get(rA + '/api/lib', a.key)).status, 200);
});

test('sizes a room only claims cost nobody anything, least of all the papers 1502 keeps in its 보관고', async (t) => {
  const w = world(t), a = await w.room('0305'), mine = await w.main(), id = sha(paper + 7).slice(0, 24);
  assert.equal((await w.send('', mine, 7))[0], 200);
  await w.add('', mine, id, paper.length + 1); await w.empty('', mine, id);
  assert.equal((await w.get('/api/attic', mine)).data.items.length, 1);
  await w.add('/r/' + a.id, a.key, file(0).id, 10 * 1024 * GB);   // (10 TB, no byte sent)
  assert.equal((await w.send('', mine, 8))[0], 200);
  assert.equal((await w.send('/r/' + a.id, a.key, 8))[0], 200);
  assert.equal((await w.lab('', { no: '0410' })).status, 200);
  for (let h = 1; h < 5; h++) { w.late = h * 3600e3; await w.cron(); }
  // nor does a bucket past its cap: it takes no more PDFs, and nothing kept is let go for it
  await w.put('lab/space.json', { of: { [a.id]: { own: 30 * GB, all: 30 * GB, at: Date.now() + DAY } } });
  await w.cron();
  assert.equal((await w.send('', mine, 9))[0], 507);
  assert.equal((await w.post('/api/attic/' + id + '/restore', {}, mine)).status, 200);
  assert.equal((await w.get('/api/files/' + id, mine)).data, paper + 7);
});

test('what is sent up counts at once, listed or not, and many at once do not slip past', async (t) => {
  const w = world(t, { CAP_BYTES: '9000' }), a = await w.room('0305'), pre = '/r/' + a.id;
  const bytes = async () => (await w.bucket.list({ prefix: 'rooms/' + a.id + '/files/', limit: 1e4 })).objects.reduce((s, o) => s + o.size, 0);
  await w.cron();
  const all = await Promise.all(Array.from({ length: 60 }, (_, i) => w.send(pre, a.key, i)));
  assert.ok(all.some((r) => r[0] === 200) && all.some((r) => r[0] === 507));
  assert.ok((await bytes()) <= 9000, String(await bytes()));
  w.late = 3600e3; await w.cron(); w.late = 7200e3; await w.cron();
  const now = await w.used(pre, a.key), held = await bytes();
  assert.ok(now >= held && now < 1.5 * held, now + ' of ' + held);   // (each once: not measured and counted beside it as well)
});

test('an upload in parts: no more than was said, counted from its begin until it ends', async (t) => {
  const w = world(t, { CAP_BYTES: '900000' }), a = await w.room('0305'), key = a.key, pdf = '%PDF-1.7\n' + 'x'.repeat(300000), id = sha(pdf).slice(0, 24), u = '/r/' + a.id + '/api/files/' + id + '/mpu';
  const begin = async (size) => (await w.post(u, { size }, key)).data.uploadId, used = () => w.used('/r/' + a.id, key);
  await w.cron(); const base = await used();
  const small = await begin(1);
  assert.equal((await w.raw('PUT', u + '/' + small + '/1', pdf, key)).data.error, 'too_large');
  assert.equal((await w.raw('PUT', u + '/' + small + '/2', 'x', key)).data.error, 'bad_part');
  await w.raw('DELETE', u + '/' + small, undefined, key);
  assert.equal(await used(), base);
  // of another paper, another room, or R2's own made elsewhere: not an upload of this one
  const other = u.replace(id, file(3).id), first = await begin(pdf.length), bad = async (url) => assert.equal((await w.raw('PUT', url + '/1', 'x', key)).data.error, 'bad_upload', url);
  await bad(other + '/' + first); await bad(u + '/' + (await w.bucket.createMultipartUpload('x')).uploadId);
  // begun again on a bad line, however often: counted once, and the parts of the one before are let go
  for (let i = 0; i < 9; i++) assert.ok(await begin(pdf.length));
  const up = await begin(pdf.length); await bad(u + '/' + first);
  assert.equal(await used(), base + pdf.length); assert.equal(w.bucket.mpu.size, 2);   // (it, and the one made elsewhere)
  // two such papers fill the room; the third is refused, though nothing has arrived yet
  assert.ok((await w.post(other, { size: pdf.length }, key)).data.uploadId);
  assert.equal((await w.post(u.replace(id, file(4).id), { size: pdf.length }, key)).data.error, 'full');
  assert.equal(await used(), base + 2 * pdf.length); assert.equal(w.bucket.mpu.size, 3);
  const part = (await w.raw('PUT', u + '/' + up + '/1', pdf, key)).data;
  const put = w.bucket.put.bind(w.bucket); w.bucket.put = async (k, ...x) => { if (k.startsWith('lab/space/')) throw new Error('down'); return put(k, ...x); };
  assert.equal((await w.post(u + '/' + up + '/complete', { parts: [part] }, key)).data.size, pdf.length);   // (stored whole, whatever becomes of the note on it)
  w.bucket.put = put;
  assert.equal((await w.get('/r/' + a.id + '/api/files/' + id, key)).data, pdf);
  assert.equal(await used(), base + 2 * pdf.length);
  // one left lying is let go after a day, its parts too
  w.late = DAY + 1000; for (let i = 0; i < 3; i++) await w.cron();
  const left = await used(); assert.ok(left > pdf.length && left < 1.5 * pdf.length, String(left));
  assert.equal(w.bucket.mpu.size, 1); await bad(u + '/' + up);
  assert.equal((await w.get('/r/' + a.id + '/api/files/' + id, key)).data, pdf);
});

test('each part no larger than what is left of the size said', async (t) => {
  const w = world(t), a = await w.room('0305'), MB = 1024 ** 2, u = '/r/' + a.id + '/api/files/' + file(1).id + '/mpu';
  const { uploadId } = (await w.post(u, { size: 50 * MB + 3 }, a.key)).data, part = async (n, len) => (await w.raw('PUT', u + '/' + uploadId + '/' + n, 'x'.repeat(len), a.key)).data;
  assert.equal((await part(2, 4)).error, 'too_large');
  assert.equal((await part(2, 3)).partNumber, 2);
});

test('a 연구실 that cannot be measured holds up no other, and the hourly run says so', async (t) => {
  const w = world(t), a = await w.room('0305'); await w.put('rooms/' + a.id + '/attic/index.json', '{broken');
  await w.cron();
  const { of } = await w.json('lab/space.json'), { last } = await w.json('cron/state.json');
  assert.ok(of['1502'] && of['0608'] && of['0224'] && !of[a.id]);
  assert.match(last.err, new RegExp('space ' + a.id));
});

test('a 연구실 is measured by its stored objects in one go; an emptied trash is free at once', async (t) => {
  const w = world(t), a = await w.room('0305'), pre = '/r/' + a.id, dir = 'rooms/' + a.id + '/', id = file(1).id;
  w.bucket.list = ((list) => async (o) => { const l = await list({ ...o, limit: Math.min(o.limit || 1000, 3) }); for (const x of l.objects) if (x.key.endsWith(id + '.pdf') || x.key.endsWith('/file.pdf')) x.size = 4.9 * GB; return l; })(w.bucket.list.bind(w.bucket));
  await w.put(dir + 'files/' + id + '.pdf', 'x'); await w.put(dir + 'meta/' + id + '/text.json.gz', 'x'.repeat(5000));
  await w.put('log/img/1', 'x'.repeat(40000)); await w.put('state.json', 'x'.repeat(700));   // (1502's: on both sides of the rooms)
  for (let i = 0; i < 12; i++) await w.put(dir + 'zz/' + i, 'x');
  await w.put(dir + 'lib/index.json', { v: 1, rev: 1, updated: 1, folders: [], files: [file(1, 5)] });
  for (let h = 1; h < 6; h++) { w.late = h * 3600e3; await w.cron(); }
  const s = (await w.json('lab/space.json')).of;
  assert.ok(s[a.id].own > 4.9 * GB + 5000 && s[a.id].own < 4.9 * GB + 9000, String(s[a.id].own - 4.9 * GB));
  assert.ok(s['1502'].own > 40700 && s['1502'].own < 90000, String(s['1502'].own));   // (no room's bytes in it)
  assert.equal((await w.post(pre + '/api/files/' + file(2).id + '/mpu', { size: 0.2 * GB }, a.key)).data.error, 'full');
  await w.empty(pre, a.key, id);
  assert.ok((await w.used(pre, a.key)) < 20000);
  assert.ok((await w.json('lab/space.json')).of[a.id].all > 4.9 * GB);   // (the 보관고 holds it: for the whole it still counts)
  assert.ok((await w.post(pre + '/api/files/' + file(2).id + '/mpu', { size: 0.2 * GB }, a.key)).data.uploadId);
  // forty at once: their objects are moved some an hour, their bytes are free at once
  const many = Array.from({ length: 40 }, (_, i) => String(i + 100).padStart(24, '0')), big = 'x'.repeat(10000);
  for (const x of many) { await w.put(dir + 'files/' + x + '.pdf', big); await w.add(pre, a.key, x, 5); }
  await w.post(pre + '/api/lib/ops', { ops: [...many.map((x) => ({ op: 'trashFile', id: x })), { op: 'emptyTrash' }] }, a.key);
  assert.ok((await w.keys(dir + 'files/')).length > 0);
  assert.ok((await w.used(pre, a.key)) < 0.2 * GB + 60000, String((await w.used(pre, a.key)) - 0.2 * GB));
});

test('a room\'s questions of the day end, 1502\'s do not, and what is kept is still given', async (t) => {
  const w = world(t, { LAW_OC: 'oc' }), a = await w.room('0305'), url = '/r/' + a.id + '/api/law/search?target=prec&query=';
  const mine = (await w.post('/api/login', { pin: PIN })).data.token, day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  w.outside = () => new Response('{"PrecSearch":{"totalCnt":"0"}}', { headers: { 'content-type': 'application/json' } });
  const said = await w.get(url + 'a', a.key);
  assert.equal(said.status, 200);
  assert.equal((await w.keys('lab/asked/')).length, 1);
  const law = `lab/asked/${day}/www.law.go.kr~DRF/`; assert.ok((await w.keys('lab/asked/'))[0].startsWith(law + a.id + '/'));
  assert.equal((await w.get(url + 'a', a.key)).status, 200);
  assert.equal((await w.keys('lab/asked/')).length, 1);   // (a kept answer is no question)
  const { match } = caches.default; caches.default.match = async () => undefined;   // (nor is one kept by this server alone, not at the edge)
  assert.equal((await w.get(url + 'a', a.key)).status, 200); caches.default.match = match;
  assert.equal((await w.keys('lab/asked/')).length, 1);
  for (let i = 1; i < 300; i++) await w.put(law + a.id + '/' + i, '1');
  const n = w.asked, r = await w.get(url + 'b', a.key);
  assert.deepEqual([r.status, r.data.error, w.asked], [429, 'busy', n]);   // (the word the app has for a service whose day is used up)
  w.env.DATA_GO_KR_KEY = 'k'; await w.get('/r/' + a.id + '/api/data/9750000/SentenceCaseService/getX', a.key); assert.ok(w.asked > n);   // (another service has its own day)
  await w.bucket.delete((await w.keys('lab/asked/')).filter((k) => !k.startsWith(law)));
  assert.equal((await w.get(url + 'a', a.key)).status, 200);
  assert.equal((await w.get('/api/law/search?target=prec&query=c', mine)).status, 200);
  // another room, until all the rooms together have had theirs
  const b = await w.room('0306'), other = '/r/' + b.id + '/api/law/search?target=prec&query=';
  assert.equal((await w.get(other + 'd', b.key)).status, 200);
  for (let i = 1; i < 200; i++) await w.put(law + '0224/' + i, '1');
  assert.equal((await w.get(other + 'e', b.key)).data.error, 'busy');
  assert.equal((await w.get('/api/law/search?target=prec&query=f', mine)).status, 200);
  w.late = DAY; await w.cron();
  assert.equal((await w.keys('lab/asked/')).length, 0);
  w.outside = () => new Response('x', { status: 503 });   // (the source is down: one question asked three times is one question)
  const before = w.asked; await w.get(other + 'down', b.key);
  assert.ok(w.asked - before >= 2); assert.equal((await w.keys('lab/asked/')).length, 1);
  await w.bucket.delete(await w.keys('lab/asked/')); w.outside = () => new Response('{"PrecSearch":{"totalCnt":"0"}}', { headers: { 'content-type': 'application/json' } });
  assert.equal((await w.get(other + 'e', b.key)).status, 200);
});

test('a store that cannot count, or does not answer, keeps no room from its search', async (t) => {
  const w = world(t, { LAW_OC: 'oc' }), a = await w.room('0305'), url = '/r/' + a.id + '/api/law/search?target=prec&query=';
  w.outside = () => new Response('{"PrecSearch":{"totalCnt":"0"}}', { headers: { 'content-type': 'application/json' } });
  const put = w.bucket.put.bind(w.bucket), get = w.bucket.get.bind(w.bucket);
  w.bucket.put = async (k, ...x) => { if (k.startsWith('lab/asked/')) throw new Error('down'); return put(k, ...x); };
  assert.equal((await w.get(url + 'uncounted', a.key)).status, 200);
  w.bucket.put = async (k, ...x) => (k.startsWith('lab/asked/') ? new Promise(() => {}) : put(k, ...x));
  w.bucket.get = async (k, ...x) => (k.startsWith('cache/ask/') ? new Promise(() => {}) : get(k, ...x));
  assert.equal((await w.get(url + 'hanging', a.key)).status, 200);
});

test('strangers\' tries do not hold up a signed-in device; its own do, and win nobody more guesses', async (t) => {
  const w = world(t), a = await w.room('0305');
  for (const [pre, pin, key] of [['', PIN, (await w.post('/api/login', { pin: PIN, device: '기기' })).data.token], ['/r/' + a.id, ROOM_PIN, a.key]]) {
    const at = pre + '/api/', wrong = (ip, k) => w.post(at + (k ? 'unlock' : 'login'), { pin: '000000' }, k, ip);
    await w.post(at + 'unlock', { pin, lock: true }, key);
    for (let i = 0; i < 9; i++) await wrong('10.0.0.1');   // (from the device's own address)
    for (let i = 0; i < 60; i++) await wrong('10.9.' + i + '.1');
    assert.equal((await w.post(at + 'login', { pin }, null, '10.0.0.1')).status, 429);
    assert.equal((await w.post(at + 'unlock', { pin }, key)).status, 200, 'unlocks: ' + at);
    let last; for (let i = 0; i < 9; i++) last = await wrong('10.5.5.' + i, key);
    assert.equal(last.data.error, 'locked');   // (its own eight, from any address)
    assert.equal((await w.post(at + 'unlock', { pin }, key, '10.5.5.99')).status, 429);
    w.late += 3601e3;
    assert.equal((await w.post(at + 'unlock', { pin }, key)).status, 200);
    // wrong unlocks count at the address too: four there and four at the sign-in are eight
    for (let i = 0; i < 4; i++) { await wrong('10.6.6.6', key); await wrong('10.6.6.6'); }
    assert.equal((await wrong('10.6.6.6')).status, 429);
  }
});

test('기기 추가 링크: past the strangers\' limit, never past the PIN; one device, one day, eight wrong PINs for all of them', async (t) => {
  const w = world(t), a = await w.room('0305'), mine = await w.main();
  const code = (r) => r.data.link.split('#d=')[1];
  for (const [pre, pin, key, at] of [['', PIN, mine, '/1502/#d='], ['/r/' + a.id, ROOM_PIN, a.key, '/r/?0305#d=']]) {
    const make = async () => w.post(pre + '/api/link', {}, key), login = (p, link, ip) => w.post(pre + '/api/login', { pin: p, device: '새 기기', link }, null, ip);
    const flood = async () => { for (let i = 0; i < 32; i++) await login('000000', undefined, '10.9.' + i + '.1'); };
    assert.equal((await w.post(pre + '/api/link', {})).status, 401);
    await flood();
    assert.equal((await login(pin, undefined, '10.7.7.7')).data.error, 'locked');
    const first = await make(), link = await make();
    assert.ok(link.data.link.startsWith('https://0128.kr' + at), link.data.link);
    assert.ok(!JSON.stringify(await Promise.all((await w.keys()).filter((k) => k.endsWith('auth/link.json')).map(w.json))).includes(code(link)));
    for (const no of [code(first), 'x'.repeat(22), { a: 1 }]) assert.equal((await login(pin, no, '10.7.7.7')).data.error, 'locked');   // (replaced, or made up)
    assert.equal((await login('000000', code(link), '10.7.7.7')).data.error, 'pin');
    const two = await Promise.all([login(pin, code(link), '10.7.7.7'), login(pin, code(link), '10.7.7.8')]);
    assert.equal(two.filter((r) => r.status === 200).length, 1);
    assert.equal((await w.get(pre + '/api/lib', two.find((r) => r.status === 200).data.token)).status, 200);
    assert.notEqual((await login(pin, code(link), '10.7.7.9')).status, 200);   // (used)
    const worn = await make(); let last;
    for (let i = 0; i < 8; i++) { w.late += 2 * 3600e3; last = await login('000000', code(worn), '10.6.' + i + '.1'); }   // (over the whole day)
    assert.equal(last.data.error, 'link');   // (not "locked until tomorrow": the ordinary rule holds from here on)
    const guess = await login('000000', code(await make()), '10.6.9.1'); assert.deepEqual([guess.data.error, guess.data.left], ['pin', 7]);   // (a new link brings no new tries: this one is the address's)
    w.late += 2 * 3600e3; assert.equal((await login(pin, code(worn), '10.5.5.5')).status, 200);
    const fresh = await make(); await flood(); assert.equal((await login(pin, code(fresh), '10.7.8.1')).data.error, 'locked');
    w.late += DAY; await flood(); assert.equal((await login(pin, code(await make()), '10.7.8.3')).status, 200);
    const old = await make(); w.late += DAY + 1000; await flood();
    assert.equal((await login(pin, code(old), '10.7.8.2')).data.error, 'locked');
  }
  // from the owner's page, for a room whose person has lost the only device: he sees nothing by it
  w.key = null; const d = await w.lab('/' + a.id + '/link');
  assert.deepEqual(Object.keys(d.data).sort(), ['link', 'ok', 'until']);
  assert.equal((await w.post('/r/' + a.id + '/api/login', { pin: PIN, link: code(d) }, null, '10.1.1.9')).status, 401);
  assert.equal((await w.post('/r/' + a.id + '/api/login', { pin: ROOM_PIN, link: code(d) }, null, '10.1.1.9')).status, 200);
  assert.equal((await w.lab('/1502/link')).status, 404);
  assert.equal((await w.lab('/0224/link')).data.error, 'no_pin');
});

test('strangers at the owner\'s own address do not hold up his page; a refused try writes nothing', async (t) => {
  const w = world(t), mine = await w.main();
  for (let i = 0; i < 10; i++) await w.post('/api/login', { pin: '000000' });
  assert.equal((await w.post('/api/lab/open', { pin: PIN })).data.error, 'locked');
  assert.equal((await w.post('/api/lab/open', { pin: PIN }, mine)).status, 200);
  const before = await w.keys(); let wrote = 0; const put = w.bucket.put; w.bucket.put = (...x) => { wrote++; return put.apply(w.bucket, x); };
  for (let i = 0; i < 5; i++) assert.equal((await w.post('/api/login', { pin: '000000' })).data.error, 'locked');
  assert.equal(wrote, 0); assert.deepEqual(await w.keys(), before);
});

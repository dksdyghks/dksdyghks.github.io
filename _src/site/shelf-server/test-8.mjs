// 8차 L5 server routes: /api/texts/bundle (E5), /api/lawgit/commits (E6), /api/write/history (E7) — with the app's own
// api.js reading the bundle (its framed, gzipped answer unpacked as it streams). Offline; throwaway PIN.
// node test-8.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';
import { MockR2, serve } from './mock.mjs';
const ORIGIN = 'http://127.0.0.1:8770';
const PEPPER = 'test-pepper', PIN = '123456';
const dir = fs.mkdtempSync(os.tmpdir() + '/seojae-test-8-');   // (its own data and port: two runs at once never touch each other)
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const r2 = new MockR2(dir);
// every storage call counted, by kind (a test reads them per request)
const ops = { get: 0, head: 0, list: 0, put: 0, delete: 0, range: 0, texts: 0 };
const bucket = new Proxy(r2, { get(t, k) {
  const v = t[k];
  if (typeof v !== 'function') return v;
  return (...a) => { if (k in ops) ops[k]++; if (k === 'get' && a[1] && a[1].range) ops.range++; if (k === 'get' && /^meta\/[0-9a-f]{24}\/text\.json\.gz$|^bundle\/texts\/b-/.test(a[0])) ops.texts++; return v.apply(t, a); };
} });
const env = { BUCKET: bucket, ALLOWED_ORIGINS: ORIGIN, PEPPER, PIN_HASH: crypto.createHash('sha256').update(PEPPER + ':' + PIN).digest('hex') };
const realFetch = globalThis.fetch;
const server = await serve(0, env);
const API = `http://127.0.0.1:${server.address().port}`, BASE = API + '/api';
let failures = 0, passed = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else { passed++; console.log('ok  ', m); } };
const call = (path, opt = {}, token) => realFetch(BASE + path, { ...opt, headers: { origin: ORIGIN, ...(token ? { authorization: 'Bearer ' + token } : {}), ...(opt.headers || {}) } });
const T = (await (await call('/login', { method: 'POST', body: JSON.stringify({ pin: PIN, device: 'test-8' }) })).json()).token;
const jcall = async (path, opt = {}, token = T) => { const r = await call(path, { ...opt, headers: { 'content-type': 'application/json', ...(opt.headers || {}) } }, token); const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch (e) { /* not JSON */ } return { status: r.status, body, text, headers: r.headers }; };
const snap = () => ({ ...ops });
const diff = (a) => Object.fromEntries(Object.keys(ops).map((k) => [k, ops[k] - a[k]]));

// ---------------- a shelf of 115 papers with texts (and a few that must not come) ----------------
const hex = (i) => crypto.createHash('sha256').update('paper-' + i).digest('hex').slice(0, 24);
const textOf = (i, v = 1) => ({ v: 1, pages: Array.from({ length: 3 + (i % 5) }, (_, p) => `논문 ${i} 쪽 ${p + 1} 판 ${v} — 선거운동의 자유와 과잉금지원칙. ${'헌법재판소 결정을 검토한다. '.repeat(40 + (i % 30))}`), labels: { offset: 0 }, outline: [], ...(i === 7 ? { ocr: 123 } : {}) });
const files = [], N = 115;
for (let i = 0; i < N; i++) files.push({ id: hex(i), name: `논문${i}.pdf`, folder: null, size: 1000, pages: 3, thumb: false, text: true });
files.push({ id: hex(900), name: 'no-text-flag.pdf', folder: null, size: 10, pages: 1, text: false });   // (no text: never asked)
files.push({ id: hex(901), name: 'trashed.pdf', folder: null, size: 10, pages: 1, text: true });
files.push({ id: hex(902), name: 'flag-but-no-object.pdf', folder: null, size: 10, pages: 1, text: true });
let x = await jcall('/lib/ops', { method: 'POST', body: JSON.stringify({ ops: files.map((f) => ({ op: 'addFile', file: f })) }) });
ok(x.status === 200, `118 papers added (${x.status})`);
x = await jcall('/lib/ops', { method: 'POST', body: JSON.stringify({ ops: [{ op: 'trashFile', id: hex(901) }] }) });
for (let i = 0; i < N; i++) await r2.put(`meta/${hex(i)}/text.json.gz`, zlib.gzipSync(JSON.stringify(textOf(i))), { httpMetadata: { contentType: 'application/gzip' } });
await r2.put(`meta/${hex(901)}/text.json.gz`, zlib.gzipSync(JSON.stringify(textOf(901))), {});
await r2.put(`meta/${hex(900)}/thumb.jpg`, 'x', {});

// the app's api.js, in node (no IndexedDB: the sign-in's token is set by login() before it tries to keep it)
globalThis.SHELF_CONFIG = { api: API };
const api = await import('../shelf/api.js');
await api.login(PIN, 'api-js').catch(() => {});
ok(api.hasToken(), 'api.js signed in (node)');

// ---------------- E5 · the bundle ----------------
async function run(label, opts = {}) {
  const got = new Map(), before = snap();
  let calls = 0;
  const f0 = globalThis.fetch;
  globalThis.fetch = (u, o) => { if (/\/api\/texts\/bundle/.test(String(u))) calls++; return f0(u, o); };
  const per = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => { const s = snap(); const r = await real(u, o); const buf = await r.arrayBuffer(); per.push(diff(s)); return new Response(buf, { status: r.status, headers: r.headers }); };
  const t0 = Date.now();
  const r = await api.textsBundle((d) => { got.set(d.id, d.text); }, opts);
  globalThis.fetch = f0;
  return { r, got, calls, per, ms: Date.now() - t0, all: diff(before), label };
}
{
  const cold = await run('cold');
  ok(cold.r && cold.r.done && cold.r.count === N, `cold device: all ${N} texts in one run (${JSON.stringify(cold.r)})`);
  ok(cold.calls <= 4, `cold device: ${cold.calls} requests (≤ 4)`);
  const textReads = cold.per.map((d) => d.texts);
  ok(textReads.every((n) => n <= 40), `cold: text reads per call ≤ 40 (${textReads.join(', ')})`);
  ok(cold.per.every((d) => d.list <= 1 + 1), `cold: one list of meta/ per call (${cold.per.map((d) => d.list).join(', ')}; +1 when a bin is kept)`);
  let same = 0;
  for (let i = 0; i < N; i++) if (JSON.stringify(cold.got.get(hex(i))) === JSON.stringify(textOf(i))) same++;
  ok(same === N, `every text exactly as stored (${same}/${N})`);
  ok(!cold.got.has(hex(901)) && !cold.got.has(hex(900)) && !cold.got.has(hex(902)), 'trashed, text-less and object-less papers not sent');
  ok(cold.got.get(hex(7)).ocr === 123, 'a scan’s ocr stamp comes with its text (the app checks it)');
  const man = JSON.parse(await (await r2.get('bundle/texts/manifest.json')).text());
  ok(Object.keys(man.items).length === N && Object.keys(man.bins).length === 3, `bins kept after the answers: ${Object.keys(man.items).length} texts in ${Object.keys(man.bins).length} bins`);

  const warm = await run('warm');
  ok(warm.r && warm.r.count === N && warm.calls === 3, `second device: ${warm.r && warm.r.count} texts in ${warm.calls} requests`);
  const warmReads = warm.per.map((d) => d.get);
  ok(warmReads.every((n) => n <= 5), `second device: ≤ 5 storage reads a call — device, index, manifest, its bins (${warmReads.join(', ')}; ranged ${warm.per.map((d) => d.range).join(', ')})`);
  ok(warm.per.every((d) => d.put === 0), 'second device: nothing written');
  let same2 = 0; for (let i = 0; i < N; i++) if (JSON.stringify(warm.got.get(hex(i))) === JSON.stringify(textOf(i))) same2++;
  ok(same2 === N, `second device: every text exact from the bins (${same2}/${N})`);

  // a text changed since (a scan read again): never served stale — read alone, then kept again
  await r2.put(`meta/${hex(50)}/text.json.gz`, zlib.gzipSync(JSON.stringify(textOf(50, 2))), {});
  await r2.put(`meta/${hex(51)}/text.json.gz`, zlib.gzipSync(JSON.stringify(textOf(51, 2))), {});
  const changed = await run('changed');
  ok(JSON.stringify(changed.got.get(hex(50))) === JSON.stringify(textOf(50, 2)) && JSON.stringify(changed.got.get(hex(51))) === JSON.stringify(textOf(51, 2)), 'a changed text: the new one is sent, not the bin’s');
  const man2 = JSON.parse(await (await r2.get('bundle/texts/manifest.json')).text());
  const e50 = (await r2.head(`meta/${hex(50)}/text.json.gz`)).etag;
  ok(man2.items[hex(50)].etag === e50, 'and the bins are brought up to date for the next device');
  const after = await run('after-change');
  ok(after.per.every((d) => d.get <= 7) && JSON.stringify(after.got.get(hex(50))) === JSON.stringify(textOf(50, 2)), `next device: from the bins again (${after.per.map((d) => d.get).join(', ')} reads)`);

  // a paper deleted for good: not sent, and dropped from the manifest
  await r2.delete(`meta/${hex(3)}/text.json.gz`);
  x = await jcall('/lib/ops', { method: 'POST', body: JSON.stringify({ ops: [{ op: 'trashFile', id: hex(4) }] }) });
  const gone = await run('gone');
  ok(!gone.got.has(hex(3)) && !gone.got.has(hex(4)) && gone.r.count === N - 2, `deleted / trashed papers left out (${gone.r.count})`);

  // the read budget: with no bins at all (every bin gone), no call reads more than 40 texts
  for (const k of (await r2.list({ prefix: 'bundle/texts/' })).objects.map((o) => o.key)) await r2.delete(k);
  const nobin = await run('no-bins');
  ok(nobin.r.count === N - 2 && nobin.per.every((d) => d.texts <= 40), `bins lost: rebuilt, ≤ 40 texts read a call (${nobin.per.map((d) => d.texts).join(', ')})`);

  // two devices at once on a cold server: both get everything; the manifest stays whole
  for (const k of (await r2.list({ prefix: 'bundle/texts/' })).objects.map((o) => o.key)) await r2.delete(k);
  const [a, b] = await Promise.all([run('a'), run('b')]);
  ok(a.r.count === N - 2 && b.r.count === N - 2, `two cold devices at once: ${a.r.count} and ${b.r.count}`);
  const c = await run('c');
  let same3 = 0; for (let i = 0; i < N; i++) if (i !== 3 && i !== 4 && JSON.stringify(c.got.get(hex(i))) === JSON.stringify(textOf(i, i === 50 || i === 51 ? 2 : 1))) same3++;
  ok(same3 === N - 2, `after the race: every text still exact (${same3}/${N - 2})`);
  const binsNow = (await r2.list({ prefix: 'bundle/texts/' })).objects.filter((o) => o.key.endsWith('.bin')).length;
  const man3 = JSON.parse(await (await r2.get('bundle/texts/manifest.json')).text());
  ok(binsNow <= Object.keys(man3.bins).length + 3, `no runaway of bins (${binsNow} stored, ${Object.keys(man3.bins).length} named)`);

  // the route itself
  let r = await call('/texts/bundle?limit=5');
  ok(r.status === 401, `no token: 401 (${r.status})`);
  r = await call('/texts/bundle?after=../../x', {}, T);
  ok(r.status === 400, `a bad cursor: 400 (${r.status})`);
  r = await call('/texts/bundle?limit=500', {}, T);
  const buf = Buffer.from(await r.arrayBuffer());
  const heads = [];
  for (let at = 0; at < buf.length;) { const nl = buf.indexOf(10, at); const h = JSON.parse(buf.subarray(at, nl).toString()); at = nl + 1; if (h.id) { heads.push(h); at += h.n; } }
  ok(r.headers.get('content-type') === 'application/x-shelf-texts' && heads.length === 40 && r.headers.get('x-next'), `limit capped at 40 a call; framed; x-next ${r.headers.get('x-next')}`);
  const share = (await jcall('/devices/sharekey', { method: 'POST', body: JSON.stringify({ name: 'share' }) })).body.token;
  r = await call('/texts/bundle', {}, share);
  ok(r.status === 403, `a share key cannot read texts (${r.status})`);
  // an old server (no route): api.textsBundle says null, the app reads each paper alone
  const f0 = globalThis.fetch;
  globalThis.fetch = async (u, o) => (/texts\/bundle/.test(String(u)) ? new Response(JSON.stringify({ error: 'not_found' }), { status: 404 }) : f0(u, o));
  ok((await api.textsBundle(() => {})) === null, 'a server without the route: null (each paper alone, as before)');
  globalThis.fetch = f0;
  // a plain NDJSON answer (the contract's other form) is read too
  globalThis.fetch = async (u, o) => (/texts\/bundle/.test(String(u)) ? new Response(JSON.stringify({ id: hex(1), text: textOf(1) }) + '\n' + JSON.stringify({ next: null }) + '\n', { headers: { 'content-type': 'application/x-ndjson' } }) : f0(u, o));
  const nd = []; const ndr = await api.textsBundle((d) => nd.push(d));
  globalThis.fetch = f0;
  ok(ndr && ndr.count === 1 && nd[0].text.pages.length === textOf(1).pages.length, 'NDJSON lines {id, text} read as well');
}

// ---------------- E6 · GitHub history, kept six hours ----------------
{
  const asked = [];
  let mode = 'ok';
  const commit = (n) => ({ sha: crypto.createHash('sha1').update('c' + n).digest('hex'), commit: { message: `공직선거법 (일부개정)\n\n${n}`, author: { date: `2026-0${1 + (n % 9)}-1${n % 10}T00:00:00Z` } } });
  const f0 = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const s = String(typeof u === 'string' ? u : u.url);
    if (!s.startsWith('https://api.github.com/')) return f0(u, o);
    asked.push({ url: s, ua: (o && o.headers && o.headers['user-agent']) || '' });
    if (mode === 'busy') return new Response('{"message":"API rate limit exceeded"}', { status: 403 });
    if (mode === 'down') throw new TypeError('fetch failed');
    const pg = Number(new URL(s).searchParams.get('page'));
    const list = pg === 1 ? Array.from({ length: 100 }, (_, i) => commit(i)) : Array.from({ length: 7 }, (_, i) => commit(100 + i));
    return new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json', ...(pg === 1 ? { link: `<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=2>; rel="last"` } : {}) } });
  };
  const path = 'kr/공직선거법/법률.md';
  let r = await jcall('/lawgit/commits?' + new URLSearchParams({ path }));
  ok(r.status === 200 && Array.isArray(r.body) && r.body.length === 107 && r.body[0].sha === commit(0).sha && r.body[106].sha === commit(106).sha, `both pages joined into one list (${r.status}, ${r.body && r.body.length})`);
  ok(asked.length === 2 && asked.every((a) => a.ua === '0128-bookshelf/1.0 (+https://0128.kr/1502/)'), `GitHub asked twice (two pages), with the shelf's own User-Agent`);
  ok(r.headers.get('x-cache') === 'miss', 'first: miss');
  const n1 = asked.length;
  r = await jcall('/lawgit/commits?' + new URLSearchParams({ path }));
  ok(r.status === 200 && r.body.length === 107 && asked.length === n1 && r.headers.get('x-cache') === 'hit', `the same call again within six hours: no ask upstream (x-cache ${r.headers.get('x-cache')}, upstream ${asked.length - n1})`);
  // through the app's wrapper (laws.js reads these fields)
  const viaApi = await api.lawGitCommits(path);
  ok(Array.isArray(viaApi) && viaApi.length === 107 && viaApi[3].commit.message.startsWith('공직선거법') && /^\d{4}-/.test(viaApi[3].commit.author.date), 'api.lawGitCommits: the list with sha, commit.message, commit.author.date');
  // another `until`: its own entry
  r = await jcall('/lawgit/commits?' + new URLSearchParams({ path, until: '2020-01-01T00:00:00Z' }));
  ok(r.status === 200 && asked.length === n1 + 2, 'another until: asked anew');
  // the edge cache gone (another data centre, or a *.workers.dev Worker whose cache keeps nothing): R2's copy, under six
  // hours old, is the keep — GitHub not asked
  const id = crypto.createHash('sha256').update('lawgit|' + path + '|').digest('hex');
  await caches.default.delete('https://kept.bookshelf.invalid/lawgit/' + id);
  const n2 = asked.length;
  r = await jcall('/lawgit/commits?' + new URLSearchParams({ path }));
  ok(r.status === 200 && r.body.length === 107 && r.headers.get('x-cache') === 'kept' && asked.length === n2, `no edge cache: R2's copy under six hours, GitHub not asked (x-cache ${r.headers.get('x-cache')}, upstream ${asked.length - n2})`);
  // GitHub refusing (its hourly allowance gone) once the copy is older: the last list kept in R2 is given, said stale
  await caches.default.delete('https://kept.bookshelf.invalid/lawgit/' + id);
  { const mf = dir + '/' + encodeURIComponent('cache/lawgit/' + id + '.json') + '.meta.json'; const m = JSON.parse(fs.readFileSync(mf, 'utf8')); m.uploaded = Date.now() - 7 * 3600e3; fs.writeFileSync(mf, JSON.stringify(m)); }
  mode = 'busy';
  r = await jcall('/lawgit/commits?' + new URLSearchParams({ path }));
  ok(r.status === 200 && r.body.length === 107 && r.headers.get('x-cache') === 'stale', `GitHub 403: the kept list, stale (${r.status} ${r.headers.get('x-cache')})`);
  r = await jcall('/lawgit/commits?' + new URLSearchParams({ path: 'kr/정당법/법률.md' }));
  ok(r.status === 502 && r.body.error === 'busy', `GitHub 403 and nothing kept: 502 busy, the app asks GitHub itself (${r.status} ${r.body && r.body.error})`);
  ok((await api.lawGitCommits('kr/정당법/법률.md').then(() => 'resolved', (e) => 'thrown ' + e.code)) === 'thrown busy', 'api.lawGitCommits throws then (laws.js catches it and asks GitHub directly)');
  mode = 'down';
  r = await jcall('/lawgit/commits?' + new URLSearchParams({ path: 'kr/정당법/법률.md' }));
  ok(r.status === 502 && r.body.error === 'upstream_unreachable', `GitHub unreachable: 502 (${r.body && r.body.error})`);
  for (const bad of ['../etc/passwd.md', 'kr/../../x.md', 'kr/x.txt', 'https://evil/x.md', 'kr/a/b/c/d.md']) {
    r = await jcall('/lawgit/commits?' + new URLSearchParams({ path: bad }));
    ok(r.status === 400, `bad path refused: ${bad} (${r.status})`);
  }
  r = await jcall('/lawgit/commits?' + new URLSearchParams({ path, until: 'tomorrow' }));
  ok(r.status === 400, 'bad until refused');
  r = await call('/lawgit/commits?' + new URLSearchParams({ path }));
  ok(r.status === 401, 'no token: 401');
  globalThis.fetch = f0;
}

// ---------------- E7 · 다듬은 기록 ----------------
{
  let r = await jcall('/write/history');
  ok(r.status === 200 && Array.isArray(r.body.list) && r.body.list.length === 0, 'empty at first');
  ok(Array.isArray(await api.writeHistory.get()), 'api.writeHistory.get(): a list');
  const ent = (i, extra = {}) => ({ id: 'h' + String(i).padStart(3, '0'), at: 1_800_000_000_000 + i * 1000, act: 'polish', input: '다듬을 글 ' + i, out: '다듬은 글 ' + i, model: { id: 'claude-x', name: 'Claude' }, stop: 'end_turn', usage: { input_tokens: 10, output_tokens: 20 }, note: '', junk: 'dropped', ...extra });
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: Array.from({ length: 12 }, (_, i) => ent(i)) }) });
  ok(r.status === 200 && r.body.list.length === 12 && r.body.list[0].id === 'h011', `12 kept, newest first (${r.status})`);
  ok(!('junk' in r.body.list[0]) && r.body.list[0].model.name === 'Claude' && r.body.list[0].usage.output_tokens === 20, 'fields kept as the app has them; others dropped');
  // another device's entries merged by id: the 20 newest stay
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: Array.from({ length: 15 }, (_, i) => ent(i + 8, i === 0 ? { out: 'newer copy' } : {})) }) });
  const ids = r.body.list.map((e) => e.id);
  ok(r.body.list.length === 20 && ids[0] === 'h022' && ids[19] === 'h003' && new Set(ids).size === 20, `merged by id, 20 newest kept (${ids[0]} … ${ids[19]})`);
  ok(r.body.list.find((e) => e.id === 'h008').out === 'newer copy', 'the same id again: the copy sent replaces the kept one');
  const viaApi = await api.writeHistory.put([ent(30)]);
  ok(Array.isArray(viaApi) && viaApi[0].id === 'h030' && viaApi.length === 20, 'api.writeHistory.put → the list kept now');
  // deleted on one device: gone everywhere, and not brought back by another device's older list
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: [{ id: 'h030', del: true }] }) });
  ok(!r.body.list.some((e) => e.id === 'h030') && r.body.gone.includes('h030'), 'an entry deleted ({id, del: true})');
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: [ent(30)] }) });
  ok(!r.body.list.some((e) => e.id === 'h030'), 'and an older device sending it again does not bring it back');
  // limits
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: [ent(40, { input: '가'.repeat(9000) })] }) });
  const e40 = r.body.list.find((e) => e.id === 'h040');
  ok(e40 && [...e40.input].length === 4000 && e40.inputCut === true, `input cut to 4,000 letters, marked (${e40 && [...e40.input].length})`);
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: [ent(41, { out: 'x'.repeat(210 * 1024) })] }) });
  ok(r.status === 413, `a body over 200 KB: 413 (${r.status})`);
  // twenty long answers through api.js: sent in parts under the limit, all kept
  const long = Array.from({ length: 20 }, (_, i) => ent(200 + i, { out: '다듬은 글 '.repeat(2500) }));
  const kept = await api.writeHistory.put(long);
  ok(Array.isArray(kept) && kept.length === 20 && kept[0].id === 'h219' && kept.every((e) => e.out.length > 10000), `api.writeHistory.put: 20 long answers (~${Math.round(JSON.stringify(long).length / 1024)} KB) sent in parts, all kept`);
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: 'no' }) });
  ok(r.status === 400, 'not a list: 400');
  r = await jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: [{ id: '../x', at: 1 }, { id: 'ok1', at: 'never' }] }) });
  ok(r.status === 200 && !r.body.list.some((e) => e.id === '../x' || e.id === 'ok1'), 'bad ids and times left out');
  r = await call('/write/history');
  ok(r.status === 401, 'no token: 401');
  // two devices at once: neither loses the other's
  await Promise.all([jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: [ent(300)] }) }), jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list: [ent(301)] }) })]);
  r = await jcall('/write/history');
  ok(r.body.list.some((e) => e.id === 'h300') && r.body.list.some((e) => e.id === 'h301') && r.body.list.length === 20, 'two devices at once: both kept');
  // deletes as write.js sends them (× on a row, 모두 지우기)
  const put = (list) => jcall('/write/history', { method: 'PUT', body: JSON.stringify({ list }) });
  r = await put([ent(400), { id: 'h300', del: true }]);
  ok(r.status === 200 && r.body.list[0].id === 'h400' && !r.body.list.some((e) => e.id === 'h300') && r.body.gone.includes('h300'), 'one body with a new answer and a delete: both applied');
  await Promise.all([put([{ id: 'h301', del: true }]), put([ent(401)])]);
  r = await jcall('/write/history');
  ok(r.body.list.some((e) => e.id === 'h401') && !r.body.list.some((e) => e.id === 'h301') && r.body.gone.includes('h301'), 'a delete and an answer from two devices at once: both kept');
  r = await put([{ id: 'never1', del: true }]);
  ok(r.status === 200 && r.body.gone.includes('never1'), 'an id the server never had: kept as gone all the same (a device offline meanwhile)');
  r = await put([{ ...ent(402), id: 'never1' }]);
  ok(!r.body.list.some((e) => e.id === 'never1'), 'and that answer sent later is not taken');
  const g = await api.writeHistory.get();
  ok(Array.isArray(g) && Array.isArray(g.gone) && g.gone.includes('h030') && !Object.keys(g).includes('gone'), 'api.writeHistory.get(): list.gone, not enumerated');
  const viaDel = await api.writeHistory.put([{ id: 'h401', del: true }]);
  ok(Array.isArray(viaDel) && !viaDel.some((e) => e.id === 'h401') && viaDel.gone.includes('h401'), 'api.writeHistory.put with deletes alone → the list kept now');
  // 모두 지우기: every id deleted in one body
  const all = (await jcall('/write/history')).body.list.map((e) => e.id);
  r = await put(all.map((id) => ({ id, del: true })));
  ok(all.length >= 15 && r.status === 200 && r.body.list.length === 0 && all.every((id) => r.body.gone.includes(id)), `all ${all.length} deleted at once: none left, all gone`);
  r = await jcall('/write/history');
  ok(r.body.list.length === 0, 'and read again: empty');
  // the server remembers its last 200 deletes
  const gs = Array.from({ length: 210 }, (_, i) => ({ id: 'g' + String(i).padStart(3, '0'), del: true }));
  for (let i = 0; i < gs.length; i += 100) await put(gs.slice(i, i + 100));
  r = await jcall('/write/history');
  ok(r.body.gone.length === 200 && r.body.gone.includes('g209') && r.body.gone.includes('g010') && !r.body.gone.includes('g009') && !r.body.gone.includes('h030'), `gone capped at 200, the newest kept (${r.body.gone.length})`);
}

// ---------------- prefs: 논문 즐겨찾기 (fav) beside 관심 없음 (hidden) and the app's small choices (ui) ----------------
{
  const put = (body) => jcall('/prefs', { method: 'PUT', body: JSON.stringify(body) });
  const now = Date.now(), px = (t, more = {}) => ({ t, a: ['홍길동'], kind: 'ARTICLE', journal: '공법연구', y: '2024', ...more });
  let r = await put({ hidden: { ART000000001: { at: now, on: true } } });
  ok(r.status === 200 && r.body.hidden.ART000000001.on === true && !('fav' in r.body), `hidden as before; no fav in the answer to a body without it (${r.status})`);
  // two devices add a paper each, at once: both kept
  const [a, b] = await Promise.all([put({ fav: { 'k:ART000000011': { at: now + 1, on: true, x: px('가 논문', { kci: 'ART000000011' }) } } }), put({ fav: { 'n:KINX001:ARTICLE': { at: now + 2, on: true, x: px('나 논문', { na: { id: 'KINX001', kind: 'ARTICLE', page: 'https://dl.nanet.go.kr/x' } }) } } })]);
  ok(a.status === 200 && b.status === 200, `two devices at once: ${a.status}, ${b.status}`);
  r = await jcall('/prefs');
  ok(r.body.fav['k:ART000000011'] && r.body.fav['k:ART000000011'].on && r.body.fav['n:KINX001:ARTICLE'] && r.body.fav['n:KINX001:ARTICLE'].on, 'an add on each device: both kept');
  ok(r.body.fav['n:KINX001:ARTICLE'].x.na.page === 'https://dl.nanet.go.kr/x' && r.body.fav['k:ART000000011'].x.kci === 'ART000000011', 'what is kept to reopen it comes back');
  ok(r.body.hidden.ART000000001 && r.body.hidden.ART000000001.on === true, 'hidden untouched by the bookmarks');
  // a newer removal wins; the device that was away replays its older add: it does not come back
  r = await put({ fav: { 'k:ART000000011': { at: now + 10, on: false } } });
  ok(r.status === 200 && r.body.fav['k:ART000000011'].on === false && !r.body.fav['k:ART000000011'].x, 'a newer removal wins (kept as a removal, without the paper)');
  r = await put({ fav: { 'k:ART000000011': { at: now + 1, on: true, x: px('가 논문', { kci: 'ART000000011' }) } } });
  ok(r.body.fav['k:ART000000011'].on === false && r.body.fav['k:ART000000011'].at === now + 10, 'an older add replayed does not bring it back');
  r = await put({ fav: { 'k:ART000000011': { at: now + 20, on: true, x: px('가 논문', { kci: 'ART000000011', since: now + 1 }) } } });
  ok(r.body.fav['k:ART000000011'].on === true && r.body.fav['k:ART000000011'].x.since === now + 1, 'added again later: kept, with its first place (since)');
  // ui: kept now, the newest word per key
  r = await put({ hidden: {}, ui: { markNames: { at: now, v: { 1: '인용' } }, watch: { at: now, v: [{ k: 'a|1|0|0', law: '헌법', art: 1 }] } } });
  ok(r.status === 200 && r.body.ui.markNames && r.body.ui.markNames.v[1] === '인용' && Array.isArray(r.body.ui.watch.v), 'ui kept and answered (the client already sends it)');
  r = await put({ ui: { markNames: { at: now - 5, v: { 1: '옛 이름' } } } });
  ok(r.body.ui.markNames.v[1] === '인용', 'an older ui word does not win');
  r = await jcall('/prefs');
  ok(r.body.ui.watch && r.body.fav['n:KINX001:ARTICLE'].on && r.body.hidden.ART000000001.on, 'GET: hidden, ui and fav together');
  // what is not taken: a bad key, an add with nothing to show it by, fields not of a paper, fields too long
  r = await put({ fav: { 'bad key': { at: now, on: true, x: px('x') }, 'z:1': { at: now, on: true, x: px('x') }, 'd:10.1/abc': { at: now, on: true, x: { a: ['누구'] } },
    't:긴제목|2024': { at: now, on: true, x: { ...px('긴 '.repeat(400)), ab: '초록'.repeat(500), evil: '<script>', a: Array(20).fill('저자'), na: { id: 'N1', kind: 'ARTICLE', page: 'javascript:alert(1)' } } } } });
  ok(r.status === 200 && !r.body.fav['bad key'] && !r.body.fav['z:1'] && !r.body.fav['d:10.1/abc'], 'bad keys and a paper without a title: left out');
  const lx = r.body.fav['t:긴제목|2024'] && r.body.fav['t:긴제목|2024'].x;
  ok(lx && lx.t.length === 300 && lx.ab.length === 300 && !('evil' in lx) && lx.a.length === 6 && lx.na && lx.na.page === '', `fields cut and whitelisted (t ${lx && lx.t.length}, ab ${lx && lx.ab.length}, a ${lx && lx.a.length})`);
  r = await put({ fav: { 'k:ART000000099': { at: now, on: true, x: px('x'.repeat(10), { ab: 'y'.repeat(600 * 1024) }) } } });
  ok(r.status === 413, `a body over the limit: 413 (${r.status})`);
  // cases and articles beside the papers, under the same rules; no t in what goes back, so an app from before them passes them by
  const cx = { no: '2018헌마456', court: '헌법재판소', date: '2021-05-27', name: '가상 사건', since: now }, lx2 = { law: '공직선거법', art: 59, sub: 0, head: '선거운동기간', since: now };
  r = await put({ fav: { 'c:2018헌마456': { at: now + 1, on: true, x: { ...cx, t: '제목', evil: 1 } }, 'l:공직선거법|59|0': { at: now + 1, on: true, x: { ...lx2, para: 1 } }, 'c:2017다1': { at: now + 1, on: true, x: { ...cx, no: '2017다1', name: '긴'.repeat(300) } },
    'c:2': { at: now, on: true, x: { name: '번호 없음' } }, 'l:법|0|0': { at: now, on: true, x: { law: '법', art: 0 } }, 'l:법|x|0': { at: now, on: true, x: { law: '법', art: 'x' } }, 'l:|1|0': { at: now, on: true, x: { art: 1 } }, 'c:3': { at: now, on: true, x: null }, 'c:두 칸': { at: now, on: true, x: cx } } });
  const same = (p, q) => JSON.stringify(Object.entries(p || {}).sort()) === JSON.stringify(Object.entries(q).sort());
  ok(r.status === 200 && same(r.body.fav['c:2018헌마456'].x, cx) && same(r.body.fav['l:공직선거법|59|0'].x, lx2), 'a case and an article: kept with their own fields and no others');
  ok(r.body.fav['c:2017다1'].x.name.length === 100, "a case's name cut at 100");
  ok(!['c:2', 'l:법|0|0', 'l:법|x|0', 'l:|1|0', 'c:3', 'c:두 칸'].some((k) => k in r.body.fav), 'a case without a number, an article without a law or a number: left out');
  ok(r.body.fav['k:ART000000011'].on && r.body.fav['n:KINX001:ARTICLE'].on, 'the papers beside them as they were');
  r = await put({ fav: { 'c:2018헌마456': { at: now + 5, on: false }, 'l:공직선거법|59|0': { at: now - 5, on: false } } });
  ok(r.body.fav['c:2018헌마456'].on === false && !r.body.fav['c:2018헌마456'].x && r.body.fav['l:공직선거법|59|0'].on, 'a newer removal takes a case away, an older one leaves the article');
  r = await put({ fav: { 'c:2018헌마456': { at: now + 1, on: true, x: cx } } });
  ok(r.body.fav['c:2018헌마456'].on === false, 'an older word replayed does not bring the case back');
  r = await put({ fav: { 'c:2010헌가1': { at: now - 200 * 86400e3, on: false }, 'c:1999헌가1': { at: now - 100 * 86400e3, on: true, x: { ...cx, no: '1999헌가1' } } } });
  ok(!r.body.fav['c:2010헌가1'] && r.body.fav['c:1999헌가1'].on, "a case's removal older than 180 days: forgotten");
  // a case and an article set aside from 추천, beside the papers of KCI
  r = await put({ hidden: { 'c:2018헌마456': { at: now, on: true }, 'l:공직선거법|59|0': { at: now, on: true }, 'c:두 칸': { at: now, on: true }, 'x:1': { at: now, on: true }, 'c:': { at: now, on: true } } });
  ok(r.status === 200 && r.body.hidden['c:2018헌마456'].on && r.body.hidden['l:공직선거법|59|0'].on && r.body.hidden.ART000000001.on && !['c:두 칸', 'x:1', 'c:'].some((k) => k in r.body.hidden), 'a case and an article set aside: kept; what is no such key: left out');
  r = await put({ hidden: { 'c:2018헌마456': { at: now + 1, on: false } } });
  ok(r.body.hidden['c:2018헌마456'].on === false && r.body.hidden['l:공직선거법|59|0'].on, 'brought back: the newest word');
  // old removals are forgotten; past 3,000 papers the oldest are taken away
  const many = {};
  for (let i = 0; i < 3005; i++) many['k:ART' + String(100000000 + i)] = { at: now + 100 + i, on: true, x: px('논문 ' + i) };
  many['k:ART000000500'] = { at: now - 200 * 86400e3, on: false };
  for (let i = 0, ks = Object.keys(many); i < ks.length; i += 400) { r = await put({ fav: Object.fromEntries(ks.slice(i, i + 400).map((k) => [k, many[k]])) }); if (r.status !== 200) break; }
  const live = Object.values(r.body.fav).filter((v) => v.on).length;
  ok(r.status === 200 && live === 3000, `capped at 3,000 kept (${live})`);
  ok(!r.body.fav['c:1999헌가1'].on, 'the 3,000 are of all kinds together: the oldest case goes too');
  ok(!r.body.fav['k:ART000000500'], 'a removal older than 180 days: forgotten');
  const capped = Object.keys(many).filter((k) => many[k].on && r.body.fav[k] && !r.body.fav[k].on);
  ok(capped.length && capped.every((k) => r.body.fav[k].at > many[k].at), `a paper taken away past 3,000: a removal newer than its bookmark, so a device holding it takes it (${capped.length})`);
  ok(r.body.fav['k:ART100003004'].on && r.body.hidden.ART000000001.on && r.body.ui.watch, 'the newest kept; hidden and ui still there');
  // api.js: putFavs, getPrefs
  const viaApi = await api.putFavs({ 'd:10.1234/abc': { at: now + 9e6, on: true, x: px('DOI 논문', { doi: '10.1234/abc' }) } });
  ok(viaApi && viaApi.fav && viaApi.fav['d:10.1234/abc'].on, 'api.putFavs → the bookmarks kept now');
  const g = await api.getPrefs();
  ok(g && g.fav && g.fav['d:10.1234/abc'] && g.hidden && g.ui, 'api.getPrefs → hidden, ui, fav');
}

server.close();
console.log(failures ? `\n${failures} FAILED, ${passed} passed` : `\nall ${passed} passed`);
process.exit(failures ? 1 : 0);

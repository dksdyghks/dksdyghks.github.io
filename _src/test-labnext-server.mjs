// The server routes prepared with labnext (worker.js LABNEXT block): /api/cap tells what the last self-check found without
// ever giving a key, and /api/law/then passes 국가법령정보's answer on only behind a key, a known target and a real answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import worker from './site/shelf-server/worker.js';
import { MockR2 } from './site/shelf-server/mock.mjs';

async function server(t, extra = {}) {
  const bucket = mkdtempSync(join(tmpdir(), 'labnext-'));
  t.after(() => rmSync(bucket, { force: true, recursive: true }));
  const pepper = randomUUID(), pin = '593168';
  const env = { BUCKET: new MockR2(bucket), ALLOWED_ORIGINS: 'http://localhost', PEPPER: pepper, PIN_HASH: createHash('sha256').update(pepper + ':' + pin).digest('hex'), ...extra };
  let token = '';
  const call = async (path, method = 'GET', data) => {
    const pending = [];
    const headers = { origin: 'http://localhost', 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) };
    const r = await worker.fetch(new Request('http://localhost/api/' + path, { method, headers, body: data ? JSON.stringify(data) : undefined }), env, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    return { status: r.status, body: await r.json().catch(() => null), text: null };
  };
  const anon = await call('cap');
  token = (await call('login', 'POST', { pin, device: 'test' })).body.token;
  return { call, env, anon };
}
const cachesOff = () => { globalThis.caches = { default: { match: async () => null, put: async () => {} } }; };

test('/api/cap needs a signed-in device and reports nothing known before a self-check', async (t) => {
  const s = await server(t);
  assert.equal(s.anon.status, 401);
  const r = await s.call('cap');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.sources.drf, { key: false, ok: null });
  assert.equal(r.body.features.lawOfficial, false);
  assert.equal(r.body.at, null);
});

test('/api/cap reads the last self-check: a refusal with status 200 is not "reachable", and no key value is ever in the answer', async (t) => {
  const OC = 'owner-oc-secret', KEY = 'a'.repeat(64);
  const s = await server(t, { LAW_OC: OC, DATA_GO_KR_KEY: KEY });
  await s.env.BUCKET.put('diag/last.json', JSON.stringify({ at: 5, country: 'KR', results: { law: { status: 200, head: '{"result":"사용자 정보 검증에 실패하였습니다."}' }, moleg: { status: 200, head: '<response>' }, assembly: { status: 'no key' }, nanet: { error: 'timeout' } } }));
  let r = await s.call('cap');
  assert.deepEqual(r.body.sources.drf, { key: true, ok: false });
  assert.deepEqual(r.body.sources.portalLaw, { key: true, ok: true });
  assert.equal(r.body.sources.assembly.ok, null);
  assert.equal(r.body.sources.nanet.ok, false);
  assert.equal(r.body.features.lawOfficial, false);
  assert.ok(!JSON.stringify(r.body).includes(OC) && !JSON.stringify(r.body).includes(KEY));
  await s.env.BUCKET.put('diag/last.json', JSON.stringify({ at: 6, country: 'KR', results: { law: { status: 200, head: '{"LawSearch":{"totalCnt":"1"}}' } } }));
  r = await s.call('cap');
  assert.equal(r.body.features.lawOfficial, true);
});

test('/api/law/then: no key, an unknown target, a refusal, a timeout and a real answer', async (t) => {
  cachesOff();
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; delete globalThis.caches; });
  let s = await server(t);
  assert.deepEqual((await s.call('law/then?target=eflaw')).body, { error: 'no_key' });
  const OC = 'owner-oc-secret';
  s = await server(t, { LAW_OC: OC });
  assert.equal((await s.call('law/then?target=prec')).status, 400);
  assert.equal((await s.call('law/then')).status, 400);
  const asked = [];
  globalThis.fetch = async (u, init) => { asked.push([String(u), init]); return new Response('{"result":"사용자 정보 검증에 실패하였습니다."}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  let r = await s.call('law/then?target=eflaw&ID=001234&efYd=20140604&evil=1');
  assert.equal(r.status, 502); assert.equal(r.body.error, 'law_refused');
  const u = new URL(asked[0][0]);
  assert.equal(u.origin + u.pathname, 'https://www.law.go.kr/DRF/lawService.do');
  assert.equal(u.searchParams.get('target'), 'eflaw'); assert.equal(u.searchParams.get('efYd'), '20140604'); assert.equal(u.searchParams.get('evil'), null);
  assert.equal(asked[0][1].headers['user-agent'], '0128-bookshelf/1.0 (+https://0128.kr/1502/)');
  assert.ok(asked[0][1].signal, 'the ask has a time limit');
  globalThis.fetch = async () => { throw new Error('timeout'); };
  r = await s.call('law/then?target=oldAndNew&ID=1');
  assert.equal(r.status, 502); assert.equal(r.body.error, 'upstream_unreachable');
  globalThis.fetch = async (x) => new Response(JSON.stringify({ 법령: { link: String(x) } }), { status: 200, headers: { 'content-type': 'application/json' } });
  r = await s.call('law/then?target=lsJoHstInf&ID=1&kind=search');
  assert.equal(r.status, 200);
  assert.ok(!JSON.stringify(r.body).includes(OC), 'the key is taken out of what is passed on');
  assert.match(r.body.법령.link, /lawSearch\.do/);
});

test('the block is delimited and appended at the end of worker.js', () => {
  const src = readFileSync(new URL('./site/shelf-server/worker.js', import.meta.url), 'utf8');
  assert.equal((src.match(/LABNEXT-BEGIN/g) || []).length, 1); assert.equal((src.match(/LABNEXT-END/g) || []).length, 1);
  assert.ok(src.trimEnd().endsWith('LABNEXT-END ===== */'), 'appended at the end, to be carried over whole');
});

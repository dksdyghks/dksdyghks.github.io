// When an outside source hangs, refuses or is slow; and when two devices write a thing's first copy at once (12.23, the owner:
// "연구실 전체적으로 안정성도 조금 떨어지는 느낌이야"). The worker runs whole against a stand-in store and sources that
// misbehave on order; its waits are shortened (÷25) so that the twelve seconds of a dead source are half a second here.
// Offline, throwaway PIN and keys.   node test-steady.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MockR2 } from './mock.mjs';

const dir = fs.mkdtempSync(os.tmpdir() + '/seojae-test-steady-');
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const K = 25;
let src = fs.readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const swap = (from, to) => { if (src.split(from).length !== 2) throw new Error('worker.js no longer says: ' + from); src = src.replace(from, to); };
swap('const AGAIN = [2500, 6000], ASK_MOST = 12000;', `const AGAIN = [${2500 / K}, ${6000 / K}], ASK_MOST = ${12000 / K};`);
swap("ASKED_DAYS = 45, WAIT_OLD = 3000;", `ASKED_DAYS = 45, WAIT_OLD = ${3000 / K};`);
swap('}, 250 * sent)); }', `}, ${250 / K} * sent)); }`);
fs.writeFileSync(path.join(dir, 'worker.mjs'), src);
const { default: worker } = await import(pathToFileURL(path.join(dir, 'worker.mjs')).href);

const PEPPER = 'test-pepper', PIN = '123456', PASS = 'test-pass-1', SALT = 'test-salt', sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const bucket = new MockR2(path.join(dir, 'r2'));
const env = { BUCKET: bucket, ALLOWED_ORIGINS: 'http://t.invalid', PEPPER, PIN_HASH: sha(PEPPER + ':' + PIN), LOG_SALT: SALT, LOG_PASS_HASH: sha(SALT + ':log:' + PASS),
  DATA_GO_KR_KEY: 'key-one', MOLEG_KEY: 'key-two', LAW_OC: 'oc-test' };
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else console.log('ok  ', m); };
const pend = [], ctx = { waitUntil: (p) => pend.push(p) }, settle = async () => { while (pend.length) await Promise.allSettled(pend.splice(0)); };
let token = '';
const call = async (m, p, body, more = {}) => {
  const t0 = performance.now();
  const r = await worker.fetch(new Request('http://t.invalid/api' + p, { method: m, body: body && JSON.stringify(body), headers: { origin: 'http://t.invalid', ...(token ? { authorization: 'Bearer ' + token } : {}), ...more } }), env, ctx);
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch (e) { /* not JSON */ }
  return { status: r.status, text, j, h: r.headers, ms: performance.now() - t0 };
};

// the sources: each outside question is answered by the next of `plan` (the last one stays)
let asked = [], plan = [], letGo = 0;
const hang = (signal) => new Promise((_, no) => signal.addEventListener('abort', () => { letGo++; no(new Error('let go')); }));
const list = (n = 1, say = '가나다법') => () => Response.json({ header: { resultCode: '0' }, body: { totalCount: n, items: { item: Array.from({ length: n }, () => ({ eventNm: say })) } } });
const after = (ms, f) => (signal) => new Promise((yes, no) => { const t = setTimeout(() => yes(f()), ms); signal.addEventListener('abort', () => { clearTimeout(t); letGo++; no(new Error('let go')); }); });
const code = (n) => () => new Response('{"no":1}', { status: n });
const page = () => new Response('<!DOCTYPE html><html>점검 중</html>', { headers: { 'content-type': 'text/html' } });
const limit = () => new Response('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</returnAuthMsg><returnReasonCode>22</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>');
const stranger = () => new Response('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>');
const halfway = (signal) => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"header":{"resultCode":"0"},"body":{')); signal.addEventListener('abort', () => { letGo++; try { c.error(new Error('let go')); } catch (e) { /* closed */ } }); } }), { headers: { 'content-type': 'application/json' } });
let answer = null;
globalThis.fetch = async (u, init = {}) => {
  asked.push(String(u));
  if (answer) return answer(String(u), init.signal);
  return (plan.length > 1 ? plan.shift() : plan[0])(init.signal);
};
const COURT = '/data/9750000/PrecedentInfomationService/getKorPrcdntList?type=json&eventNm=';
const ask = async (q, ...how) => { asked = []; letGo = 0; plan = how; const r = await call('GET', COURT + encodeURIComponent(q)); return { ...r, n: asked.length }; };
const edgeLost = async () => { await settle(); for (const u of [...edge]) await caches.default.delete(u); edge.clear(); };
const edge = new Set(), putWas = caches.default.put.bind(caches.default);
caches.default.put = (k, v) => { edge.add(typeof k === 'string' ? k : k.url); return putWas(k, v); };
const keep = () => fs.readdirSync(path.join(dir, 'r2')).filter((f) => f.startsWith(encodeURIComponent('cache/ask/')) && !f.endsWith('.meta.json'));
const age = (days, only) => { for (const f of keep()) if (!only || only.has(f)) { const p = path.join(dir, 'r2', f + '.meta.json'), m = JSON.parse(fs.readFileSync(p)); m.uploaded -= days * 864e5; fs.writeFileSync(p, JSON.stringify(m)); } };
const says = (r) => r.j && r.j.body && r.j.body.items && r.j.body.items.item[0] && r.j.body.items.item[0].eventNm;

token = (await call('POST', '/login', { pin: PIN, device: 'steady' })).j.token;
{ // 1. one connection left hanging: asked again beside it
  let r = await ask('하나', hang, list());
  ok(r.status === 200 && r.n === 2 && r.ms < 250 && letGo === 1, `a silent first ask, the second answers: 200 after ${r.ms.toFixed(0)} ms of ${2500 / K}, asked ${r.n} times, the first let go`);
  r = await ask('둘', hang, hang, list());
  ok(r.status === 200 && r.n === 3 && letGo === 2, `two silent asks, the third answers (${r.status}, asked ${r.n} times)`);
  r = await ask('셋', after(150, list(1, '늦은 첫 답')), hang);
  ok(r.status === 200 && says(r) === '늦은 첫 답' && r.n === 2, `a slow first ask still wins over a silent second (${r.ms.toFixed(0)} ms)`);
  r = await ask('넷', halfway, list(1, '둘째'));
  ok(r.status === 200 && says(r) === '둘째', 'an answer that stops halfway through its body is no answer: the second is taken');
  r = await ask('다섯', list());
  ok(r.n === 1, 'an answer at once: asked once only');
}
{ // 2. refused at once: brought forward, and given up soon
  let r = await ask('여섯', code(502), list());
  ok(r.status === 200 && r.n === 2 && r.ms < 80, `a 502 and then an answer: ${r.ms.toFixed(0)} ms`);
  r = await ask('일곱', page, list());
  ok(r.status === 200 && r.n === 2, 'a maintenance page in place of data: asked again');
  r = await ask('일곱 반', () => new Response('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICETIMEOUT_ERROR</returnAuthMsg><returnReasonCode>05</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>'), list());
  ok(r.status === 200 && r.n === 2 && says(r) === '가나다법', "the portal's own time run out, said with status 200: asked again");
  r = await ask('여덟', code(500));
  ok(r.status === 502 && r.n === 3 && r.ms < 150, `only errors: three asks, given up after ${r.ms.toFixed(0)} ms`);
  r = await ask('아홉', hang);
  ok(r.status === 502 && r.n === 3 && letGo === 3 && r.ms < 700, `a dead source: given up after ${r.ms.toFixed(0)} ms of ${12000 / K}, nothing left open`);
  r = await ask('열', limit, list());
  ok(r.n === 1 && r.text.includes('LIMITED_NUMBER'), "the day's limit is the service's word: not asked again");
}
{ // 3. the copy in the bucket
  await settle();
  await ask('갑', list(1, '첫 답')); await edgeLost();
  let r = await ask('갑', after(300, list(1, '새 답')));
  ok(says(r) === '첫 답' && !r.h.get('x-kept') && r.ms < 100 && letGo === 1, `another data centre, an hour not yet over: the bucket's copy at once (${r.ms.toFixed(0)} ms), the ask let go`);
  await edgeLost(); age(3);
  r = await ask('갑', list(1, '새 답'));
  ok(says(r) === '새 답' && !r.h.get('x-kept'), 'an older copy gives way to an answer');
  await edgeLost(); age(3);
  r = await ask('갑', after(230, list(1, '늦은 답')));
  const at = Date.parse(r.h.get('x-kept') || '');
  ok(says(r) === '새 답' && Math.abs(Date.now() - at - 3 * 864e5) < 6e4 && r.ms < 200 && /max-age=60$/.test(r.h.get('cache-control')), `a silent source: the older copy after ${r.ms.toFixed(0)} ms of ${3000 / K}, saying when it was kept`);
  ok((r.h.get('access-control-expose-headers') || '').includes('x-kept'), 'the app may read when it was kept');
  await settle(); r = await ask('갑', hang);
  ok(says(r) === '늦은 답', 'and the late answer is there for the next time');
  await edgeLost(); age(3);
  r = await ask('갑', code(503));
  ok(r.status === 200 && says(r) === '늦은 답' && r.h.get('x-kept'), 'a refusing source: the older copy');
  r = await ask('갑', limit);
  ok(says(r) === '늦은 답' && r.h.get('x-kept'), "the day's limit reached: the older copy, not the refusal");
  await edgeLost(); r = await ask('갑', hang);
  ok(says(r) === '늦은 답', 'and the refusal took no good copy’s place');
  r = await ask('을', limit); await edgeLost(); r = await ask('을', list(1, '을의 답'));
  ok(says(r) === '을의 답', 'a refusal is never kept');
  await ask('무', () => Response.json({ header: { resultCode: '0' }, body: { totalCount: 1, items: { item: [{ eventNm: '무', link: 'https://example.invalid/?serviceKey=key-one&x=1' }] } } })); await settle();
  ok(!keep().some((f) => fs.readFileSync(path.join(dir, 'r2', f), 'utf8').includes('key-one')), 'no key in what is kept');
  // a key the service does not know: the other key, whatever is kept under the first
  asked = []; answer = async (u) => (u.includes('key-one') ? list(1, '첫 열쇠')() : list(1, '둘째 열쇠')());
  await call('GET', COURT + '병'); await edgeLost(); age(3);
  answer = async (u) => (u.includes('key-one') ? stranger() : list(1, '둘째 열쇠')());
  r = await call('GET', COURT + '병');
  ok(says(r) === '둘째 열쇠', 'a key no longer registered: the other one is asked');
  answer = null;
}
{ // 4. KCI's search by title reads its whole table: asked once, and waited for
  asked = []; plan = [after(330, () => new Response('<response><resultCode>00</resultCode><totalCount>0</totalCount></response>'))];
  let r = await call('GET', '/data/B552540/KCIOpenApi/artiInfo/openApiM310List?artiNm=' + encodeURIComponent('헌법'));
  ok(r.status === 200 && asked.length === 1, `a slow search by title: one ask (${asked.length}), its answer waited for`);
}
{ // 5. law.go.kr silent: the same list by the portal
  const row = '<LawSearch><resultCode>00</resultCode><totalCnt>1</totalCnt><law id="1"><법령일련번호>123</법령일련번호><법령명한글>공직선거법</법령명한글></law></LawSearch>';
  asked = []; answer = (u, signal) => (u.includes('www.law.go.kr') ? hang(signal) : Promise.resolve(new Response(row)));
  let r = await call('GET', '/law/search?target=law&query=' + encodeURIComponent('공직선거법'));
  ok(r.status === 200 && r.j.LawSearch.law[0].법령명한글 === '공직선거법' && r.ms < 260, `law.go.kr silent: the portal's list after ${r.ms.toFixed(0)} ms of ${3000 / K}`);
  answer = async (u) => (u.includes('www.law.go.kr') ? Response.json({ result: '사용자 정보 검증에 실패하였습니다' }) : new Response(row));
  await edgeLost();
  r = await call('GET', '/law/search?target=law&query=' + encodeURIComponent('정당법'));
  ok(r.status === 200 && r.j.source === 'data.go.kr/1170000' && r.ms < 100, `law.go.kr refusing: the portal's list at once (${r.ms.toFixed(0)} ms)`);
  answer = (u, signal) => hang(signal);
  r = await call('GET', '/law/search?target=law&query=' + encodeURIComponent('국회법'));
  ok(r.status === 502 && r.ms < 1200 && !r.text.includes('oc-test'), `both silent: an error after ${r.ms.toFixed(0)} ms, no key in it`);
  answer = null;
}
{ // 6. an answer made from a service's answer (헌재 소식): kept the same way
  let word = '첫 결정', mode = 'up';
  answer = (u, signal) => (mode === 'hang' ? hang(signal) : mode === 'down' ? Promise.resolve(new Response('no', { status: 500 }))
    : Promise.resolve(Response.json({ header: { resultCode: '0' }, body: { totalCount: 1, items: { item: [{ seqNo: '1', eventNo: '2020헌마1', eventNm: word, endDate: '20201224', endResult: '기각' }] } } })));
  let r = await call('GET', '/ccourt/recent');
  ok(r.status === 200 && r.j.items[0].title === '첫 결정' && !r.j.kept, 'the court’s news, as it comes');
  await edgeLost(); age(2); mode = 'hang';
  r = await call('GET', '/ccourt/recent');
  ok(r.status === 200 && r.j.items[0].title === '첫 결정' && Math.abs(Date.now() - r.j.kept - 2 * 864e5) < 6e4 && r.ms < 260, `its service silent: what was kept, and when, after ${r.ms.toFixed(0)} ms`);
  mode = 'down'; r = await call('GET', '/ccourt/recent?page=2');
  ok(r.status === 502 && r.j.error === 'upstream_500', `a page never kept, the service down: an error (${r.status} ${r.j.error})`);
  await settle(); answer = null;
}
{ // 7. the daily check: a connection left hanging is no failing source; a dead one is
  const hung = new Set();
  let open = 0, most = 0;
  answer = async (u, signal) => {
    open++; most = Math.max(most, open);
    try {
      const host = new URL(u).hostname + new URL(u).pathname;
      if (host.includes('1170000')) return await hang(signal);
      if (!hung.has(host)) { hung.add(host); return await hang(signal); }
      await new Promise((r) => setTimeout(r, 5));
      return Response.json({ fine: true });
    } finally { open--; }
  };
  const quick = src.replace('{ again: [3000], most: 9000 });', `{ again: [${3000 / K}], most: ${9000 / K} });`);
  fs.writeFileSync(path.join(dir, 'worker2.mjs'), quick);
  const w2 = (await import(pathToFileURL(path.join(dir, 'worker2.mjs')).href)).default;
  const r = await (await w2.fetch(new Request('http://t.invalid/api/diag', { headers: { authorization: 'Bearer ' + token } }), env, ctx)).json();
  const bad = Object.entries(r.results).filter(([, v]) => v.error).map(([k]) => k);
  ok(bad.join() === 'moleg' && r.results.law.status === 200, `every source hung once, one always: failing ${bad.join() || 'none'}`);
  ok(most <= 6, `never more connections at once than a request may hold (${most})`);
  answer = null;
}
{ // 8. two devices making a thing's first copy at the same moment, in a store that takes its time
  const slow = (o) => new Proxy(o, { get: (t, k) => { const f = t[k]; return typeof f !== 'function' ? f : ['get', 'put', 'head', 'list', 'delete'].includes(k) ? async (...a) => { await new Promise((r) => setTimeout(r, 8)); return f.apply(t, a); } : f.bind(t); } });
  env.BUCKET = slow(bucket);
  const id = 'a'.repeat(24), mark = (n) => ({ id: 'm' + n, p: 0, t: Date.now(), kind: 'hl', color: '#FFE066', rects: [[0.1, 0.1 * n, 0.2, 0.02]], text: '표시 ' + n });
  const all = await Promise.all([1, 2, 3, 4].map((n) => call('PUT', '/marks/' + id, { marks: [mark(n)] })));
  const now = (await call('GET', '/marks/' + id)).j;
  ok(all.every((r) => r.status === 200) && now && now.marks.length === 4, `four devices' first marks on one paper: ${now && now.marks.length} of 4 kept`);
  await Promise.all(['a', 'b', 'c'].map((c, i) => call('PUT', '/state', { files: { [c.repeat(24)]: { page: i, y: 0, at: Date.now() } } })));
  const st = (await call('GET', '/state')).j;
  ok(st && Object.keys(st.files).length === 3, `three devices' first reading places: ${st && Object.keys(st.files).length} of 3 kept`);
  await Promise.all(['f_aaaaaaaaaa', 'f_bbbbbbbbbb', 'f_cccccccccc'].map((f, i) => call('POST', '/lib/ops', { ops: [{ op: 'addFolder', folder: { id: f, name: '폴더 ' + i } }] })));
  const lib = (await call('GET', '/lib')).j;
  ok(lib && lib.folders.length === 3, `three devices' first folders on an empty shelf: ${lib && lib.folders.length} of 3 kept`);
  env.BUCKET = bucket;
}
{ // 9. the Log's sign-in: two waits on the store; a wrong password leaves nothing behind
  const D = 60, slow = new Proxy(bucket, { get: (t, k) => { const f = t[k]; return typeof f !== 'function' ? f : ['get', 'put', 'head', 'list', 'delete'].includes(k) ? async (...a) => { await new Promise((r) => setTimeout(r, D)); return f.apply(t, a); } : f.bind(t); } });
  env.BUCKET = slow; token = '';
  const sessions = async () => { await settle(); return (await bucket.list({ prefix: 'log/sessions/' })).objects.length; };
  const w = await call('POST', '/log/session', { password: 'not it' });
  ok(w.status === 401 && !w.j.token && (await sessions()) === 0, `a wrong password: refused (${w.status}), no session left behind (${await sessions()})`);
  const r = await call('POST', '/log/session', { password: PASS });
  ok(r.status === 200 && r.j.token && r.ms < 3 * D, `the right one: ${r.ms.toFixed(0)} ms, two waits of ${D}`);
  ok(Math.abs(r.ms - w.ms) < D * 0.8, `the time taken does not tell a right one from a wrong one (${r.ms.toFixed(0)} and ${w.ms.toFixed(0)} ms)`);
  await settle();
  ok((await bucket.list({ prefix: 'auth/try/' })).objects.length === 0 && (await sessions()) === 1, 'its tries cleared behind the answer, one session kept');
  env.BUCKET = bucket;
}
{ // 10. what nobody asked for in 45 days is let go, once a day
  await settle();
  const all = keep(), old = new Set(all.slice(0, 2));
  age(50, old);
  answer = async () => new Response('no', { status: 500 });
  const at = (d, h) => Date.UTC(2026, 11, d, h, 17), gone = () => [...old].filter((f) => !keep().includes(f)).length;
  await worker.scheduled({ scheduledTime: at(23, 5) }, env, ctx); await settle();
  const noon = gone();
  for (let d = 23; d < 39; d++) { await worker.scheduled({ scheduledTime: at(d, 18) }, env, ctx); await settle(); }
  const left = keep();
  ok(noon === 0 && gone() === old.size && all.filter((f) => !old.has(f)).every((f) => left.includes(f)), `kept answers past 45 days let go at night, all within sixteen nights (${all.length} → ${left.length}, ${old.size} old)`);
  answer = null;
}
{ // 11. one object is written once a second at most (R2: 10058): two devices putting papers in at once both have them on the shelf
  await settle();
  const last = new Map(); let refused = 0, always = false;
  env.BUCKET = new Proxy(bucket, { get: (t, k) => (k !== 'put' ? (typeof t[k] === 'function' ? t[k].bind(t) : t[k]) : async (key, ...a) => {
    const now = Date.now(); if (key === 'lib/index.json' && (always || now - (last.get(key) || 0) < 1000)) { refused++; throw new Error('put: Reduce your concurrent request rate for the same object. (10058)'); }
    const r = await t.put(key, ...a); if (r) last.set(key, now); return r; }) });
  token = ''; token = (await call('POST', '/login', { pin: PIN, device: 'PC' })).j.token;
  const id = (n) => String(n).padStart(24, 'a'), add = (n) => call('POST', '/lib/ops', { ops: [{ op: 'addFile', v: 2, file: { id: id(n), name: `가상의 글 ${n}.pdf`, size: 1 } }] });
  const r = await Promise.all([add(1), add(2)]), have = (await bucket.get('lib/index.json').then((o) => o.json())).files.map((f) => f.id);
  ok(r.every((x) => x.status === 200) && have.includes(id(1)) && have.includes(id(2)) && refused > 0, `both in (${r.map((x) => x.status)}, ${refused} refused by the store)`);
  always = true; refused = 0; const no = await add(3);
  ok(no.status === 500 && refused === 5, `a store that goes on refusing: told after ${refused} tries (${no.status})`);
  env.BUCKET = bucket;
}
console.log(failures ? `${failures} FAILED` : 'all passed');
process.exit(failures ? 1 : 0);

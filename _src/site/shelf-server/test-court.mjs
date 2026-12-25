// 법원 소식 (/api/court/<op>): the courts' homepage read for the app — 대법원 판례속보 by 선고일, a day's cases, one case's own
// posting with its judgment, 각급법원 주요판결 (12.23, the owner: "연구실 헌재 소식 말고 법원 소식도 넣는게 어려울까"). The pages are
// mock.mjs's: made-up cases in the real pages' shape, in EUC-KR as they are sent. Offline.   node test-court.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MockR2, fakeData, toEucKr } from './mock.mjs';
import worker from './worker.js';

const dir = fs.mkdtempSync(os.tmpdir() + '/seojae-test-court-');
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex'), bucket = new MockR2(path.join(dir, 'r2'));
const env = { BUCKET: bucket, ALLOWED_ORIGINS: 'http://t.invalid', PEPPER: 'test-pepper', PIN_HASH: sha('test-pepper:123456') };
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else console.log('ok  ', m); };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : `\n     got  ${JSON.stringify(a)}\n     want ${JSON.stringify(b)}`));
const pend = [], ctx = { waitUntil: (p) => pend.push(p) }, settle = async () => { while (pend.length) await Promise.allSettled(pend.splice(0)); };
let token = '', asked = [], instead = null;
const fake = fakeData({ asked });
globalThis.fetch = (u, init) => { const r = instead && instead(String(u)); if (r) { asked.push(String(u)); return Promise.resolve(r); } return fake(u, init) || Promise.resolve(new Response('offline in test', { status: 503 })); };
const call = async (m, p, body) => {
  const r = await worker.fetch(new Request('http://t.invalid/api' + p, { method: m, body: body && JSON.stringify(body), headers: { origin: 'http://t.invalid', 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } }), env, ctx);
  const buf = Buffer.from(await r.arrayBuffer()); let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) { /* not JSON */ }
  await settle();
  return { status: r.status, j, buf, h: r.headers };
};
const get = (p) => call('GET', p), enc = encodeURIComponent, count = async (f) => { const n = asked.length; const r = await f(); return { ...r, n: asked.length - n }; };

for (const p of ['days', 'day?seq=9007', 'case?date=2026-12-03&no=x&about=y', 'lower', 'post?seq=7003&code=000420']) ok((await get('/court/' + p)).status === 401, `/court/${p.split('?')[0]} needs a signed-in device`);
ok(asked.length === 0, 'and the court is not asked for one that is not');
token = (await call('POST', '/login', { pin: '123456', device: 't' })).j.token;

// 선고일
let x = await count(() => get('/court/days'));
same(x.j, { page: 1, more: false, days: [
  { date: '2026-12-18', posts: [{ seq: '9009', kind: '판결' }] },
  { date: '2026-12-03', posts: [{ seq: '9007', kind: '판결' }, { seq: '9006', kind: '결정' }] },
  { date: '2026-11-19', posts: [{ seq: '9003', kind: '판결', full: true }] },
] }, '선고일: a day once, 판결 and 결정 of it together, 전원합의체 marked; a notice is not a 선고일');
ok(x.n === 1 && new URL(asked.at(-1)).protocol === 'https:' && asked.at(-1).includes('searchWord=%BF%E4%C1%F6'), 'one page asked, by the word 요지 as that site reads it (EUC-KR)');
ok((await count(() => get('/court/days'))).n === 0, 'asked again: kept, the court is not asked');
x = await get('/court/days?page=2');
ok(x.status === 200 && x.j.days.length === 0 && x.j.more === false, 'past the last page: no days, no more');
ok((await get('/court/days?page=0')).j.page === 1 && (await get('/court/days?page=201')).status === 400, 'page 0 is the first; one past the end is refused');

// the cases of one day
x = await get('/court/day?seq=9007');
same([x.j.seq, x.j.date, x.j.items.map((i) => [i.area, i.no, i.name, i.result])], ['9007', '2026-12-03', [
  ['민사', '2025다900001', '임대차보증금', '파기환송(일부)'], ['민사', '2025다900003, 2025다900004(병합)', '퇴직금', '파기환송'],
  ['형사', '2025도900005', '업무상배임', '상고기각'], ['특별', '2025두900006', '취득세부과처분취소', '파기환송']]], 'a day: each case under its area, with every joined number, its name and result');
same([x.j.items[0].about, x.j.items[0].issue], ['임차인이 임대인을 상대로 보증금 반환을 구하면서 2024. 5. 7. 해지 통지의 효력을 다툰 사건', '1. 해지 통지가 2024. 5. 7. 도달한 것으로 볼 수 있는지 여부(적극), 2. 임대인이 동시이행의 항변을 할 수 있는지 여부(소극)'], 'what was at issue, and the 쟁점 without their marks');
ok(!/text/.test(Object.keys(x.j.items[0]).join()) && !JSON.stringify(x.j).includes('다른 사건'), 'nothing of the postings before and after it');
ok((await get('/court/day?seq=9006')).j.items[0].no === '2026마900008' && (await get('/court/day?seq=9003')).j.items[0].no === '2025도900007', '결정 and 전원합의체 the same');
ok((await get('/court/day?seq=9x')).status === 400, 'a bad number is refused');
x = await get('/court/day?seq=123');
ok(x.status === 502 && x.j.error !== 'none', 'the court\'s error page (its status 200) is not a day without cases');

// one case's own posting
const day = (await get('/court/day?seq=9007')).j, ask = (i, more = {}) => `/court/case?${new URLSearchParams({ date: day.date, no: day.items[i].no.split(', ')[0], about: day.items[i].about, ...more })}`;
x = await get(ask(0));
ok(x.status === 200 && x.j.seq === '9005' && x.j.no === '2025다900001' && x.j.result === '파기환송(일부)' && x.j.issue === day.items[0].issue, 'a case: its own posting, found by the 선고 in its title and by what was at issue');
ok(x.j.text.startsWith('주택임대차보호법 제4조 제2항은') && x.j.text.split('\n').length === 5 && x.j.text.includes('일부 파기·환송함') && x.j.text.endsWith('도달한 것으로 봄'), 'the 법리, 사안 and 판단, a line each');
same(x.j.files, [{ name: '판결문(비실명).hwpx', url: 'https://www.scourt.go.kr/sjudge/179005_1.hwpx' }, { name: '판결문(비실명).pdf', url: 'https://www.scourt.go.kr/sjudge/179005_1.pdf' }], 'the judgment\'s files, only those on the court\'s own host');
const pdf = x.j.files[1].url;
ok(!('found' in x.j) && (await count(() => get(ask(0)))).n === 0, 'kept as well');
x = await get(ask(1));
ok(x.status === 404 && x.j.error === 'none', 'a case the court has not posted on its own: none');
x = await get(`/court/case?${new URLSearchParams({ date: day.date, no: day.items[3].no, about: day.items[0].about })}`);
ok(x.status === 404, 'a posting that does not have the number asked is not given for it');
x = await get(`/court/case?${new URLSearchParams({ date: '2026-11-19', no: '2025도900007', about: (await get('/court/day?seq=9003')).j.items[0].about })}`);
ok(x.status === 200 && x.j.text.includes('반대의견이 있음') && x.j.files.length === 2, 'a 전원합의체 judgment');
for (const [q, why] of [['date=2026-12-3&no=2025다1&about=x', 'day'], ['date=2026-12-03&no=../x&about=x', 'number'], ['date=2026-12-03&no=2025다1&about=', 'words']]) ok((await get('/court/case?' + q.split('&').map((s) => s.split('=').map(enc).join('=')).join('&'))).status === 400, `a bad ${why} is refused`);

// 각급법원
x = await get('/court/lower');
same(x.j, { page: 1, more: false, items: [
  { seq: '7003', code: '000420', area: '행정', title: '소방공무원의 질병에 대하여 공무상 요양을 인정한 사안', court: '창원지방법원' },
  { seq: '7002', code: '000700', area: '특허', title: '주지의약의 새로운 용도가 문제 된 사건', court: '특허법원', no: '2025허90001' },
  { seq: '7001', code: '000210', area: '민사', title: '여행사와 항공사가 함께 책임을 지는지 다투어진 사안', court: '서울중앙지방법원' }] }, '각급법원: area, title, court and number apart; a number cut short by the list is left out');
x = await get('/court/post?seq=7003&code=000420');
ok(x.status === 200 && x.j.posted === '2026-12-04' && x.j.no === '2026구단90002' && x.j.court === '창원지방법원' && x.j.text.startsWith('사건번호: 창원지방법원 2026. 11. 25. 선고 2026구단90002'), 'one posting: its day, number and text');
ok((await get('/court/post?seq=7003')).status === 400 && (await get('/court/nope')).status === 404, 'a bad address, an unknown op');

// the judgment itself: from the court's own files only, a short one too; never what is not a PDF
x = await call('POST', '/paper/pdf', { court: pdf });
ok(x.status === 200 && x.buf.length === 12000 && x.buf.subarray(0, 5).toString() === '%PDF-', 'a judgment\'s PDF is handed on (12 KB)');
let n = asked.length;
for (const u of ['https://www.scourt.go.kr/portal/main.jsp', 'https://evil.invalid/sjudge/1.pdf', 'https://www.scourt.go.kr/sjudge/../x.pdf', 'http://www.scourt.go.kr/sjudge/1.pdf', 'https://www.scourt.go.kr/sjudge/1.hwpx']) { x = await call('POST', '/paper/pdf', { court: u }); ok(x.status !== 200 && asked.length === n, `not fetched: ${u}`); }
instead = (u) => (u.includes('/sjudge/') ? new Response(toEucKr('<html>점검 중입니다</html>' + ' '.repeat(20000)), { headers: { 'content-type': 'application/pdf' } }) : null);
x = await call('POST', '/paper/pdf', { court: 'https://www.scourt.go.kr/sjudge/5.pdf' });
ok(x.j && x.j.found === false, 'a page sent as a PDF is not one');

// the court away: said so, and what was read before is given meanwhile
instead = (u) => (u.includes('scourt') ? new Response('down', { status: 503 }) : null);
x = await get('/court/lower?page=2');
ok(x.status === 502 || x.status === 504, 'the court does not answer: an error, not an empty list');
ok((await get('/court/days')).status === 200, 'what was read before is still there');
instead = null;

// the cron asks for the newest 선고일 and the last week's postings before anyone does: once each, and the devices find them kept
const seqs = () => asked.splice(0).filter((u) => u.includes('scourt')).map((u) => new URL(u).searchParams.get('seqnum') || 'days'), hourly = async (h) => { await worker.scheduled({ scheduledTime: Date.parse('2026-12-20T00:17:00+09:00') + h * 3600e3 }, env, ctx); await settle(); };
const none = async () => bucket.delete((await bucket.list({ prefix: 'cache/ask/' })).objects.map((o) => o.key));
caches.default.match = async () => undefined;   // (each of them at another edge: only the bucket is theirs in common)
await none(); asked.length = 0;
await hourly(0); await hourly(1); seqs();   // (the daily check and the 위헌 법령 list have a run to themselves)
await hourly(2); same(seqs(), ['days', '9009'], 'the cron: the list of 선고일, and the one posting of the last week');
instead = (u) => (u.includes('scourt') ? new Promise(() => {}) : null); const at = Date.now();
ok((await get('/court/days')).j.days[0].date === '2026-12-18' && (await get('/court/day?seq=9009')).j.items.length > 0 && Date.now() - at < 1000, 'a device has both at once, though the court is slow to answer');
instead = (u) => (u.includes('scourt') ? new Response('down', { status: 503 }) : null); await none();
await hourly(4); ok(/court /.test(JSON.parse(await (await bucket.get('cron/state.json')).text()).last.err), 'the court away: written down, and the run goes on');
instead = null;

console.log(failures ? `${failures} FAILED` : 'all passed');
process.exit(failures ? 1 : 0);

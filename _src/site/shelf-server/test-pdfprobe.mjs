// /api/paper/pdf, asked first with probe: true (only whether an open PDF is there: the start of each candidate is read) and
// then for the PDF itself. The open-access index and the hosts are played here (nothing outside is asked). A throwaway PIN.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { MockR2, serve } from './mock.mjs';
const ORIGIN = 'http://127.0.0.1:8770';
const PEPPER = 'test-pepper', PIN = '123456';
const dir = fs.mkdtempSync(os.tmpdir() + '/seojae-test-pdfprobe-');   // (its own data and port: two runs at once never touch each other)
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const bucket = new MockR2(dir);
const env = { BUCKET: bucket, ALLOWED_ORIGINS: ORIGIN, PEPPER, PIN_HASH: crypto.createHash('sha256').update(PEPPER + ':' + PIN).digest('hex'), CORE_KEY: 'test-core' };
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else console.log('ok  ', m); };

// the world outside, as this test plays it
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(60000, 32)]);
const asked = [];
let sample = 'ok';
let where = 'pdf';   // what the candidate host answers: 'pdf', 'html', 'tiny', 'ignores-range'
const realFetch = globalThis.fetch;
// (a Response made here has no url; a fetched one carries where it ended up, which the worker checks)
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.hostname === '127.0.0.1') return realFetch(input, init);
  const r = await played(url, init);
  const barHost = url.hostname === 'www.koreanbar.or.kr';
  Object.defineProperty(r, 'url', { value: barHost && sample === 'missing-url' ? '' :
    barHost && sample === 'changed-url' ? url.href + '1' : url.href });
  if (barHost && sample === 'followed') Object.defineProperty(r, 'redirected', { value: true });
  return r;
};
async function played(url, init) {
  const h = new Headers(init.headers || {});
  asked.push(url.hostname + (h.get('range') ? ' (range)' : ''));
  if (url.hostname === 'www.koreanbar.or.kr') {
    // The deployed Workers runtime rejects redirect: 'error' before making a request.
    if (url.href !== 'https://www.koreanbar.or.kr/pages/common/fileDown.asp?types=1&seq=15196' || init.redirect !== 'manual') throw Error('unexpected destination');
    if (sample === 'redirect') return new Response(null, { status: 302, headers: { location: 'https://wrong.example.org/' } });
    const data = Buffer.alloc(428637);
    data.write(sample === 'html' ? '<html>' : '%PDF-1.7');
    if (sample === 'range') return new Response(data.subarray(0, 4096), { status: 206, headers: {
      'content-type': 'application/pdf', 'content-range': 'bytes 0-4095/428637' } });
    return new Response(sample === 'short' ? data.subarray(0, 2048) : data, { headers: {
      'content-type': 'application/octet-stream; Charset=UTF-8', 'content-length': String(data.length) } });
  }
  if (url.hostname === 'api.core.ac.uk') {   // two papers by title search: only the one with the same title, year and author is taken
    if (/doi:/.test(url.searchParams.get('q') || '')) return new Response(JSON.stringify({ results: [] }), { headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify({ results: [
      { title: '다른 논문의 제목', yearPublished: 2024, authors: [{ name: '김철수' }], downloadUrl: 'https://wrong.example.org/other.pdf' },
      { title: '선거관리위원회의 독립성 연구', yearPublished: 2024, authors: [{ name: '안요환' }], downloadUrl: 'https://repo.example.org/core.pdf' },
    ] }), { headers: { 'content-type': 'application/json' } });
  }
  if (/^(?:wrong\.example\.org|society\.jams\.or\.kr)$/.test(url.hostname)) return new Response(PDF, { headers: { 'content-type': 'application/pdf', 'content-length': String(PDF.length) } });
  if (url.hostname === 'api.openalex.org') return new Response(JSON.stringify({ open_access: { is_oa: true }, best_oa_location: { pdf_url: /jams/.test(url.pathname) ? 'https://society.jams.or.kr/paper.pdf' : 'https://repo.example.org/paper.pdf' }, locations: [] }), { headers: { 'content-type': 'application/json' } });
  if (url.hostname === 'repo.example.org') {
    if (where === 'html') return new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } });
    if (where === 'tiny') return new Response(PDF.subarray(0, 900), { status: 206, headers: { 'content-type': 'application/pdf', 'content-range': 'bytes 0-899/900' } });
    const range = h.get('range');
    if (range && where !== 'ignores-range') return new Response(PDF.subarray(0, 4096), { status: 206, headers: { 'content-type': 'application/pdf', 'content-range': `bytes 0-4095/${PDF.length}` } });
    return new Response(PDF, { headers: { 'content-type': 'application/pdf', 'content-length': String(PDF.length) } });
  }
  return new Response('not here', { status: 404 });
}
const server = await serve(0, env);
const BASE = `http://127.0.0.1:${server.address().port}/api`;
const call = (path, opt = {}, token) => realFetch(BASE + path, { ...opt, headers: { origin: ORIGIN, ...(token ? { authorization: 'Bearer ' + token } : {}), ...(opt.headers || {}) } });
const T = (await (await call('/login', { method: 'POST', body: JSON.stringify({ pin: PIN, device: 'probe-test' }) })).json()).token;
ok(!!T, 'signed in');
const ask = (body) => call('/paper/pdf', { method: 'POST', body: JSON.stringify(body) }, T);

let r = await ask({ doi: '10.1234/x', title: 't', probe: true });
let d = await r.json().catch(() => null);
ok(r.status === 200 && d && d.found === true && d.host === 'repo.example.org', 'probe: found, and where: ' + JSON.stringify(d));
ok(asked.includes('repo.example.org (range)') && !asked.includes('repo.example.org'), 'probe: only the start of the PDF was asked for (a range)');
asked.length = 0;
r = await ask({ doi: '10.1234/x', title: 't' });
const buf = Buffer.from(await r.arrayBuffer());
ok(r.headers.get('content-type') === 'application/pdf' && buf.length === PDF.length && buf.subarray(0, 5).toString() === '%PDF-', 'then the PDF itself, whole');
ok(r.headers.get('access-control-expose-headers').includes('x-pdf-source') && r.headers.get('x-pdf-source') === 'repo.example.org', 'its source named, and readable by the app');

where = 'ignores-range'; asked.length = 0;
d = await (await ask({ doi: '10.1234/y', probe: true })).json();
ok(d.found === true, 'probe: a host that ignores the range still answers (its first bytes are read, then it is let go)');
where = 'html';
d = await (await ask({ doi: '10.1234/z', probe: true })).json();
ok(d.found === false, 'probe: a page that is not a PDF (a login page) is not offered');
where = 'tiny';
d = await (await ask({ doi: '10.1234/w', probe: true })).json();
ok(d.found === false, 'probe: a PDF too small to be the paper (a notice) is not offered');
// a probe asked again is answered from the edge, nobody asked
where = 'pdf'; asked.length = 0;
d = await (await ask({ doi: '10.1234/x', title: 't', probe: true })).json();
ok(d.found === true && asked.length === 0, 'probe asked again: kept at the edge, nothing fetched (' + asked.join(',') + ')');
// a paper that opens at JAMS is for the reader's own browser: the server asks there no more than at KCI
asked.length = 0;
d = await (await ask({ doi: '10.1234/jams', probe: true })).json();
ok(d.found === false && !asked.some((h) => /jams/.test(h)), 'JAMS is never asked by the server (' + asked.join(',') + ')');
// CORE by title: only the same paper
asked.length = 0;
d = await (await ask({ title: '선거관리위원회의 독립성 연구', year: 2024, authors: ['안요환'], probe: true })).json();
ok(d.found === true && !asked.includes('wrong.example.org (range)') && asked.includes('repo.example.org (range)'), 'CORE by title: the same paper only (' + asked.join(',') + ')');
asked.length = 0;
d = await (await ask({ title: '아무도 쓰지 않은 제목', probe: true })).json();
ok(d.found === false && !asked.some((h) => /example\.org/.test(h)), 'CORE by title: an unlike title takes nothing');

// KCI ID alone never authorizes a user-selected URL. A PDF signature alone cannot pass the download check.
const bar = { art: 'ART003310162', year: '2026', journal: '인권과 정의',
  title: '외교공관지역의 불가침성과 관할권 면제의 한계', fullTitle: '외교공관지역의 불가침성과 관할권 면제의 한계', i: '536', fp: '355', lp: '372', probe: true };
asked.length = 0;
for (const change of [{ fullTitle: undefined }, { fullTitle: bar.title+' - 다른 부제' }, { i: undefined }, { fp: undefined }, { lp: undefined }, { lp: '373' }, { year: '2024' }, { title: bar.title + '2' }, { i: '537' }, { journal: '다른 학술지' }, { fp: '3' }]) {
  ok((await (await ask({ ...bar, ...change })).json()).found === false && !asked.length, 'mismatched citation rejected before fetch');
}
for (sample of ['ok', 'range', 'html', 'redirect', 'missing-url', 'changed-url', 'followed']) {
  const result = await (await ask({ ...bar, url: 'https://wrong.example.org/', seq: 100 })).json();
  ok(result.found === ['ok', 'range'].includes(sample) && !asked.some(h => h.includes('wrong.example.org')), 'Bar probe: ' + sample);
}
for (sample of ['ok', 'short', 'range', 'html', 'redirect', 'missing-url', 'changed-url', 'followed']) {
  const result = await ask({ ...bar, probe: false });
  ok((await result.json()).found === false, 'no bytes returned for changed content or partial file: ' + sample);
}

server.close();
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);

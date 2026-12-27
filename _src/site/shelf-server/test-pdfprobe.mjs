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
const asked = [], urls = [];
let sample = 'ok';
let knuMode = 'ok';   // what www.knulaw.org answers for the verified 법학논고 paper (KNU_LJ): ok, ignore-range, range-wrong, html, redirect
let where = 'pdf';   // what the candidate host answers: 'pdf', 'html', 'tiny', 'ignores-range'
// OpenAlex's DOI answer's PDF url (null: none), its title-search results, and Semantic Scholar's answers
let oaDoiPdf = 'https://repo.example.org/paper.pdf', oaTitleResults = [], s2ByDoi = {}, s2Search = [];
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
  asked.push(url.hostname + (h.get('range') ? ' (range)' : '')); urls.push(url.href);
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
  if (url.hostname === 'www.knulaw.org') {
    // OPEN_GIVEN 법학논고 (KNU_LJ): ART003399675, vol 95, p.329 — size 810861, its own SHA-256 (not reproducible here)
    if (url.href !== 'https://www.knulaw.org/journal/lj/lj-95-0/pdf/lj-95-0-329.pdf' || init.redirect !== 'manual') throw Error('unexpected destination');
    if (knuMode === 'redirect') return new Response(null, { status: 302, headers: { location: 'https://wrong.example.org/' } });
    const data = Buffer.alloc(810861);
    data.write(knuMode === 'html' ? '<html>' : '%PDF-1.7');
    if (knuMode === 'sha') data[200] = 0x41;   // a PDF of the right length, other bytes: the hash tells
    if (h.get('range') && knuMode !== 'ignore-range') {
      const total = knuMode === 'range-wrong' ? 810862 : 810861;
      return new Response(data.subarray(0, 4096), { status: 206, headers: { 'content-type': 'application/pdf', 'content-range': 'bytes 0-4095/' + total } });
    }
    return new Response(data, { headers: { 'content-type': 'application/pdf', 'content-length': String(data.length) } });
  }
  if (url.hostname === 'jurpdf.kstudy.com') return new Response(PDF, { headers: { 'content-type': 'application/pdf', 'content-length': String(PDF.length) } });
  if (url.hostname === 'journal.kstudy.com') return new Response('<html>논문 상세 (구독·결제)</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
  if (url.hostname === 'api.core.ac.uk') {   // two papers by title search: only the one with the same title, year and author is taken
    if (/doi:/.test(url.searchParams.get('q') || '')) return new Response(JSON.stringify({ results: [] }), { headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify({ results: [
      { title: '다른 논문의 제목', yearPublished: 2024, authors: [{ name: '김철수' }], downloadUrl: 'https://wrong.example.org/other.pdf' },
      { title: '선거관리위원회의 독립성 연구', yearPublished: 2024, authors: [{ name: '안요환' }], downloadUrl: 'https://repo.example.org/core.pdf' },
    ] }), { headers: { 'content-type': 'application/json' } });
  }
  if (/^(?:wrong\.example\.org|society\.jams\.or\.kr)$/.test(url.hostname)) return new Response(PDF, { headers: { 'content-type': 'application/pdf', 'content-length': String(PDF.length) } });
  if (url.hostname === 'api.openalex.org') {
    if ((url.searchParams.get('filter') || '').startsWith('title.search:')) return new Response(JSON.stringify({ results: oaTitleResults }), { headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify({ open_access: { is_oa: true }, best_oa_location: { pdf_url: /jams/.test(url.pathname) ? 'https://society.jams.or.kr/paper.pdf' : oaDoiPdf }, locations: [] }), { headers: { 'content-type': 'application/json' } });
  }
  if (url.hostname === 'api.semanticscholar.org') {
    const body = url.pathname.startsWith('/graph/v1/paper/DOI:') ? s2ByDoi : url.pathname === '/graph/v1/paper/search' ? { data: s2Search } : null;
    return body ? new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }) : new Response('not here', { status: 404 });
  }
  if (url.hostname === 'repo.example.org') {
    if (/^\/(?:summary|full6)\.pdf$/.test(url.pathname)) {   // (#11) a summary sheet of 2 pages, and a paper of 6
      const pages = url.pathname === '/summary.pdf' ? 2 : 6;
      const b = Buffer.concat([Buffer.from('%PDF-1.7\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count ' + pages + '/Kids[]>>endobj\n'
        + Array.from({ length: pages }, (_, i) => `${i + 3} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\n`).join('')), Buffer.alloc(60000, 32)]);
      return new Response(b, { headers: { 'content-type': 'application/pdf', 'content-length': String(b.length) } });
    }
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

// ---------- F2: OpenAlex by title (no DOI sent), and Semantic Scholar's openAccessPdf ----------
const oaWork = (over = {}) => ({
  display_name: '헌법재판소의 위헌결정 효력에 관한 연구', publication_year: 2024,
  authorships: [{ author: { display_name: '안요환' } }],
  best_oa_location: { pdf_url: 'https://repo.example.org/oa-title.pdf' }, locations: [], ...over,
});
const byTitle = (title, extra = {}) => ask({ title, year: 2024, authors: ['안요환'], probe: true, ...extra });

// the very same title, year and author: taken (no DOI is needed)
oaTitleResults = [oaWork()]; asked.length = 0; urls.length = 0; s2Search = [];
d = await (await byTitle('헌법재판소의 위헌결정 효력에 관한 연구')).json();
ok(d.found === true && d.host === 'repo.example.org' && asked.includes('repo.example.org (range)'), 'OpenAlex by title: the same paper is taken: ' + JSON.stringify(d));
ok(urls.some((u) => /api\.openalex\.org\/works\?filter=title\.search%3A/.test(u) && !/\/works\/doi:/.test(u)), 'OpenAlex by title: asked as a title.search filter');
// a year within one (print and online) is the same paper
oaTitleResults = [oaWork({ display_name: '위헌결정의 장래효와 소급효에 관한 연구', publication_year: 2023 })]; asked.length = 0;
d = await (await ask({ title: '위헌결정의 장래효와 소급효에 관한 연구', year: 2024, authors: ['안요환'], probe: true })).json();
ok(d.found === true, 'OpenAlex by title: a year apart is taken');
// another title (the same year and author): not taken
oaTitleResults = [oaWork({ display_name: '도시재생사업의 공법적 쟁점에 관한 연구' })]; asked.length = 0;
d = await (await byTitle('지방자치단체의 조례 제정권에 관한 연구')).json();
ok(d.found === false && !asked.includes('repo.example.org (range)'), 'OpenAlex by title: another title is not taken (' + asked.join(',') + ')');
// the same title, another year: not taken
oaTitleResults = [oaWork({ display_name: '국가배상책임의 성립요건에 관한 연구', publication_year: 2019 })]; asked.length = 0;
d = await (await byTitle('국가배상책임의 성립요건에 관한 연구')).json();
ok(d.found === false && !asked.includes('repo.example.org (range)'), 'OpenAlex by title: another year is not taken');
// the same title and year, another author: not taken
oaTitleResults = [oaWork({ display_name: '행정처분의 하자와 취소소송에 관한 연구', authorships: [{ author: { display_name: '김철수' } }] })]; asked.length = 0;
d = await (await byTitle('행정처분의 하자와 취소소송에 관한 연구')).json();
ok(d.found === false && !asked.includes('repo.example.org (range)'), 'OpenAlex by title: another author is not taken');
// the first author is the one checked: a later author of the question alone is not enough
oaTitleResults = [oaWork({ display_name: '지방재정조정제도의 법적 과제에 관한 연구', authorships: [{ author: { display_name: '김철수' } }] })]; asked.length = 0;
d = await (await ask({ title: '지방재정조정제도의 법적 과제에 관한 연구', year: 2024, authors: ['안요환', '김철수'], probe: true })).json();
ok(d.found === false && !asked.includes('repo.example.org (range)'), 'OpenAlex by title: the first author is checked (a later author alone is not enough)');
// the indexes never fetch what the server may not take (KCI, JAMS), whatever an index answers
oaTitleResults = [oaWork({ display_name: '위헌법률심판의 청구인 적격에 관한 연구', best_oa_location: { pdf_url: 'https://society.jams.or.kr/paper.pdf' }, locations: [{ pdf_url: 'https://www.kci.go.kr/x.pdf' }] })]; asked.length = 0;
d = await (await ask({ title: '위헌법률심판의 청구인 적격에 관한 연구', year: 2024, authors: ['안요환'], probe: true })).json();
ok(d.found === false && !asked.some((h) => /jams|kci\.go/.test(h)), 'OpenAlex by title: a JAMS or KCI location is never fetched');
oaTitleResults = [];
// Semantic Scholar: by DOI, its openAccessPdf
oaDoiPdf = null; s2ByDoi = { title: 'x', year: 2024, openAccessPdf: { url: 'https://repo.example.org/s2-doi.pdf' } }; asked.length = 0; urls.length = 0;
d = await (await ask({ doi: '10.1234/s2-doi', title: 'S2 DOI paper', probe: true })).json();
ok(d.found === true && d.host === 'repo.example.org' && asked.includes('repo.example.org (range)'), 'Semantic Scholar: openAccessPdf by DOI: ' + JSON.stringify(d));
ok(urls.some((u) => /api\.semanticscholar\.org\/graph\/v1\/paper\/DOI:10\.1234\/s2-doi\?fields=/.test(u)), 'Semantic Scholar: asked by DOI');
oaDoiPdf = 'https://repo.example.org/paper.pdf';
// Semantic Scholar: by title, only the same paper's openAccessPdf
s2ByDoi = {};
s2Search = [
  { title: '전혀 다른 논문의 제목', year: 2024, authors: [{ name: '안요환' }], openAccessPdf: { url: 'https://wrong.example.org/s2-other.pdf' } },
  { title: '선거제도의 헌법적 한계에 관한 연구', year: 2024, authors: [{ name: '안요환' }], openAccessPdf: { url: 'https://repo.example.org/s2-title.pdf' } },
]; asked.length = 0; urls.length = 0;
d = await (await byTitle('선거제도의 헌법적 한계에 관한 연구')).json();
ok(d.found === true && d.host === 'repo.example.org' && !asked.includes('wrong.example.org (range)'), 'Semantic Scholar by title: the same paper only (' + asked.join(',') + ')');
ok(urls.some((u) => /api\.semanticscholar\.org\/graph\/v1\/paper\/search\?query=/.test(u)), 'Semantic Scholar by title: asked as a search');
// Semantic Scholar by title: a year that differs, or a title that differs, takes nothing
s2Search = [
  { title: '권한쟁의심판의 적법요건에 관한 연구', year: 2019, authors: [{ name: '안요환' }], openAccessPdf: { url: 'https://wrong.example.org/s2-year.pdf' } },
  { title: '권한쟁의심판의 적법요건에 관한 연구', year: 2024, authors: [{ name: '김철수' }], openAccessPdf: { url: 'https://wrong.example.org/s2-author.pdf' } },
]; asked.length = 0;
d = await (await byTitle('권한쟁의심판의 적법요건에 관한 연구')).json();
ok(d.found === false && !asked.some((h) => /wrong\.example\.org/.test(h)), 'Semantic Scholar by title: another year or author takes nothing (' + asked.join(',') + ')');
s2Search = [];

// (#11) a sheet of a few pages (an abstract or a notice) is let go: the next candidate, the paper itself, is taken
const SUMMARY_WANT = { title: '초록만 있는 요약본의 제목에 관한 연구', year: 2024, authors: ['안요환'] };
oaTitleResults = [oaWork({ display_name: SUMMARY_WANT.title, best_oa_location: { pdf_url: 'https://repo.example.org/summary.pdf' }, locations: [{ pdf_url: 'https://repo.example.org/full6.pdf' }] })]; asked.length = 0;
r = await ask(SUMMARY_WANT);
ok(r.headers.get('content-type') === 'application/pdf' && r.headers.get('x-pdf-source') === 'repo.example.org', 'a 2-page summary sheet is skipped and the paper behind it is taken');
ok(asked.includes('repo.example.org') && asked.filter((h) => h === 'repo.example.org').length === 2, 'both candidates were looked at');
oaTitleResults = [oaWork({ display_name: SUMMARY_WANT.title, best_oa_location: { pdf_url: 'https://repo.example.org/summary.pdf' }, locations: [] })];
r = await ask(SUMMARY_WANT);
ok((await r.json()).found === false, 'only a summary sheet: nothing is offered');

oaTitleResults = [];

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

// ---------- 2026-12-27: KISS (kstudy.com) is let in; Kyobo Scholar and the rest of PDF_SKIP stay unasked ----------
// (a paper its publisher marked free on KISS: jurpdf.kstudy.com serves it without a login, robots allows it)
oaDoiPdf = 'https://jurpdf.kstudy.com/File/JournalDown?keyn=0d601626&code=5195511722486162992'; asked.length = 0;
d = await (await ask({ doi: '10.1234/kiss', title: 'k', probe: true })).json();
ok(d.found === true && d.host === 'jurpdf.kstudy.com' && asked.includes('jurpdf.kstudy.com (range)'), 'KISS: a free paper at jurpdf.kstudy.com is fetched now: ' + JSON.stringify(d));
// (a KISS paper with no free file: its view page is HTML, not a PDF → nothing offered)
oaDoiPdf = 'https://journal.kstudy.com/service-journal/view.asp?PdfOK=False&detailKEYN=3739724'; asked.length = 0;
d = await (await ask({ doi: '10.1234/kiss-paid', title: 'k', probe: true })).json();
ok(d.found === false && asked.includes('journal.kstudy.com (range)'), "KISS: a paid paper's page (HTML) is fetched and turned away as not a PDF");
// (Kyobo Scholar's /file/view returns even for-sale papers with no sign-in check → never asked; as are the other skipped hosts)
for (const [label, bad] of [
  ['Kyobo Scholar', 'https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010025163037&artlNum=10276843&mmbrId=external&termlDvsnCode=P'],
  ['KCI', 'https://www.kci.go.kr/a.pdf'], ['DBpia', 'https://www.dbpia.co.kr/journal/a.pdf'],
  ['eArticle', 'https://www.earticle.net/a.pdf'], ['RISS', 'https://www.riss.kr/a.pdf'], ['S-Space', 'https://s-space.snu.ac.kr/bitstream/1/2.pdf'],
  ['JAMS', 'https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380500'],
]) {
  oaDoiPdf = bad; asked.length = 0;
  d = await (await ask({ doi: '10.1234/skip-' + label, title: 'skip ' + label, probe: true })).json();
  const host = new URL(bad).hostname;
  ok(d.found === false && !asked.some((h) => h.includes(host)), 'never asked by the server: ' + label + ' (' + asked.join(',') + ')');
}
oaDoiPdf = 'https://repo.example.org/paper.pdf';

// ---------- 2026-12-27: OPEN_GIVEN — 경북대학교 「법학논고」 (KNU_LJ): a checked table; the file and its hash from the table alone ----------
const knu = { art: 'ART003399675', journal: '법학논고', title: '법을 통한 제도 개혁의 가능성과 한계', fp: '329', lp: '361', probe: true };
for (const change of [{ title: knu.title + '2' }, { fp: '330' }, { lp: '362' }, { journal: '헌법학연구' }, { fp: undefined }, { lp: undefined }]) {
  asked.length = 0;
  d = await (await ask({ ...knu, ...change })).json();
  ok(d.found === false && asked.length === 0, 'knulaw: a citation that is not the table entry is refused before any fetch: ' + JSON.stringify(change));
}
for (const [mode, found] of [['ok', true], ['ignore-range', true], ['range-wrong', false], ['html', false], ['redirect', false]]) {
  knuMode = mode; asked.length = 0;
  d = await (await ask(knu)).json();
  ok(d.found === found && (!found || d.host === 'www.knulaw.org'), 'knulaw probe: ' + mode + ' → ' + JSON.stringify(d));
  if (found) ok(asked.includes('www.knulaw.org (range)') && !asked.includes('www.knulaw.org'), 'knulaw probe: only the start of the file was asked (a range)');
}
knuMode = 'ok'; asked.length = 0;
r = await ask({ ...knu, probe: false });
ok(/json/.test(r.headers.get('content-type') || '') && (await r.json()).found === false, 'knulaw: a file of the right length whose bytes are not the verified one (SHA-256 differs) is not handed on');
knuMode = 'html';
r = await ask({ ...knu, probe: false });
ok((await r.json()).found === false, 'knulaw: a HTML answer is not a PDF');
knuMode = 'redirect';
r = await ask({ ...knu, probe: false });
ok((await r.json()).found === false && !asked.some((h) => h.includes('wrong.example.org')), 'knulaw: a redirect is not followed (the file must answer at its own address)');

server.close();
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
